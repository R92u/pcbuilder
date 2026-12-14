// Distances in mm from the PCB rear and top edges, read from the layout
// drawings in research/board-io.json. Values are rounded to the nearest mm.
// [socket rear, socket top, first DIMM, DIMM top offset to center,
// main PCIe row (1-based), M.2 socket from rear, other slots (negative = x1)]
const b550=[126,90,182,89,2,154,[-4,5,-7]];
const b650=[125,91,184,92,3,150,[-6,7]];
const vdh=[124,74,181,75,1,132,[-3,-4]];
const hdv=[108,90,166,89,2,79,[-1]];
const b760=[126,91,185,93,2,151,[5,-6]];
export const boardMounts={
 b550,b650,
 'b760m-p-ddr4':[125,81,184,81,1,59,[-3,-4]],
 'b760-p-wifi':[124,93,184,93,2,153,[3,5,6,-7]],
 'b550-tomahawk':b550,'b550m-pro-vdh-wifi':vdh,
 'b650-tomahawk-wifi':[125,91,184,92,2,149,[5,-7]],
 'b650m-a-wifi':[126,90,183,91,2,65,[-3,4]],
 'mpg-b550-gaming-plus':b550,'b550m-pro-vdh':vdh,'mpg-b550-gaming-edge-wifi':b550,
 'pro-b650-p-wifi':[125,91,184,92,2,150,[4,5,7]],
 'b650-gaming-plus-wifi':b650,
 'mag-b760-tomahawk-wifi-ddr4':b760,'mag-z790-tomahawk-wifi':[128,86,184,89,2,150,[-5,7]],
 'prime-b550m-a':[130,92,183,92,2,151,[-3,-4]],
 'tuf-b650-plus-wifi':[127,92,183,91,2,146,[-4,5]],
 'b650-eagle-ax':[127,95,184,95,2,147,[5,6,7]],
 'b550m-aorus-elite':[114,82,179,82,2,143,[-3,4]],
 'a520m-a-pro':[111,74,168,83,2,118,[-1]],
 'h610m-e-ddr4':[107,78,161,83,1,121,[-4]],
 'a320m-hdv-r4':hdv,'b450m-hdv-r4':hdv
};
// [24-pin Y, EPS Z, CPU fan Z, pump Z, audio Z, USB2 Z,
//  front panel Z, USB3 Y, intake Y, exhaust Y, exhaust Z] in mm.
// Zero pump uses a system fan connector. The two case leads then
// terminate at a shared PWM splitter. Distances use the same PCB datum.
const pro=[105,50,184,197,23,146,222,149,28,143,48];
const budget=[90,35,149,0,15,192,184,142,24,150,38];
const proVdh=[74,47,155,223,24,154,190,130,26,145,35];
const gaming=[100,48,178,191,24,146,226,146,35,138,48];
export const headerMounts={
 b550:pro,b650:[101,47,177,190,23,163,232,148,42,161,22],
 'b760m-p-ddr4':[79,50,154,0,21,160,217,137,19,144,31],
 'b760-p-wifi':[93,52,190,203,21,172,224,145,25,143,48],
 'b550-tomahawk':pro,'b550m-pro-vdh-wifi':proVdh,
 'b650-tomahawk-wifi':gaming,'b650m-a-wifi':[92,47,168,181,22,114,221,136,25,163,22],
 'mpg-b550-gaming-plus':pro,'b550m-pro-vdh':proVdh,'mpg-b550-gaming-edge-wifi':pro,
 'pro-b650-p-wifi':[90,47,181,194,24,144,222,140,38,161,22],
 'b650-gaming-plus-wifi':[101,47,177,190,23,163,232,148,42,161,22],
 'mag-b760-tomahawk-wifi-ddr4':[81,52,191,204,21,178,229,145,24,142,48],
 'mag-z790-tomahawk-wifi':[79,52,184,197,22,174,230,145,26,160,23],
 'prime-b550m-a':[87,48,175,188,23,148,220,136,27,155,24],
 'tuf-b650-plus-wifi':gaming,'b650-eagle-ax':[98,46,177,191,22,149,222,146,27,161,22],
 'b550m-aorus-elite':[76,48,153,0,22,121,195,139,23,153,24],
 'a520m-a-pro':[81,47,143,0,19,104,181,134,25,117,27],
 'h610m-e-ddr4':[91,39,150,0,21,138,179,143,24,148,30],
 'a320m-hdv-r4':budget,'b450m-hdv-r4':budget
};
export const graphicsRow=board=>(boardMounts[board?.id]?.[4]??2)-1;
