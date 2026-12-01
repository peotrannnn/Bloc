#!/usr/bin/env node
'use strict';
/* Kiểm thử Stage.prewarm / stale / cảnh báo shader giữa ván (js/view/stage.js) bằng renderer giả:   node tools/prewarm-test.js
   Kiểm: (1) lúc vẽ thử MỌI vật đều visible và frustumCulled=false (để shader bóng/texture của vật ngoài tầm nhìn cũng được nạp), (2) sau đó trả đúng
   trạng thái cũ, (3) Marks/Badges/Clutch.prewarm được gọi, (4) stale() đổi khi số đèn hoặc biome đổi, (5) Stage.render báo khi có shader mới sau prewarm. */
const vm=require('vm'),fs=require('fs'),path=require('path');
let fails=0,checks=0;const ok=(c,m)=>{checks++;if(!c){fails++;console.log('  ✗',m);}};
const mk=(o)=>Object.assign({visible:true,frustumCulled:true,children:[]},o||{});
const objs=[mk({name:'a'}),mk({name:'hidden',visible:false}),mk({name:'far',frustumCulled:true}),mk({name:'noCull',frustumCulled:false}),mk({name:'light',isLight:true})];
const scene={children:objs,traverse(f){f(this);objs.forEach(f);},visible:true,frustumCulled:true};
let seen=null,called=[],programs=[],notes=[];
const ren={
  info:{programs},compile(){called.push('compile');},render(){seen=objs.map(o=>[o.visible,o.frustumCulled]);called.push('render');},
  getContext:()=>({finish(){called.push('finish');}}),shadowMap:{needsUpdate:false},initTexture(){}
};
const els={evalbar:{hidden:true}},order=[];
const ctx=vm.createContext({console,performance,setTimeout,requestAnimationFrame:f=>setTimeout(f,0),document:{getElementById:id=>els[id]||null},
  Loading:{warm(on){order.push('loading:'+on);}},
  Marks:{prewarm(){called.push('marks');}},Badges:{prewarm(){called.push('badges');}},Clutch:{prewarm(){called.push('clutch');},warmShow(){order.push('ltn:show');},warmHide(){order.push('ltn:hide');}},
  S:{mapInfo:{biome:'forest'}},Perf:{note(w,ms,slow){notes.push(w);}},Weather:undefined,Terrain:undefined});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js/view/stage.js'),'utf8')+';globalThis.Stage=Stage;',ctx);
const St=ctx.Stage;St.ren=ren;St.scene=scene;St.cam={};St.invalidate=function(){};
ok(St.stale()===true,'chưa prewarm lần nào: stale()');
St.prewarm();
ok(called.includes('marks')&&called.includes('badges')&&called.includes('clutch'),'gọi Marks/Badges/Clutch.prewarm: '+called.join(','));
ok(called.indexOf('compile')<called.indexOf('render')&&called.indexOf('render')<called.indexOf('finish'),'thứ tự compile → render → finish');
ok(seen.every(x=>x[0]===true&&x[1]===false),'lúc vẽ thử: mọi vật visible=true và frustumCulled=false');
ok(objs[1].visible===false&&objs[2].frustumCulled===true&&objs[3].frustumCulled===false&&objs[0].visible===true,'sau đó trả đúng trạng thái cũ');
ok(St.stale()===false,'vừa prewarm xong: không còn stale');
ctx.S.mapInfo.biome='desert';ok(St.stale()===true,'đổi biome → stale');
St.prewarm();ok(St.stale()===false,'prewarm lại: hết stale');
objs.push(mk({isLight:true}));ok(St.stale()===true,'thêm một đèn (skin cảnh sát) → stale');
St.prewarm();
programs.length=0;
ren.render=function(){programs.push({});};St.render();
ok(notes.length===1&&/\+1/.test(notes[0]),'có shader mới sau prewarm: ghi cảnh báo ('+notes[0]+')');
notes.length=0;ren.render=function(){};St.render();
ok(notes.length===0,'không có shader mới: im lặng');

/* ---- prewarmPresent: vẽ vài khung THẬT dưới màn hình tải, hiện tạm #ltn/#evalbar, rồi trả đúng trạng thái ---- */
(async()=>{
  let frames=0,fences=0,seenP=[],seenBar=null;
  ren.render=function(){frames++;seenP.push(objs.map(o=>[o.visible,o.frustumCulled]));seenBar=els.evalbar.hidden;};
  ren.getContext=()=>({readPixels(){fences++;},RGBA:1,UNSIGNED_BYTE:2,finish(){}});
  objs[1].visible=false;els.evalbar.hidden=true;order.length=0;
  await St.prewarmPresent(3);
  ok(frames===3,'prewarmPresent vẽ đúng 3 khung thật ('+frames+')');
  ok(fences===3,'mỗi khung có hàng rào GPU (readPixels) ('+fences+')');
  ok(seenP.every(f=>f.every(x=>x[0]===true&&x[1]===false)),'lúc present: mọi vật visible + không bị cắt');
  ok(seenBar===false,'#evalbar được hiện tạm lúc present');
  ok(els.evalbar.hidden===true,'#evalbar trả lại trạng thái ẩn');
  ok(objs[1].visible===false&&objs[2].frustumCulled===true,'trả đúng trạng thái vật sau present');
  ok(order[0]==='loading:true'&&order[1]==='ltn:show'&&order.slice(-2).join()==='ltn:hide,loading:false','thứ tự: Loading.warm(true) → hiện #ltn → … → ẩn #ltn → Loading.warm(false) ('+order.join(',')+')');
  console.log('\n'+checks+' kiểm tra, '+(fails?fails+' LỖI':'TẤT CẢ ĐẠT'));process.exit(fails?1:0);
})();
