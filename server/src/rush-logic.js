/* [SERVER/RUSH-LOGIC] Toàn bộ quy tắc của MỘT phòng chế độ RUSH (2-3-4 người). Không phụ thuộc Cloudflare, cùng kiểu `io` với room-logic.js
   (load/save/send/conns/getSeat/setSeat/close/alarm/wipe/lobby). Luật ván nằm ở js/rush-core.js (dùng chung với client).
   "slot" = chỗ ngồi trong phòng chờ 0..3 (theo thứ tự vào, gắn với token ẩn danh). "seat" = ghế trên bàn 0..3 (Dưới/Trái/Trên/Phải), bốc thăm khi bắt đầu.
   Chủ phòng = slot nhỏ nhất đang có người. Chủ phòng bấm "Vào chơi" khi có ≥ 2 người và mọi người khác đã sẵn sàng.

   Giao thức (JSON):
     client → server  hello{token,v,name?} · color{i} · ready{on} · start · move{seq,move:[r,c]} · wall{seq,wall:{o,r,c}} · resign · again · chat{text} · ping
     server → client  welcome{slot,started,players,mode:'rush',visibility,v,opp:''} · rlobby{seats:[{name,color,ready,online}|null ×4],you,host,started} ·
                      rgame{st,seatOf,names,colors,you,turnLeft,last,reason?} · rrejected{reason,ply} · chat{by:slot,name,text,id} · chatRejected{reason,wait?} · full · replaced · error{reason:badtoken|noroom|version} · pong
     st = RushCore.make() rút gọn (không có hb/vb; client tự dựng lại bằng RushCore.rebuild). seq = st.ply tại lúc gửi: server chỉ nhận đúng seq kế tiếp.
   Rớt kết nối: phòng chờ → nhả chỗ ngay; giữa ván → giữ ghế GRACE_MS rồi LOẠI người đó (ván tiếp tục). Mỗi lượt TURN_MS; hết giờ → loại. */
import Core from '../../js/core.js';
import RushCore from '../../js/rush-core.js';
import {cleanName} from './names.js';
import {cleanSkin} from './skins.js';
import {makeChatGuard} from './chat.js';

const MAX_MSG=2048,TOKEN=/^[A-Za-z0-9_-]{16,64}$/;
const ALARM_WAITING=60*60e3,ALARM_PLAYING=6*60*60e3,ALARM_OVER=30*60e3;
const TURN_MS=90e3,GRACE_MS=45e3;
const NCOL=RushCore.PALETTE.length;

const fresh=()=>({created:false,mode:'rush',visibility:null,code:null,biome:null,slots:[null,null,null,null],names:['','','',''],skins:['','','',''],colors:[-1,-1,-1,-1],ready:[false,false,false,false],
  away:[0,0,0,0],started:false,over:false,st:null,seatOf:[-1,-1,-1,-1],reason:null,last:null,expireAt:0,turnEnds:0});

export class RushLogic{
  constructor(io,opts){this.io=io;this.rand=(opts&&opts.rand)||Math.random;this.grace=(opts&&opts.grace)||GRACE_MS;this.turn=(opts&&opts.turn)||TURN_MS;this.g=null;
    this.guards=[null,null,null,null];this.chatId=0;}   /* chat: người gác theo SLOT (js/chat.js của server), chỉ trong bộ nhớ, không ghi storage */

  async ensure(){if(!this.g)this.g=(await this.io.load())||fresh();return this.g;}
  async exists(){return!!(await this.ensure()).created;}
  async save(){await this.io.save(this.g);}
  async init(o){
    const g=await this.ensure();
    if(g.created)return false;
    g.created=true;g.visibility=o.visibility==='public'?'public':'private';g.code=o.code;g.expireAt=Date.now()+ALARM_WAITING;
    await this.save();await this.schedule();return true;
  }

