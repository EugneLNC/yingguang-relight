/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
/* Offline relighting regression. Run with Node.js, sharp and @napi-rs/canvas. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),sharp=require('sharp');
const {createCanvas,loadImage}=require('@napi-rs/canvas'),{pathToFileURL,fileURLToPath}=require('node:url');
const strip=process.argv[2]==='--strip';
const dist=(!strip&&process.argv[2])||path.resolve(__dirname,'../docs');
globalThis.require=require;
globalThis.__dirname=path.join(dist,'engine');
const js=k=>fs.readFileSync(path.join(dist,k+'.js'),'utf8');
const html=fs.readFileSync(path.join(dist,'index.html'),'utf8');
const app=js('app');
const scripts=[...html.matchAll(/<script src="(\w+)\.js">/g)].map(m=>m[1]);
for(const name of [...app.matchAll(/\$\('([\w-]+)'\)/g)].map(m=>m[1])){
 assert(html.includes('id="'+name+'"'),'missing element '+name)
}
const document={querySelector:()=>null,baseURI:pathToFileURL(dist+'/').href,createElement:()=>createCanvas(1,1)};
const fromEngine=async url=>{
 const f=fileURLToPath(url);
 assert(f.startsWith(path.join(dist,'engine/')));
 return new Response(fs.readFileSync(f));
};
const {Light,Mesh,Landmarks,Setups,polar}=Function('document','fetch',scripts.slice(0,scripts.indexOf('light')+1).map(js).join('\n')+
 '\n'+app.slice(app.indexOf('const d2r='),app.indexOf('function toPolar('))+js('setups')+
 '\nreturn {Light,Mesh,Landmarks,Setups,polar:toXYZ}')(document,fromEngine);
const mean=(a)=>a.reduce((x,y)=>x+y,0)/a.length;
async function check(file){
 const filePath=path.join(dist,file),img=await loadImage(filePath),key=file.split('.')[0];
 const matte=await Mesh.foreground(img);
 assert(matte.alpha.some(x=>x>.95)&&matte.alpha.some(x=>x<.05));
 const original=Landmarks[key];
 const auto=await Mesh.estimate(img,null);
 assert(auto, 'should locate a face');
 for(const scale of (strip?['full']:['quick','full','generic','manual'])){
   const h=scale==='full'?1440:scale==='quick'?492:640;
   const {data,info}=await sharp(filePath).resize({height:h}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
   const w=info.width,src=new Uint8ClampedArray(data),p=Light.base(src,w,h);
   p.quality=h<600?118:h>740?216:128;
   const model=original?Mesh.define(original,w,h,key):auto;
   p.matte=scale==='manual'?null:matte;
   p.model=scale==='manual'?null:scale==='generic'?auto:model;
   const f=(p.model||model).f;
   Light.shape(p,f);
   const render=(s,pass)=>Light.render(p,{...s,face:f},pass);
   const neutral={lights:[],delight:0,exp:0,bg:0,shade:0};
   assert(Buffer.from(render(neutral)).equals(data),'identity failed');
   const context=Setups.analyze(p,f),looks=Setups.make(context,true);
   assert.equal(context.valid,scale!=='manual');
   if(strip){
     // Render the exact public sample with the browser engine; no private fixtures.
     const preview=[];
     const width=340,height=400,gap=4;
     const cx=Math.round(f.x*w),cy=Math.round(f.y*h);
     const rect={left:cx-350,top:cy-406,width:700,height:824};
     for(const [i,id] of ['original','shell','split','gel'].entries()){
       const raw=i===0?data:Buffer.from(render(looks.find(l=>l.id===id)));
       const input=await sharp(raw,{raw:{width:w,height:h,channels:4}}).extract(rect)
         .resize(width,height).png().toBuffer();
       preview.push({input,top:0,left:i*(width+gap)})
     }
     await sharp({create:{width:4*width+3*gap,height,channels:3,background:'#151518'}})
       .composite(preview).webp({quality:92}).toFile(path.join(__dirname,'../assets/lighting.webp'));
     console.log('Wrote public preset comparison');return;
   }
   const side=looks.find(l=>l.id==='side');
   const natural=render(looks[0]).slice();
   assert(!Buffer.from(natural).equals(data));
   for (const s of looks){
     const out=render(s);
     assert(p.gains.every(Number.isFinite));
     for(let i=3;i<out.length;i+=4)assert.equal(out[i],src[i]);
   }
   for(const pass of ['depth','shadow','albedo'])render(side,pass);
   assert(Buffer.from(render(looks[0])).equals(Buffer.from(natural)),'diagnostic changed photo');
   const tile=src.slice();
   for(let y=0;y<h;y+=96)Light.applyTile(p,tile.subarray(y*w*4,(y+96)*w*4),w,h,y);
   assert(Buffer.from(tile).equals(Buffer.from(natural)),'preview versus export');
   const measure=(az,dist,shadow=80)=>{
     const l=polar({...side.lights[0],az,dist,shadow});
     render({...side,lights:[l]});
     const sides=[[],[]];
     for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
       const dx=(x/w-f.x)/f.rx,dy=(y/h-f.y)/f.ry;
       if(Math.abs(dx)<.63&&Math.abs(dx)>.12&&Math.abs(dy)<.3)sides[+(dx>0)].push(p.gains[3*i+1]);
     }
     const [left,right]=sides.map(mean);
     return {contrast:left-right,gain:(left+right)/2}
   };
   const left=measure(-54,2.7),right=measure(54,2.7),close=measure(-43,1.8),far=measure(-43,4.8);
   assert(left.contrast>right.contrast+.07,'lateral direction');
   assert(close.gain>far.gain+.08,'distance');
   measure(-66,2.4);
   assert(p.geo.map.some(v=>v>.02),'missing cast shadow');
   measure(-66,2.4,0);
   assert(p.geo.map.every(v=>v===0),'shadow disabled');
   assert(Buffer.from(src).equals(data),'source changed');
   if(scale==='full'){
     // Measure actual response from the renderer, removing global brightness
     // by differencing locations on the same photograph in log space.
     const geo=p.geo,verts=geo.vertices;
     const left=Math.max(0,Math.floor(w*(f.x-f.rx))),top=Math.max(0,Math.floor(h*(f.y-f.ry)));
     const rw=Math.min(w-left,Math.ceil(w*2*f.rx)),rh=Math.min(h-top,Math.ceil(h*2*f.ry));
     const crop=Light.region(p,geo,left,top,rw,rh,Math.max(rw,rh));
     render(side);Light.render(crop,side,'photo',geo);
     for(let y=0;y<rh;y++){
       const off=4*((y+top)*w+left);
       assert(Buffer.from(crop.out.subarray(y*rw*4,(y+1)*rw*4)).equals(Buffer.from(p.out.subarray(off,off+4*rw))),'crop and full exposure disagree');
     }
     const probes=[[174,236,198,217],[399,456,420,437],[101,36,142,120],[330,266,371,349],
       [56,157,158],[286,384,385],[4,5],[2,164]].map((tags,k)=>{
       const acc=[];
       for(let j=0;j<crop.n;j++){
         const x=crop.uv[j*2],y=crop.uv[j*2+1];
         const i=Math.round(y)*geo.N+Math.round(x);
         if(!x||geo.mask[i]<.64||crop.data[j*4+1]<18)continue;
         const u=(x-geo.half)*geo.du,v=(y-geo.half)*geo.du*geo.ar;
         if(tags.some(id=>Math.hypot(verts[id][0]-u,verts[id][1]-v)<(k===2||k===3?.051:.032)))acc.push(j)
       }
       assert(acc.length>4,'insufficient landmark coverage');return acc
     });
     // Exposure stops must use decoded linear luminance. Comparing the
     // encoded green multiplier biases results when the input key is strong.
     const lin=Float64Array.from({length:256},(_,v)=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4);
     const logY=(d,i)=>Math.log2(Math.max(.00001,.2126*lin[d[i*4]]+.7152*lin[d[i*4+1]]+.0722*lin[d[i*4+2]]));
     const probe=(a,e,shadow=80,preset=null)=>{
       const lamp=Setups.lamp(a,e,90,5200,48,142,shadow,2.9);
       Light.render(crop,preset||{...side,lights:Setups.reorient([lamp],null,context)});
       const [nl,nr,cl,cr,el,er,tip,under]=probes.map(ids=>mean(ids.map(i=>logY(crop.out,i)-logY(crop.data,i))));
       return {nose:nl-nr,cheek:cl-cr,eye:.5*(cl+cr-el-er),tip:tip-under}
     };
     const fromLeft=probe(-56,19),fromRight=probe(56,19),up=probe(0,62),flat=probe(0,5);
     // Compare each direction to the same frontal light. Subtracting
     // this reference cancels asymmetric exposure already in the photo.
     // Keep an upper bound too: a thin stripe down the nose should not
     // be the main source of separation between two light directions.
     for(const part of ['nose','cheek']){
       const a=fromLeft[part]-flat[part],b=flat[part]-fromRight[part];
       assert(a>.43&&b>.43&&a<1.23&&b<1.23,part+' must change sides without excessive contrast');
     }
     for(const s of [fromLeft,fromRight]){
       const local=(s.nose-flat.nose)-(s.cheek-flat.cheek);
       assert(Math.abs(local)<.25,'nose contrast out of proportion to cheek gradient');
     }
     const eyeChange=up.eye-flat.eye,tipChange=up.tip-flat.tip;
     assert(eyeChange>.065&&eyeChange<.30&&tipChange>.21&&tipChange<.56,'upper light should model eyes and nose gently');
     const response=id=>probe(0,0,0,looks.find(l=>l.id===id));
     for(const id of ['soft','studio','side']){
       const s=response(id),soft=id==='soft';
       assert(Math.abs(s.nose-s.cheek)<(soft?.15:.32),id+' leaves a stripe on the nose');
       assert(Math.abs(s.tip)<(soft?.065:.225),id+' creates an under-nose band');
     }
     probe(-55,24,95);const shadowed=crop.out.slice();
     probe(-55,24,0);
     let changed=0;
     for(let j=0;j<crop.n;j++){
       const u=(crop.uv[j*2]-geo.half)*geo.du,v=(crop.uv[j*2+1]-geo.half)*geo.du*geo.ar;
       if(Math.hypot(u-verts[4][0],v-verts[4][1])<.18&&crop.out[4*j+1]-shadowed[4*j+1]>5)changed++
     }
     assert(changed>=10,'no cast shadow near the nose');
     console.log(file,'direction, elevation, local cast, tonal bounds and full-resolution crop passed');
   }
   if(scale==='quick'){
     const times=[];
     for(let i=0;i<28;i++){
       const t=performance.now();render({...side,lights:[polar({...side.lights[0],az:i*4-56})]});
       times.push(performance.now()-t);
     }
     console.log('Quick preview',w,h,'median ms',times.sort((a,b)=>a-b)[14].toFixed(2))
   }
   console.log(file,scale,'ok')
 }
}
check('demo.webp').catch(e=>{console.error(e.stack?.slice(0,450));process.exitCode=1});
