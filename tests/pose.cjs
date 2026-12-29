/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
// Run with Node.js. Reproject the standard landmarks with known rotations
// to verify the conventions independently from any particular portrait.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.resolve(__dirname,'../docs/setups.js'),'utf8');
const {S,anchors}=Function(source+';return {S:Setups,anchors:'+source.split('const anchors=')[1].split(';')[0]+'}')();
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
const axes=['x','y','z'];
const angles=(a,b,c)=>{
  const rad=Math.PI/180;
  const f={x:.5,y:.5,rx:.24,ry:.3,roll:c,nx:.5,ny:.56};
  const vertices=Array(478).fill(null);
  for(const [id,x,y,z] of anchors){
    const h=y*Math.cos(b*rad)+z*Math.sin(b*rad),d=z*Math.cos(b*rad)-y*Math.sin(b*rad);
    const X=x*Math.cos(a*rad)+d*Math.sin(a*rad),Z=d*Math.cos(a*rad)-x*Math.sin(a*rad);
    vertices[id]=[X/15,-h/18.75,.14+.79*Z/15]
  }
  return S.pose({model:{vertices,f},w:600,h:600},f)
};
const fixed=S.make({},false);
assert.deepEqual([1,2,3].map(n=>fixed.filter(s=>s.count===n).length),[7,6,6]);
assert.equal(new Set(fixed.map(v=>v.id)).size,19);
const missing=S.analyze({model:null},{});
assert.equal(missing.valid,false);
assert.deepEqual(S.make(missing,true),fixed);
let count=0;
for(const a of [-52,-28,-9,0,9,28,52])for(const b of [-26,0,24])for(const c of [-27,0,21]){
  const pose=angles(a,b,c);assert(pose.valid);near(pose.yaw,a);near(pose.pitch,b);near(pose.roll,c);
  const context={...pose,balance:a/42,peak:.49};
  const recipes=S.make(context,true);
  assert.deepEqual(S.make(context,false),fixed);
  for(const n of [1,2,3])assert.equal(recipes.filter(s=>s.count===n&&s.recommend).length,1);
  for(const s of recipes){
    assert.equal(s.lights.filter(l=>l.on&&l.power>0).length,s.count);
    const local=S.reorient(s.lights,context,null);
    const back=S.reorient(local,null,context);
    const swap=lights=>S.reorient(lights,context,context,true);
    const double=swap(swap(s.lights));
    s.lights.forEach((l,i)=>{
      near(l.dist,Math.hypot(l.x,l.y,l.z));
      for(const k of axes){near(back[i][k],l[k]);near(double[i][k],l[k]);assert(Math.abs(l[k])<=6)}
      if(i===0)assert(l.z>0&&l.y>0);
    });
    count++
  }
  if(Math.abs(a)>6){
   const pick=id=>S.reorient(recipes.find(s=>s.id===id).lights,context,null)[0];
   assert(pick('short').x*a>0&&pick('broad').x*a<0);
  }
}
console.log('Passed 63 known rotations and',count,'rig transforms, including fixed, follow, mirror and save/reload.');
