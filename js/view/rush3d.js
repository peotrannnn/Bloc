'use strict';
/* [VIEW/RUSH3D] Bàn cờ 3D của chế độ RUSH (2-3-4 người, online). Dùng LẠI sân khấu của Classic: Stage (bàn gỗ, đèn, bóng, ô gợi ý), Walls (tường rơi + nảy),
   Camera (xoay/zoom bằng chuột), Fireworks, Sfx, Chat, Guide, Loading. Khác Classic:
     · đích là Ô TRUNG TÂM (vòng vàng + viên ngọc xoay); hai hàng đầu/cuối là gỗ thường (không còn ô đích hai đầu);
     · hai dải trắng/đen ở hai đầu bàn được ẩn đi, thay bằng BỐN THANH MÀU (mỗi cạnh một thanh, đúng màu quân người ngồi cạnh đó; cạnh trống thì thanh xám).
       Hai thanh trái/phải được CẮT NGẮN để không đâm vào hai thanh trên/dưới ở góc;
     · tối đa 4 quân, mỗi quân một màu pastel (mặt trắng nếu màu tối, mặt đen nếu màu sáng — RushCore.PALETTE[i].dark);
     · camera mặc định nhìn từ phía ghế của mình (xoay camera, bàn không xoay).
   Giao diện dùng CHUNG với Classic, không tự vẽ riêng: dòng trạng thái (UI.statusParts → R3D.statusParts, thẻ màu .tg), nút P đỏ "Đầu hàng" / "Đấu lại" nhấp nháy (UI.paintReset),
   gợi ý ô xanh + mũi tên (Stage.setHints, ẩn NGAY khi đã bấm đi), nhãn Up/Down/Left/Right ở ô nhảy qua đầu / đi chéo (Stage.setLabels + App.arrowDir/keyName), phím mũi tên,
   ăn mừng (Pawns.celStart/celStep: 4 kiểu như Classic) + camera lia vào mặt người thắng (Camera.follow(seat,true), Camera.ext trỏ tới quân Rush), bấm quân / phím E để bám theo quân.
   Luật + mạng nằm ở rush-core.js / server; file này chỉ VẼ và đọc chuột. js/rush.js (RushUI) lo phòng chờ + tin mạng và gọi vào đây:
     R3D.enter(api) · R3D.update(game) mỗi khi có rgame · R3D.exit() · R3D.say(chữ) · R3D.active
   api = {send(msg), why(mã)→chữ, resign(), again(), exit(), game()} */
