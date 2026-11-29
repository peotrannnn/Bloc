'use strict';
/* [SKINS] Bộ màu của giao diện terminal MẶC ĐỊNH (menu, Classic, Rush): nền vẫn đen, chỉ đổi màu chủ đạo (--g) và các màu dẫn xuất.
   KHÔNG đụng Hỗn Loạn: theme theo biome (css/style.css: body[data-biome] :is(header,#board,footer,#cf,#gd)) đặt lại toàn bộ biến màu
   ngay trên các phần tử đó nên luôn thắng màu ở :root mà file này ghi vào.
   Nạp ở <head> để áp màu đã lưu ngay từ đầu (khỏi nháy xanh lá rồi mới đổi). Lưu localStorage 'bloc.skin' (có thể bị chặn: bọc try/catch).
     Skins.list · Skins.get() · Skins.set(id) · Skins.onChange(fn) */
const Skins=(function(){
  const KEY='bloc.skin',DEF='green';
  const LIST=[
    {id:'green',name:'Xanh lá',g:'#2cff6b'},{id:'mint',name:'Bạc hà',g:'#5cffd0'},{id:'cyan',name:'Lam ngọc',g:'#2ee6ff'},{id:'blue',name:'Xanh dương',g:'#5b9dff'},
    {id:'violet',name:'Tím',g:'#b48cff'},{id:'pink',name:'Hồng',g:'#ff6ec7'},{id:'red',name:'Đỏ',g:'#ff5c5c'},{id:'orange',name:'Cam',g:'#ff8a3d'},
    {id:'amber',name:'Hổ phách',g:'#ffb000'},{id:'gold',name:'Vàng',g:'#ffe14a'},{id:'lime',name:'Chanh',g:'#d4ff3a'},{id:'mono',name:'Trắng xám',g:'#e4e4e4'}
  ];
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const hex=a=>'#'+a.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);   /* t=0 → a, t=1 → b */
  const BLACK=[0,0,0],WHITE=[255,255,255];
  /* Bảng màu dẫn xuất từ màu chủ đạo, cùng tỉ lệ với bộ xanh lá gốc (--g2 sáng hơn, --gd viền tối, --mut chữ mờ, --dis vô hiệu, --pn nền cửa sổ) */
  const derive=g=>{const c=rgb(g);return{'--g':g,'--g2':hex(mix(c,WHITE,.55)),'--gd':hex(mix(c,BLACK,.5)),'--mut':hex(mix(c,BLACK,.3)),'--dis':hex(mix(c,BLACK,.72)),
    '--pn':hex(mix(c,BLACK,.965)),'--gr':c.join(',')};};
  let cur=DEF;const subs=[];
  const find=id=>LIST.find(s=>s.id===id)||LIST[0];
  function apply(id){
    const s=find(id),st=document.documentElement.style;cur=s.id;
    if(s.id===DEF){for(const k of Object.keys(derive('#000000')))st.removeProperty(k);}   /* mặc định: để :root trong style.css tự quyết */
    else{const d=derive(s.g);for(const k in d)st.setProperty(k,d[k]);}
  }
  try{apply(localStorage.getItem(KEY)||DEF);}catch(e){apply(DEF);}
  return{
    list:LIST,get:()=>cur,def:DEF,
    set(id){apply(id);try{localStorage.setItem(KEY,cur);}catch(e){}for(const f of subs)f(cur);},
    onChange(f){subs.push(f);}
  };
})();
