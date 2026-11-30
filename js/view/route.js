'use strict';
/* [VIEW/ROUTE] Vẽ đường về đích ngắn nhất của từng quân (bấm F). Dữ liệu do Route.plan (js/route.js) tính; file này chỉ dựng hình:
     • đoạn thẳng nối các ô (hình trụ mảnh, tắt depthTest để không bị đá/quân che), mỗi ô một chấm + số thứ tự lượt;
     • đoạn cổng dịch chuyển vẽ bằng vòng cung chấm chấm nối hai cổng; ô đứng yên (nước/lún) hiện ký hiệu tạm dừng;
     • ô đích có vòng sáng, một hạt sáng chạy dọc đường cho dễ theo dõi hướng đi.
   Màu lấy từ biến CSS của #board (--g cho quân mình, --red cho đối thủ) nên đổi theme / biome là đổi theo (gọi lại set()).
     RouteView.set([{p,color,path,dim}]) · RouteView.clear() · RouteView.update(dt) → true nếu còn chuyển động */
const RouteView=(function(){
  let scene=null,grp=null,unit=null,ball=null,ring=null,tex={},beads=[],ptsAll=[];
  const mats={};
  const mat=(hex,o)=>{const k=hex+'|'+o;return mats[k]||(mats[k]=new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity:o,depthTest:false,depthWrite:false,toneMapped:false}));};
  const cellY=(r,c,lift)=>TOP+Stage.visualAt(r,c,true)+lift;

  /* Số lượt trên chấm tròn: nền tối, viền màu của quân. n='pause' vẽ hai gạch đứng. */
  function label(n,col){
    const k=n+'|'+col;if(tex[k])return tex[k];
    const cv=document.createElement('canvas');cv.width=cv.height=128;const g=cv.getContext('2d');
    g.beginPath();g.arc(64,64,60,0,Math.PI*2);g.fillStyle='#fff';g.fill();                 /* viền trắng ngoài cùng: tách khỏi sàn tối */
    g.beginPath();g.arc(64,64,54,0,Math.PI*2);g.fillStyle='#0b0f0c';g.fill();               /* đĩa tối */
    g.beginPath();g.arc(64,64,48,0,Math.PI*2);g.lineWidth=9;g.strokeStyle=col;g.stroke();   /* vòng màu của quân */
    g.fillStyle='#fff';
    if(n==='pause'){g.fillRect(44,38,13,52);g.fillRect(71,38,13,52);}
    else{const t=String(n);g.font='bold '+(t.length>1?58:74)+'px "JetBrains Mono",Menlo,Consolas,monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(t,64,68);}   /* số trắng: tương phản cao trên mọi biome */
    const t=new THREE.CanvasTexture(cv);if(THREE.SRGBColorSpace)t.colorSpace=THREE.SRGBColorSpace;return tex[k]=t;
  }
  /* Hai đường trùng nhau: mỗi quân đi một LÀN song song, lệch ±LANE so với tâm ô (chỉ khi cả hai cùng được vẽ). Pháp tuyến lấy theo hướng đi trung bình tại ô,
     rồi lật về cùng một phía của thế giới (nx+0,37·nz ≥ 0) để hai quân đi NGƯỢC chiều nhau vẫn nằm hai bên, không đè lên nhau. Trả [{b:[dx,dz] (ô đáp), a:[dx,dz] (ô cổng bước vào)}]. */
  const LANE=.14;
  function lanes(P,side){
    const out=P.map(()=>({b:[0,0],a:[0,0]}));if(!side)return out;
    const cellOf=e=>({r:e.r,c:e.c}),appr=e=>e.k==='portal'?{r:e.from[0],c:e.from[1]}:cellOf(e);
    const dir=(a,b)=>{const x=b.c-a.c,z=b.r-a.r,l=Math.hypot(x,z);return l?[x/l,z/l]:null;};
    const nrm=ds=>{let x=0,z=0,k=0;for(const d of ds)if(d){x+=d[0];z+=d[1];k++;}const l=Math.hypot(x,z);if(!k||l<1e-6)return[0,0];let nx=-z/l,nz=x/l;if(nx+nz*.37<0){nx=-nx;nz=-nz;}return[nx*side,nz*side];};
    const idx=[];P.forEach((e,i)=>{if(e.k!=='wait')idx.push(i);});
    idx.forEach((i,t)=>{
      const e=P[i],pv=t?P[idx[t-1]]:null,nx=t+1<idx.length?P[idx[t+1]]:null;
      if(e.k==='portal'){out[i].a=nrm([dir(cellOf(pv),appr(e))]);out[i].b=nrm([nx?dir(cellOf(e),appr(nx)):null]);}
      else out[i].b=nrm([pv?dir(cellOf(pv),cellOf(e)):null,nx?dir(cellOf(e),appr(nx)):null]);
    });
    P.forEach((e,i)=>{if(e.k==='wait'){const j=i?out[i-1].b:[0,0];out[i].b=j;}});
    return out;
  }
  /* Làn của đường thứ li trong n đường: 2 đường → ±LANE (như cũ); 3–4 đường (Rush) → dàn đều quanh tâm ô, khoảng cách hẹp hơn cho vừa ô */
  const laneSide=(li,n)=>n<2?0:n===2?(li?1:-1)*LANE:(li-(n-1)/2)*LANE*1.6;
  function init(sc){
    scene=sc;grp=new THREE.Group();grp.visible=false;scene.add(grp);
    unit=new THREE.CylinderGeometry(1,1,1,8,1,true);ball=new THREE.SphereGeometry(1,10,8);ring=new THREE.TorusGeometry(1,.14,6,28);
  }
  function seg(a,b,m,r){
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz)||1e-6,mesh=new THREE.Mesh(unit,m);
    mesh.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);mesh.scale.set(r,len,r);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx/len,dy/len,dz/len));
    mesh.renderOrder=8;grp.add(mesh);
    const u=new THREE.Mesh(unit,mat(0x05080a,.55));u.position.copy(mesh.position);u.scale.set(r*1.9,len,r*1.9);u.quaternion.copy(mesh.quaternion);u.renderOrder=7;grp.add(u);   /* viền tối dưới nét màu */
  }
  function dot(p,m,r){const s=new THREE.Mesh(ball,m);s.position.copy(p);s.scale.setScalar(r);s.renderOrder=8;grp.add(s);return s;}
  function clear(){
    if(!grp)return;
    for(const o of grp.children.slice())grp.remove(o);
    beads=[];ptsAll=[];grp.visible=false;if(scene&&typeof Stage!=='undefined')Stage.invalidate();
  }
  /* list: [{p,color:'#rrggbb',path:[{r,c,k,from?}],dim?}]. Quân đứng ở path[0]. */
  function set(list){
    if(!grp)return;
    clear();
    list.forEach((it,li)=>{
      if(!it||!it.path||!it.path.length)return;
      const col=new THREE.Color(it.color),hex=col.getHex(),lift=.07+li*.025,o=it.dim?.8:.95;
      const m=mat(hex,o),mT=mat(hex,o*.85);
      const P=it.path,OFF=lanes(P,laneSide(li,list.length));
      const V=(r,c,o)=>new THREE.Vector3(cellX(c)+o[0],cellY(r,c,lift),cellZ(r)+o[1]);
      const pts=[V(P[0].r,P[0].c,OFF[0].b)],trail=[pts[0]];
      let n=0;
      for(let i=1;i<P.length;i++){
        const e=P[i],b=V(e.r,e.c,OFF[i].b);
        if(e.k==='wait'){   /* đứng yên: ký hiệu tạm dừng nổi trên ô đó */
          const s=new THREE.Sprite(new THREE.SpriteMaterial({map:label('pause',it.color),transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
          s.position.set(b.x,b.y+.2,b.z);s.scale.setScalar(.27);s.renderOrder=9;grp.add(s);continue;
        }
        n++;
        if(e.k==='portal'){   /* bước vào cổng (e.from) rồi hiện ở cổng kia: đoạn đi bộ tới cổng, rồi vòng cung chấm chấm */
          const A=V(e.from[0],e.from[1],OFF[i].a);seg(trail[trail.length-1],A,m,.026);dot(A,m,.05);
          const steps=14,h=.55;let last=A;
          for(let t=1;t<=steps;t++){
            const u=t/steps,q=new THREE.Vector3().lerpVectors(A,b,u);q.y+=Math.sin(u*Math.PI)*h;
            if(t%2===0&&t<steps)dot(q,mT,.03);last=q;
          }
          trail.push(A,b);pts.push(A,b);
        }else{seg(trail[trail.length-1],b,m,.026);trail.push(b);pts.push(b);}
        dot(b,m,.05);
        const s=new THREE.Sprite(new THREE.SpriteMaterial({map:label(n,it.color),transparent:true,depthTest:false,depthWrite:false,toneMapped:false,opacity:1}));
        s.position.set(b.x,b.y+.19,b.z);s.scale.setScalar(.27);s.renderOrder=9;grp.add(s);
      }
      /* ô đích: vòng sáng nằm ngang */
      const end=pts[pts.length-1],rg=new THREE.Mesh(ring,mat(hex,o));rg.position.copy(end);rg.rotation.x=Math.PI/2;rg.scale.setScalar(.2);rg.renderOrder=8;grp.add(rg);
      /* hạt sáng chạy dọc đường (chỉ theo các điểm đi bộ; đoạn cổng nhảy thẳng) */
      if(pts.length<2)return;
      const bead=new THREE.Mesh(ball,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending}));
      bead.scale.setScalar(.065);bead.renderOrder=10;grp.add(bead);beads.push({m:bead,pts,t:li*.4});
    });
    grp.visible=grp.children.length>0;Stage.invalidate();
  }
  /* Hạt sáng chạy 2,2 ô/giây, lặp lại; dừng khi bị ẩn */
  function update(dt){
    if(!grp||!grp.visible||!beads.length)return false;
    for(const b of beads){
      const P=b.pts;if(P.length<2){b.m.visible=false;continue;}
      b.t+=dt*2.2;
      let tt=b.t%(P.length-1+.8),i=Math.min(Math.floor(tt),P.length-2),u=Math.min(tt-i,1);
      if(tt>P.length-1){b.m.visible=false;continue;}   /* nghỉ một nhịp ở đích */
      b.m.visible=true;b.m.position.lerpVectors(P[i],P[i+1],u);
    }
    return true;
  }
  return{init,set,clear,update,get on(){return !!grp&&grp.visible;}};
})();
