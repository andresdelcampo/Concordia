// Every pilot fights in their own way. The pictures come from Wing Commander
// II: Hobbes never leaves a wingman, Stingray wants the kill for himself, Jazz
// plays to the gallery, Doomsday expects to die and stays in, Shadow is nearly
// home and careful.
//
// guard: how far off they see a wingman in trouble. quit: how early they break
// off when hit (1 is the book). aim: degrees off the nose at which they open
// fire. share: how readily they go for their wingman's target (below 1, they
// would rather have that one). chase, head, evade: favourite manoeuvres, as
// numbered in dogfight.js. skill: 0 to 1, what years of this have taught them.
const book={guard:1,quit:1,aim:11,share:1.6,skill:0}
const tempers={
 Hobbes:{guard:1.9,share:2.2,aim:10,skill:.25,chase:[26,26,40],evade:[16,9,8,15]},
 Spirit:{aim:8,skill:.25,guard:1.3,chase:[40,26],evade:[8,15,9,16]},
 Stingray:{share:.75,guard:.7,quit:.85,aim:12,skill:.2,chase:[29,40],evade:[16,11,9,12]},
 Jazz:{aim:11,skill:.2,guard:.8,chase:[31,40,39],head:[31],evade:[38,14,15,24]},
 Doomsday:{quit:.45,aim:12,skill:.1,chase:[29,40],head:[29],evade:[9,12,15]},
 Downtown:{aim:14,skill:.05,chase:[12,29,41],head:[29],evade:[24,13,7,17]},
 Shadow:{quit:1.45,aim:9,skill:.1,guard:1.2,chase:[40,26],head:[46,41],evade:[21,17,8,24]},
 Maverick:{guard:1.5,quit:.8,aim:10,skill:.4,chase:[40,26],head:[29,31],evade:[16,9,38,11]}
}
// The cats' best, and the Imperial Guard.
const claws={chase:[40,26,29],head:[29,31,38],evade:[16,9,12,38,11]}

for(const [k,t] of Object.entries(tempers))tempers[k]={...book,...t}
export const temperOf=p=>p&&tempers[p.callsign]||book
// Kills teach as well, up to a point.
export const skillOf=p=>Math.min(.6,temperOf(p).skill+Math.min(.2,(p?.career?.kills??0)*.01))
export const clawsOf=a=>a.ace?claws:null
