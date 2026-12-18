import { syncSheet } from './sheet-sync';
import story from './story.json';
const D=story,ROLES=D.roles.map(r=>r.id),CODE=/^[A-HJ-NP-Z2-9]{7}$/;
class GameError extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
const now=()=>Date.now(),rid=()=>crypto.randomUUID();
async function hash(s:string){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
function token(){return [...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');}
function code(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return [...crypto.getRandomValues(new Uint8Array(7))].map(x=>chars[x%32]).join('');}
function cleanName(v:unknown,label='暱稱'){if(typeof v!=='string')throw new GameError(`請填寫${label}`);const s=v.trim().replace(/[\u0000-\u001f\u007f]/g,'');if(!s||s.length>24)throw new GameError(`${label}需介於1至24字`);return s;}
function cleanCode(v:unknown){const s=String(v||'').trim().toUpperCase();if(!CODE.test(s))throw new GameError('請輸入7碼房間代碼');return s;}
const json=(v:any,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
async function room(db:any,c:string){const r=await db.prepare('SELECT * FROM game_rooms WHERE code=?').bind(c).first();if(!r)throw new GameError('找不到這個小組，請確認房間代碼',404);return r;}
async function auth(db:any,r:any,req:Request){const t=req.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];if(!t)throw new GameError('請先加入小組',401);const m=await db.prepare('SELECT * FROM game_members WHERE room_id=? AND token_hash=?').bind(r.id,await hash(t)).first();if(!m)throw new GameError('這個加入憑證已失效，請重新加入',401);if(m.last_seen<now()-45000)await db.prepare('UPDATE game_members SET last_seen=? WHERE id=?').bind(now(),m.id).run();return m;}
async function advance(db:any,id:string){const t=now();await db.batch([
 db.prepare("UPDATE game_rooms SET phase='intro',version=version+1,changed_at=? WHERE id=? AND phase='lobby' AND (SELECT count(*) FROM game_members WHERE room_id=game_rooms.id)=capacity AND (SELECT count(*) FROM game_members WHERE room_id=game_rooms.id AND role_id IS NOT NULL AND ready=1)=capacity").bind(t,id),
 db.prepare("UPDATE game_rooms SET phase='round',step='share',version=version+1,changed_at=? WHERE id=? AND phase='intro' AND (SELECT count(*) FROM game_progress WHERE room_id=game_rooms.id AND kind='intro' AND round=-1)=capacity").bind(t,id),
 db.prepare("UPDATE game_rooms SET step='discuss',version=version+1,changed_at=? WHERE id=? AND phase='round' AND step='share' AND (SELECT count(*) FROM game_progress WHERE room_id=game_rooms.id AND kind='share' AND round=game_rooms.round)=capacity").bind(t,id),
 db.prepare("UPDATE game_rooms SET phase=CASE WHEN round=2 THEN 'answers' ELSE 'round' END,round=CASE WHEN round=2 THEN 2 ELSE round+1 END,step='share',hint=0,version=version+1,changed_at=? WHERE id=? AND phase='round' AND step='discuss' AND (SELECT count(*) FROM game_notes WHERE room_id=game_rooms.id AND round=game_rooms.round)=capacity").bind(t,id)
]);}
async function snapshot(db:any,r:any,me:any){
 r=await db.prepare('SELECT * FROM game_rooms WHERE id=?').bind(r.id).first();
 const mm=(await db.prepare('SELECT id,name,role_id,ready,last_seen FROM game_members WHERE room_id=? ORDER BY joined_at,id').bind(r.id).all()).results;
 const pp=(await db.prepare('SELECT member_id,kind,round FROM game_progress WHERE room_id=?').bind(r.id).all()).results;
 const nn=(await db.prepare('SELECT member_id,round,body,evidence FROM game_notes WHERE room_id=? ORDER BY round,at').bind(r.id).all()).results;
 const my=mm.find((m:any)=>m.id===me.id),role=D.roles.find(x=>x.id===my.role_id);
 const used=mm.map((m:any)=>m.role_id),bots=D.roles.filter(x=>!used.includes(x.id));
 const everyone=mm.map((m:any)=>({id:m.id,name:m.name,roleId:m.role_id,ready:!!m.ready,online:m.id===me.id||m.last_seen>now()-70000,ack:pp.some((p:any)=>p.member_id===m.id&&p.kind==='intro'),shared:pp.some((p:any)=>p.member_id===m.id&&p.kind==='share'&&p.round===r.round),submitted:nn.some((n:any)=>n.member_id===m.id&&n.round===r.round)}));
 const phase=r.phase,round=r.round,started=phase!=='lobby';
 const myRole=role?{id:role.id,name:role.name,tag:role.tag,image:role.image,intro:role.intro,secret:role.secret,goal:role.goal,opening:role.opening,fact:role.fact,clues:started?role.clues.slice(0,round+1):[],questions:role.questions}:null;
 const releasesFor=(index:number)=>[
  ...everyone.filter((m:any)=>pp.some((p:any)=>p.member_id===m.id&&p.kind==='share'&&p.round===index)).map((m:any)=>({name:m.name,roleName:D.roles.find(x=>x.id===m.roleId)?.name,text:D.roles.find(x=>x.id===m.roleId)?.clues[index],system:false})),
  ...bots.map(b=>({name:'系統角色',roleName:b.name,text:b.clues[index],system:true}))
 ];
 const released=phase==='round'||phase==='answers'?releasesFor(round):[];
 const rr=D.rounds[round];
 const directions=[
  ['先追查誰准許路得留在這片田。','先查麥穗怎麼從禾捆到了路得的手中。'],
  ['先把波阿斯與更近親屬的資格排出順序。','先問贖地的提議增加了什麼條件。'],
  ['先辨認那隻鞋在交易中代表什麼。','先找出誰見證了城門口的承諾。']
 ];
 const decisionFor=(index:number)=>bots.length?{
  role:bots[index%bots.length].name,
  text:directions[index][(r.code.charCodeAt(index)+index)%2]
 }:null;const canEvidence=phase==='answers'||phase==='round'&&r.step==='discuss';
 return {room:{code:r.code,setCode:r.set_code,name:r.name,capacity:r.capacity,mode:r.capacity===1?'solo':'group',phase,round,step:r.step,hint:r.hint,version:r.version,changedAt:r.changed_at},me:{id:me.id,name:my.name,role:myRole},roles:D.roles.map(x=>({id:x.id,name:x.name,tag:x.tag})),members:everyone,bots:started?bots.map(b=>({id:b.id,name:b.name,tag:b.tag})):[],released,
 intro:phase==='intro'?{setup:D.setup,rules:D.rules,disclosure:D.disclosure}:null,
 current:phase==='round'?{systemDecision:decisionFor(round),title:rr.title,image:rr.image,time:rr.time,opening:rr.opening,bridge:round>0?D.rounds[round-1].bridge:null,goal:rr.goal,questions:rr.questions,cards:canEvidence?rr.cards:[],hints:r.hint?[rr.release,`請把推論連回${rr.evidence.split('；')[0]}，並說明證據能支持什麼。`,rr.questions.join(' ')].slice(0,r.hint):[]}:null,
 notes:nn.filter((n:any)=>n.round<round||canEvidence&&n.round===round).map((n:any)=>({memberId:n.member_id,name:mm.find((m:any)=>m.id===n.member_id)?.name||'組員',round:n.round,body:n.body,evidence:JSON.parse(n.evidence)})),
 answers:phase==='answers'?{rounds:D.rounds.map((x,i)=>({title:x.title,image:x.image,answer:x.answer,evidence:x.evidence,cards:x.cards.map(({id,title})=>({id,title})),shares:releasesFor(i),systemDecision:decisionFor(i)})),epilogue:D.epilogue,reflection:D.reflection,theology:D.theology}:null};
}
async function limited(db:any,req:Request,suffix:string,max:number){const ip=req.headers.get('cf-connecting-ip')||req.headers.get('x-real-ip')||'local';const key=await hash(`${ip}:${suffix}:${Math.floor(now()/900000)}`);const v=await db.prepare('INSERT INTO game_rate(id,count) VALUES(?,1) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count').bind(key).first();if(v.count>max)throw new GameError('操作較頻繁，請稍後再試',429);}
async function adminReport(db:D1Database,code?:string,page=0){
 if(code){
  const r=await room(db,code);
  const reports=await db.batch([
   db.prepare('SELECT id,name,role_id AS roleId,joined_at AS joinedAt,last_seen AS lastSeen FROM game_members WHERE room_id=? ORDER BY joined_at').bind(r.id),
   db.prepare('SELECT member_id AS memberId,round,body,evidence,at FROM game_notes WHERE room_id=? ORDER BY round,at').bind(r.id),
   db.prepare("SELECT member_id AS memberId,kind,phase,round,step,at FROM game_visits WHERE room_id=? UNION ALL SELECT member_id,kind,CASE WHEN kind='intro' THEN 'intro' ELSE 'round' END,round,'share',at FROM game_progress WHERE room_id=? ORDER BY at DESC LIMIT 101 OFFSET ?").bind(r.id,r.id,page*100)
  ]);
  return {code,name:r.name,phase:r.phase,members:reports[0].results,notes:reports[1].results,events:reports[2].results.slice(0,100),more:reports[2].results.length>100};
 }
 const result=await db.prepare(`SELECT r.code,r.name,r.phase,r.capacity,r.round,r.step,r.created_at AS createdAt,
  (SELECT count(*) FROM game_members m WHERE m.room_id=r.id) AS players
  FROM game_rooms r ORDER BY r.created_at DESC,r.id DESC LIMIT 31 OFFSET ?`).bind(page*30).all();
 return {rooms:result.results.slice(0,30),more:result.results.length>30};
}
async function recordVisit(db:D1Database,room:{id:string},member:{id:string},kind:string,state:{phase:string;round:number;step:string}){
 await db.prepare('INSERT INTO game_visits(id,room_id,member_id,kind,phase,round,step,at) VALUES(?,?,?,?,?,?,?,?)')
  .bind(rid(),room.id,member.id,kind,state.phase,state.round,state.step,now()).run();
}
export async function handle(req:Request,db:any,sheet?:{url?:string;secret?:string},adminPassword?:string){try{
 if(!db)throw new GameError('小組服務正在準備，請稍後再試',503);
 const u=new URL(req.url),path=u.pathname.replace(/^\/api\/game\/?/,'');
 if(req.method==='POST'){
  const origin=req.headers.get('origin');if(origin&&origin!==u.origin||req.headers.get('sec-fetch-site')==='cross-site')throw new GameError('請從遊戲頁面操作',403);
  if(!req.headers.get('content-type')?.includes('application/json'))throw new GameError('請傳送JSON資料',415);
  if(+(req.headers.get('content-length')||0)>10000)throw new GameError('內容太長',413);
 }
 if(req.method==='POST'&&path==='admin'){
  if(!adminPassword)throw new GameError('管理者功能尚未啟用',503);
  await limited(db,req,'admin',60);
  const raw=await req.text();
  if(raw.length>4000)throw new GameError('內容太長',413);
  const body=JSON.parse(raw);
  if(typeof body.password!=='string'||body.password.length>128)throw new GameError('請輸入管理密碼',401);
  const [actual,expected]=await Promise.all([hash(body.password),hash(adminPassword)]);
  const mismatch=[...actual].reduce((n,ch,i)=>n|(ch.charCodeAt(0)^expected.charCodeAt(i)),0);
  if(mismatch){
   await limited(db,req,'admin-failure',5);
   throw new GameError('管理密碼不正確',401);
  }
  const page=Number(body.page??0);
  if(!Number.isSafeInteger(page)||page<0||page>100000)throw new GameError('頁次不正確');
  return json(await adminReport(db,body.code?cleanCode(body.code):undefined,page));
 }
 if(req.method==='POST'&&(path==='create'||path==='join')){
  await limited(db,req,path,30);const raw=await req.text();if(raw.length>10000)throw new GameError('內容太長',413);const b=JSON.parse(raw),name=cleanName(b.name),secret=token(),id=rid(),t=now();let r;
  if(path==='create'){
   const solo=b.mode==='solo';
   const capacity=solo?1:Number(b.capacity);
   const count=solo?1:Number(b.groupCount??1);
   if(!solo && ![4,5,6].includes(capacity))throw new GameError('每組需要4至6位玩家');
   if(!Number.isInteger(count)||count<1||count>5)throw new GameError('請選擇1至5組');
   const groupName=solo?'個人闖關':cleanName(b.groupName,'活動名稱');
   const groups=Array.from({length:count},(_,i)=>({
    id:rid(),code:code(),name:count===1?groupName:`${groupName} · 第${i+1}組`
   }));
   const first=groups[0];
   await db.batch([
    ...groups.map(group=>db.prepare('INSERT INTO game_rooms(id,code,name,capacity,created_at,changed_at,set_code) VALUES(?,?,?,?,?,?,?)').bind(group.id,group.code,group.name,capacity,t,t,solo?null:first.code)),
    db.prepare('INSERT INTO game_members(id,room_id,token_hash,name,joined_at,last_seen) VALUES(?,?,?,?,?,?)').bind(id,first.id,await hash(secret),name,t,t)
   ]);
   r=await room(db,first.code);
  }else{
   r=await room(db,cleanCode(b.code));if(r.capacity===1)throw new GameError('這是個人闖關',409);if(r.phase!=='lobby')throw new GameError('這組已經開始，請原組員使用原裝置恢復連線',409);
   try{const result=await db.prepare("INSERT INTO game_members(id,room_id,token_hash,name,joined_at,last_seen) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM game_rooms WHERE id=? AND phase='lobby' AND (SELECT count(*) FROM game_members WHERE room_id=?)<capacity)").bind(id,r.id,await hash(secret),name,t,t,r.id,r.id).run();if(!result.meta.changes)throw new GameError('這個小組已額滿或已經開始',409);}catch(e:any){if(e instanceof GameError)throw e;if(String(e).includes('UNIQUE'))throw new GameError('組內已有這個暱稱，請換一個',409);throw e;}
  }
  const state=await snapshot(db,r,{id});
  try{await recordVisit(db,r,{id},'play',state.room);}catch(error){console.error('game_visit_error',String(error));}
  return json({token:secret,code:r.code,snapshot:state},201);
 }
 if(req.method==='GET'&&path==='groups'){
  const setCode=cleanCode(u.searchParams.get('code'));
  const groups=await db.prepare(`SELECT r.code,r.name,r.capacity,r.phase,
   (SELECT count(*) FROM game_members m WHERE m.room_id=r.id) AS players
   FROM game_rooms r WHERE r.set_code=? ORDER BY r.name`).bind(setCode).all();
  if(!groups.results.length)throw new GameError('找不到活動，請檢查邀請連結',404);
  return json({groups:groups.results});
 }
 if(req.method==='GET'&&path==='state'){
  const r=await room(db,cleanCode(u.searchParams.get('code'))),m=await auth(db,r,req);await advance(db,r.id);await syncSheet(db,r.id,m.id,sheet);
  const state=await snapshot(db,r,m);
  const visit=u.searchParams.get('visit');
  if(visit==='play'||visit==='review'){
   try{await recordVisit(db,r,m,visit,state.room);}catch(error){console.error('game_visit_error',String(error));}
  }
  return json(state);
 }
 if(req.method==='POST'&&path==='action'){
  const raw=await req.text();if(raw.length>10000)throw new GameError('內容太長',413);const b=JSON.parse(raw),r=await room(db,cleanCode(b.code)),m=await auth(db,r,req);const scope=(phase:string,step?:string)=>{if(r.phase!==phase||step&&r.step!==step)throw new GameError('小組進度已改變，請重新整理狀態',409);};
  if(b.type==='role'){
   scope('lobby');if(!ROLES.includes(b.roleId))throw new GameError('請選擇有效角色');try{await db.prepare("UPDATE game_members SET role_id=?,ready=0 WHERE id=? AND EXISTS(SELECT 1 FROM game_rooms WHERE id=? AND phase='lobby')").bind(b.roleId,m.id,r.id).run();}catch(e:any){if(String(e).includes('UNIQUE'))throw new GameError('這個角色剛被其他組員選走，請選別的角色',409);throw e;}
  }else if(b.type==='ready'){
   scope('lobby');if(!m.role_id)throw new GameError('請先選角色');await db.prepare("UPDATE game_members SET ready=? WHERE id=? AND EXISTS(SELECT 1 FROM game_rooms WHERE id=? AND phase='lobby')").bind(b.ready?1:0,m.id,r.id).run();
  }else if(b.type==='intro'||b.type==='share'){
   scope(b.type==='intro'?'intro':'round',b.type==='share'?'share':undefined);if(b.type==='share'&&b.round!==r.round)throw new GameError('輪次已更新，請重新查看角色資訊',409);const rn=b.type==='intro'?-1:r.round;
   await db.prepare('INSERT OR IGNORE INTO game_progress(room_id,member_id,kind,round,at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM game_rooms WHERE id=? AND phase=? AND round=? AND step=?)').bind(r.id,m.id,b.type,rn,now(),r.id,r.phase,r.round,r.step).run();
  }else if(b.type==='submit'){
   scope('round','discuss');if(b.round!==r.round)throw new GameError('輪次已更新，請查看目前的問題',409);if(typeof b.body!=='string'||b.body.trim().length<2||b.body.length>1500)throw new GameError('請用2至1500字寫下推論');const ids=D.rounds[r.round].cards.map(c=>c.id);if(!Array.isArray(b.evidence)||!b.evidence.length||b.evidence.some((x:any)=>!ids.includes(x)))throw new GameError('請勾選至少一張本輪證據卡');
   await db.prepare("INSERT INTO game_notes(room_id,member_id,round,body,evidence,at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM game_rooms WHERE id=? AND phase='round' AND step='discuss' AND round=?) ON CONFLICT(room_id,member_id,round) DO UPDATE SET body=excluded.body,evidence=excluded.evidence,at=excluded.at,sheet_synced_at=NULL,sheet_attempt_at=NULL").bind(r.id,m.id,r.round,b.body.trim(),JSON.stringify([...new Set(b.evidence)]),now(),r.id,r.round).run();
  }else if(b.type==='hint'){
   scope('round');await db.prepare("UPDATE game_rooms SET hint=min(hint+1,3) WHERE id=? AND phase='round' AND round=?").bind(r.id,r.round).run();
  }else if(b.type==='leave'){
   scope('lobby');await db.prepare("DELETE FROM game_members WHERE id=? AND EXISTS(SELECT 1 FROM game_rooms WHERE id=? AND phase='lobby')").bind(m.id,r.id).run();return json({left:true});
  }else throw new GameError('不支援這個操作');
  await advance(db,r.id);await syncSheet(db,r.id,m.id,sheet);return json(await snapshot(db,r,m));
 }
 return json({error:'找不到這個功能'},404);
 }catch(e:any){if(e instanceof GameError)return json({error:e.message},e.status);if(e instanceof SyntaxError)return json({error:'資料格式不正確'},400);console.error('game_api_error',String(e?.message||e));return json({error:'小組服務暫時無法回應，請稍後重試'},500);}}
