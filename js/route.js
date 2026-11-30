'use strict';
/* [ROUTE] Đường về đích NGẮN NHẤT (theo số LƯỢT) của một quân, để vẽ khi bấm F. Thuần logic: không DOM, không 3D, không Math.random, KHÔNG đổi trạng thái.
   Dùng chung luật với lõi (Core.make): mọi cạnh đi được đều hỏi R.blk / R.open nên tường, đá thấp/cao, nhảy đá–đá bỏ qua tường... đúng y như luật thật.
     Route.plan(R,st,p[,opt]) → {ok,steps,turns,path:[{r,c,k,...}],stats} | {ok:false}
   Mỗi phần tử path là MỘT ô quân đứng sau mỗi lượt (phần tử 0 = ô hiện tại). k = loại bước dẫn tới ô đó:
     'start' · 'walk' · 'climb' (lên/xuống đá, dh=+1/-1) · 'hop' (nhảy qua tường giữa hai đá thấp) · 'portal' (vừa bước vào cổng → xuất hiện ở cổng kia; from=[r,c] ô cổng đã bước vào) · 'wait' (đứng yên một lượt vì nước/lún cát)
   Giả định (cố ý, để kết quả ổn định và dễ hiểu; chủ dự án đồng ý "giả định băng không trượt"):
     • Băng: coi như ô thường (trượt là ngẫu nhiên nên không lập kế hoạch được; stats.ice đếm số ô băng trên đường để hiện cảnh báo).
     • Đối thủ: KHÔNG coi là vật cản (họ sẽ đi chỗ khác; nhảy qua họ vẫn chỉ tốn một lượt). Chỉ riêng cổng: đối thủ đang đứng ở cổng kia thì cổng này không dịch chuyển.
     • Nước: bước vào là đứng yên MỘT lượt kế tiếp (tốn thêm 1 lượt). Cát: lún với xác suất rs.sandSink → cộng kỳ vọng (mặc định +0,25 lượt) vào chi phí.
     • Bẫy: biết trước bẫy bật hay đóng ở từng lượt (chu kỳ theo ply, R.trapOn) nên né bước kết thúc lượt trên bẫy đang bật. Chỉ khi KHÔNG còn đường nào khác mới đi xuyên (cộng phạt).
     • Cổng: bước vào → sang cổng kia miễn phí, nhưng chỉ khi cổng kia còn đường về đích (đúng luật cổng của lõi). Một lượt = một nước đi; đặt tường/dùng đồ không nằm trong kế hoạch.
     • Tường đối thủ đặt sau này, rương, người chặn đường đi chỗ khác: không dự đoán (người chặn đường hiện tại thì R.open đã loại).
   Dijkstra trên trạng thái (ô, pha bẫy 0..2, đang đứng yên): pha bẫy = (ply+số lượt đã đi·2) mod 3 vì mỗi lượt của mình cách nhau 2 ply và chu kỳ bẫy là 3. */
