const test=require('node:test');
const assert=require('node:assert/strict');
const {Store,previewEntries}=require('../app/store.cjs');
const {taskSnapshot,dayString}=require('../app/widget-model.cjs');
test('rollover moves only unfinished tasks, stays idempotent, and preserves original date',()=>{
 const s=new Store(':memory:');try{
  const a=s.addTask('2098-12-31','Unfinished'),b=s.addTask('2098-12-31','Finished');s.updateTask(b.id,{completed:true});const planned=s.addTask('2099-01-01','Planned');
  assert.equal(s.rolloverTasks('2099-01-01'),1);assert.equal(s.rolloverTasks('2099-01-01'),0);
  const carried=s.listTasks('2099-01-01');assert.equal(carried[0].id,a.id);assert.equal(carried[0].origin_date,'2098-12-31');assert.equal(carried.length,2);assert.equal(s.listTasks('2098-12-31')[0].id,b.id);
  assert.equal(s.rolloverTasks('2099-01-05'),2);const next=s.listTasks('2099-01-05');assert.equal(next.find(t=>t.id===a.id).origin_date,'2098-12-31');assert.equal(next.find(t=>t.id===planned.id).origin_date,'2099-01-01');assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n,3);
  s.updateTask(a.id,{completed:true});assert.equal(s.rolloverTasks('2099-01-06'),1);assert.equal(s.listTasks('2099-01-05').find(t=>t.id===a.id).completed,1);
 }finally{s.close();}
});
test('reading today automatically catches up overdue tasks after an offline interval',()=>{
 const s=new Store(':memory:');try{const overdue=s.addTask('2000-01-01','Old task');const value=taskSnapshot(s);assert.equal(value.tasks[0].carriedFrom,'2000-01-01');assert.equal(s.listTasks(today())[0].id,overdue.id);assert.equal(taskSnapshot(s).total,1);assert.equal(s.listTasks('2000-01-01').length,0);}finally{s.close();}
});
test('task deletion removes completed or unfinished tasks without affecting other dates',()=>{
 const s=new Store(':memory:');try{const a=s.addTask(today(),'First'),b=s.addTask(today(),'Second'),future=s.addTask('2099-01-01','Future');s.updateTask(a.id,{completed:true});assert(s.deleteTask(a.id));assert.equal(s.listTasks(today()).length,1);assert(s.deleteTask(b.id));assert.equal(s.listTasks(today()).length,0);assert.equal(s.listTasks(future.date).length,1);assert(!s.deleteTask(a.id));assert.throws(()=>s.deleteTask(''),/编号/);}finally{s.close();}
});
test('desktop snapshot excludes future tasks but retains all completed tasks',()=>{
 const s=new Store(':memory:');try{assert.equal(taskSnapshot(s).total,0);const a=s.addTask(dayString(),'Today');s.addTask('2099-01-01','Future');s.updateTask(a.id,{completed:true});const snapshot=taskSnapshot(s);assert.equal(snapshot.total,1);assert.equal(snapshot.completed,1);assert.equal(snapshot.tasks[0].text,'Today');assert(!('id' in snapshot.tasks[0]));s.deleteTask(a.id);assert.equal(taskSnapshot(s).total,0);}finally{s.close();}
});
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
test('new installations have no preset password; password verification works',()=>{
 const s=new Store(':memory:');try{assert.equal(s.getSetting('password'),'');const password=require('node:crypto').randomBytes(20).toString('hex');s.setPassword(password);assert(s.verify(password));assert(!s.verify('invalid'));assert(!s.getSetting('password').includes(password));}finally{s.close();}
});
test('diary saves today and rejects future dates',()=>{
 const s=new Store(':memory:');try{const e={date:today(),title:'',tags:'',done:'',thoughts:'',flow:'',free:'A sample entry'};s.save(e);assert.equal(s.get(e.date).free,e.free);assert.throws(()=>s.save({...e,date:'9999-12-31'}),/未来/);assert.equal(s.list().length,1);}finally{s.close();}
});
test('future tasks are ordered and completion is reversible',()=>{
 const s=new Store(':memory:');try{const a=s.addTask('2099-01-01','Sample task'),b=s.addTask('2099-01-01','Another sample');assert.equal(a.position,1);assert.equal(b.position,2);s.updateTask(a.id,{completed:true});assert.equal(s.listTasks(a.date)[0].completed,1);s.updateTask(a.id,{completed:false,text:'Edited task'});assert.equal(s.listTasks(a.date)[0].completed,0);assert.equal(s.listTasks(a.date)[0].text,'Edited task');assert.equal(s.listTasks(a.date).length,2);assert.equal(s.listTasks('2099-01-02').length,0);}finally{s.close();}
});
test('diary trash is reversible and excluded from retrieval',()=>{
 const s=new Store(':memory:');try{const e={date:today(),title:'',tags:'',done:'',thoughts:'',flow:'',free:'Sample'};s.save(e);s.trash(e.date);assert.equal(s.list().length,0);assert.equal(previewEntries(s.list(),'question','search','','').selected.length,0);s.trash(e.date,true);assert.equal(s.get(e.date).free,e.free);}finally{s.close();}
});
test('AI can preview scoped records even with no keyword match',()=>{
 const rows=[{date:'2025-01-01',title:'',tags:'',free:'A sample entry about walking'}];const p=previewEntries(rows,'unrelated question','search','','');assert(p.fallback);assert.equal(p.selected.length,1);assert.equal(previewEntries(rows,'question','search','2025-02-01','2025-02-02').selected.length,0);assert.throws(()=>previewEntries(rows,'question','search','2025-03-01','2025-02-01'),/开始日期/);
});
