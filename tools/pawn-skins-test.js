'use strict';
/* Smoke test cho js/view/pawn-skins.js KHÔNG cần mạng/three.js: dùng THREE GIẢ (có hành vi thật cho đỉnh lathe/ống để chạy các vòng bend/stripes).
   Chỉ bắt lỗi logic của chính file (biến sai tên, vòng lặp, apply/dispose, update); KHÔNG kiểm hình dạng hay API THREE thật → cần xem tools/view-pawn-skins.html trên trình duyệt có mạng. */
const assert=require('assert');
let meshes=0;
class V{constructor(x,y,z){this.x=x||0;this.y=y||0;this.z=z||0;}set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}setScalar(s){return this.set(s,s,s);}normalize(){const l=Math.hypot(this.x,this.y,this.z)||1;this.x/=l;this.y/=l;this.z/=l;return this;}}
class Attr{constructor(n){this.count=n;this.a=new Float32Array(n*3);}getX(i){return this.a[i*3];}getY(i){return this.a[i*3+1];}getZ(i){return this.a[i*3+2];}setY(i,v){this.a[i*3+1]=v;}setZ(i,v){this.a[i*3+2]=v;}}
class Geo{constructor(){this.attributes={position:new Attr(60),uv:new Attr(60)};for(let i=0;i<60;i++){this.attributes.position.a.set([Math.cos(i)*.3,i/60,Math.sin(i)*.3],i*3);this.attributes.uv.a[i*3]=i/60;}}
  scale(){}translate(){}rotateX(){}rotateZ(){}dispose(){}setAttribute(n,a){this.attributes[n]=a;}setIndex(i){assert(i.length%3===0);}computeVertexNormals(){}}
class Obj{constructor(){this.children=[];this.parent=null;this.position=new V();this.rotation=new V();this.scale=new V(1,1,1);this.userData={};this.visible=true;this.quaternion={setFromUnitVectors(a,b){assert(isFinite(b.x+b.y+b.z),'tiếp tuyến NaN');}};}rotateOnAxis(){}
  add(o){o.parent=this;this.children.push(o);}remove(o){this.children=this.children.filter(c=>c!==o);o.parent=null;}
  traverse(f){f(this);this.children.forEach(c=>c.traverse(f));}}
class Mesh extends Obj{constructor(g,m){super();assert(g&&m,'Mesh thiếu geometry/material');this.geometry=g;this.material=m;this.isMesh=true;meshes++;}}
class Mat{constructor(o){Object.assign(this,o);}dispose(){}}
const geos=['LatheGeometry','TubeGeometry','ExtrudeGeometry','SphereGeometry','ConeGeometry','CylinderGeometry','BoxGeometry','TorusGeometry','ShapeGeometry','IcosahedronGeometry'];
global.THREE={DoubleSide:2,AdditiveBlending:2,Vector2:V,Vector3:V,Group:Obj,Mesh,Sprite:class extends Obj{constructor(m){super();this.material=m;}},
  Color:class{constructor(){this.r=this.g=this.b=1;}},BufferAttribute:class extends Attr{constructor(a){super(a.length/3);this.a=a;}},Float32BufferAttribute:class{constructor(a,n){assert(a.every(Number.isFinite),'toạ độ NaN trong surf');}},BufferGeometry:Geo,
  CatmullRomCurve3:class{},Shape:class{moveTo(){}lineTo(){}quadraticCurveTo(){}},
  MeshStandardMaterial:Mat,MeshBasicMaterial:Mat,SpriteMaterial:Mat,CanvasTexture:class{constructor(){this.repeat=new V();}dispose(){}},
  Sprite_:0,PointLight:class extends Obj{constructor(c,i,d){super();this.intensity=i;}}};
for(const n of geos)THREE[n]=class extends Geo{};
global.document={createElement:()=>({getContext:()=>new Proxy({},{get:(t,k)=>(k==='createRadialGradient'||k==='createLinearGradient')?()=>({addColorStop(){}}):()=>{}, set:()=>true})})};
const PS=require('../js/view/pawn-skins.js');
let ok=0;
for(const s of PS.list){
  const m=new Obj(),legs=[new Obj(),new Obj()],ears=[new Obj(),new Obj()];
  const before=meshes,k=PS.apply(s.id,{m,legs,ears},{lights:true});
  assert(k&&meshes>before,s.id+' phải tạo mesh');
  for(let t=0;t<5;t+=.37)k.update(t);k.setLights(false);k.update(1);
  assert.strictEqual(ears[0].visible,!s.hat,s.id+': mũ phải ẩn tai, còn lại giữ tai');
  k.dispose();
  assert.strictEqual(m.children.length,0,s.id+' dispose phải gỡ hết');
  assert(ears[0].visible&&ears[1].visible,s.id+' dispose phải trả tai');
  assert(legs.every(l=>l.children.length===0),s.id+' dispose phải gỡ phụ kiện ở chân');
  ok++;
}
assert.strictEqual(PS.apply('khong-co',{m:new Obj()}),null);
console.log('pawn-skins smoke test đạt: '+ok+'/'+PS.list.length+' skin');
