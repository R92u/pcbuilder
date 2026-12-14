import * as THREE from 'three';
let grain;

// Shallow triangles can cover a subpixel sample outside their interpolated
// depth plane. Bias by a subpixel of slope, never by a fixed world distance.
// Labels and other intentionally offset layers keep their own bias.
export function solidDepth(material){
 if(!material.transparent&&!material.polygonOffset){
  material.polygonOffset=true;
  material.polygonOffsetFactor=.7;
 }
 return material;
}
export function hardwareFinish(material){
 if(!grain){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
  const c=canvas.getContext('2d'),pixels=c.createImageData(256,256);let seed=7621;
  for(let i=0;i<pixels.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const value=206+(seed%38);pixels.data.set([value,value,value,255],i);}
  c.putImageData(pixels,0,0);grain=new THREE.CanvasTexture(canvas);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(3,3);
 }
 material.roughnessMap=grain;material.bumpMap=grain;material.bumpScale=.002;return solidDepth(material);
}
