'use strict';
/* [I18N] Đa ngôn ngữ ĐƠN GIẢN. Chữ gốc trong code/HTML vẫn là TIẾNG VIỆT (tiếng Việt = giữ nguyên, không tra bảng).
   Các ngôn ngữ khác tra bảng I18N_DATA (js/i18n-data.js): khóa = chữ tiếng Việt, giá trị = [en, de, ru, ja, zh].
   Cách hoạt động:
   - Một MutationObserver dịch TẠI CHỖ mọi nút chữ + thuộc tính (title, data-tip, data-tn, aria-label, placeholder) mà TOÀN BỘ nội dung khớp một khóa.
     Chữ gốc được nhớ lại (WeakMap) nên đổi ngôn ngữ giữa chừng vẫn dịch lại đúng từ tiếng Việt; code gán lại chữ mới thì coi đó là chữ gốc mới.
   - Mẫu có chỗ trống: khóa chứa {} (vd 'Lượt của {}', 'Đối thủ còn {} tường') khớp cả chuỗi, phần {} được dịch đệ quy (tên bot → không dấu, số giữ nguyên).
   - Chuỗi ghép từ nhiều mảnh trong cùng một nút chữ thì phải gọi T('mảnh') ở code (T = I18n.t).
   - KHÔNG dịch: tên người dùng, hội thoại chat của người chơi (nút chữ trực tiếp của .chm không phải .sys và .chf), icon/emoji/ký hiệu.
   - Tên bot: tiếng Việt giữ nguyên; ngôn ngữ khác hiện bản KHÔNG DẤU (vd 'Mr. Lấn Ép' → 'Mr. Lan Ep'), tự sinh bằng noAccent, không cần ghi vào bảng.
   - Thiếu bản dịch → thử English → rồi tiếng Việt gốc. Mặc định English; lưu localStorage 'bloc.lang'. */
const I18n=(function(){
  const KEY='bloc.lang',DEF='en';
  const LANGS=[['en','English'],['vi','Tiếng Việt'],['de','Deutsch'],['ru','Русский'],['ja','日本語'],['zh','中文']];
  const IDX={en:0,de:1,ru:2,ja:3,zh:4};
  let lang=DEF;
  try{const s=localStorage.getItem(KEY);if(LANGS.some(l=>l[0]===s))lang=s;}catch(e){}
  const D=(typeof I18N_DATA!=='undefined')?I18N_DATA:{};
  const BOTS=(typeof I18N_BOTS!=='undefined')?I18N_BOTS:[];
  const subs=[];
  /* mẫu {} → regex, biên dịch một lần */
  const TPL=[];
  for(const k in D)if(k.indexOf('{}')>=0){
    const parts=k.split('{}').map(p=>p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
    TPL.push({re:new RegExp('^'+parts.join('([\\s\\S]+?)')+'$'),v:D[k]});
  }
  const noAccent=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D');
  const bot=new Set(BOTS);
  const pick=e=>{if(typeof e==='string')return e;const v=e[IDX[lang]];return v||e[0];};
  const memo=new Map();
  function look(c){
    if(bot.has(c))return noAccent(c);   /* tên bot */
    let e=D[c];if(e!=null)return pick(e);
    let m=c.match(/^([\s\S]*?\S)(\s*[:.…!·|,]+)$/);   /* dấu câu / dấu ngăn cuối ('tường  |'): dịch phần chữ rồi gắn lại nguyên khoảng trắng */
    if(m){const r=look(m[1]);if(r!=null)return r+m[2];}
    m=c.match(/^([\s\S]*?\S)\s*(\([A-Za-z0-9 ↑↓]{1,8}\))$/);   /* gợi ý phím cuối: 'Đầu hàng (P)' */
    if(m){const r=look(m[1]);if(r!=null)return r+' '+m[2];}
    for(const t of TPL){
      m=c.match(t.re);if(!m)continue;
      let i=0;return pick(t.v).replace(/\{\}/g,()=>{const x=m[++i];return tr(x);});
    }
    return null;
  }
  function tr(s){
    if(lang==='vi'||typeof s!=='string'||s.length<1)return s;
    const key=s;let r=memo.get(key);if(r!==undefined)return r;
    const a=s.match(/^(\s*(?:\[\[[^\]]*\]\]\s*)*(?:\p{Extended_Pictographic}️?\s*)?)([\s\S]*?)(\s*)$/u);
    const core=a?a[2]:s;
    const o=core?look(core):null;
    r=o==null?s:a[1]+o+a[3];
    if(memo.size>4000)memo.clear();
    memo.set(key,r);return r;
  }

  /* ---------- Dịch DOM tại chỗ ---------- */
  const ATTR=['title','data-tip','data-tn','aria-label','placeholder','alt'];
  const tN=new WeakMap(),aN=new WeakMap();
  const skipText=p=>!p||/^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/.test(p.nodeName)||(p.classList&&((p.classList.contains('chm')&&!p.classList.contains('sys'))||p.classList.contains('chf')||p.classList.contains('chn')||(p.nodeName==='B'&&p.parentNode&&p.parentNode.classList&&p.parentNode.classList.contains('chf'))));
  function doText(n){
    const v=n.nodeValue;if(!v||!v.trim()||skipText(n.parentNode))return;
    const e=tN.get(n);let src=v;
    if(e&&v===e.o){if(e.l===lang)return;src=e.s;}
    const o=tr(src);tN.set(n,{s:src,o,l:lang});
    if(o!==v)n.nodeValue=o;
  }
  function doAttr(el,a){
    const v=el.getAttribute(a);if(!v)return;
    let m=aN.get(el);if(!m){m={};aN.set(el,m);}
    const e=m[a];let src=v;
    if(e&&v===e.o){if(e.l===lang)return;src=e.s;}
    const o=tr(src);m[a]={s:src,o,l:lang};
    if(o!==v)el.setAttribute(a,o);
  }
  const SEL=ATTR.map(a=>'['+a+']').join(',');
  function walk(root){
    if(!root)return;
    if(root.nodeType===3){doText(root);return;}
    if(root.nodeType!==1)return;
    if(root.matches&&root.matches(SEL))for(const a of ATTR)doAttr(root,a);
    for(const el of root.querySelectorAll(SEL))for(const a of ATTR)doAttr(el,a);
    const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let n;while((n=w.nextNode()))doText(n);
  }
  let obs=null;
  function watch(){
    if(obs||typeof MutationObserver==='undefined')return;
    obs=new MutationObserver(recs=>{
      for(const r of recs){
        if(r.type==='childList')r.addedNodes.forEach(walk);
        else if(r.type==='characterData')doText(r.target);
        else if(r.type==='attributes')doAttr(r.target,r.attributeName);
      }
    });
    obs.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTR});
  }
  function start(){
    document.documentElement.lang=lang;
    walk(document.body);watch();
  }
  function set(l){
    if(!LANGS.some(x=>x[0]===l)||l===lang)return;
    lang=l;memo.clear();
    try{localStorage.setItem(KEY,l);}catch(e){}
    document.documentElement.lang=l;
    walk(document.body);
    for(const f of subs)try{f(l);}catch(e){}
  }
  if(typeof document!=='undefined'){
    if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
  }
  return{
    LANGS,
    get lang(){return lang;},
    set,t:tr,
    onChange(f){subs.push(f);}
  };
})();
const T=I18n.t;
