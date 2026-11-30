/* Tên người chơi + danh sách phòng chờ (không cần Cloudflare):  node test/names.mjs */
import {RoomLogic} from '../src/room-logic.js';
import {cleanSkin,SKIN_IDS} from '../src/skins.js';
import {add,list} from '../src/lobby-logic.js';
import Core from '../../js/core.js';
const V=Core.PROTO;
let bad=0;const ck=(ok,m)=>{console.log(ok?'  ✓':'  ✗',m);if(!ok)bad++;};
const clone=o=>JSON.parse(JSON.stringify(o));
const tok=n=>n.padEnd(20,'x');


console.log('Skin quân cờ qua server (chỉ trang trí)');
ck(cleanSkin('police')==='police'&&cleanSkin('pizza')==='pizza','id hợp lệ được giữ');
ck(cleanSkin('hack')===''&&cleanSkin(7)===''&&cleanSkin(null)===''&&cleanSkin('<b>')==='','id lạ / không phải chuỗi → rỗng');
ck(SKIN_IDS.length===11,'11 skin');
const store={g:undefined,out:[],conns:[]};
const io={load:async()=>store.g?clone(store.g):undefined,save:async g=>{store.g=clone(g);},send:(c,m)=>{if(c.open)c.inbox.push(clone(m));},
  conns:()=>store.conns.filter(c=>c.open),getSeat:c=>c.seat,setSeat:(c,s)=>{c.seat=s;},close:(c)=>{c.open=false;},alarm:()=>{},wipe:async()=>{},lobby:async(op,g)=>{store.out.push([op,(g.names||[])[g.slots.findIndex(Boolean)]||''])}};
const L=new RoomLogic(io,{rand:()=>.1});
const conn=()=>{const c={open:true,seat:-1,inbox:[]};store.conns.push(c);return c;};
const say=(c,o)=>L.onMessage(c,JSON.stringify(o));
const take=(c,t)=>{const i=c.inbox.findIndex(m=>m.t===t);return i<0?null:c.inbox.splice(i,1)[0];};
await L.init({mode:'classic',visibility:'public',code:'ABCDEF'});
const a=conn(),b=conn();
await say(a,{t:'hello',v:V,token:tok('a'),name:'A',skin:'santa'});
const wa=take(a,'welcome');
ck(wa.oppSkin==='','welcome: chưa có đối thủ → oppSkin rỗng');
await say(b,{t:'hello',v:V,token:tok('b'),name:'B',skin:'police'});
const sa=take(a,'started'),sb=take(b,'started');
ck(sa&&sb&&sa.oppSkin==='police'&&sb.oppSkin==='santa','started: mỗi người nhận skin của người kia');
const c2=conn();await say(c2,{t:'hello',v:V,token:tok('a'),name:'A',skin:'pizza'});
ck(take(c2,'state').oppSkin==='police','state khi nối lại: có oppSkin');
await say(b,{t:'sync'});
ck(take(b,'state').oppSkin==='pizza','đối thủ thấy skin mới sau khi đồng bộ');
const d=conn();await say(d,{t:'hello',v:V,token:tok('z'),skin:'santa'});
ck(take(d,'full'),'người thứ ba vẫn bị từ chối');
const L2=new RoomLogic(io,{rand:()=>.1});await L2.ensure();
ck(L2.g.skins[0]==='pizza'&&L2.g.skins[1]==='police','skin sống sót qua hibernate');
// hello sai skin → rỗng, không làm hỏng
const L3=new RoomLogic({...io,load:async()=>undefined},{rand:()=>.1});
console.log(bad?'CÓ LỖI':'ĐẠT');process.exit(bad?1:0);
