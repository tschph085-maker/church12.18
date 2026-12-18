(function(){
'use strict';
const $=s=>document.querySelector(s),screen=$('#screen'),modal=$('#modal'),storageKey='ruth-online-sessions-v1',draftKey='ruth-online-drafts-v1',reviewKey='ruth-online-reviews-v1';
let adminPassword='';
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let sessions={},drafts={},reviews={},active=null,view=null,signature='',polling=false,busy=false,returnFocus=null,toastTimer;
try{sessions=JSON.parse(localStorage.getItem(storageKey)||'{}')||{};drafts=JSON.parse(localStorage.getItem(draftKey)||'{}')||{};reviews=JSON.parse(localStorage.getItem(reviewKey)||'{}')||{};}catch{}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify(sessions));localStorage.setItem(draftKey,JSON.stringify(drafts));localStorage.setItem(reviewKey,JSON.stringify(reviews));}catch{}}
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),4500);}
function show(t,s){returnFocus=document.activeElement;$('#modalTitle').textContent=t;$('#modalBody').innerHTML=s;if(!modal.open)modal.showModal();$('#closeModal').focus();}
function connection(s){$('#connection').textContent=s;}
async function api(path,body,credential=active){const init={headers:{},cache:'no-store'};if(credential?.token)init.headers.Authorization='Bearer '+credential.token;if(body!==undefined){init.method='POST';init.headers['Content-Type']='application/json';init.body=JSON.stringify(body);}let response;try{response=await fetch('/api/game/'+path,init);}catch{throw Error('連線中斷，請確認網路後再試。你的角色仍會保留。');}let data;try{data=await response.json();}catch{throw Error('服務暫時無法回應，請稍後再試。');}if(!response.ok){const e=Error(data.error||'操作未完成');e.status=response.status;throw e;}return data;}
function entry(mode){
 adminPassword='';
 view=null;
 signature='';
 $('#myRole').hidden=true;
 connection('線上劇本');
 $('.landscape').style.backgroundImage="url('/scenes/07-gate.jpg')";
 const query=new URL(location.href).searchParams;
 const roomCode=query.get('room')||'';
 const eventCode=query.get('event')||'';
 mode=mode||(roomCode||eventCode?'group':'menu');
 const hero='<section class="o-hero"><p class="eyebrow">路得記角色推理</p><h1>麥穗與那隻鞋</h1><p>從麥田走到城門，跟著角色的線索拼出故事。</p></section>';
 if(mode==='menu'){
  screen.innerHTML=hero+`<div class="entry-grid">
   <section class="entry"><h2>小組模式</h2><p>建立1至5組。每組4至6人，各自選角，由系統補位。</p><button class="primary" id="groupMode">進入小組模式</button></section>
   <section class="entry"><h2>個人闖關</h2><p>選一位角色，讓系統扮演其他人物，陪你推理三輪。</p><button class="primary" id="soloMode">開始個人闖關</button></section>
  </div>${reviewSection()}`;
  $('#groupMode').onclick=()=>entry('group');
  $('#soloMode').onclick=()=>entry('solo');
 }else if(mode==='admin'){
  adminLogin();
 }else if(mode==='review'){
  screen.innerHTML=hero+'<button class="quiet" id="modeBack">回到模式選擇</button>'+reviewSection(true);
 }else if(mode==='solo'){
  screen.innerHTML=hero+`<button class="quiet" id="modeBack">回到模式選擇</button>
  <div class="entry-grid"><form class="entry" id="soloForm"><h2>個人闖關</h2>
  <label class="field-label" for="soloName">你的暱稱</label><input class="input" id="soloName" maxlength="24" required>
  <div class="actions"><button class="primary">前往選角</button></div></form></div>`;
  $('#soloForm').onsubmit=e=>{e.preventDefault();join('create',{mode:'solo',name:$('#soloName').value});};
 }else{
  screen.innerHTML=hero+`<button class="quiet" id="modeBack">回到模式選擇</button><div class="entry-grid">
   ${roomCode||eventCode?'':`<form class="entry" id="createForm"><h2>建立小組活動</h2>
   <label class="field-label" for="groupName">活動名稱</label><input class="input" id="groupName" maxlength="24" required>
   <label class="field-label" for="createName">你的暱稱</label><input class="input" id="createName" maxlength="24" required>
   <label class="field-label" for="groupCount">分成幾組？</label><select class="select" id="groupCount">${[1,2,3,4,5].map(n=>`<option value="${n}">${n}組</option>`).join('')}</select>
   <label class="field-label" for="capacity">每組玩家人數</label><select class="select" id="capacity">${[4,5,6].map(n=>`<option value="${n}">${n}人</option>`).join('')}</select>
   <div class="actions"><button class="primary">建立並加入第一組</button></div></form>`}
   ${roomCode||eventCode?`<form class="entry" id="joinForm"><h2>加入小組</h2>
   <label class="field-label" for="joinName">你的暱稱</label><input class="input" id="joinName" maxlength="24" required>
   <div id="roomPicker"><input type="hidden" id="roomCode" value="${h(roomCode)}"></div>
   <div class="actions"><button class="primary" id="joinButton">前往選角</button></div></form>`:''}</div>${resumeButtons()}`;
  if($('#createForm'))$('#createForm').onsubmit=e=>{e.preventDefault();join('create',{groupName:$('#groupName').value,name:$('#createName').value,capacity:+$('#capacity').value,groupCount:+$('#groupCount').value});};
  if($('#joinForm'))$('#joinForm').onsubmit=e=>{e.preventDefault();join('join',{code:$('#roomCode').value.trim().toUpperCase(),name:$('#joinName').value});};
  if(eventCode)loadGroups(eventCode,$('#roomPicker'));
 }
 $('#adminEntry')?.addEventListener('click',()=>entry('admin'));
 $('#reviewAll')?.addEventListener('click',openReview);
 $('#modeBack')?.addEventListener('click',()=>{history.replaceState(null,'','/mystery');entry('menu');});
 document.querySelectorAll('[data-review-game]').forEach(button=>button.onclick=()=>reviewGame(button.dataset.reviewGame));
 document.querySelectorAll('[data-resume]').forEach(b=>b.onclick=()=>restore(b.dataset.resume));
}
function openReview(){
 active=null;
 history.replaceState(null,'','/mystery?view=review');
 entry('review');
 screen.focus({preventScroll:true});
 $('#review').scrollIntoView({block:'start'});
}
function reviewSection(expanded=false){
 const games=Object.keys(sessions).filter(k=>/^[A-HJ-NP-Z2-9]{7}$/.test(k))
  .sort((a,b)=>(reviews[b]?.visitedAt||reviews[b]?.updated||0)-(reviews[a]?.visitedAt||reviews[a]?.updated||0));
 const labels={lobby:'選角中',intro:'開場',round:'進行中',answers:'已完成'};
 return `<section class="o-panel review-panel" id="review"><h2>回顧專區</h2>
  <p>查看遊戲進度、推論、證據與瀏覽記錄。個人回顧限原瀏覽器查看，管理者可查看各場次的遊戲紀錄。</p>
  ${games.length?`<ul class="review-list">${games.slice(0,expanded?games.length:4).map(code=>{
   const game=reviews[code];
   return `<li><button class="quiet" data-review-game="${h(code)}"><strong>${h(game?.title||code)}</strong><span>${game?.nickname?h(game.nickname)+' · ':''}${h(game?.role||'')}${game?.role?' · ':''}${h(labels[game?.phase]||'查看進度')}${game?.phase==='round'?` · 第${game.round+1}輪`:''}${game?.visitedAt?' · 最近開啟 '+historyDate(game.visitedAt):''}</span></button></li>`;
  }).join('')}</ul>`:'<p class="smallnote">這個瀏覽器還沒有遊戲紀錄。</p>'}
  ${expanded?'<p><button class="quiet" id="adminEntry">管理者登入</button></p>':''}
  ${!expanded&&games.length>4?'<button class="quiet" id="reviewAll">看全部紀錄</button>':''}</section>`;
}
async function reviewGame(code){
 const session=sessions[code];
 if(!session)return;
 screen.innerHTML='<p class="loading" id="reviewLoading">正在讀取遊戲紀錄……</p>';
 const loading=$('#reviewLoading');
 try{
  const data=await api('state?code='+code+'&visit=review',undefined,session);
  if(!loading.isConnected)return;
  view=data;
  rememberProgress(data,'review');
  const r=data.room;
  const title=r.mode==='solo'?'個人闖關':r.name;
  const rounds=r.phase==='round'?r.round+1:0;
  screen.innerHTML=`<button class="quiet" id="backReview">回到回顧專區</button>
   <h1>${h(title)}</h1>${data.answers?decisionMap()+reflectionHTML():`<section class="answer-block">
   <h2>目前的紀錄</h2><p>${h(data.me.name)} · ${h(data.me.role?.name||'尚未選角')}</p>
   ${Array.from({length:rounds},(_,i)=>`<details open><summary>第 ${i+1} 輪推論</summary>${notesHTML(i)}</details>`).join('')}
   ${rounds?'':'<p>尚未提交各輪的推論。</p>'}</section>`}
   ${historyHTML(reviews[code])}<button class="primary" id="resumeReview">${data.answers?'查看揭曉與思考題':'繼續遊戲'}</button>`;
  $('#backReview').onclick=openReview;
  $('#resumeReview').onclick=()=>restore(code);
  screen.focus({preventScroll:true});
  window.scrollTo(0,0);
 }catch(error){
  if(!loading.isConnected)return;
  openReview();
  toast(error.message);
 }
}
function adminLogin(){
 screen.innerHTML=`<button class="quiet" id="adminExit">回到回顧專區</button><form class="entry review-panel" id="adminForm">
 <h1>管理者登入</h1><label class="field-label" for="adminPassword">管理密碼</label>
 <input class="input" id="adminPassword" type="password" autocomplete="current-password" maxlength="128" required>
 <div class="actions"><button class="primary">登入</button></div></form>`;
 $('#adminExit').onclick=openReview;
 $('#adminForm').onsubmit=event=>{
  event.preventDefault();
  adminPassword=$('#adminPassword').value;
  adminReport();
 };
}
async function adminReport(code,page=0){
 const password=adminPassword;
 const requestMarker=document.createElement('p');
 requestMarker.className='loading';
 requestMarker.textContent='正在讀取遊戲紀錄……';
 screen.replaceChildren(requestMarker);
 try{
  const data=await api('admin',{password,code,page},null);
  if(!requestMarker.isConnected||adminPassword!==password)return;
  const panel=code?adminRoom(data):`<h1>遊戲管理</h1>
   ${data.rooms.length?`<ul class="review-list">${data.rooms.map(room=>`<li><button class="quiet" data-admin-room="${h(room.code)}">
   <strong>${h(room.name)} · ${h(room.code)}</strong><span>${room.players}/${room.capacity} 人 · ${h(progressLabel(room))} · ${historyDate(room.createdAt)}</span></button></li>`).join('')}</ul>`:'<p>目前沒有場次。</p>'}`;
  screen.innerHTML=`<div class="actions"><button class="quiet" id="adminExit">登出並返回回顧</button>
   ${code?'<button class="quiet" id="adminBack">所有場次</button>':''}</div>${panel}
   <div class="actions">${page?'<button class="quiet" id="adminPrev">上一頁</button>':''}
   ${data.more?'<button class="quiet" id="adminNext">下一頁</button>':''}</div>`;
  $('#adminExit').onclick=openReview;
  $('#adminBack')?.addEventListener('click',()=>adminReport());
  $('#adminPrev')?.addEventListener('click',()=>adminReport(code,page-1));
  $('#adminNext')?.addEventListener('click',()=>adminReport(code,page+1));
  document.querySelectorAll('[data-admin-room]').forEach(button=>button.onclick=()=>adminReport(button.dataset.adminRoom));
  screen.focus();
 }catch(error){
  if(!requestMarker.isConnected)return;
  adminPassword='';
  adminLogin();
  toast(error.message);
 }
}
function adminRoom(data){
 const players=new Map(data.members.map(member=>[member.id,member.name]));
 const roles={ruth:'路得',naomi:'拿俄米',boaz:'波阿斯',steward:'田間管事',kinsman:'更近的親屬',elder:'城門長老'};
 return `<h1>${h(data.name)} · ${h(data.code)}</h1>
 <section class="answer-block"><h2>玩家與角色</h2><ul class="visit-list">${data.members.map(member=>`<li>
 <strong>${h(member.name)}</strong><span>${h(roles[member.roleId]||'尚未選角')} · 加入於 ${historyDate(member.joinedAt)}</span></li>`).join('')}</ul></section>
 <section class="answer-block"><h2>提交的推論與證據</h2>${data.notes.length?data.notes.map(note=>`<article class="submitted-note">
 <h3>第 ${note.round+1} 輪 · ${h(players.get(note.memberId))} · ${historyDate(note.at)}</h3>
 <p>${h(note.body)}</p><small>依據 ${JSON.parse(note.evidence).map(h).join('、')}</small></article>`).join(''):'<p>尚未有人提交。</p>'}</section>
 <section class="answer-block"><h2>玩家瀏覽與遊戲進度</h2>
 ${data.events.length?`<ol class="visit-list">${data.events.map(event=>`<li><time>${historyDate(event.at)}</time>
 <strong>${h(players.get(event.memberId))}</strong><span>${h(({review:'開啟回顧',play:'開啟遊戲 · '+progressLabel(event),intro:'確認開場',share:'分享第 '+(event.round+1)+' 輪線索'})[event.kind])}</span></li>`).join('')}</ol>`:'<p>尚無瀏覽或進度事件。</p>'}</section>`;
}
function historyDate(time){
 return new Intl.DateTimeFormat('zh-TW',{dateStyle:'short',timeStyle:'short'}).format(time);
}
function progressLabel(room){
 if(room.phase==='round')return `第 ${room.round+1} 輪 · ${room.step==='share'?'角色分享':'閱讀證據與提交推論'}`;
 return {lobby:'選角',intro:'閱讀開場',answers:'結局與反思'}[room.phase];
}
function historyHTML(record){
 const events=record?.history||[];
 return `<section class="answer-block" aria-labelledby="historyTitle">
 <h2 id="historyTitle">遊戲瀏覽記錄</h2>
 ${events.length?`<ol class="visit-list">${[...events].reverse().map(event=>`<li><time datetime="${new Date(event.at).toISOString()}">${historyDate(event.at)}</time><span>${h(event.label)}</span></li>`).join('')}</ol>`:'<p>這局還沒有瀏覽記錄。</p>'}
 <p class="smallnote">顯示這個瀏覽器最近 40 筆造訪與進度變化。</p></section>`;
}
function rememberProgress(data,visit){
 const r=data.room,previous=reviews[r.code];
 const step=progressLabel(r);
 const events=previous?.history||[];
 const label=visit==='review'?'開啟回顧':visit?'開啟遊戲 · '+step:step;
 const shouldRecord=visit||previous?.lastStep!==step;
 const at=Date.now();
 const record={
  title:r.mode==='solo'?'個人闖關':r.name,nickname:data.me.name,role:data.me.role?.name,
  phase:r.phase,round:r.round,updated:r.changedAt,visitedAt:visit?at:previous?.visitedAt,
  lastStep:visit==='review'?previous?.lastStep:step,
  history:shouldRecord?[...events,{at,label}].slice(-40):events
 };
 if(JSON.stringify(previous)===JSON.stringify(record))return;
 reviews[r.code]=record;
 persist();
}
function portrait(role){
 return `<span class="role-portrait portrait-${h(role)}" aria-hidden="true"></span>`;
}
function reflectionHTML(){
 return `<section class="answer-block" aria-labelledby="reflectionTitle">
 <h2 id="reflectionTitle">從遊戲結果回到今天</h2>
 <ol class="questions">${view.answers.reflection.map((question,index)=>{
  const round=index===0?0:2;
  const note=view.notes.find(item=>item.memberId===view.me.id&&item.round===round);
  const cards=view.answers.rounds[round].cards;
  return `<li><p>${h(question)}</p>${note?`<details>
   <summary>回看我第 ${round+1} 輪的推論與證據</summary>
   <p>${h(note.body)}</p><small>依據 ${note.evidence.map(id=>h(cards.find(card=>card.id===id)?.title||id)).join('、')}</small>
  </details>`:''}</li>`;
 }).join('')}</ol>
 </section>`;
}
function decisionMap(){
 const {answers,me,members,bots}=view;
 return `<section class="answer-block decision-map"><h2>決策地圖</h2>
 <ol class="decision-steps">
 <li><h3>選角與開場</h3><p>${h(me.name)}扮演${h(me.role?.name)}。</p>
 <p>${members.map(member=>h(member.name)+' · '+h(roleName(member.roleId))).join('、')}</p>
 ${bots.length?`<p>系統扮演 ${bots.map(bot=>h(bot.name)).join('、')}</p>`:''}</li>
 ${answers.rounds.map((round,index)=>`<li><img src="/${h(round.image)}" alt="" loading="lazy">
 <div><h3>${h(round.title)}</h3>
 ${round.systemDecision?`<p>系統扮演的${h(round.systemDecision.role)}提議「${h(round.systemDecision.text)}」</p>`:''}
 <details open><summary>推論與選擇的證據</summary>${notesHTML(index,round.cards)}</details>
 <details><summary>角色分享</summary>${releasedHTML(round.shares)}</details>
 <details><summary>對照經文</summary><p>${h(round.answer)}</p><small>${h(round.evidence)}</small></details></div></li>`).join('')}
 <li><h3>揭曉與反思</h3><p>${h(answers.epilogue)}</p></li></ol></section>`;
}
function resumeButtons(){
 const codes=Object.keys(sessions).filter(k=>/^[A-HJ-NP-Z2-9]{7}$/.test(k));
 return codes.length?`<details><summary>繼續之前的遊戲</summary><div class="actions">${codes.map(k=>`<button type="button" class="quiet" data-resume="${h(k)}">${h(k)}</button>`).join('')}</div></details>`:'';
}
async function loadGroups(code,container){
 const button=$('#joinButton');
 button.disabled=true;
 try{
  const {groups}=await api('groups?code='+encodeURIComponent(code),undefined,null);
  if(!container.isConnected)return;
  const available=groups.some(g=>g.phase==='lobby'&&g.players<g.capacity);
  container.innerHTML=`<label class="field-label" for="roomCode">選擇小組</label><select class="select" id="roomCode" required>${groups.map(g=>`<option value="${h(g.code)}" ${g.phase!=='lobby'||g.players>=g.capacity?'disabled':''}>${h(g.name)}（${g.players}/${g.capacity}）</option>`).join('')}</select>`;
  button.disabled=!available;
  if(!available)container.insertAdjacentHTML('beforeend','<p class="smallnote">各組已額滿或開場。請確認活動連結，或稍後重新整理。</p>');
 }catch(error){if(container.isConnected)container.innerHTML=`<p class="error">${h(error.message)}</p>`;}
}
async function join(type,body){if(busy)return;busy=true;document.querySelectorAll('form button').forEach(b=>b.disabled=true);try{const r=await api(type,body,null);active={code:r.code,token:r.token};sessions[r.code]=active;persist();history.replaceState(null,'','/mystery?room='+r.code);apply(r.snapshot,true,'play');}catch(e){toast(e.message);}finally{busy=false;document.querySelectorAll('form button').forEach(b=>b.disabled=false);}}
async function restore(code){const session=sessions[code];active=session;if(!session){entry();return;}screen.innerHTML='<p class="loading">正在恢復你的小組與角色……</p>';try{const data=await api('state?code='+code+'&visit=play',undefined,session);if(active!==session)return;apply(data,true,'play');history.replaceState(null,'','/mystery?room='+code);}catch(e){if(active!==session)return;if(e.status===401||e.status===404){delete sessions[code];persist();active=null;entry();}else screen.innerHTML=`<p class="error">${h(e.message)}</p><button class="primary" id="retry">重新連線</button>`;$('#retry')?.addEventListener('click',()=>restore(code));toast(e.message);}}
async function action(type,extra={}){if(busy||!active)return;const session=active;busy=true;document.querySelectorAll('[data-action],#submitNote,#ready,#claimButton').forEach(b=>b.disabled=true);try{const r=await api('action',{code:active.code,type,round:view?.room.round,...extra},session);if(r.left){delete sessions[session.code];delete reviews[session.code];persist();if(active!==session)return;active=null;history.replaceState(null,'','/mystery');entry();}else if(active===session)apply(r);}catch(e){if(active===session){toast(e.message);await poll(true);}}finally{busy=false;if(view&&active)render(false);}}
function roleName(id){return view.roles.find(r=>r.id===id)?.name||'尚未選角';}
function memberPanel(){const r=view.room;return `<section class="o-panel"><h2>同組玩家 ${view.members.length}／${r.capacity}</h2>${view.members.map(m=>`<div class="member"><div><strong>${h(m.name)}${m.id===view.me.id?'（你）':''}</strong><small>${h(roleName(m.roleId))}${m.online?'':' · 暫時離線'}</small></div><span class="state">${r.phase==='lobby'?(m.ready?'已準備':'選角中'):r.phase==='intro'?(m.ack?'已了解':'閱讀中'):r.phase==='round'?(r.step==='share'?(m.shared?'已分享':'準備分享'):(m.submitted?'已提交':'推理中')):'完成'}</span></div>`).join('')}${view.bots.map(b=>`<div class="member"><div><strong>${h(b.name)}</strong><small>系統補位角色</small></div><span class="state">系統帶入資訊</span></div>`).join('')}<p class="smallnote">每位真人都完成目前步驟後，系統會自動帶大家繼續。</p></section>`;}
function top(){if(view.room.mode==='solo')return '<div class="room-top"><h1>個人闖關</h1></div>';return `<div class="room-top"><div><p class="o-badge">系統主持的小組故事</p><h1>${h(view.room.name)}</h1><p class="room-code">房間代碼<b>${h(view.room.code)}</b></p></div><div class="code-actions"><button class="quiet" id="copyCode">複製代碼</button><button class="quiet" id="copyLink">複製本組邀請</button>${view.room.setCode?`<button class="quiet" id="copyEvent">複製活動連結</button>`:''}</div></div>`;}
function my(){return view.members.find(m=>m.id===view.me.id);}
function apply(data,force=false,visit){if(view?.room.code===data.room.code&&data.room.version<view.room.version)return;const next=JSON.stringify(data);connection('已同步');if(next===signature&&!force)return;const phase=view?.room.phase,step=view?.room.step,round=view?.room.round;view=data;signature=next;rememberProgress(data,visit);render(force||phase!==data.room.phase||step!==data.room.step||round!==data.room.round);}
function draftId(){return view.room.code+':'+view.me.id+':'+view.room.round;}
function render(focus=false){if(!view)return;const oldFocus=document.activeElement?.id,selection=oldFocus==='answer'?[$('#answer').selectionStart,$('#answer').selectionEnd]:null,scroll=window.scrollY,r=view.room,me=my();$('#myRole').hidden=!view.me.role;document.body.dataset.phase='result';$('.landscape').style.backgroundImage=`url('/${r.phase==='lobby'?'scenes/07-gate.jpg':r.phase==='answers'?'scenes/08-home.jpg':view.current?.image||'scenes/02-road.jpg'}')`;
 let body='';
 if(r.phase==='lobby'){
 body=`<div class="o-columns"><section><p class="eyebrow">先選角色，再一起出發</p><h2 class="o-title">你想從誰的眼睛，看這段故事？</h2><p class="o-lead">每人一個角色，已被選走的角色會即時顯示。讀完自己的角色卡，再按「我準備好了」。</p><div class="roles-grid">${view.roles.map(role=>{const owner=view.members.find(m=>m.roleId===role.id),mine=owner?.id===view.me.id;return `<button class="role-choice ${mine?'selected':''}" data-role="${h(role.id)}" ${owner&&!mine?'disabled':''}>${portrait(role.id)}<strong>${h(role.name)}</strong><small>${h(role.tag)}</small><small>${mine?'你已選擇':owner?'由 '+h(owner.name)+' 扮演':'可以選擇'}</small></button>`;}).join('')}</div>${view.me.role?`<div class="actions"><button class="quiet" id="readRole">讀我的角色卡</button><button class="primary" id="ready" data-action ${me.ready?'data-unready="1"':''}>${me.ready?'取消準備':'我準備好了'}</button></div>`:''}<p class="status-callout">${r.mode==='solo'?'選好角色即可開始，其餘五個角色由系統扮演。':`等待 ${r.capacity} 位玩家選角並準備。${r.capacity<6?`其餘${6-r.capacity}個角色由系統補上。`:''}`}</p><div class="actions"><button class="quiet" id="leave">離開這個小組</button></div></section><aside id="members">${memberPanel()}<div class="system-line">${r.mode==='solo'?'系統主持會陪你完成三輪。':'系統主持：分享活動連結讓朋友選組。組員準備後自動開場。'}</div></aside></div>`;
 }else if(r.phase==='intro'){
 body=`<div class="o-columns"><section><p class="eyebrow">所有人已選角 · 系統開場</p><h2 class="o-title">歡迎入座，故事由你們一起拼起。</h2><p class="o-lead">${h(view.intro.setup)}</p><div class="system-line">系統主持：每個人只知道部分資訊。等我發出本輪資訊，請依序分享；再一起看公開線索，寫下有證據的推論。無需另找一位主持人。</div><details><summary>一起確認遊戲約定</summary><ul class="questions">${view.intro.rules.map(t=>`<li>${h(t)}</li>`).join('')}</ul><p class="smallnote">${h(view.intro.disclosure)}</p></details><div class="actions"><button class="primary" data-action id="ack" ${me.ack?'disabled':''}>${me.ack?'已準備入戲，等待組員':'我已了解，準備入戲'}</button></div></section><aside id="members">${memberPanel()}</aside></div>`;
 }else if(r.phase==='round'){
 const c=view.current,sharing=r.step==='share',sent=view.notes.find(n=>n.memberId===view.me.id&&n.round===r.round),saved=drafts[draftId()]||{body:sent?.body||'',evidence:sent?.evidence||[]};
 body=`<img class="round-art" src="/${h(c.image)}" alt="${h(c.title)}的經文情境插畫"><p class="eyebrow">第${r.round+1}輪／3 · ${sharing?'角色分享':'證據討論與推論'}</p><h2 class="o-title">${h(c.title)}</h2><div class="system-line">${sharing?`${c.bridge?`<p>${h(c.bridge)}</p>`:''}${h(c.opening)}<br>${r.mode==='solo'?'讀完你的線索後繼續，系統會帶出公開證據。':'讀完你的線索後按下分享，文字就會出現在所有組員的畫面。全員分享後開放公開證據。'}`:r.mode==='solo'?'閱讀公開線索，寫下一句推論並勾選依據。送出後會自動前進。':'公開線索已到齊。讀完各角色的分享後，各自提交一句推論和至少一項依據。全員提交後進入下一輪。'}</div>${c.systemDecision?`<p class="hint">系統扮演的${h(c.systemDecision.role)}提議「${h(c.systemDecision.text)}」</p>`:''}<div class="o-columns"><section>${sharing?`<div class="role-clue"><h2>只給你的本輪資訊 · ${h(view.me.role.name)}</h2><p>${h(view.me.role.clues[r.round])}</p></div><div class="actions"><button class="primary" data-action id="share" ${me.shared?'disabled':''}>${me.shared?'已分享，等待組員':r.mode==='solo'?'讀完線索，查看公開證據':'分享本輪線索給組員'}</button></div><h2 class="o-title">桌上已分享的聲音</h2>${releasedHTML()}`:`<div class="evidence-list">${c.cards.map(card=>`<article class="evidence-card"><h3>${h(card.id)}　${h(card.title)}</h3><p>${h(card.text)}</p><small>${h(card.ref)}</small></article>`).join('')}</div><details><summary>回看本輪角色分享</summary>${releasedHTML()}</details><h2 class="o-title">把線索連成一個說得通的答案</h2><ol class="questions">${c.questions.map(q=>`<li>${h(q)}</li>`).join('')}</ol>${sent?`<div class="status-callout">你已提交，可在本輪結束前修改。還有 ${view.members.filter(member=>!member.submitted).length} 位組員尚未提交。</div>`:''}<label class="field-label" for="answer">我的推論（會分享給同組組員）</label><textarea class="answer" id="answer" maxlength="1500" placeholder="我們認為……，因為這些證據……">${h(saved.body)}</textarea><p class="field-label">勾選至少一張支持推論的線索</p><div class="evidence-picks">${c.cards.map(card=>`<label class="pick"><input type="checkbox" class="evidence-check" value="${h(card.id)}" ${saved.evidence.includes(card.id)?'checked':''}>${h(card.id)}</label>`).join('')}</div><p id="submitError" class="error" role="status" hidden></p><button class="primary" data-action id="submitNote">${sent?'更新我的推論':'提交推論，準備下一輪'}</button><h2 class="o-title">同組已提交的推論</h2>${notesHTML(r.round)}`}</section><aside><div id="members">${memberPanel()}</div><section class="o-panel" style="margin-top:20px"><h2>系統提示</h2>${c.hints.length?c.hints.map(t=>`<p class="hint">${h(t)}</p>`).join(''):'<p class="smallnote">需要時可以請系統給一個提示，全組都會看見。</p>'}<button class="quiet" id="hint" data-action ${r.hint>=3?'disabled':''}>${r.hint>=3?'本輪提示已全部提供':'請系統給提示'}</button><p class="smallnote">參考討論時間：${h(c.time)}。不用趕，系統等大家完成才前進。</p></section></aside></div>`;
 }else{
 const a=view.answers;body=`<p class="eyebrow">三輪完成 · 系統揭曉</p><h2 class="o-title">真相，由每一份資訊拼起。</h2><div class="system-line">系統主持：謝謝你們一起走到這裡。先看看各自的推論，再對照經文。現在可以放下角色，回到自己。</div>${decisionMap()}<section class="answer-block"><h2>故事的後續與信仰回應</h2><p>${h(a.epilogue)}</p><p>${h(a.theology)}</p></section>${reflectionHTML()}<div class="actions"><button class="primary" id="download">下載小組推理手記</button><button class="quiet" id="openReview">回到回顧專區</button><button class="quiet" id="newRoom">回到模式選擇</button></div>`;
 }
 screen.innerHTML=top()+body;$('#copyCode')?.addEventListener('click',()=>copy(view.room.code));$('#copyLink')?.addEventListener('click',()=>copy(location.origin+'/mystery?room='+view.room.code));$('#copyEvent')?.addEventListener('click',()=>copy(location.origin+'/mystery?event='+view.room.setCode));document.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>action('role',{roleId:b.dataset.role}));$('#readRole')?.addEventListener('click',roleCard);$('#ready')?.addEventListener('click',()=>action('ready',{ready:!my().ready}));$('#leave')?.addEventListener('click',leave);$('#ack')?.addEventListener('click',()=>action('intro'));$('#share')?.addEventListener('click',()=>action('share'));$('#hint')?.addEventListener('click',()=>action('hint'));
 const saveDraft=()=>{if(!$('#answer'))return;drafts[draftId()]={body:$('#answer').value,evidence:[...document.querySelectorAll('.evidence-check:checked')].map(b=>b.value)};persist();};$('#answer')?.addEventListener('input',saveDraft);document.querySelectorAll('.evidence-check').forEach(b=>b.onchange=saveDraft);$('#submitNote')?.addEventListener('click',()=>{saveDraft();const draft=drafts[draftId()],error=$('#submitError');
 if(!draft.body.trim()||!draft.evidence.length){
  error.textContent=!draft.body.trim()?'請先寫下一句推論。':'請勾選至少一張支持推論的線索。';
  error.hidden=false;
  if(!draft.body.trim())$('#answer').focus();else $('.evidence-check')?.focus();
  return;
 }
 error.hidden=true;action('submit',draft);});$('#download')?.addEventListener('click',download);$('#openReview')?.addEventListener('click',openReview);$('#newRoom')?.addEventListener('click',()=>{active=null;history.replaceState(null,'','/mystery');entry();});
 if(!focus&&oldFocus==='answer'&&$('#answer')){$('#answer').focus({preventScroll:true});if(selection)$('#answer').setSelectionRange(...selection);window.scrollTo(0,scroll);}else if(focus){screen.focus({preventScroll:true});window.scrollTo(0,0);}else window.scrollTo(0,scroll);
}
function releasedHTML(shares=view.released){return shares.length?shares.map(p=>`<article class="released"><h3>${h(p.roleName)} · ${h(p.name)}</h3><p>${h(p.text)}</p></article>`).join(''):'<p class="smallnote">還沒有分享的資訊，請第一位組員開始。</p>';}
function notesHTML(round,cards=[]){const ns=view.notes.filter(n=>n.round===round);return ns.length?ns.map(n=>`<article class="submitted-note"><h3>${h(n.name)}</h3><p>${h(n.body)}</p><small>依據 ${n.evidence.map(id=>h(cards.find(card=>card.id===id)?.title||id)).join('、')}</small></article>`).join(''):'<p class="smallnote">還沒有提交的推論。</p>';}
function roleCard(){const r=view?.me.role;if(!r)return;show(r.name+' · 我的角色',`${portrait(r.id)}<p class="o-badge">${h(r.tag)}</p><p>${h(r.intro)}</p><h3>只有你先知道</h3><p>${h(r.secret)}</p><h3>你的任務</h3><p>${h(r.goal)}</p><h3>入場第一句</h3><p>「${h(r.opening)}」</p>${r.clues.length?`<h3>系統目前發給你的資訊</h3>${r.clues.map(c=>`<p class="role-private">${h(c)}</p>`).join('')}`:'<p class="smallnote">開始後，系統會按輪次發放你的資訊。其他角色的秘密不會傳到你的頁面。</p>'}<p class="smallnote">經文依據：${h(r.fact)}。內心設定與共同聚會為教學創作。</p>`);}
function leave(){show('離開這個小組？','<p>你目前的角色會讓給其他人。開始後請使用原裝置回到自己的角色。</p><button class="primary" id="confirmLeave">離開小組</button>');$('#confirmLeave').onclick=()=>{modal.close();action('leave');};}
async function copy(text){try{await navigator.clipboard.writeText(text);toast('已複製');}catch{show('複製資訊',`<p class="o-lead">${h(text)}</p><p>請長按或選取以上文字複製。</p>`);}}
async function poll(force=false){if(!active||polling||busy&&!force)return;polling=true;const session=active;try{const s=await api('state?code='+session.code,undefined,session);if(active===session&&(!busy||force))apply(s,force);}catch(e){if(active!==session)return;connection('連線中斷，正在重試');if(e.status===401){delete sessions[active.code];persist();active=null;entry();toast(e.message);}}finally{polling=false;}}
function download(){const a=view.answers,parts=['麥穗與那隻鞋｜'+view.room.name,'房間：'+view.room.code,''];a.rounds.forEach((r,i)=>{parts.push(r.title,...view.notes.filter(n=>n.round===i).flatMap(n=>[n.name+'：'+n.body,'證據：'+n.evidence.join('、')]),'經文解答：'+r.answer,'');});parts.push(a.epilogue,a.theology,'','從遊戲結果回到今天',...a.reflection);const url=URL.createObjectURL(new Blob(['\uFEFF'+parts.join('\n')],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download='麥穗與那隻鞋_'+view.room.code+'_小組手記.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('#myRole').onclick=roleCard;$('#closeModal').onclick=()=>modal.close();modal.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus();});$('#guide').onclick=()=>show('系統如何主持？','<ol class="questions"><li>建立1至5組，每組4至6人。分享活動連結讓組員選組，或分享指定小組的邀請連結。</li><li>每人用自己的裝置加入、選擇不同角色，再確認準備。</li><li>系統開場，按輪次發給每人自己的角色資訊。缺少的角色由系統補上。</li><li>每人分享後按確認，系統發出公開線索。可當面討論，或用自己的通話工具交流。</li><li>每人提交推論與依據，全部完成後系統自動進下一輪。</li><li>三輪完成後自動揭曉，帶領思考、退角與代禱。</li></ol><p>小組進度會跨裝置同步。重新整理可恢復角色；請保留原本瀏覽器，不要清除網站資料。每組彼此獨立。</p><p class="smallnote">無需真人主持。遊戲對話與內心設定為教學創作，經文事實另有標示。不提供視訊或語音通話功能。</p>');$('#home').onclick=e=>{e.preventDefault();active=null;history.replaceState(null,'','/');entry('menu');};$('#reviewNav').onclick=openReview;
const requested=new URL(location.href).searchParams.get('room')?.toUpperCase();if(requested&&sessions[requested])restore(requested);else if(new URL(location.href).searchParams.get('view')==='review')entry('review');else entry();setInterval(()=>poll(),3000);window.addEventListener('online',()=>poll(true));document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll(true);});

})();