const Route=(function(){
  const D=[[-1,0],[1,0],[0,-1],[0,1]];
  const TERR={ICE:3,TRAP:4,GATE:6,WATER:7,SAND:8};   /* trùng Core.TERR (mã ô); không import để file này chạy được cả khi chưa có Core */
  const TRAP_PEN=6;                                  /* phạt khi buộc phải đạp bẫy đang bật (bị hất về hàng xuất phát) */

  function search(R,st,p,sandSink,avoid){
    const N=R.N,goal=R.goalRow(p),a0=st.pl[p],o=st.pl[1-p];
    const tc=(r,c)=>st.terr?st.terr[r*N+c]:0;
    const S3=N*N*3*2,dist=new Float64Array(S3).fill(Infinity),prev=new Int32Array(S3).fill(-1),how=new Array(S3);
    const key=(r,c,ph,sk)=>((r*N+c)*3+ph)*2+sk;
    const ph0=(p===st.turn?0:1)%3;                    /* lượt đầu của p cách lượt hiện tại 0 (p đang đi) hoặc 1 ply */
    const lost=(st.stuck&&st.stuck[p])||(st.sunk&&st.sunk[p])?1:0;   /* đang đứng yên / lún: lượt đầu bị mất */
    const s0=key(a0.r,a0.c,ph0,lost);dist[s0]=0;
    const open=[s0],done=new Uint8Array(S3);
    while(open.length){
      let bi=0;for(let i=1;i<open.length;i++)if(dist[open[i]]<dist[open[bi]])bi=i;
      const k=open[bi];open[bi]=open[open.length-1];open.pop();
      if(done[k])continue;done[k]=1;
      const sk=k&1,ph=((k>>1)%3),cell=((k>>1)/3)|0,r=(cell/N)|0,c=cell-r*N,d=dist[k];
      if(r===goal)return{k,dist,prev,how,N,goal,s0};
      const push=(nk,cost,h)=>{if(d+cost<dist[nk]-1e-9){dist[nk]=d+cost;prev[nk]=k;how[nk]=h;open.push(nk);}};
      const nph=(ph+2)%3;
      if(sk){push(key(r,c,nph,0),1,{k:'wait'});continue;}   /* lượt này chỉ đứng yên */
      for(const[dr,dc]of D){
        if(R.blk(st,r,c,dr,dc))continue;
        const r2=r+dr,c2=c+dc;if(!R.open(st,r2,c2))continue;
        const info=R.stepInfo(st,r,c,r2,c2),code=r2===goal?0:tc(r2,c2);   /* chạm hàng đích là thắng ngay, không áp hiệu ứng ô */
        let kind=info.k==='jump'?'walk':info.k,cost=1,rr=r2,cc=c2,sk2=0,extra={};
        if(code===TERR.WATER)sk2=1;
        else if(code===TERR.SAND)cost+=sandSink;
        else if(code===TERR.TRAP&&R.trapOn(st,ph)){if(avoid)continue;cost+=TRAP_PEN;}
        else if(code===TERR.GATE){
          const g=R.gateOther(st,r2,c2);
          if(g&&!(g.r===o.r&&g.c===o.c)&&R.dist(st,p,g)<R.NOPATH){rr=g.r;cc=g.c;kind='portal';extra={from:[r2,c2]};}
        }
        if(code===TERR.ICE)extra.ice=true;
        push(key(rr,cc,nph,sk2),cost,Object.assign({k:kind,dh:info.dh},extra));
      }
    }
    return null;
  }

  function plan(R,st,p,opt){
    const rs=R.rs||{},sandSink=opt&&opt.sandSink!==undefined?opt.sandSink:(rs.sandSink===undefined?.25:rs.sandSink);
    const a0=st.pl[p];
    if(!a0)return{ok:false};
    if(a0.r===R.goalRow(p))return{ok:true,steps:0,turns:0,path:[{r:a0.r,c:a0.c,k:'start'}],stats:{portal:0,water:0,sand:0,ice:0,climb:0,hop:0,trap:0}};
    const res=search(R,st,p,sandSink,true)||search(R,st,p,sandSink,false);
    if(!res)return{ok:false};
    /* Truy ngược chuỗi trạng thái → danh sách ô */
    const seq=[];
    for(let k=res.k;k!==-1;k=res.prev[k])seq.push(k);
    seq.reverse();
    const N=res.N,path=[],stats={portal:0,water:0,sand:0,ice:0,climb:0,hop:0,trap:0};
    for(let i=0;i<seq.length;i++){
      const k=seq[i],cell=((k>>1)/3)|0,r=(cell/N)|0,c=cell-r*N,h=i?res.how[k]:{k:'start'};
      const e={r,c,k:h.k};
      if(h.dh)e.dh=h.dh;if(h.from)e.from=h.from;if(h.ice)e.ice=true;
      path.push(e);
      const code=st.terr&&i?st.terr[r*N+c]:0;
      if(h.k==='portal')stats.portal++;else if(h.k==='climb')stats.climb++;else if(h.k==='hop')stats.hop++;
      if(i&&h.k!=='wait'&&h.k!=='portal'){
        if(code===TERR.WATER)stats.water++;else if(code===TERR.SAND)stats.sand++;
        else if(code===TERR.TRAP)stats.trap++;
      }
      if(h.ice)stats.ice++;
    }
    return{ok:true,steps:path.filter(e=>e.k!=='wait'&&e.k!=='start').length,turns:res.dist[res.k],path,stats};
  }
  /* ----- Rush (js/rush-core.js): bàn trống địa hình, đích là ô trung tâm. BFS theo luật tường của RushCore, BỎ QUA quân cờ (cùng phép đo với RushCore.dist
     mà luật "không được bịt kín đường" dùng). Trả cùng khuôn với plan(): path[0] = ô đang đứng, mỗi ô sau là một bước đi bộ. */
  function planRush(RC,st,seat){
    const N=RC.N,a=st.pl&&st.pl[seat];if(!a)return{ok:false};
    const goal=RC.GOAL,D=[[-1,0],[0,1],[1,0],[0,-1]];
    const prev=new Int16Array(N*N).fill(-2),q=[a[0]*N+a[1]];prev[q[0]]=-1;
    for(let i=0;i<q.length;i++){
      const cr=(q[i]/N)|0,cc=q[i]%N;
      if(cr===goal[0]&&cc===goal[1]){
        const seq=[];for(let k=q[i];k!==-1;k=prev[k])seq.push(k);seq.reverse();
        const path=seq.map((k,j)=>({r:(k/N)|0,c:k%N,k:j?'walk':'start'}));
        return{ok:true,steps:path.length-1,turns:path.length-1,path,stats:{portal:0,water:0,sand:0,ice:0,climb:0,hop:0,trap:0}};
      }
      for(const[dr,dc]of D){
        if(RC.blk(st,cr,cc,dr,dc))continue;
        const k=(cr+dr)*N+cc+dc;
        if(prev[k]===-2){prev[k]=q[i];q.push(k);}
      }
    }
    return{ok:false};
  }
  return{plan,planRush};
})();
if(typeof module!=='undefined')module.exports=Route;
