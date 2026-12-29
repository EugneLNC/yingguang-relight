/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
'use strict';
const $=id=>document.getElementById(id),all=(s)=>[...document.querySelectorAll(s)];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v)),copy=s=>JSON.parse(JSON.stringify(s));
const drawings={
share:'M9 9l6-4M9 15l6 4M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
pair:'M2 5h8v14H2zM14 5h8v14h-8z',
add:'M12 5v14M5 12h14',minus:'M5 12h14',
sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
save:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
compare:'M12 2v20M9 5H5q-2 0-2 2v10q0 2 2 2h4M15 5h4q2 0 2 2v10q0 2-2 2h-4M16 8v8M18.5 8v8',
undo:'M9 5 4 10l5 5M4 10h10q6 0 6 6v2',redo:'M15 5l5 5-5 5m5-5H10q-6 0-6 6v2',
reset:'M4 4v6h6M4 10a8.2 8.2 0 1 1 .8 6.6',split:'M9 8l-4 4 4 4M15 8l4 4-4 4',
focus:'M8 3H5q-2 0-2 2v3M16 3h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M7.7 11C7.7 4.3 16.3 4.3 16.3 11c0 7.5-8.6 7.5-8.6 0Z',
hand:'M7.4 12.7V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13.2 3.4L3 13a1.7 1.7 0 0 1 2.6-2.1l1.8 1.8Z',
fit:'M8 4H4v4M16 4h4v4M4 16v4h4m8 0h4v-4',
bookmark:'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z',
lock:'M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M12 14v3',
help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.3c-1.5 1.1-2 1.3-2 2.7m0 3v.1',
close:'M6 6l12 12M6 18 18 6'};
all('[data-i]').forEach(e=>{
  e.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+drawings[e.dataset.i]+'"/></svg>');
  if(e.title&&!e.textContent.trim()) e.setAttribute('aria-label',e.title);
});
let timeout;function toast(t,ms=2300){clearTimeout(timeout);$('toast').textContent=t;$('toast').hidden=false;timeout=setTimeout(()=>$('toast').hidden=true,ms)}
let rigView='iso',diagnostic='photo';
const d2r=Math.PI/180;
function toXYZ(l){
 const a=l.az*d2r,e=l.el*d2r;
 const dx=Math.sin(a)*Math.cos(e),dy=Math.sin(e),dz=Math.cos(a)*Math.cos(e);
 l.dist=Math.min(6/Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz)),Math.max(.01,l.dist??2.75));
 l.x=dx*l.dist;l.y=dy*l.dist;l.z=dz*l.dist;
 return l
}
function toPolar(l){
 const span=Math.hypot(l.x,l.z);
 l.dist=Math.hypot(span,l.y);
 if(span>.00001)l.az=Math.atan2(l.x,l.z)/d2r;
 if(l.dist>.00001)l.el=Math.atan2(l.y,span)/d2r;
 return l
}
function setPosition(p){
 if(diagnostic==='albedo')choosePass('photo');
 const l=active();
 for(const k of ['x','y','z'])if(Number.isFinite(p[k]))l[k]=clamp(p[k],-6,6);
 toPolar(l);l.on=true;custom();sync();paint(true);showLight();
}
function choosePass(pass,resize=false){
 if(pass==='mesh'&&!large?.model)pass='photo'; diagnostic=pass;
 all('[data-pass]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pass===pass));
 $('legend').hidden=pass==='photo';
 $('legend').textContent=({shadow:'橙色显示各盏灯的遮挡区',depth:'相对深度 · 越亮越靠近镜头',mesh:'拖动旋转网格 · 双击回正',albedo:'估计底色 · 暂不显示新灯光'})[pass]||'';
 $('inspection').hidden=pass!=='mesh';
 if(mode==='area'&&pass!=='photo'){mode='move';all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))}
 if(resize&&pass!=='photo'&&pass!=='mesh'&&!faceZoomed)$('faceZoom').click();
 if(pass!=='photo'){compare=hold=false}layout();paint(false)
}
function rigDraw(){
 if(!state)return;
 const l=active();Rig3D.draw($('rig'),state,sel,rigView);
 $('distance').textContent='距离 '+l.dist.toFixed(2)+' 倍脸宽';
 $('viewHint').textContent=rigView==='top'?'拖灯调左右、前后':rigView==='side'?'拖灯调前后、上下':'拖灯调左右、上下'
}
function bindRig(){
 all('[data-pass]').forEach(b=>b.onclick=()=>choosePass(b.dataset.pass,true));
 all('[data-view]').forEach(b=>b.onclick=()=>{
   rigView=b.dataset.view;
   all('[data-view]').forEach(btn=>btn.setAttribute('aria-pressed',btn===b));
   rigDraw();
 });
 $('flip').onclick=()=>{
   if(!state)return;if(diagnostic==='albedo')choosePass('photo');
   change(()=>{
     const frame=state.follow?state.pose:null;
     const swapped=Setups.reorient(state.lights,frame,frame,true);
     if(state.lights.filter(l=>l.on&&l.power>0).length>1){
       state.lights=swapped;
       if(state.labels.slice(1).includes('左轮廓'))[state.labels[1],state.labels[2]]=[state.labels[2],state.labels[1]]
     }else{
       const i=state.lights.findIndex(l=>l.on&&l.power>0);
       if(i>=0)sel=i;
       state.lights[sel]=swapped[sel];active().on=true
     }
     custom()
   });
   showLight()
 };
 Rig3D.bind($('rig'),{
   onSelect(i){finish();sel=i;sync();showLight()},onStart:begin,onMove:setPosition,
   onEnd(){finish();paint(false);showLight()}
 });
 $('rig').onkeydown=e=>{
  if(!state)return;
  const b=e.shiftKey?.25:.05,l=active(),k=e.key;
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown'].includes(k))return;
  e.preventDefault();begin();
  if(k==='PageUp'||k==='PageDown')setPosition({z:l.z+(k==='PageUp'?b:-b)});
  else if(k==='ArrowRight'||k==='ArrowLeft'){
    const dx=k==='ArrowLeft'?-b:b;setPosition(rigView==='side'?{z:l.z-dx}:{x:l.x+dx})
  }else{const dy=k==='ArrowUp'?b:-b;setPosition(rigView==='top'?{z:l.z-dy}:{y:l.y+dy})}
  finish()
 };
 new ResizeObserver(rigDraw).observe($('rig'));
 $('byAngle').ontoggle=()=>{if(state&&$('byAngle').open)drawGlobe(active())};
}
const standard=Setups.standard,key='reflect:custom:v4';
let analysis=null,measured='',saved=null,presets=Setups.make({},false),stripKey='',chosen={};
const savedIndex=presets.length;
const toneKeys=['delight','localShadow','cast','gloss','exp','bg','shade'];
function settingsOf(s){
 const labels=s.labels||Setups.roles;
 const data={lights:copy(s.lights),labels:labels.slice()};
 for(const k of toneKeys)data[k]=s[k];
 return data
}
try{
 const s=JSON.parse(localStorage.getItem(key)||localStorage.getItem('reflect:custom:v3')||localStorage.getItem('reflect:custom:v2')||localStorage.getItem('reflect:custom:v1'));
 if(s?.lights?.length===3&&s.lights.every(l=>Number.isFinite(l.az)&&Number.isFinite(l.temp)&&/^#[0-9a-f]{6}$/i.test(l.color))){
   for(const l of s.lights){if(l.shadow==null)l.shadow=72;if(l.x==null)toXYZ(l);else toPolar(l)}
   saved=settingsOf({...presets[0],lights:s.lights});
   for(const k of toneKeys)if(Number.isFinite(s[k]))saved[k]=s[k];
   if(Array.isArray(s.labels)&&s.labels.length===3&&s.labels.every(x=>typeof x==='string'&&x.length<=6))saved.labels=s.labels;
   saved.relative=!!s.relative
 }
}catch{}
function measureScene(f){
 const id=JSON.stringify(f);
 if(measured===id&&analysis)return;
 if(large.face!==id){Light.shape(large,f);large.face=id}
 analysis=Setups.analyze(large,f);
 measured=id;stripKey=''
}
function buildPresets(follow){
 presets=Setups.make(analysis,follow);
 if(saved){
   const s=copy(saved);
   if(follow&&saved.relative)s.lights=Setups.reorient(saved.lights,null,analysis);
   presets.push({...s,id:'saved',name:'我的布光',desc:s.relative?'保留你保存的相对灯位。':'保留你保存的固定灯位。',count:s.lights.filter(l=>l.on&&l.power>0).length||1})
 }
}
function currentPose(){
 const {valid,yaw,pitch,roll}=analysis;
 return {valid,yaw,pitch,roll}
}
function recipe(i,old){
 const s=copy(presets[i]);
 if(i!==0&&i!==savedIndex&&old.manualCorrection){
   s.manualCorrection=true;
   for(const k of ['delight','cast','localShadow'])s[k]=old[k]
 }
 return s
}
function applyRecipe(i,old){
 const s=recipe(i,old);
 return {...s,face:old.face,preset:i,origin:i,pose:currentPose(),follow:old.follow,group:s.count}
}
// Remap a custom arrangement just once when a portrait changes. Returning
// to a named preset regenerates its relative layout and light balance.
function adaptToPhoto(old,f,follow,newPhoto=false){
 measureScene(f);buildPresets(follow);
 if(!old||old.preset>=0){
   let id=old?.preset??0;
   const automatic=!old||old.automatic===true;
   if(automatic&&newPhoto&&follow&&analysis.valid){
     const best=presets.findIndex(v=>v.count===(old?.group||1)&&v.recommend);
     if(best>=0)id=best
   }
   const result=applyRecipe(id,{...old,follow,face:f});
   result.automatic=automatic;
   if(!analysis.valid&&!old){
     result.lights[0].power=12;result.delight=0;result.preset=-1;result.name='自定'
   }
   return result
 }
 const lights=Setups.reorient(old.lights,old.follow?old.pose:null,follow?analysis:null);
 return {...old,face:f,pose:currentPose(),follow,lights}
}
let state,sel=0,photo,filename,sourceW,sourceH,fast,large,small,mode='move',historyPast=[],historyNext=[],undoPoint=null;
let compare=false,hold=false,divPos=.5,zoom=1,panX=0,panY=0,view={},dirty=false,raf=0,settle,drag=null,markTimer,token=0;
const active=()=>state.lights[sel],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function buttons(){$('undo').disabled=!historyPast.length;$('redo').disabled=!historyNext.length}
function begin(){if(!undoPoint&&state)undoPoint={state:copy(state),sel}}
function finish(){
 if(!undoPoint)return;
 if(!same(undoPoint.state,state)){historyPast.push(undoPoint);if(historyPast.length>64)historyPast.shift();historyNext=[]}
 undoPoint=null;buttons()
}
function change(fn,shape=false){if(!state)return;finish();begin();fn();finish();refresh(shape)}
function travel(back){
 finish();const src=back?historyPast:historyNext;if(!src.length)return;
 (back?historyNext:historyPast).push({state,sel});({state,sel}=src.pop());refresh(true);buttons()
}
function custom(){state.preset=-1;state.name='自定'}
function refresh(reshape=false){
  if(!state)return;
  if(reshape){dirty=true;prepareDetail();thumbs()}
  sync();paint(false)
}
const ctrls={};
function control(parent,k,name,min,max,step,unit,global=false){
  let el=document.createElement('div');el.className='ctrl';
  el.innerHTML='<div class="row"><label for="s-'+k+'">'+name+'</label><div class="num"><input aria-label="'+name+'数值" id="n-'+k+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'"><span>'+unit+'</span></div></div><input id="s-'+k+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" aria-label="'+name+'">';
  $(parent).append(el);
  let input=$('s-'+k),num=$('n-'+k);ctrls[k]={input,num,global,step};
  const put=v=>{
    if(!state||v===''||!Number.isFinite(+v))return;
    begin();
    let obj=global==='face'?state.face:global?state:active();
    obj[k]=+clamp(Math.round(+v/step)*step,min,max).toFixed(2);
    if(!global){if(diagnostic==='albedo')choosePass('photo');if(k==='temp')obj.custom=false;obj.on=true}
    if(['x','y','z'].includes(k))toPolar(obj);
    else if(['dist','az','el'].includes(k))toXYZ(obj);
    if(['delight','localShadow','cast'].includes(k))state.manualCorrection=true;
    if(global==='face'||['delight','localShadow','cast'].includes(k))dirty=true;
    if(global!=='face')custom();sync();paint(true);if(['az','el','x','y','z','dist'].includes(k))showLight();
  };
  input.oninput=()=>put(input.value);input.onchange=()=>{if(dirty){thumbs();sync()}finish();paint(false)};
  num.onfocus=()=>num.select();
  num.oninput=()=>{if(num.value!==''&&+num.value>=min&&+num.value<=max)put(num.value)};
  num.onchange=()=>{put(num.value);if(dirty){thumbs();sync()}finish();paint(false)};
  num.onblur=()=>{finish();if(state)num.value=+(global==='face'?state.face:global?state:active())[k].toFixed(step<1?2:0)};
  num.onkeydown=e=>{if(e.key==='Enter')num.blur()};
  num.parentElement.onclick=e=>{if(e.target!==num)num.focus()};
}
control('correction','delight','去原光',0,100,1,'%',true);
control('correction','localShadow','减弱旧阴影',0,100,1,'%',true);
control('correction','cast','校正偏色',0,100,1,'%',true);
control('xyz','x','X  左右',-6,6,.01,'');control('xyz','y','Y  上下',-6,6,.01,'');control('xyz','z','Z  前后',-6,6,.01,'');
control('distCtrl','dist','光源距离',0,10.4,.01,'倍脸宽');
control('angles','az','水平角',-180,180,1,'°');control('angles','el','仰角',-90,90,1,'°');
control('sliders','power','强度',0,200,1,'%');control('sliders','shadow','投影强度',0,100,1,'%');
control('sliders','soft','柔和度',0,100,1,'%');control('sliders','range','照射范围',10,220,1,'%');
control('sliders','temp','色温',2000,10000,50,'K');
control('ambient','gloss','面部光泽',0,100,1,'%',true);
control('form','relief','鼻部起伏',0,160,1,'%','face');
control('form','roll','面部倾角',-45,45,.5,'°','face');
control('ambient','exp','整体曝光',-2,2,.01,'EV',true);control('ambient','bg','背景曝光',-2,1,.01,'EV',true);
control('ambient','shade','人物暗部提亮',0,100,1,'%',true);
const tabs=['主灯','补光','轮廓光'].map((name,i)=>{
 const b=document.createElement('button');b.innerHTML='<i></i>'+name;b.title='选择'+name+'，用下方开关启用或关闭';
 b.onclick=()=>{if(!state)return;finish();sel=i;sync();showLight();if(!active().on)toast(b.textContent+'已关闭，打开开关或调整参数即可启用')};$('lights').append(b);return b
});
function sync(){
 if(!state)return;
 const l=active();
 document.documentElement.style.setProperty('--act',Light.swatch(l));
 tabs.forEach((b,i)=>{let q=state.lights[i];
   const label=(state.labels||Setups.roles)[i];
   if(b.lastChild.textContent!==label){b.lastChild.textContent=label;b.title='选择'+label+'，用下方开关启用或关闭'}
   b.setAttribute('aria-pressed',i===sel);b.firstChild.style.background=q.on?Light.swatch(q):'transparent';b.firstChild.style.borderColor=q.on?'transparent':'#757881';b.setAttribute('aria-label',b.textContent+(q.on?'已开启':'已关闭'))});
 $('powerSwitch').setAttribute('aria-checked',l.on);
 $('word').textContent=l.on?((l.az<-7&&l.az>-173?'左':l.az>7&&l.az<173?'右':'正')+(Math.abs(l.az)>94?'后':Math.abs(l.az)<86?'前':'侧')+(l.el>7?'上':l.el<-7?'下':'')+'方'):'已关闭';
 for(let k in ctrls){
  let {input,num,global,step}=ctrls[k],v=(global==='face'?state.face:global?state:l)[k];
  if(document.activeElement!==num)num.value=step<1?v.toFixed(step===.5?1:2):Math.round(v);
  input.value=v;input.style.setProperty('--pos',100*(v-input.min)/(input.max-input.min)+'%')
 }
 $('white').setAttribute('aria-pressed',!l.custom);$('custom').value=l.color;
 $('chipLbl').classList.toggle('active',l.custom);$('chipLbl').style.setProperty('--custom',l.custom?l.color:'');
 syncSetup();
 rigDraw();if($('byAngle').open)drawGlobe(l);overlay();
}
function drawGlobe(l){
 const cv=$('globe'),c=cv.getContext('2d'),[x,y,z]=Light.direction(l),co=Light.tint(l);
 const N=252,R=N/2,buf=c.createImageData(N,N),a=buf.data;
 const mx=Math.max(1,...co);
 for(let j=0,p=0;j<N;j++)for(let i=0;i<N;i++,p+=4){
  let u=(i+.5-R)/R,v=(j+.5-R)/R,d=u*u+v*v;if(d>1)continue;
  let nz=Math.sqrt(1-d),wrap=.12+l.soft*.0043;
  let dot=x*u+y*v+z*nz;
  let s=l.on?Math.pow(Math.max(0,(dot+wrap)/(1+wrap)),.78)*Math.min(1.04,.57+l.power*.005):0;
  let shade=21+11*nz+9*(1-v)+13*Math.pow(1-nz,3);
  for(let k=0;k<3;k++)a[p+k]=shade+k*2+s*(222-shade*.37)*Math.sqrt(co[k]/mx);
  a[p+3]=255;
 }
 c.clearRect(0,0,320,320);c.putImageData(buf,34,34);
 c.save();c.translate(160,160);
 c.beginPath();c.arc(0,0,144,0,Math.PI*2);c.strokeStyle='#45464c';c.lineWidth=1.5;c.stroke();
 for(let k=0;k<72;k++){c.rotate(Math.PI/36);c.fillStyle=k%9?'#626366':'#b4b5ba';c.fillRect(-.85,-146,1.7,k%9?5:10)}
 c.strokeStyle='#fff4';c.lineWidth=1.5;c.setLineDash([4,5]);for(let k=0;k<2;k++){c.beginPath();c.moveTo(-126,0);c.lineTo(126,0);c.stroke();c.rotate(Math.PI/2)}
 c.restore();c.save();c.translate(160+x*126,160+y*126);
 c.shadowColor='#0009';c.shadowBlur=6;c.beginPath();c.arc(0,0,14,0,Math.PI*2);c.lineWidth=4;c.strokeStyle='white';if(z<0)c.setLineDash([6,4]);c.stroke();c.fillStyle='#2d2721';c.fill();c.beginPath();c.arc(0,0,7,0,Math.PI*2);c.fillStyle=Light.swatch(l);c.fill();c.restore()
}
function showLight(){clearTimeout(markTimer);$('lamp').classList.remove('soft');markTimer=setTimeout(()=>{if(!drag)$('lamp').classList.add('soft')},1900)}
function makeBase(img,max){
 const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
 const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
 const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,w,h);
 const data=ctx.getImageData(0,0,w,h).data;
 c.width=c.height=1;return Light.base(data,w,h)
}
function detect(img=photo){
 const b=makeBase(img,480);return {...refineFace(b.data,b.w,b.h,locatePortrait(b.data,b.w,b.h)),relief:100}
}

