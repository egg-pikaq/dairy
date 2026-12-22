using System;
using System.Text;
using System.Threading;
using System.Runtime.InteropServices;
class DesktopWatch {
 public delegate bool EnumProc(IntPtr h,IntPtr p);
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd,StringBuilder name,int count);
 [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback,IntPtr param);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string title);
 [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
 [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr h,IntPtr parent);
 [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
 [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h,int index,int value);
 [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
 [StructLayout(LayoutKind.Sequential)] struct RECT{public int Left,Top,Right,Bottom;}
 [StructLayout(LayoutKind.Sequential)] struct POINT{public int X,Y;}
 [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out RECT rect);
 [DllImport("user32.dll")] static extern int MapWindowPoints(IntPtr from,IntPtr to,ref POINT point,int count);
 [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int width,int height,uint flags);
 static IntPtr Desktop(){IntPtr host=IntPtr.Zero;EnumWindows((h,p)=>{if(FindWindowEx(h,IntPtr.Zero,"SHELLDLL_DefView",null)!=IntPtr.Zero){host=h;return false;}return true;},IntPtr.Zero);return host;}
 static bool Attach(IntPtr h){var desktop=Desktop();if(desktop==IntPtr.Zero)return false;if(GetParent(h)==desktop)return true;RECT r;GetWindowRect(h,out r);var point=new POINT{X=r.Left,Y=r.Top};MapWindowPoints(IntPtr.Zero,desktop,ref point,1);int style=GetWindowLong(h,-16);SetWindowLong(h,-16,(style&unchecked((int)0x7fffffff))|0x40000000);SetParent(h,desktop);if(GetParent(h)!=desktop){SetWindowLong(h,-16,style);return false;}SetWindowPos(h,IntPtr.Zero,point.X,point.Y,r.Right-r.Left,r.Bottom-r.Top,0x10|0x20);return true;}
 static void Main(string[] args){try{var handle=args.Length>0?new IntPtr(long.Parse(args[0])):FindWindowEx(IntPtr.Zero,IntPtr.Zero,"Chrome_WidgetWin_1","dairy \u5f53\u5929\u4efb\u52a1");while(true){if(handle!=IntPtr.Zero&&!IsWindow(handle))return;if(handle!=IntPtr.Zero&&Attach(handle))Console.WriteLine("desktop");else{var name=new StringBuilder(256);GetClassName(GetForegroundWindow(),name,256);string c=name.ToString();Console.WriteLine(c=="Progman"||c=="WorkerW"||c=="SHELLDLL_DefView"?"desktop":"other");}Console.Out.Flush();Thread.Sleep(500);}}catch{}}
}