  /* ----- tiện ích ----- */
  count(){return this.g.slots.filter(Boolean).length;}
  host(){return this.g.slots.findIndex(Boolean);}
  /* except = kết nối ĐANG đóng: Cloudflare vẫn liệt kê nó trong lúc webSocketClose, phải loại ra (Classic làm vậy ở bySlot(slot,conn)), nếu không tắt tab vẫn bị coi là online */
  online(slot,except){return this.io.conns().some(c=>c!==except&&this.io.getSeat(c)===slot);}
  send(ws,m){this.io.send(ws,m);}
  bySlot(slot){return this.io.conns().filter(c=>this.io.getSeat(c)===slot);}
  lobbySeats(except){
    const g=this.g;
    return g.slots.map((t,i)=>t?{name:g.names[i]||'Người chơi',color:g.colors[i],ready:!!g.ready[i],online:this.online(i,except)}:null);
  }
  /* Số người còn trong phòng (đang online hoặc đang giữ ghế) */
  freeColor(except){
    const used=new Set(this.g.colors.filter((c,i)=>c>=0&&this.g.slots[i]&&i!==except));
    for(let c=0;c<NCOL;c++)if(!used.has(c))return c;
    return -1;
  }
  broadcastLobby(except){
    const seats=this.lobbySeats(except),host=this.host();
    for(const c of this.io.conns()){if(c===except)continue;const me=this.io.getSeat(c);if(me>=0)this.send(c,{t:'rlobby',seats,you:me,host,started:this.g.started});}
  }
  snapSt(){const s=this.g.st;return{n:s.n,order:s.order,turn:s.turn,pl:s.pl,wl:s.wl,walls:s.walls,ply:s.ply,over:s.over,winner:s.winner,out:s.out};}
  gameMsgFor(slot){
    const g=this.g;
    return{t:'rgame',st:this.snapSt(),seatOf:g.seatOf,names:g.names,skins:g.skins||['','','',''],colors:g.colors,you:g.seatOf[slot],slot,
      turnLeft:g.st.over?0:Math.max(0,g.turnEnds-Date.now()),last:g.last,reason:g.reason};
  }
  broadcastGame(){for(const c of this.io.conns()){const me=this.io.getSeat(c);if(me>=0)this.send(c,this.gameMsgFor(me));}}
  async lobbySync(){   /* phòng công khai còn chỗ và chưa bắt đầu thì hiện ở danh sách chờ, ngược lại gỡ */
    const g=this.g;
    if(g.visibility!=='public')return;
    try{await this.io.lobby(!g.started&&this.count()>0&&this.count()<4?'add':'remove',g);}catch(e){}
  }
  /* Hẹn báo thức tại mốc gần nhất: hạn dọn phòng, hết giờ lượt, hết hạn giữ ghế */
  async schedule(){
    const g=this.g;let at=g.expireAt||0;
    if(g.started&&!g.over){if(g.turnEnds)at=Math.min(at||Infinity,g.turnEnds);for(const a of g.away)if(a)at=Math.min(at||Infinity,a);}
    if(at&&at!==Infinity)await this.io.alarm(Math.max(1000,at-Date.now()));
  }
  touch(){const g=this.g;g.expireAt=Date.now()+(g.over?ALARM_OVER:g.started?ALARM_PLAYING:ALARM_WAITING);}
  startTurnClock(){this.g.turnEnds=Date.now()+this.turn;}

  /* ----- kết nối ----- */
  async onMessage(ws,raw){
    if(typeof raw!=='string'||raw.length>MAX_MSG)return;
    let m;try{m=JSON.parse(raw);}catch(e){return;}
    if(!m||typeof m.t!=='string')return;
    const g=await this.ensure();
    if(!g.created){this.send(ws,{t:'error',reason:'noroom'});this.io.close(ws,4004,'noroom');return;}
    if(m.t==='ping'){this.send(ws,{t:'pong'});return;}
    if(m.t==='hello')return this.hello(ws,m);
    const slot=this.io.getSeat(ws);
    if(slot<0||!g.slots[slot])return;
    switch(m.t){
      case'color':return this.pickColor(slot,m.i);
      case'ready':return this.setReady(slot,!!m.on);
      case'start':return this.start(slot);
      case'move':case'wall':return this.play(ws,slot,m);
      case'resign':return this.leaveGame(slot,'resign');
      case'again':return this.again(slot);
      case'chat':return this.chat(ws,slot,m);
    }
  }

