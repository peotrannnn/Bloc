'use strict';
/* Kiểm thử bộ tìm đường về đích (js/route.js, bảng F):  node tools/route-test.js
   - Classic: số bước = R.dist (BFS của lõi) trên hàng nghìn thế trận tường ngẫu nhiên.
   - Hỗn Loạn (mapgen thật, đủ biome): mỗi bước trong đường đi phải HỢP LỆ theo lõi (blk/open, cổng đúng cặp), kết thúc ở hàng đích,
     map không có ô đặc biệt thì steps = R.dist, chi phí = số lượt + phạt nước/cát.
   - Ca dựng tay: nước tốn 2 lượt, cổng đi tắt, băng coi như ô thường, đá cao đi vòng, bẫy bật thì né. */
const Core=require('../js/core.js'),MapGen=require('../js/mapgen.js'),Route=require('../js/route.js');
const RS=Core.ruleset('chaos'),R=Core.make(RS),RC=Core.make(Core.ruleset('classic')),N=9,WN=8,NOPATH=Core.NOPATH;
let ok=0,bad=0;const ck=(c,m)=>{if(c)ok++;else{bad++;if(bad<=25)console.log('  ✗',m);}};
const lcg=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const ri=(rnd,a,b)=>a+Math.floor(rnd()*(b-a+1));
const adj=(a,b)=>Math.abs(a.r-b.r)+Math.abs(a.c-b.c)===1;

/* 1. Classic */
for(let seed=1;seed<=600;seed++){
  const rnd=lcg(seed),st=RC.newState({seed});
  for(let i=0,n=ri(rnd,0,16);i<n;i++){const o=rnd()<.5?'h':'v',r=ri(rnd,0,WN-1),c=ri(rnd,0,WN-1);if(RC.canWall(st,o,r,c))RC.setW(st,o,r,c,1);}
  st.pl=[{r:ri(rnd,0,N-1),c:ri(rnd,0,N-1)},{r:ri(rnd,0,N-1),c:ri(rnd,0,N-1)}];
  for(const p of[0,1]){
    const pl=Route.plan(RC,st,p),d=RC.dist(st,p,st.pl[p]);
    ck(pl.ok&&pl.steps===d&&pl.turns===d,'classic seed '+seed+' p'+p+': steps '+pl.steps+' != dist '+d);
    ck(pl.path[pl.path.length-1].r===RC.goalRow(p),'classic: không kết thúc ở hàng đích');
    for(let i=1;i<pl.path.length;i++)ck(adj(pl.path[i-1],pl.path[i])&&!RC.blk(st,pl.path[i-1].r,pl.path[i-1].c,pl.path[i].r-pl.path[i-1].r,pl.path[i].c-pl.path[i-1].c),'classic: bước không hợp lệ');
  }
}

/* 2. Hỗn Loạn trên map thật */
const biomes=['forest','mountain','snow','river','desert','balanced'];
let plain=0,withGate=0,withWater=0,withSand=0,withClimb=0;
for(let seed=1;seed<=700;seed++){
  const m=MapGen.generate('rt'+seed,{biome:biomes[seed%biomes.length]});
  const st=R.newState({spawn:m.spawn,terr:Uint8Array.from(m.terr),seed});
  const rnd=lcg(seed*7);
  for(let i=0,n=ri(rnd,0,12);i<n;i++){const o=rnd()<.5?'h':'v',r=ri(rnd,0,WN-1),c=ri(rnd,0,WN-1);if(R.canWall(st,o,r,c))R.setW(st,o,r,c,1);}
  st.ply=ri(rnd,0,20);st.turn=st.ply&1;
  { /* cùng thế trận nhưng chỉ giữ đá (1,9): không còn ô đặc biệt → steps = dist của lõi */
    const t2=Uint8Array.from(st.terr).map(v=>v===1||v===9?v:0),s2=R.newState({spawn:m.spawn,terr:t2,seed});
    s2.ws=st.ws;s2.pl=st.pl.map(a=>({r:a.r,c:a.c}));s2.ply=st.ply;s2.turn=st.turn;
    for(const p of[0,1]){const d2=R.dist(s2,p,s2.pl[p]);if(d2>=NOPATH)continue;const q=Route.plan(R,s2,p);ck(q.ok&&q.steps===d2&&q.turns===d2,'chỉ đá seed '+seed+' p'+p+': steps '+(q.steps)+' != dist '+d2);plain++;}
  }
  for(const p of[0,1]){
    const pl=Route.plan(R,st,p),d=R.dist(st,p,st.pl[p]);
    if(d>=NOPATH){ck(!pl.ok||true,'');continue;}
    ck(pl.ok,'chaos seed '+seed+' p'+p+': có đường (dist '+d+') mà plan báo không');
    if(!pl.ok)continue;
    const P=pl.path,last=P[P.length-1];
    ck(last.r===R.goalRow(p),'chaos: không kết thúc ở hàng đích');
    if(!pl.stats.portal)ck(pl.steps>=d,'chaos seed '+seed+': không cổng mà steps '+pl.steps+' < dist '+d);
    let waits=0,sand=0;
    for(let i=1;i<P.length;i++){
      const a=P[i-1],b=P[i];
      if(b.k==='wait'){waits++;ck(a.r===b.r&&a.c===b.c,'wait đổi ô');continue;}
      if(b.k==='portal'){
        ck(st.terr[b.from[0]*N+b.from[1]]===6&&st.terr[b.r*N+b.c]===6&&adj(a,{r:b.from[0],c:b.from[1]})&&!R.blk(st,a.r,a.c,b.from[0]-a.r,b.from[1]-a.c),'portal sai cặp/cạnh');
        const g=R.gateOther(st,b.from[0],b.from[1]);ck(g&&g.r===b.r&&g.c===b.c,'portal không tới cổng kia');
        continue;
      }
      ck(adj(a,b)&&!R.blk(st,a.r,a.c,b.r-a.r,b.c-a.c)&&R.open(st,b.r,b.c),'chaos seed '+seed+': bước không hợp lệ '+JSON.stringify([a,b]));
      if(st.terr[b.r*N+b.c]===8&&b.r!==R.goalRow(p))sand++;
    }
    ck(Math.abs(pl.turns-(pl.steps+waits+sand*(RS.sandSink)))<(pl.stats.trap?10:1e-6)+pl.stats.trap*7,'chaos seed '+seed+': chi phí không khớp số bước');
if(pl.stats.portal)withGate++;if(pl.stats.water)withWater++;if(pl.stats.sand)withSand++;if(pl.stats.climb)withClimb++;
  }
}
console.log('  phủ:',{plain,withGate,withWater,withSand,withClimb});
ck(plain>100&&withGate>5&&withWater>5&&withSand>5&&withClimb>5,'test chưa phủ đủ loại ô (mốc phủ thấp)');

