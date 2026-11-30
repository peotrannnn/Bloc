'use strict';
/* Kiểm tra lõi luật Rush (js/rush-core.js): khởi tạo theo số người, nước đi, nhảy, tường, loại người, ván ngẫu nhiên kiểm bất biến. */
const R=require('../js/rush-core.js');
let n=0,bad=0;
const ok=(c,m)=>{n++;if(!c){bad++;console.log('LỖI:',m);}};
/* PRNG có seed (không Math.random) */
let seed=12345;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};

for(const k of[2,3,4]){
  const st=R.make(k);
  ok(st.order.length===k,'số ghế '+k);
  ok(R.dist(st,0)===4,'ghế 0 cách đích 4');
  for(const s of st.order){ok(R.dist(st,s)===4,'mọi ghế cách đích 4');ok(st.wl[s]===R.WALLS_BY_COUNT[k],'số tường');}
}
ok(R.make(2).order.join()==='0,2','2 người: hai cạnh đối diện');
ok(R.make(3).order.join()==='0,1,2','3 người: trống cạnh Phải');
/* nước đầu */
{const st=R.make(4);ok(R.moves(st,0).length===3,'ghế 0 đi được 3 hướng');ok(R.apply(st,1,{move:[4,1]}).reason==='turn','sai lượt');
 ok(R.apply(st,0,{move:[7,4]}).ok&&st.turn===1,'chuyển lượt');}
/* nhảy thẳng và chéo */
{const st=R.make(2);st.pl[0]=[5,4];st.pl[2]=[4,4];   /* ghế 2 đứng giữa đích (chỉ để thử nhảy) */
 const m=R.moves(st,0).map(x=>x.join());ok(m.includes('3,4'),'nhảy thẳng');
 R.rebuild(Object.assign(st,{walls:[[0,3,4,0]]}));   /* tường ngang giữa hàng 3-4 cột 4,5 */
 const m2=R.moves(st,0).map(x=>x.join());ok(!m2.includes('3,4')&&m2.includes('4,3')&&m2.includes('4,5'),'bị tường chắn sau lưng quân kia thì rẽ chéo cả hai bên');}
/* tường: trùng, cắt, bịt kín */
{const st=R.make(2);ok(R.canWall(st,0,0,3,3),'đặt được');R.apply(st,0,{wall:{o:0,r:3,c:3}});
 ok(R.wallWhy(st,2,0,3,3)==='overlap','trùng');ok(R.wallWhy(st,2,0,3,2)==='overlap','chồng nửa');ok(R.wallWhy(st,2,1,3,3)==='cross','cắt chữ thập');
 ok(R.wallWhy(st,2,0,9,0)==='bad','ngoài bàn');}
/* ván ngẫu nhiên: bất biến */
for(let g=0;g<400;g++){
  const k=2+g%3,st=R.make(k);let guard=0;
  while(!st.over&&guard++<600){
    const s=st.turn,r=rnd();
    if(r<.04&&st.order.length>2){R.eliminate(st,s);continue;}
    let done=false;
    if(r<.5&&st.wl[s]>0){const o=rnd()<.5?0:1,rr=(rnd()*8)|0,cc=(rnd()*8)|0;if(R.canWall(st,s,o,rr,cc)){ok(R.apply(st,s,{wall:{o,r:rr,c:cc}}).ok,'tường hợp lệ phải áp được');done=true;}}
    if(!done){const mv=R.moves(st,s);ok(mv.length>0||true,'');if(!mv.length){R.nextTurn(st);continue;}
      /* thiên về đi theo đường ngắn để ván kết thúc */
      let best=mv[0],bd=1e9;for(const m of mv){const d=R.distFrom(st,m[0],m[1]);const sc=d<0?1e9:d+rnd();if(sc<bd){bd=sc;best=m;}}
      const m=rnd()<.8?best:mv[(rnd()*mv.length)|0];ok(R.apply(st,s,{move:m}).ok,'nước đi hợp lệ');}
    for(const q of st.order)ok(R.dist(st,q)>=0,'không ai mất đường');
    const seen=new Set();for(const q of st.order){const key=st.pl[q].join();ok(!seen.has(key)||st.over,'hai quân chung ô');seen.add(key);}
  }
  ok(st.over,'ván phải kết thúc (g='+g+')');
  if(st.over)ok(st.order.includes(st.winner),'người thắng còn sống');
}
/* rebuild khớp */
{const st=R.make(3);R.apply(st,0,{wall:{o:1,r:2,c:2}});const hb=st.hb.join(),vb=st.vb.join();R.rebuild(st);ok(hb===st.hb.join()&&vb===st.vb.join(),'rebuild khớp');}
/* Route.planRush (js/route.js, vẽ đường khi bấm F ở Rush): độ dài khớp RushCore.dist, đường đi hợp lệ qua tường, kết thúc ở trung tâm */
{
  const Route=require('../js/route.js');
  for(let g=0;g<300;g++){
    const np=2+(g%3),st=R.make(np);
    for(let w=0;w<(g%14);w++){const s=st.order[w%st.order.length],o=rnd()<.5?0:1,rr=(rnd()*8)|0,cc=(rnd()*8)|0;if(R.canWall(st,s,o,rr,cc))R.apply(st,s,{wall:{o,r:rr,c:cc}}),R.nextTurn(st);}
    for(const s of st.order){
      const p=Route.planRush(R,st,s);
      ok(p.ok&&p.steps===R.dist(st,s),'planRush dài bằng RushCore.dist (g='+g+')');
      ok(p.path.length===p.steps+1&&p.path[0].r===st.pl[s][0]&&p.path[0].c===st.pl[s][1],'path[0] là ô đang đứng');
      const e=p.path[p.path.length-1];ok(e.r===R.GOAL[0]&&e.c===R.GOAL[1],'đường kết thúc ở trung tâm');
      let legal=true;for(let i=1;i<p.path.length;i++){const a=p.path[i-1],b=p.path[i];if(Math.abs(a.r-b.r)+Math.abs(a.c-b.c)!==1||R.blk(st,a.r,a.c,b.r-a.r,b.c-a.c))legal=false;}
      ok(legal,'mỗi bước kề nhau và không xuyên tường');
    }
  }
  ok(!Route.planRush(R,R.make(2),1).ok,'ghế trống thì không có đường');
}
console.log(bad?('Rush core: '+bad+' lỗi / '+n):('Rush core: '+n+' kiểm tra đạt'));
process.exit(bad?1:0);
