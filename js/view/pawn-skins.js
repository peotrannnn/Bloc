'use strict';
/* [VIEW/PAWN-SKINS] Skin (đồ đeo) cho quân cờ. CHỈ là hình học + hiệu ứng, CHƯA nối vào game (xem CLAUDE.md, mục "Skin quân cờ").
   Không dùng biến toàn cục nào của game ngoài `THREE` (và `document` để vẽ texture canvas) → xem thử độc lập bằng tools/view-pawn-skins.html.
   KHÔNG đụng THREE lúc nạp file (three.js của game được tải lười, loader.js): mọi lời gọi THREE nằm trong hàm.

   Dùng:  const k=PawnSkins.apply('santa',{m,legs,ears},{lights:true});   // m = nhóm `m` trong Pawns.build (thân+tai+chân, CHƯA nhân scale), legs = [pvTrái,pvPhải], ears = [tai,tai]
          k.update(t)        // gọi mỗi khung hình (giây); chỉ skin có hiệu ứng mới cần (đèn cảnh sát, quai nón đung đưa) — gọi cho mọi skin cũng được
          k.setLights(on)    // bật/tắt ánh sáng THẬT của đèn cảnh sát (PointLight); mặc định theo opt.lights
          k.dispose()        // gỡ skin, trả tai/chân về như cũ
   Tọa độ: trong hệ của nhóm `m` (cùng đơn vị với Pawns.bodyGeo, trước khi nhân CFG.PAWN.scale). Thân = Lathe R=.4, H=.5, ép z·.6, mặt ở phía +z,
   thân nằm y∈[.05,.95], mắt ở y≈.70, miệng ≈.63 → MŨ phải đặt từ y≥.80 và hơi ngửa ra sau để không che mặt. `rad(y)` cho bán kính x của thân ở độ cao y,
   các dải/đai ôm thân dùng Lathe cùng công thức + ép z·.6 nên khít thân (dải = band, vòng nghiêng = loop). */
