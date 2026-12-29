/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
/* MediaPipe normalized landmarks (negative z points at the viewer) ->
   posed face-width coordinates. Only the lighting surface is adjusted. */
const Mesh=(()=>{
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),sq=x=>x*x;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const surfaces=Landmarks.triangles.concat(Landmarks.fill);
const binary=(path)=>document.querySelector('script[data-asset="'+path+'"]');
const bytes=tag=>{const s=atob(tag.textContent.trim()),a=new Uint8Array(s.length);for(let j=0;j<s.length;j++)a[j]=s.charCodeAt(j);return a};
function asset(path,mime){
 const tag=binary(path);
 if(tag)return URL.createObjectURL(new Blob([bytes(tag)],{type:mime}));
 return new URL('engine/'+path,document.baseURI).href
}
let pending;
async function payload(name){
 const tag=binary(name);
 if(tag)return bytes(tag);
 const response=await fetch(asset(name));
 if(!response.ok)throw Error('Asset unavailable: '+name);
 return new Uint8Array(await response.arrayBuffer())
}
async function start(){
 // Same MediaPipe detector and face mesh weights as the bundled examples.
 // LiteRT on WASM runs even without a WebGL texture context.
 const [mp,wasm,face,marks]=await Promise.all([import(asset('runtime.js','text/javascript')),
   payload('runtime.wasm'),payload('face_detector.tflite'),payload('face_landmarks_detector.tflite')]);
 await mp.loadLiteRt('runtime.js',{binary:wasm});
 const detector=await mp.loadAndCompile(face,{accelerator:'wasm'});
 const landmarker=await mp.loadAndCompile(marks,{accelerator:'wasm'});
 const run=async (buffer,n)=>{
   const input=new mp.Tensor(buffer,[1,n,n,3]);
   let output;
   try{
     output=await (n===128?detector:landmarker).run(input);
     return output.map(t=>t.toTypedArray().slice());
   }finally{input.delete();if(output)output.forEach(t=>t.delete())}
 };
 run.mp=mp;
 return run
}
async function estimate(img,guess){
 const W=img.naturalWidth,H=img.naturalHeight;
 const run=await (pending||=start().catch(e=>{pending=null;throw e}));
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 function sample(n,cx,cy,size,angle){
   canvas.width=canvas.height=n;
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='medium';
   ctx.fillStyle='#000';ctx.fillRect(0,0,n,n);
   ctx.translate(n*.5,n*.5);ctx.scale(n/size,n/size);ctx.rotate(-angle);
   ctx.drawImage(img,-cx,-cy,W,H);
   const pixels=ctx.getImageData(0,0,n,n).data,tensor=new Float32Array(n*n*3);
   const k=n===128?1/127.5:1/255,b=n===128?-1:0;
   for(let o=0,i=0;i<pixels.length;i+=4){
     tensor[o++]=pixels[i]*k+b;tensor[o++]=pixels[i+1]*k+b;tensor[o++]=pixels[i+2]*k+b
   }
   return tensor;
 }
 async function locate(x,y,width){
   const [boxes,scores]=await run(sample(128,x,y,width,0),128),d=Blaze.decode(boxes,scores);
   if(!d)return null;
   return {x:x+(d.x-.5)*width,y:y+(d.y-.5)*width,size:d.size*width,angle:d.angle}
 }
 let face=await locate(W*.5,H*.5,Math.max(W,H));
 if(!face&&guess)face=await locate(guess.x*W,guess.y*H,guess.rx*W*5.3);
 if(!face)face=await locate(.5*W,.41*H,Math.min(W,H));
 if(!face)return null;
 if(face.size<.42*Math.max(W,H)){
    const r=await locate(face.x,face.y,face.size*2.1);
    if(r&&Math.hypot(r.x-face.x,r.y-face.y)<.44*face.size)face=r;
 }
 const {x,y,size,angle}=face,co=Math.cos(angle),si=Math.sin(angle),scans=[];
 for(const mult of [1.50,1.61,1.41]){
    const side=size*mult;
    const [raw,presence]=await run(sample(256,x,y,side,angle),256);
    if(presence[0]<0||raw.length!==1434)continue;
    const marks=Array.from({length:478},(_,i)=>{
       const u=(raw[i*3]/256-.5)*side,v=(raw[i*3+1]/256-.5)*side;
       return [(x+co*u-si*v)/W,(y+si*u+co*v)/H,raw[i*3+2]*side/(W*256)]
    });
    if(marks.every(v=>v.every(Number.isFinite)))scans.push(marks)
 }
 canvas.width=canvas.height=1;
 if(!scans.length)return null;
 const points=scans[0].map((r,i)=>r.map((_,j)=>scans.reduce((s,p)=>s+p[i][j],0)/scans.length));
 return define(points,W,H)
}

function define(points,w,h,key=''){
 const p=points.map(([x,y,z])=>[x*w,y*h,z*w]);
 const a=Math.atan2(p[473][1]-p[468][1],p[473][0]-p[468][0]),co=Math.cos(a),si=Math.sin(a);
 const local=p.map(([x,y,z])=>[co*x+si*y,-si*x+co*y,z]);
 const dim=i=>{const vals=local.slice(0,468).map(v=>v[i]);return [Math.min(...vals),Math.max(...vals)]};
 const [left,right]=dim(0),[top,bottom]=dim(1),W=(right-left)*1.027,H=(bottom-top)*1.033,cx=(left+right)*.5,cy=(bottom+top)*.5;
 if(!(W>2&&H>2&&Number.isFinite(W+H)))throw Error('geometry');
 const [ox,oy]=[0,0];
 const f={x:(cx*co-cy*si)/w,y:(cy*co+cx*si)/h,rx:W/(w*2),ry:H/(h*2),roll:a*180/Math.PI,relief:100,nx:(p[4][0]+ox)/w,ny:(p[4][1]+oy)/h,confidence:1};
 const vertices=local.map(([x,y,z])=>[(x-cx)/W,(y-cy)/H,.14-.79*z/W]);
 return {key,f,vertices};
}
function deform(model,f,w,h){
 const theta=f.roll*Math.PI/180,co=Math.cos(theta),si=Math.sin(theta),width=Math.max(1,f.rx*w*2),height=Math.max(1,f.ry*h*2),ar=clamp(height/width,.74,2.35);
 const tx=(f.nx-f.x)*w,ty=(f.ny-f.y)*h;
 const [ox,oy,oz]=model.vertices[4];
 const dx=clamp((tx*co+ty*si)/width-ox,-.23,.23),dy=clamp((ty*co-tx*si)/height-oy,-.185,.185);
 const vertices=model.vertices.map(([u,v,z])=>{
   const q=sq((u-ox)/.14)+sq((v-oy)/.15);
   const move=Math.exp(-q*.68);
   const nasal= Math.exp(-sq((u-ox)/.115)-sq((v-oy+.042)/.152));
   return [u+dx*move,(v+dy*move)*ar,z+((f.relief??100)*.01-1)*nasal*.12]
 });
 return {vertices,co,si,ar,width,height,tipU:vertices[4][0],tipV:vertices[4][1]/ar};
}
// Recover some of the orbital concavity lost to depth compression. In
// MediaPipe's canonical_face_model.obj (face width 15.48619), lower lid and
// infraorbital points sit .03554 and .02714 widths behind the brow/cheek
// chord, accounting for its lateral tilt. Respect each photo's own mesh;
// the canonical prior supplies only a bounded, low-frequency depth residual.
// All points are in the turned head frame. Apply before shading, not as
// a brightness mask, so shadow rays and surface normals remain consistent.
function restoreOrbit(g,points){
 const {N,z,du,half,ar,covered}=g;
 let peak=g.max;
 const mid=(a,b)=>points[a].map((v,j)=>(v+points[b][j])*.5);
 for(const [outer,inner,b1,b2,lid,under,c1,c2] of [
   [33,133,52,65,145,230,101,118],[263,362,282,295,374,450,330,347]
 ]){
   const a=points[outer],b=points[inner],brow=mid(b1,b2),malar=mid(c1,c2);
   const dx=b[0]-a[0],dy=malar[1]-brow[1];
   const trust=smooth(.065,.145,Math.abs(dx))*smooth(.135,.215,dy);
   if(!trust)continue;
   const slope=(b[2]-a[2])/dx;
   function behind([x,y,d]){
     const t=clamp((y-brow[1])/dy,0,1);
     return (1-t)*(brow[2]+(x-brow[0])*slope)+t*(malar[2]+(x-malar[0])*slope)-d
   }
   const deficit=.6*(.03554-behind(points[lid]))+.4*(.02714-behind(points[under]));
   const strength=trust*clamp(deficit,0,.015);
   if(strength<.00025)continue;
   const [cx,cy]=points[lid],w=clamp(Math.abs(dx)/.18,.63,1.15),h=clamp(dy/.28,.79,1.15);
   const y0=Math.max(0,Math.floor(half+(cy-.25*h)/(du*ar)));
   const y1=Math.min(N-1,Math.ceil(half+(malar[1]+.31*h)/(du*ar)));
   const x0=Math.max(0,Math.floor(half+(cx-.39*w)/du)),x1=Math.min(N-1,Math.ceil(half+(cx+.39*w)/du));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const i=y*N+x,u=(x-half)*du,v=(y-half)*du*ar;
     if(!covered[i])continue;
     const orbit=sq((u-cx)/(.121*w))+sq((v-cy)/(.082*h));
     const cheek=sq((u-malar[0])/(.139*w))+sq((v-malar[1])/(.107*h));
     z[i]+=strength*(.68*Math.exp(-cheek)-.85*Math.exp(-orbit));
     peak=Math.max(peak,z[i]);
   }
 }
 return peak;
}

