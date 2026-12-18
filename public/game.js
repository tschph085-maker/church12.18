(function(root){
const cap=n=>Math.max(0,Math.min(6,n));
function apply(s,c){s.food=cap(s.food+(c.food||0));s.energy=cap(s.energy+(c.energy||0));if(c.item&&!s.items.includes(c.item))s.items.push(c.item);}
function eventFor(i,s){const base=STORY[i].event;
 if(i===0&&s.items.includes('針線包'))return {...base,text:'才跨出門，鞋帶就「啪」一聲。拿俄米看看你帶的針線包：「你這個小行囊，好像很有用！」',options:[{label:'拿出針線，一起把鞋帶補牢',out:'剛才帶的針線派上用場！你們把鞋帶補好，帶著一點小小的得意出發。',energy:1,item:'補好的鞋帶'},base.options[1]]};
 if(i===1&&s.items.includes('水囊'))return {title:'你的水囊派上用場了',text:'走到樹蔭時，拿俄米口渴了。你摸到出發時帶的水囊，裡面還有一點水。',options:[{label:'輪流喝水，再找地方補滿',out:'你們各喝一點水，休息後向旅人打聽補水處。出發的預備，真的幫了忙。',energy:2,item:'路線提醒'},{label:'把剩下的水留給她，也說出自己的需要',out:'你讓她先喝，同時坦白自己也渴了。兩人一起尋找下一個補水處。',energy:1,item:'路線提醒'}]};
 if(i===2&&s.items.includes('收割消息'))return {title:'剛才問到的消息用上了',text:'你已問到收割消息。一位鄰舍又提醒：「明天去田裡，記得先問管理的人。」現在要怎麼預備？',options:[{label:'把消息告訴拿俄米，一起安排明天',out:'你們確認了明天的方向，今晚可以稍微安心地休息。',energy:1,item:'明日的安排'},{label:'再檢查布袋，讓明天少一點慌張',out:'你把袋底重新綁牢，準備帶著它去拾穗。',item:'結實布袋'}]};
 if(i===3&&s.items.includes('結實布袋'))return {title:'一陣風，把麥穗吹散了',text:'你先前整理好的布袋撐住了，沒想到田裡突然刮起風。幾根還沒收進去的麥穗滾向田埂。',options:[{label:'先把袋口束好，再回頭撿',out:'袋裡的收穫保住了。你慢慢撿回落下的麥穗，不必一次追著所有東西跑。',energy:1,item:'束口繩'},{label:'請旁邊的人幫忙，自己先壓好袋子',out:'有人幫你攔住幾根麥穗。兩個人配合，比一個人手忙腳亂有效。',item:'束口繩'}]};
 if(i===5&&s.energy<=2)return {title:'太緊張，想說的話忘了',text:'你有些疲憊，腦袋一片空白。波阿斯等你說話，這時你想起：重要的請求，不必搶著一次講完。',options:[{label:'先深呼吸，慢慢把請求說清楚',out:'你放慢語速說出需要。波阿斯回應，也說明還有更近的親屬，需要先處理。',energy:1,item:'下一步的承諾'},{label:'請他讓自己整理一下，再繼續談',out:'短暫停下來，使你重新有了思緒。你聽清楚他願意處理，也知道仍需要等待。',energy:2,item:'下一步的承諾'}]};
 return base;
}
function derive(records){const s={food:3,energy:4,items:['舊布袋']};for(let i=0;i<records.length;i++){const r=records[i];if(!r||!STORY[i]||!STORY[i].choices[r.choice])break;apply(s,STORY[i].choices[r.choice]);if(Number.isInteger(r.event))apply(s,eventFor(i,s).options[r.event]);if(r.gleanDone)apply(s,{food:2,item:'一捧麥穗'});}return s;}
function currentEvent(records,i){const s=derive(records.slice(0,i));apply(s,STORY[i].choices[records[i].choice]);return eventFor(i,s);}
function valid(r){return Array.isArray(r)&&r.length<=STORY.length&&r.every((v,i)=>v&&Number.isInteger(v.choice)&&v.choice>=0&&v.choice<3&&(v.event===null||v.event===0||v.event===1)&&Array.isArray(v.grains)&&new Set(v.grains).size===v.grains.length&&v.grains.every(n=>Number.isInteger(n)&&[0,2,3,5,7,8].includes(n))&&typeof v.gleanDone==='boolean'&&(i===3||(!v.gleanDone&&!v.grains.length)));}
root.Journey={derive,currentEvent,valid};
})(window);