  async hello(ws,m){
    const g=this.g;
    if(m.v!==Core.PROTO){this.send(ws,{t:'error',reason:'version'});this.io.close(ws,4005,'version');return;}
    if(typeof m.token!=='string'||!TOKEN.test(m.token)){this.send(ws,{t:'error',reason:'badtoken'});this.io.close(ws,4003,'badtoken');return;}
    let slot=g.slots.indexOf(m.token);
    if(slot<0){
      if(g.started){this.send(ws,{t:'full'});this.io.close(ws,4001,'full');return;}
      slot=g.slots.findIndex(t=>!t);
      if(slot<0){this.send(ws,{t:'full'});this.io.close(ws,4001,'full');return;}
      g.slots[slot]=m.token;g.ready[slot]=false;g.colors[slot]=this.freeColor(slot);
    }
    for(const c of this.bySlot(slot)){if(c!==ws){this.send(c,{t:'replaced'});this.io.close(c,4000,'replaced');}}   /* cùng token mở nơi khác: kết nối cũ nhường chỗ */
    this.io.setSeat(ws,slot);
    g.names[slot]=cleanName(m.name)||('Khách'+(slot+1));
    if(!g.skins)g.skins=['','','',''];g.skins[slot]=cleanSkin(m.skin);
    g.away[slot]=0;this.touch();
    await this.save();
    this.send(ws,{t:'welcome',slot,started:g.started,players:this.count(),mode:'rush',visibility:g.visibility,v:Core.PROTO,opp:''});
    if(g.started)this.send(ws,this.gameMsgFor(slot));
    this.broadcastLobby();
    await this.lobbySync();await this.schedule();
  }

  /* ----- phòng chờ ----- */
  async pickColor(slot,i){
    const g=this.g;
    if(g.started&&!g.over)return;
    if(!Number.isInteger(i)||i<0||i>=NCOL)return;
    if(g.slots.some((t,j)=>t&&j!==slot&&g.colors[j]===i))return;   /* màu đã có người lấy */
    g.colors[slot]=i;await this.save();this.broadcastLobby();
  }
  async setReady(slot,on){
    const g=this.g;
    if(g.started)return;
    g.ready[slot]=on;await this.save();this.broadcastLobby();
  }
  /* Chủ phòng bấm "Vào chơi": cần ≥ 2 người, mọi người khác đã sẵn sàng và có màu */
  async start(slot){
    const g=this.g;
    if(g.started||slot!==this.host())return;
    const ids=[];g.slots.forEach((t,i)=>{if(t)ids.push(i);});
    if(ids.length<2)return;
    for(const i of ids){if(g.colors[i]<0)return;if(i!==slot&&!g.ready[i])return;}
    const seats=RushCore.seatsFor(ids.length),pool=ids.slice();
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(this.rand()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}   /* bốc thăm ghế */
    g.seatOf=[-1,-1,-1,-1];pool.forEach((s,k)=>{g.seatOf[s]=seats[k];});
    g.st=RushCore.make(ids.length);g.started=true;g.over=false;g.reason=null;g.last=null;g.away=[0,0,0,0];
    this.startTurnClock();this.touch();
    await this.save();this.broadcastGame();this.broadcastLobby();
    await this.lobbySync();await this.schedule();
  }

  /* Chat (cả phòng chờ lẫn trong ván): làm sạch + chống spam rồi phát cho cả phòng. Tin: chat{by:slot,name,text,id}. Không lưu gì. */
  chat(ws,slot,m){
    const g=this.g,gd=this.guards[slot]||(this.guards[slot]=makeChatGuard());
    const r=gd.check(m.text);
    if(!r.ok){if(!r.silent)this.send(ws,{t:'chatRejected',reason:r.reason,...(r.wait?{wait:r.wait}:{})});return;}
    const msg={t:'chat',by:slot,name:g.names[slot]||'',text:r.text,id:++this.chatId};
    for(const c of this.io.conns()){if(this.io.getSeat(c)>=0)this.send(c,msg);}
  }

