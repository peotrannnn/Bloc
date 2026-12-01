'use strict';
/* [GFX] Chế độ đồ họa + TỰ GIẢM khi máy bị đứng hình do đồ họa. Dùng chung cho mọi máy, không cần người chơi biết gì.
   Vì sao: nhiều máy (nhất là Windows + GPU Intel tích hợp qua ANGLE/D3D11) thỉnh thoảng bị trình duyệt/GPU "treo" cấp khung hình 5-10 s dù luồng JS vẫn rảnh
   (Stall.log: kind 'khung hình trễ (rAF)', jsTre:false). Lỗi nằm ngoài trang nên game không sửa tận gốc được, nhưng có thể (1) PHÁT HIỆN, (2) giảm phần việc
   mà compositor/GPU phải làm, (3) nhớ lại cho lần mở sau, (4) cho người chơi tự chỉnh.
   Ba chế độ (localStorage 'bloc.gfx'):
     auto  (mặc định) = Đầy đủ; nếu Stall.js báo một cú đứng GPU thật (Gfx.strike) thì tự chuyển sang Nhẹ và nhớ ('bloc.gfx.auto'=1).
     full  = luôn Đầy đủ (không bao giờ tự giảm).   lite = luôn Nhẹ.
   Nhẹ gồm: (a) bỏ bộ lọc CSS màu biome trên canvas WebGL + lớp vignette + mix-blend-mode của thanh đánh giá (CSS: body.gfx-lite, áp NGAY, không biên dịch lại shader),
   (b) pixelRatio tối đa 1 (áp ngay qua setPixelRatio), (c) khử răng cưa (MSAA) tắt: chỉ đổi được lúc tạo renderer nên có hiệu lực từ lần mở game kế tiếp. */
const Gfx=(function(){
  const K='bloc.gfx',KA='bloc.gfx.auto',MIN_STRIKE=2000,MAX_STRIKE=120000;
  let mode='auto',auto=false,toastT=0,subs=[];
  try{const m=localStorage.getItem(K);if(m==='full'||m==='lite'||m==='auto')mode=m;auto=localStorage.getItem(KA)==='1';}catch(e){}
  const lite=()=>mode==='lite'||(mode==='auto'&&auto);
  const save=()=>{try{localStorage.setItem(K,mode);if(auto)localStorage.setItem(KA,'1');else localStorage.removeItem(KA);}catch(e){}};
  const T=s=>(typeof I18n!=='undefined'&&I18n.t)?I18n.t(s):s;
  /* Áp chế độ hiện tại lên trang đang chạy (không đụng shader, không tạo lại renderer). */
  function apply(){
    try{if(document.body)document.body.classList.toggle('gfx-lite',lite());}catch(e){}
    try{
      if(typeof Stage!=='undefined'&&Stage.ren){
        Stage.ren.setPixelRatio(Math.min(devicePixelRatio,lite()?1:2));
        if(typeof App!=='undefined'){App.rw=0;App.onResize();}   /* setPixelRatio đổi kích thước bộ đệm: đặt lại canvas + vẽ ngay */
      }
    }catch(e){}
    for(const f of subs){try{f();}catch(e){}}
  }
  function toast(msg){
    try{
      let el=document.getElementById('gfxToast');
      if(!el){el=document.createElement('div');el.id='gfxToast';el.setAttribute('role','status');document.body.appendChild(el);}
      el.textContent=T(msg);el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),9000);
    }catch(e){}
  }
  /* Stall.js gọi khi khung hình không tới ≥ 2 s mà luồng JS RẢNH (jsTre:false), trang đang hiện. Chỉ ở chế độ auto và chỉ một lần. */
  function strike(ms){
    if(mode!=='auto'||auto||!(ms>=MIN_STRIKE&&ms<=MAX_STRIKE))return false;
    auto=true;save();apply();
    toast('Máy bạn vừa bị đứng hình do đồ họa. Game đã tự chuyển sang đồ họa Nhẹ (đổi lại ở Cài đặt → Đồ họa).');
    return true;
  }
  function setMode(m){
    if(m!=='auto'&&m!=='full'&&m!=='lite')return;
    mode=m;auto=false;save();apply();   /* chọn tay (hoặc quay về Tự động) thì xóa dấu "tự giảm" để thử lại từ đầu */
  }
  return{lite,apply,strike,setMode,toast,
    get mode(){return mode;},get auto(){return auto;},
    info:()=>mode+(auto?'+tự giảm':'')+(lite()?'/nhẹ':'/đầy đủ'),
    onChange(f){subs.push(f);}};
})();
Gfx.apply();
