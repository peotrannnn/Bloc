/* [SERVER/ROOM] Durable Object của một phòng: chỉ là lớp mỏng nối Cloudflare (WebSocket Hibernation + storage + alarm)
   với RoomLogic. Toàn bộ quy tắc nằm trong room-logic.js để chạy thử được bằng Node mà không cần Cloudflare. */
import {DurableObject} from 'cloudflare:workers';
import {RoomLogic} from './room-logic.js';
import {RushLogic} from './rush-logic.js';

export class Room extends DurableObject{
  constructor(ctx,env){
    super(ctx,env);
    const io={
      load:()=>this.ctx.storage.get('g'),
      save:g=>this.ctx.storage.put('g',g),
      send:(ws,m)=>{try{ws.send(JSON.stringify(m));}catch(e){}},
      conns:()=>this.ctx.getWebSockets(),
      getSeat:ws=>{const a=ws.deserializeAttachment();return a&&Number.isInteger(a.slot)?a.slot:-1;},
      setSeat:(ws,slot)=>ws.serializeAttachment({slot}),
      close:(ws,code,reason)=>{try{ws.close(code,reason);}catch(e){}},
      alarm:ms=>this.ctx.storage.setAlarm(Date.now()+ms),
      wipe:()=>this.ctx.storage.deleteAll(),
      lobby:async(op,g)=>{try{await this.env.LOBBY.get(this.env.LOBBY.idFromName('main')).fetch('https://lobby/'+op,{method:'POST',body:JSON.stringify({code:g.code,mode:g.mode,biome:g.biome,name:(g.names||[])[g.slots.findIndex(Boolean)]||''})});}catch(e){}}   /* báo Lobby: add / remove */
    };
    this.logic=new RoomLogic(io);
    /* Phòng Rush (2-3-4 người) dùng lớp logic riêng, ghi vào khóa 'r' (khóa 'g' là của Classic/Hỗn Loạn); cờ 'mode' cho biết phòng này thuộc loại nào */
    this.rush=new RushLogic({...io,load:()=>this.ctx.storage.get('r'),save:g=>this.ctx.storage.put('r',g)});
    this.isRush=false;
    ctx.blockConcurrencyWhile(async()=>{this.isRush=(await ctx.storage.get('mode'))==='rush';});
  }
  async fetch(req){
    const url=new URL(req.url);
    if(url.pathname==='/init'&&req.method==='POST'){            /* chỉ Worker gọi (từ /create); /ws của người chơi không bao giờ tới đường này */
      let o;try{o=await req.json();}catch(e){return new Response('bad',{status:400});}
      if(o&&o.mode==='rush'){
        const okr=await this.rush.init(o);
        if(okr){this.isRush=true;await this.ctx.storage.put('mode','rush');}
        return new Response(null,{status:okr?200:409});
      }
      return new Response(null,{status:(await this.logic.init(o))?200:409});
    }
    if(req.headers.get('Upgrade')!=='websocket')return new Response('Expected websocket',{status:426});
    const pair=new WebSocketPair(),client=pair[0],server=pair[1];
    this.ctx.acceptWebSocket(server);
    if(!await this.cur().exists()){                             /* mã chưa được tạo: trình duyệt không đọc được mã HTTP lỗi, nên nhận rồi báo bằng tin nhắn + mã đóng 4004 */
      try{server.send(JSON.stringify({t:'error',reason:'noroom'}));server.close(4004,'noroom');}catch(e){}
    }   /* Hibernation API: phòng không tốn tiền "thời gian chạy" khi hai người đang nghĩ */
    return new Response(null,{status:101,webSocket:client});
  }
  cur(){return this.isRush?this.rush:this.logic;}   /* logic đang phụ trách phòng này */
  async webSocketMessage(ws,msg){await this.cur().onMessage(ws,msg);}
  async webSocketClose(ws){await this.cur().onClose(ws);}
  async webSocketError(ws){await this.cur().onClose(ws);}
  async alarm(){await this.cur().onAlarm();}
}

