/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
// Interactive mesh inspection. Coordinates +Y down, +Z toward the viewer.
// Orbiting the camera never alters the subject, geometry or world-space lights.
const Inspect=(()=>{
  const views=new WeakMap(),limit=(v,a,b)=>Math.max(a,Math.min(b,v));
  function state(c){if(!views.has(c))views.set(c,{yaw:0,pitch:0});return views.get(c)}
  const unit=(x,y,z)=>{const r=1/(Math.hypot(x,y,z)||1);return [x*r,y*r,z*r]};
  function render(canvas,s){
    const {vertices:V,triangles:T,lights}=s;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||!V?.length||!T?.length)return;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    const c=canvas.getContext('2d'); c.setTransform(ratio,0,0,ratio,0,0);
    const cx=w*.5,cy=h*.5,S=Math.min(w*.77,h*.585);
    const bg=c.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.69);
    bg.addColorStop(0,'#282e38');bg.addColorStop(.63,'#16191f');bg.addColorStop(1,'#0e1014');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    const spacing=Math.max(22,S*.1);
    c.fillStyle='#becce820';
    for(let x=cx%spacing;x<w;x+=spacing)for(let y=cy%spacing;y<h;y+=spacing)c.fillRect(x,y,1.4,1.4);
    c.strokeStyle='#b4c8ed20';c.lineWidth=.8;
    c.beginPath();c.moveTo(cx,cy-S*.76);c.lineTo(cx,cy+S*.76);c.moveTo(cx-S*.72,cy);c.lineTo(cx+S*.72,cy);c.stroke();
    const side=1.58*S;
    const n=Math.min(s.drag?506:1080,Math.round(side*ratio)),k=n/1.58;
    const layer=s.layer||(s.layer=document.createElement('canvas'));
    if(layer.width!==n){layer.width=n;layer.height=n;s.buf=null}
    const ctx=layer.getContext('2d');
    if(!s.buf){s.buf=ctx.createImageData(n,n);s.zbuf=new Float32Array(n*n)}
    const pixels=s.buf.data,Z=s.zbuf;pixels.fill(0);Z.fill(-100);
    const sa=Math.sin(s.yaw),ca=Math.cos(s.yaw),sb=Math.sin(s.pitch),cb=Math.cos(s.pitch);
    function rot(x,y,z){
      const u=z*ca-x*sa;
      return [ca*x+sa*z,cb*y+sb*u,cb*u-sb*y];
    }
    const lamps=(lights||[]).filter(l=>l.on&&l.power>0).map(l=>{
      const warmth=limit((5100-(l.temp||5100))/2500,-1,1);
      const rgb=l.custom?[1,3,5].map(i=>Number.parseInt(l.color.slice(i,i+2),16)/255):[1+.24*warmth,1-.08*Math.abs(warmth),1-.28*warmth];
      return [l.x,-l.y,l.z,l.power,rgb];
    });
    const normals=V.map(()=>[0,0,0]);
    for(const [i,j,l] of T){
      const p=V[i],q=V[j],r=V[l];if(!p||!q||!r)continue;
      const a=q[0]-p[0],b=q[1]-p[1],d=q[2]-p[2],e=r[0]-p[0],f=r[1]-p[1],g=r[2]-p[2];
      const [x,y,z]=unit(d*f-b*g,a*g-d*e,b*e-a*f);
      for(const idx of [i,j,l]){const m=normals[idx];m[0]+=x;m[1]+=y;m[2]+=z}
    }
    // Match triangle winding even if a caller supplied the reversed topology.
    const sign=normals.reduce((v,r)=>v+r[2],0)<0?-1:1;
    const P=V.map(([x,y,z],i)=>{
      const [u,v,t]=rot(x,y,z-.035);
      const [nx,ny,nz]=unit(...normals[i].map(a=>a*sign)),[rx,ry,rz]=rot(nx,ny,nz);
      const edge=(1-limit(rz,0,1))**3;
      const key=Math.max(0,-.38*rx-.72*ry+.56*rz);
      const sky=61+key*55-15*ry+27*edge;
      let red=sky,green=sky+9+11*edge,blue=sky+22+29*edge;
      for(const [lx,ly,lz,power,rgb] of lamps){
        const dx=lx-x,dy=ly-y,dz=lz-z,dist=Math.max(.001,Math.hypot(dx,dy,dz));
        const L=Math.max(0,(dx*nx+dy*ny+dz*nz)/dist);
        const [a,b,d]=rot(dx/dist,dy/dist,dz/dist);
        const spec=Math.pow(Math.max(0,(a*rx+b*ry+(d+1)*rz)/Math.max(.01,Math.sqrt(2+2*d))),22);
        const E=(L*1.1+.36*spec)*power*2.4/(1.1+.43*dist);
        red+=E*rgb[0];green+=E*rgb[1];blue+=E*rgb[2];
      }
      const soft=x=>x<191?x:191+64*(1-Math.exp((191-x)/64));
      return [n*.5+k*u,n*.5+k*v,t,soft(red),soft(green),soft(blue)];
    });
    const lineWidth=Math.max(.82,k/378);
    // Barycentric Z-buffer with anti-aliased topology. No invented triangles
    // across eye or lip openings. The ten iris points are plotted separately.
    for(const [i,j,l] of T){
      const A=P[i],B=P[j],C=P[l];if(!A||!B||!C)continue;
      const x=A[0],y=A[1],dx=B[0]-x,dy=B[1]-y,ex=C[0]-x,ey=C[1]-y;
      const det=dx*ey-dy*ex;if(Math.abs(det)<.0001)continue;
      const minx=Math.max(0,Math.ceil(Math.min(x,B[0],C[0]))),maxx=Math.min(n-1,Math.floor(Math.max(x,B[0],C[0])));
      const miny=Math.max(0,Math.ceil(Math.min(y,B[1],C[1]))),maxy=Math.min(n-1,Math.floor(Math.max(y,B[1],C[1])));
      const D=Math.abs(det)/lineWidth,h1=D/Math.hypot(dx-ex,dy-ey),h2=D/Math.hypot(ex,ey),h3=D/Math.hypot(dx,dy);
      const face=det*sign<0?1:.53;
      for(let Y=miny;Y<=maxy;Y++)for(let X=minx;X<=maxx;X++){
        const b=((X-x)*ey-(Y-y)*ex)/det,d=((Y-y)*dx-(X-x)*dy)/det,a=1-b-d;
        if(a<-.00001||b<-.00001||d<-.00001)continue;
        const id=Y*n+X,z=A[2]*a+B[2]*b+C[2]*d;
        if(Z[id]>z)continue;Z[id]=z;
        const wire=1-Math.min(1,Math.max(0,Math.min(h1*a,h2*b,h3*d)));
        const q=(1-.34*wire)*face,off=id*4;
        pixels[off]=(A[3]*a+B[3]*b+C[3]*d)*q+wire*7;
        pixels[off+1]=(A[4]*a+B[4]*b+C[4]*d)*q+wire*11;
        pixels[off+2]=(A[5]*a+B[5]*b+C[5]*d)*q+wire*16;
        pixels[off+3]=255;
      }
    }
    ctx.putImageData(s.buf,0,0);
    for(let i=0;i<P.length;i++){
      const [x,y,z]=P[i],isEye=i>=468;
      if(x<0||y<0||x>=n-1||y>=n-1||Z[Math.round(x)+Math.round(y)*n]>z+.018)continue;
      ctx.fillStyle=isEye?'#ffcb82ed':'#ebf6ff9a';
      ctx.beginPath();ctx.arc(x,y,lineWidth*(isEye?1.65:1),0,Math.PI*2);ctx.fill();
    }
    c.drawImage(layer,cx-side*.5,cy-side*.5,side,side);
  }
  function draw(canvas,vertices,triangles,lights){
    const s=state(canvas);Object.assign(s,{vertices,triangles,lights});render(canvas,s);
  }
  function bind(canvas){
    const s=state(canvas);if(s.bound)return;s.bound=true;
    const refresh=()=>{if(!s.pending)s.pending=requestAnimationFrame(()=>{s.pending=0;render(canvas,s)})};
    canvas.style.touchAction='none';canvas.style.cursor='grab';
    canvas.addEventListener('pointerdown',e=>{
      if(s.drag||e.button!==0)return;
      e.preventDefault();e.stopPropagation();
      s.drag={x:e.clientX,y:e.clientY,yaw:s.yaw,pitch:s.pitch,id:e.pointerId};
      canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
    });
    canvas.addEventListener('pointermove',e=>{
      const p=s.drag;if(!p||e.pointerId!==p.id)return;
      const k=3.1/Math.max(130,Math.min(canvas.clientWidth,canvas.clientHeight));
      s.yaw=limit(p.yaw+(e.clientX-p.x)*k,-1.52,1.52);
      s.pitch=limit(p.pitch+(e.clientY-p.y)*k,-1.19,1.19);
      refresh();
    });
    const end=e=>{
      if(s.drag&&s.drag.id===e.pointerId){s.drag=null;canvas.style.cursor='grab';refresh()}
    };
    for(const evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,end);
    canvas.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();s.yaw=s.pitch=0;refresh()});
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(refresh).observe(canvas);
  }
  return {draw,bind};
})();
