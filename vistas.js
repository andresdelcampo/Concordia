// Stable seeds preserve planet placement and lighting independently of system order.
export const sky=(seed,name,surface,cloud,dust,ground,air,rings=false)=>({seed,name,surface,cloud,dust,ground,air,rings})
// In systems.js order.
export const vistas=[
 sky(0,'Gwynedd rings','classic',0x438eff,0xbe7869,0xaccfee,0x49adff,true),
 sky(3,'Copper dunes','rock',0xff7939,0xe6b473,0xe58347,0xffae5c),
 sky(7,'Cobalt deep','gas',0x3672ff,0x985aff,0x648aff,0x508aff,true),
 sky(10,'Rosewater','ocean',0xf267a3,0x954aad,0xe19482,0xfa8ac3),
 sky(14,'Sunlit seas','ocean',0x258db0,0xffc758,0x98b44e,0x6fcdff),
 sky(17,'Viridian giant','gas',0x3cd865,0x178aa8,0x52d6ae,0x46ffcc),
 sky(23,'Ember reach','gas',0xff5a2e,0x8a2a3c,0xc9744a,0xff8a4a,true)
]