let detailSource=null;
function prepareDetail(){
 detailSource=null;
 const {x,y,rx,ry}=state.face;
 const W=sourceW,H=sourceH,span=Math.max(1,Math.round(Math.max(rx*W,ry*H)*1.84));
 const left=Math.max(0,Math.round(x*W-span)),top=Math.max(0,Math.round(y*H-span));
 const w=Math.min(W-left,span*2),h=Math.min(H-top,span*2);
 if(w<=1||h<=1)return;
 const scale=Math.min(1,720/Math.max(w,h)),dw=Math.ceil(w*scale),dh=Math.ceil(h*scale);
 const canvas=$('detail'),raw=$('rawDetail');
 for(const cv of [canvas,raw]){
   Object.assign(cv.style,{width:100*w/W+'%',height:100*h/H+'%',left:100*left/W+'%',top:100*top/H+'%'});
   cv.width=dw;cv.height=dh
 }
 const orig=raw.getContext('2d',{willReadFrequently:true});
 orig.drawImage(photo,left,top,w,h,0,0,dw,dh);
 const buf=orig.getImageData(0,0,dw,dh);
 detailSource={left:left*dw/w,top:top*dh/h,W:W*dw/w,H:H*dh/h,w:dw,h:dh,buf,data:buf.data.slice()};
}
function drawDetail(p){
 const d=detailSource,cv=$('detail');
 const visible=d&&(diagnostic==='photo'||diagnostic==='albedo')&&(faceZoomed||zoom>=1.8);
 cv.style.visibility=visible?'visible':'hidden';
 $('rawDetail').style.visibility=visible?'visible':'hidden';
 if(!visible)return;
 d.buf.data.set(d.data);
 if(p===fast&&p.face===large.face){
   // Reuse this frame's light transport for the magnified photo patch.
   // No extra visibility rays, and no repeated scaling of the source.
   if(d.patch?.geo!==p.geo){
     d.patch=Light.region(large,p.geo,d.left*large.w/d.W,d.top*large.h/d.H,
        d.w*large.w/d.W,d.h*large.h/d.H,240)
   }
   Light.render(d.patch,state,diagnostic,p.geo);
   Light.applyTile(d.patch,d.buf.data,d.w,d.h,0)
 }else Light.applyTile(p,d.buf.data,d.W,d.H,d.top,d.left,d.w);
 cv.getContext('2d').putImageData(d.buf,0,0);
}
function draw(p){
 if(!p)return;
 if(diagnostic==='mesh'&&p.model){
   const face=Mesh.deform(p.model,state.face,p.w,p.h);
   Inspect.draw($('inspection'),face.vertices,Mesh.surfaces,state.lights.map(l=>({...l,x:l.x*face.co-l.y*face.si,y:l.y*face.co+l.x*face.si})));
   return
 }
 if(p.face!==JSON.stringify(state.face)){
   Light.shape(p,state.face,large);p.face=JSON.stringify(state.face)
 }
 const cv=$('result');if(cv.width!==p.w||cv.height!==p.h){cv.width=p.w;cv.height=p.h}
 cv.getContext('2d').putImageData(new ImageData(Light.render(p,state,diagnostic),p.w,p.h),0,0);drawDetail(p);
}
let quickDraw=false;
function paint(quick){
 if(!state)return;
 clearTimeout(settle);
 quickDraw=quick;
 if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw(quickDraw?fast:large)});
 if(quick)settle=setTimeout(()=>paint(false),165)
}
function usePreset(i,automatic=false){
 if(!state||!presets[i])return;
 if(diagnostic!=='photo')choosePass('photo');
 change(()=>{
   state=applyRecipe(i,state);state.automatic=automatic;
   sel=Math.max(0,state.lights.findIndex(l=>l.on));
   if(!automatic)chosen[state.group]=i
 });
 thumbs();sync();revealPreset();showLight()
}
function revealPreset(){
 const list=$('presets'),b=list.querySelector('[aria-pressed=true]');
 if(!b)return;
 const left=b.getBoundingClientRect().left-list.getBoundingClientRect().left;
 if(left<0)list.scrollLeft+=left;
 else if(left+b.offsetWidth>list.clientWidth)list.scrollLeft+=left+b.offsetWidth-list.clientWidth
}
function chooseGroup(n){
 if(!state||n===state.group)return;
 let i=chosen[n];
 const auto=i==null||presets[i]?.count!==n;
 if(i==null||presets[i]?.count!==n)i=presets.findIndex(v=>v.count===n&&v.recommend);
 if(i<0)i=presets.findIndex(v=>v.count===n);
 usePreset(i,auto)
}
all('[data-count]').forEach(b=>b.onclick=()=>chooseGroup(+b.dataset.count));
$('follow').onclick=()=>{
 if(!state||!analysis?.valid)return;
 if(diagnostic!=='photo')choosePass('photo');
 change(()=>{
   state=adaptToPhoto(state,state.face,!state.follow);chosen={};
   stripKey=''
 });
 thumbs();sync();revealPreset();showLight()
};
function syncSetup(){
 if(!analysis||!state)return;
 const {yaw,pitch,roll,valid}=state.pose;
 const val=(a,pos,neg)=>Math.abs(a)<3?'':(a>0?pos:neg)+Math.round(Math.abs(a))+'°';
 const faceText=valid?[val(yaw,'右转','左转')||'近正面',val(pitch,'抬头','低头'),val(roll,'右倾','左倾')].filter(Boolean).join(' · '):'未识别朝向，使用固定灯位';
 const label=$('poseText'),follow=$('follow');
 if(label.textContent!==faceText)label.textContent=faceText;
 label.title=valid?'按画面方向估算，左右与照片一致。'+$('fitStatus').textContent:'可在面部范围中手动校准。';
 follow.disabled=!valid;
 follow.setAttribute('aria-checked',!!(valid&&state.follow));
 const count=state.lights.filter(l=>l.on&&l.power>0).length;
 $('flip').textContent=count>1?'整组换边':'左右换边';
 $('flip').title=count>1?'把整组灯光换到另一侧，保持相对位置':'把当前灯换到另一侧';
 const title=state.preset>=0?state.name:state.name==='原片'?'原片':'自定布光';
 const note=state.preset>=0?state.desc:count?'共 '+count+' 盏，拖动灯位微调光影。':'选择预设或打开灯光开关。';
 if($('recipeName').textContent!==title)$('recipeName').textContent=title;
 if($('recipeDesc').textContent!==note)$('recipeDesc').textContent=note;
 all('[data-count]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.count)===state.group));
 all('#presets button').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.index)===state.preset))
}
function thumbs(){
 if(!large||!state)return;
 const id=JSON.stringify(state.face);
 if(measured!==id){
   state=adaptToPhoto(state,state.face,state.follow);prepareDetail()
 }else buildPresets(state.follow);
 const key=[state.group,state.follow,state.manualCorrection?state.delight+'-'+state.cast+'-'+state.localShadow:'default',id].join('|');
 dirty=false;
 if(stripKey!==key){
   stripKey=key;
   const box=$('presets'),frag=document.createDocumentFragment(),f=state.face;
   if(fast.face!==id){Light.shape(fast,f,large);fast.face=id}
   const w=large.w,h=large.h;
   const W=Math.min(w,Math.max(52,Math.round(f.rx*4.34*w))),H=Math.min(h,Math.max(38,Math.round(f.ry*2.83*h)));
   const x=clamp(Math.round(f.x*w-W/2),0,w-W),y=clamp(Math.round(f.y*h-H*.46),0,h-H);
   if(small?.geo!==fast.geo)small=Light.region(large,fast.geo,x,y,W,H,178);
   const scale=Math.min(310/W,225/H,sourceW/w,sourceH/h);
   const dw=Math.max(1,Math.round(W*scale)),dh=Math.max(1,Math.round(H*scale));
   const raw=document.createElement('canvas');raw.width=dw;raw.height=dh;
   const dc=raw.getContext('2d',{willReadFrequently:true});dc.imageSmoothingQuality='high';
   dc.drawImage(photo,x*sourceW/w,y*sourceH/h,W*sourceW/w,H*sourceH/h,0,0,dw,dh);
   const crop=dc.getImageData(0,0,dw,dh),original=crop.data.slice();
   presets.forEach((s,i)=>{
     if(s.count!==state.group)return;
     const b=document.createElement('button');
     b.dataset.index=i;b.title=s.desc;
     b.innerHTML='<canvas aria-hidden="true"></canvas><span></span>';
     b.lastChild.textContent=s.name;
     if(s.recommend){
       const tag=document.createElement('em');tag.textContent='推荐';tag.setAttribute('aria-hidden','true');b.append(tag);
       b.title='按当前朝向和原光推荐。'+s.desc
     }
     b.onclick=()=>usePreset(i);
     const cv=b.firstChild;
     cv.width=dw;cv.height=dh;
     Light.render(small,recipe(i,state));
     crop.data.set(original);
     Light.applyTile(small,crop.data,dw,dh,0);
     cv.getContext('2d').putImageData(crop,0,0);
     cv.style.objectPosition=(f.x*w-x)/W*100+'% '+(f.y*h-y)/H*100+'%';
     frag.append(b)
   });
   box.replaceChildren(frag);box.scrollLeft=0
 }
 syncSetup();revealPreset()
}
$('bookmark').onclick=()=>{
 if(!state)return;
 if(!state.lights.some(l=>l.on&&l.power>0)){toast('请先打开一盏灯');return}
 saved=settingsOf(state);saved.relative=!!(state.follow&&analysis.valid);
 if(saved.relative)saved.lights=Setups.reorient(saved.lights,analysis,null);
 try{localStorage.setItem(key,JSON.stringify(saved));toast(saved.relative?'已保存相对灯位，换照片时跟随脸向':'已保存固定灯位')}catch{toast('浏览器仅在本次打开时保留设置')}
 stripKey='';buildPresets(state.follow);
 state=applyRecipe(savedIndex,state);chosen[state.group]=savedIndex;
 thumbs();sync()
};
let faceZoomed=false,pairOn=true;
 function fillCopy(p){
   const cv=$('before');cv.width=p.w;cv.height=p.h;
   cv.getContext('2d').putImageData(new ImageData(p.data,p.w,p.h),0,0)
 }
 function isPaired(){
   return pairOn&&diagnostic==='photo'&&!compare&&!hold&&mode!=='area'&&zoom===1&&innerWidth>540
 }
 function place(W,H,w,h,x,y){
   const dbl=isPaired();
   $('beforeBox').hidden=$('beforeTag').hidden=$('afterTag').hidden=!dbl;
   $('pair').setAttribute('aria-pressed',dbl);
   if(!dbl)return;
   const l=(W-w*2-12)/2;
   Object.assign($('beforeBox').style,{left:l+'px',top:y+'px',width:w+'px',height:h+'px'});
   for(const [tag,pos] of [['beforeTag',l],['afterTag',x]])Object.assign($(tag).style,{left:(pos+10)+'px',top:(y+10)+'px'})
 }

