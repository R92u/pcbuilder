const mm=value=>Number.parseFloat(value)/100;

export function chairDimensions(p){
 const [width,depth,height]=p.dimensions.map(v=>v/100),s=p.specs;
 const seatHeight=mm(s['Высота сиденья (мин), мм']||s['Высота сиденья'])||4.5;
 const thickness=mm(s['Толщина сиденья, мм']||s['Толщина сиденья'])||1.1;
 const seatWidth=mm(s['Ширина сиденья (внешняя), мм']||s['Сиденье (Ш × Г)'])||5.3;
 const seatDepth=mm(s['Глубина сиденья, мм'])||(p.id.startsWith('zone51-core')?5.3:Math.min(depth-.38,4.85));
 const backWidth=mm(s['Ширина спинки (внешняя), мм']||s['Спинка (Ш × В)'])||seatWidth;
 const [aw,ad]=String(s['Подлокотники (ШхГ), мм']||s['Подлокотники']).match(/\d+\s*[xх×]\s*\d+/i)?.[0].split(/[xх×]/i).map(mm)||[];
 const armSpec=mm(s['Подлокотники (В) (мин), мм']);
 const armHeight=armSpec?(armSpec<seatHeight?armSpec+seatHeight:armSpec):seatHeight+1.95;
 const wheel=mm((s['Колеса']||s['Колёса'])?.match(/\d+(?=\s*мм)/)?.[0])||.6;
 const radius=mm(s['Радиус основания'])||0;
 const armWidth=aw||Math.min((width-seatWidth)/2,.91);
 return {width,depth,height,radius,seatHeight,seatWidth,seatDepth,thickness,backWidth,
  armHeight,armWidth,armDepth:ad||2.7,wheel,seatBase:seatHeight-thickness};
}
