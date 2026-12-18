const base='http://127.0.0.1:8765';
async function api(p,b,s){const r=await fetch(base+'/api/game/'+p,{method:b?'POST':'GET',headers:{...(b?{'Content-Type':'application/json'}:{}),...(s?{Authorization:'Bearer '+s.token}:{})},body:b?JSON.stringify(b):undefined});const d=await r.json();if(!r.ok)throw Error(JSON.stringify(d));return d;}
const a=await api('create',{name:'測試同伴甲',groupName:'介面試玩小組',capacity:3}),b=await api('join',{name:'測試同伴乙',code:a.code});
const users=[a,b];for(let i=0;i<2;i++){await api('action',{code:a.code,type:'role',roleId:['ruth','naomi'][i]},users[i]);await api('action',{code:a.code,type:'ready',ready:true},users[i]);}
console.log('QA_ROOM='+a.code);
for(let k=0;k<400;k++){
 for(const s of users){const st=await api('state?code='+s.code,undefined,s);if(st.room.phase==='answers'){console.log('Companion players completed the session.');process.exit(0);}const me=st.members.find(m=>m.id===st.me.id);let body;if(st.room.phase==='intro'&&!me.ack)body={type:'intro'};if(st.room.phase==='round'&&st.room.step==='share'&&!me.shared)body={type:'share',round:st.room.round};if(st.room.phase==='round'&&st.room.step==='discuss'&&!me.submitted)body={type:'submit',round:st.room.round,body:'測試同伴以經文線索支持推論。',evidence:[st.current.cards[0].id]};if(body)await api('action',{code:s.code,...body},s);}
 await new Promise(r=>setTimeout(r,1500));
}
