/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const page=read('docs/index.html');
const url='https://github.com/EugneLNC/yingguang-relight';
const license=read('LICENSE');
assert.equal(read('docs/LICENSE.txt'),license);
assert(license.includes('Attribution URL: '+url));
assert(license.includes('Display of Attribution Information is required in Larger Works'));
const anchor=page.match(/<a class="project-credit"[^>]*>[\s\S]*?<\/a>/)?.[0];
assert(anchor && anchor.includes('href="'+url+'"') && anchor.includes('© 2026 EugneLNC') && anchor.includes('Yingguang Relight'));
for(const item of page.matchAll(/(?:src|href)="([^"]+)"/g)){
 if(item[1]===url)continue;
 assert(!item[1].startsWith('/') && !item[1].includes('..'),'unexpected dependency');
 assert(fs.statSync(path.join(root,'docs',item[1])).isFile(),item[1]);
}
const landmarks=Function(read('docs/landmarks.js')+';return Landmarks;')();
assert.deepEqual(Object.keys(landmarks).sort(),['fill','triangles']);
for(const face of Object.values(landmarks).flat())
 assert(face.length===3 && face.every(x=>Number.isInteger(x) && x>=0 && x<478));
const paths=fs.readdirSync(path.join(root,'docs'),{recursive:true}).map(p=>p.replaceAll('\\','/'));
assert.deepEqual(paths.filter(p=>/\.(png|jpe?g|webp|avif|heic|gif)$/i.test(p)),['demo.webp']);
assert(!paths.some(p=>p.startsWith('.openai')||p.endsWith('.env')));
const app=read('docs/app.js');
const subpath="https://example.org/yingguang-relight/";
const share=app.match(/const url=(new URL\('\.\/',location.href\)\.href);/);
assert(share);
for(const href of [subpath,subpath+'index.html?file=local#edit']){
 assert.equal(Function('location','return '+share[1])({href}),subpath);
}
for(const p of ['docs/index.html','docs/light.js','docs/setups.js','docs/edit.css','tests/pose.cjs']){
 assert(read(p).includes('SPDX-License-Identifier: CPAL-1.0'),p);
}
console.log('Attribution, local dependencies, public fixtures and subpath sharing passed.');