const R3D=(()=>{
  const RC=RushCore,P=CFG.PITCH,YAW=[0,-Math.PI/2,Math.PI,Math.PI/2];   /* camera ở phía +z (ghế 0 Dưới), -x (ghế 1 Trái), -z (ghế 2 Trên), +x (ghế 3 Phải) */
  const JUMP_K=1.15,JUMP_F=.8/JUMP_K,JUMP_L=.2+JUMP_F;                  /* như Pawns: nén 20% đầu · bay · đáp + nhún */
  const landSq=(w,A,e)=>1-A*Math.sin(Math.PI*Math.pow(w,e||.8));
  let active=false,api=null,G=null,mode='move',orient=0,ghost=null,hc=-1,waiting=false,pend=null,pendTimer=0,cue={},sig='';
  let pawns=[],decor=null,bars=[],saved=null,shownWalls=0,first=true,flash='',flashT=0,clock=0,endAt=0,logKey='',celebrated=false,rafOn=false;
  let bodyG=null,t0=0,btnText=null;
  let offline=new Set(),notice='',noticeT=0;   /* offline: ghế đang rớt mạng (giữ ghế ≤45s) · notice: thông báo loại người, hiện thẻ đỏ vài giây như Classic */

  const q=id=>document.getElementById(id);
  const colorOfSeat=s=>{const g=G;if(!g)return 0;const i=g.seatOf.indexOf(s);return i>=0?g.colors[i]:0;};
  const skinOfSeat=s=>{const i=G&&G.seatOf?G.seatOf.indexOf(s):-1;const id=i>=0&&G.skins?G.skins[i]:'';return typeof PSkin!=='undefined'&&PSkin.valid(id)?id:'';};
  const nameOfSeat=s=>{const i=G?G.seatOf.indexOf(s):-1;return i>=0?(G.names[i]||'Người chơi'):'?';};
  const hexOfSeat=s=>(RC.PALETTE[colorOfSeat(s)]||RC.PALETTE[0]).hex;
  const allSeats=()=>{const st=G.st;return[...new Set([...(st.order||[]),...(st.out||[])])].sort((a,b)=>a-b);};
  const alive=()=>!!G&&G.st.order.includes(G.you);
  const myTurn=()=>!!G&&!G.st.over&&G.st.turn===G.you&&alive();

  /* ================= Quân cờ (cùng hình với Classic, nhưng màu theo người chơi) ================= */
  function makePawn(seat){
    const cfg=CFG.PAWN,pal=RC.PALETTE[colorOfSeat(seat)]||RC.PALETTE[0];
    if(!bodyG)bodyG=Pawns.bodyGeo();
    const {R:rad,H,scale,pivot,roughness}=cfg,cy=(bodyG.boundingBox.max.y+bodyG.boundingBox.min.y)/2;
    const col=new THREE.Color(pal.hex),tex=Pawns.faceTex(pal.hex,pal.dark?'#ffffff':'#111111');   /* nền mặt = màu thân; mặt trắng khi tối, đen khi sáng */
    const mat=new THREE.MeshStandardMaterial({color:col,roughness,metalness:.001});
    const bodyMat=new THREE.MeshStandardMaterial({color:0xffffff,map:tex,roughness,metalness:.001});
    const m=new THREE.Group(),legs=[],ears=[];
    const body=new THREE.Mesh(bodyG,bodyMat);body.position.y=-cy+.5;m.add(body);
    const earG=new THREE.ConeGeometry(.08,.12,3),legG=new THREE.CylinderGeometry(.025,.025,.35,16);
    for(const d of[-1,1]){
      const ear=new THREE.Mesh(earG,mat);ear.rotation.x=Math.PI/3;ear.position.set(d*.16,.5+H+rad-cy,.1);m.add(ear);ears.push(ear);
      const leg=new THREE.Mesh(legG,mat),pv=new THREE.Group();leg.position.y=-.175;pv.add(leg);pv.position.set(d*.18,-cy+.5,0);m.add(pv);legs.push(pv);
    }
    m.traverse(o=>{if(o.isMesh)o.castShadow=true;});
    m.scale.setScalar(scale);m.position.y=.3*scale-pivot;
    const fl=new THREE.Group();fl.position.y=pivot;fl.add(m);
    const g=new THREE.Group();g.add(fl);
    /* vòng sáng dưới chân: chỉ hiện ở quân đang tới lượt */
    const ring=new THREE.Mesh(new THREE.RingGeometry(.4,.52,40),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.012;ring.renderOrder=1;g.add(ring);
    Stage.scene.add(g);
    /* skin quân (trang trí): của ghế này theo server (G.skins theo slot); chạm vào thân qua m/legs/ears nên ẩn/lăn/bay theo quân */
    let skin=null;const sid=skinOfSeat(seat);
    if(sid&&typeof PawnSkins!=='undefined'){try{skin=PawnSkins.apply(sid,{m,legs,ears},{lights:true});}catch(e){skin=null;}}
    return{seat,skin,g,fl,legs,ring,r:-1,c:-1,q:[],moving:false,t:1,dur:.8,fx:0,fz:0,dx:0,dz:0,px:0,pz:0,lat:0,jump:false,air:1,cyc:1.5,ez:1,sway:0,roll:0,flips:1,fyaw:0,yaw:0,tyaw:0,sj:0,sk2:0,sq:.2,
      fall:false,vy:0,delay:0,cel:null,win:false,gy:undefined,van:-1,gone:false,fmat:[mat,bodyMat],tex};
  }
  function place(s,r,c){
    s.r=r;s.c=c;s.q.length=0;s.moving=false;s.t=1;
    s.g.position.set(cellX(c),TOP,cellZ(r));
    s.yaw=s.tyaw=Math.atan2(-cellX(c),-cellZ(r));s.g.rotation.y=s.yaw;   /* mặt quay về phía trung tâm */
    settle(s);
  }
  function settle(s){s.legs[0].rotation.x=s.legs[1].rotation.x=0;s.fl.rotation.set(0,0,0);s.fl.position.set(0,CFG.PAWN.pivot,0);s.g.scale.set(1,1,1);}
  function enqueue(s,r,c){s.q.push([r,c]);}
  /* Bốc ngẫu nhiên MỘT lần ở đầu mỗi bước (giống Pawns.start), các khung sau chỉ tính */
  function begin(s,r,c){
    const g=s.g,cfg=CFG.PAWN;
    s.fx=g.position.x;s.fz=g.position.z;
    const dx=cellX(c)+rand(-cfg.landJitter,cfg.landJitter)-s.fx,dz=cellZ(r)+rand(-cfg.landJitter,cfg.landJitter)-s.fz;
    const dl=Math.hypot(dx,dz)||1e-3,len=dl/P;
    s.dx=dx;s.dz=dz;s.px=-dz/dl;s.pz=dx/dl;
    s.lat=rsign()*rand(.06,.18)*Math.min(len,2);
    s.jump=len>1.9;                                        /* nhảy qua đầu quân khác (đi 2 ô) */
    s.t=0;s.moving=true;
    s.dur=s.jump?.8*1.4*rand(.9,1.15):.8*clamp(len,1,2)*rand(.85,1.2);
    if(s.q.length)s.dur*=.6;                               /* còn nước chờ phía sau thì đi nhanh hơn để bắt kịp */
    s.cyc=1.5*Math.max(1,len)*rand(.9,1.15);s.ez=rand(.45,1);s.sway=cfg.sway*rand(.8,1.2);
    s.roll=rand(-.35,.35);s.air=rand(.85,1.25);
    s.fyaw=Math.atan2(dx,dz)+rand(-cfg.yawJitter,cfg.yawJitter);
    s.flips=1;s.sj=0;s.sk2=0;s.r=r;s.c=c;
    if(s.jump){s.dur*=JUMP_K;const L=cfg.land;s.sq=Math.min(L.max,L.squash+L.per*s.air);}
  }
  const mat0=()=>Sfx.matName[Sfx.matOf(0)];
  function step(s,dt){
    const g=s.g,fl=s.fl,PI=Math.PI,cfg=CFG.PAWN;
    s.t=Math.min(1,s.t+dt/s.dur);
    const px=g.position.x,pz=g.position.z;
    if(Sfx.ok()){
      if(s.jump){
        if(s.sj<1&&s.t>=.2){s.sj=1;Sfx.play('jump',{x:px,z:pz,v:.8});}
        if(s.sj<2&&s.t>=JUMP_L){s.sj=2;Sfx.play('land',{x:px,z:pz,v:clamp(.5+s.air*.35,.5,1.2),mat:mat0()});}
      }else{
        const k=Math.floor(s.t*s.cyc*2);
        if(k>s.sk2&&s.t<1){s.sk2=k;Sfx.step(0,px,pz,.8,1+rand(-.04,.04));}
      }
    }
    const u=s.jump?clamp((s.t-.2)/JUMP_F,0,1):s.t;
    const e=u+(smooth(u)-u)*s.ez,sn=Math.sin(PI*e);
    g.position.x=s.fx+s.dx*e+s.px*s.lat*sn;
    g.position.z=s.fz+s.dz*e+s.pz*s.lat*sn;
    let y=TOP;
    const cs=Math.cos(PI*e)*PI*s.lat;
    s.tyaw=s.t>=1?s.fyaw:Math.atan2(s.dx+s.px*cs,s.dz+s.pz*cs);
    if(s.jump){
      y+=Math.sin(PI*u)*s.air;
      const f=clamp((u-.1)/.8,0,1);
      fl.rotation.x=TAU*s.flips*smooth(f);fl.rotation.z=s.roll*Math.sin(PI*f);
      const w=Math.min(1,s.t/.2),qq=s.t<.2?1-.3*smooth(w):s.t<.3?.7+3*(s.t-.2):s.t>JUMP_L?landSq((s.t-JUMP_L)/(1-JUMP_L),s.sq):1;
      g.scale.set(1+(1-qq)*.4,qq,1+(1-qq)*.4);
    }else{
      const ph=u*s.cyc*TAU,th=s.sway*Math.sin(ph)*sn;
      fl.rotation.z=th;fl.position.x=-(cfg.pivot-.3*cfg.scale)*Math.sin(th)*cfg.plant;
      y+=Math.abs(Math.sin(ph))*cfg.bob*sn;
    }
    g.position.y=y;
    const a=Math.sin(PI*u)*Math.sin(u*s.cyc*TAU)*PI/4;
    s.legs[0].rotation.x=a;s.legs[1].rotation.x=-a;
    if(s.t>=1){s.moving=false;settle(s);g.position.y=TOP;}
  }
  function pawnUpdate(s,dt){
    let busy=false;
    if(s.delay>0){s.delay-=dt;s.g.visible=false;return true;}
    if(s.fall){   /* rơi xuống bàn lúc vào ván: nảy một cái rồi nằm yên */
      s.g.visible=true;s.vy-=26*dt;s.g.position.y+=s.vy*dt;
      if(s.g.position.y<=TOP){
        s.g.position.y=TOP;
        if(s.vy<-3){Sfx.play('land',{x:s.g.position.x,z:s.g.position.z,v:.7,mat:mat0()});s.vy=-s.vy*.28;const sq=.78;s.g.scale.set(1.14,sq,1.14);}
        else{s.fall=false;s.vy=0;s.g.scale.set(1,1,1);}
      }else{const k=Math.exp(-dt*10);s.g.scale.x+=(1-s.g.scale.x)*(1-k);s.g.scale.y+=(1-s.g.scale.y)*(1-k);s.g.scale.z=s.g.scale.x;}
      busy=true;
    }else if(s.van>=0){   /* bị loại: xoay, bay lên, thu nhỏ rồi biến mất */
      s.van+=dt;const x=Math.min(1,s.van/.7);
      s.g.position.y=TOP+x*.9;s.g.scale.setScalar(Math.max(.001,1-x*x));s.g.rotation.y+=dt*8;
      if(x>=1){s.van=-1;s.gone=true;s.g.visible=false;}
      busy=true;
    }else if(s.moving){step(s,dt);busy=true;}
    else if(s.q.length){const n=s.q.shift();begin(s,n[0],n[1]);step(s,dt);busy=true;}
    else if(s.cel){Pawns.celStep(s,dt);busy=true;}                          /* ăn mừng: dùng chung 4 kiểu của Classic (lộn, trồng cây chuối, nảy, chạy vòng) */
    else if(s.win){Pawns.celStart(s);busy=true;}                            /* đã đáp xuống ô đích: bắt đầu ăn mừng */
    s.yaw+=angDiff(s.tyaw,s.yaw)*(1-Math.exp(-dt*7));   /* cùng độ mượt với Classic (camera lia theo s.yaw lúc thắng) */
    if(s.van<0)s.g.rotation.y=s.yaw;
    /* vòng sáng của người đang tới lượt */
    const on=!!G&&!G.st.over&&G.st.turn===s.seat&&!s.gone&&!s.fall;
    const op=on?.55+.3*Math.sin(performance.now()/260):0;
    if(Math.abs(s.ring.material.opacity-op)>.004){s.ring.material.opacity=op;busy=true;}
    if(on)busy=true;
    return busy;
  }
  const pawnsQuiet=()=>pawns.every(s=>!s||(!s.moving&&!s.q.length&&!s.fall&&s.delay<=0&&s.van<0&&!s.cel&&!s.win));
  const quiet=()=>pawnsQuiet()&&!Walls.drops.length&&!Walls.fades.length;

  /* ================= Bàn: đích ở giữa + bốn thanh màu ================= */
  function goldTex(){return Stage.woodTex('#f3d57d',131);}
  function buildBoard(){
    saved={tex:[],edge:Stage.edges.map(m=>m.visible),walls:Walls.mats};
    Stage.edges.forEach(m=>{m.visible=false;});
    /* hai hàng đầu/cuối trở lại gỗ thường (Classic tô ô đích): mượn vân từ cách hai hàng (cùng độ chẵn lẻ) */
    for(const [r,src] of[[0,2],[N-1,N-3]])for(let c=0;c<N;c++){const m=Stage.cells[r][c].material;saved.tex.push([m,m.map]);m.map=Stage.cells[src][c].material.map;m.needsUpdate=true;}
    {const m=Stage.cells[RC.MID][RC.MID].material;saved.tex.push([m,m.map]);m.map=goldTex();m.needsUpdate=true;}
    /* Bốn thanh cạnh: thanh trên/dưới dài hết bàn, thanh trái/phải ngắn lại đúng bằng khoảng giữa hai thanh kia nên KHÔNG đâm vào nhau ở góc */
    const B=CFG.BOARD,C=CFG.CELL,BW=WN*P+C+.5,ez=HALF*P+C/2+.125,T=.2,sideLen=2*(ez-T/2)-.02;
    const spec=[[0,BW,0,ez],[1,sideLen,-ez,0],[2,BW,0,-ez],[3,sideLen,ez,0]];   /* [ghế, chiều dài, x, z] */
    bars=spec.map(([seat,len,x,z])=>{
      const sit=G.st.order.includes(seat)||G.st.out.includes(seat);
      const mat=new THREE.MeshStandardMaterial({color:sit?new THREE.Color(hexOfSeat(seat)):new THREE.Color(0x4a443c),roughness:.4});
      const m=new THREE.Mesh(seat%2?new THREE.BoxGeometry(T,.1,len):new THREE.BoxGeometry(len,.1,T),mat);
      m.position.set(x,.05,z);m.receiveShadow=true;Stage.scene.add(m);return m;
    });
    /* Đích: một lá CỜ đơn giản cắm ở góc ô trung tâm (lệch khỏi tâm để quân thắng ăn mừng / chạy vòng không đâm vào cột). Vải cờ là lưới đỉnh, bay mỗi khung (xem flagWave). */
    const silver=new THREE.MeshStandardMaterial({color:0xcfd4dc,emissive:0x8a929e,emissiveIntensity:.18,roughness:.28,metalness:.7});    /* cột cờ màu bạc */
    const grp=new THREE.Group();grp.position.set(-.34,TOP,-.34);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(.09,.11,.04,24),silver);base.position.y=.02;base.castShadow=base.receiveShadow=true;grp.add(base);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.022,.026,1.35,12),silver);pole.position.y=.7;pole.castShadow=true;grp.add(pole);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(.045,14,10),silver);cap.position.y=1.39;grp.add(cap);
    const W=.66,H=.4,SX=16,SY=6;
    const cg=new THREE.PlaneGeometry(W,H,SX,SY);cg.translate(W/2+.02,0,0);   /* mép trái sát cột */
    const cloth=new THREE.Mesh(cg,new THREE.MeshStandardMaterial({color:0xe2403f,roughness:.65,metalness:0,side:THREE.DoubleSide}));
    cloth.position.y=1.14;cloth.castShadow=true;grp.add(cloth);
    const pos=cg.attributes.position,base0=new Float32Array(pos.array);   /* tọa độ gốc của lưới để mỗi khung tính lại từ đây */
    Stage.scene.add(grp);decor={grp,cloth,pos,base0,W};
  }
  function clearBoard(){
    if(saved){
      saved.edge.forEach((v,i)=>{if(Stage.edges[i])Stage.edges[i].visible=v;});
      for(const [m,tx] of saved.tex){m.map=tx;m.needsUpdate=true;}
      Walls.mats=saved.walls;saved=null;
    }
    for(const b of bars){Stage.scene.remove(b);b.geometry.dispose();b.material.dispose();}bars=[];
    if(decor){Stage.scene.remove(decor.grp);decor.grp.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});decor=null;}
  }

  /* ================= Camera (dùng chung Camera của Classic; Camera.ext trỏ tới quân Rush) ================= */
  const camExt={pawn:i=>pawns[i],behind:i=>YAW[i],home:()=>YAW[G&&G.you>=0?G.you:0]};
  function homeView(){
    Camera.ext=camExt;
    const y=camExt.home();
    Camera.fol=-1;Camera.sub=null;Camera.face=false;Camera.zoom=1;Camera.gx=Camera.gy=Camera.gz=0;Camera.cx=Camera.cy=Camera.cz=0;
    Camera.y=Camera.ty=y;Camera.p=Camera.tp=CFG.CAM.pitch;Camera.vy=Camera.vp=0;
    Camera.d=Camera.td=Camera.baseDist();Camera.place();Stage.invalidate(true);
  }
  /* Phím E xoay vòng (như Classic): quân mình → các quân khác còn trên bàn → toàn cảnh */
  function viewOrder(){
    const live=allSeats().filter(s=>pawns[s]&&!pawns[s].gone&&G.st.order.includes(s));
    return live.includes(G.you)?[G.you,...live.filter(s=>s!==G.you)]:live;
  }
  function cycleView(){if(!G)return;Camera.cycle(viewOrder());hud();}

  /* ================= Cập nhật theo tin server ================= */
  function syncWalls(st,instant){
    if(st.walls.length<shownWalls){Walls.clear();shownWalls=0;instant=true;}
    const many=st.walls.length-shownWalls>1;
    for(let i=shownWalls;i<st.walls.length;i++){const w=st.walls[i];Walls.add(w[0]?'v':'h',w[1],w[2],w[3],instant||many);}
    shownWalls=st.walls.length;
  }
  let wasMine=false;
  function update(game){
    G=game;const st=game.st;waiting=false;pend=null;
    if(!active)return;
    mode='move';ghost=null;Walls.hideGhost();   /* như Classic: sau mỗi nước (của ai cũng vậy) về chế độ đi quân */
    /* quân: tạo cho mọi ghế từng chơi */
    for(const seat of allSeats()){
      let s=pawns[seat];
      if(!s){
        s=pawns[seat]=makePawn(seat);const p=st.pl[seat]||RC.START[seat];
        place(s,p[0],p[1]);
        if(st.ply===0&&first){s.fall=true;s.vy=0;s.g.position.y=TOP+3.2;s.delay=.15+.17*seat;s.g.visible=false;}
      }
    }
    syncWalls(st,first&&st.ply>0);
    for(const seat of st.order){
      const s=pawns[seat],p=st.pl[seat];if(!s||!p||s.gone)continue;
      const last=s.q.length?s.q[s.q.length-1]:[s.r,s.c];
      if(last[0]!==p[0]||last[1]!==p[1]){
        if(first&&!s.fall)place(s,p[0],p[1]);else enqueue(s,p[0],p[1]);
      }
    }
    for(const seat of st.out){const s=pawns[seat];if(s&&!s.gone&&s.van<0){s.q.length=0;s.van=0;Sfx.play('lose',{x:s.g.position.x,z:s.g.position.z,v:.7});}}
    if(Camera.fol>=0&&st.out.includes(Camera.fol)&&!st.over)Camera.resetView();   /* quân đang bám bị loại: về toàn cảnh */
    /* Có người vừa bị loại (rớt quá hạn / hết giờ / đầu hàng): báo một lần; lần dựng đầu (vào lại ván) thì không báo lại */
    const lk=game.last&&game.last.out?game.last.by+':'+game.last.out+':'+st.out.length:'';
    if(lk&&lk!==logKey&&!first&&!st.over){
      announce((game.last.by===G.you?'bạn':nameOfSeat(game.last.by))+' '+(WHY[game.last.out]||'bị loại'));
    }
    if(lk)logKey=lk;
    if(st.over)offline=new Set();else for(const x of[...offline])if(!st.order.includes(x))offline.delete(x);
    first=false;
    endAt=Date.now()+(game.turnLeft||0);
    /* Thắng: pháo bông + camera khóa theo quân thắng NGAY khi có kết quả (như Classic), quân tự ăn mừng khi đã đáp xuống ô đích */
    if(st.over){if(!celebrated)celebrate();}else celebrated=false;
    const mine=myTurn();if(mine&&!wasMine&&st.ply>0)Sfx.play('ui:turn');wasMine=mine;   /* tới lượt bạn: chuông 2 nốt rất nhẹ */
    Stage.invalidate(true);
    applyHints();hud();ensureLoop();
    if(typeof Perf!=='undefined'&&Perf.on)Perf.route();   /* phím F đang bật: tính lại đường về đích của mọi người */
  }
  function celebrate(){
    const st=G.st,w=st.winner,s=pawns[w];celebrated=true;
    if(w<0||!s||!st.pl[w])return;
    Fireworks.play({r:st.pl[w][0],c:st.pl[w][1]});
    s.win=true;Camera.follow(w,true);
    Sfx.play(w===G.you?'cheer':'lose',{delay:.9,v:1});
  }

  /* ================= Gợi ý ô đi + nhãn phím + tường ma ================= */
  /* Giống Classic: chỉ hiện khi tới lượt mình và đang ở chế độ đi quân; bấm đi xong (waiting) hoặc hết lượt thì ẩn NGAY, không đợi quân đi xong */
  const humanTurn=()=>active&&myTurn()&&!waiting&&!!api&&api.live();
  function applyHints(){
    if(!G)return;
    if(humanTurn()&&mode==='move'){const p=G.st.pl[G.you];Stage.setHints(RC.moves(G.st,G.you),{r:p[0],c:p[1]});}
    else Stage.setHints([]);
    updateLabels();
  }
  const canAct=()=>humanTurn()&&!(typeof Settings!=='undefined'&&Settings.isOpen());
  /* Các quân khác đứng sát mình (kề cạnh) */
  function neighbors(){
    const st=G.st,a=st.pl[G.you],out=[];
    for(const s of st.order){if(s===G.you)continue;const p=st.pl[s];if(p&&Math.abs(p[0]-a[0])+Math.abs(p[1]-a[1])===1)out.push(p);}
    return out;
  }
  /* Nhãn chữ cạnh mũi tên ở các nước đặc biệt (nhảy thẳng qua đối thủ, nhảy chéo): cho biết phải bấm phím nào. Phụ thuộc góc nhìn nên tính lại khi camera xoay. */
  function updateLabels(){
    const out=[];
    if(G&&humanTurn()&&mode==='move'){
      const a=G.st.pl[G.you],legal=RC.moves(G.st,G.you);
      for(const o of neighbors()){
        const dr=o[0]-a[0],dc=o[1]-a[1];
        if(pend&&(pend.dr!==dr||pend.dc!==dc))continue;
        const fwd=App.keyName(dr,dc);
        if(legal.some(m=>m[0]===o[0]+dr&&m[1]===o[1]+dc))out.push({r:o[0]+dr,c:o[1]+dc,t:fwd});
        else{
          const diag=legal.filter(m=>Math.abs(m[0]-a[0])===1&&Math.abs(m[1]-a[1])===1&&Math.abs(m[0]-o[0])+Math.abs(m[1]-o[1])===1);
          for(const m of diag){
            const side=App.keyName(m[0]-o[0],m[1]-o[1]);
            out.push({r:m[0],c:m[1],t:pend?side:diag.length===1?fwd:fwd+' + '+side});
          }
        }
      }
    }
    sig=App.arrowDir('ArrowUp')+'|'+App.arrowDir('ArrowRight');
    Stage.setLabels(out);
  }
  function setGhost(r,c,quietSnd){
    const why=RC.wallWhy(G.st,G.you,orient,r,c);
    if(ghost&&ghost.r===r&&ghost.c===c&&ghost.o===orient&&ghost.why===why)return;
    ghost={o:orient,r,c,why};
    Walls.showGhost(orient?'v':'h',r,c,why?CFG.BOARD.ghostBad:CFG.BOARD.ghostOk);
    if(!quietSnd)Sfx.play(why?'ui:tickBad':'ui:tickWall');
    Stage.invalidate();
  }
  function clearGhost(){ghost=null;Walls.hideGhost();Stage.invalidate();}
  function hover(e){
    if(!active||!G)return;
    if(!canAct()){if(ghost)clearGhost();return;}
    if(mode==='move'){
      Input.aim(e);const cu=Input.cellUnder();
      if(cu){const k=cu.r*N+cu.c;if(k!==hc){hc=k;if(RC.moves(G.st,G.you).some(m=>m[0]===cu.r&&m[1]===cu.c))Sfx.play('ui:tickWall',{r:1.5,v:.8});}}
      return;
    }
    if(e.pointerType==='touch')return;
    const p=Input.pick(e);if(!p)return;
    setGhost(wallIdx(Math.floor(p.w)),wallIdx(Math.floor(p.u)));
  }
  /* Quân bị tia chạm trúng (gần nhất): bấm vào quân = bật/tắt camera bám theo, như Classic */
  function pawnAt(){
    let best=-1,bd=Infinity;
    for(const s of pawns){
      if(!s||s.gone||!s.g.visible)continue;
      const h=Input.ray.intersectObject(s.g,true);
      if(h.length&&h[0].distance<bd){bd=h[0].distance;best=s.seat;}
    }
    return best;
  }
  /* Gửi nước đi / tường: server là trọng tài, bàn chỉ đổi khi server phát lại; gửi xong ẩn gợi ý ngay */
  function sendMove(r,c){waiting=true;pend=null;api.send({t:'move',seq:G.st.ply,move:[r,c]});applyHints();hud();}
  function sendWall(r,c){waiting=true;pend=null;clearGhost();api.send({t:'wall',seq:G.st.ply,wall:{o:orient,r,c}});applyHints();hud();}
  function click(e){
    if(!active||!G)return;
    const pi=pawnAt();
    if(pi>=0){Sfx.play('ui:cam');Camera.toggleFollow(pi);hud();return;}
    if(!canAct())return;
    const p=Input.ground();if(!p)return;
    if(mode==='move'){
      const cu=Input.cellUnder()||{r:Math.round(p.w),c:Math.round(p.u)};
      if(RC.moves(G.st,G.you).some(m=>m[0]===cu.r&&m[1]===cu.c)){Sfx.play('ui:click');sendMove(cu.r,cu.c);}
      else Sfx.play('ui:nope');
      return;
    }
    const r=wallIdx(Math.floor(p.w)),c=wallIdx(Math.floor(p.u)),why=RC.wallWhy(G.st,G.you,orient,r,c);
    if(why){Sfx.play('ui:nope');say(api.why(why));setGhost(r,c,true);return;}
    const same=ghost&&ghost.r===r&&ghost.c===c&&ghost.o===orient;
    if(e.pointerType==='touch'&&!same){setGhost(r,c);return;}   /* cảm ứng: chạm 1 xem thử, chạm 2 cùng chỗ để đặt */
    sendWall(r,c);
  }
  function setMode(m){
    if(!active||!G||!humanTurn())return;
    if(m==='wall'&&!(G.st.wl[G.you]>0))return;
    mode=m;pend=null;
    /* Vào chế độ tường: tường "ma" nằm ở khe gần con trỏ nhất; chưa có chuột trên bàn thì ở giữa bàn (như Classic) */
    if(m==='wall'){const h=Input.slotAtPointer()||(ghost?{r:ghost.r,c:ghost.c}:null)||{r:(WN-1)>>1,c:(WN-1)>>1};setGhost(h.r,h.c,true);}
    else clearGhost();
    applyHints();hud();Stage.invalidate();ensureLoop();
  }
  function rotate(){
    if(!active||mode!=='wall'||!humanTurn())return;
    Sfx.play('ui:rot');orient=orient?0:1;
    if(ghost)setGhost(ghost.r,ghost.c,true);hud();
  }

  /* ----- Phím mũi tên (cùng cách chọn ô với Classic: App.arrowMove) -----
     Đi một ô theo hướng nhìn trên MÀN HÌNH. 1. Ô kế bên đi được → đi. 2. Quân khác đứng ngay đó và nhảy thẳng được → nhảy qua.
     3. Quân kia bị chắn sau lưng → chỉ còn ô chéo (hai bên quân đó): bấm mũi tên hướng TỚI quân đó: có một ô chéo thì đi luôn, có hai thì chờ bấm thêm ← / → để chọn bên;
        hoặc bấm thẳng mũi tên sang bên đó nếu ô kế bên mình không đi được (bị tường chắn). */
  function arrowMove(k){
    if(!humanTurn()||mode!=='move')return false;
    const [dr,dc]=App.arrowDir(k),st=G.st,a=st.pl[G.you],legal=RC.moves(st,G.you),has=(r,c)=>legal.some(m=>m[0]===r&&m[1]===c);
    const go=(r,c)=>{sendMove(r,c);return true;};
    const pd=pend;pend=null;
    if(pd){Stage.setHints(legal,{r:a[0],c:a[1]});updateLabels();}   /* bỏ làm nổi ô chéo */
    if(pd&&performance.now()-pd.t<2500&&dr*pd.dr+dc*pd.dc===0){
      const r=pd.o[0]+dr,c=pd.o[1]+dc;if(has(r,c))return go(r,c);
    }
    if(has(a[0]+dr,a[1]+dc))return go(a[0]+dr,a[1]+dc);                    /* 1. đi thường */
    if(has(a[0]+2*dr,a[1]+2*dc))return go(a[0]+2*dr,a[1]+2*dc);            /* 2. nhảy thẳng qua quân khác */
    const diag=legal.filter(m=>Math.abs(m[0]-a[0])===1&&Math.abs(m[1]-a[1])===1);   /* 3. ô chéo */
    if(!diag.length)return true;
    const o=neighbors().find(p=>p[0]===a[0]+dr&&p[1]===a[1]+dc);
    if(o){                                                                   /* bấm hướng tới quân đó */
      const mine=diag.filter(m=>Math.abs(m[0]-o[0])+Math.abs(m[1]-o[1])===1);
      if(mine.length===1)return go(mine[0][0],mine[0][1]);
      if(mine.length>1){
        pend={dr,dc,o,t:performance.now()};
        clearTimeout(pendTimer);pendTimer=setTimeout(()=>{if(pend){pend=null;applyHints();}},2500);
        Stage.setHints(legal.map(m=>[m[0],m[1],mine.includes(m)?1:.3]),{r:a[0],c:a[1]});   /* làm nổi hai ô chéo cho dễ chọn */
        updateLabels();
        return true;
      }
    }
    const d=diag.find(m=>(dr!==0&&m[0]-a[0]===dr)||(dc!==0&&m[1]-a[1]===dc));   /* bấm sang bên có ô chéo mà ô kế bên bị chắn */
    if(d)return go(d[0],d[1]);
    return true;
  }
  /* Chế độ tường: mũi tên dời tường "ma" sang khe kế bên; Enter đặt nếu hợp lệ */
  function arrowWall(k){
    if(!humanTurn()||mode!=='wall')return false;
    const [dr,dc]=App.arrowDir(k),h=ghost||Input.slotAtPointer()||{r:(WN-1)>>1,c:(WN-1)>>1};
    setGhost(wallIdx(h.r+dr),wallIdx(h.c+dc));
    return true;
  }
  function confirmWall(){
    if(!humanTurn()||mode!=='wall'||!ghost)return false;
    if(!ghost.why)sendWall(ghost.r,ghost.c);
    return true;
  }
  function key(k,ev){
    if(k==='KeyQ')setMode('move');
    else if(k==='KeyW')setMode('wall');
    else if(k==='KeyR')rotate();
    else if(k==='KeyE')cycleView();
    else if(k==='KeyC')Chat.toggle();
    else if(k==='KeyI')Guide.open();
    else if(k==='KeyP')resign();
    else if(k==='KeyF')Perf.key(ev);   /* lớp phủ chẩn đoán (js/perf.js): fps, biểu đồ, đường về đích của mọi người */
    else if(k==='Escape'){if(Chat.isOpen)Chat.close();else exitAsk();}
    else if(k.startsWith('Arrow')){if(!(mode==='wall'?arrowWall(k):arrowMove(k)))return;}
    else if(k==='Enter'||k==='NumpadEnter'){if(!confirmWall())return;}
    else return;
    ev.preventDefault();
  }

  /* ----- Đầu hàng / đấu lại / thoát: cùng cửa sổ xác nhận và lời lẽ như Classic ----- */
  const canResign=()=>active&&!!G&&!G.st.over&&alive()&&!!api&&api.live();
  function resign(){
    if(!G||!api)return;
    if(G.st.over){api.again();return;}   /* ván xong: "Đấu lại" (server đưa cả phòng về phòng chờ, giữ màu) */
    if(!canResign())return;
    UI.ask({title:'Đầu hàng',msg:'Bạn sẽ bị loại khỏi ván này. Vẫn ở lại phòng, có thể coi tiếp và đấu lại.',yes:'Đầu hàng',danger:true,check:()=>canResign()},()=>{if(canResign())api.resign();});
  }
  function exitAsk(){
    if(G&&!G.st.over&&alive()){UI.ask({title:'Thoát game',msg:'Rời phòng sẽ bị tính là đầu hàng.',yes:'Thoát',danger:true,check:()=>!!G&&!G.st.over&&alive()},()=>api.exit(true));}
    else api.exit(false);
  }

  /* ================= Giao diện: dùng lại thanh trên/dưới của Classic ================= */
  function say(t){flash=t;clearTimeout(flashT);flashT=setTimeout(()=>{flash='';hud();},2600);hud();}
  /* Có người bị loại giữa ván (chỉ Rush có: Classic hết ván ngay): thẻ đỏ 6 giây cùng kiểu thẻ "X rớt mạng" của Classic */
  const WHY={timeout:'rớt mạng',resign:'đầu hàng',turn:'hết giờ'};
  function announce(t){notice=t;clearTimeout(noticeT);noticeT=setTimeout(()=>{notice='';hud();},6000);hud();}
  /* Phòng chờ báo ai đang online: ghế nào rớt mạng thì hiện thẻ đỏ "X rớt mạng" (cả lúc tới lượt mình lẫn lượt người khác) tới khi nối lại — y như Classic, không thêm thông báo nào khác */
  function presence(lobby){
    if(!active||!G||!lobby||!lobby.seats)return;
    const now=new Set();
    lobby.seats.forEach((sl,slot)=>{const seat=G.seatOf[slot];if(sl&&seat>=0&&G.st.order.includes(seat)&&sl.online===false&&slot!==G.slot)now.add(seat);});
    offline=G.st.over?new Set():now;hud();
  }
  /* Server từ chối nước vừa gửi (không có rgame đi kèm): mở lại lượt để bấm tiếp */
  function rejected(t){waiting=false;pend=null;applyHints();say(t);}
  /* Dòng trạng thái: cùng khung thẻ màu với Classic (UI.statusParts gọi vào đây khi Rush đang chạy). tg(mức,chữ): good xanh · info lam · warn vàng · bad đỏ · blink đỏ nháy · dim mờ */
  function statusParts(tg){
    const st=G.st,P=[];
    /* thẻ đỏ "X rớt mạng" cho từng người đang mất kết nối (chưa bị loại) — như dòng "Đối thủ rớt mạng" của Classic */
    const off=[...offline].filter(x=>st.order.includes(x)).map(x=>tg('bad',nameOfSeat(x)+' rớt mạng'));
    if(st.over){
      if(st.winner<0)return['Ván kết thúc'];
      const win=st.winner===G.you,reached=G.reason==='win',lo=G.last&&G.last.out&&WHY[G.last.out]?G.last:null;
      /* Lý do ván kết thúc: chạm trung tâm, hoặc người cuối cùng bị loại vì rớt mạng / đầu hàng / hết giờ (cùng chữ với Classic) */
      let why;
      if(reached)why=win?'chạm trung tâm':nameOfSeat(st.winner)+' chạm trung tâm';
      else if(lo)why=lo.by===G.you?'bạn '+WHY[lo.out]:nameOfSeat(lo.by)+' '+WHY[lo.out];
      else why=win?'những người khác đã bị loại':nameOfSeat(st.winner)+' thắng';
      return[win?tg('good','Thắng!'):tg('bad','Thua'),why];
    }
    if(!api.live())return[tg('blink','Mất kết nối'),'đang nối lại…'];
    const tl=Math.max(0,Math.ceil((endAt-Date.now())/1000));
    const clock=tl?tg(tl<=5?'blink':tl<=10?'warn':'dim','[[timer]] '+tl+'s'):null;   /* đồng hồ lượt: ≤10s vàng, ≤5s đỏ nhấp nháy */
    Sfx.clock(st.turn===G.you&&alive()?tl:0,cue);   /* tick mỗi giây trong 10s cuối + chuông ở mốc 10s (một hồi) và 5s (hai hồi); xem Sfx.clock */
    const note=notice?tg('bad',notice):null;
    if(!alive()){P.push(tg('bad','Bạn bị loại'),'lượt của '+nameOfSeat(st.turn));if(clock)P.push(clock);P.push(...off);if(note)P.push(note);return P;}
    if(st.turn!==G.you){P.push('Lượt của '+nameOfSeat(st.turn));if(clock)P.push(clock);P.push(...off);if(note)P.push(note);if(flash)P.push(tg('bad',flash));return P;}
    if(waiting)return[tg('dim','Đang gửi…'),...off];
    P.push(tg('good','Lượt bạn'));if(clock)P.push(clock);
    P.push(mode==='wall'?'tường '+(orient?'dọc':'ngang'):'chọn ô');
    P.push(...off);if(note)P.push(note);
    if(flash)P.push(tg('bad',flash));
    return P;
  }
  let infoHtml='';
  function hud(){
    if(!active||!G)return;
    const st=G.st,e=UI.el;
    if(UI.cfOpen&&UI.cfCheck&&!UI.cfCheck())UI.closeAsk();
    UI.renderStatus();
    /* Dòng thông tin: cùng khuôn với Classic ("● Hồng: Tên · 10 tường", ngăn bằng |); người bị loại thì thay số tường bằng "bị loại" */
    const html=allSeats().map(seat=>{
      const al=st.order.includes(seat);
      return '<b><span style="color:'+hexOfSeat(seat)+'">●</span></b> '+UI.esc(nameOfSeat(seat))+(seat===G.you?' (bạn)':'')+' · '+(al?st.wl[seat]+' tường':'bị loại');
    }).join('  |  ');
    if(html!==infoHtml){infoHtml=html;e.info.innerHTML=html;}
    const mine=humanTurn();
    e.bMove.setAttribute('aria-pressed',mode==='move');e.bWall.setAttribute('aria-pressed',mode==='wall');
    e.bMove.disabled=!mine;e.bWall.disabled=!mine||!(st.wl[G.you]>0);e.bRot.disabled=!mine||mode!=='wall';
    e.bView.dataset.tn=Camera.fol>=0?'Theo '+nameOfSeat(Camera.fol):'Góc nhìn';e.bView.setAttribute('aria-pressed',Camera.fol>=0);
    const rs=canResign();
    UI.paintReset({rs,over:st.over,lost:false,me:false,opp:false});
    e.bReset.dataset.tn=st.over?'Đấu lại':'Đầu hàng';
    e.bReset.dataset.tip=st.over?'Cả phòng quay về phòng chờ để chơi ván mới (giữ màu quân).':'Bạn bị loại khỏi ván nhưng vẫn ở lại phòng để coi và đấu lại.';
    Chat.sync();
  }

  /* Cờ bay tự nhiên: sóng chạy từ cột ra mép cờ (biên độ tăng dần theo khoảng cách tới cột), thêm sóng phụ khác tần số cho đỡ đều, cờ hơi rủ ở mép tự do và cả lá cờ đung đưa theo gió.
     Mép sát cột (u=0) đứng yên. Chỉ ghi đè tọa độ z/y của đỉnh rồi tính lại pháp tuyến để ánh sáng chạy theo nếp vải. */
  function flagWave(t){
    const d=decor,a=d.pos.array,b=d.base0,n=d.pos.count,W=d.W;
    const gust=.8+.2*Math.sin(t*.7);                        /* gió lúc mạnh lúc yếu */
    for(let i=0;i<n;i++){
      const x0=b[i*3],y0=b[i*3+1],u=Math.max(0,(x0-.02)/W);   /* u: 0 ở cột → 1 ở mép cờ */
      const amp=.02+.11*u*u*gust;
      const w=Math.sin(x0*9-t*5.2+y0*2.2)*amp+Math.sin(x0*5.3-t*3.1)*amp*.45;
      a[i*3+2]=w;
      a[i*3+1]=y0-.06*u*u+Math.sin(x0*7-t*4.4)*.012*u;   /* mép tự do rủ nhẹ + gợn lên xuống */
      a[i*3]=x0-Math.abs(w)*.25*u;                         /* vải gợn thì ngắn lại một chút theo phương ngang */
    }
    d.pos.needsUpdate=true;d.cloth.geometry.computeVertexNormals();
    d.grp.rotation.y=Math.sin(t*.9)*.12*gust;               /* cả lá cờ đung đưa quanh cột */
  }

  /* ================= Vòng lặp ================= */
  let sdt=.016;
  function frame(now){
    if(!active){rafOn=false;return;}
    requestAnimationFrame(frame);
    const raw=Math.min(.05,(now-t0)/1000||.016);t0=now;
    sdt+=(raw-sdt)*.35;   /* làm mượt bước thời gian như vòng lặp Classic */
    if(!Stage.need&&!clock)return;
    const dt=sdt;
    const cb=Camera.update(dt);let busy=cb;
    let pb=false;for(const s of pawns)if(s&&pawnUpdate(s,dt))pb=true;
    for(const s of pawns)if(s&&s.skin){s.skin.update(now/1000);if(s.skin.animated&&s.g.visible)pb=true;}   /* skin có hiệu ứng (đèn, chong chóng…): vẽ liên tục */
    const wb=Walls.update(dt),hb=Stage.updateHints(dt),fb=Fireworks.update(dt),gb=Walls.pulse(dt),rb=typeof RouteView!=='undefined'&&RouteView.update(dt);
    if(decor){flagWave(now/1000);busy=true;}
    if(Camera.fol>=0&&(!pawns[Camera.fol]||pawns[Camera.fol].gone)){Camera.resetView();hud();}   /* quân đang bám đã biến mất */
    if(cb&&G&&sig!==App.arrowDir('ArrowUp')+'|'+App.arrowDir('ArrowRight'))updateLabels();   /* camera xoay sang hướng khác: đổi tên phím trên nhãn */
    if(busy||pb||wb||hb||fb||gb||rb)Stage.need=3;
    if(pb||wb)Stage.shadowDirty=true;
    if(Stage.need>0){Stage.need--;Stage.render();if(typeof Perf!=='undefined')Perf.tick(now,performance.now()-now);}   /* số liệu cho lớp phủ F (CPU cả khung) */
  }
  function ensureLoop(){if(!rafOn){rafOn=true;t0=performance.now();requestAnimationFrame(frame);}}

  /* ================= Vào / ra ================= */
  function enter(a){
    api=a;G=a.game();active=true;first=true;mode='move';orient=0;ghost=null;waiting=false;pend=null;logKey='';celebrated=false;shownWalls=0;pawns=[];wasMine=false;cue.ck=0;infoHtml='';offline=new Set();notice='';
    try{Stage.setTerrain(null);}catch(e){}
    try{UI.theme(null);if(typeof Weather!=='undefined')Weather.set(null);}catch(e){}
    Walls.clear();Fireworks.stop();
    if(typeof Perf!=='undefined')Perf.reset();
    if(typeof Blocker!=='undefined'&&Blocker.clear)Blocker.clear();
    if(typeof Badges!=='undefined')Badges.clear();if(typeof Marks!=='undefined')Marks.clear();
    for(const s of Pawns.list)s.g.visible=false;
    /* vật liệu tường theo màu người chơi (bản Classic được trả lại khi thoát) */
    const W2=CFG.WALL;buildBoard();
    Walls.mats=[0,1,2,3].map(seat=>new THREE.MeshStandardMaterial({color:new THREE.Color(G.st.order.includes(seat)||G.st.out.includes(seat)?hexOfSeat(seat):'#cccccc'),roughness:W2.roughness,metalness:W2.metalness}));
    /* thanh nút: ẩn đánh giá (Rush không có) */
    q('bEval').hidden=true;q('evalbar').hidden=true;q('bPause').hidden=true;q('rmOpp').hidden=true;
    Chat.attach({me:()=>G?G.slot:-1,send:t=>api.send({t:'chat',text:t}),live:()=>api.live()});
    UI.el.menu.hidden=true;
    App.rw=0;App.onResize();
    homeView();
    if(typeof BgAudio!=='undefined')BgAudio.start();
    clock=setInterval(()=>{if(active)hud();},500);
    t0=performance.now();ensureLoop();Stage.invalidate(true);
  }
  function prewarm(){try{Stage.prewarm();}catch(e){}}
  function exit(){
    if(!active)return;
    active=false;clearInterval(clock);clock=0;clearTimeout(flashT);clearTimeout(noticeT);notice='';offline=new Set();clearTimeout(pendTimer);
    for(const s of pawns){if(!s)continue;if(s.skin){try{s.skin.dispose();}catch(e){}}Stage.scene.remove(s.g);for(const m of s.fmat)m.dispose();if(s.tex)s.tex.dispose();s.ring.geometry.dispose();s.ring.material.dispose();}
    pawns=[];Walls.clear();Walls.hideGhost();Fireworks.stop();clearBoard();Stage.setHints([]);Stage.setLabels([]);
    Camera.ext=null;Camera.fol=-1;Camera.sub=null;Camera.face=false;   /* trả camera về cho Classic (Pawns.list chỉ có 2 quân) */
    q('bEval').hidden=false;q('rmOpp').hidden=true;
    q('bReset').classList.remove('dn','rm','rm2');q('bReset').hidden=false;q('bReset').disabled=false;q('bReset').removeAttribute('data-tn');q('bReset').removeAttribute('data-tip');
    q('bView').setAttribute('aria-pressed',false);q('bView').removeAttribute('data-tn');
    q('status').textContent='';q('info').textContent='';
    q('bMove').disabled=q('bWall').disabled=q('bRot').disabled=false;
    Chat.detach();
    if(typeof BgAudio!=='undefined')BgAudio.stop();
    Sfx.stopAll();
    if(typeof Perf!=='undefined')Perf.reset();if(typeof RouteView!=='undefined')RouteView.clear();
    G=null;api=null;Stage.invalidate(true);
  }

  return{enter,exit,update,say,presence,rejected,statusParts,hover,click,key,setMode,rotate,cycleView,resign,exitAsk,prewarm,get active(){return active;},get game(){return G;}};
})();
