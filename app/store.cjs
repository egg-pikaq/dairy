const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const fields = ['title','done','thoughts','flow','free','tags'];
function validDate(d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) && new Date(d+'T12:00:00Z').toISOString().slice(0,10) === d; }
function localToday(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
class Store {
 constructor(root) {
  this.root=root; if(root!==':memory:')fs.mkdirSync(root,{recursive:true}); this.db=new DatabaseSync(root===':memory:'?root:path.join(root,'diary.sqlite'));
  this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
   CREATE TABLE IF NOT EXISTS entries(date TEXT PRIMARY KEY,title TEXT NOT NULL DEFAULT '',done TEXT NOT NULL DEFAULT '',thoughts TEXT NOT NULL DEFAULT '',flow TEXT NOT NULL DEFAULT '',free TEXT NOT NULL DEFAULT '',tags TEXT NOT NULL DEFAULT '',updated TEXT NOT NULL,deleted INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,date TEXT NOT NULL,text TEXT NOT NULL,completed INTEGER NOT NULL DEFAULT 0,position INTEGER NOT NULL,updated TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS tasks_by_date ON tasks(date,position);`);
  if(!this.db.prepare('PRAGMA table_info(tasks)').all().some(c=>c.name==='origin_date'))this.db.exec("ALTER TABLE tasks ADD COLUMN origin_date TEXT NOT NULL DEFAULT ''");
  this.db.exec('CREATE INDEX IF NOT EXISTS tasks_pending_date ON tasks(completed,date)');
 }
 getSetting(k,fallback='') { return this.db.prepare('SELECT value FROM settings WHERE key=?').get(k)?.value ?? fallback; }
 setting(k,v) { this.db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(k,String(v)); }
 setPassword(password) { if(typeof password!=='string'||password.length<6||password.length>128) throw Error('密码长度需要在 6 到 128 位之间'); const salt=crypto.randomBytes(16); const hash=crypto.scryptSync(password,salt,64); this.setting('password',JSON.stringify({salt:salt.toString('hex'),hash:hash.toString('hex')})); }
 verify(password) { if(typeof password!=='string'||password.length>128) return false; const p=JSON.parse(this.getSetting('password')); return crypto.timingSafeEqual(crypto.scryptSync(password,Buffer.from(p.salt,'hex'),64),Buffer.from(p.hash,'hex')); }
 list(deleted=false) { return this.db.prepare('SELECT * FROM entries WHERE deleted=? ORDER BY date DESC').all(deleted?1:0); }
 get(date) { if(!validDate(date)) throw Error('日期无效'); return this.db.prepare('SELECT * FROM entries WHERE date=? AND deleted=0').get(date) || {date,...Object.fromEntries(fields.map(f=>[f,'']))}; }
 save(e) { if(!e||!validDate(e.date)) throw Error('日期无效'); if(e.date>localToday())throw Error('不能填写未来日期的日记，请在本周任务中安排计划'); const vals=fields.map(f=>{if(typeof e[f]!=='string'||e[f].length>(f==='free'?800000:200000)) throw Error('内容过长或格式错误');return e[f];}); const old=this.db.prepare('SELECT deleted FROM entries WHERE date=?').get(e.date); if(old?.deleted) throw Error('该日期的日记在回收站，请先恢复');
  if(!old && vals.every(v=>!v.trim())) return this.get(e.date);
  const updated=new Date().toISOString(); this.db.prepare(`INSERT INTO entries(date,${fields.join(',')},updated) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET ${fields.map(f=>`${f}=excluded.${f}`).join(',')},updated=excluded.updated`).run(e.date,...vals,updated); return this.get(e.date);
 }
 trash(date,restore=false) { if(!validDate(date)) throw Error('日期无效'); this.db.prepare('UPDATE entries SET deleted=?,updated=? WHERE date=?').run(restore?0:1,new Date().toISOString(),date); }
 listTasks(from,to=from){if(!validDate(from)||!validDate(to)||from>to)throw Error('任务日期无效');this.rolloverTasks();return this.db.prepare("SELECT * FROM tasks WHERE date>=? AND date<=? ORDER BY date,CASE WHEN origin_date<>'' THEN 0 ELSE 1 END,position,id").all(from,to);}
 addTask(date,text){if(!validDate(date))throw Error('任务日期无效');if(typeof text!=='string'||!text.trim()||text.length>4000)throw Error('任务需要填写内容，最多 4000 字');const id=crypto.randomUUID();const position=this.db.prepare('SELECT COALESCE(MAX(position),0)+1 AS n FROM tasks WHERE date=?').get(date).n;this.db.prepare('INSERT INTO tasks(id,date,text,completed,position,updated) VALUES(?,?,?,0,?,?)').run(id,date,text.trim(),position,new Date().toISOString());return this.db.prepare('SELECT * FROM tasks WHERE id=?').get(id);}
 updateTask(id,patch){if(typeof id!=='string'||!patch||typeof patch!=='object')throw Error('任务格式无效');const task=this.db.prepare('SELECT * FROM tasks WHERE id=?').get(id);if(!task)throw Error('任务不存在');if(patch.text!==undefined){if(typeof patch.text!=='string'||!patch.text.trim()||patch.text.length>4000)throw Error('任务需要填写内容，最多 4000 字');task.text=patch.text.trim();}if(patch.completed!==undefined){if(typeof patch.completed!=='boolean')throw Error('任务状态无效');task.completed=patch.completed?1:0;}this.db.prepare('UPDATE tasks SET text=?,completed=?,updated=? WHERE id=?').run(task.text,task.completed,new Date().toISOString(),id);return this.db.prepare('SELECT * FROM tasks WHERE id=?').get(id);}
 backup(force=false) { const dir=path.join(this.root,'backups'); fs.mkdirSync(dir,{recursive:true}); const day=new Date().toISOString().slice(0,10); const dest=path.join(dir,force?`manual-${Date.now()}.sqlite`:`daily-${day}.sqlite`); if(!fs.existsSync(dest)) this.db.exec(`VACUUM INTO '${dest.replaceAll("'","''")}'`); const daily=fs.readdirSync(dir).filter(x=>x.startsWith('daily-')).sort().reverse(); for(const x of daily.slice(30)) fs.unlinkSync(path.join(dir,x)); return dest; }
 rolloverTasks(day=localToday()){
  if(!validDate(day))throw Error('任务日期无效');
  if(!this.db.prepare('SELECT 1 FROM tasks WHERE completed=0 AND date<? LIMIT 1').get(day))return 0;
  this.db.exec('BEGIN IMMEDIATE');
  try{const rows=this.db.prepare('SELECT * FROM tasks WHERE completed=0 AND date<? ORDER BY date,position,id').all(day);let position=this.db.prepare('SELECT COALESCE(MAX(position),0) AS n FROM tasks WHERE date=?').get(day).n;const move=this.db.prepare("UPDATE tasks SET origin_date=CASE WHEN origin_date='' THEN date ELSE origin_date END,date=?,position=?,updated=? WHERE id=?");const now=new Date().toISOString();for(const task of rows)move.run(day,++position,now,task.id);this.db.exec('COMMIT');return rows.length;}catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 deleteTask(id){if(typeof id!=='string'||!id||id.length>100)throw Error('任务编号无效');return this.db.prepare('DELETE FROM tasks WHERE id=?').run(id).changes>0;}
 close() { this.db.close(); }
}
function terms(q) { const words=(q.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g)||[]); return [...new Set(words.flatMap(w=> /^[\u3400-\u9fff]+$/.test(w)&&w.length>2 ? Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2)): [w]))]; }
function rank(entries,query) { const ts=terms(query); return entries.map(e=> {const t=fields.map(f=>e[f]).join('\n').toLowerCase(); return {entry:e,score:ts.reduce((n,s)=>n+(t.includes(s)?1:0),0)+(query.includes(e.date)?20:0)};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.entry.date.localeCompare(a.entry.date)).map(x=>x.entry); }
function previewEntries(all,q,mode,from,to){
 if(typeof q!=='string'||!q.trim()||q.length>4000)throw Error('请输入问题（最多 4000 字）');
 if(!['search','summary'].includes(mode))throw Error('查询模式无效');
 if(from&&!validDate(from)||to&&!validDate(to))throw Error('日期无效');
 if(from&&to&&from>to)throw Error('开始日期不能晚于结束日期');
 const scope=all.filter(e=>(!from||e.date>=from)&&(!to||e.date<=to));
 const matches=mode==='summary'?scope:rank(scope,q);
 const fallback=mode==='search'&&matches.length===0&&scope.length>0;
 const candidates=fallback?scope:matches;
 let budget=48000;const selected=[];
 for(const e of candidates.slice(0,mode==='summary'?90:16)){
  if(budget<500)break;
  const text=`标题: ${e.title}\n标签: ${e.tags}\n正文:\n`+['done','thoughts','flow','free'].map(k=>e[k]||'').filter(Boolean).join('\n\n');
  const content=text.slice(0,Math.min(10000,budget));budget-=content.length;
  selected.push({date:e.date,text:content,truncated:content.length<text.length});
 }
 return {total:scope.length,matched:matches.length,fallback,selected,limited:selected.length<candidates.length||selected.some(x=>x.truncated)};
}
module.exports={Store,fields,validDate,rank,previewEntries};
