#!/usr/bin/env node
'use strict';
/* Kiểm thử chuông báo sắp hết giờ lượt (Sfx.clock):   node tools/bell-test.js
   AudioContext giả, đếm số dao động phát ra: tick = 1, một hồi chuông = 6, hai hồi chuông = 12.
   Kiểm: chuông ở mốc 10s và 5s, tick các giây còn lại, không kêu lại trong cùng một giây, lượt mới kêu lại, bộ đếm nhảy cóc không lỡ chuông, tắt tiếng thì im. */
const fs=require('fs'),vm=require('vm'),path=require('path');
let osc=0;
const node=()=>new Proxy(function(){},{get:(t,p)=>p==='value'?0:node(),set:()=>true,apply:()=>node()});
class AC{
  constructor(){this.state='running';this.sampleRate=8000;this.currentTime=0;this.destination=node();}
  createGain(){return node();} createDynamicsCompressor(){return node();} createBiquadFilter(){return node();}
  createStereoPanner(){return node();} createBufferSource(){return node();}
  createBuffer(c,L){return{getChannelData:()=>new Float32Array(L)};}
  createOscillator(){osc++;return node();} resume(){return Promise.resolve();} suspend(){}
}
global.window={AudioContext:AC};global.document={addEventListener(){},hidden:false,readyState:'complete'};
vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','js/sfx.js'),'utf8')+';globalThis.Sfx=Sfx;');
Sfx.unlock();
const kind=n=>n===1?'tick':n===6?'BELL':n===12?'BELL2':'?'+n;
// chạy một dãy giây còn lại, trả về chuỗi tiếng phát ra
function run(seq,s){const out=[];for(const tl of seq){const b=osc;Sfx.clock(tl,s);const d=osc-b;out.push(tl+':'+(d?kind(d):'-'));}return out.join('  ');}
let fails=0;const eq=(name,got,want)=>{const ok=got===want;if(!ok)fails++;console.log((ok?'✓':'✗')+' '+name+(ok?'':'\n   got : '+got+'\n   want: '+want));};

// 1) lượt đầy đủ 12→0, gọi lặp lại cùng một giây (UI vẽ nhiều lần) không phát lại
let s={};
eq('lượt đầy đủ: chuông ở 10s và 5s, tick các giây còn lại, lặp cùng giây không kêu lại',
  run([12,11,10,10,10,9,8,7,6,5,5,4,3,2,1,0],s),
  '12:-  11:-  10:BELL  10:-  10:-  9:tick  8:tick  7:tick  6:tick  5:BELL2  5:-  4:tick  3:tick  2:tick  1:tick  0:-');
// 2) sang lượt mới (tl > 10 hoặc 0) → chuông kêu lại
eq('lượt kế tiếp chuông lại kêu', run([30,11,10,9],s), '30:-  11:-  10:BELL  9:tick');
// 3) đối thủ đang đi (truyền 0) rồi tới lượt mình
s={};eq('lượt đối thủ im lặng, tới lượt mình mới kêu', run([0,0,0,10,9],s), '0:-  0:-  0:-  10:BELL  9:tick');
// 4) bộ đếm nhảy cóc qua mốc 10 và mốc 5 → vẫn kêu chuông, không lỡ
s={};eq('nhảy cóc 11→9: vẫn có chuông 10s', run([11,9,8],s), '11:-  9:BELL  8:tick');
s={};eq('nhảy cóc qua mốc 5 (7→4): hai hồi chuông', run([10,7,4,3],s), '10:BELL  7:tick  4:BELL2  3:tick');
// 5) lần đầu thấy đã còn ≤5s (vd vừa nối lại mạng): chỉ hai hồi chuông, không dồn cả hai
s={};eq('vào thẳng 4s: chỉ BELL2', run([4,3],s), '4:BELL2  3:tick');
// 6) hai nơi gọi (Classic và Rush) dùng trạng thái riêng, không dẫm lên nhau
const a={},b={};run([10],a);const before=osc;Sfx.clock(10,b);eq('trạng thái tách riêng theo nơi gọi', kind(osc-before), 'BELL');
// 7) tắt tiếng → không phát, không lỗi
Sfx.setOn(false);s={};const b0=osc;Sfx.clock(10,s);Sfx.clock(5,s);eq('tắt tiếng: im lặng', String(osc-b0), '0');
Sfx.setOn(true);

console.log(fails?'\n'+fails+' LỖI':'\nTẤT CẢ ĐẠT');process.exit(fails?1:0);
