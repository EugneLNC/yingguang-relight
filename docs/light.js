/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
/* Reflect — a local, analytic portrait lighting renderer.
   Relative linear-light gains are estimated on a preview pyramid. The same
   gains are interpolated at export so fine detail comes from the source. */
const Light = (()=>{
const rad=Math.PI/180, unit=x=>Math.min(1,Math.max(0,x)), mix=(a,b,t)=>a+(b-a)*t;
function direction(l){
  const a=l.az*rad,e=l.el*rad;
  return [Math.sin(a)*Math.cos(e),-Math.sin(e),Math.cos(a)*Math.cos(e)];
}
function tint(l){
  if(l.custom){
    const a=[1,3,5].map(i=>parseInt(l.color.slice(i,i+2),16)/255);
    return a.map(v=>v*v*1.28);
  }
  const t=(l.temp-5200)/(l.temp<5200?3200:4800);
  return t<0?[1-.50*t,1+.24*t,Math.pow(1+.85*t,1.7)]:[1-.65*t,1-.05*t,1+.77*t];
}
function swatch(l){
  const c=tint(l),mx=Math.max(...c,1e-5);
  return 'rgb('+c.map(x=>Math.round(Math.sqrt(x/mx)*255)).join(',')+')';
}
function blur(a,w,h,r){
  let temp=new Float32Array(a.length),out=new Float32Array(a.length);
  const d=1/(2*r+1);
  for(let y=0;y<h;y++){
    let p=y*w,s=a[p]*(1+r);
    for(let i=1;i<=r;i++)s+=a[p+Math.min(w-1,i)];
    for(let x=0;x<w;x++){
      temp[p+x]=s*d;
      s+=a[p+Math.min(w-1,x+r+1)]-a[p+Math.max(0,x-r)];
    }
  }
  for(let x=0;x<w;x++){
    let s=temp[x]*(1+r);
    for(let i=1;i<=r;i++)s+=temp[x+Math.min(h-1,i)*w];
    for(let y=0;y<h;y++){
      out[y*w+x]=s*d;
      s+=temp[x+Math.min(h-1,y+r+1)*w]-temp[x+Math.max(0,y-r)*w];
    }
  }
  return out;
}
// Recover a face-aligned surface in units of face width. The geometry is a
// smooth prior anchored to the measured eye-line and nose, not a metric scan.
const sat=t=>Math.min(1,Math.max(0,t));
function smooth(a,b,x){let t=sat((x-a)/(b-a));return t*t*(3-2*t)}
function relief(p,f){
 const {w,h,data}=p, width=Math.max(1,2*f.rx*w), height=Math.max(1,2*f.ry*h);
 const ar=Math.max(.74,Math.min(2.35,height/width)),a=(f.roll||0)*rad,co=Math.cos(a),si=Math.sin(a);
 let x0=(f.nx-f.x)*w,y0=(f.ny-f.y)*h;
 let tipU=Number.isFinite(x0)?(x0*co+y0*si)/width:0;
 let tipV=Number.isFinite(y0)?(y0*co-x0*si)/height:.15;
 tipU=Math.max(-.29,Math.min(.29,tipU));tipV=Math.max(-.025,Math.min(.34,tipV));
 const reliefScale=(f.relief??100)/100;
 const N=p.quality||(w*h<80000?70:w*h<350000?112:208),n=N*N,half=(N-1)*.5,du=1.29/(N-1);
 const arr=()=>new Float32Array(n);
 const z=arr(),nx=arr(),ny=arr(),nz=arr(),mask=arr(),map=arr(),illum=new Float32Array(n*3);
 const X=arr(),Y=arr(),skin=arr(),bright=arr();
 let max=-1,avg=0,cnt=0;
 const S=(a,b)=>Math.exp(-(a*a+b*b));
 for(let j=0,i=0;j<N;j++)for(let k=0;k<N;k++,i++){
    const u=(k-half)*du,v=(j-half)*du,dx=u*width,dy=v*height;
    X[i]=u;Y[i]=v*ar;
    let ix=Math.min(w-1,Math.max(0,Math.round(f.x*w+co*dx-si*dy))),iy=Math.min(h-1,Math.max(0,Math.round(f.y*h+si*dx+co*dy)));
    const q=4*(u*u+v*v),off=(iy*w+ix)*4;
    const R=data[off],G=data[off+1],B=data[off+2],val=(R*.27+G*.6+B*.13)/255;
    bright[i]=val;
    // Bright neutral objects such as phones should not inherit the nose shadow.
    skin[i]=1-smooth(.625,.805,val)*(1-smooth(3,23,R-B))*smooth(.13,.34,Math.abs(u));
    if(Math.abs(v-.11)<.052&&Math.abs(u)<.28){avg+=val;cnt++}
    const lateral=u-tipU*(.63+.37*S(0,(v-tipV)/.2)),side=Math.abs(lateral);
    const vv=v-(tipV-.15)*.48;
    const lens=4*(u*u*(1+.56*Math.max(0,v-.12))+v*v);
    const front=.318*Math.sqrt(Math.max(.04,1-.83*lens))-.11;
    // Supraorbital ridge, orbits, glabella and cheekbones.
    const eyes=-.029*S((side-.222)/.114,(vv+.078)/.058)
          +.023*S((side-.212)/.158,(vv+.165)/.052)
          +.025*S((side-.239)/.145,(vv-.07)/.128);
    const t=v-tipV,nu=u-tipU*(.68+.32*S(0,t/.175));
    const bridge=.069*S(nu/.075,(t+.061)/.151);
    const tip=.062*S(nu/.070,t/.057);
    const ala=.024*S((Math.abs(nu)-.078)/.041,(t-.018)/.031);
    const phil=.007*S(lateral/.055,(t-.066)/.055);
    const chin=.031*S(lateral/.156,(vv-.387)/.079);
    const mouth=.014*S(lateral/.147,(vv-.276)/.038);
    z[i]=front+eyes+chin+mouth+phil+(bridge+tip+ala)*reliefScale;
    mask[i]=1-smooth(.69,1.48,lens);
    if(z[i]>max)max=z[i];
 }
 const mean=avg/Math.max(cnt,1),filtered=blur(blur(bright,N,N,Math.max(1,N/130|0)),N,N,Math.max(1,N/145|0));
 const smoothSkin=blur(skin,N,N,Math.max(1,N/110|0));
 for(let i=0;i<n;i++){
   const u=X[i],v=Y[i]/ar;
   // Raised fringe estimated relative to each subject's cheek luminance.
   const fringe=(1-smooth(-.235,-.072,v))*(1-smooth(.46,.84,filtered[i]/Math.max(.08,mean)));
   z[i]+=.046*fringe;
   mask[i]*=smoothSkin[i]*(1-.58*fringe);
   if(z[i]>max)max=z[i];
 }
 for(let j=1;j<N-1;j++)for(let k=1;k<N-1;k++){
   const i=j*N+k,gx=(z[i-1]-z[i+1])/(2*du),gy=(z[i-N]-z[i+N])/(2*du*ar);
   const inv=1/Math.sqrt(1+gx*gx+gy*gy);
   nx[i]=gx*inv;ny[i]=gy*inv;nz[i]=inv
 }
 return {N,n,z,nx,ny,nz,mask,illum,map,X,Y,max,du,ar,co,si,half,width,height,tipU,tipV};
}
// Find the angular horizon from a receiver toward one slice of a disk
// light. Slopes are measured in face widths, including the face aspect
// correction on Y. Limit the ray to the light and to the visible surface.
function horizon(g,i,dx,dy,dz,radius){
 const {N,z,ar,du,max}=g;
 const span=Math.sqrt(dx*dx+dy*dy);
 if(span<.0001||dz>span*3.0+radius)return 0;
 const slope=dz/span;
 // The slope interval subtended by the emitter grows as it goes overhead.
 const pen=Math.min(2.1,Math.sqrt(1+slope*slope)*radius/span)+.021;
 const lo=slope-pen,hi=slope+pen;
 const stepX=dx/(span*du),stepY=dy/(span*du*ar),x=i%N,y=(i/N)|0;
 const start=z[i]+.00135+.045*du;
 let limit=Math.min(span,.92);
 if(lo>.001)limit=Math.min(limit,(max-start)/lo);
 const step=Math.max(.0058,du*.92);
 let best=lo;
 // Skip the local differential patch: the cosine handles the terminator.
 for(let t=Math.max(.012,step*1.18);t<limit;t=t*1.081+step){
   const X=x+stepX*t,Y=y+stepY*t;
   if(X<0||Y<0||X>=N-1||Y>=N-1)break;
   const k=(Y|0)*N+(X|0),u=X-(X|0),v=Y-(Y|0);
   const H=mix(mix(z[k],z[k+1],u),mix(z[k+N],z[k+N+1],u),v);
   const h=(H-start)/t;
   if(h>=hi)return 1;
   if(h>best)best=h;
 }
 return smooth(lo,hi,best);
}
// Integrate across a circular source. Three chord samples keep shadows
// attached to the casting feature as the light moves; no frame jitter.
function occlusion(g,i,dx,dy,dz,distance,radius){
 const angle=radius/distance;
 const side=g.N>124?smooth(.018,.083,angle):0;
 let o=horizon(g,i,dx,dy,dz,radius);
 if(side<=0)return o;
 const b=.59*radius/Math.sqrt(dx*dx+dy*dy+.00001),x=dy*b,y=-dx*b;
 const r=radius*.79;
 return o+side*.285*(horizon(g,i,dx+x,dy+y,dz,r)+horizon(g,i,dx-x,dy-y,dz,r)-2*o);
}
function prepareFace(g,ls,gloss=0){
 const {N,n,z,X,Y,nx,ny,nz,mask,illum,map,co,si}=g;
 illum.fill(0);map.fill(0);
 const work=g.work||(g.work={direct:new Float32Array(n),loss:new Float32Array(n),specular:new Float32Array(n)});
 const {direct,loss,specular}=work;
 // Normalize light with the same support as the diffuse field.
 // Excluded samples must not darken their neighbours.
 const diffuseRadius=Math.max(2,Math.round(N*.064));
 const wideField=a=>blur(blur(blur(a,N,N,diffuseRadius),N,N,diffuseRadius),N,N,diffuseRadius);
 const support=g.support||(g.support=wideField(mask));
 let energy=0,normalizer=0;
 for(let a=0;a<ls.length;a++){
   const l=ls[a],px=l.px*co+l.py*si,py=l.py*co-l.px*si,pz=l.pz;
   direct.fill(0);specular.fill(0);loss.fill(0);
   const front=smooth(-.09,.21,l.z),rear=smooth(.01,.45,l.back);
   const tone=.2126*l.red+.7152*l.green+.0722*l.blue;
   const angular=l.radius/Math.max(.55,Math.hypot(px,py,pz)-.15);
   const strength=l.key;
   let energySum=0,weightSum=0;
   for(let i=0;i<n;i++){
     if(mask[i]<.0005)continue;
     const dx=px-X[i],dy=py-Y[i],dz=pz-z[i],d2=dx*dx+dy*dy+dz*dz,dist=Math.sqrt(d2+.000001);
     const incidence=(dx*nx[i]+dy*ny[i]+dz*nz[i])/dist;
     const soft=Math.min(.82,l.radius/(dist+.04));
     const wrap=.026+.99*soft;
     const lambert=Math.max(0,(incidence+wrap)/(1+wrap));
     const diffuse=lambert*(.85+.15*lambert);
     const q=4*(X[i]*X[i]+Y[i]*Y[i]/(g.ar*g.ar)),fall=q*l.width;
     const edge=smooth(.54,.98,q);
     const visibility=1-rear*(1-edge*.68);
     const intensity=visibility*l.base*8.32/((d2+l.area)*(1+fall*fall));
     let hit=0;
     if(front>0&&l.shadow>0&&dz>-.04){
       if(incidence<=-wrap)hit=1;
       else hit=occlusion(g,i,dx,dy,dz,dist,l.radius);
     }
     const blocked=hit*l.shadow*front;
     // Small diffuse transport through skin, and a broad, view-dependent
     // sheen. Do not add a standalone highlight or repaint the base color.
     const halfN=sat((incidence+nz[i])/Math.sqrt(Math.max(.0001,2+2*dz/dist)));
     const sheen=gloss>0&&incidence>0?gloss*.48*Math.pow(halfN,64/(1+soft*10))*smooth(0,.32,incidence)/(1+soft*3.8):0;
     const flux=intensity*diffuse*(1-.92*blocked);
     direct[i]=flux*mask[i];
     specular[i]=intensity*sheen*(1-blocked)*smooth(.35,.93,mask[i]);
     // Light missing from THIS lamp only. A second lamp can illuminate a
     // point in the key shadow. The shadow diagnostic also shows fill.
     loss[i]=tone*strength*intensity*diffuse*blocked;
     const w=mask[i]*(1-smooth(.36,.89,q));
     energySum+=w*flux;weightSum+=w;
   }
   // Split the new lighting by spatial scale, preserving the colour
   // and fine contrast of the photograph itself. The broad component
   // carries the direction, with only a small contribution from mesh
   // relief. The distance and softness set the width of the penumbra.
   const narrow=Math.max(1,Math.round(N*(.006+.064*Math.min(angular,.58))));
   const soften=a=>blur(blur(a,N,N,narrow),N,N,narrow);
   const normal=soften(direct),detailWeight=soften(mask);
   const spread=wideField(direct),glossMap=soften(specular);
   const detail=.31+.25*l.hard+.26*l.focus;
   const lost=soften(loss);
   const average=tone*energySum/Math.max(.001,weightSum);
   energy+=average;
   normalizer+=strength*average;
   for(let i=0,h=0;i<n;i++,h+=3){
     if(!mask[i])continue;
     const local=normal[i]/Math.max(detailWeight[i],.01);
     const broad=spread[i]/Math.max(support[i],.01);
     const d=local-broad;
     // Bound the effect of uncertain local normals symmetrically. A
     // steep slope on a coarse mesh otherwise resembles a painted line.
     const limit=.164+.15*broad+.14*l.hard+.31*l.focus;
     const ratio=d/limit;
     const light=broad+detail*d/Math.sqrt(1+ratio*ratio);
     const amount=strength*(light+glossMap[i]);
     illum[h]+=amount*l.red;
     illum[h+1]+=amount*l.green;
     illum[h+2]+=amount*l.blue;
     map[i]+=lost[i];
   }
 }
 // Retain the soft ambient of the original photograph. Only the
 // extra directional energy displaces ambient, and only in proportion
 // to how much light is delivered to the surface.
 const balance=(1+energy*(1-.18*smooth(.015,.32,normalizer-energy)))/(1+normalizer);
 g.room=balance;
 for(let i=0,j=0;i<n;i++,j+=3){
   const arrive=illum[j]*.2126+illum[j+1]*.7152+illum[j+2]*.0722;
   if(map[i])map[i]=sat(map[i]/(.29+map[i]+arrive));
   illum[j]*=balance;illum[j+1]*=balance;illum[j+2]*=balance;
 }
}
function sample(grid,index,S,fx,fy,stride=1){
 return mix(mix(grid[index],grid[index+stride],fx),mix(grid[index+S],grid[index+S+stride],fx),fy);
}
function base(data,w,h){
  const n=w*h,lum=new Float32Array(n);
  for(let i=0,j=0;i<n;i++,j+=4) lum[i]=(data[j]*.245+data[j+1]*.65+data[j+2]*.105)/255;
  const r=Math.max(1,Math.round(Math.min(w,h)*.009));
  const m=blur(blur(lum,w,h,r),w,h,r),b=blur(m,w,h,Math.max(2,r*4));
  const slopeX=new Float32Array(n),slopeY=new Float32Array(n);
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    let L=i-Math.min(x,r),R=i+Math.min(w-1-x,r),U=i-Math.min(y,r)*w,D=i+Math.min(h-1-y,r)*w;
    slopeX[i]=(m[L]-m[R])*.72+(b[L]-b[R])*1.45;
    slopeY[i]=(m[U]-m[D])*.72+(b[U]-b[D])*1.45;
  }
  return {w,h,n,data,lum,m,b,slopeX,slopeY,v:new Float32Array(n*10),out:new Uint8ClampedArray(n*4),gains:new Float32Array(n*3)};
}
// Smooth the recovered irradiance, never the image. Near hair or a phone,
 // normalize by visibility so a zero-valued neighbour cannot create a rim.
 function prepareGain(g){
   const {mask,N,n,inv}=g;
   const blur2=(a,r)=>blur(blur(a,N,N,r),N,N,r);
   const wide=Math.max(2,Math.round(N*.054)),narrow=Math.max(1,Math.round(N*.021));
   const field=blur2(mask,wide),fine=blur2(mask,narrow);
   const weights=new Float32Array(n),src=new Float32Array(n);
   for(let i=0;i<n;i++){
     const inside=smooth(.39,.975,field[i]);
     const border=smooth(.33,.91,fine[i]);
     weights[i]=inside*border*(.65*mask[i]+.35*fine[i]);
   }
   g.blend=weights;
   for(const tag of ['logShade','residualShade','castR','castG','castB']){
     const tone=inv[tag];
     for(let i=0;i<n;i++)src[i]=tone[i]*mask[i];
     const broad=blur2(src,wide),local=blur2(src,narrow);
     // Retain the wide left/right gradient. High-frequency corrections can
     // invert the dark line along a nostril or flatten the lower eyelids.
     const amount=tag==='logShade'?.33:tag==='residualShade'?.63:.32;
     for(let i=0;i<n;i++){
       if(!mask[i]){tone[i]=0;continue}
       const low=broad[i]/Math.max(field[i],.02);
       const mid=local[i]/Math.max(fine[i],.02);
       tone[i]=mix(low,mid,amount)+.085*(tone[i]-mid)
     }
   }
 }
// The portrait mask is computed once at import. Blur only the mask, never
// the image. A second scale describes the silhouette for side and rim light.
function portraitField(p,f){
 if(!p.matte)return null;
 const {alpha,width:W,height:H}=p.matte,{w,h}=p;
 const r=Math.max(2,Math.round(Math.min(.07*w*f.rx*2,.065*Math.min(w,h))));
 if(p.surface?.radius===r)return p.surface;
 if(!p.alpha){
   const a=new Float32Array(w*h);
   for(let y=0,i=0;y<h;y++){
     const v=Math.min(H-1.0001,Math.max(0,(y+.5)*H/h-.5)),t=v|0;
     for(let x=0;x<w;x++,i++){
       const u=Math.min(W-1.0001,Math.max(0,(x+.5)*W/w-.5)),s=u|0;
       a[i]=sat(sample(alpha,s+t*W,W,u-s,v-t));
     }
   }
   const feather=Math.max(1,Math.round(Math.max(w,h)*.00165));
   p.alpha=blur(blur(a,w,h,feather),w,h,feather);
 }
 const broad=blur(blur(p.alpha,w,h,r),w,h,r);
 return p.surface={radius:r,broad,a:p.alpha}
}
function shape(p,f,detail=p){
  const {w,h,n,v,slopeX,slopeY,m,b}=p; // Fit using the finer photo even when the live canvas is smaller.
  const source=detail===p?p:{...detail,quality:p.quality};
  const g=p.geo=p.model?Mesh.surface(source,f,blur):relief(p,f);
  if(!p.model){
    const rgba=new Float32Array(g.n*4);
    for(let i=0;i<g.n;i++){
      const x=g.X[i]*g.width,y=g.Y[i]*g.height/g.ar;
      const u=Math.min(w-1,Math.max(0,Math.floor(f.x*w+x*g.co-y*g.si)));
      const t=Math.min(h-1,Math.max(0,Math.floor(f.y*h+x*g.si+y*g.co)));
      for(let j=0;j<4;j++)rgba[4*i+j]=p.data[(u+t*w)*4+j]/255;
    }
    g.inv=Inverse.solve(g,rgba);
  }
  prepareGain(g);
  const field=portraitField(p,f);
  const uv=p.uv||(p.uv=new Float32Array(n*2));
  const ix=1/Math.max(1,w*f.rx),iy=1/Math.max(1,h*f.ry);
  const a=(f.roll||0)*rad,co=Math.cos(a),si=Math.sin(a);
  for(let y=0,i=0,k=0;y<h;y++){
    const Y=y-h*f.y;
    for(let x=0;x<w;x++,i++){
      const X=x-w*f.x;
      const u=(X*co+Y*si)*ix,t=(Y*co-X*si)*iy,q=u*u+t*t;
      // The neck and torso are broad convex surfaces, oriented in camera
      // space. Their estimated depth remains continuous at the jawline.
      if(q<1.53){uv[2*i]=g.half+u*.5/g.du;uv[2*i+1]=g.half+t*.5/g.du}
      const sx=X*ix*.5,sy=Y*ix*.5;
      const shoulder=smooth(.42,1.13,sy);
      let alpha=1/(1+.17*q*q),side=0,up=0;
      if(field){
        const {a,broad,radius:r}=field;
        alpha=sat(a[i]*.91+broad[i]*.09);
        side=broad[i-Math.min(x,r)]-broad[i+Math.min(w-1-x,r)];
        up=broad[i-w*Math.min(y,r)]-broad[i+w*Math.min(h-1-y,r)];
      }
      const head=1/(1+.112*q*q),dx=.79*u*head,dy=.54*t*head;
      const cx=mix(dx*co-dy*si,.56*sx/(1+.22*sx*sx),shoulder)
              +1.12*side+.16*slopeX[i];
      const cy=mix(dy*co+dx*si,-.18/(1+Math.abs(sy-1)),shoulder)
              +1.08*up+.16*slopeY[i];
      const inv=1/Math.sqrt(1+cx*cx+cy*cy);
      v[k++]=cx*inv;v[k++]=cy*inv;v[k++]=inv;v[k++]=q;
      v[k++]=alpha;
      v[k++]=sat(Math.max(0,.58-m[i])*.95+Math.max(0,b[i]-m[i])*.8);
      v[k++]=sat(.82*(Math.abs(side)+Math.abs(up))+.19*(1-inv));
      v[k++]=sx;v[k++]=sy;v[k++]=-.06-.16*shoulder-.12*(1-inv);
    }
  }
  return p;
}
// Relight a window of a photograph without changing the camera, foreground
// matte, exposure calculation or the units of the 3D surface. Sampling a
// portrait crop rather than the whole frame keeps the eyes and nose resolved
// during interactive drags and in the small preset previews.
function region(full,geo,x,y,width,height,limit){
  const scale=Math.min(1,limit/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale)),n=w*h;
  const data=new Uint8ClampedArray(n*4),v=new Float32Array(n*10),uv=new Float32Array(n*2);
  const gridScale=(geo.N-1)/(full.geo.N-1);
  for(let row=0,i=0;row<h;row++){
    const r=Math.min(full.h-1,Math.max(0,Math.floor(y+(row+.5)*height/h)))*full.w;
    for(let col=0;col<w;col++,i++){
      const j=r+Math.min(full.w-1,Math.max(0,Math.floor(x+(col+.5)*width/w)));
      for(let k=0;k<4;k++)data[4*i+k]=full.data[4*j+k];
      for(let k=0;k<10;k++)v[10*i+k]=full.v[10*j+k];
      uv[2*i]=full.uv[2*j]*gridScale;
      uv[2*i+1]=full.uv[2*j+1]*gridScale;
    }
  }
  return {w,h,n,v,uv,geo,data,out:new Uint8ClampedArray(n*4),gains:new Float32Array(n*3)};
}
function compile(l){
 const col=tint(l),soft=l.soft*.01,reach=.35+l.range*.0165;
 const px=l.x,py=-l.y,pz=l.z,dd=px*px+py*py+pz*pz,invD=1/Math.sqrt(dd+.000001);
 const z=pz*invD,radius=.012+1.31*soft*soft;
 const hard=1-smooth(.20,.90,soft),focus=1-smooth(.16,.50,soft);
 return {px,py,pz,z,radius,area:1.03+.55*radius*radius,width:1/(reach*reach),
  hard,focus,key:1+(1.04+.34*focus)*smooth(-.20,.40,z)*hard*(.22+.78*smooth(.12,.87,l.power*.01)),base:l.power*.0106,shadow:(l.shadow??74)*.01,
  red:col[0],green:col[1],blue:col[2],back:Math.max(0,-z)};
}
// Convert tonal gain to a channel ratio; keep the original pixel if neutral.
const toLinear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
const toSRGB=Float32Array.from({length:16385},(_,i)=>{
 const c=i/16384;return 255*(c<=.0031308?c*12.92:1.055*c**(1/2.4)-.055)
});
function ratio(c,light){
 if(!c||light===1)return 1;
 const y=toLinear[c],v=Math.max(0,light*y);
 // Retain detail only in the shoulder, keep low and middle tones linear.
 const h=v>.57&&v>y?y+(1-y)*(v-y)/(1-y+Math.max(0,v-.57)*.76+1e-7):v;
 return toSRGB[Math.min(16384,Math.round(h*16384))]/c
}
function render(p,state,debug='photo',prepared=null){
 const {n,v,data,out,gains,geo,uv}=p,ls=state.lights.filter(l=>l.on&&l.power).map(compile);
 const compensation=(state.delight??0)*.01;
 const local=sat((state.localShadow??24)*.01),cast=sat((state.cast??19)*.01);
 const skinOnly=debug==='albedo';
 if(!skinOnly&&prepared!==geo)prepareFace(geo,ls,(state.gloss??0)*.01);
 const {N,illum,map,z:depth}=geo;
 const jaw=geo.ar*.49;
 const room=skinOnly?1:geo.room??1;
 const exp=2**state.exp, bg=2**state.bg,bal=state.shade*.01;
 for(let i=0,k=0,j=0,h=0;i<n;i++,j+=4,h+=3){
    const nx=v[k++],ny=v[k++],nz=v[k++],q=v[k++],face=v[k++],sh=v[k++],rim=v[k++];
    const sx=v[k++],sy=v[k++],sz=v[k++];
    const ambient=exp*(mix(bg,1,face)+sh*face*bal*1.26);
    let r=0,g=0,b=0;
    const wrapHead=skinOnly?0:face*.33/(1+.77*q*q);
    // Same world coordinates, distance attenuation and emitter radius as
    // the facial surface. Blend radiance, not depth, across hair edges.
    for(let a=0;a<ls.length;a++){
      const l=ls[a],dx=l.px-sx,dy=l.py-sy,dz=l.pz-sz,xy=dx*dx+dy*dy;
      const d2=xy+dz*dz,dist=Math.sqrt(d2+.00001);
      const dot=(nx*dx+ny*dy+nz*dz)/dist;
      const angular=Math.min(.78,l.radius/(dist+.18)),wrap=.018+.95*angular;
      const cosine=Math.max(0,(dot+wrap)/(1+wrap));
      const fall=q*l.width*.57,source=l.base*8.32/(1+fall*fall);
      const contour=rim*l.back*sat(.34+(dx*nx+dy*ny)*1.36/dist);
      let direct=source*(cosine*(.85+.15*cosine)+1.18*contour)/(d2+l.area);
      // Soft occlusion cast by the lower head onto the neck. Project
      // the jaw from the lamp toward the neck's receiving plane. The
      // penumbra gets wider with source radius and jaw-to-neck distance.
      if(face>.015&&sy>jaw-.18&&sy<jaw+1.06&&l.py<jaw&&dz>.04){
        const gap=.035-sz;
        const f=Math.min(.76,gap/(dz+.15));
        const x=sx+dx*f,y=sy+dy*f;
        const radius=Math.sqrt(x*x*4+y*y/(jaw*jaw));
        const penumbra=.09+Math.min(.5,2*f*l.radius);
        const occluded=1-smooth(1-penumbra,1+penumbra,radius);
        const throat=smooth(jaw-.18,jaw+.025,sy)*(1-smooth(jaw+.45,jaw+1.06,sy));
        const amount=l.shadow*throat*occluded*smooth(.04,.42,dz)*smooth(0,.52,jaw-l.py);
        direct*=1-.73*amount;
        // Light reflected from shoulders and environment softens the
        // transition from the chin to the neck even under a high key.
        const refl=smooth(-.04,.42,dz)*smooth(.03,.44,jaw-l.py);
        direct+=source/(d2+l.area)*refl*throat*(.056+.13*amount);
      }
      const wall=l.pz+2.8,wall2=xy+wall*wall;
      const bounce=wall>0?.28*l.base*8.32*wall/(Math.sqrt(wall2+.01)*(wall2+2.5+l.area)*(1+.13*fall*fall)):0;
      const amount=mix(bounce,direct,face)*(1+wrapHead*(l.key*room-1));
      r+=amount*l.red;g+=amount*l.green;b+=amount*l.blue;
    }
    let obstruction=wrapHead*(1-room),inspect=0,wgt=0,recoverR=1,recoverG=1,recoverB=1;
    if(q<1.53){
      const X=uv[i*2],Y=uv[i*2+1],ix=X|0,iy=Y|0,base=iy*N+ix,t=X-ix,u=Y-iy;
      wgt=sample(geo.blend,base,N,t,u);
      if(compensation>0&&wgt>0){
        // Diffuse and cast shadow removal happen before introducing a new key.
        // All terms share the same visibility mask and master strength.
        const inv=geo.inv,k=-compensation*wgt;
        const tone=sample(inv.logShade,base,N,t,u)+(local?local*sample(inv.residualShade,base,N,t,u):0);
        if(cast){
          recoverR=Math.exp(k*(tone+cast*sample(inv.castR,base,N,t,u)));
          recoverG=Math.exp(k*(tone+cast*sample(inv.castG,base,N,t,u)));
          recoverB=Math.exp(k*(tone+cast*sample(inv.castB,base,N,t,u)))
        }else recoverR=recoverG=recoverB=Math.exp(k*tone)
      }
      const m=base*3,st=N*3;
      r=mix(r,sample(illum,m,st,t,u,3),wgt);
      g=mix(g,sample(illum,m+1,st,t,u,3),wgt);
      b=mix(b,sample(illum,m+2,st,t,u,3),wgt);
      obstruction=mix(obstruction,1-room,wgt);
      if(debug==='shadow')inspect=sample(map,base,N,t,u)*wgt;
      if(debug==='depth')inspect=sample(depth,base,N,t,u);
    }
    // Compress only the strongest near-field hotspots, using a common
    // multiplier for all channels so skin and colored lights keep their hue.
    const peak=Math.max(r,g,b);
    if(peak>1.34){
      const over=peak-1.34,weight=(1.34+over/(1+.46*over))/peak;
      r*=weight;g*=weight;b*=weight;
    }
    const indirect=ambient*(1-obstruction*(1-.58*bal));
    const cr=data[j],cg=data[j+1],cb=data[j+2];
    if(skinOnly){
      gains[h]=ratio(cr,recoverR);gains[h+1]=ratio(cg,recoverG);gains[h+2]=ratio(cb,recoverB);
    }else{
      gains[h]=ratio(cr,recoverR*(indirect+exp*r));
      gains[h+1]=ratio(cg,recoverG*(indirect+exp*g));
      gains[h+2]=ratio(cb,recoverB*(indirect+exp*b));
    }
    if(debug==='shadow'){
      const base=(cr*.25+cg*.65+cb*.10)*.72;
      out[j]=mix(base,255,inspect);out[j+1]=mix(base,114,inspect);out[j+2]=mix(base,40,inspect);
    }else if(debug==='depth'){
      const gray=255*sat((inspect+.05)/.42);
      out[j]=mix(cr*.26,gray,wgt);out[j+1]=mix(cg*.26,gray,wgt);out[j+2]=mix(cb*.26,gray,wgt);
    }else{
      out[j]=cr*gains[h];out[j+1]=cg*gains[h+1];out[j+2]=cb*gains[h+2];
    }
    out[j+3]=data[j+3];
 }
 return out;
}
function applyTile(p,src,W,totalH,offset,start=0,cols=W){
  const {w,h,gains}=p;
  for(let y=0,i=0;y<src.length/(cols*4);y++){
    let v=Math.max(0,Math.min(h-1,(offset+y+.5)*h/totalH-.5)),r=v|0,r1=Math.min(h-1,r+1),dy=v-r;
    for(let x=0;x<cols;x++,i+=4){
      const u=Math.max(0,Math.min(w-1,(start+x+.5)*w/W-.5)),t=u|0,dx=u-t;
      let p0=(r*w+t)*3,p1=(r1*w+t)*3,step=t===w-1?0:3;
      for(let c=0;c<3;c++,p0++,p1++){
        const weight=mix(mix(gains[p0],gains[p0+step],dx),mix(gains[p1],gains[p1+step],dx),dy);
        src[i+c]*=weight
      }
    }
  }
}
return {blur,base,shape,region,render,applyTile,tint,swatch,direction};
})();
