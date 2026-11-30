'use strict';
/* [PSKIN-UI] Màn chọn skin quân cờ (#scSkin). Dữ liệu/luật mở khóa ở pskin.js, hình ở view/pawn-skins.js.
   Chỉ mở từ nút "Skin" ở menu chính.
     PSkinUI.paint() */
const PSkinUI=(function(){
  const tr=s=>(typeof T==='function'?T(s):s);
  let tm=0;
  function paint(){
    const g=document.getElementById('skGrid');if(!g)return;
    g.textContent='';
    const cur=PSkin.get();
    const items=[{id:'',name:'Gốc'}].concat(PSkin.list);
    for(const o of items){
      const open=o.id===''||PSkin.has(o.id);
      const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');
      const on=open&&cur===o.id;b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-checked',String(on));
      const bn=o.from&&typeof AIs!=='undefined'?AIs.get(o.from).name:'';
      b.textContent=tr(o.name)+(open?'':' - '+tr('Thắng '+bn));
      if(!open){b.classList.add('locked');b.onclick=()=>note('Thắng '+bn+' để mở khóa skin này');}
      else b.onclick=()=>{PSkin.set(o.id);paint();};
      g.appendChild(b);
    }
    const nt=document.getElementById('skNote');if(nt&&!nt.dataset.keep)nt.textContent=tr('Skin hiện trong ván online và ván đấu với máy.');
  }
  function note(msg){const nt=document.getElementById('skNote');if(!nt)return;nt.dataset.keep='1';nt.textContent=tr(msg);clearTimeout(tm);tm=setTimeout(()=>{delete nt.dataset.keep;nt.textContent=tr('Skin hiện trong ván online và ván đấu với máy.');},3500);}
  return{paint};
})();
