/* SPDX-License-Identifier: CPAL-1.0
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the “License”); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://github.com/EugneLNC/yingguang-relight/blob/main/LICENSE. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an “AS IS” basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
The Original Code is Yingguang Relight.
The Initial Developer of the Original Code is EugneLNC. All portions of the code written by EugneLNC are Copyright (c) 2026 EugneLNC. All Rights Reserved.
Third-party materials retain their own terms. See docs/engine/NOTICE.txt. */
// MediaPipe short-range BlazeFace. Inputs are the detector's raw outputs.
// Coordinates are relative to the 128x128 square including any letterbox.
const Blaze = {
  decode(boxes,scores) {
    if(!boxes||!scores||boxes.length!==896*16||scores.length!==896)return null;
    const hits=[];
    let top;
    for(let i=0;i<896;i++){
      const logit=scores[i];
      if(!(logit>=-.4054651))continue;  // p >= 0.40
      const p=1/(1+Math.exp(-logit));
      const n=i<512?16:8,cell=i<512?i>>1:Math.floor((i-512)/6);
      const j=16*i,ax=((cell%n)+.5)/n,ay=(Math.floor(cell/n)+.5)/n;
      const x=ax+boxes[j]/128,y=ay+boxes[j+1]/128;
      const w=boxes[j+2]/128,h=boxes[j+3]/128;
      if(!(x>=0&&x<=1&&y>=0&&y<=1&&w>.02&&h>.02))continue;
      const hit={x,y,w,h,p,dx:boxes[j+6]-boxes[j+4],dy:boxes[j+7]-boxes[j+5]};
      hits.push(hit);if(!top||p>top.p)top=hit;
    }
    if(!top)return null;
    // Fuse overlapping candidates from the highest-scoring detection.
    let total=0,x=0,y=0,size=0,dx=0,dy=0;
    for(const b of hits){
      const dw=Math.min(top.x+top.w/2,b.x+b.w/2)-Math.max(top.x-top.w/2,b.x-b.w/2);
      const dh=Math.min(top.y+top.h/2,b.y+b.h/2)-Math.max(top.y-top.h/2,b.y-b.h/2);
      if(dw<=0||dh<=0||dw*dh<.30*(b.w*b.h+top.w*top.h-dw*dh))continue;
      x+=b.p*b.x;y+=b.p*b.y;size+=b.p*b.w;dx+=b.p*b.dx;dy+=b.p*b.dy;total+=b.p;
    }
    return total?{x:x/total,y:y/total,size:size/total,angle:Math.atan2(dy,dx)}:null;
  }
};
