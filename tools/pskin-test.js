/* Kho skin + luật mở khóa:  node tools/pskin-test.js  (không cần trình duyệt; localStorage giả) */
const store={};
global.localStorage={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
const PSkin=require('../js/pskin.js');
let bad=0;const ck=(ok,m)=>{console.log(ok?'  ✓':'  ✗',m);if(!ok)bad++;};
const reset=()=>{for(const k in store)delete store[k];};
const sv=require('fs').readFileSync(__dirname+'/../server/src/skins.js','utf8');
const srv=[...sv.split('\n').find(l=>l.includes('SKIN_IDS=')).matchAll(/'(\w+)'/g)].map(m=>m[1]);

ck(PSkin.IDS.length===11&&PSkin.IDS.slice().sort().join()===srv.slice().sort().join(),'11 skin, danh sách trùng server/src/skins.js');
const ps=require('../js/view/pawn-skins.js');
ck(ps.list.map(s=>s.id).sort().join()===PSkin.IDS.slice().sort().join(),'đủ skin khớp view/pawn-skins.js');
ck(PSkin.list.filter(s=>s.from==='biet').map(s=>s.id).sort().join()==='bikini,pizza,police','bikini / police / pizza do Mr. Biết tặng');
{const src=require('fs').readFileSync(__dirname+'/../js/i18n-data.js','utf8');const D=eval(src.replace(/'use strict';/,'').replace(/const I18N_DATA=/,'global.__D=').replace(/const I18N_BOTS=[^;]*;/,''));
  const D2=global.__D;
  ck(PSkin.list.every(s=>D2[s.name]&&D2[s.name].length>=5&&D2[s.name].every(t=>t.trim().split(/\s+/).length===1)),'tên skin 1 từ ở cả 6 ngôn ngữ (en/de/ru/ja/zh có bản dịch)');
  ck(PSkin.list.map(s=>D2[s.name][0]).join()==='Christmas,Yeehaw,Conical,Beach,Skirt,Drip,Kid,Ghutra,Bikini,COP!,Pizza','tên tiếng Anh đúng yêu cầu');}
const GIFT={basic:['santa'],attacker:['cowboy'],defender:['nonla'],thug:['drip'],mirror:['skirt'],keeper:['swim'],control:['baby'],gambler:['ghutra'],biet:['bikini','police','pizza']};
reset();
ck(PSkin.IDS.every(id=>!PSkin.has(id))&&PSkin.get()==='','mới chơi: khóa hết, quân gốc');
ck(PSkin.set('santa')===false&&PSkin.get()==='','chưa mở khóa thì không chọn được');
ck(PSkin.beat('dumb').length===0&&PSkin.count()===0,'thắng Bé khờ: không tặng gì');
ck(PSkin.beat(null).length===0&&PSkin.beat('').length===0&&PSkin.beat('khongco').length===0,'bot rỗng/lạ: không tặng gì');
ck(Object.values(GIFT).flat().sort().join()===PSkin.IDS.slice().sort().join(),'chia đủ 11 skin, không trùng, không sót');
for(const bot in GIFT){
  reset();const g=PSkin.beat(bot);
  ck(g.slice().sort().join()===GIFT[bot].slice().sort().join()&&PSkin.count()===GIFT[bot].length,'thắng '+bot+' → đúng '+GIFT[bot].join('+'));
  ck(PSkin.beat(bot).length===0,'  thắng lại '+bot+': không tặng thêm');
}
reset();PSkin.beat('thug');
ck(PSkin.set('drip')&&PSkin.get()==='drip','chọn skin đã được tặng');
ck(PSkin.set('pizza')===false&&PSkin.get()==='drip','skin của bot khác vẫn khóa, giữ lựa chọn cũ');
ck(PSkin.set('')&&PSkin.get()==='','chọn lại quân gốc');
reset();for(const b in GIFT)PSkin.beat(b);ck(PSkin.count()===11,'thắng hết bot: đủ 11 skin');
store['bloc.pskin']='hack';ck(PSkin.get()==='','id lạ trong localStorage bị bỏ');
store['bloc.pskinB']='{không phải json';ck(PSkin.get()===''&&PSkin.count()>=0,'localStorage hỏng không làm sập');
let n=0;PSkin.onChange(()=>n++);reset();PSkin.beat('basic');PSkin.set('santa');ck(n===1,'onChange chạy khi đổi skin');
console.log(bad?'CÓ LỖI':'ĐẠT');process.exit(bad?1:0);
