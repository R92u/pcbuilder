import {BufferGeometry,Float32BufferAttribute,Color} from './vendor/three.module.js';

// All static faces of the duct use one indexed mesh. The bead rises from the
// front face instead of burying the inner half of a torus beneath the plastic.
export function fanDuct(size,depth,housing,trim,bead=true){
 const front=depth/2-.004,back=-front,inner=size*.408,outer=size*.455;
 const count=44,points=[],normals=[],uv=[],colors=[],indices=[];
 const finish=new Color(housing),lip=new Color(trim);
 function band(r,z,nr,nz,m,next=false){
  const first=points.length/3,step=count+1;
  for(let i=0;i<=count;i++){
   const a=2*Math.PI*i/count,c=Math.cos(a),s=Math.sin(a);
   points.push(r*c,r*s,z);normals.push(c*nr,s*nr,nz);
   uv.push(i/count,(z-back)/(2*front));colors.push(m.r,m.g,m.b);
   if(next&&i<count){
    const j=first+i;
    indices.push(j-step,j-step+1,j,j,j-step+1,j+1);
   }
  }
 }
 band(outer,back,1,0,finish);band(outer,front,1,0,finish,true);
 band(outer,front,0,1,finish);
 if(bead){
  band(size*.440,front,0,1,finish,true);
  band(size*.440,front,1,0,lip);
  band(size*.435,front+.011*size,.68,.733,lip,true);
  band(size*.425,front+.016*size,0,1,lip,true);
  band(size*.415,front+.011*size,-.68,.733,lip,true);
  band(inner,front,-1,0,lip,true);
 }else band(inner,front,0,1,finish,true);
 band(inner,front,-1,0,finish);band(inner,back,-1,0,finish,true);
 band(inner,back,0,-1,finish);band(outer,back,0,-1,finish,true);
 const g=new BufferGeometry();
 for(const [name,values,n] of [['position',points,3],['normal',normals,3],['uv',uv,2],['color',colors,3]])g.setAttribute(name,new Float32BufferAttribute(values,n));
 g.setIndex(indices);return g;
}
