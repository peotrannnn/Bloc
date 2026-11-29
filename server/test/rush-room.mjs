import Core from '../../js/core.js';const HELLO_V=Core.PROTO;
/* Kiểm tra logic phòng Rush (RushLogic) bằng io giả trong bộ nhớ, đồng hồ giả.   cd server && node test/rush-room.mjs
   Phủ: vào phòng chờ, màu (không trùng), sẵn sàng, chỉ chủ phòng bắt đầu khi ≥ 2 người, 2/3/4 người đúng ghế, nước đi, sai lượt/seq,
   đầu hàng, rớt mạng giữa ván (quá hạn bị loại), hết giờ lượt, chơi lại, phòng đầy, hibernate. */
import {RushLogic} from '../src/rush-logic.js';
import RushCore from '../../js/rush-core.js';

let bad=0;const ck=(ok,m)=>{console.log(ok?'  ✓':'  ✗',m);if(!ok)bad++;};
let now=1e12;Date.now=()=>now;
const clone=o=>JSON.parse(JSON.stringify(o));
const tok=n=>n.padEnd(20,'x');
function makeRoom(){
  const room={store:undefined,conns:[],alarmAt:null,lobby:[]};
  room.io={load:async()=>room.store?clone(room.store):undefined,save:async g=>{room.store=clone(g);},send:(c,m)=>{if(c.open)c.inbox.push(clone(m));},
    conns:()=>room.conns.filter(c=>c.open),getSeat:c=>c.seat,setSeat:(c,s)=>{c.seat=s;},close:(c,code)=>{c.open=false;c.closeCode=code;},
    alarm:ms=>{room.alarmAt=now+ms;},wipe:async()=>{room.store=undefined;},lobby:async op=>{room.lobby.push(op);}};
  room.mk=()=>new RushLogic(room.io,{grace:45e3,rand:()=>.1});
  room.logic=room.mk();room.restart=()=>{room.logic=room.mk();};
  room.connect=()=>{const c={open:true,seat:-1,inbox:[],closeCode:null};room.conns.push(c);return c;};
  room.say=(c,o)=>room.logic.onMessage(c,JSON.stringify(o));
  room.drop=async c=>{c.open=false;await room.logic.onClose(c);};
  /* Giống Cloudflare thật: lúc webSocketClose, getWebSockets() VẪN còn liệt kê kết nối đang đóng */
  room.dropLive=async c=>{await room.logic.onClose(c);c.open=false;};
  room.alarm=async()=>{room.alarmAt=null;await room.logic.onAlarm();};
  room.last=(c,t)=>{for(let i=c.inbox.length-1;i>=0;i--)if(c.inbox[i].t===t)return c.inbox[i];return null;};
  return room;
}
async function join(rm,names){
  const cs=[];
  for(const n of names){const c=rm.connect();await rm.say(c,{t:'hello',v:HELLO_V,token:tok(n),name:n});cs.push(c);}
  return cs;
}
async function startRoom(rm,cs){
  for(let i=1;i<cs.length;i++)await rm.say(cs[i],{t:'ready',on:true});
  await rm.say(cs[0],{t:'start'});
}
try{
  console.log('1. Phòng chờ');
  const rm=makeRoom();
  ck(await rm.logic.init({mode:'rush',visibility:'public',code:'ABCDEF'})===true,'init');
  const [A,B]=await join(rm,['A','B']);
  const w=rm.last(A,'welcome');
  ck(w&&w.mode==='rush'&&w.v===HELLO_V&&w.slot===0,'welcome mode rush, đúng phiên bản');
  const lb=rm.last(B,'rlobby');
  ck(lb.host===0&&lb.you===1&&lb.seats[0]&&lb.seats[1]&&!lb.seats[2],'rlobby: chủ phòng slot 0, hai người');
  ck(lb.seats[0].color!==lb.seats[1].color&&lb.seats[0].color>=0,'tự gán màu khác nhau');
  await rm.say(B,{t:'color',i:lb.seats[0].color});
  ck(rm.last(A,'rlobby').seats[1].color===lb.seats[1].color,'không được lấy màu đã có người');
  await rm.say(B,{t:'color',i:9});
  ck(rm.last(A,'rlobby').seats[1].color===9,'đổi sang màu trống');
  await rm.say(A,{t:'start'});
  ck(!rm.last(A,'rgame'),'B chưa sẵn sàng thì chưa bắt đầu');
  await rm.say(B,{t:'start'});await rm.say(B,{t:'ready',on:true});await rm.say(B,{t:'start'});
  ck(!rm.last(A,'rgame'),'người không phải chủ phòng bấm start không có tác dụng');
  const solo=makeRoom();await solo.logic.init({mode:'rush',visibility:'private',code:'ZZZZZZ'});
  const [S]=await join(solo,['S']);await solo.say(S,{t:'start'});
  ck(!solo.last(S,'rgame'),'một mình không bắt đầu được');

  console.log('2. Bắt đầu 2 người: hai cạnh đối diện');
  await rm.say(A,{t:'start'});
  const gA=rm.last(A,'rgame'),gB=rm.last(B,'rgame');
  ck(gA&&gB&&gA.st.n===2&&gA.st.order.join()==='0,2','2 người: ghế 0 và 2');
  ck(gA.you!==gB.you&&[0,2].includes(gA.you)&&[0,2].includes(gB.you),'hai ghế khác nhau, đối diện');
  ck(rm.lobby.includes('remove'),'bắt đầu thì gỡ khỏi danh sách phòng chờ');
  const bySeat={[gA.you]:A,[gB.you]:B};
  const first=bySeat[0],second=bySeat[2];
  await rm.say(second,{t:'move',seq:0,move:[1,4]});
  ck(rm.last(second,'rrejected')&&rm.last(second,'rrejected').reason==='turn','sai lượt bị từ chối');
  await rm.say(first,{t:'move',seq:0,move:[7,4]});
  ck(rm.last(second,'rgame').st.turn===2&&rm.last(second,'rgame').st.ply===1,'nước hợp lệ, chuyển lượt');
  await rm.say(second,{t:'move',seq:0,move:[1,4]});
  ck(rm.last(second,'rrejected').reason==='seq','seq cũ bị từ chối');
  await rm.say(second,{t:'wall',seq:1,wall:{o:0,r:6,c:3}});
  ck(rm.last(first,'rgame').st.walls.length===1,'đặt tường hợp lệ');
  await rm.say(first,{t:'move',seq:2,move:[0,0]});
  ck(rm.last(first,'rrejected').reason==='illegal','nước đi sai bị từ chối');

  console.log('3. Hibernate giữa ván rồi chơi tiếp, về đích thắng');
  rm.restart();
  // đi thẳng tới đích: first ở (7,4) → (6,4)... bị tường ngang r=6,c=3 chắn giữa hàng 6-7 cột 3,4
  await rm.say(first,{t:'move',seq:2,move:[7,3]});
  ck(rm.last(first,'rgame').st.pl[0][1]===3,'sau hibernate vẫn đi tiếp được');

  console.log('4. Đầu hàng: còn một người thì thắng, rồi chơi lại');
  await rm.say(second,{t:'resign'});
  const ov=rm.last(first,'rgame');
  ck(ov.st.over&&ov.st.winner===0&&ov.reason==='resign','đầu hàng → người còn lại thắng');
  await rm.say(first,{t:'again'});
  ck(rm.last(first,'rlobby')&&!rm.last(first,'rlobby').started,'chơi lại → về phòng chờ');
  ck(rm.last(first,'rlobby').seats.every(s=>!s||!s.ready),'bỏ trạng thái sẵn sàng');

  console.log('5. Ba người, bốn người');
  for(const [k,order] of [[3,'0,1,2'],[4,'0,1,2,3']]){
    const r=makeRoom();await r.logic.init({mode:'rush',visibility:'private',code:'ABCDEF'});
    const cs=await join(r,['P1','P2','P3','P4'].slice(0,k));await startRoom(r,cs);
    const g=r.last(cs[0],'rgame');
    ck(g&&g.st.order.join()===order&&g.st.n===k,k+' người: ghế '+order);
    ck(new Set(cs.map(c=>r.last(c,'rgame').you)).size===k,k+' người ngồi khác ghế');
    ck(RushCore.dist(RushCore.rebuild(g.st),g.st.order[0])===4,'mọi ghế cách đích 4');
  }
  {
    const r=makeRoom();await r.logic.init({mode:'rush',visibility:'private',code:'ABCDEF'});
    const cs=await join(r,['P1','P2','P3','P4']);const E=r.connect();await r.say(E,{t:'hello',v:HELLO_V,token:tok('E5')});
    ck(r.last(E,'full')&&E.closeCode===4001,'người thứ 5 bị báo đầy');
    await startRoom(r,cs);
    const L=r.connect();await r.say(L,{t:'hello',v:HELLO_V,token:tok('LATE')});
    ck(r.last(L,'full'),'đang chơi thì người lạ không vào được');

    console.log('6. Bốn người: rớt mạng, quá hạn bị loại, ván tiếp tục');
    const g0=r.last(cs[0],'rgame'),turnSeat=g0.st.turn;
    const cur=cs.find(c=>r.last(c,'rgame').you===turnSeat),other=cs.find(c=>c!==cur);
    await r.dropLive(other);
    const lobAfter=r.last(cur,'rlobby'),oslot=r.logic.g.slots.indexOf(tok(['P1','P2','P3','P4'][cs.indexOf(other)]));
    ck(lobAfter&&lobAfter.seats[oslot]&&lobAfter.seats[oslot].online===false,'tắt tab giữa ván → rlobby báo người đó online:false (client hiện "X rớt mạng")');
    ck(!!r.alarmAt,'có báo thức giữ ghế');
    now+=46e3;await r.alarm();
    const g1=r.last(cur,'rgame');
    ck(g1.st.order.length===3&&!g1.st.over&&g1.last.out==='timeout','quá hạn → loại người rớt, ván còn 3 người');
    const re=r.connect();await r.say(re,{t:'hello',v:HELLO_V,token:tok('P1')});
    ck(re.inbox.length>0,'kết nối lại cùng token vẫn nhận được trạng thái');

    console.log('7. Hết giờ lượt → bị loại');
    const turnNow=r.last(cur,'rgame').st.turn;
    now+=91e3;await r.alarm();
    const g2=r.last(cur,'rgame');
    ck(g2.st.order.length<=2&&!g2.st.order.includes(turnNow),'hết giờ lượt bị loại');
  }
  console.log('9. Chat trong phòng Rush');
  {
    const r=makeRoom();await r.logic.init({mode:'rush',visibility:'private',code:'CHATCH'});
    const [A,B]=await join(r,['Anh','Binh']);
    await r.say(A,{t:'chat',text:'  xin   chào <b>cả nhà</b> \u202e '});
    const ma=r.last(A,'chat'),mb=r.last(B,'chat');
    ck(ma&&mb&&ma.by===0&&ma.name==='Anh'&&ma.id===mb.id,'tin chat phát cho cả phòng, kèm slot + tên');
    ck(ma.text.indexOf('\u202e')<0&&/^xin chào/.test(ma.text),'chữ được làm sạch (ký tự điều khiển, khoảng trắng thừa)');
    await r.say(B,{t:'chat',text:'a'});await r.say(B,{t:'chat',text:'a'});
    ck(!!r.last(B,'chatRejected'),'tin trùng bị chặn (chatRejected)');
    const x=r.connect();await r.say(x,{t:'chat',text:'lén'});
    ck(!r.last(x,'chat'),'chưa vào phòng (chưa hello) thì không chat được');
  }
  console.log('8. Phòng hết hạn bị dọn');
  const e=makeRoom();await e.logic.init({mode:'rush',visibility:'public',code:'ABCDEF'});
  now+=61*60e3;await e.alarm();
  ck(e.store===undefined,'hết hạn → xóa dữ liệu');
}catch(err){console.log('NGOẠI LỆ',err);bad++;}
console.log(bad?'\nCó '+bad+' lỗi':'\nRush room: tất cả đạt');process.exit(bad?1:0);
