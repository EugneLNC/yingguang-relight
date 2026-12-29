/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
function refineFace(rgba,w,h,face){
  // Only the eye line and nose anchor are adjusted. All landmarks use
  // normalized, unrotated image coordinates, with +y going down the image.
  const cx=face.x*w, cy=face.y*h, d=(face.rx*w/1.06+face.ry*h/1.43)/2;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const neutral={...face,roll:0,nx:face.x,ny:clamp(face.y+.285*face.ry,0,1)};
  if(!(d>8)||face.confidence<.18||w<4||h<4)return neutral;
  const luma=i=>.27*rgba[i]+.62*rgba[i+1]+.11*rgba[i+2];
  function L(x,y){
    x=clamp(x-.5,0,w-1.00001);y=clamp(y-.5,0,h-1.00001);
    const i=4*((x|0)+(y|0)*w),j=i+4*w;
    x-=(x|0);y-=(y|0);
    return (1-y)*((1-x)*luma(i)+x*luma(i+4))+y*((1-x)*luma(j)+x*luma(j+4));
  }
  // Relative pupil contrast with a prior from the initial face search.
  function eye(sign){
    let best=-1e9, px=0,py=0;const candidates=[];
    const ex=cx+sign*.5*d,ey=cy-.22*d;
    for(let i=-8;i<=8;i++)for(let j=-10;j<=10;j++){
      const x=ex+i*.025*d,y=ey+j*.024*d;
      const P=(u,v)=>L(x+d*u,y+d*v);
      const center=(2*P(0,0)+P(-.045,0)+P(.045,0)+P(0,-.04)+P(0,.04))/6;
      const flank1=Math.min(P(-.155,0),center+65),flank2=Math.min(P(.155,0),center+65);
      const top=.5*(P(-.03,-.13)+P(.03,-.13)),bottom=.5*(P(-.03,.135)+P(.03,.135));
      const val=(.22*top+.31*bottom+.25*(flank1+flank2)+.17*Math.min(top,bottom)-1.2*center)-
          .12*Math.abs(flank1-flank2)-.19*i*i-.11*j*j;
      if(val>best)best=val; candidates.push([x,y,val]);
    }
    let total=0;for(const [x,y,v] of candidates){const t=Math.exp((v-best)/6);total+=t;px+=t*x;py+=t*y}return [px/total,py/total,best]
  }
  const [lx,ly,ls]=eye(-1),[rx,ry,rs]=eye(1);
  let dx=rx-lx,dy=ry-ly;
  if(Math.min(ls,rs)<-3||dx<.69*d||dx>1.32*d||Math.abs(dy)>.48*d)return neutral;
  const roll=Math.atan2(dy,dx)*180/Math.PI;
  const X=(lx+rx)/2,Y=(ly+ry)/2;
  const len=Math.hypot(dx,dy);
  const scale=(d+len)*.5/len;dx*=scale;dy*=scale;
  const P=(u,v)=>L(X+u*dx-v*dy,Y+v*dx+u*dy);
  // Probe local brightness of the ridge and tip, plus bilateral shadows
  // below the tip and the inward edges of the alae. Limit offsets for
  // occluded faces and unusually bright specular points.
  let best=-Infinity,bu=0,bv=.62;
  for(let j=-11;j<=11;j++)for(let i=-16;i<=16;i++){
    const u=i*.015,v=.62+j*.015;
    const tip=(2*P(u,v)+P(u-.042,v)+P(u+.042,v)+P(u,v-.043)+P(u,v+.043))/6;
    const mid=.5*(P(u*.83,v-.13)+P(u*.68,v-.25));
    const sides=.5*(P(u-.128,v-.11)+P(u+.128,v-.11));
    const below=.5*(P(u-.035,v+.136)+P(u+.035,v+.136));
    let nost=0;
    for(const s of [-1,1]){
      let peak=-1e6;
      for(const t of [.105,.134,.16]){
        const a=u+s*t, b=v+.12;
        let m=.5*(P(a,b)+P(a+s*.024,b));
        peak=Math.max(peak,.5*(P(a,b-.083)+P(a,b+.085))-m);
      }
      nost+=peak;
    }
    const val=.72*(tip-below)+.45*(mid-sides)+.39*nost+.3*(tip-mid)
       -.06*i*i-.082*j*j;
    if(val>best){best=val;bu=u;bv=v}
  }
  if(best<7){bu*=.32;bv=.62+(bv-.62)*.32}
  const nx=clamp((X+bu*dx-bv*dy)/w,0,1),ny=clamp((Y+bv*dx+bu*dy)/h,0,1);
  return {...face,roll,nx,ny};
}