$('faceZoom').onclick=()=>{
 if(!state||!view.w)return;
 if(diagnostic==='mesh')choosePass('photo');
 if(faceZoomed){resetView();return}
 const f=state.face,fit=Math.min((view.W-16)/sourceW,view.H/sourceH),fw=sourceW*fit,fh=sourceH*fit;
 zoom=clamp(Math.min(view.W*.67/(2*f.rx*fw),view.H*.65/(2*f.ry*fh)),1.3,6);
 panX=(.5-f.x)*fw*zoom;panY=(.5-f.y)*fh*zoom;faceZoomed=true;layout();paint(false);
};
function resetView(){faceZoomed=false;zoom=1;panX=panY=0;layout();if(state)paint(false)}
function layout(){
 if(!photo||!state)return;
 $('faceZoom').textContent=faceZoomed?'查看全图':'放大面部';
 const stage=$('stage'),W=stage.clientWidth,H=stage.clientHeight;
 if(!W||!H)return;
 const paired=isPaired();let scale=Math.min((paired?(W-28)/2:W-16)/sourceW,H/sourceH)*zoom;
 let w=Math.round(sourceW*scale),h=Math.round(sourceH*scale);
 let maxX=Math.max(0,(w-W)/2),maxY=Math.max(0,(h-H)/2);
 panX=clamp(panX,-maxX,maxX);panY=clamp(panY,-maxY,maxY);
 const x=paired?Math.round(W/2+6):Math.round((W-w)/2+panX),y=Math.round((H-h)/2+panY);place(W,H,w,h,x,y);
 view={w,h,x,y,W,H};
 Object.assign($('photo').style,{width:w+'px',height:h+'px',left:x+'px',top:y+'px'});
 $('fit').textContent=Math.round(zoom*100)+'%';$('minus').disabled=zoom<=.5;$('plus').disabled=zoom>=6;overlay();
}
function overlay(){
 if(!view.w||!state)return;

 const f=state.face,l=active(),{w,h,x,y,W,H}=view;
 $('inspection').hidden=diagnostic!=='mesh'||hold;
 const display=compare&&!hold;
 const L=Math.max(0,x),T=Math.max(0,y),width=Math.min(W,x+w)-L,height=Math.min(H,y+h)-T;
 const split=$('split');
 split.hidden=!display;
 Object.assign(split.style,{left:L+'px',top:T+'px',width:width+'px',height:height+'px'});
 $('splitline').style.left=divPos*100+'%';
 $('origLayer').style.clipPath='inset(0 '+(hold?0:display?100*(1-(divPos*width+L-x)/w):100)+'% 0 0)';
 $('compare').setAttribute('aria-pressed',compare);$('hold').hidden=!hold;
 $('nose').hidden=$('face').hidden=$('areaTip').hidden=mode!=='area'||compare||hold;
 Object.assign($('face').style,{left:(f.x-f.rx)*100+'%',top:(f.y-f.ry)*100+'%',width:f.rx*200+'%',height:f.ry*200+'%'});
 $('face').style.transform='rotate('+f.roll+'deg)';
 Object.assign($('nose').style,{left:f.nx*100+'%',top:f.ny*100+'%'});
 $('legend').hidden=hold||diagnostic==='photo'||mode==='area';
 const r=Math.min(w,h,W,H)*.143;
 const mx=clamp(f.x*w+r*l.x,L-x+15,L-x+width-15),my=clamp(f.y*h-r*l.y,T-y+15,T-y+height-15);
 $('lamp').hidden=mode!=='move'||compare||hold||!l.on||diagnostic!=='photo';
 $('lamp').classList.toggle('near',((mx-f.x*w)/(f.rx*w+8))**2+((my-f.y*h)/(f.ry*h+8))**2<1.12);
 $('lamp').style.left=mx+'px';$('lamp').style.top=my+'px';
 $('photo').style.cursor=mode==='pan'||mode==='view'?zoom>1?'grab':'default':mode==='area'?'move':'crosshair';
 $('tip').textContent=diagnostic==='mesh'?'旋转只影响网格视角':diagnostic==='albedo'?'调整去原光查看底色':compare?'左右拖动查看变化':mode==='area'?'调整面部位置和大小':mode==='view'?(isPaired()?'左为原片，右为成片':'按住空格看原片'):mode==='pan'?'放大后拖动画面':'拖动画面调整灯位'
}
function setMode(m){

 if(diagnostic==='mesh'||(m==='move'&&diagnostic==='albedo'))choosePass('photo');
 mode=m;compare=false;hold=false;if(mode==='area'&&!faceZoomed&&state&&view.w)$('faceZoom').click();
 all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));overlay();
 if(mode==='move')showLight();if(m==='pan'&&zoom===1){zoom=1.65;faceZoomed=false}layout();
}
all('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$('doneArea').onclick=()=>setMode('move');
$('pair').onclick=()=>{
 const next=!isPaired();compare=hold=false;
 if(diagnostic!=='photo')choosePass('photo');
 pairOn=next;if(mode==='area')setMode('move');resetView()
};
$('compare').onclick=()=>{if(diagnostic!=='photo')choosePass('photo');compare=!compare;hold=false;divPos=.5;layout();};
$('fit').onclick=$('fitbtn').onclick=resetView;
function magnify(z){faceZoomed=false;zoom=clamp(z,.5,6);layout();paint(false)}
$('plus').onclick=()=>magnify(zoom*1.25);$('minus').onclick=()=>magnify(zoom/1.25);
$('stage').addEventListener('wheel',e=>{if(diagnostic==='mesh')return;if(e.ctrlKey||innerWidth>840){e.preventDefault();magnify(zoom*Math.exp(-e.deltaY*.002))}},{passive:false});
$('stage').ondblclick=()=>{if((mode==='pan'||zoom!==1))resetView()};
new ResizeObserver(layout).observe($('stage'));
function toAngle(az,el){
 const l=active();l.on=true;l.az=Math.round(az>180||az< -180?((az+540)%360+360)%360-180:az);
 l.el=Math.round(clamp(el,-90,90));toXYZ(l);custom();sync();paint(true);showLight()
}
const stage=$('stage'),globe=$('globe');
function start(e){
 if(!state||drag||hold||e.button>0||e.target.closest('#areaTip'))return;
 const rect=$('photo').getBoundingClientRect(),r=globe.getBoundingClientRect();
 const isBall=e.currentTarget===globe;
 let type=isBall?'ball':compare?'split':mode;
 if(!isBall&&type!=='pan'&&!$('photo').contains(e.target)&&!$('split').contains(e.target))return;
 const f=state.face;
 let x=(e.clientX-rect.x)/rect.width,y=(e.clientY-rect.y)/rect.height;
 drag={type,h:e.target.dataset.h,x:e.clientX,y:e.clientY,rect,r,panX,panY,f:copy(f),light:copy(active()),az:active().az,el:active().el,moved:false};
 if(type==='area'&&!drag.h){
   if(((x-f.x)/f.rx)**2+((y-f.y)/f.ry)**2<=1.12){drag.dx=f.x-x;drag.dy=f.y-y}
 }
 if(type==='move'&&diagnostic==='albedo')choosePass('photo');
 if(type==='move'&&e.target.closest('#lamp')){
   const r=Math.min(rect.width,rect.height,view.W,view.H)*.143;
   drag.dx=active().x-(x-f.x)*rect.width/r;
   drag.dy=active().y+(y-f.y)*rect.height/r;
 }
 e.currentTarget.setPointerCapture(e.pointerId);
 drag.id=e.pointerId;begin();if(type!=='ball')move(e)
}
function move(e){
 if(!drag||drag.id!==e.pointerId)return;
 const d=drag,x=e.clientX-d.x,y=e.clientY-d.y;
 if(Math.abs(x)+Math.abs(y)>2)d.moved=true;
 const a=(e.clientX-d.rect.x)/d.rect.width,b=(e.clientY-d.rect.y)/d.rect.height;
 if(d.type==='ball'){
   toAngle(d.az+x*235/d.r.width,d.el-y*188/d.r.height)
 }else if(d.type==='move'){
   const r=Math.min(d.rect.width,d.rect.height,view.W,view.H)*.143;
   setPosition({x:(a-d.f.x)*d.rect.width/r+(d.dx||0),y:(d.f.y-b)*d.rect.height/r+(d.dy||0)});
 }else if(d.type==='area'){
   const f=state.face,ang=f.roll*d2r,co=Math.cos(ang),si=Math.sin(ang),rw=d.rect.width,rh=d.rect.height;
   const u=(a-f.x)*rw*co+(b-f.y)*rh*si,v=(b-f.y)*rh*co-(a-f.x)*rw*si;
   if(d.h==='nose'){
     let tx=clamp(u,-f.rx*rw*.57,f.rx*rw*.57),ty=clamp(v,-f.ry*rh*.05,f.ry*rh*.67);
     f.nx=clamp(f.x+(tx*co-ty*si)/rw,0,1);f.ny=clamp(f.y+(tx*si+ty*co)/rh,0,1);
   }else if(d.h){
     if(d.h[0]==='x')f.rx=clamp(Math.abs(u)/rw,.014,.62);else f.ry=clamp(Math.abs(v)/rh,.014,.68);
     f.nx=f.x+(d.f.nx-d.f.x)*f.rx/d.f.rx;f.ny=f.y+(d.f.ny-d.f.y)*f.ry/d.f.ry;
   }else{
     f.x=clamp(a+(d.dx||0),0,1);f.y=clamp(b+(d.dy||0),0,1);
     f.nx=f.x+d.f.nx-d.f.x;f.ny=f.y+d.f.ny-d.f.y
   }
   dirty=true;paint(true);overlay()
 }else if(d.type==='split'){
   const r=$('split').getBoundingClientRect();divPos=clamp((e.clientX-r.x)/r.width,.015,.985);overlay()
 }else{panX=d.panX+x;panY=d.panY+y;layout()}
}
function end(e){
 if(!drag||drag.id!==e.pointerId)return;
 if(drag.type==='ball'&&!drag.moved&&e.type==='pointerup'){
   let r=drag.r,u=(e.clientX-r.left-r.width/2)/(.394*r.width),v=(e.clientY-r.top-r.height/2)/(.394*r.height);
   let len=Math.max(1,Math.hypot(u,v));u/=len;v/=len;
   toAngle(Math.atan2(u,Math.sqrt(Math.max(0,1-u*u-v*v)))*180/Math.PI,-Math.asin(clamp(v,-1,1))*180/Math.PI)
 }
 if(drag.type==='area'){thumbs();sync()}
 drag=null;finish();paint(false);showLight()
}
for(const el of [stage,globe]){el.onpointerdown=start;el.onpointermove=move;el.onpointerup=el.onpointercancel=el.onlostpointercapture=end}
globe.onkeydown=e=>{
 if(!state||!e.key.startsWith('Arrow'))return;
 e.preventDefault();const d=e.shiftKey?5:1,l=active();begin();
 toAngle(l.az+(e.key==='ArrowLeft'?-d:e.key==='ArrowRight'?d:0),l.el+(e.key==='ArrowUp'?d:e.key==='ArrowDown'?-d:0));finish()
};
$('powerSwitch').onclick=()=>{if(state)change(()=>{active().on=!active().on;custom()});showLight()};
$('lampReset').onclick=()=>{if(state)change(()=>{const src=presets[state.origin];state.lights[sel]=copy(src?.lights[sel]||standard()[sel]);custom()})};
$('white').onclick=()=>{if(state)change(()=>{active().custom=false;active().on=true;custom()})};
$('custom').oninput=e=>{if(!state)return;begin();active().on=true;active().color=e.target.value;active().custom=true;custom();paint(true);sync()};
$('custom').onchange=()=>{finish();paint(false)};
$('undo').onclick=()=>travel(true);$('redo').onclick=()=>travel(false);
$('reset').onclick=()=>{if(state){change(()=>{state={...copy(presets[0]),lights:standard(),exp:0,bg:0,shade:0,delight:0,name:'原片',face:state.face,pose:state.pose,follow:state.follow,group:state.group,preset:-1};sel=0;active().on=false});thumbs();choosePass('photo');setMode('move');resetView();toast('已恢复原片，可撤销')}}
$('help').onclick=()=>$('guide').showModal();$('close').onclick=()=>$('guide').close();
$('auto').onclick=()=>{if(photo){let f=large.model?copy(large.model.f):detect();change(()=>{state.face=f},true);resetView();setMode('area');toast(f.confidence<.4?'请将椭圆移到脸部':'已定位，请检查椭圆范围')}};
window.addEventListener('keydown',e=>{
 if(!state||drag||document.querySelector('dialog[open]')||e.target.matches('input[type=number],input[type=color]'))return;
 if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();travel(e.key.toLowerCase()==='z'&&!e.shiftKey)}
 if(e.code==='Space'&&!e.target.matches('button:focus-visible')){e.preventDefault();hold=true;overlay()}
 if(e.key==='Escape'){setMode('move');resetView()}
});
window.addEventListener('keyup',e=>{if(e.code==='Space'){hold=false;overlay()}});
window.addEventListener('blur',()=>{hold=false;overlay()});
Inspect.bind($('inspection'));
const defer=()=>new Promise(r=>setTimeout(r,20));
async function load(source,name,demo=false,keep=false,sampleKey=''){
 const follow=state?.follow??true;
 const retained=state&&(keep||state.preset>=0)?{...copy(state),sel,pass:keep?diagnostic:"photo",zoomFace:keep&&faceZoomed}:null;
 const id=++token,local=typeof source!=='string';
 let url;
 $('busy').textContent=demo?'正在准备照片…':'正在定位面部…';$('busy').hidden=false;
 try{
   url=local?URL.createObjectURL(source):source;
   let img=new Image();img.src=url;await img.decode();
   if(id!==token)return;
   if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>90000000)throw Error('size');
   const W=img.naturalWidth,H=img.naturalHeight;
   let model,guess,failure='';
   {
    guess=detect(img);
    $('busy').textContent='正在重建三维面部…';
    await defer();
    if(id!==token)return;
    try{model=await Mesh.estimate(img,guess)}
    catch(err){failure='当前环境未能运行三维模型';console.warn('Face Landmarker',err)}
    if(id!==token)return;
   }
   let matte=null;
   try{matte=await Mesh.foreground(img)}catch(error){console.warn('Portrait segmentation',error)}
   if(id!==token)return;
   photo=img;filename=name;sourceW=W;sourceH=H;
   $('filename').textContent=name;$('filename').title=name;$('dims').textContent=sourceW+' × '+sourceH;
   const face=model?copy(model.f):guess;
   $('fitStatus').textContent=model?'三维网格 · 478 点 · 本机重建':'简化面形 · 请校准面部';
   $('fitStatus').classList.toggle('approx',!model);
   $('meshBtn').disabled=!model;
   $('inspection').hidden=true;
   if(raf){cancelAnimationFrame(raf);raf=0}clearTimeout(settle);
   diagnostic='photo';all('[data-pass]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pass===diagnostic));
   $('demo').setAttribute('aria-pressed',demo);
   historyPast=[];historyNext=[];undoPoint=null;buttons();
   fast=large=small=null;
   const preview=Math.min(1440,Math.sqrt(1590000*Math.max(sourceW/sourceH,sourceH/sourceW)));
   large=makeBase(img,preview);
   fast=makeBase(img,Math.min(556,Math.sqrt(170000*Math.max(sourceW/sourceH,sourceH/sourceW))));
   fast.quality=118;large.quality=216;
   for(const p of [fast,large]){p.model=model;p.matte=matte}
   analysis=null;measured=stripKey='';chosen={};
   state=adaptToPhoto(retained,face,follow,true);
   sel=retained?.sel??0;compare=hold=false;drag=null;
   fillCopy(large);
   prepareDetail();const orig=$('original');orig.width=large.w;orig.height=large.h;
   orig.getContext('2d').putImageData(new ImageData(large.data,large.w,large.h),0,0);
   $('download').disabled=false;
   resetView();thumbs();sync();
   if(!model){setMode('area');toast((failure||'未检测到清晰人脸')+'，已切换简化面形，请调整面部范围',4800)}
   else{setMode('move');if(!demo)toast(state.follow&&analysis.valid?'已按面部朝向调整灯位':'已载入固定灯位')}
   if(retained){
     if(retained.zoomFace&&!faceZoomed)$('faceZoom').click();
     if(retained.pass!=='photo')choosePass(retained.pass);
   }
   if(innerWidth<=840)document.querySelector('main').scrollTop=0;
 }catch(e){
   if(id!==token)return;
   console.warn('Photo load',e);if(!demo)toast(e.message==='size'?'图片像素过大，请缩小后再试':'无法打开这张照片，请换用 JPG、PNG 或 WebP',3800);
   else toast('加载失败，请重新选择照片',3200);
 }finally{if(id===token)$('busy').hidden=true;if(local&&url)URL.revokeObjectURL(url)}
}
function inputFile(file){
 if(!file||document.querySelector('dialog[open]'))return;
 if((!file.type.startsWith('image/')&&!/\.(jpe?g|webp|png|bmp|avif|jfif)$/i.test(file.name))||file.type==='image/svg+xml'){toast('请导入 JPG、PNG 或 WebP 照片');return}
 load(file,file.name||'粘贴的照片')
}
$('upload').onclick=()=>$('file').click();
$('file').onchange=e=>{inputFile(e.target.files[0]);e.target.value=''};
document.addEventListener('paste',e=>{const f=e.clipboardData?.files[0];if(f){e.preventDefault();inputFile(f)}});
window.addEventListener('dragover',e=>{e.preventDefault();$('drop').hidden=false});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
window.addEventListener('drop',e=>{e.preventDefault();$('drop').hidden=true;inputFile(e.dataTransfer.files[0])});
async function output(){
 if(!photo||!state)return;
 const button=$('download');button.disabled=true;
 const p=large,settings=copy(state),img=photo,base=filename.replace(/\.[^.]+$/,''),w=sourceW,h=sourceH;
 const scale=Math.min(1,6000/Math.max(w,h),Math.sqrt(16e6/(w*h))),W=Math.max(1,Math.floor(w*scale)),H=Math.max(1,Math.floor(h*scale));
 let cv=document.createElement('canvas');
 try{
   toast('正在生成 '+W+' × '+H+' 的 PNG…',10000);await defer();
   if(p.face!==JSON.stringify(settings.face)){Light.shape(p,settings.face);p.face=JSON.stringify(settings.face)}
   Light.render(p,settings);
   const map={w:p.w,h:p.h,gains:p.gains.slice()};
   cv.width=W;cv.height=H;const c=cv.getContext('2d',{willReadFrequently:true});
   c.drawImage(img,0,0,W,H);
   for(let y=0;y<H;y+=256){
     const data=c.getImageData(0,y,W,Math.min(256,H-y));Light.applyTile(map,data.data,W,H,y);c.putImageData(data,0,y);
     if(y%1024===0)await defer()
   }
   const blob=await new Promise(r=>cv.toBlob(r,'image/png'));if(!blob)throw Error('PNG');
   const a=document.createElement('a'),url=URL.createObjectURL(blob);
   a.href=url;a.download=base+'_映光.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),90000);
   toast('已生成 '+W+' × '+H+' PNG'+(scale<1?'，超大图片已按比例缩小':''))
 }catch{toast('导出失败，请换用较小的照片或桌面浏览器',4000)}
 finally{cv.width=cv.height=1;button.disabled=false}
}
$('download').disabled=true;$('download').onclick=output;
bindRig();
   $('shareLink').onclick=async()=>{
     // Preserve the project directory on subpath deployments. Never copy search parameters or fragments.
     const url=new URL('./',location.href).href;
     try{await navigator.clipboard.writeText(url);toast('已复制公开工具链接，不含当前照片或设置',3600)}
     catch{$('publicURL').value=url;$('shareBox').showModal();$('publicURL').select()}
   };
   $('closeShare').onclick=()=>$('shareBox').close()


const samplePortrait=()=>load('demo.webp','示例人像 · AI 生成',true);
$('demo').onclick=samplePortrait;samplePortrait();
