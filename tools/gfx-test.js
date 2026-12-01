#!/usr/bin/env node
'use strict';
/* Kiểm thử js/gfx.js (đồ họa Nhẹ tự động) bằng DOM/localStorage giả:   node tools/gfx-test.js */
const vm=require('vm'),fs=require('fs'),path=require('path');
let fails=0,checks=0;const ok=(c,m)=>{checks++;if(!c){fails++;console.log('  ✗',m);}};
function env(store){
  const cls=new Set(),toasts=[],calls={pr:[],resize:0};
  const body={classList:{toggle(c,on){on?cls.add(c):cls.delete(c);},add:c=>cls.add(c),remove:c=>cls.delete(c)},appendChild(e){toasts.push(e);}};
  const el={classList:{add(){},remove(){}},setAttribute(){}};
  const ctx=vm.createContext({console,setTimeout:()=>0,clearTimeout(){},devicePixelRatio:1.5,
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}},
    document:{body,getElementById:()=>null,createElement:()=>el},
    Stage:{ren:{setPixelRatio:v=>calls.pr.push(v)}},App:{rw:5,onResize(){calls.resize++;}},I18n:{t:s=>s}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js','gfx.js'),'utf8')+';globalThis.Gfx=Gfx;',ctx);
  return{G:ctx.Gfx,cls,calls,ctx};
}
let st={},e=env(st);
ok(e.G.mode==='auto'&&!e.G.lite(),'mặc định: auto, chưa nhẹ');
ok(!e.cls.has('gfx-lite'),'chưa có lớp gfx-lite');
ok(e.G.strike(1999)===false&&!e.G.lite(),'đứng < 2 s: bỏ qua');
ok(e.G.strike(130000)===false&&!e.G.lite(),'đứng > 120 s (ngủ máy/treo debug): bỏ qua');
ok(e.G.strike(5766)===true&&e.G.lite(),'đứng 5,7 s ở auto → chuyển Nhẹ');
ok(e.cls.has('gfx-lite'),'thêm lớp gfx-lite');
ok(e.calls.pr.includes(1)&&e.calls.resize>=1,'pixelRatio về 1 và đặt lại canvas');
ok(st['bloc.gfx.auto']==='1','ghi nhớ cho lần mở sau');
ok(e.G.strike(9000)===false,'đã nhẹ rồi: không strike lần hai');
ok(/tự giảm/.test(e.G.info()),'info() cho biết là tự giảm: '+e.G.info());
/* mở lại trang: nhớ trạng thái */
let e2=env(st);ok(e2.G.lite()&&e2.cls.has('gfx-lite'),'mở lại: vẫn nhẹ (auto đã nhớ)');
/* chọn tay Đầy đủ: không bao giờ tự giảm, và xóa dấu tự giảm */
e2.G.setMode('full');ok(!e2.G.lite()&&!e2.cls.has('gfx-lite')&&!st['bloc.gfx.auto'],'chọn Đầy đủ: bỏ nhẹ + xóa dấu tự giảm');
ok(e2.G.strike(8000)===false&&!e2.G.lite(),'chế độ full: không tự giảm');
/* chọn tay Nhẹ */
e2.G.setMode('lite');ok(e2.G.lite()&&e2.cls.has('gfx-lite')&&st['bloc.gfx']==='lite','chọn Nhẹ: nhẹ + lưu');
/* về Tự động: thử lại từ đầu */
e2.G.setMode('auto');ok(!e2.G.lite(),'về Tự động: đầy đủ lại, chờ strike mới');
e2.G.setMode('bậy');ok(e2.G.mode==='auto','giá trị lạ: bỏ qua');
/* localStorage hỏng không làm gãy */
const bad=env({});ok(typeof bad.G.lite()==='boolean','không gãy khi localStorage trống');
console.log('\n'+checks+' kiểm tra, '+(fails?fails+' LỖI':'TẤT CẢ ĐẠT'));process.exit(fails?1:0);
