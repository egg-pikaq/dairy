using System;using System.IO;using System.IO.Pipes;using System.Diagnostics;using System.Threading;
class Launcher{
 static bool Wake(){try{using(var pipe=new NamedPipeClientStream(".","dairy-public-open-v1",PipeDirection.Out)){pipe.Connect(150);pipe.WriteByte(1);return true;}}catch{return false;}}
 [STAThread]static void Main(){if(Wake())return;using(var mutex=new Mutex(false,"Local\\dairy-public-launcher-start")){bool owned=false;try{try{owned=mutex.WaitOne(0);}catch(AbandonedMutexException){owned=true;}if(!owned)return;if(Wake())return;var root=AppDomain.CurrentDomain.BaseDirectory;Process.Start(new ProcessStartInfo(Path.Combine(root,"node_modules","electron","dist","electron.exe"), "\""+root.TrimEnd(Path.DirectorySeparatorChar)+"\""){WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden});for(int i=0;i<60;i++){Thread.Sleep(150);if(Wake())break;}}finally{if(owned)mutex.ReleaseMutex();}}}
}
