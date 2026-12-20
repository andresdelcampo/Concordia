// Cockpits by fighter type, in carrier units around each centred fighter:
// z of the seat, sill height, half length, half width and crown height of the
// canopy, the share of the crown left where it meets the spine behind (0 closes
// it to a point) and the slope of the sill towards the nose. The last is how
// far behind the glass the airframe's own painted canopy runs, to be covered in
// hull paint. The proportions follow the landing scenes of Wing Commander II.
export const seats=[
 [-1.5,-.035,.56,.148,.145,0,.1],
 [-1.925,-.052,.575,.165,.225,.97,.07,.45],
 [-.2,.045,.36,.122,.14,.85,.12],
 null,
 [-2.225,-.05,.675,.22,.232,.91,.08,.6],
 [-1.2,-.029,.45,.14,.15,0,.1]
]
// Room between the helmet and the old, taller glass.
export const sink=id=>.272-seats[id][4]
export const well=id=>Math.max(.15,sink(id)+.03)