function surface(p,f,blur){
 const {w,h,data,model}=p;
 const props=deform(model,f,w,h),{co,si,ar,width,height,vertices}=props;
 const N=p.quality||196,n=N*N,du=1.29/(N-1),half=(N-1)*.5;
 const alloc=()=>new Float32Array(n);
 const z=alloc(),nx=alloc(),ny=alloc(),nz=alloc(),mask=alloc(),X=alloc(),Y=alloc(),covered=alloc();
 const coords=vertices.map(([x,y,d])=>[x/du+half,y/(ar*du)+half,d]);
 // Rasterize all projected triangles with a z-buffer. The eye and inner lip
 // openings get interpolated depth only, never paint over the source image.
 for(const [i,j,k] of surfaces){
   const [x0,y0,z0]=coords[i],[x1,y1,z1]=coords[j],[x2,y2,z2]=coords[k];
   const ax=x1-x0,ay=y1-y0,bx=x2-x0,by=y2-y0,det=ax*by-ay*bx;
   if(Math.abs(det)<1e-7)continue;
   const minx=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),maxx=Math.min(N-1,Math.floor(Math.max(x0,x1,x2)));
   const miny=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),maxy=Math.min(N-1,Math.floor(Math.max(y0,y1,y2)));
   for(let y=miny;y<=maxy;y++)for(let x=minx;x<=maxx;x++){
     const u=((x-x0)*by-(y-y0)*bx)/det,v=((y-y0)*ax-(x-x0)*ay)/det;
     if(u<-.00001||v<-.00001||u+v>1.00001)continue;
     const t=y*N+x,depth=z0+u*(z1-z0)+v*(z2-z0);
     if(!covered[t]||depth>z[t])z[t]=depth;
     covered[t]=1;
   }
 }
 // Normalized convolution avoids flattening the profile near its boundary.
 const r=Math.max(1,Math.round(.011*N));
 const soften=(v,r)=>blur(blur(blur(v,N,N,r),N,N,r),N,N,r);
 const smoothZ=soften(z,r),den=soften(covered,r),edge=soften(covered,Math.max(1,Math.round(.017*N)));
 const values=new Float32Array(n*4),hair=alloc();
 let max=-1;
 for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++){
   const u=X[i]=(x-half)*du,v=Y[i]=(y-half)*du*ar;
   if(!covered[i]||den[i]<.015){z[i]=-.45;continue}
   z[i]=smoothZ[i]/den[i];max=Math.max(max,z[i]);
   const ax=f.x*w+u*width*co-v/ar*height*si,ay=f.y*h+u*width*si+v/ar*height*co;
   if(ax<0||ay<0||ax>=w||ay>=h)continue;
   let xx=clamp(ax-.5,0,w-1),yy=clamp(ay-.5,0,h-1),l=xx|0,t=yy|0;
   const j=4*(l+t*w),R=l<w-1?4:0,D=t<h-1?w*4:0;xx-=l;yy-=t;
   for(let b=0;b<4;b++){
     const o=j+b;
     values[i*4+b]=((data[o]*(1-xx)+data[o+R]*xx)*(1-yy)+(data[o+D]*(1-xx)+data[o+R+D]*xx)*yy)/255;
   }
   const a=values[4*i],b=values[4*i+1],c=values[4*i+2],luma=.28*a+.64*b+.08*c;
   const rim=smooth(.51,.99,edge[i]);
   const matte=
     (1-smooth(.65,.89,luma)*(1-smooth(.02,.11,a-c))*smooth(.13,.36,Math.abs(u)))*
     (1-(1-smooth(.07,.30,luma))*(1-smooth(-.31,-.12,v/ar))*.91);
   mask[i]=matte*rim;
 }
 max=restoreOrbit({N,z,du,half,ar,covered,max},vertices);
 for(let j=1;j<N-1;j++)for(let i=j*N+1;i<(j+1)*N-1;i++){
   if(!covered[i])continue;
   const Z=k=>covered[k]?z[k]:z[i];
   const gx=(Z(i-1)-Z(i+1))/(2*du),gy=(Z(i-N)-Z(i+N))/(2*du*ar),inv=1/Math.hypot(gx,gy,1);
   nx[i]=gx*inv;ny[i]=gy*inv;nz[i]=inv
 }
 const g={...props,N,n,z,nx,ny,nz,mask,illum:new Float32Array(n*3),map:alloc(),X,Y,max,du,half};
 g.inv=Inverse.solve(g,values);
 return g
}
// Run once per imported photo, independent of light position. Selfie Segmenter
// expects RGB/255. Its single activation channel is already a probability.
let segmentSession;
async function foreground(img){
 const run=await (pending||=start().catch(e=>{pending=null;throw e}));
 const mp=run.mp;
 const model=await (segmentSession||=payload('segment6.tflite')
   .then(bytes=>mp.loadAndCompile(bytes,{accelerator:'wasm'}))
   .catch(e=>{segmentSession=null;throw e}));
 const n=256,canvas=document.createElement('canvas');
 canvas.width=canvas.height=n;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 ctx.drawImage(img,0,0,n,n);
 const rgba=ctx.getImageData(0,0,n,n).data,rgb=new Float32Array(n*n*3);
 const infer=async (pixels,flip)=>{
   for(let i=0,k=0;i<n*n;i++){
     const j=4*(flip?i^255:i),q=pixels[j+3]/65025;
     rgb[k++]=pixels[j]*q;rgb[k++]=pixels[j+1]*q;rgb[k++]=pixels[j+2]*q
   }
   const input=new mp.Tensor(rgb,[1,n,n,3]);
   let output;
   try{
     output=await model.run(input);
     const alpha=output[0].toTypedArray().slice();
     if(alpha.length!==n*n)throw Error('Unexpected segmentation output');
     return alpha
   }finally{
     input.delete();if(output)output.forEach(t=>t.delete())
   }
 };
 // Three registered views reduce asymmetric spill from sleeves, reflections
 // and backlit hair. Partially recover the original aspect in the third view.
 const a=await infer(rgba,false),b=await infer(rgba,true);
 const w=img.naturalWidth,h=img.naturalHeight,scale=n/Math.max(w,h);
 const W=(n+w*scale)*.5,H=(n+h*scale)*.5,left=(n-W)*.5,top=(n-H)*.5;
 ctx.fillStyle='#808080';ctx.fillRect(0,0,n,n);ctx.drawImage(img,left,top,W,H);
 const c=await infer(ctx.getImageData(0,0,n,n).data,false);
 canvas.width=canvas.height=1;
 for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++,k++){
   const X=left+(x+.5)*W/n-.5,Y=top+(y+.5)*H/n-.5;
   const i=Math.min(n-2,X|0),j=Math.min(n-2,Y|0),u=X-i,v=Y-j,o=j*n+i;
   const p=a[k],q=b[k^255],r=(1-v)*(c[o]*(1-u)+c[o+1]*u)+v*(c[o+n]*(1-u)+c[o+n+1]*u);
   const s=p+q+r,mid=s-Math.min(p,q,r)-Math.max(p,q,r);
   a[k]=Math.max(0,Math.min(1,.85*mid+.05*s||0))*rgba[k*4+3]/255
 }
 return {width:n,height:n,alpha:a}
}

return {foreground,define,estimate,deform,surface,surfaces};
})();
