'use strict';
/* [RUSH-CORE] Luật chế độ RUSH (Quoridor 2-3-4 người, chỉ online). THUẦN LOGIC: không DOM, không 3D, không Math.random;
   dùng chung client và server (module.exports ở cuối file), độc lập với js/core.js nên Classic không bị ảnh hưởng.

   Bàn 9×9, ĐÍCH LÀ Ô TRUNG TÂM (4,4): ai bước vào ô đó trước thì thắng.
   Bốn ghế ở giữa bốn cạnh: 0 = Dưới (8,4) · 1 = Trái (4,0) · 2 = Trên (0,4) · 3 = Phải (4,8). Đi theo chiều kim đồng hồ 0→1→2→3.
     2 người: ghế 0 và 2 (hai cạnh đối diện)   3 người: ghế 0,1,2 (trống cạnh Phải)   4 người: đủ 4 cạnh.
   Số tường mỗi người: 2 người 10 · 3 người 7 · 4 người 5.
   Tường dài 2 ô, đặt ở khe giữa các ô: {o:0 ngang | 1 dọc, r, c} với r,c ∈ [0,N-2] là ô góc trên-trái của "chữ thập" mà tường đi qua:
     ngang (o=0) chắn giữa hàng r và r+1 ở hai cột c, c+1 · dọc (o=1) chắn giữa cột c và c+1 ở hai hàng r, r+1.
   Tường không được trùng/cắt nhau, và KHÔNG được làm bất kỳ người còn sống nào mất đường tới ô trung tâm (BFS bỏ qua quân cờ).
   Nhảy qua quân khác như Quoridor gốc: kề một quân → nhảy thẳng qua (nếu ô sau trống và không bị chắn); không được thì rẽ chéo sang hai bên.
   Người bị loại (đầu hàng / rớt mạng quá hạn / hết giờ) bị nhấc khỏi bàn; còn đúng một người thì người đó thắng. */
