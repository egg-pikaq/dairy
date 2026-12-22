let weekAnchor=weekStart(today()),taskQueue=Promise.resolve(),taskEditTimer;
const taskEdits=new Map();
function dateOffset(value,n){const d=new Date(value+'T12:00:00');d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function weekStart(value){const d=new Date(value+'T12:00:00');return dateOffset(value,-((d.getDay()+6)%7));}
function updateDateLimits(){$('entry-date').max=today();$('next-day').disabled=date>=today();fields.forEach(k=>$(k).readOnly=date>today());}
function taskWork(fn){taskQueue=taskQueue.catch(()=>{}).then(fn);return taskQueue;}
async function flushTaskChanges(){
 clearTimeout(taskEditTimer);
 await taskWork(async()=>{
  for(const [id,edit] of taskEdits){await call('taskUpdate',id,{text:edit.value});if(taskEdits.get(id)===edit)taskEdits.delete(id);edit.input.classList.remove('unsaved');}
 });
 for(const form of document.querySelectorAll('.task-add-form'))if(form.querySelector('input').value.trim())await addTaskFromForm(form,false);
 await taskQueue;
}
function taskRow(task,index){
 const row=document.createElement('div');row.className='task-row';row.classList.toggle('completed',!!task.completed);row.dataset.taskId=task.id;row.classList.toggle('carried',!!task.origin_date);
 const check=document.createElement('input');check.type='checkbox';check.className='task-check';check.checked=!!task.completed;check.setAttribute('aria-label','标记任务完成或恢复：'+task.text);
 const number=document.createElement('span');number.className='task-number';number.textContent=(index+1)+'）';
 const text=document.createElement('input');text.type='text';text.className='task-text';text.value=task.text;text.maxLength=4000;text.setAttribute('aria-label','任务 '+(index+1));
 text.oninput=()=>{taskEdits.set(task.id,{value:text.value,input:text});text.classList.add('unsaved');clearTimeout(taskEditTimer);taskEditTimer=setTimeout(()=>flushTaskChanges().catch(e=>toast(e.message)),600);};
 text.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();row.parentElement.querySelector('.task-new-input')?.focus();}};
 check.onchange=safe(async()=>{check.disabled=true;const target=check.checked;try{await taskWork(()=>call('taskUpdate',task.id,{completed:target}));row.classList.toggle('completed',target);task.completed=target?1:0;}catch(e){check.checked=!target;throw e;}finally{check.disabled=false;}});
 const remove=document.createElement('button');remove.type='button';remove.className='task-delete';remove.title='删除任务';remove.setAttribute('aria-label','删除任务：'+task.text);
 remove.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>';
 remove.onclick=safe(async()=>{
  const pendingEdit=taskEdits.get(task.id);taskEdits.delete(task.id);remove.disabled=true;text.disabled=true;check.disabled=true;
  try{
   await taskWork(()=>call('taskDelete',task.id));
   for(const match of document.querySelectorAll('.task-row'))if(match.dataset.taskId===task.id){const container=match.parentElement;match.remove();const rows=[...container.querySelectorAll('.task-row')];rows.forEach((r,i)=>{r.querySelector('.task-number').textContent=(i+1)+'）';r.querySelector('.task-text').setAttribute('aria-label','任务 '+(i+1));});const next=container.querySelector('.task-add-form .task-number');if(next)next.textContent=(rows.length+1)+'）';}
  }catch(e){if(pendingEdit&&!taskEdits.has(task.id))taskEdits.set(task.id,pendingEdit);throw e;}
  finally{remove.disabled=false;text.disabled=false;check.disabled=false;}
 });
 row.append(check,number,text);if(task.origin_date){const badge=document.createElement('span');badge.className='task-origin';badge.textContent='延续自 '+task.origin_date.slice(5);badge.title='最初计划日期：'+task.origin_date;row.append(badge);}row.append(remove);return row;
}
async function addTaskFromForm(form,focus=true){
 if(form.saving)return form.saving;
 const input=form.querySelector('input'),button=form.querySelector('button'),value=input.value.trim(),d=form.dataset.date;
 if(!value)return;
 input.disabled=true;button.disabled=true;
 form.saving=taskWork(async()=>{await call('taskAdd',d,value);input.value='';const rows=await call('taskList',d,d);const parent=form.parentElement;if(parent?.isConnected){renderTaskDay(parent,d,rows);if(focus)parent.querySelector('.task-new-input').focus();}});
 try{await form.saving;}finally{input.disabled=false;button.disabled=false;form.saving=null;}
}
function renderTaskDay(container,d,rows){
 container.replaceChildren();container.dataset.date=d;
 rows.forEach((task,i)=>container.append(taskRow(task,i)));
 const form=document.createElement('form');form.className='task-add-form';form.dataset.date=d;
 const box=document.createElement('span');box.className='task-add-box';box.textContent='＋';
 const number=document.createElement('span');number.className='task-number';number.textContent=(rows.length+1)+'）';
 const input=document.createElement('input');input.className='task-new-input';input.maxLength=4000;input.placeholder=rows.length?'继续添加，回车下一条…':'添加任务，回车下一条…';input.setAttribute('aria-label',d+' 添加任务');
 const button=document.createElement('button');button.type='submit';button.textContent='添加';
 form.append(box,number,input,button);form.onsubmit=safe(async e=>{e.preventDefault();await addTaskFromForm(form);});container.append(form);
}
async function renderDailyTasks(d){const rows=await call('taskList',d,d);renderTaskDay($('daily-task-list'),d,rows);}
async function renderWeekTasks(reset=false){
 if(reset)weekAnchor=weekStart(today());
 const end=dateOffset(weekAnchor,6),tasks=await call('taskList',weekAnchor,end);
 $('week-task-range').textContent=`${weekAnchor} 至 ${end} · 周一至周日`;
 const host=$('week-task-list');host.replaceChildren();
 for(let i=0;i<7;i++){
  const d=dateOffset(weekAnchor,i),card=document.createElement('article');card.className='panel task-day-card';card.classList.toggle('is-today',d===today());
  const h=document.createElement('h2');h.textContent=`星期${'一二三四五六日'[i]} · ${d.slice(5)}`+(d===today()?' · 今天':'');
  const list=document.createElement('div');card.append(h,list);host.append(card);renderTaskDay(list,d,tasks.filter(t=>t.date===d));
 }
}
$('week-prev').onclick=safe(async()=>{await flush();weekAnchor=dateOffset(weekAnchor,-7);await renderWeekTasks();});
$('week-next').onclick=safe(async()=>{await flush();weekAnchor=dateOffset(weekAnchor,7);await renderWeekTasks();});
$('week-current').onclick=safe(async()=>{await flush();await renderWeekTasks(true);});
updateDateLimits();
