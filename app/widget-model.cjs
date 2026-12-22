function dayString(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function taskSnapshot(store,now=new Date()){
 const date=dayString(now),tasks=store.listTasks(date,date).map(t=>({text:t.text,completed:!!t.completed,carriedFrom:t.origin_date||''}));
 const completed=tasks.filter(t=>t.completed).length;
 return {date,tasks:[...tasks.filter(t=>!t.completed),...tasks.filter(t=>t.completed)],completed,total:tasks.length};
}
module.exports={dayString,taskSnapshot};
