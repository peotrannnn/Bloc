'use strict';
/* [PSKIN] Skin quân cờ ĐANG CHỌN + MỞ KHÓA (chỉ trang trí, không ảnh hưởng luật; hình dựng ở view/pawn-skins.js).
   Dùng cho: online (Classic / Hỗn Loạn / Rush) và đấu với máy. Máy đấu máy và ván xem lại không dùng.
   Mở khóa: mỗi bot TẶNG vài skin khi bạn thắng nó (Bé Khờ `dumb` không tặng gì): Cơ bản→santa · Lấn Ép→cowboy · Nhây Nhưa→nonla · Lưu Manh→drip · Bắt Chước→skirt
   · Thủ Môn→swim · Kiểm Soát→baby · Con Bạc→ghutra · Mr. Biết→bikini + police + pizza. Bảng ở `GIFT` dưới đây.
   Mở khóa lưu ở localStorage (chỉ client, ai sửa được; vì là đồ trang trí nên server không kiểm).
   Lưu: 'bloc.pskin' (id đang chọn, '' = quân gốc) · 'bloc.pskinB' (JSON: các bot đã thắng).
   PSkin.IDS phải TRÙNG server/src/skins.js (SKIN_IDS).
     PSkin.list · PSkin.get() (đã kiểm mở khóa) · PSkin.set(id) · PSkin.has(id) · PSkin.from(id) → id bot tặng skin
     PSkin.beat(botId) → mảng id vừa mở khóa · PSkin.valid(id) · PSkin.onChange(fn) */
const PSkin=(function(){
  const KS='bloc.pskin',KB='bloc.pskinB';
  /* tên 1 từ (tiếng Việt là khóa dịch, xem tools/i18n-src/d7.py) */
  const LIST=[
    {id:'santa',  name:'Giáng Sinh',from:'basic'},
    {id:'cowboy', name:'Cao bồi',   from:'attacker'},
    {id:'nonla',  name:'Nón lá',    from:'defender'},
    {id:'swim',   name:'Đi biển',   from:'keeper'},
    {id:'skirt',  name:'Váy',       from:'mirror'},
    {id:'drip',   name:'Drip',      from:'thug'},
    {id:'baby',   name:'Em bé',     from:'control'},
    {id:'ghutra', name:'Ghutra',    from:'gambler'},
    {id:'bikini', name:'Bikini',    from:'biet'},
    {id:'police', name:'Cớm!',      from:'biet'},
    {id:'pizza',  name:'Pizza',     from:'biet'}
  ];
  const IDS=LIST.map(s=>s.id);
  let mem={sel:'',beat:[]};   /* dự phòng khi localStorage bị chặn */
  const subs=[];
  const lsGet=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
  const lsSet=(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}};
  const beaten=()=>{   /* localStorage dùng được → nó là nguồn sự thật (không có/hỏng = chưa thắng bot nào); bị chặn → dùng bộ nhớ */
    let raw;try{raw=localStorage.getItem(KB);}catch(e){return mem.beat;}
    let a=null;try{a=JSON.parse(raw||'null');}catch(e){}
    return Array.isArray(a)?a.filter(x=>typeof x==='string'):[];
  };
  const valid=id=>IDS.includes(id);
  const from=id=>(LIST.find(s=>s.id===id)||{}).from;
  function has(id){
    if(!valid(id))return false;
    return beaten().includes(from(id));
  }
  function get(){const id=lsGet(KS)||mem.sel;return has(id)?id:'';}
  function set(id){
    if(id&&!has(id))return false;
    mem.sel=id||'';lsSet(KS,mem.sel);
    for(const f of subs)try{f(mem.sel);}catch(e){}
    return true;
  }
  /* Gọi khi người chơi THẮNG máy `botId`. Trả về các skin vừa được mở khóa (để báo trên màn hình). */
  function beat(botId){
    if(!botId||!LIST.some(x=>x.from===botId))return[];
    const before=IDS.filter(has),b=beaten();
    if(b.includes(botId))return[];
    b.push(botId);mem.beat=b;lsSet(KB,JSON.stringify(b));
    return IDS.filter(id=>has(id)&&!before.includes(id));
  }
  return{list:LIST,IDS,valid,has,from,get,set,beat,onChange:f=>{subs.push(f);},
    /* số skin đã mở / tổng */
    count:()=>IDS.filter(has).length};
})();
if(typeof module!=='undefined')module.exports=PSkin;
