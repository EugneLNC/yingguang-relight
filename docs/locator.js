/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
function locatePortrait(rgba,w,h) {
  // Coarse, local-only portrait locator. Match an eye pair and nose bridge
  // across scales/roll, then verify cheeks, mouth and surrounding contrast.
  const n=w*h, pitch=w+1, N=pitch*(h+1), sat=()=>new Float32Array(N);
  const luma=sat(), warm=sat(), lip=sat(), texture=sat();
  const clamp=x=>x<0?0:x>1?1:x;
  let chroma=0;
  for(let y=0;y<h;y++) {
    let L=0, S=0, P=0, T=0;
    for(let x=0;x<w;x++) {
      const i=(y*w+x)*4, j=(y+1)*pitch+x+1;
      const r=rgba[i], g=rgba[i+1], b=rgba[i+2], v=(r+2*g+b)/4;
      const dr=r-g, db=b-g;
      chroma+=Math.abs(dr)+Math.abs(db);
      L+=v;
      S+=clamp((dr+6)/20)*clamp((r-b+10)/22)*clamp((v-10)/26)*
        clamp((v*.74+45-dr)/45)*clamp((100+db)/42);
      P+=dr+db*.62;
      T+=x&&y?(Math.abs(rgba[i-3]-g)+Math.abs(rgba[i-4*w+1]-g))*.5:0;
      luma[j]=luma[j-pitch]+L; warm[j]=warm[j-pitch]+S;
      lip[j]=lip[j-pitch]+P; texture[j]=texture[j-pitch]+T;
    }
  }
  const mono=chroma/n<7;
  const avg=(A,x,y,r)=>{
    const a=Math.max(0,Math.floor(x)-r), b=Math.min(w,Math.floor(x)+r+1);
    const c=Math.max(0,Math.floor(y)-r)*pitch, e=Math.min(h,Math.floor(y)+r+1)*pitch;
    return b>a&&e>c ? (A[a+c]+A[b+e]-A[b+c]-A[a+e])*pitch/((b-a)*(e-c)):0;
  };
  let best=-Infinity, pick;
  const candidates=[];
  const minD=Math.max(7,Math.max(w,h)/39), maxD=Math.min(w*.55,h*.46);
  function stage(d,X,Y,roll,scale) {
    const od=d*roll, r=Math.max(1,Math.round(d*.09)), q=Math.max(1,Math.round(d*.15));
    const E1=avg(luma,X-d*.5,Y-od*.5,r), E2=avg(luma,X+d*.5,Y+od*.5,r);
    const bridge=avg(luma,X,Y,r), nose=avg(luma,X-.42*od,Y+.42*d,q);
    if((bridge+nose-E1-E2)<13 || Math.max(bridge,nose)<40)return;
    const L=(a,b,t=r,A=luma)=>avg(A,X+a*d-b*od,Y+b*d+a*od,t);
    const c1=L(-.47,.42,q), c2=L(.47,.42,q), base=.25*(bridge+nose+c1+c2);
    const norm=16+base*.255;
    const el=(.38*bridge+.62*c1-E1)/norm, er=(.38*bridge+.62*c2-E2)/norm;
    if(Math.min(el,er)<.10 || el+er<.63 || base<32)return;
    const skin=mono ? .75 : (L(0,.36,q,warm)*2+L(-.47,.45,q,warm)+L(.47,.45,q,warm)+L(0,.85,q,warm))/5;
    if(skin<.31)return;
    const eye=(s,E,c)=>{
      const upper=L(s*.5,-.18), lower=L(s*.5,.19);
      const side=.5*(L(s*.29,0)+L(s*.71,0));
      return clamp((.5*upper+.5*lower-E)/norm)+.7*clamp((side-E)/norm)+
        .65*clamp((.6*c+.4*bridge-E)/norm);
    };
    const e1=eye(-1,E1,c1), e2=eye(1,E2,c2);
    let mouth=0;
    for(const m of [.92,1.06,1.20]) {
      const oral=.5*(L(-.115,m)+L(.115,m)), chin=L(0,m+.25,q);
      const above=L(0,m-.2,r), sides=.5*(L(-.44,m)+L(.44,m));
      const red=L(0,m,q,lip)-.5*(L(-.32,.42,q,lip)+L(.32,.42,q,lip));
      const dip=(.4*chin+.3*above+.3*sides-oral)/norm;
      mouth=Math.max(mouth,clamp(red/16)*1.1+clamp(dip*2.1)+.4*clamp((chin-oral)*2/norm)-.18*Math.abs(m-1.06));
    }
    const tex=(L(-.40,.47,q,texture)+L(.40,.47,q,texture)+L(0,.46,q,texture))/3;
    const border=(clamp(Math.abs(c1-L(-1.10,.45,q))/norm)+clamp(Math.abs(c2-L(1.10,.45,q))/norm))*.5;
    const eyeskin=mono?0:clamp((skin-.5*(L(-.50,0,r,warm)+L(.50,0,r,warm)))*1.7);
    const facecenter=clamp(1-Math.abs(X/w-.5)*1.5-Math.abs(Y/h-.38)*.92);
    const s=e1+e2+.55*Math.min(e1,e2)+1.65*skin+mouth+.65*border+.48*eyeskin+
      .95*facecenter+.42*clamp((d-minD)/(maxD*.42))-.36*Math.abs(roll)-
      1.2*clamp((tex-3)/(norm*.23))-.55*clamp(Math.abs(nose-.5*(c1+c2))/norm);
    const cp={s,X,Y,d,roll};
    if(s>best){best=s;pick=cp}
    if(!scale&&s>5.8)candidates.push(cp);
  }
  for(let d=minD;d<maxD;d*=1.19) {
    const t=d*.14;
    for(let Y=.52*d;Y<h-1.27*d;Y+=t)for(let X=.81*d;X<w-.81*d;X+=t) {
      if(!mono&&avg(warm,X,Y+.5*d,Math.max(1,Math.round(.22*d)))<.23)continue;
      for(let j=-1;j<=1;j++)stage(d,X,Y,j*.225,0);
    }
  }
  candidates.sort((a,b)=>b.s-a.s);
  for(const {X,Y,d,roll} of candidates.slice(0,12)){
    for(const f of [.94,1,1.06])for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++)
      stage(d*f,X+a*d*.064,Y+b*d*.064,roll+c*.105,1);
  }
  if(!pick||best<6.45) {
    const r=Math.min(w*.18,h*.18);
    return {x:.5,y:.416,rx:r/w,ry:r*1.30/h,confidence:0};
  }
  const {X,Y,d,roll}=pick,D=d*Math.hypot(1,roll);
  return {x:(X-.22*d*roll)/w,y:(Y+.22*d)/h,rx:D*1.06/w,ry:D*1.43/h,confidence:clamp((best-6.45)/4.1)};
}