const PawnSkins=(function(){
  const R=.4,H=.5,ZS=.6,Y0=.05,TAU2=Math.PI*2;   /* trùng CFG.PAWN.R/H, g.scale(1,1,.6) và body.position.y=-cy+.5 của Pawns.build: đổi thân thì đổi ở đây */
  const LIST=[
    {id:'santa', name:'Ông già Noel',      desc:'Nón đỏ viền lông + bao quà đeo sau lưng',hat:true},
    {id:'cowboy',name:'Cao bồi',           desc:'Nón cao bồi + thắt lưng da, khóa vàng, hàng đạn',hat:true},
    {id:'nonla', name:'Nón lá + khăn rằn', desc:'Nón lá, quai nón hồng, khăn rằn quấn cổ',hat:true},
    {id:'swim',  name:'Phao + chân vịt',   desc:'Phao bơi sọc đỏ/trắng + chân vịt vàng trơn',hat:false},
    {id:'bikini',name:'Bikini hồng',       desc:'Bikini hồng 2 mảnh chấm bi, nơ buộc hông',hat:false},
    {id:'skirt', name:'Váy xếp ly',        desc:'Váy caro đỏ/navy xòe, nếp gấp, cạp navy nút vàng',hat:false},
    {id:'drip',  name:'Drip',              desc:'Giày thể thao đế dày, kính đen, 2 dây chuyền vàng + mề đay',hat:false},
    {id:'baby',  name:'Em bé chong chóng', desc:'Mũ len nhiều múi có chong chóng quay + cây kẹo mút xoắn ốc ở phía trước',hat:true},
    {id:'police',name:'Đèn cảnh sát',      desc:'Nón là thanh đèn hiệu nhỏ đỏ/xanh, sáng tắt mượt chậm (không chớp gắt), ánh sáng yếu',hat:true},
    {id:'pizza', name:'Giao pizza',        desc:'Đội chồng 4 hộp pizza trên đầu, lắc nhẹ theo nhịp thở',hat:true},
    {id:'ghutra',name:'Ghutra + Agal',     desc:'Khăn caro đỏ/trắng (ghutra) trùm đầu, vòng dây đen (agal), mũ trắng bên trong — trang phục nam vùng Vịnh/Ả Rập',hat:true}
  ];

  /* ---------- dụng cụ dựng hình ---------- */
  const rad=y=>{   /* bán kính x của thân tại độ cao y (đúng profile của Pawns.bodyGeo) */
    const b=y-Y0;if(b<=0)return R*.7;
    if(b<.08){const a=Math.acos(1-b/.08);return R*.7+R*.3*Math.sin(a);}
    if(b<=H)return R;
    const k=Math.min(1,(b-H)/R);return R*Math.sqrt(1-k*k);
  };
  /* DoubleSide cho mọi phụ kiện: khỏi lo chiều mặt của Lathe/Extrude (đi xuôi hay ngược trục y) */
  const mat=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.75,metalness:.02,side:THREE.DoubleSide},o||{}));
  const lathe=(p,seg,zs)=>{const g=new THREE.LatheGeometry(p.map(a=>new THREE.Vector2(a[0],a[1])),seg||48);if(zs&&zs!==1)g.scale(1,1,zs);return g;};
  const add=(par,geo,m,x,y,z)=>{const o=new THREE.Mesh(geo,m);o.position.set(x||0,y||0,z||0);par.add(o);return o;};
  const grp=(par,x,y,z,rx)=>{const g=new THREE.Group();g.position.set(x||0,y||0,z||0);if(rx)g.rotation.x=rx;par.add(g);return g;};
  const sq=(g,s)=>{g.scale(1,1,s);return g;};   /* ép z cho vừa cái đầu dẹt */
  const noShadow=o=>{o.userData.noShadow=true;return o;};
  const hatG=(root,y,tilt)=>grp(root,0,y,0,tilt);   /* gốc mũ nằm trên đầu (y≈.80), tilt<0 = ngửa ra sau để lộ mắt */
  const ctex=(w,h,draw,rx,ry)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;draw(cv.getContext('2d'),w,h);
    const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rx)t.repeat.set(rx,ry||rx);return t;};

  /* Dải/đai ôm thân từ độ cao y0 tới y1, nổi ra `off` (đơn vị x), phồng thêm `puff` ở giữa. */
  function band(par,y0,y1,off,m,puff){
    const n=6,p=[[rad(y0)+off-.03,y0]];
    for(let i=0;i<=n;i++){const y=y0+(y1-y0)*i/n;p.push([rad(y)+off+(puff||0)*Math.sin(Math.PI*i/n),y]);}
    p.push([rad(y1)+off-.03,y1]);
    return add(par,lathe(p,64,ZS),m);
  }
  /* Vòng elip (ống tròn) quanh thân: rx,rz = bán kính x,z · y = độ cao tâm · slope = độ dốc dy/dx (đai chéo) · [a0,a1] = chỉ một cung (rad, 0 = chính diện +z) */
  function loop(par,rx,rz,y,slope,tube,m,a0,a1){
    const full=a0===undefined,n=full?48:Math.max(6,Math.round(48*(a1-a0)/TAU2)),pts=[];
    for(let i=0;i<(full?n:n+1);i++){
      const a=full?i/n*TAU2:a0+(a1-a0)*i/n,x=rx*Math.sin(a);
      pts.push(new THREE.Vector3(x,y+slope*x,rz*Math.cos(a)));
    }
    return add(par,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,full),n*3,tube,10,full),m);
  }
  const tube=(par,pts,r,m,seg)=>add(par,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1],p[2]))),seg||24,r,8,false),m);
  /* Uốn lathe: đỉnh càng cao (t=0..1 giữa y0..y1) càng bị kéo ra sau dz và hạ xuống dy (đuôi nón Noel rủ xuống) */
  function bend(g,y0,y1,dz,dy){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){const t=Math.min(1,Math.max(0,(p.getY(i)-y0)/(y1-y0)));p.setZ(i,p.getZ(i)-dz*t*t);p.setY(i,p.getY(i)-dy*t*t);}
    p.needsUpdate=true;
  }
  /* Tô màu đỉnh theo toạ độ u dọc ống (k sọc xen kẽ c1/c2): phao bơi sọc đỏ/trắng chỉ một mesh, không có mép chồng nhau */
  function stripes(mesh,k,c1,c2){
    const g=mesh.geometry,uv=g.attributes.uv,n=uv.count,col=new Float32Array(n*3),a=new THREE.Color(c1),b=new THREE.Color(c2);
    for(let i=0;i<n;i++){const c=(Math.floor(uv.getX(i)*k+1e-4)%2)?b:a;col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b;}
    g.setAttribute('color',new THREE.BufferAttribute(col,3));
    mesh.material.vertexColors=true;mesh.material.needsUpdate=true;
  }
  /* Nơ buộc (nhìn từ ngoài): hai cánh dẹt + nút + hai đuôi. ry xoay quanh y (0: cánh dàn theo z, dùng cho hông trái/phải; π/2: cánh dàn theo x, dùng cho sau lưng) */
  function bow(par,x,y,z,s,m,ry){
    const k=grp(par,x,y,z);k.rotation.y=ry||0;
    for(const d of[-1,1]){
      const w=add(k,new THREE.SphereGeometry(.04*s,12,8),m,0,0,d*.045*s);w.scale.set(.45,.8,1.2);w.rotation.x=d*.35;
      const t=add(k,new THREE.BoxGeometry(.008*s,.1*s,.022*s),m,0,-.05*s,d*.02*s);t.rotation.x=d*.25;
    }
    add(k,new THREE.SphereGeometry(.022*s,10,8),m,.004*s,0,0);
    return k;
  }

  /* Điểm trên mặt thân tại độ cao y, góc ang (0 = chính diện +z, + sang phải), nổi ra off (đơn vị x). Dùng để dán vải/kính/dây LÊN mặt thân cho khít, không đâm xuyên. */
  const onBody=(y,ang,off)=>{const r=rad(y)+off;return[r*Math.sin(ang),y,ZS*r*Math.cos(ang)];};
  /* Mặt lưới tự dựng: f(u,v) (u,v∈[0,1]) → [x,y,z]. Dùng cho vải dán sát thân (cúp áo, đuôi khăn, váy xếp ly, thấu kính). */
  function surf(par,m,nu,nv,f){
    const pos=[],uv=[],idx=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const q=f(i/nu,j/nv);pos.push(q[0],q[1],q[2]);uv.push(i/nu,j/nv);}
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,d=a+nu+1,e=d+1;idx.push(a,d,b,b,d,e);}
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();
    return add(par,g,m);
  }
  /* Vàng/kim loại: KHÔNG dùng metalness cao (cảnh không có envMap nên kim loại thật ra đen sì) → vàng "giả kim loại" sáng, hơi tự phát sáng */
  const goldM=()=>mat(0xf2c230,{metalness:.3,roughness:.3,emissive:0x3a2800});
  const chromeM=()=>mat(0xd5dbe3,{metalness:.35,roughness:.28,emissive:0x1d2026});
  /* Tô màu đỉnh theo múi (u chia k phần, màu lấy vòng theo mảng cols): mũ nhiều múi màu */
  function panels(mesh,cols){
    const g=mesh.geometry,uv=g.attributes.uv,n=uv.count,col=new Float32Array(n*3),cs=cols.map(h=>new THREE.Color(h));
    for(let i=0;i<n;i++){const c=cs[Math.floor(uv.getX(i)*cols.length+1e-4)%cols.length];col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b;}
    g.setAttribute('color',new THREE.BufferAttribute(col,3));mesh.material.vertexColors=true;mesh.material.needsUpdate=true;
  }

  /* ---------- 1. ÔNG GIÀ NOEL: nón đỏ viền lông, đuôi rủ pom-pom + bao quà sau lưng (dây đai chéo qua người) ---------- */
  function santa(c){
    const red=mat(0xd8232a,{roughness:.85}),white=mat(0xf6f3ee,{roughness:1}),sackM=mat(0xa9713a,{roughness:.95}),rope=mat(0xe8c14a,{roughness:.6,emissive:0x2a2000}),strap=mat(0x5b3a1e,{roughness:.8});
    const h=hatG(c.root,.80,-.14),Hh=.66,Rb=.33,dz=.30,dy=.14,pts=[];
    for(let i=0;i<=18;i++){const t=i/18;pts.push([Rb*Math.pow(1-t,.85),.02+t*Hh]);}
    const body=lathe(pts,40);bend(body,.02,.02+Hh,dz,dy);sq(body,.8);add(h,body,red);
    const fur=new THREE.TorusGeometry(.33,.075,12,40);fur.rotateX(Math.PI/2);sq(fur,.8);add(h,fur,white,0,.03,0);
    const pom=add(h,new THREE.IcosahedronGeometry(.09,2),white,0,.02+Hh-dy,-dz*.8);   /* đúng chỗ đỉnh sau khi uốn + ép z */
    /* bao quà: túi phình có miệng buộc dây, hai hộp quà ló ra; ngả ra sau một chút */
    const sk=grp(c.root,0,.2,-.30,-.2),s=.9;sk.scale.setScalar(s);
    add(sk,lathe([[0,0],[.11,.005],[.2,.05],[.26,.14],[.27,.25],[.22,.35],[.13,.41],[.085,.44]],32),sackM);
    add(sk,lathe([[.085,.44],[.12,.5],[.15,.56]],24),sackM);
    const tie=new THREE.TorusGeometry(.09,.017,8,20);tie.rotateX(Math.PI/2);add(sk,tie,rope,0,.44,0);
    const g1=grp(sk,.025,.58,0);g1.rotation.set(.3,.5,.2);
    add(g1,new THREE.BoxGeometry(.13,.12,.13),mat(0xd8232a),0,0,0);add(g1,new THREE.BoxGeometry(.135,.125,.02),rope);add(g1,new THREE.BoxGeometry(.02,.125,.135),rope);
    const g2=grp(sk,-.075,.56,.04);g2.rotation.set(-.2,-.4,-.15);
    add(g2,new THREE.BoxGeometry(.1,.09,.1),mat(0x2e9a4f),0,0,0);add(g2,new THREE.BoxGeometry(.105,.095,.016),mat(0xf6f3ee));
    loop(c.root,.43,.275,.33,.45,.028,strap);   /* dây đai chéo từ vai xuống hông, ôm khít phần thân trụ (y≈.15–.51) */
    return{};
  }

  /* ---------- 2. CAO BỒI: nón vành cong + nếp lõm đỉnh + dải mũ, thắt lưng da khóa vàng, hàng đạn ---------- */
  function cowboy(c){
    const felt=mat(0xc08a4a,{roughness:.92}),band1=mat(0x3d2414,{roughness:.8}),gold=goldM(),leather=mat(0x5a351c,{roughness:.7}),stitch=mat(0xd9b27a,{roughness:.9}),brass=mat(0xd9a63a,{metalness:.3,roughness:.35,emissive:0x2a1a00});
    const h=hatG(c.root,.80,-.16);
    /* vành: đĩa phẳng → vênh hai bên lên (y += .7x²), phía sau cụp xuống; phía trước giữ phẳng để không che mắt */
    const bp=[];for(let i=0;i<=10;i++)bp.push([.28+.34*i/10,-.012]);for(let i=10;i>=0;i--)bp.push([.28+.34*i/10,.012]);
    const brim=lathe(bp,64,.82),bp2=brim.attributes.position;
    for(let i=0;i<bp2.count;i++){const x=bp2.getX(i),z=bp2.getZ(i);bp2.setY(i,bp2.getY(i)+.7*x*x-.35*Math.pow(Math.max(0,-z),2));}
    bp2.needsUpdate=true;add(h,brim,felt);
    /* chóp: thân côn bo tròn, đỉnh có nếp lõm chạy từ trước ra sau */
    const crown=lathe([[.29,0],[.30,.03],[.285,.12],[.26,.24],[.235,.30],[.19,.325],[.1,.32],[0,.31]],56,.8),cp=crown.attributes.position;
    for(let i=0;i<cp.count;i++){const y=cp.getY(i);if(y>.26){const x=cp.getX(i);cp.setY(i,y-.06*Math.exp(-(x*x)/.01));}}
    cp.needsUpdate=true;add(h,crown,felt);
    add(h,lathe([[.292,.012],[.312,.014],[.31,.078],[.292,.078]],56,.8),band1);
    const con=add(h,new THREE.CylinderGeometry(.036,.036,.012,16),gold,0,.045,.8*.314);con.rotation.x=Math.PI/2;   /* đồng xu trang trí trước dải mũ */
    /* thắt lưng da: dải + hai đường chỉ, khóa vàng to ở giữa bụng */
    band(c.root,.20,.31,.02,leather);band(c.root,.208,.214,.026,stitch);band(c.root,.296,.302,.026,stitch);
    const zf=ZS*(R+.02)+.012,bk=grp(c.root,0,.255,zf);
    add(bk,new THREE.BoxGeometry(.16,.11,.022),gold);add(bk,new THREE.BoxGeometry(.1,.065,.026),leather);add(bk,new THREE.BoxGeometry(.012,.08,.03),gold,.0,0,.002);
    /* hàng đạn hai bên khóa */
    for(const sg of[-1,1])for(const dg of[42,66,90,114,138]){
      const a=sg*dg*Math.PI/180,x=(R+.036)*Math.sin(a),z=ZS*(R+.036)*Math.cos(a);
      const b=add(c.root,new THREE.CylinderGeometry(.016,.016,.07,10),brass,x,.255,z);b.rotation.y=a;
      add(c.root,new THREE.SphereGeometry(.016,8,6),mat(0xc07030,{metalness:.25,roughness:.45}),x,.292,z);
    }
    return{};
  }

  /* ---------- 3. NÓN LÁ + KHĂN RẰN: nón đan, quai nón hồng vòng dưới cằm; khăn rằn caro XÁM/TRẮNG quấn cổ, nút một bên + hai đuôi buông xuống ---------- */
  function nonla(c){
    const strawT=ctex(256,256,(g,w,h)=>{
      g.fillStyle='#ecdaa6';g.fillRect(0,0,w,h);
      g.strokeStyle='rgba(150,108,40,.35)';g.lineWidth=2;for(let y=0;y<h;y+=9){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}   /* vòng tre */
      g.strokeStyle='rgba(255,246,210,.55)';g.lineWidth=1;for(let x=0;x<w;x+=3){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}   /* sợi lá */
    },1,1);
    const straw=mat(0xffffff,{map:strawT,roughness:1}),bamboo=mat(0xc9a95c,{roughness:.8}),silk=mat(0xe0457b,{roughness:.45}),
          chk=n=>ctex(64,64,(g,w,h)=>{g.fillStyle='#f4f3ee';g.fillRect(0,0,w,h);g.fillStyle='#8c9097';g.fillRect(0,0,w/2,h/2);g.fillRect(w/2,h/2,w/2,h/2);
            g.fillStyle='rgba(50,54,60,.7)';g.fillRect(0,h/2-1,w,2);g.fillRect(w/2-1,0,2,h);g.fillRect(0,0,w,2);g.fillRect(0,0,2,h);},n[0],n[1]);
    const h=hatG(c.root,.80,-.10),pts=[];
    for(let i=0;i<=14;i++){const t=i/14;pts.push([.64*(1-t),.40*Math.pow(t,1.05)]);}
    add(h,lathe(pts,64,.9),straw);
    const hoop=new THREE.TorusGeometry(.64,.014,8,64);hoop.rotateX(Math.PI/2);sq(hoop,.9);add(h,hoop,bamboo,0,0,0);
    const hoop2=new THREE.TorusGeometry(.42,.01,8,48);hoop2.rotateX(Math.PI/2);sq(hoop2,.9);add(h,hoop2,bamboo,0,.13,0);
    add(h,new THREE.SphereGeometry(.035,10,8),bamboo,0,.405,0);
    /* quai nón: hai dây từ vành xuống dưới cằm (y≈.445, dưới miệng), nút nơ ở giữa. Nằm TRÊN khăn (khăn ≤ y .36) nên hai thứ không giao nhau. Hai đuôi đung đưa nhẹ (update) */
    for(const sg of[-1,1])tube(c.root,[[sg*.60,.80,0],[sg*.52,.68,.03],[sg*.43,.56,.09],[sg*.34,.49,.16],[sg*.18,.455,.235],[0,.445,.262]],.012,silk,28);
    add(c.root,new THREE.SphereGeometry(.03,10,8),silk,0,.445,.268);
    const tails=[];
    for(const sg of[-1,1]){const t=grp(c.root,sg*.012,.44,.268);add(t,new THREE.BoxGeometry(.028,.13,.006),silk,0,-.065,0);t.rotation.z=sg*.18;tails.push(t);}
    /* khăn rằn: vành phồng quấn quanh thân dưới miệng (y .22–.34). Nút + hai đuôi DÁN lên mặt thân bằng `surf`, hai đuôi nằm ở hai góc khác nhau (không chồng lên nhau, hết lỗi nhấp nháy z-fight) và lớp nổi khác nhau; đầu trên của đuôi chui dưới vành khăn */
    const scarf=mat(0xffffff,{map:chk([27.5,3]),roughness:.95});
    band(c.root,.22,.34,.025,scarf,.02);
    const tail=(ang,len,w,off)=>surf(c.root,mat(0xffffff,{map:chk([1,3]),roughness:.95}),6,10,(u,v)=>onBody(.31-len*v,ang+(u-.5)*w*(1-.85*v),off));
    tail(1.10,.25,.2,.03);tail(1.42,.19,.2,.042);
    const kp=onBody(.30,1.26,.05);add(c.root,new THREE.SphereGeometry(.042,12,10),mat(0x8c9097,{roughness:.9}),kp[0],kp[1],kp[2]);
    return{update(t){for(let i=0;i<2;i++)tails[i].rotation.z=(i?1:-1)*(.18+.06*Math.sin(t*3+i));}};
  }

  /* ---------- 4. PHAO + CHÂN VỊT: phao bơi sọc đỏ/trắng quanh bụng, chân vịt vàng gắn vào chân (đung đưa theo bước đi) ---------- */
  function swim(c){
    const ring=loop(c.root,.465,.30,.30,0,.085,mat(0xffffff,{roughness:.35,metalness:.0}));
    stripes(ring,8,0xe8392f,0xf8f8f8);
    const fm=mat(0xffc400,{roughness:.55}),sh=new THREE.Shape(),W=.13;
    sh.moveTo(-.035,0);sh.lineTo(-W,.2);sh.quadraticCurveTo(-W-.02,.3,-.07,.32);sh.lineTo(.07,.32);sh.quadraticCurveTo(W+.02,.3,W,.2);sh.lineTo(.035,0);sh.lineTo(-.035,0);
    c.extras=c.extras||[];
    for(const leg of c.legs){
      const g=new THREE.ExtrudeGeometry(sh,{depth:.022,bevelEnabled:false,curveSegments:8});g.rotateX(Math.PI/2);   /* y của hình → +z (hướng mũi chân), bề dày hướng xuống */
      const f=add(leg,g,fm,0,-.328,-.04);c.extras.push(f);
    }
    return{};
  }

  /* ---------- 5. BIKINI HỒNG 2 MẢNH: quần (đai hông, nơ hai bên) + áo hai TAM GIÁC PHẲNG dán sát thân (không còn hai cục lồi), dây buộc, nơ sau lưng ---------- */
  function bikini(c){
    const dots=ctex(64,64,(g,w,h)=>{g.fillStyle='#ff7fb3';g.fillRect(0,0,w,h);g.fillStyle='#fff';for(const [x,y] of[[16,16],[48,48],[48,16],[16,48]]){g.beginPath();g.arc(x,y,6,0,TAU2);g.fill();}},26,2);
    const pink=mat(0xffffff,{map:dots,roughness:.55}),deep=mat(0xff4d94,{roughness:.5}),lace=mat(0xffd1e3,{roughness:.5}),gd=goldM();
    band(c.root,.10,.25,.022,pink,.012);   /* quần */
    band(c.root,.098,.106,.03,lace);band(c.root,.244,.252,.03,lace);
    for(const sg of[-1,1])bow(c.root,sg*(rad(.2)+.045),.21,0,1.1,deep,0);
    band(c.root,.372,.386,.024,deep);   /* dây ngang dưới ngực */
    for(const sg of[-1,1]){   /* cúp = tam giác đáy ở dưới, đỉnh hướng lên; nổi chỉ .018 nên phẳng */
      surf(c.root,deep,6,8,(u,v)=>onBody(.388+.135*v,sg*(.36+(u-.5)*.5*(1-v)),.018));
      for(const e of[0,1]){   /* viền ren hai cạnh xiên */
        const pts=[];for(let i=0;i<=8;i++){const v=i/8,u=e;pts.push(onBody(.388+.135*v,sg*(.36+(u-.5)*.5*(1-v)),.024));}
        tube(c.root,pts,.006,lace,10);
      }
    }
    bow(c.root,0,.41,-(ZS*(R+.03)+.01),1.0,deep,Math.PI/2);   /* nơ buộc sau lưng */
    return{};
  }

  /* ---------- 6. VÁY XẾP LY: váy caro đỏ/navy xòe từ eo xuống che ngọn chân, nếp gấp chạy dọc, cạp navy + nút vàng ---------- */
  function skirt(c){
    const tt=ctex(64,64,(g,w,h)=>{g.fillStyle='#a8232f';g.fillRect(0,0,w,h);g.fillStyle='rgba(22,26,66,.8)';g.fillRect(0,12,w,10);g.fillRect(12,0,10,h);
      g.fillStyle='rgba(255,255,255,.85)';g.fillRect(0,40,w,2);g.fillRect(40,0,2,h);g.fillStyle='rgba(240,200,80,.7)';g.fillRect(0,30,w,1);g.fillRect(30,0,1,h);},10,1.6);
    const cloth=mat(0xffffff,{map:tt,roughness:.85}),navy=mat(0x1c2150,{roughness:.6});
    const wy=.34,hy=-.02,rw=rad(wy)+.015,rh=.64;
    surf(c.root,cloth,96,10,(u,v)=>{
      const a=u*TAU2+Math.PI,y=wy+(hy-wy)*v,r=rw+(rh-rw)*Math.pow(v,.85)+.022*Math.cos(a*22)*v,zs=ZS+(.82-ZS)*v;   /* nếp ly mạnh dần về phía gấu, váy tròn dần; đường may nằm sau lưng */
      return[r*Math.sin(a),y,r*zs*Math.cos(a)];
    });
    band(c.root,.31,.375,.027,navy);
    add(c.root,new THREE.SphereGeometry(.02,10,8),goldM(),0,.343,ZS*(R+.03)+.012);
    return{};
  }

  /* ---------- 7. DRIP: giày thể thao đế dày (đỏ/trắng) gắn vào chân, kính đen, hai dây chuyền vàng kiểu Cuban + mề đay ---------- */
  function drip(c){
    const gd=goldM(),black=mat(0x08090c,{roughness:.2,metalness:.2}),lensM=mat(0x0b1020,{roughness:.05,metalness:.35,emissive:0x05070d});
    /* kính: hai thấu kính vuông bo góc dán lên mặt (khung đen mỏng ở ngoài, thấu kính tối bóng ở trong, vệt phản chiếu chéo), cầu mũi + gọng hai bên ôm ra sau tai.
       Lớp chồng nhau cách nhau ≥ .008 (khung .020 / kính .030 / vệt sáng .038) để không nhấp nháy. */
    const frameM=mat(0x050608,{roughness:.25,metalness:.15}),shine=new THREE.MeshBasicMaterial({color:0xcfe0ff,transparent:true,opacity:.55,depthWrite:false});
    const rsq=(a,b)=>{const k=.5,dx=a*Math.sqrt(1-b*b/2),dy=b*Math.sqrt(1-a*a/2);return[a*(1-k)+dx*k,b*(1-k)+dy*k];};   /* vuông bo góc: trộn hình vuông với hình tròn */
    for(const sg of[-1,1]){
      const lens=(hw,hh,off,cx)=>(u,v)=>{const q=rsq(2*u-1,2*v-1);return onBody(.70+q[1]*hh,sg*(.20)+q[0]*hw+(cx||0),off);};
      surf(c.root,frameM,12,8,lens(.185,.082,.020));
      surf(c.root,lensM,12,8,lens(.158,.060,.030));
      surf(c.root,shine,2,1,(u,v)=>onBody(.70+.03+(v-.5)*.03+(u-.5)*.05,sg*.20-.07+(u-.5)*.035+v*.03,.038));   /* vệt phản chiếu */
      const pts=[];for(let i=0;i<=5;i++){const a=.20+.19+.02+i*.2;pts.push(onBody(.712-i*.006,sg*a,.022));}
      tube(c.root,pts,.008,frameM,16);
    }
    tube(c.root,[onBody(.715,-.05,.03),onBody(.722,0,.036),onBody(.715,.05,.03)],.007,frameM,6);   /* cầu mũi */
    /* dây chuyền vàng: lõi ống liền ôm thân + các mắt xích (cầu dẹt dài xoay xen kẽ 90°) dày đều, chùng chữ V ở trước ngực. Mắt xích bám sát thân (nổi ≤ .035) */
    const chain=(drop,off,link,n,core)=>{
      const P=a=>onBody(.50-drop*Math.pow(Math.max(0,Math.cos(a)),3),a,off);
      const cp=[];for(let i=0;i<=72;i++)cp.push(P(i/72*TAU2));
      add(c.root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cp.map(q=>new THREE.Vector3(q[0],q[1],q[2])),true),160,core,6,true),gd);
      for(let i=0;i<n;i++){
        const a=i/n*TAU2,p=P(a),q=P(a+.01),t=new THREE.Vector3(q[0]-p[0],q[1]-p[1],q[2]-p[2]).normalize();
        const o=add(c.root,new THREE.SphereGeometry(1,10,7),gd,p[0],p[1],p[2]);o.scale.set(link*1.7,link*.95,link*.8);
        o.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),t);o.rotateOnAxis(new THREE.Vector3(1,0,0),i%2?Math.PI/2:0);
      }
    };
    chain(.15,.034,.019,46,.009);chain(.07,.026,.013,40,.007);
    const m=grp(c.root,0,.50-.15-.07,ZS*(rad(.35)+.034)+.014);   /* mề đay treo dưới đáy chữ V */
    const disc=add(m,new THREE.CylinderGeometry(.06,.06,.014,28),gd);disc.rotation.x=Math.PI/2;
    const ri=add(m,new THREE.TorusGeometry(.043,.007,8,24),mat(0xc9922a,{roughness:.4}),0,0,.009);
    add(m,new THREE.SphereGeometry(.014,8,6),mat(0xfff2c0,{emissive:0x403010}),0,0,.014);
    add(m,new THREE.TorusGeometry(.012,.004,6,10),gd,0,.07,0);
    /* giày: đế trắng dày + mũi đỏ + chóp mũi trắng + cổ giày + lưỡi gà + dây + sọc đen; gắn vào nhóm chân nên xoay theo chân */
    c.extras=c.extras||[];
    const white=mat(0xf4f4f4,{roughness:.5}),red=mat(0xd22a2a,{roughness:.45}),blk=mat(0x16161a,{roughness:.5});
    const shp=new THREE.Shape();shp.moveTo(-.05,-.07);shp.quadraticCurveTo(0,-.095,.05,-.07);shp.lineTo(.075,.08);shp.quadraticCurveTo(.1,.25,0,.285);shp.quadraticCurveTo(-.1,.25,-.075,.08);shp.lineTo(-.05,-.07);
    for(const leg of c.legs){
      const put=(g,mm,x,y,z,rx)=>{const o=add(leg,g,mm,x,y,z);if(rx)o.rotation.x=rx;c.extras.push(o);return o;};
      const sole=new THREE.ExtrudeGeometry(shp,{depth:.045,bevelEnabled:false,curveSegments:8});sole.rotateX(Math.PI/2);put(sole,white,0,-.305,0);
      const dome=(sx,sy,sz)=>{const g=new THREE.SphereGeometry(1,20,12,0,TAU2,0,Math.PI/2);g.scale(sx,sy,sz);return g;};
      put(dome(.072,.075,.17),red,0,-.305,.115);
      put(dome(.066,.07,.08),white,0,-.305,.21);
      put(new THREE.CylinderGeometry(.052,.058,.07,16),red,0,-.265,-.035);
      const rim=new THREE.TorusGeometry(.053,.01,6,16);rim.rotateX(Math.PI/2);put(rim,white,0,-.23,-.035);
      put(new THREE.BoxGeometry(.06,.07,.01),white,0,-.243,.035,-.5);
      for(const z of[.07,.105,.14])put(new THREE.BoxGeometry(.07,.008,.014),white,0,-.226,z,-.15);
      for(const sg of[-1,1])put(new THREE.BoxGeometry(.004,.035,.11),blk,sg*.072,-.275,.05);
    }
    return{};
  }

  /* ---------- 8. EM BÉ: mũ len nhiều múi màu có chong chóng quay trên đỉnh + cây kẹo mút cầm bên hông (bàn tay găng trắng) ---------- */
  function baby(c){
    const red=mat(0xe8383d),yel=mat(0xffd23f),blu=mat(0x2f80ed),grn=mat(0x34b86b),white=mat(0xf6f3ee,{roughness:.9});
    const h=hatG(c.root,.80,-.10);
    const dg=new THREE.SphereGeometry(.34,28,14,0,TAU2,0,Math.PI/2);sq(dg,.8);
    const dome=add(h,dg,mat(0xffffff,{roughness:.9}));panels(dome,[0xe8383d,0xffd23f,0x2f80ed,0xe8383d,0xffd23f,0x2f80ed]);
    const rim=new THREE.TorusGeometry(.335,.036,10,40);rim.rotateX(Math.PI/2);sq(rim,.8);add(h,rim,white,0,.012,0);
    add(h,new THREE.SphereGeometry(.045,12,10),red,0,.345,0);
    add(h,new THREE.CylinderGeometry(.012,.012,.085,10),chromeM(),0,.39,0);
    const prop=grp(h,0,.44,0);
    add(prop,new THREE.SphereGeometry(.032,12,10),yel);
    [red,yel,blu,grn].forEach((m,k)=>{const b=grp(prop,0,0,0);b.rotation.y=k*Math.PI/2;const bl=add(b,new THREE.BoxGeometry(.2,.008,.07),m,.12,0,0);bl.rotation.x=.45;});   /* cánh vặn nghiêng như cánh quạt */
    /* kẹo mút ở phía trước bên phải (không còn bàn tay): que nghiêng chếch ra trước, đầu dưới chạm hông thân; đĩa kẹo xoắn ốc 2 màu */
    const lp=grp(c.root,0,0,0);
    const P0=[.34,.18,.12],P1=[.48,.84,.12]   /* P1 = TÂM đĩa kẹo; que cùng mặt phẳng x-y với đĩa nên đâm thẳng vào tâm đĩa */,dv=[P1[0]-P0[0],P1[1]-P0[1],P1[2]-P0[2]],L=Math.hypot(dv[0],dv[1],dv[2]),d=dv.map(v=>v/L);
    const stick=add(lp,new THREE.CylinderGeometry(.014,.014,L,10),mat(0xf2f2f2,{roughness:.6}),(P0[0]+P1[0])/2,(P0[1]+P1[1])/2,(P0[2]+P1[2])/2);
    stick.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(d[0],d[1],d[2]));
    const sp=ctex(256,256,(g,w,h2)=>{   /* xoắn ốc Archimedes thật: một nét hồng r=pitch·θ/2π, bề rộng nét = nửa bước xoắn → hồng/trắng xen đều */
      const turns=3,pitch=w/2/turns;g.fillStyle='#fff';g.fillRect(0,0,w,h2);g.strokeStyle='#ff4d82';g.lineWidth=pitch/2;g.lineCap='butt';g.beginPath();
      for(let a=0;a<=(turns+.6)*TAU2;a+=.04){const r=pitch*a/TAU2-pitch/4,x=w/2+Math.cos(a)*Math.max(0,r),y=h2/2+Math.sin(a)*Math.max(0,r);if(a===0)g.moveTo(x,y);else g.lineTo(x,y);}
      g.stroke();},1,1);
    const candy=add(lp,new THREE.CylinderGeometry(.15,.15,.035,48),[mat(0xff4d82,{roughness:.35}),mat(0xffffff,{map:sp,roughness:.3}),mat(0xffffff,{map:sp,roughness:.3})],P1[0],P1[1],P1[2]);
    candy.rotation.x=Math.PI/2;
    bow(lp,P0[0]+d[0]*(L-.19),P0[1]+d[1]*(L-.19),P0[2]+d[2]*(L-.19),1.1,mat(0xff4d94),Math.PI/2);
    return{update(t){prop.rotation.y=t*14;lp.rotation.z=Math.sin(t*2.2)*.03;}};
  }

  /* ---------- 9. ĐÈN CẢNH SÁT: nón = thanh đèn hiệu (light bar) gắn nóc xe: đế nhôm đen chữ nhật + 2 chân đỡ, hai khoang kính ĐỎ (trái) / XANH (phải) hình hộp
     bo mép, khoang trắng ở giữa, dải LED bên trong, nắp chrome hai đầu. Chớp đôi luân phiên đỏ/xanh + PointLight đỏ/xanh lên bàn. Không còn hình tròn/ca rô. ---------- */
  function police(c,opt){
    const dark=mat(0x14171c,{metalness:.25,roughness:.5}),chrome=chromeM();
    const g=grp(c.root,0,.93,0);g.scale.setScalar(.6);   /* đèn nhỏ: 60% kích thước */
    add(g,new THREE.BoxGeometry(.80,.035,.30),dark,0,0,0);                       /* đế nhôm */
    for(const sg of[-1,1])add(g,new THREE.BoxGeometry(.09,.10,.17),dark,sg*.27,-.065,0);   /* hai chân đỡ chạm đầu */
    add(g,new THREE.BoxGeometry(.80,.012,.31),chrome,0,.022,0);                  /* gờ chrome quanh đế */
    const lens=(col,x,w,pulse)=>{
      const mm=mat(col,{transparent:true,opacity:.88,roughness:.12,emissive:col,emissiveIntensity:.3});
      add(g,new THREE.BoxGeometry(w,.095,.25),mm,x,.075,0);                       /* thân khoang */
      add(g,new THREE.BoxGeometry(w-.05,.03,.21),mm,x,.14,0);                     /* mặt trên thu nhỏ = vát mép */
      const led=new THREE.MeshBasicMaterial({color:col===0xff2a2a?0xffb0b0:col===0x2a5cff?0xb0c4ff:0xffffff});
      for(const z of[-.06,.06])noShadow(add(g,new THREE.BoxGeometry(w-.07,.012,.016),led,x,.08,z));   /* dải LED bên trong */
      return mm;
    };
    const redM=lens(0xff2a2a,-.26,.30),bluM=lens(0x2a5cff,.26,.30);
    const whM=lens(0xf2f6ff,0,.15);
    for(const sg of[-1,1]){add(g,new THREE.BoxGeometry(.026,.13,.27),chrome,sg*.413,.07,0);add(g,new THREE.BoxGeometry(.012,.12,.27),dark,sg*.11,.07,0);}   /* nắp hai đầu + vách ngăn */
    const gl=ctex(128,128,(x,w,h)=>{const r=x.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.3,'rgba(255,255,255,.4)');r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(0,0,w,h);},1,1);
    const spr=(col,x)=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:gl,color:col,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));s.scale.set(1.1,1.1,1.1);s.position.set(x,.11,.05);g.add(s);return s;};
    const sR=spr(0xff3030,-.26),sB=spr(0x3060ff,.26);
    const lR=new THREE.PointLight(0xff2a2a,0,3.2),lB=new THREE.PointLight(0x2a5cff,0,3.2);
    lR.position.set(-.3,.25,.1);lB.position.set(.3,.25,.1);g.add(lR);g.add(lB);
    let lightsOn=!opt||opt.lights!==false;
    const dbl=p=>(p<.07||(p>.13&&p<.2))?1:0;   /* chớp đôi: hai nhịp ngắn rồi nghỉ */
    return{
      update(t){   /* Đổi sáng MƯỢT luân phiên đỏ↔xanh, chu kỳ 2 giây (0,5 Hz, thấp xa ngưỡng nguy hiểm 3 Hz), không bật/tắt gắt, nhưng sáng rực ở đỉnh nhịp */
        const sn=Math.sin(t*Math.PI),fr=Math.pow(Math.max(0,sn),.7),fb=Math.pow(Math.max(0,-sn),.7);
        redM.emissiveIntensity=.12+1.6*fr;bluM.emissiveIntensity=.12+1.6*fb;whM.emissiveIntensity=.08+.4*Math.max(fr,fb);
        sR.material.opacity=.08+.85*fr;sB.material.opacity=.08+.85*fb;
        lR.intensity=lightsOn?.1+1.7*fr:0;lB.intensity=lightsOn?.1+1.7*fb:0;
      },
      setLights(on){lightsOn=!!on;}
    };
  }

  /* ---------- 10. PIZZA DELIVERY: chồng 4 hộp pizza bìa carton xếp lệch nhẹ trên đầu (hộp trên cùng có logo miếng pizza), lắc nhẹ theo nhịp thở ---------- */
  function pizza(c){
    const kraft=mat(0xc99a5b,{roughness:.9}),dark=mat(0xa97c42,{roughness:.9});
    const top=ctex(256,256,(g,w,h)=>{
      g.fillStyle='#d9ad6c';g.fillRect(0,0,w,h);                                              /* nắp carton */
      g.strokeStyle='rgba(120,80,30,.5)';g.lineWidth=4;g.strokeRect(10,10,w-20,h-20);g.lineWidth=1.5;g.strokeRect(18,18,w-36,h-36);
      const cx=w/2,cy=h/2,disc=(r,col)=>{g.fillStyle=col;g.beginPath();g.arc(cx,cy,r,0,TAU2);g.fill();};
      disc(98,'rgba(90,55,20,.25)');disc(94,'#c98a35');disc(88,'#e8b25a');                 /* bóng đổ, viền vỏ bánh, vỏ vàng */
      disc(76,'#d03a2a');disc(71,'#ffd66b');                                               /* sốt cà chua + phô mai */
      g.fillStyle='rgba(255,236,160,.9)';for(const [x,y,r] of[[-30,-20,14],[25,-38,12],[40,10,15],[-8,34,13],[-44,22,11],[8,-6,10]]){g.beginPath();g.arc(cx+x,cy+y,r,0,TAU2);g.fill();}   /* mảng phô mai chảy */
      for(const [x,y] of[[-34,-34],[18,-48],[48,-6],[34,38],[-14,44],[-52,10],[-2,-8]]){   /* xúc xích pepperoni */
        g.fillStyle='#a8231a';g.beginPath();g.arc(cx+x,cy+y,17,0,TAU2);g.fill();
        g.fillStyle='#c8382b';g.beginPath();g.arc(cx+x,cy+y,13,0,TAU2);g.fill();
        g.fillStyle='rgba(255,170,150,.7)';for(const [dx,dy] of[[-5,-4],[4,3],[-2,6]]){g.beginPath();g.arc(cx+x+dx,cy+y+dy,1.8,0,TAU2);g.fill();}}
      g.fillStyle='#3f9a46';for(const [x,y,a] of[[-60,-30,.6],[30,-60,2.1],[58,30,1.2],[-30,58,.2],[-62,32,2.6]]){g.save();g.translate(cx+x,cy+y);g.rotate(a);g.beginPath();g.ellipse(0,0,10,5,0,0,TAU2);g.fill();g.restore();}   /* lá húng quế */
      g.strokeStyle='rgba(150,80,20,.55)';g.lineWidth=2;for(let i=0;i<8;i++){const a=i*TAU2/8+.2;g.beginPath();g.moveTo(cx+Math.cos(a)*10,cy+Math.sin(a)*10);g.lineTo(cx+Math.cos(a)*90,cy+Math.sin(a)*90);g.stroke();}   /* đường cắt 8 miếng */
    },1,1);
    const plain=ctex(64,64,(g,w,h)=>{g.fillStyle='#d6a966';g.fillRect(0,0,w,h);g.fillStyle='rgba(120,80,30,.35)';g.fillRect(0,h-6,w,2);g.fillRect(0,h-3,w,1);},1,1);
    const g=grp(c.root,0,.93,0),boxes=[],W=.62,Hh=.075,N=4;
    const offs=[[0,0,0],[.03,.1,-.01],[-.035,-.09,.015],[.015,.06,-.01]];   /* [x, xoay y, z] mỗi hộp: xếp lệch tự nhiên */
    for(let i=0;i<N;i++){
      const b=grp(g,offs[i][0],Hh*(i+.5)+.0015*i,offs[i][2]);b.rotation.y=offs[i][1];
      const sideM=mat(0xffffff,{map:plain,roughness:.9}),topM=i===N-1?mat(0xffffff,{map:top,roughness:.85}):kraft;
      add(b,new THREE.BoxGeometry(W,Hh,W*.98),[sideM,sideM,topM,dark,sideM,sideM]);
      add(b,new THREE.BoxGeometry(W+.016,.012,W*.98+.016),dark,0,Hh/2-.012,0);                  /* mép nắp hộp, nhô ra */
      boxes.push(b);
    }
    return{update(t){g.rotation.z=Math.sin(t*2.1)*.03;g.rotation.x=Math.sin(t*1.7+1)*.02;boxes.forEach((b,i)=>{b.position.x=offs[i][0]+Math.sin(t*2.1+i*.5)*.004*i;});}};
  }

  /* ---------- 11. GHUTRA + AGAL (khăn đội đầu nam vùng Vịnh/Ả Rập): mũ trắng (taqiyah) lộ một dải ở trán; khăn caro đỏ/trắng gồm (1) chóp phồng trùm đỉnh đầu, ngửa nhẹ ra sau
     để hở dải trán, mép gọn; (2) hai vạt rủ hai bên má xuống vai + ra sau lưng, có nếp gấp dọc, xòe dần ra phía dưới (chừa mặt + ngực); (3) agal = MỘT vòng dây đen mảnh.
     Vạt = mặt lưới `surf` dán trên thân (y .38–.80); chóp = nửa cầu ép z nằm trên y .79 nên hai phần chồng lên nhau ở mép viền, không z-fight. ---------- */
  function ghutra(c){
    const mk=(rx,ry)=>ctex(64,64,(g,w,h)=>{   /* ca rô kiểu ghutra thật: ô đỏ/trắng xen kẽ 8×8, mỗi ô có chấm ngược màu (houndstooth) → xa nhìn ra đỏ-trắng mịn, không phải giấy kẻ ô */
      g.fillStyle='#f8f4ee';g.fillRect(0,0,w,h);
      for(let j=0;j<8;j++)for(let i=0;i<8;i++){
        const red=(i+j)%2===0,x=i*8,y=j*8;
        if(red){g.fillStyle='#d4363f';g.fillRect(x,y,8,8);g.fillStyle='#f8f4ee';g.fillRect(x+3,y+3,2,2);g.fillRect(x+1,y+1,1,1);g.fillRect(x+6,y+6,1,1);}
        else{g.fillStyle='#d4363f';g.fillRect(x+3,y+3,2,2);g.fillStyle='rgba(212,54,63,.35)';g.fillRect(x+1,y+6,1,1);g.fillRect(x+6,y+1,1,1);}
      }
    },rx,ry);
    const clothD=mat(0xffffff,{map:mk(18,5),roughness:.92}),clothS=mat(0xffffff,{map:mk(16,4),roughness:.92}),redM=mat(0xc9252d,{roughness:.85}),cap=mat(0xf4f2ee,{roughness:.85}),agalM=mat(0x0e0e11,{roughness:.5});
    const y0=.38,y1=.80;
    const t=y=>(y1-y)/(y1-y0);                                                         /* 0 ở cổ → 1 ở gấu */
    const a0=y=>.92+.3*t(y)*t(y);                                                      /* mép mặt: càng xuống càng mở ra */
    const off=y=>.036+.06*Math.pow(t(y),1.5);                                          /* xòe dần */
    band(c.root,.775,.90,.016,cap);                                                    /* mũ trắng: lộ ra ở dải trán dưới mép chóp */
    surf(c.root,clothS,80,40,(u,v)=>{const y=y0+(y1-y0)*v,a=a0(y),ang=a+u*(Math.PI*2-2*a),k=t(y);
      return onBody(y,ang,off(y)+.014*k*Math.sin(ang*7));});                          /* nếp gấp dọc, sâu dần về gấu */
    const h=hatG(c.root,.78,-.18);
    const dg=new THREE.SphereGeometry(.365,48,24,0,TAU2,0,Math.PI/2);dg.scale(1,.92,.8);add(h,dg,clothD);
    {const y=.075,rr=Math.sqrt(.365*.365-y*y)+.012;loop(h,rr,rr*.8,y,0,.017,agalM);}   /* agal: MỘT vòng dây đen mảnh gác quanh chóp khăn */
    return{};
  }

  const MAKE={santa,cowboy,nonla,swim,bikini,skirt,drip,baby,police,pizza,ghutra};
  return{
    list:LIST,
    apply(id,p,opt){
      const def=LIST.find(s=>s.id===id);if(!def)return null;
      const root=new THREE.Group();root.name='skin:'+id;p.m.add(root);
      const c={root,m:p.m,legs:p.legs||[],extras:[]};
      const r=MAKE[id](c,opt)||{};
      if(def.hat)for(const e of(p.ears||[]))e.visible=false;   /* mũ phủ lên tai */
      root.traverse(o=>{if(o.isMesh&&!o.userData.noShadow)o.castShadow=true;});
      for(const o of c.extras)o.castShadow=true;
      return{
        id,def,animated:!!r.update,update:r.update||(()=>{}),setLights:r.setLights||(()=>{}),
        dispose(){
          if(root.parent)root.parent.remove(root);
          for(const o of c.extras)if(o.parent)o.parent.remove(o);
          for(const e of(p.ears||[]))e.visible=true;
          const kill=o=>{if(o.geometry)o.geometry.dispose();for(const m of[].concat(o.material||[])){if(m.map)m.map.dispose();m.dispose();}};
          root.traverse(kill);for(const o of c.extras)kill(o);
        }
      };
    }
  };
})();
if(typeof module!=='undefined')module.exports=PawnSkins;
