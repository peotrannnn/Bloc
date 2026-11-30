'use strict';
/* Smoke test logic của js/view/route.js với THREE giả (không kiểm hình; không có three.js/mạng):  node tools/routeview-test.js
   Kiểm: set() không lỗi với đường có cổng/đứng yên/đá, số vật thể hợp lý, clear() gỡ sạch, update() chạy và hạt sáng nằm trên đường, set(rỗng) ẩn nhóm. */
const fs=require('fs'),vm=require('vm'),path=require('path'),root=path.join(__dirname,'..');
let ok=0,bad=0;const ck=(c,m)=>{if(c)ok++;else{bad++;console.log('  ✗',m);}};
class V3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}copy(o){return this.set(o.x,o.y,o.z);}lerpVectors(a,b,t){return this.set(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);}}
class Obj{constructor(){this.position=new V3();this.scale={x:1,y:1,z:1,set(x,y,z){this.x=x;this.y=y;this.z=z;},setScalar(s){this.x=this.y=this.z=s;}};this.rotation={};this.quaternion={setFromUnitVectors(){},copy(){}};this.children=[];this.visible=true;}add(o){this.children.push(o);}remove(o){this.children.splice(this.children.indexOf(o),1);}}
const THREE={Group:Obj,Mesh:class extends Obj{constructor(g,m){super();this.geometry=g;this.material=m;}},Sprite:class extends Obj{constructor(m){super();this.material=m;}},
  Vector3:V3,Color:class{constructor(c){this.c=c;}getHex(){return 0x2cff6b;}},MeshBasicMaterial:class{constructor(o){Object.assign(this,o);}},SpriteMaterial:class{constructor(o){Object.assign(this,o);}},
  CylinderGeometry:class{},SphereGeometry:class{},TorusGeometry:class{},CanvasTexture:class{},AdditiveBlending:2};
const scene=new Obj(),ctx=vm.createContext({THREE,TOP:.3,cellX:c=>c-4,cellZ:r=>r-4,Stage:{visualAt:()=>0,invalidate(){}},console,
  document:{createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:(t,k)=>k==='measureText'?()=>({width:1}):()=>{},set:()=>true})})}});
vm.runInContext(fs.readFileSync(path.join(root,'js/view/route.js'),'utf8')+';this.RouteView=RouteView;',ctx,{filename:'js/view/route.js'});
const RV=ctx.RouteView;
RV.init(scene);
const P=(r,c,k,x)=>Object.assign({r,c,k},x||{});
const pth=[P(8,4,'start'),P(7,4,'walk'),P(7,3,'climb',{dh:1}),P(1,3,'portal',{from:[7,2]}),P(1,3,'wait'),P(0,3,'walk')];
RV.set([{p:0,color:"#2cff6b",path:pth},{p:1,color:'#ff5c5c',path:[P(0,4,'start')],dim:true},{p:1,color:'#ff5c5c',path:[P(0,4,'start'),P(1,4,'walk'),P(2,4,'walk')],dim:true}]);
const g=scene.children[0];
ck(RV.on,'set() hiện nhóm');ck(g.children.length>15,'có đủ vật thể ('+g.children.length+')');
ck(RV.update(.016)===true,'update() báo còn chuyển động');
for(let i=0;i<200;i++)RV.update(.05);
/* hai quân đi chung đường: hai làn phải tách nhau (cả khi đi ngược chiều) */
RV.set([{p:0,color:'#2cff6b',path:[P(8,4,'start'),P(7,4,'walk'),P(6,4,'walk')]},{p:1,color:'#ff5050',path:[P(6,4,'start'),P(7,4,'walk'),P(8,4,'walk')]}]);
{const dots=scene.children[0].children.filter(o=>o.geometry&&o.scale&&o.scale.x===.05&&o.scale.y===.05),xs=dots.map(o=>o.position.x);
 ck(new Set(xs.map(x=>x.toFixed(2))).size===2&&Math.max(...xs)-Math.min(...xs)>.2,'đường trùng nhau (ngược chiều): tách hai làn ('+xs.map(x=>x.toFixed(2)).join(',')+')');}
RV.set([{p:0,color:'#2cff6b',path:pth},{p:1,color:'#ff5c5c',path:[P(0,4,'start')],dim:true},{p:1,color:'#ff5c5c',path:[P(0,4,'start'),P(1,4,'walk'),P(2,4,'walk')],dim:true}]);
const beads=g.children.filter(o=>o.material&&o.material.blending===2);
ck(beads.length===2,'mỗi đường dài hơn 1 ô có một hạt sáng ('+beads.length+')');
ck(beads.every(b=>Number.isFinite(b.position.x+b.position.y+b.position.z)),'vị trí hạt sáng hữu hạn');
RV.clear();ck(!RV.on&&g.children.length===0,'clear() gỡ sạch');ck(RV.update(.016)===false,'update() yên khi đã ẩn');
RV.set([]);ck(!RV.on,'set(rỗng) ẩn nhóm');
console.log(bad?`routeview-test: ${bad} LỖI`:`routeview-test: đạt ${ok} kiểm tra`);process.exit(bad?1:0);
