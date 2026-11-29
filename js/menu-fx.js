'use strict';
/* Easter egg ở menu: thỉnh thoảng con Blocker lú nửa người lên sau mép trên ô terminal (góc phải).
   Rê chuột / chạm vào là nó thụt xuống ngay. Chỉ chạy khi menu đang hiện và tab đang mở. Giao diện: css/menu-fx.css.
   Thêm: 25% số lần menu hiện lên thì nó đã ló sẵn đó (không trượt lên), và mỗi lần bấm nút có một nhịp nhòe VHS (đỏ/xanh lá/xanh dương) rất nhẹ kèm quét dòng CRT; ngoài lúc bấm thì không có hiệu ứng CRT nào chạy. */
const MenuFx=(()=>{
  const menu=document.getElementById('menu'),win=menu&&menu.querySelector(':scope>.win');
  if(!win)return{};
  const box=document.createElement('div');box.className='peek';box.setAttribute('aria-hidden','true');
  const img=new Image();img.src='img/blocker-peek.png';img.alt='';img.draggable=false;box.appendChild(img);win.appendChild(box);
  const rnd=(a,b)=>a+Math.random()*(b-a);
  let timer=0,hideT=0,shown=false;
  function hide(fast){
    clearTimeout(hideT);if(!shown)return;shown=false;
    box.classList.toggle('bye',!!fast);box.classList.remove('on');
  }
  const PRE=.25;                                                /* xác suất nó đã ló sẵn khi menu vừa hiện */
  function show(instant){
    if(menu.hidden||document.hidden||shown)return;
    shown=true;box.classList.remove('bye');
    if(instant===true){box.classList.add('now');box.classList.add('on');void box.offsetWidth;box.classList.remove('now');}   /* 'now' = không chuyển động: có mặt luôn */
    else box.classList.add('on');
    hideT=setTimeout(()=>hide(false),rnd(4500,8000));         /* tự thụt xuống nếu không ai đụng tới */
  }
  function enter(){if(Math.random()<PRE)show(true);schedule(true);}
  function schedule(first){
    clearTimeout(timer);
    timer=setTimeout(()=>{show();schedule(false);},first?rnd(8000,16000):rnd(25000,70000));   /* lâu lâu mới ló: lần đầu 8–16s, sau đó 25–70s */
  }
  const bye=()=>hide(true);
  box.addEventListener('pointerenter',bye);box.addEventListener('pointermove',bye);box.addEventListener('pointerdown',bye);
  /* menu ẩn (vào ván) → thụt ngay, hẹn lại; menu hiện lại → đếm từ đầu */
  new MutationObserver(()=>{if(menu.hidden){hide(true);clearTimeout(timer);}else enter();}).observe(menu,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide(true);});
  if(!menu.hidden)enter();

  /* VHS: bấm nút nào trong menu cũng có một nhịp nhòe màu ngắn (Web Animations: không phá animation CSS đang có trên cửa sổ) */
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  const C=(a,b,c,d)=>`drop-shadow(${a}px 0 0 rgba(255,30,60,${d})) drop-shadow(${b}px 0 0 rgba(40,130,255,${d})) drop-shadow(0 ${c}px 0 rgba(0,255,120,${d*.75}))`;
  const KF=[
    {filter:C(-3,3,-1,.55)+' brightness(1.22)',transform:'translateX(-2px) skewX(-.7deg)'},
    {filter:C(2,-2,1,.45)+' brightness(1.12)',transform:'translateX(2px) skewX(.5deg)',offset:.3},
    {filter:C(-1.5,1.5,-.5,.3)+' brightness(1.05)',transform:'translateX(-1px)',offset:.6},
    {filter:C(0,0,0,0)+' brightness(1)',transform:'translateX(0)'}];
  let vhsA=null,fxT=0;
  function vhs(){if(reduce.matches||menu.hidden)return;if(vhsA)vhsA.cancel();vhsA=win.animate(KF,{duration:300,easing:'steps(6,end)'});vhsA.onfinish=()=>{vhsA=null;};
    menu.classList.remove('fx');void menu.offsetWidth;menu.classList.add('fx');clearTimeout(fxT);fxT=setTimeout(()=>menu.classList.remove('fx'),380);   /* quét dòng + dải sáng + tối góc bùng một nhịp */
  }
  menu.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button');if(b&&!b.disabled)vhs();});
  return{show,hide,vhs};
})();
