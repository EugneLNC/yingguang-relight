/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
/* Approximate intrinsic decomposition for one visible face.
   Solve once when the surface or photograph changes. The input is sRGB in
   [0,1], sampled at each cell of the face grid. logShade is natural log gain
   on *linear* luminance. Subtract it before adding the virtual lighting.
   We do not infer a pigment map from individual pixels or invert clipped data. */
const Inverse=(()=>{
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
  const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
  const sq=x=>x*x;
  function median(hist,total){
    let acc=0;
    for(let i=0;i<hist.length;i++)if((acc+=hist[i])>=total*.5)return (i+.5)/hist.length;
    return .5;
  }
  // Weighted normal equations are positive definite after diagonal damping.
  function cholesky(A,b,d){
    const L=new Float64Array(d*d),x=new Float64Array(d);
    for(let j=0;j<d;j++){
      for(let k=0;k<=j;k++){
        let t=A[j*d+k];
        for(let h=0;h<k;h++)t-=L[j*d+h]*L[k*d+h];
        L[j*d+k]=j===k?Math.sqrt(Math.max(t,1e-12)):t/L[k*d+k];
      }
      let t=b[j];
      for(let k=0;k<j;k++)t-=L[j*d+k]*x[k];
      x[j]=t/L[j*d+j];
    }
    for(let j=d-1;j>=0;j--){
      let t=x[j];
      for(let k=j+1;k<d;k++)t-=L[k*d+j]*x[k];
      x[j]=t/L[j*d+j];
    }
    return x;
  }
  // Three box passes approximate a Gaussian. Filter residual*weight and
  // weight separately so eyes, lips and missing cells do not create halos.
  function lowpass(a,N,rx,ry){
    const tmp=new Float32Array(a.length);
    function pass(src,dst,r,step,inc){
      const scale=1/(r*2+1);
      for(let j=0,o=0;j<N;j++,o+=inc){
        let sum=0;
        for(let k=0;k<r;k++)sum+=src[o+k*step];
        for(let k=0;k<N;k++){
          if(k+r<N)sum+=src[o+(k+r)*step];
          if(k>r)sum-=src[o+(k-r-1)*step];
          dst[o+k*step]=sum*scale;
        }
      }
    }
    for(let k=0;k<3;k++){pass(a,tmp,rx,1,N);pass(tmp,a,ry,N,1)}
  }
  function solve(g,values){
    const {N,n,X,Y,ar,nx,ny,nz,mask}=g,tu=g.tipU??0,tv=g.tipV??.15;
    const grid=()=>new Float32Array(n),hist=()=>new Float64Array(256);
    const logShade=grid(),residualShade=grid(),castR=grid(),castG=grid(),castB=grid(),logY=grid(),w=grid(),cr=grid(),cb=grid(),feature=grid();
    const hR=hist(),hB=hist(),hL=hist(),bin=t=>clamp(Math.floor(t*256),0,255);
    const empty={logShade,residualShade,castR,castG,castB,rms:0,confidence:0,before:0,after:0,coefficients:new Float64Array(9)};
    let total=0;
    for(let i=0;i<n;i++){
      if(!(mask[i]>.01&&nz[i]>.07))continue;
      const r=values[i*4],k=values[i*4+1],b=values[i*4+2],alpha=values[i*4+3];
      const y=.2126*linear(r)+.7152*linear(k)+.0722*linear(b);
      if(!(y>.001&&y<1.01&&alpha>.01))continue;
      const u=X[i],v=Y[i]/ar,x=Math.abs(u-.75*tu),t=v-.6*(tv-.15);
      const eye=sq((x-.214)/.165)+sq((t+.107)/.098);
      const lip=sq(x/.19)+sq((t-.278)/.066);
      const nostril=sq((x-.061)/.052)+sq((v-tv-.028)/.028);
      const f=feature[i]=ramp(.45,1.47,Math.min(eye,lip,nostril));
      const core=1-ramp(.60,.99,4*(u*u+v*v));
      const skin=alpha*mask[i]*core*ramp(.004,.023,y)*(1-ramp(.80,.985,y))*ramp(.16,.54,nz[i]);
      logY[i]=Math.log(y);
      cr[i]=(r-k)/(.12+r+k);
      cb[i]=(b-k)/(.12+b+k);
      w[i]=skin*(.002+.998*f)*(.18+.82*ramp(-.32,-.04,v));
      // Estimate chromaticity and exposure from the central cheeks for this
      // photograph, allowing for different pigmentation and white balances.
      const a=w[i]*(.01+.99*ramp(-.035,.04,t)*(1-ramp(.18,.31,t))*(1-ramp(.25,.36,x)));
      if(!(a>0))continue;
      hR[bin(cr[i]+.5)]+=a;hB[bin(cb[i]+.5)]+=a;hL[bin(1+logY[i]/8)]+=a;
      total+=a;
    }
    if(total<Math.max(4,.001*n))return empty;
    const r0=median(hR,total)-.5,b0=median(hB,total)-.5,m=8*(median(hL,total)-1);
    const weight=grid(),valid=[];
    let mass=0;
    for(let i=0;i<n;i++)if(w[i]>0){
      const chrom=sq((cr[i]-r0)/.072)+sq((cb[i]-b0)/.079);
      const tone=logY[i]-m;
      w[i]*=(1-ramp(.85,1.85,Math.abs(tone)))/(1+chrom*chrom);
      if(w[i]>.002){valid.push(i);mass+=w[i];weight[i]=w[i]/(1+sq(tone/.79))}
    }
    if(mass<Math.max(10,.004*n))return empty;
    // Real SH through l=2 in polynomial form. Coefficients describe diffuse
    // irradiance, including the cosine convolution, not an HDR environment.
    const d=mass>.025*n?9:4, terms=new Float32Array(n*d);
    for(let i=0;i<n;i++)if(mask[i]>.01){
      const x=nx[i],y=ny[i],z=nz[i],o=i*d;
      terms[o]=1;terms[o+1]=x;terms[o+2]=y;terms[o+3]=z;
      if(d===9){
        terms[o+4]=2*x*y;terms[o+5]=2*x*z;terms[o+6]=2*y*z;
        terms[o+7]=x*x-y*y;terms[o+8]=(3*z*z-1)*.5;
      }
    }
    let coefficients;
    const predict=i=>{
      let t=0;
      for(let j=0;j<d;j++)t+=terms[i*d+j]*coefficients[j];
      return Math.log(clamp(t,.32,2.8));
    };
    const ridge=[0,.008,.008,.016,.076,.069,.069,.076,.11];
    const err=grid(),response=grid();
    for(const i of valid)response[i]=Math.exp(logY[i]-m);
    for(let iter=0;iter<4;iter++){
      const A=new Float64Array(d*d),b=new Float64Array(d);
      let strength=0;
      for(const i of valid){
        const a=weight[i],o=i*d;
        strength+=a;
        for(let j=0;j<d;j++){
          const s=a*terms[o+j];
          b[j]+=s*response[i];
          for(let k=0;k<=j;k++)A[j*d+k]+=s*terms[o+k];
        }
      }
      for(let k=1;k<d;k++)A[k*d+k]+=strength*ridge[k];
      coefficients=cholesky(A,b,d);
      for(const i of valid){
        const p=predict(i),res=err[i]=logY[i]-m-p;
        // Reweight in log space to reject makeup, specular peaks, hair and
        // cast-shadow edges. Limit the leverage of dark or noisy samples.
        weight[i]=w[i]/(1+sq(res/(iter===0?.43:.28)))*Math.exp(-clamp(1.5*p,-.72,.72));
      }
    }
    const residual=grid(),support=grid(),stats=grid();
    let sum=0,mu=0,rss=0;
    for(const i of valid){
      const d=err[i],a=stats[i]=w[i]/(1+sq(d/.44));
      sum+=a;mu+=a*logY[i];rss+=a*d*d;
      support[i]=w[i]/(1+sq(d/.52));
      residual[i]=support[i]*clamp(d,-.56,.56);
    }
    mu/=sum;
    const rms=Math.sqrt(rss/sum),confidence=ramp(.004,.041,sum/n)*(1-.82*ramp(.22,.52,rms));
    const rx=clamp(Math.round(.043/(g.du||1.29/(N-1))),1,N-1);
    const ry=clamp(Math.round(rx/ar),1,N-1);
    lowpass(residual,N,rx,ry);lowpass(support,N,rx,ry);
    let center=0;
    for(let i=0;i<n;i++)if(mask[i]>.01){
      const local=.88*residual[i]/(support[i]+.045);
      logShade[i]=predict(i)+local;
      center+=stats[i]*logShade[i];
    }
    center/=sum;
    let before=0,after=0,offset=0;
    for(let i=0;i<n;i++)if(mask[i]>.01){
      const region=.38+.62*ramp(.012,.19,support[i]);
      const reliability=confidence*region*(.72+.28*feature[i]);
      const gain=logShade[i]=reliability*clamp(logShade[i]-center,-.73,.65);
      const t=logY[i]-mu;
      before+=stats[i]*t*t;after+=stats[i]*sq(t-gain);offset+=stats[i]*gain;
    }
    // Weighted variation of log skin luminance at 0% and 100% compensation.
    // This in-sample diagnostic is not measured ground truth de-lighting.
    before=Math.sqrt(before/sum);
    after=Math.sqrt(Math.max(0,after/sum-sq(offset/sum)));
    // The first fit models a smooth illumination lobe. Sharp cast shadows
    // are outliers to that fit. Recover coherent residuals in head space with
    // normalized convolutions and a regularized local linear (guided) filter.
    // No detail bands are filtered in the output image.
    const vertices=g.vertices;
    const mark=(i,x,y)=>vertices?.[i]?[vertices[i][0],vertices[i][1]/ar]:[x,y];
    const eyes=[mark(468,tu*.62-.218,-.11),mark(473,tu*.62+.218,-.11)];
    const mouth=mark(13,tu*.7,.267);
    const ell=(i,p,rx,ry)=>sq((X[i]-p[0])/rx)+sq((Y[i]/ar-p[1])/ry);
    const radius=(r,aspect=1)=>clamp(Math.round(r/(g.du||1.29/(N-1))/aspect),1,N-1);
    const smooth=(a,span)=>lowpass(a,N,radius(span),radius(span,ar));
    const vis=grid(),weighted=grid(),fine=grid(),dc=grid(),varY=grid(),guideWeight=grid();
    const fineBase=grid(),fineWeight=grid();
    // A second, less feature-averse support permits illumination estimates
    // under the eyes while protecting eyelashes, lips and the nostril cores.
    for(let i=0;i<n;i++){
      if(!w[i])continue;
      const U=X[i],V=Y[i]/ar,dy=V-tv;
      const eyeDistance=Math.min(ell(i,eyes[0],.145,.062),ell(i,eyes[1],.145,.062));
      const noseDistance=sq((Math.abs(U-tu)-.055)/.035)+sq((dy-.026)/.021);
      const strict=ramp(.56,1.62,Math.min(eyeDistance,ell(i,mouth,.162,.061),noseDistance));
      const front=ramp(.19,.59,nz[i]);
      const chrom=sq((cr[i]-r0)/.064)+sq((cb[i]-b0)/.074);
      const chromGate=1/(1+.54*chrom*chrom);
      const tone=logY[i]-mu-logShade[i];
      const pigment=(1-ramp(.76,1.48,Math.abs(tone)))*chromGate;
      const sample=vis[i]=mask[i]*strict*front*pigment;
      const weight=fineWeight[i]=sample*(.69+.31*feature[i])*(.62+.38*ramp(-.29,-.05,V));
      fineBase[i]=weight*clamp(tone,-.87,.63);
    }
    // Fine guide radius tracks face width, not the size of the full photo.
    smooth(fineBase,.0095);smooth(fineWeight,.0095);
    for(let i=0;i<n;i++){
      if(!(fineWeight[i]>.004))continue;
      const v=fine[i]=fineBase[i]/(fineWeight[i]+.002);
      const a=guideWeight[i]=ramp(.025,.37,fineWeight[i])*Math.min(1,fineWeight[i]*1.63);
      weighted[i]=v*a;varY[i]=v*v*a;
    }
    smooth(weighted,.036);smooth(varY,.036);smooth(guideWeight,.036);
    let acc=0,denom=0;
    for(let i=0;i<n;i++){
      if(mask[i]<.01||guideWeight[i]<.004)continue;
      const s=guideWeight[i],avg=weighted[i]/(s+.003);
      const variance=Math.max(0,varY[i]/(s+.003)-avg*avg);
      const structure=variance/(variance+.0043);
      const guide=structure*ramp(.012,.31,fineWeight[i]);
      const estimate=avg+(fine[i]-avg)*guide;
      const support=ramp(.009,.42,s);
      const robust=(.13+.87*support)*(.26+.74*ramp(.012,.32,fineWeight[i]));
      const protect=.24+.76*ramp(.02,.72,vis[i]);
      // Leave a little natural modelling even at full strength. Confidence
      // drops on profile views and poorly supported or very dark features.
      const k=Math.sqrt(confidence)*robust*protect*(.58+.37*ramp(.026,.18,Math.abs(estimate)));
      residualShade[i]=k*clamp(estimate,-.63,.46);
      dc[i]=k;
      acc+=stats[i]*residualShade[i];denom+=stats[i]*k;
    }
    const reset=acc/Math.max(1e-6,denom);
    for(let i=0;i<n;i++)if(dc[i])residualShade[i]-=dc[i]*reset;

    // Illumination-dependent chroma. Regress low-amplitude linear-channel
    // log ratios against the recovered shading. A constant skin tint can
    // never be classified as a local cast in this model. Keep the geometric
    // mean close to reference and impose no preferred complexion.
    let cw=0,cu=0,cR=0,cB=0;
    const rG=grid(),bG=grid(),cw0=grid();
    for(const i of valid){
      const j=4*i;
      const green=linear(values[j+1]),r=linear(values[j]),b=linear(values[j+2]);
      if(Math.min(r,b,green)<.012||Math.max(r,b,green)>.84)continue;
      const u=logShade[i]+residualShade[i];
      const a=cw0[i]=stats[i]*vis[i]*vis[i];
      rG[i]=Math.log(r/green);bG[i]=Math.log(b/green);
      cw+=a;cu+=a*u;cR+=a*rG[i];cB+=a*bG[i]
    }
    if(cw>.003*n){
      cu/=cw;cR/=cw;cB/=cw;
      let xx=0,rr=0,bb=0,xr=0,xb=0,wt=0;
      for(const i of valid){
        const x=logShade[i]+residualShade[i]-cu,dr=rG[i]-cR,db=bG[i]-cB;
        const a=cw0[i]/(1+sq(dr/.143)+sq(db/.16));
        wt+=a;xx+=a*x*x;rr+=a*dr*dr;bb+=a*db*db;xr+=a*x*dr;xb+=a*x*db
      }
      const response=(xy,yy)=>clamp(xy/(xx+.0015*wt+1e-8),-.48,.48)*
        ramp(.21,.69,Math.abs(xy)/Math.sqrt(1e-7+xx*yy))*ramp(.001,.014,xx/Math.max(.001,wt));
      const slopeR=response(xr,rr),slopeB=response(xb,bb);
      // A second, much broader field captures local warm/cool differences,
      // e.g. a cool shadow with warm fill. Use only the opponent R-B axis.
      // A red blush shifts both R/G and B/G together and has less influence.
      const temperature=grid(),tempW=grid();
      for(const i of valid){
        if(!cw0[i])continue;
        const dr=rG[i]-cR,db=bG[i]-cB;
        const w=tempW[i]=Math.sqrt(cw0[i])/(1+sq((dr+db)/.13));
        temperature[i]=w*clamp(.5*(dr-db),-.155,.155);
      }
      smooth(temperature,.067);smooth(tempW,.067);
      const refR=.2126*Math.exp(cR),refB=.0722*Math.exp(cB);
      const invLum=1/(refR+.7152+refB);
      for(let i=0;i<n;i++)if(mask[i]>.01){
        const x=(logShade[i]+residualShade[i]-cu)*confidence*(.15+.85*ramp(.014,.36,guideWeight[i]));
        const t=temperature[i]/(tempW[i]+.015);
        const reliability=.82*confidence*ramp(.015,.22,tempW[i])*(.42+.58*ramp(.03,.65,vis[i]));
        const warm=reliability*(t-.5*(slopeR-slopeB)*x);
        const dR=clamp(x*slopeR+warm,-.113,.113),dB=clamp(x*slopeB-warm,-.121,.121);
        const green=-(refR*dR+refB*dB)*invLum;
        castR[i]=dR+green;castG[i]=green;castB[i]=dB+green;
      }
    }
    return {logShade,residualShade,castR,castG,castB,rms,confidence,before,after,coefficients};
  }
  return {solve};
})();
