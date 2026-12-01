'use strict';
/* [VIEW/STAGE] Renderer + cảnh + bàn cờ. Hai cờ tối ưu:
   - need: số khung hình còn phải vẽ (không có chuyển động thì không vẽ gì).
   - shadowDirty: bản đồ bóng chỉ dựng lại khi có vật chuyển động (xoay camera không cần). */
const Stage={
  ren:null,scene:null,cam:null,cells:[],hints:[],need:0,shadowDirty:true,

  /* Biên dịch TRƯỚC mọi shader của cảnh (kể cả vật đang ẩn: pháo bông, cổng, rương, bẫy, nhãn...). three.js r128 chỉ biên dịch chương trình
     shader lúc vật đó hiện ra lần đầu; trên GPU/driver chậm (nhất là Windows/ANGLE) mỗi lần như vậy làm cả trang đứng 1-5 giây
     (vd: mở rương lần đầu, cổng dịch chuyển lần đầu, pháo bông khi thắng). Gọi lúc đang ở màn hình tải thì người chơi không thấy. */
  warm(){try{this.ren.compile(this.scene,this.cam);}catch(e){}},

  /* Làm nóng TOÀN BỘ đường vẽ trước khi vào ván (gọi lúc màn hình tải đang che): renderer.compile chỉ biên dịch shader của vật liệu như nó đang có;
     nó KHÔNG biết (1) sprite sẽ được gắn texture về sau (quà nổi lên khi mở rương, nhãn, dấu cổng/bẫy: bản shader "có map" chưa từng được biên dịch),
     (2) shader đổ bóng của từng vật, (3) texture chưa tải lên GPU (emoji vật phẩm). Cả ba chỉ phát sinh lúc vẽ thật nên rơi vào đúng lúc mở rương lần đầu
     → khựng 3-5s trên GPU/driver chậm. Cách làm: nạp sẵn texture + sprite có map, rồi vẽ THẬT một khung với mọi vật tạm thời hiện hết (kể cả bản đồ bóng),
     ép GPU xong việc (finish) rồi trả lại trạng thái ẩn/hiện cũ. Khung này không bao giờ tới mắt người chơi: cùng tác vụ, màn hình tải đang phủ kín. */
  prewarm(){
    const sc=this.scene,R=this.ren,saved=[];
    try{
      if(typeof Marks!=='undefined')Marks.prewarm(R);
      if(typeof Badges!=='undefined'&&Badges.prewarm)Badges.prewarm(R);   /* 13 texture nhãn nước đi + sprite "có map" */
      if(typeof Clutch!=='undefined'&&Clutch.prewarm)Clutch.prewarm();    /* canvas sấm chớp: cấp phát sẵn, lần nổ đầu không phải cấp phát */
      R.compile(sc,this.cam);
      /* Hiện MỌI vật VÀ tắt frustumCulled: nếu không, three.js bỏ qua mọi vật nằm ngoài khung nhìn hiện tại (cả ở lượt vẽ chính lẫn lượt vẽ bản đồ bóng),
         nên shader đổ bóng, texture và geometry của chúng KHÔNG được nạp lên GPU, rồi nạp dồn lúc vật đó vào tầm nhìn lần đầu = khựng giữa ván. */
      sc.traverse(o=>{saved.push(o,o.visible,o.frustumCulled);o.visible=true;o.frustumCulled=false;});
      R.shadowMap.needsUpdate=true;
      R.render(sc,this.cam);
      const gl=R.getContext();this.fence(gl);
    }catch(e){}
    for(let i=0;i<saved.length;i+=3){saved[i].visible=saved[i+1];saved[i].frustumCulled=saved[i+2];}
    this.shadowDirty=true;this.invalidate(true);
    this.warmed=true;this.sig=this.sigNow();
  },
  /* Hàng rào GPU: đọc 1 điểm ảnh buộc GPU làm xong MỌI lệnh trước đó (finish() trong Chrome không phải lúc nào cũng chặn tới khi xong). */
  fence(gl){
    try{if(gl&&gl.readPixels){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,this._px||(this._px=new Uint8Array(4)));return;}}catch(e){}
    try{if(gl&&gl.finish)gl.finish();}catch(e){}
  },

  /* Làm nóng đường TRÌNH CHIẾU (prewarm() ở trên chỉ làm nóng đường VẼ). Cú đứng 5-6 s mà luồng JS rảnh (LoAF: script 0, blocking 0) là trình duyệt/GPU kẹt
     ở phần compositor: bề mặt trung gian cho `filter` CSS trên canvas, lớp #ltn (sấm chớp) hiện lần đầu, thanh #evalbar (mix-blend-mode), swap chain, MSAA resolve.
     Những thứ đó chỉ được tạo khi khung THẬT được present, mà màn hình tải đặc (#000) che nên Chrome bỏ qua các lớp bị che (occlusion culling).
     Cách làm: (1) Loading.warm(true) hạ độ đặc xuống ~99,5% (người chơi không thấy bàn cờ nhưng compositor không được bỏ qua), (2) hiện tạm #ltn + #evalbar,
     (3) vẽ n khung THẬT, mỗi khung có hàng rào GPU rồi chờ rAF để present, (4) trả lại mọi thứ. Gọi SAU prewarm(), lúc màn hình tải còn phủ. */
  async prewarmPresent(n){
    n=n||3;
    const R=this.ren,sc=this.scene,saved=[],tmp=[];
    const frame=()=>new Promise(r=>{let d=false;const f=()=>{if(!d){d=true;r();}};try{requestAnimationFrame(()=>setTimeout(f,0));}catch(e){}setTimeout(f,150);});   /* tab ẩn: rAF không chạy → đồng hồ dự phòng */
    const t0=performance.now();
    try{
      if(typeof Loading!=='undefined'&&Loading.warm)Loading.warm(true);
      if(typeof Clutch!=='undefined'&&Clutch.warmShow)Clutch.warmShow();
      for(const id of['evalbar']){const el=typeof document!=='undefined'&&document.getElementById?document.getElementById(id):null;if(el&&el.hidden){el.hidden=false;tmp.push(el);}}
      sc.traverse(o=>{saved.push(o,o.visible,o.frustumCulled);o.visible=true;o.frustumCulled=false;});
      for(let i=0;i<n;i++){
        R.shadowMap.needsUpdate=(i===0);
        R.render(sc,this.cam);
        this.fence(R.getContext());
        await frame();
      }
    }catch(e){}
    for(let i=0;i<saved.length;i+=3){saved[i].visible=saved[i+1];saved[i].frustumCulled=saved[i+2];}
    for(const el of tmp)el.hidden=true;
    try{if(typeof Clutch!=='undefined'&&Clutch.warmHide)Clutch.warmHide();}catch(e){}
    try{if(typeof Loading!=='undefined'&&Loading.warm)Loading.warm(false);}catch(e){}
    this.shadowDirty=true;this.invalidate(true);
    try{if(typeof Perf!=='undefined')Perf.note('làm nóng trình chiếu',performance.now()-t0);}catch(e){}
  },

  /* Dấu vân tay những thứ làm ĐỔI tập shader: số đèn (đèn cảnh sát của skin) + biome (vật liệu địa hình). Khác lần prewarm trước = cần làm nóng lại trước khi vào ván. */
  sigNow(){let n=0;this.scene.traverse(o=>{if(o.isLight)n++;});return n+'|'+(typeof S!=='undefined'&&S.mapInfo?S.mapInfo.biome:'');},
  stale(){return !this.warmed||this.sig!==this.sigNow();},

  invalidate(shadows){this.need=3;if(shadows)this.shadowDirty=true;},

  /* Chế độ Hỗn Loạn: dựng địa hình 3D từ mảng terr (xem view/terrain.js). terr rỗng/null = bàn Classic. */
  setTerrain(terr,seed){if(typeof Terrain!=='undefined')Terrain.build(this,terr,seed);this.liftHints();this.invalidate(true);}   /* biên dịch shader do prewarm() lo (App.newGame, sau màn hình tải) */,

  init(host){
    this.scene=new THREE.Scene();
    this.cam=new THREE.PerspectiveCamera(40,1,.1,100);
    const lite=typeof Gfx!=='undefined'&&Gfx.lite();   /* chế độ đồ họa Nhẹ (js/gfx.js): tắt MSAA + pixelRatio 1; MSAA chỉ đổi được lúc tạo renderer */
    /* powerPreference: máy có 2 GPU (laptop Optimus/AMD switchable) thì dùng GPU rời thay vì GPU tích hợp; máy chỉ 1 GPU thì không đổi gì */
    const ren=this.ren=new THREE.WebGLRenderer({antialias:!lite,alpha:true,powerPreference:'high-performance'});
    ren.setPixelRatio(Math.min(devicePixelRatio,lite?1:2));
    /* ghi lại mất/khôi phục ngữ cảnh WebGL (driver reset): three.js tự khôi phục, ta chỉ cần biết để đối chiếu với cú đứng */
    ren.domElement.addEventListener('webglcontextlost',()=>{try{Stall.add('mất ngữ cảnh WebGL',0,{});}catch(e){}});
    ren.domElement.addEventListener('webglcontextrestored',()=>{try{Stall.add('khôi phục ngữ cảnh WebGL',0,{});this.warmed=false;this.invalidate(true);}catch(e){}});
    ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFSoftShadowMap;
    ren.shadowMap.autoUpdate=false;
    host.appendChild(ren.domElement);
    this.addLights();
    this.addBoard();
    if(typeof Weather!=='undefined')Weather.init(this);   /* tạo sẵn các lớp hạt thời tiết (ẩn) để prewarm biên dịch shader của chúng luôn */
  },

  addLights(){
    const L=CFG.LIGHT,sc=this.scene;
    const hemi=new THREE.HemisphereLight(L.hemi[0],L.hemi[1],L.hemi[2]);sc.add(hemi);
    const sun=new THREE.DirectionalLight(L.sun[0],L.sun[1]);sun.position.set(...L.sunPos);
    sun.castShadow=true;sun.shadow.mapSize.set(L.shadowSize,L.shadowSize);
    const c=sun.shadow.camera;c.left=c.bottom=-8;c.right=c.top=8;c.near=1;c.far=30;c.updateProjectionMatrix();
    sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;
    sc.add(sun);
    const fill=new THREE.DirectionalLight(L.fill[0],L.fill[1]);fill.position.set(...L.fillPos);sc.add(fill);
    this.L={hemi,sun,fill};   /* Weather đổi màu/cường độ đèn theo biome (CFG.GRADE) */
    /* Mặt đất vô hình chỉ để hứng bóng của bàn cờ */
    const gp=new THREE.Mesh(new THREE.PlaneGeometry(60,60),new THREE.ShadowMaterial({opacity:CFG.BOARD.shadowOpacity}));
    gp.rotation.x=-Math.PI/2;gp.position.y=-.401;gp.receiveShadow=true;sc.add(gp);
  },

  /* Vân gỗ vẽ trên canvas (hạt giống cố định để mỗi lần mở trông giống nhau) */
  woodTex(base,seed){
    const S2=256,cv=document.createElement('canvas');cv.width=cv.height=S2;
    const g=cv.getContext('2d');g.fillStyle=base;g.fillRect(0,0,S2,S2);
    let s=seed;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647;};
    for(let i=0;i<48;i++){
      const y=rnd()*S2,a=rnd()*.5+.1,amp=rnd()*5+1,fr=rnd()*.03+.01,ph=rnd()*6.28;
      g.strokeStyle=rnd()<.55?'rgba(55,28,10,'+(a*.45)+')':'rgba(255,235,200,'+(a*.3)+')';
      g.lineWidth=rnd()*2.2+.4;
      g.beginPath();
      for(let x=0;x<=S2;x+=8){const yy=y+Math.sin(x*fr+ph)*amp;if(x)g.lineTo(x,yy);else g.moveTo(x,yy);}
      g.stroke();
    }
    const t=new THREE.CanvasTexture(cv);t.anisotropy=this.ren.capabilities.getMaxAnisotropy();return t;
  },

  addBoard(){
    const B=CFG.BOARD,P=CFG.PITCH,C=CFG.CELL,BW=WN*P+C+.5,sc=this.scene;
    /* Khung gỗ tối (cũng là "vữa" nhìn thấy qua khe giữa các ô) */
    const base=new THREE.Mesh(new THREE.BoxGeometry(BW,.4,BW),new THREE.MeshStandardMaterial({color:B.frame,roughness:.6}));
    base.position.y=-.2;base.castShadow=base.receiveShadow=true;sc.add(base);
    /* Dải đích hai đầu: ngà ở hàng 0 (đích của Trắng), đen ở hàng cuối (đích của Đen) */
    const edgeGeo=new THREE.BoxGeometry(BW,.1,.2),ez=HALF*P+C/2+.125;
    this.edges=[];   /* giữ lại để chế độ Rush (view/rush3d.js) ẩn hai dải trắng/đen và thay bằng bốn thanh màu quân */
    B.edge.forEach((col,i)=>{
      const m=new THREE.Mesh(edgeGeo,new THREE.MeshStandardMaterial({color:col,roughness:.4}));
      m.position.set(0,.05,i?ez:-ez);m.receiveShadow=true;sc.add(m);this.edges.push(m);
    });
    /* Sàn gỗ: ô sáng (gỗ thích) và ô tối (gỗ óc chó) xen kẽ như bàn cờ vua */
    const wood=[B.woodLight,B.woodDark].map(v=>v.map(([col,seed])=>this.woodTex(col,seed)));
    const goal=B.goalWood.map(v=>v.map(([col,seed])=>this.woodTex(col,seed)));
    const texAt=(r,c)=>r===goalRow(0)?goal[0][c%2]:r===goalRow(1)?goal[1][c%2]:wood[(r+c)%2===0?1:0][r%2];
    const cg=new THREE.BoxGeometry(C,CFG.CELL_H,C),hg=new THREE.PlaneGeometry(C,C);
    const arrowTex=this.arrowTex(),ag=new THREE.PlaneGeometry(C*B.arrowSize,C*B.arrowSize);
    for(let r=0;r<N;r++){
      this.cells.push([]);this.hints.push([]);
      for(let c=0;c<N;c++){
        const mat=new THREE.MeshStandardMaterial({map:texAt(r,c),roughness:.5,metalness:0});
        const m=new THREE.Mesh(cg,mat);
        m.position.set(cellX(c),0,cellZ(r));m.receiveShadow=true;sc.add(m);this.cells[r].push(m);
        /* Lớp phủ gợi ý: phẳng, không đổ bóng/nhận bóng, mỗi ô một vật liệu riêng để fade độc lập */
        const hm=new THREE.Mesh(hg,new THREE.MeshBasicMaterial({color:B.hint,transparent:true,opacity:0,depthWrite:false,
          polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
        hm.rotation.x=-Math.PI/2;hm.position.set(cellX(c),TOP+.003,cellZ(r));hm.visible=false;hm.renderOrder=1;sc.add(hm);
        /* Mũi tên phím: tấm phẳng trong suốt nằm trên lớp phủ xanh, xoay quanh trục đứng theo hướng đi tới ô này */
        const am=new THREE.Mesh(ag,new THREE.MeshBasicMaterial({map:arrowTex,transparent:true,opacity:0,depthWrite:false,
          polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));
        am.rotation.x=-Math.PI/2;am.renderOrder=2;
        const ar=new THREE.Group();ar.position.set(cellX(c),TOP+.006,cellZ(r));ar.visible=false;ar.add(am);sc.add(ar);
        this.hints[r].push({m:hm,ar,am,a:0,t:0});   /* a = độ hiện tại (0..1), t = độ đích */
      }
    }
  },

  /* Độ cao mặt ô (0 / đá thấp / đá cao) để đặt lớp gợi ý, mũi tên, nhãn lên đúng mặt đá. Không có địa hình → 0. */
  heightAt(r,c){return typeof Terrain!=='undefined'&&Terrain.heightAt?Terrain.heightAt(r,c):0;},
  /* Độ cao mặt đá THẬT (để đặt thứ nhìn thấy: gợi ý, mũi tên, nhãn). heightAt chỉ là bậc danh nghĩa (luật, chọn ô bằng chuột); mặt vẽ lệch tới ±.1 nên gợi ý đặt theo heightAt bị chìm vào đá.
     max=true: chỗ cao nhất giữa ô (tấm phẳng không chìm vào chỗ lồi). */
  visualAt(r,c,max){
    if(typeof Terrain==='undefined')return 0;
    const f=max?Terrain.topMaxAt:Terrain.topAt;
    return f?f(r,c):(Terrain.heightAt?Terrain.heightAt(r,c):0);
  },
  /* Đặt lại độ cao lớp gợi ý và mũi tên theo địa hình hiện tại (gọi sau mỗi lần dựng địa hình); nếu không thì chúng chìm trong khối đá */
  liftHints(){
    for(let r=0;r<this.hints.length;r++)for(let c=0;c<this.hints[r].length;c++){
      const h=this.hints[r][c],y=TOP+this.visualAt(r,c,true);h.m.position.y=y+.003;h.ar.position.y=y+.006;
    }
  },

  /* Nhãn chữ (Up/Down/Left/Right) lơ lửng phía trên ô đi đặc biệt. Chỉ cần tối đa 3 nhãn nên dùng sẵn một bể sprite. */
  labelTex(text){
    this.ltex=this.ltex||{};
    if(this.ltex[text])return this.ltex[text];
    const H=40,f='600 22px system-ui,sans-serif',cv=document.createElement('canvas'),g=cv.getContext('2d');
    g.font=f;cv.width=Math.ceil(g.measureText(text).width)+26;cv.height=H;   /* khung ôm sát chữ */
    g.font=f;g.fillStyle='rgba(12,30,20,.72)';g.beginPath();g.roundRect(0,0,cv.width,H,H/2);g.fill();
    g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.fillText(text,cv.width/2,H/2+1);
    const t=new THREE.CanvasTexture(cv);t.aspect=cv.width/H;return this.ltex[text]=t;
  },
  setLabels(list){
    if(!this.labels){
      this.labels=[0,1,2].map(()=>{
        const sp=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,depthTest:false,depthWrite:false}));
        sp.renderOrder=5;sp.visible=false;this.scene.add(sp);return sp;
      });
    }
    this.labels.forEach((sp,i)=>{
      const l=list[i];sp.visible=!!l;
      if(l){const tx=this.labelTex(l.t);sp.material.map=tx;sp.material.needsUpdate=true;sp.scale.set(CFG.CELL*.22*tx.aspect,CFG.CELL*.22,1);sp.position.set(cellX(l.c),TOP+this.visualAt(l.r,l.c)+.2,cellZ(l.r));}
    });
    this.invalidate();
  },

  /* Mũi tên trắng mờ hướng lên (trục -z sau khi tấm được đặt nằm phẳng) */
  arrowTex(){
    const S2=128,cv=document.createElement('canvas');cv.width=cv.height=S2;
    const g=cv.getContext('2d');
    g.beginPath();g.moveTo(64,14);g.lineTo(100,58);g.lineTo(76,58);g.lineTo(76,112);g.lineTo(52,112);g.lineTo(52,58);g.lineTo(28,58);g.closePath();
    g.fillStyle='#fff';g.fill();
    const t=new THREE.CanvasTexture(cv);t.anisotropy=this.ren.capabilities.getMaxAnisotropy();return t;
  },

  /* Đặt các ô đi được: ô trong danh sách fade in, ô còn lại fade out.
     Mỗi phần tử là [hàng, cột] hoặc [hàng, cột, độ đậm 0..1]; `from` = ô quân đang đứng, để xoay mũi tên về phía ô đích
     (ô chéo thì mũi tên chéo). */
  setHints(list,from){
    for(const row of this.hints)for(const h of row)h.t=0;
    for(const[r,c,t]of list){
      const h=this.hints[r][c];h.t=t===undefined?1:t;
      if(from)h.ar.rotation.y=Math.atan2(-(c-from.c),-(r-from.r));
    }
    this.invalidate();
  },

  /* Trượt độ hiện về đích. Trả về true nếu còn đang fade (cần vẽ tiếp). */
  updateHints(dt){
    const k=1-Math.exp(-dt*CFG.BOARD.hintFade),op=CFG.BOARD.hintOpacity;let busy=false;
    for(const row of this.hints)for(const h of row){
      if(h.a===h.t)continue;
      h.a+=(h.t-h.a)*k;
      if(Math.abs(h.t-h.a)<.01)h.a=h.t;else busy=true;
      h.m.material.opacity=h.a*op;h.m.visible=h.a>0;
      h.am.material.opacity=h.a*CFG.BOARD.arrowOpacity;h.ar.visible=h.a>0;
    }
    return busy;
  },

  render(){
    const R=this.ren,pg=this.warmed&&R.info?R.info.programs:null,n0=pg?pg.length:0,t0=performance.now(),sh=this.shadowDirty;
    R.shadowMap.needsUpdate=sh;this.shadowDirty=false;
    R.render(this.scene,this.cam);
    const dt=performance.now()-t0;
    if(dt>250&&typeof Stall!=='undefined'){const i=R.info||{},rr=i.render||{};Stall.add('vẽ (renderer.render)',dt,{calls:rr.calls,triangles:rr.triangles,programs:i.programs?i.programs.length:0,shadowMapUpdated:sh});}   /* kẹt NGAY trong lệnh vẽ: GPU/driver, biên dịch shader, nạp texture */
    /* Lưới an toàn: có shader MỚI biên dịch sau prewarm = prewarm còn sót thứ gì đó (đây chính là nguồn khựng 1-5s giữa ván). Ghi ra console để lần sau biết đúng lúc nào. */
    if(pg&&pg.length>n0){
      const ms=dt;
      try{Perf.note('shader biên dịch giữa ván (+'+(pg.length-n0)+')',ms,true);}catch(e){console.warn('[bloc] shader biên dịch giữa ván (+'+(pg.length-n0)+'): '+ms.toFixed(0)+' ms');}
    }
  }
};
