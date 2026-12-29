/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
/* Local 3-D light rig. Coordinates in face widths: +Y up, +Z toward camera. */
const Rig3D = (() => {
  const cache=new WeakMap(), heads=new Map(), TAU=2*Math.PI;
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const basis={iso:[.59,.44],front:[0,0],top:[0,Math.PI/2],side:[Math.PI/2,0]};
  function project(view){
    const [pan,tilt]=basis[view]||basis.iso;
    const a=Math.cos(pan),b=Math.sin(pan),s=Math.sin(tilt),t=Math.cos(tilt);
    return {a,b,s,t,uv:(x,y,z)=>[a*x-b*z,s*(b*x+a*z)-t*y,t*(b*x+a*z)+s*y]};
  }
  // Nonuniform ruler: the central area is linear and distant lights stay reachable.
  function ruler(scale,extent,max){
    let m=extent*.43,h=extent-m,k=1-h/(scale*max-m);
    function map(v,rev){
      const w=Math.abs(v)*(rev?1:scale),r=Math.max(0,w-m);
      const q=w<=m?w:m+r*h/Math.max(.0001,h+(rev?-1:1)*k*r);
      return Math.sign(v)*q/(rev?scale:1);
    }
    return map;
  }
  // Generate a tiny clay bust. The vertex normals and depth buffer are reused
  // while dragging, only the shader needs updating for each light position.
  let mesh,poseKey;
  function buildMesh(){
    let verts=[],tris=[];
    const g=(x,y,rx,ry)=>Math.exp(-(x*x/(rx*rx)+y*y/(ry*ry)));
    function ring(rows,cols,fn){
      const start=verts.length;
      for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
        const v=fn(i/rows,TAU*j/cols);
        verts.push(v);
        if(i&&j<cols){
          const k=start+i*cols+j,l=start+i*cols+(j+1)%cols;
          tris.push([k-cols,l-cols,k],[l-cols,l,k]);
        }
      }
      for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++){
        const at=(r,c)=>verts[start+clamp(r,0,rows)*cols+(c+cols)%cols];
        const p=at(i,j),L=at(i,j-1),R=at(i,j+1),D=at(i-1,j),U=at(i+1,j);
        const dx=R[0]-L[0],dy=R[1]-L[1],dz=R[2]-L[2],ex=U[0]-D[0],ey=U[1]-D[1],ez=U[2]-D[2];
        const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex,k=1/(Math.hypot(nx,ny,nz)||1);
        p.push(nx*k,ny*k,nz*k);
      }
    }
    function sculpt(profile,rows,cols,modify){
      ring(rows,cols,(u,a)=>{
        const y=profile[0][0]+u*(profile[profile.length-1][0]-profile[0][0]);
        let j=1;while(j<profile.length-1&&profile[j][0]<y)j++;
        const L=profile[j-1],R=profile[j],f=(y-L[0])/(R[0]-L[0]);
        const val=n=>L[n]*(1-f)+R[n]*f;
        const x=Math.sin(a)*val(1),z=Math.cos(a)*val(2)+val(3);
        return modify(x,y,z,Math.cos(a));
      });
    }
    sculpt([[-.65,.01,.02,.28],[-.61,.158,.16,.24],[-.53,.266,.285,.153],[-.42,.356,.396,.042],[-.27,.41,.484,-.029],[-.12,.47,.524,-.072],[.01,.489,.538,-.076],[.16,.49,.554,-.077],[.29,.5,.57,-.073],[.40,.497,.554,-.072],[.50,.467,.525,-.08],[.59,.403,.458,-.085],[.67,.295,.343,-.09],[.72,.156,.194,-.09],[.74,.001,.001,-.09]],90,116,(x,y,z,f)=>{
      const a=Math.abs(x);
      let ao=1;
      if(f>.12){
        const eye=g(a-.20,y-.048,.137,.084),lid=g(a-.20,y-.036,.09,.035);
        const nostril=g(a-.076,y+.162,.025,.018),lip=g(x,y+.298,.134,.019);
        const mask=Math.min(1,(f-.12)*2.5);
        z+=mask*(.041*g(a-.22,y+.086,.175,.122)+.052*g(a-.209,y-.148,.154,.056)
            -.086*eye+.043*lid+.113*g(x,y+.028,.061,.171)+.147*g(x,y+.103,.084,.076)
            +.067*g(a-.086,y+.134,.043,.043)-.039*nostril
            +.045*g(x,y+.256,.16,.028)+.046*g(x,y+.318,.129,.046)-.031*lip
            +.026*g(x,y+.487,.18,.07));
        ao-=.25*eye+.28*lip+.45*nostril;
      }
      return [x,y,z,ao];
    });
    for(let sign of [-1,1])ring(23,24,(u,a)=>{
      const v=u*Math.PI,T=Math.sin(v);
      return [sign*.471+.079*T*Math.sin(a),-.049-.147*Math.cos(v),-.024+.102*T*Math.cos(a),.84];
    });
    const skullEnd=verts.length;
    sculpt([[-1.21,.76,.404,-.035],[-1.16,.85,.424,-.042],[-1.075,.83,.41,-.042],[-.984,.682,.375,-.045],[-.876,.341,.289,-.063],[-.821,.265,.258,-.071],[-.711,.247,.241,-.094],[-.442,.276,.278,-.103],[-.23,.304,.32,-.095]],32,52,(x,y,z)=>[x,y,z,.87-.33*g(x,y+.566,.54,.17)]);
    return {verts,tris,skullEnd,posed:verts.map((v,i)=>i<skullEnd?v.slice():v)};
  }
  // Rz(-roll) Ry(yaw) Rx(-pitch) in camera space. Rotate both positions and
  // normals from the original mesh. Shoulders and lamp coordinates stay fixed.
  function orient(pose){
    const degrees=v=>Number.isFinite(v)?Math.round(v*10)/10:0;
    const yaw=degrees(pose?.yaw),pitch=degrees(pose?.pitch),roll=degrees(pose?.roll);
    const key=yaw+','+pitch+','+roll;
    if(poseKey===key)return;
    // Retain only the four projections for the current pose.
    heads.clear();
    mesh=mesh||buildMesh();
    const a=yaw*TAU/360,b=pitch*TAU/360,c=roll*TAU/360;
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cc=Math.cos(c),sc=Math.sin(c);
    for(let i=0;i<mesh.skullEnd;i++){
      const v=mesh.verts[i],out=mesh.posed[i];
      for(let j=0;j<=4;j+=4){
        const x=v[j],y=v[j+1],z=v[j+2];
        const py=cb*y+sb*z,pz=cb*z-sb*y,px=ca*x+sa*pz;
        out[j]=cc*px+sc*py;
        out[j+1]=cc*py-sc*px;
        out[j+2]=ca*pz-sa*x;
      }
    }
    poseKey=key;
  }
  function head(view,pose){
    orient(pose);
    if(heads.has(view))return heads.get(view);
    const {uv}=project(view),N=160,S=71,layer=document.createElement('canvas');
    layer.width=layer.height=N;
    const c=layer.getContext('2d'),buf=c.createImageData(N,N);
    const Z=new Float32Array(N*N).fill(-10), A=new Float32Array(N*N*7);
    const vv=mesh.posed.map(v=>{const [x,y,z]=uv(...v);return [x*S+N/2,y*S+63,z]});
    for(const tri of mesh.tris){
      const [i,j,k]=tri,m=mesh.posed[i],n=mesh.posed[j],o=mesh.posed[k];
      const [x,y,z]=vv[i],[p,q,r]=vv[j],[s,t,u]=vv[k];
      const d=(p-x)*(t-y)-(s-x)*(q-y);if(Math.abs(d)<.00001)continue;
      const x0=Math.max(0,Math.ceil(Math.min(x,p,s))),x1=Math.min(N-1,Math.floor(Math.max(x,p,s)));
      const y0=Math.max(0,Math.ceil(Math.min(y,q,t))),y1=Math.min(N-1,Math.floor(Math.max(y,q,t)));
      for(let Y=y0;Y<=y1;Y++) for(let X=x0;X<=x1;X++){
        const b=((X-x)*(t-y)-(Y-y)*(s-x))/d,e=((p-x)*(Y-y)-(q-y)*(X-x))/d,a=1-b-e;
        if(a<-.0001||b<-.0001||e<-.0001)continue;
        const id=Y*N+X,depth=z*a+r*b+u*e;if(Z[id]>depth)continue;
        Z[id]=depth;
        for(let l=0;l<7;l++)A[id*7+l]=a*m[l]+b*n[l]+e*o[l];
      }
    }
    let ids=[];for(let i=0;i<Z.length;i++)if(Z[i]>-10)ids.push(i);
    const data={layer,c,buf,A,ids};heads.set(view,data);return data;
  }
  function shade(view,lights,pose){
    const {layer,c,buf,A,ids}=head(view,pose),pix=buf.data;
    for(let n=0;n<ids.length;n++){
      const i=ids[n],j=7*i,k=4*i,x=A[j],y=A[j+1],z=A[j+2],ao=A[j+3],
        nx=A[j+4],ny=A[j+5],nz=A[j+6];
      let key=ao*(60+36*ny+10*nz-6*nx),red=key,green=key+3,blue=key+11;
      for(let l=0;l<lights.length;l++){
        const p=lights[l],a=p.x-x,b=p.y-y,d=p.z-z;
        const t=ao*p.scale*Math.max(0,.045+(a*nx+b*ny+d*nz)/Math.sqrt(a*a+b*b+d*d+.0001));
        red+=t*p.rgb[0];green+=t*p.rgb[1];blue+=t*p.rgb[2];
      }
      pix[k]=red;pix[k+1]=green;pix[k+2]=blue;pix[k+3]=255;
    }
    c.putImageData(buf,0,0);return layer;
  }
  function draw(canvas,state,sel,view='iso'){
    const q=cache.get(canvas)||{};cache.set(canvas,q);
    const w=canvas.clientWidth||300,h=canvas.clientHeight||168,ratio=clamp(window.devicePixelRatio||1,1.5,2.5);
    const W=Math.round(w*ratio),H=Math.round(h*ratio);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    const c=canvas.getContext('2d');c.setTransform(W/w,0,0,H/h,0,0);
    const {a,b,s,t,uv}=project(view),X=w*.5,Y=h*.477,S=Math.min(w/8,h/4.93);
    const u=ruler(S,X-17,Math.max(6*(a+b),6)+.001),v=ruler(S,Y-16,Math.max(6*(s*(a+b)+t),6)+.001);
    const loc=(x,y,z)=>{const r=uv(x,y,z);return [X+u(r[0]),Y+v(r[1])]};
    const line=(x,y,U,V,ink,width=1,dash=[])=>{
      c.beginPath();c.moveTo(x,y);c.lineTo(U,V);c.lineWidth=width;c.setLineDash(dash);c.strokeStyle=ink;c.stroke();c.setLineDash([])
    };
    const circle=(x,y,r,fill,stroke,lw=1)=>{
      c.beginPath();c.arc(x,y,r,0,TAU);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke()}
    };
    const bg=c.createRadialGradient(X,Y,0,X,Y,w*.64);bg.addColorStop(0,'#23262c');bg.addColorStop(1,'#0b0d10');c.fillStyle=bg;c.fillRect(0,0,w,h);
    // An orthographic reference plane is a better depth cue in the three flat views.
    if(view==='iso'){
      c.save();c.translate(X,Y+S*1.21*t);c.transform(a,b*s,-b,a*s,0,0);
      for(let j=-10;j<=10;j++){
        const col=j===0?'#59606d':'#353b44';
        line(-w,j*S,w,j*S,col,.76);line(j*S,-w,j*S,w,col,.76)
      }
      c.beginPath();c.arc(0,0,S*1.92,0,TAU);c.strokeStyle='#58616f';c.lineWidth=1;c.setLineDash([4,5]);c.stroke();c.restore()
    }else{
      for(let j=-6;j<=6;j++){
        const col=j===0?'#424852':'#2b2f36';
        line(X+u(j),0,X+u(j),h,col,.8);
        line(0,Y+v(j),w,Y+v(j),col,.8)
      }
    }
    const fade=c.createLinearGradient(0,0,0,h);fade.addColorStop(0,'#101216f0');fade.addColorStop(.44,'#1012163a');fade.addColorStop(1,'#10121651');c.fillStyle=fade;c.fillRect(0,0,w,h);
    const points=[],lamps=[];
    for(let i=0;i<state.lights.length;i++){
      const l=state.lights[i];if(i!==sel&&!l.on)continue;
      const color=Light.swatch(l),rgb=(color.match(/[\d.]+/g)||[255,255,255]).map(v=>+v/255);
      if(l.on)lamps.push({...l,rgb,scale:145*Math.sqrt(clamp((l.power??65)/92,0,1.3))});
      const [x,y]=loc(l.x,l.y,l.z),p={x,y,i,l,color};
      points.push(p);
    }
    points.sort((p,r)=>(r.i===sel)-(p.i===sel));
    // Keep the chosen handle exact. Offset only colliding neighbours, with a leader.
    for(let j=0;j<points.length;j++){
      const p=points[j],x=p.x,y=p.y;
      if(j&&points.slice(0,j).some(k=>Math.hypot(k.x-x,k.y-y)<19)){
        for(let h0=0;h0<16;h0++){
          let A=h0*Math.PI*.375,x1=x+22*Math.cos(A),y1=y+22*Math.sin(A);
          if(x1>12&&x1<w-12&&y1>12&&y1<h-12&&points.slice(0,j).every(k=>Math.hypot(k.x-x1,k.y-y1)>19)){
            p.x=x1;p.y=y1;line(x,y,p.x,p.y,'#ffffff55');break
          }
        }
      }
      const chosen=p.i===sel;
      if(chosen&&view==='iso'){
        const [fx,fy]=loc(p.l.x,-1.21,p.l.z);
        line(x,y,fx,fy,'#cbd2df66',1,[2,3]);circle(fx,fy,2.2,'#bac0cc9a');
        line(fx,fy,X,Y+S*1.21*t,'#ffffff30',1,[2,4])
      }
      c.save();c.globalAlpha=chosen?.76:.29;line(x,y,X,Y,p.color,chosen?1.2:1,chosen?[]:[3,3]);c.restore()
    }
    if(view!=='top'){
      c.save();c.translate(X,Y+S*1.21*t);c.scale(1,.24);
      const shadow=c.createRadialGradient(0,0,0,0,0,S*1.22);shadow.addColorStop(0,'#000c');shadow.addColorStop(1,'#0000');circle(0,0,S*1.22,shadow);c.restore()
    }
    c.drawImage(shade(view,lamps,state.pose),X-80*S/71,Y-63*S/71,160*S/71,160*S/71);
    const bx=32,by=h-31; c.font='600 10px Arial';c.textAlign='center';c.textBaseline='middle';
    for(const [p,color,label] of [[[1,0,0],'#e89980','X'],[[0,1,0],'#88ceb1','Y'],[[0,0,1],'#8dbcf8','Z']]){
      const [dx,dy]=uv(...p);if(Math.hypot(dx,dy)<.05)continue;
      line(bx,by,bx+dx*17,by+dy*17,color,1.4);c.fillStyle=color;c.fillText(label,bx+dx*26,by+dy*26)
    }
    circle(bx,by,2.2,'#c7cbd0');
    for(let j=points.length-1;j>=0;j--){
      const p=points[j],x=p.x,y=p.y,chosen=p.i===sel;
      if(p.l.on){
        c.save();c.globalAlpha=chosen?.39:.2;
        const glow=c.createRadialGradient(x,y,2,x,y,22);glow.addColorStop(0,p.color);glow.addColorStop(1,'transparent');
        circle(x,y,22,glow);c.restore()
      }
      if(chosen)circle(x,y,11.7,'#15171b99','#ffc16e',1.55);
      circle(x,y,chosen?7.8:7.25,p.l.on?p.color:'#30333a',p.l.on?'#fffa':'#bbbdc7');
      c.font='bold 10px Arial';c.fillStyle=p.l.on?'#1a1b20':'#c7c9d0';c.fillText(String(p.i+1),x,y+.5)
    }
    Object.assign(q,{w,h,points,sel,view});
    q.resolve=(left,top,fixed)=>{
      const U=u(clamp(left-X,-X+17,X-17),true),V=v(clamp(top-Y,-Y+16,Y-16),true);
      const l={x:fixed.x,y:fixed.y,z:fixed.z};
      if(view==='top'){l.x=U;l.z=V}
      else if(view==='side'){l.z=-U;l.y=-V}
      else{l.x=(U+b*l.z)/a;l.y=(s*(b*l.x+a*l.z)-V)/t}
      for(const k of ['x','y','z'])l[k]=Math.round(clamp(l[k],-6,6)*100)/100;
      return l
    };
  }
  function bind(canvas,handlers){
    let q=cache.get(canvas)||{};cache.set(canvas,q);
    if(q.bound)return;q.bound=true;
    canvas.style.touchAction='none';canvas.style.cursor='crosshair';
    const xy=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*q.w/r.width,(e.clientY-r.top)*q.h/r.height]};
    const hit=(x,y)=>{let best=null,d=17;for(let p of q.points){const v=Math.hypot(p.x-x,p.y-y);if(v<d){d=v;best=p}}return best};
    let drag=null;
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0||drag||!q.points?.length)return;
      const [x,y]=xy(e),selected=hit(x,y);
      if(selected&&selected.i!==q.sel)handlers.onSelect(selected.i);
      const p=q.points.find(l=>l.i===(selected?.i??q.sel));if(!p)return;
      drag={id:e.pointerId,x,y,spotX:p.x,spotY:p.y,origin:{...p.l},move:q.resolve,empty:!selected,moved:false};
      canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';handlers.onStart();e.preventDefault()
    });
    canvas.addEventListener('pointermove',e=>{
      if(!q.points)return;const [x,y]=xy(e);
      if(!drag){canvas.style.cursor=hit(x,y)?'grab':'crosshair';return}
      if(drag.id!==e.pointerId)return;
      const dx=x-drag.x,dy=y-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<2)return;
      drag.moved=true;handlers.onMove(drag.move(drag.spotX+dx,drag.spotY+dy,drag.origin))
    });
    function end(e){
      if(!drag||drag.id!==e.pointerId)return;
      if(drag.empty&&!drag.moved&&e.type==='pointerup')handlers.onMove(drag.move(drag.x,drag.y,drag.origin));
      drag=null;canvas.style.cursor='crosshair';handlers.onEnd()
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,end)
  }
  return {draw,bind};
})();