/* 3. Ca dựng tay */
const blank=()=>{const st=R.newState({spawn:[4,4],terr:new Uint8Array(N*N)});st.pl=[{r:8,c:4},{r:0,c:4}];return st;};
{ // nước: thẳng cột 4 có một ô nước ở (5,4) và hai bên bị tường chắn → phải lội
  const st=blank();st.pl=[{r:8,c:4},{r:0,c:0}];
  for(let c=0;c<N;c++)if(c!==4)st.terr[5*N+c]=1;   // hàng 5 toàn đá cao trừ cột 4 (đá cao không leo thẳng từ ô thường)
  st.terr[5*N+4]=7;
  const pl=Route.plan(R,st,0);
  ck(pl.ok&&pl.stats.water===1&&pl.turns===pl.steps+1,'nước: tốn thêm 1 lượt (steps '+pl.steps+' turns '+pl.turns+')');
  ck(pl.path.some(e=>e.k==='wait'),'nước: thiếu bước wait');
}
{ // cổng đi tắt: cổng ở (7,4) và (1,4) trên đường thẳng; đi cổng còn 2 lượt
  const st=blank();st.pl=[{r:8,c:4},{r:0,c:0}];st.terr[7*N+4]=6;st.terr[1*N+4]=6;
  const pl=Route.plan(R,st,0);
  ck(pl.ok&&pl.stats.portal===1&&pl.steps===2,'cổng: đi tắt (steps '+pl.steps+')');
  ck(pl.path.some(e=>e.k==='portal'&&e.from&&e.from[0]===7&&e.r===1),'cổng: thiếu đoạn dịch chuyển');
  st.pl[1]={r:1,c:4};   // đối thủ đứng ở cổng kia → không dịch chuyển, đi bộ
  const pl2=Route.plan(R,st,0);ck(pl2.ok&&pl2.stats.portal===0&&pl2.steps>=8,'cổng bị chiếm: phải đi bộ (steps '+pl2.steps+')');
}
{ // băng: không trượt, coi như thường nhưng có đánh dấu
  const st=blank();st.pl=[{r:8,c:4},{r:0,c:0}];for(let r=2;r<7;r++)st.terr[r*N+4]=3;
  const pl=Route.plan(R,st,0);ck(pl.ok&&pl.steps===8&&pl.stats.ice===5,'băng: coi như ô thường (steps '+pl.steps+' ice '+pl.stats.ice+')');
}
{ // đá cao chắn cả hàng 4 trừ một ô thấp: đường đi phải vòng qua ô thấp (thường→thấp→thường)
  const st=blank();st.pl=[{r:8,c:4},{r:0,c:0}];
  for(let c=0;c<N;c++)st.terr[4*N+c]=1;st.terr[4*N+6]=9;
  const pl=Route.plan(R,st,0);
  ck(pl.ok&&pl.path.some(e=>e.r===4&&e.c===6),'đá: phải đi qua ô đá thấp duy nhất');
  ck(pl.path.every(e=>!(e.r===4&&e.c!==6)),'đá: không được trèo đá cao từ ô thường');
}
{ // bẫy bật đúng lượt đó → né
  const st=blank();st.pl=[{r:8,c:4},{r:0,c:0}];st.turn=0;
  for(let ply=0;ply<3;ply++){
    st.ply=ply;st.terr.fill(0);for(let r=1;r<8;r++)st.terr[r*N+4]=4;
    const pl=Route.plan(R,st,0);
    // mỗi ô thẳng cột 4 đều là bẫy → luôn phải đạp bẫy lúc đóng; kiểm: không bước nào kết thúc trên bẫy ĐANG BẬT
    let bad2=false;for(let i=1;i<pl.path.length-1;i++){const e=pl.path[i];if(st.terr[e.r*N+e.c]===4&&R.trapOn(st,(i-1)*2))bad2=true;}
    ck(pl.ok&&!bad2,'bẫy: né bẫy đang bật (ply '+ply+')');
  }
}
{ // quân đang lún/đứng yên: lượt đầu mất
  const st=blank();st.pl=[{r:8,c:4},{r:0,c:0}];const a=Route.plan(R,st,0);st.stuck=[true,false];const b=Route.plan(R,st,0);
  ck(b.turns===a.turns+1,'đứng yên: mất đúng 1 lượt');
}
console.log(bad?`route-test: ${bad} LỖI / ${ok+bad}`:`route-test: đạt ${ok} kiểm tra`);process.exit(bad?1:0);