  /* ----- trong ván ----- */
  async play(ws,slot,m){
    const g=this.g;
    if(!g.started||g.over||!g.st)return;
    const seat=g.seatOf[slot],st=g.st;
    if(m.seq!==st.ply){this.send(ws,{t:'rrejected',reason:'seq',ply:st.ply});this.send(ws,this.gameMsgFor(slot));return;}
    const a=m.t==='move'?{move:m.move}:{wall:m.wall};
    if(a.move&&!(Array.isArray(a.move)&&a.move.length===2))return;
    const r=RushCore.apply(st,seat,a);
    if(!r.ok){this.send(ws,{t:'rrejected',reason:r.reason,ply:st.ply});return;}
    g.last={by:seat,a};
    if(st.over)this.finish('win');else this.startTurnClock();
    this.touch();await this.save();this.broadcastGame();await this.schedule();
  }
  finish(reason){this.g.over=true;this.g.reason=reason;this.g.turnEnds=0;this.g.away=[0,0,0,0];}
  /* Loại người ở slot khỏi ván (đầu hàng / rớt quá hạn / hết giờ) */
  async leaveGame(slot,why){
    const g=this.g;
    if(!g.started||g.over||!g.st)return;
    const seat=g.seatOf[slot];
    if(!g.st.order.includes(seat))return;
    const wasTurn=g.st.turn===seat;
    RushCore.eliminate(g.st,seat);
    g.last={by:seat,out:why};g.away[slot]=0;
    if(g.st.over)this.finish(why);else if(wasTurn)this.startTurnClock();
    this.touch();await this.save();this.broadcastGame();await this.schedule();
  }
  /* Ván xong: ai bấm "Chơi lại" thì cả phòng về phòng chờ (giữ màu, bỏ sẵn sàng); chỗ của người đã rời thì trống */
  async again(slot){
    const g=this.g;
    if(!g.started||!g.over)return;
    g.started=false;g.over=false;g.st=null;g.seatOf=[-1,-1,-1,-1];g.reason=null;g.last=null;g.ready=[false,false,false,false];g.turnEnds=0;
    for(let i=0;i<4;i++)if(g.slots[i]&&!this.online(i)){g.slots[i]=null;g.names[i]='';if(g.skins)g.skins[i]='';g.colors[i]=-1;}
    this.touch();await this.save();this.broadcastLobby();await this.lobbySync();await this.schedule();
  }

  /* ----- đóng kết nối / báo thức ----- */
  async onClose(ws){
    const g=await this.ensure(),slot=this.io.getSeat(ws);
    if(!g.created||slot<0||!g.slots[slot])return;
    if(this.online(slot,ws))return;   /* còn kết nối khác của cùng người */
    if(!g.started){                                                   /* phòng chờ: rời là nhả chỗ ngay */
      g.slots[slot]=null;g.names[slot]='';if(g.skins)g.skins[slot]='';g.colors[slot]=-1;g.ready[slot]=false;
      if(this.count()===0)g.expireAt=Date.now()+10*60e3;              /* phòng trống: dọn sớm */
      await this.save();this.broadcastLobby(ws);await this.lobbySync();await this.schedule();return;
    }
    if(g.over){this.broadcastLobby(ws);return;}
    g.away[slot]=Date.now()+this.grace;                               /* giữa ván: giữ ghế một lúc */
    await this.save();this.broadcastLobby(ws);await this.schedule();
  }
  async onAlarm(){
    const g=await this.ensure();
    if(!g.created)return;
    const now=Date.now();
    if(g.started&&!g.over&&g.st){
      for(let i=0;i<4;i++)if(g.away[i]&&now>=g.away[i]&&!this.online(i))await this.leaveGame(i,'timeout');
      if(g.started&&!g.over&&g.turnEnds&&now>=g.turnEnds){
        const slot=g.seatOf.indexOf(g.st.turn);if(slot>=0)await this.leaveGame(slot,'turn');
      }
    }
    if(g.expireAt&&now>=g.expireAt){
      for(const c of this.io.conns())this.io.close(c,4002,'expired');
      try{if(g.visibility==='public')await this.io.lobby('remove',g);}catch(e){}
      this.g=null;await this.io.wipe();return;
    }
    await this.schedule();
  }
}
