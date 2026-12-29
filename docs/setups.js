/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
/* Relative portrait lighting presets. Camera axes: right, up, toward viewer. */
const Setups=(()=>{
// Subset of MediaPipe canonical_face_model.obj. A symmetric selection
// spanning the brows, cheeks, eyes and midface excludes irises and lips.
const anchors=[
 [10,0,8.261778,4.481535],
 [151,0,6.54539,5.027311],
 [9,0,4.885979,5.385258],
 [168,0,3.271027,5.236015],
 [6,0,2.473255,5.788627],
 [4,0,-0.46317,7.58658],
 [1,0,-1.126865,7.475604],
 [2,0,-2.089024,6.058267],
 [152,0,-9.403378,4.264492],
 [175,0,-8.765243,4.891441],
 [33,-4.445859,2.663991,3.173422],
 [263,4.445859,2.663991,3.173422],
 [133,-1.856432,2.585245,3.757904],
 [362,1.856432,2.585245,3.757904],
 [127,-7.743095,2.364999,-2.005167],
 [356,7.743095,2.364999,-2.005167],
 [234,-7.664182,0.673132,-2.435867],
 [454,7.664182,0.673132,-2.435867],
 [93,-7.542244,-1.049282,-2.431321],
 [323,7.542244,-1.049282,-2.431321],
 [116,-6.46517,0.937119,1.689873],
 [345,6.46517,0.937119,1.689873],
 [70,-5.720968,4.254584,2.830852],
 [300,5.720968,4.254584,2.830852],
 [105,-3.986562,5.109487,4.466315],
 [334,3.986562,5.109487,4.466315],
 [103,-5.133204,7.485602,2.660442],
 [332,5.133204,7.485602,2.660442],
 [107,-1.395634,5.011963,5.316032],
 [336,1.395634,5.011963,5.316032],
 [98,-1.405627,-1.714196,5.241087],
 [327,1.405627,-1.714196,5.241087],
 [50,-4.765501,-0.701554,3.534632],
 [280,4.765501,-0.701554,3.534632],
 [205,-3.832928,-1.537326,4.137731],
 [425,3.832928,-1.537326,4.137731],
 [172,-5.940524,-6.223629,-0.631468],
 [397,5.940524,-6.223629,-0.631468],
 [136,-5.085276,-7.17859,0.714711],
 [365,5.085276,-7.17859,0.714711],
 [132,-7.270895,-2.890917,-2.252455],
 [361,7.270895,-2.890917,-2.252455],
 [36,-2.844939,-0.720868,4.43313],
 [266,2.844939,-0.720868,4.43313],
 [120,-2.430178,1.131492,4.039035],
 [349,2.430178,1.131492,4.039035],
 [109,-1.891399,8.236377,4.274997],
 [338,1.891399,8.236377,4.274997],
 [46,-5.253307,3.881582,3.363159],
 [276,5.253307,3.881582,3.363159],
 [137,-7.159291,-0.81182,-0.072044],
 [366,7.159291,-0.81182,-0.072044]];
const rad=Math.PI/180, cap=(n,a,b)=>Math.max(a,Math.min(b,n));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const center=pts=>{
  const avg=[0,1,2].map(k=>pts.reduce((s,v)=>s+v[k],0)/pts.length);
  return pts.map(p=>p.map((x,j)=>x-avg[j]))
};
const ref=center(anchors.map(v=>v.slice(1)));
const norm=pts=>Math.sqrt(pts.reduce((s,p)=>s+dot(p,p),0)/pts.length);
const size=norm(ref);
function pose(p,f){
 const base={yaw:0,pitch:0,roll:0,valid:false};
 const points=p.model?.vertices;
 if(!points||points.length<468||!f?.rx||!f.ry)return base;
 const ar=(p.model.f.ry*p.h)/(p.model.f.rx*p.w);
 // Undo the renderer's artistic depth compression and eye-line alignment.
 const measured=center(anchors.map(([id])=>{
   const [x,y,z]=points[id];
   return [x,-y*ar,(z-.14)/.79]
 }));
 const span=norm(measured);
 if(!Number.isFinite(span)||span<.04)return base;
 // Orthogonal Procrustes: polar factor of the cross-covariance, yielding
 // the rigid rotation closest to all anchors in a least-squares sense.
 let R=[0,1,2].map(i=>[0,1,2].map(j=>ref.reduce((s,v,k)=>s+measured[k][i]*v[j],0)*3/(size*span*ref.length)));
 for(let step=0;step<9;step++){
   const inv=R.map((_,i)=>cross(R[(i+1)%3],R[(i+2)%3]));
   const det=dot(R[0],inv[0]);
   if(!(det>1e-6))return base;
   R=R.map((row,i)=>row.map((v,j)=>(v+inv[i][j]/det)*.5));
 }
 const err=norm(ref.map((r,i)=>R.map((a,j)=>dot(a,r)/size-measured[i][j]/span)));
 if(!Number.isFinite(err)||err>.35)return base;
 const yaw=Math.asin(cap(-R[2][0],-1,1))/rad;
 const pitch=Math.atan2(-R[2][1],R[2][2])/rad;
 const roll=(f.roll||0)-Math.atan2(R[1][0],R[0][0])/rad;
 const tip=p.model.f;
 // Manual movement of the nose handle can refine a partially obscured nose.
 const offset=(f,a)=>((a==='x'?f.nx-f.x:f.ny-f.y)/(a==='x'?f.rx:f.ry))*.5;
 const dx=offset(f,'x')-offset(tip,'x'),dy=offset(f,'y')-offset(tip,'y');
 return {valid:true,yaw:cap(yaw+cap(dx*80,-15,15),-65,65),pitch:cap(pitch-cap(dy*70,-10,10),-38,38),roll:cap(roll,-55,55),err}
}
// Sample under both eyes, away from the nose, bangs and lips. Each patch
// has equal weight, and white phone highlights cannot bias the exposure.
const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
function analyze(p,f){
 const head=pose(p,f),result={...head,balance:0,peak:0,read:false};
 if(!head.valid)return result;
 const a=f.roll*rad,co=Math.cos(a),si=Math.sin(a);
 const pairs=[[50,280],[205,425],[101,330],[36,266],[118,347],[100,329]];
 const ratios=[],high=[];
 const quantile=(s,q)=>s.sort((x,y)=>x-y)[Math.floor(q*s.length)];
 function patch(id){
   const [u,v]=p.model.vertices[id],x=2*f.rx*p.w*u,y=2*f.ry*p.h*v;
   const cx=f.x*p.w+x*co-y*si,cy=f.y*p.h+x*si+y*co;
   const r=Math.max(1,Math.round(.052*f.rx*p.w)),step=Math.max(1,Math.round(r*.4));
   const samples=[],chroma=[];
   for(let sy=-r;sy<=r;sy+=step)for(let sx=-r;sx<=r;sx+=step){
     const X=Math.round(cx+sx),Y=Math.round(cy+sy);
     if(X<0||X>=p.w||Y<0||Y>=p.h||sx*sx+sy*sy>r*r)continue;
     const n=Y*p.w+X,j=n*4,R=p.data[j],G=p.data[j+1],B=p.data[j+2];
     if(p.data[j+3]<180||Math.max(R,G,B)<18||Math.min(R,G,B)>235)continue;
     if(p.geo&&p.uv){
       const k=Math.round(p.uv[2*n])+p.geo.N*Math.round(p.uv[n*2+1]);
       if(!(p.geo.mask[k]>.54))continue
     }
     samples.push(.2126*linear[R]+.7152*linear[G]+.0722*linear[B]);
     chroma.push((R-B)/(R+G+B+1))
   }
   if(samples.length<3)return null;
   return {mid:quantile(samples,.5),high:quantile(samples,.82),color:quantile(chroma,.5)}
 }
 for(const [L,R] of pairs){
   const l=patch(L),r=patch(R);
   if(!l||!r)continue;
   // Exclude a brighter object with a sudden loss of chroma on one side.
   if((r.mid-l.mid)*(l.color-r.color)>.008&&Math.abs(r.color-l.color)>.057)continue;
   ratios.push(Math.log2((r.mid+.012)/(l.mid+.012)));
   high.push(l.high,r.high)
 }
 if(ratios.length<2||Math.abs(head.yaw)>48)return result;
 ratios.sort((a,b)=>a-b);
 const trim=ratios.length>=4?ratios.slice(1,-1):ratios;
 result.balance=cap(trim.reduce((s,t)=>s+t,0)/trim.length,-2,2);
 result.peak=quantile(high,.87);
 result.pairs=ratios.length;
 result.read=true;
 return result;
}
function polar(l,x,y,z){
 const h=Math.hypot(x,z),d=Math.hypot(h,y),q=6/Math.max(6,Math.abs(x),Math.abs(y),Math.abs(z));
 return {...l,x:x*q,y:y*q,z:z*q,dist:d*q,az:h>1e-6?Math.atan2(x,z)/rad:l.az,el:d>1e-6?Math.atan2(y,h)/rad:l.el}
}
function lamp(az,el,power,temp,soft,range,shadow=50,dist=2.85,color=null){
 const a=az*rad,e=el*rad,h=dist*Math.cos(e);
 return {az,el,power,temp,soft,range,shadow,dist,color:color||'#ffc480',custom:!!color,on:true,
         x:h*Math.sin(a),y:dist*Math.sin(e),z:h*Math.cos(a)}
}
// Rotate the whole rig, including lights below or behind the face.
// Keep pitch and roll partial to avoid under-lighting a downturned face.
function basis(p){
 if(!p?.valid)return [[1,0,0],[0,1,0],[0,0,1]];
 const a=cap(p.yaw*.90,-47,47)*rad,b=cap(p.pitch*.51,-14,14)*rad,c=cap(p.roll*.83,-33,33)*rad;
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cc=Math.cos(c),sc=Math.sin(c);
 return [[cc*ca,sc*cb-cc*sa*sb,cc*sa*cb+sc*sb],
         [-sc*ca,cc*cb+sc*sa*sb,cc*sb-sc*sa*cb],
         [-sa,-ca*sb,ca*cb]]
}
function reorient(lights,from,to,flip=false){
 const A=basis(from),B=basis(to);
 return lights.map(l=>{
   const v=[0,1,2].map(i=>A[0][i]*l.x+A[1][i]*l.y+A[2][i]*l.z);
   if(flip)v[0]*=-1;
   return polar(l,...B.map(r=>dot(r,v)))
 })
}
const roles=['主灯','补光','轮廓光'];
function standard(){
 const ls=[lamp(-42,23,79,4800,43,98),lamp(38,7,33,5900,82,96,32),lamp(120,22,128,3800,45,144,30)];
 ls.forEach((l,i)=>l.on=i===0);
 return ls
}
function make(ctx={},follow=true){
 const adapt=!!(follow&&ctx.valid), yaw=adapt?ctx.yaw:0, tilt=adapt?ctx.pitch:0;
 const imbalance=adapt?ctx.balance||0:0, contrast=Math.abs(imbalance);
 // Preserve strong original key direction for sculpting, use the darker
 // side for corrective fill. A dead band prevents flips on frontal faces.
 const toward=Math.abs(yaw)>=5?Math.sign(yaw):Math.abs(imbalance)>.23?Math.sign(imbalance):-1;
 const keySide=Math.abs(yaw)>=11?toward:contrast>.28?Math.sign(imbalance):-1;
 const dark=contrast>.15?-Math.sign(imbalance):Math.abs(yaw)>6?-toward:-1;
 const low=cap(-tilt/32,0,1),hot=adapt?cap(((ctx.peak||0)-.41)/.32,0,1):0;
 const gain=1-.33*hot;
 const pick=[
   contrast>.60?'soft':Math.abs(yaw)>13?'loop':low>.38?'soft':'butterfly',
   Math.abs(yaw)>=5?'short':low>.38?'shell':contrast>.48?'fill':'edge',
   contrast>.6?'studio':Math.abs(ctx.roll||0)>8&&adapt?'twin':low>.38?'bright':'studio'
 ];
 const list=[];
 function add(id,name,desc,emitters,exp,bg,shade,delight=28,labels=roles){
   const count=emitters.length;
   const base=standard();
   const lamps=base.map((l,i)=>emitters[i]||{...(labels[i]==='补光'?base[1]:l),on:false});
   const lights=reorient(lamps,null,adapt?ctx:null);

   if(adapt){
     // Preserve the roles of front and back emitters even for a large
     // turn. Only the active sources are power balanced.
     lights.forEach((l,i)=>{
       if(!l.on)return;
       const src=lamps[i];
       const rear=Math.abs(src.az)>92;
       const side=Math.sign(l.az)||1;
       const az=rear?side*cap(Math.abs(l.az),101,172):cap(l.az,-81,81);
       const el=src.el<0?cap(l.el,-34,-6):cap(l.el,i===0?5:-4,68);
       let factor=rear?1-.14*hot:gain;
       if(i===0&&count>1)factor*=1-.12*cap(contrast,0,1)*Math.sign(imbalance*az);
       if(count===1&&id!=='soft')factor*=1-.20*cap(Math.sign(az)*imbalance,0,1);
       if(count===1&&id==='rembrandt')factor*=1-.18*cap(contrast,0,1);
       if(count===1&&id==='top')factor*=.91;
       if(i!==0&&!rear)factor*=1+.43*cap(-Math.sign(az)*imbalance,-.7,1.2)+.09*low;
       const power=cap(Math.round(src.power*factor),5,190);
       const next=lamp(az,el,power,l.temp,l.soft,l.range,l.shadow,l.dist,l.custom?l.color:null);
       Object.assign(l,next)
     });
   }
   list.push({id,name,desc,count,labels:labels.slice(),lights,exp:Math.round(100*(exp-.085*hot))/100,bg,shade,
      delight,localShadow:id==='soft'?16:23,cast:id==='soft'?12:18,gloss:id==='soft'?10:14,
      recommend:adapt&&pick[count-1]===id})
 }
 const L=lamp,k=keySide,t=toward;
 add('soft','自然柔光','轻补暗面，保留原有光影。',
   [L(dark*(9+Math.min(13,contrast*12)),15,18+Math.round(6*low),5200,92,125,18,2.8)],.07,-.07,2,14);
 add('butterfly','蝴蝶光','前上方柔光，在鼻下留一小片阴影。',
   [L(0,35,60,5150,77,132,52,2.95)],-.06,-.13,3,22);
 add('loop','环形光','鼻影斜向嘴角，和颊影分开。',
   [L(k*30,26,63,5000,69,126,51,2.8)],-.09,-.16,3,25);
 add('side','侧光投影','斜上方来光，明暗沿脸颊渐变。',
   [L(-49,20,80,5100,57,136,65,2.9)],-.08,-.15,4,36);
 add('rembrandt','伦勃朗光','高侧光，尝试在暗侧眼下留出三角光。',
   [L(k*55,33,94,4720,55,161,67,3.0)],-.25,-.35,2,32);
 add('split','分割光','侧方主灯，强调两侧明暗分界。',
   [L(k*76,12,93,5000,44,157,74,2.86)],-.28,-.38,1,33);
 add('top','高位顶光','加强眉骨与下巴的投影。',
   [L(k*5,61,82,4970,60,155,68,3.14)],-.12,-.25,3,28);

 add('fill','主辅柔光','主灯定方向，对侧弱光补暗部。',
   [L(39*dark,24,64,5020,74,138,48),L(-48*dark,7,27,5600,92,149,16,3)],-.13,-.17,3,22);
 add('shell','贝壳光','上下两盏柔光，减轻眼窝和颌下阴影。',
   [L(0,34,55,5150,87,142,45,3.1),L(0,-29,20+Math.round(low*9),5250,95,119,12,2.9)],-.07,-.10,3,20,['上主灯','下补光','轮廓光']);
 add('short','窄面光','照亮脸转向的一侧，宽侧留暗。',
   [L(t*46,21,80,4950,62,136,57),L(-t*28,10,22,5400,87,142,14,3.1)],-.17,-.24,2,28);
 add('broad','宽面光','照亮面向镜头的较宽一侧。',
   [L(-t*48,17,72,5350,69,140,52),L(t*31,9,19,4800,87,144,17,3.1)],-.14,-.16,3,26);
 add('edge','轮廓光','正面轻补，侧后方勾亮发丝与肩部。',
   [L(t*15,12,32,5050,85,135,25,3),L(-t*109,28,158,3940,43,185,29,2.46)],-.17,-.40,4,21,['主灯','轮廓光','补光']);
 add('sunset','落日暖光','低角度暖光，另一侧勾亮发缘。',
   [L(-k*55,16,84,3500,63,148,59,3),L(k*125,20,111,3900,40,173,27)],-.16,-.29,4,28,['主灯','发灯','补光']);

 add('studio','经典三点','主灯塑形，补光提暗部，逆光勾边。',
   [L(45*k,26,72,4950,67,142,54,3.05),L(-39*k,9,26,5700,92,145,18,3.2),L(-129*k,24,118,4550,47,174,27)],-.17,-.24,3,25);
 add('bright','清透高调','主辅光降低反差，发灯轻提轮廓。',
   [L(23*k,23,49,5350,93,163,26,3.1),L(-34*k,3,33,5100,94,157,14,3.1),L(-143*k,43,93,5400,68,188,27)],.025,.035,3,20);
 add('lowkey','低调侧光','保留侧影，背光勾出暗侧轮廓。',
   [L(k*65,28,103,4700,48,125,72,3),L(-k*24,10,11,5250,85,114,10,3.3),L(-k*119,17,118,6500,45,163,23)],-.42,-.55,1,30);
 add('twin','双侧轮廓','正面轻补，两侧背光勾亮发缘。',
   [L(dark*8,16,42,5150,84,135,32,3.12),L(-112,15,148,7500,41,175,27,2.55),L(112,15,148,3750,41,175,27,2.55)],-.20,-.46,3,22,['主灯','左轮廓','右轮廓']);
 add('gel','冷暖双色','两侧冷暖光塑形，弱发灯勾边。',
   [L(-59,14,101,5100,65,137,59,2.97,'#8fcaff'),L(61,7,86,3300,62,148,45,3.03,'#ffa873'),L(127,32,74,3400,61,151,19)],-.29,-.38,3,30,['冷光','暖光','发灯']);
 add('moon','冷调月光','冷色侧光配弱补光，冷白背光勾边。',
   [L(-40,46,74,8200,68,147,61,3.14),L(41,6,12,5700,92,128,13,3.25),L(123,16,103,8650,43,177,17)],-.29,-.45,4,27);
 return list
}
return {analyze,make,pose,reorient,standard,roles,lamp};
})();