const RushCore=(()=>{
  const N=9,MID=4,GOAL=[MID,MID];
  const START=[[N-1,MID],[MID,0],[0,MID],[MID,N-1]];
  const WALLS_BY_COUNT={2:10,3:7,4:5};
  const D=[[-1,0],[0,1],[1,0],[0,-1]];

  /* Ghế dùng theo số người: 2 → [0,2], 3 → [0,1,2], 4 → [0,1,2,3] */
  const seatsFor=n=>n===2?[0,2]:n===3?[0,1,2]:[0,1,2,3];

  /* Ván mới. n = số người (2..4). Trả trạng thái JSON thuần (gửi thẳng cho client được). */
  function make(n){
    const seats=seatsFor(n),pl=[null,null,null,null],wl=[0,0,0,0];
    for(const s of seats){pl[s]=[START[s][0],START[s][1]];wl[s]=WALLS_BY_COUNT[n];}
    return{n,order:seats.slice(),turn:seats[0],pl,wl,walls:[],hb:Array(N*N).fill(0),vb:Array(N*N).fill(0),ply:0,over:false,winner:-1,out:[]};
  }
  /* Dựng lại bảng chắn từ danh sách tường (client nhận snapshot chỉ có walls) */
  function rebuild(st){
    st.hb=Array(N*N).fill(0);st.vb=Array(N*N).fill(0);
    for(const w of st.walls)mark(st,w[0],w[1],w[2],1);
    return st;
  }
  /* hb[r*N+c]=1: có tường chắn giữa (r,c) và (r+1,c) · vb[r*N+c]=1: chắn giữa (r,c) và (r,c+1) */
  function mark(st,o,r,c,v){
    if(o===0){st.hb[r*N+c]=v;st.hb[r*N+c+1]=v;}
    else{st.vb[r*N+c]=v;st.vb[(r+1)*N+c]=v;}
  }
  const inb=(r,c)=>r>=0&&c>=0&&r<N&&c<N;
  /* Không đi được từ (r,c) sang hướng (dr,dc)? (ra ngoài bàn hoặc có tường) */
  function blk(st,r,c,dr,dc){
    const nr=r+dr,nc=c+dc;
    if(!inb(nr,nc))return true;
    if(dr===1)return st.hb[r*N+c]===1;
    if(dr===-1)return st.hb[nr*N+c]===1;
    if(dc===1)return st.vb[r*N+c]===1;
    return st.vb[r*N+nc]===1;
  }
  const occ=(st,r,c)=>{for(const s of st.order){const p=st.pl[s];if(p&&p[0]===r&&p[1]===c)return true;}return false;};

  /* Các ô ghế `seat` có thể bước tới (kể cả nhảy). Trả mảng [r,c]. */
  function moves(st,seat){
    const p=st.pl[seat],out=[];
    if(!p)return out;
    const [r,c]=p;
    for(const [dr,dc] of D){
      if(blk(st,r,c,dr,dc))continue;
      const nr=r+dr,nc=c+dc;
      if(!occ(st,nr,nc)){out.push([nr,nc]);continue;}
      /* ô kề có quân: nhảy thẳng nếu ô sau trống và không bị chắn */
      if(!blk(st,nr,nc,dr,dc)&&!occ(st,nr+dr,nc+dc)){out.push([nr+dr,nc+dc]);continue;}
      /* không nhảy thẳng được: rẽ chéo sang hai bên của quân bị nhảy qua */
      for(const [er,ec] of D){
        if(er===dr&&ec===dc)continue;
        if(er===-dr&&ec===-dc)continue;
        if(blk(st,nr,nc,er,ec))continue;
        const sr=nr+er,sc=nc+ec;
        if(!occ(st,sr,sc))out.push([sr,sc]);
      }
    }
    return out;
  }

  /* Khoảng cách ngắn nhất (số bước thường, bỏ qua quân cờ) từ ô (r,c) tới đích; -1 nếu không tới được */
  function distFrom(st,r,c){
    const d=new Int16Array(N*N).fill(-1),q=[r*N+c];d[r*N+c]=0;
    for(let i=0;i<q.length;i++){
      const cr=(q[i]/N)|0,cc=q[i]%N;
      if(cr===GOAL[0]&&cc===GOAL[1])return d[q[i]];
      for(const [dr,dc] of D){
        if(blk(st,cr,cc,dr,dc))continue;
        const k=(cr+dr)*N+cc+dc;
        if(d[k]<0){d[k]=d[q[i]]+1;q.push(k);}
      }
    }
    return -1;
  }
  const dist=(st,seat)=>st.pl[seat]?distFrom(st,st.pl[seat][0],st.pl[seat][1]):-1;

  /* Lý do tường không đặt được (null = đặt được). Lý do là mã, chữ hiển thị nằm ở client (WALL_WHY trong rush.js). */
  function wallWhy(st,seat,o,r,c){
    if(o!==0&&o!==1)return 'bad';
    if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||c<0||r>N-2||c>N-2)return 'bad';
    if(!st.wl[seat]||st.wl[seat]<=0)return 'none';
    if(o===0){
      if(st.hb[r*N+c]||st.hb[r*N+c+1])return 'overlap';
      if(st.vb[r*N+c]&&st.vb[(r+1)*N+c])return 'cross';   /* tường dọc cùng chữ thập đã chiếm giữa khe */
    }else{
      if(st.vb[r*N+c]||st.vb[(r+1)*N+c])return 'overlap';
      if(st.hb[r*N+c]&&st.hb[r*N+c+1])return 'cross';
    }
    mark(st,o,r,c,1);
    let bad=false;
    for(const s of st.order)if(distFrom(st,st.pl[s][0],st.pl[s][1])<0){bad=true;break;}
    mark(st,o,r,c,0);
    return bad?'block':null;
  }
  const canWall=(st,seat,o,r,c)=>wallWhy(st,seat,o,r,c)===null;

  /* Chuyển lượt sang người còn sống kế tiếp theo chiều kim đồng hồ */
  function nextTurn(st){
    const i=st.order.indexOf(st.turn);
    st.turn=st.order[(i+1)%st.order.length];
  }
  /* Loại một người khỏi ván (đầu hàng, rớt, hết giờ). Nếu là lượt của họ thì chuyển lượt. Còn một người thì người đó thắng. */
  function eliminate(st,seat){
    const i=st.order.indexOf(seat);
    if(i<0||st.over)return false;
    const wasTurn=st.turn===seat;
    st.order.splice(i,1);st.out.push(seat);st.pl[seat]=null;
    if(st.order.length===1){st.over=true;st.winner=st.order[0];return true;}
    if(wasTurn)st.turn=st.order[i%st.order.length];   /* người kế tiếp đã trượt vào đúng vị trí i */
    return true;
  }

  /* Áp một hành động của `seat`: {move:[r,c]} hoặc {wall:{o,r,c}}. Trả {ok:true} hoặc {ok:false,reason}. */
  function apply(st,seat,a){
    if(st.over)return{ok:false,reason:'over'};
    if(st.turn!==seat)return{ok:false,reason:'turn'};
    if(a&&a.move){
      const [r,c]=a.move;
      if(!Number.isInteger(r)||!Number.isInteger(c)||!moves(st,seat).some(m=>m[0]===r&&m[1]===c))return{ok:false,reason:'illegal'};
      st.pl[seat]=[r,c];st.ply++;
      if(r===GOAL[0]&&c===GOAL[1]){st.over=true;st.winner=seat;return{ok:true,win:true};}
      nextTurn(st);return{ok:true};
    }
    if(a&&a.wall){
      const {o,r,c}=a.wall,why=wallWhy(st,seat,o,r,c);
      if(why)return{ok:false,reason:why};
      mark(st,o,r,c,1);st.walls.push([o,r,c,seat]);st.wl[seat]--;st.ply++;
      nextTurn(st);return{ok:true};
    }
    return{ok:false,reason:'bad'};
  }

  /* Màu quân: bảng pastel ~10 màu. dark=true → quân tối, mặt trắng; dark=false → quân sáng, mặt đen. (dark tính từ độ sáng cảm nhận) */
  const PALETTE=[
    {id:0,name:'Hồng',hex:'#ee7fa6'},{id:1,name:'Đào',hex:'#fb9467'},{id:2,name:'Vàng',hex:'#f0cf4a'},{id:3,name:'Xanh lá',hex:'#7fcf76'},
    {id:4,name:'Bạc hà',hex:'#5cc7ae'},{id:5,name:'Xanh trời',hex:'#66b4ee'},{id:6,name:'Xanh dương',hex:'#4a6fd6'},{id:7,name:'Tím',hex:'#8a68d6'},
    {id:8,name:'San hô',hex:'#e04e5c'},{id:9,name:'Xanh đậm',hex:'#3a5a9a'}
  ].map(p=>{
    const r=parseInt(p.hex.slice(1,3),16),g=parseInt(p.hex.slice(3,5),16),b=parseInt(p.hex.slice(5,7),16);
    return{...p,dark:(0.299*r+0.587*g+0.114*b)<160};
  });

  return{N,MID,GOAL,START,WALLS_BY_COUNT,PALETTE,seatsFor,make,rebuild,blk,moves,dist,distFrom,wallWhy,canWall,apply,eliminate,nextTurn};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RushCore;
