import assert from 'node:assert/strict';
const base=process.env.TEST_ORIGIN||'http://127.0.0.1:8765',prefix='QA'+Date.now().toString(36);let checks=0;
async function call(path,body,session,status=200){const r=await fetch(base+'/api/game/'+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(session?{Authorization:'Bearer '+session.token}:{})},body:body?JSON.stringify(body):undefined});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));checks++;return d;}
async function create(cap=6,suffix=''){return call('create',{name:prefix+'P1'+suffix,groupName:prefix+suffix,capacity:cap},null,201);}
const a=await create(),users=[a];const roles=['ruth','naomi','boaz','steward','kinsman','elder'];
const joined=await Promise.all(Array.from({length:5},(_,i)=>call('join',{code:a.code,name:prefix+'P'+(i+2)},null,201)));users.push(...joined);
await call('join',{code:a.code,name:prefix+'overflow'},null,409);
const state=async s=>call('state?code='+s.code,undefined,s);
const action=(s,type,extra={},status=200)=>call('action',{code:s.code,type,...extra},s,status);
await action(users[0],'role',{roleId:'ruth'});
await action(users[1],'role',{roleId:'ruth'},409);
await Promise.all(users.slice(1).map((s,i)=>action(s,'role',{roleId:roles[i+1]})));
let snap=await state(a);assert.equal(snap.members.length,6);assert.equal(snap.me.role.id,'ruth');assert.equal(snap.me.role.clues.length,0);assert.equal(snap.answers,null);assert(!JSON.stringify(snap).includes('你很想替路得找到安身之處'));
await call('state?code='+a.code,undefined,{token:'0'.repeat(64)},401);
const b=await create(4,'B');await call('state?code='+b.code,undefined,a,401);
await Promise.all(users.map(s=>action(s,'ready',{ready:true})));
snap=await state(a);assert.equal(snap.room.phase,'intro');assert.equal(snap.bots.length,0);
await Promise.all(users.map(s=>action(s,'intro')));
for(let round=0;round<3;round++){
 snap=await state(a);assert.equal(snap.room.round,round);assert.equal(snap.room.step,'share');assert.equal(snap.me.role.clues.length,round+1);assert.equal(snap.current.cards.length,0);assert.equal(snap.answers,null);
 await action(a,'submit',{round,body:'提前猜測',evidence:[['A1','B1','C1'][round]]},409);
 if(round)await action(a,'share',{round:round-1},409);
 await Promise.all(users.map(s=>action(s,'share',{round})));
 snap=await state(a);assert.equal(snap.room.step,'discuss');assert.equal(snap.current.cards.length,3);assert.equal(snap.released.length,6);
 await action(a,'submit',{round,body:'缺少證據',evidence:[]},400);
 await Promise.all(users.map((s,i)=>action(s,'submit',{round,body:'測試推論 '+round+' '+i,evidence:[['A1','B1','C1'][round]]})));
}
snap=await state(a);assert.equal(snap.room.phase,'answers');assert.equal(snap.notes.length,18);assert.equal(snap.answers.rounds.length,3);
let bs=await state(b);assert.equal(bs.room.phase,'lobby');assert.equal(bs.members.length,1);assert.equal(bs.notes.length,0);
// Independent four-player room: automatic cast fills the remaining roles.
const b2=await call('join',{code:b.code,name:prefix+'B2'},null,201),b3=await call('join',{code:b.code,name:prefix+'B3'},null,201),b4=await call('join',{code:b.code,name:prefix+'B4'},null,201),group=[b,b2,b3,b4];
await Promise.all(group.map((s,i)=>action(s,'role',{roleId:roles[i]})));
await Promise.all(group.map(s=>action(s,'ready',{ready:true})));
bs=await state(b);assert.equal(bs.bots.length,2);
await Promise.all(group.map(s=>action(s,'intro')));bs=await state(b);assert.equal(bs.released.length,2);assert(bs.released.every(x=>x.system));
await Promise.all(group.map(s=>action(s,'share',{round:0})));bs=await state(b);assert.equal(bs.current.cards.length,3);
await action(b,'hint');bs=await state(b2);assert.equal(bs.room.hint,1);assert.equal(bs.current.hints.length,1);
for(const path of ['/mystery-data.js','/mystery-data.json','/mystery-host.pdf','/mystery-players.pdf']){const r=await fetch(base+path);assert.equal(r.status,404,path+' must not expose all-role materials');checks++;}
const page=await fetch(base+'/mystery');assert.equal(page.status,200);assert((await page.text()).includes('online.js'));
console.log(`PASS ${checks} HTTP checks: concurrent joining/claiming, full-room limits, private role scope, independent groups, stale actions, automatic hosting, three rounds, system cast, hints and spoiler protection.`);

const solo=await call('create',{mode:'solo',name:prefix+'Solo'},null,201);
await action(solo,'role',{roleId:'ruth'});
await action(solo,'ready',{ready:true});
assert.equal((await state(solo)).bots.length,5);
await action(solo,'intro');
for(let round=0;round<3;round++){
  await action(solo,'share',{round});
  await action(solo,'submit',{round,body:'個人驗收',evidence:[['A1','B1','C1'][round]]});
}
assert.equal((await state(solo)).room.phase,'answers');
const event=await call('create',{name:prefix,groupName:prefix,capacity:4,groupCount:5},null,201);
assert.equal((await call('groups?code='+event.snapshot.room.setCode)).groups.length,5);
console.log('PASS Solo three rounds and five-group activity');
