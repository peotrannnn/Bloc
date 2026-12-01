'use strict';
/* Cài đặt tập trung: một hộp thoại dùng chung ở menu và trong ván. */
const Settings=(function(){
  const rows=[['master','Âm lượng tổng'],['sfx','Hiệu ứng'],['amb','Âm thanh môi trường'],['music','Nhạc nền']];
  let el=null;
  const values=()=>({master:Sfx.st.master,sfx:Sfx.st.sfx,amb:Sfx.st.amb,music:Sfx.st.music,mute:!Sfx.on});
  function paint(){
    if(!el)return;const v=values();
    for(const [k] of rows){const r=el.querySelector('#st_'+k),o=r.nextElementSibling,p=Math.round(v[k]*100);r.value=p;r.style.setProperty('--p',p+'%');o.textContent=p+'%';}
    el.querySelector('#st_mute').checked=v.mute;el.classList.toggle('mt',v.mute);
    if(typeof Clutch!=='undefined')el.querySelector('#st_ltn').checked=Clutch.enabled();
    if(typeof Gfx!=='undefined')el.querySelector('#stGfx').value=Gfx.mode;
    for(const b of el.querySelectorAll('#stSkins button'))b.setAttribute('aria-pressed',b.dataset.id===Skins.get());
  }
  function build(){
    el=document.createElement('div');el.id='st';el.hidden=true;
    el.innerHTML='<div class="win" role="dialog" aria-modal="true" aria-labelledby="stT"><div class="tb"><span id="stT">Cài đặt</span><button id="stX" class="wx" aria-label="Đóng" title="Đóng (Esc)">X</button></div><div class="wb"><div class="sub">Âm thanh</div>'+rows.map(([k,t])=>'<label class="srow"><span>'+t+'</span><input type="range" id="st_'+k+'" min="0" max="100" step="1"><output>0%</output></label>').join('')+'<label class="schk"><input type="checkbox" id="st_mute"><span>Tắt toàn bộ âm thanh</span></label>'+
      '<div class="sub">Giao diện</div>'+
      '<div class="srow2" data-tn="Theme mặc định" data-tip="Bộ màu của menu, Classic và Rush (nền vẫn đen). Hỗn Loạn luôn theo màu của bản đồ."><span>Theme mặc định</span><div class="skg" id="stSkins" role="group" aria-label="Theme mặc định"></div></div>'+
      '<label class="schk" data-tn="Sấm chớp" data-tip="Hỗn Loạn: khi một nước đi đảo ngược cục diện hoặc rất hay thì có sấm và chớp nhẹ sau bàn cờ. Tắt nếu bạn nhạy với ánh sáng nhấp nháy."><input type="checkbox" id="st_ltn"><span>Sấm chớp khi có nước đi quyết định</span></label>'+
      '<div class="srow2" data-tn="Ngôn ngữ"><span>Ngôn ngữ</span><select id="stLang" aria-label="Ngôn ngữ"></select></div>'+
      '<div class="srow2" data-tn="Đồ họa" data-tip="Tự động: game tự chuyển sang Nhẹ nếu máy bị đứng hình do đồ họa. Nhẹ: bỏ bộ lọc màu trên bàn cờ, giảm độ phân giải; khử răng cưa chỉ tắt ở lần mở game kế tiếp."><span>Đồ họa</span><select id="stGfx" aria-label="Đồ họa"><option value="auto">Tự động</option><option value="full">Đầy đủ</option><option value="lite">Nhẹ</option></select></div>'+
      '<div class="srow2 lk" data-tn="Theme biome" data-tip="Khi vô bản đồ Hỗn Loạn, giao diện tự đổi theo biome nên không chỉnh ở đây."><span>Theme biome</span><em>tự động theo bản đồ</em></div>'+
      '<div class="cfb"><button id="stReset">Mặc định</button><button id="stOk" class="p">Xong</button></div></div></div>';
    document.body.appendChild(el);
    const sg=el.querySelector('#stSkins');   /* ô màu vuông: viền + chấm là màu chủ đạo của bộ, nền đen */
    for(const s of Skins.list){
      const b=document.createElement('button');b.type='button';b.dataset.id=s.id;b.dataset.tn=s.name;b.dataset.tip='Bộ màu '+s.name;b.setAttribute('aria-label',s.name);
      b.style.setProperty('--c',s.g);b.onclick=()=>{Skins.set(s.id);Sfx.play('ui:tick');};sg.appendChild(b);
    }
    const lg=el.querySelector('#stLang');   /* tên ngôn ngữ luôn viết bằng chính ngôn ngữ đó, không dịch */
    for(const [id,name] of I18n.LANGS){const o=document.createElement('option');o.value=id;o.textContent=name;lg.appendChild(o);}
    lg.value=I18n.lang;lg.onchange=()=>{I18n.set(lg.value);Sfx.play('ui:tick');};
    I18n.onChange(l=>{lg.value=l;});
    Skins.onChange(paint);
    for(const [k] of rows){const r=el.querySelector('#st_'+k);r.oninput=()=>{Sfx.set(k,+r.value/100);if(k==='music'&&typeof BgAudio!=='undefined'){}paint();};r.onchange=()=>Sfx.play('ui:tick');}
    el.querySelector('#st_ltn').onchange=e=>{if(typeof Clutch!=='undefined')Clutch.setEnabled(e.target.checked);Sfx.play('ui:tick');};
    el.querySelector('#stGfx').onchange=e=>{if(typeof Gfx!=='undefined')Gfx.setMode(e.target.value);Sfx.play('ui:tick');};
    el.querySelector('#st_mute').onchange=e=>{Sfx.unlock();Sfx.setOn(!e.target.checked);paint();};
    el.querySelector('#stReset').onclick=()=>{if(typeof Gfx!=='undefined')Gfx.setMode('auto');if(typeof Clutch!=='undefined')Clutch.setEnabled(true);Skins.set(Skins.def);Sfx.setOn(true);Sfx.set('master',.8);Sfx.set('sfx',1);Sfx.set('amb',.7);Sfx.set('music',.6);paint();};
    el.querySelector('#stX').onclick=el.querySelector('#stOk').onclick=close;
    el.addEventListener('pointerdown',e=>{if(e.target===el)close();});
    paint();
  }
  function open(){if(!el)build();el.hidden=false;const w=el.querySelector('.win');w.classList.remove('pop');void w.offsetWidth;w.classList.add('pop');el.querySelector('#st_master').focus();}
  function close(){if(el)el.hidden=true;}
  for(const id of ['mSet','bSet']){const b=document.getElementById(id);if(b)b.addEventListener('click',open);}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&el&&!el.hidden){e.preventDefault();e.stopImmediatePropagation();close();return;}if((e.key==='o'||e.key==='O')&&!e.repeat&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)){e.preventDefault();e.stopImmediatePropagation();el&&!el.hidden?close():open();}});
  Sfx.onChange(paint);
  return{open,close,toggle:()=>el&&!el.hidden?close():open(),isOpen:()=>!!el&&!el.hidden};
})();
