"""Every piece the bridge, flight and civilian messages are built from. Writes corpus.json: [{who,text,say}]"""
import json, sys, re
from itertools import permutations
SYS=['Gwynedd','Niven','Ghorah Khar','Heaven’s Gate','Pembroke','Tesla']
PORT=['Lark','Pelican','Mirage','Halo','Keel','Aurora']
HAUL=['Mistral','Aster','Kestrel','Seabird','Argo','Harrier']
WING=['Hobbes','Spirit','Stingray','Jazz','Doomsday','Downtown','Shadow','Maverick']
TEAM=['Alpha','Bravo','Gold']
QUOTE={'Hobbes':'You held your place beside me. I will remember that.','Spirit':'I knew where you would be, even before I looked.',
'Stingray':'Next time I get there first.','Jazz':'We might make a duet of this yet.','Doomsday':'One more trip we were never going to survive.',
'Downtown':'Same wing tomorrow? I know those turns now.','Shadow':'Good to hear a familiar voice out there.','Maverick':'You kept the formation tight all the way home.'}
STAGE=['Mayday','Engine surge','Priority recovery','Deck team ready','Escorted return','Final approach','Shutdown','Inspection',
*[c+' repair' for c in ['Regulator','Coolant pump','Power bus','Turbine','Turret drive','Thruster gimbal']],'Power test']
NUM=['No','One','Two','Three','Four','Five','Six']
out=[]
def add(who,text,say=None):out.append({'who':who,'text':text,'say':say or text})
A='Angel'
for t in ['Continuous patrol, Captain. I’ll rotate the flights.','All flights, return to base. Report aboard for jump.',
 'I’ll detail a rested crew for another run.','Flight stood down.','Resting the flight crews. Recommend holding position.',
 'No serviceable pair. Awaiting deck clearance.','Other aircraft unavailable.','Both cleared for duty.','Recalled.','Emergency.','Fuel reserve.','Left behind.']:add(A,t)
add(A,'Relief in 36 seconds.','Relief in thirty-six seconds.')
for t in TEAM:add(A,t+' on station.')
for p in WING:
 add(A,p+' prefers this assignment.');add(A,p+' needs rest.');add(A,p+' takes the seat.')
 for q in WING:
  if p!=q:add(A,f'{p} and {q},')
for t in ['contact check.','convoy escort.','sector survey.']:add(A,t,t[0].upper()+t[1:])
E=E_='Major Edmond'
for s in SYS:add(E,s+'.')
for i,n in enumerate(NUM):add(E,f'{i} ready on deck.',n+' ready on deck.')
for s in STAGE:add(E,s+'.')
for t in TEAM:
 for x in ['Contact check','Convoy escort','Sector survey','nav patrol']:add(E,f'{t} on {x}.',f'{t} on {x.lower()}.')
 add(E,f'Recalling {t} for priority service.')
for h in HAUL:add(E,f'Intercepting {h}.')
for p in ['Wayfarer','Vigilant','Prospect','Dawn','Cedar','Beacon']:
 add(E,f'Captain, divert our survey flight or relay to TCS {p}?',f'Captain, divert our survey flight or relay to T.C.S. {p}?');add(E,f'TCS {p} has the call.',f'T.C.S. {p} has the call.')
for p in WING:add(E,f'Priority lane reserved for {p}.')
for t in ['Carrier defense active.','Monitoring local traffic.','Escort authorized. Angel has the coordinates.','Request relayed to the relief carrier.',
 'Command transferred. Relaying the call to local traffic.','Keeping our survey on schedule.','Sparks, stand by.']:add(E,t)
for s in STAGE:add('Shaw',s+' under way.')
for p in WING:add('Shaw','Waiting for '+p+',');add('Shaw',p+',')
for s in SYS:add('Shaw',f'Pilots stranded. Return to {s} for recovery.')
for t in ['Jump sequence in progress.','Reserve the approach lane.','Wait for Sparks to release the deck.','Priority service pending. Hold departure.',
 'Drive too hot. Reduce drive power.','All local flights aboard. Cleared for jump.']:add('Shaw',t)
for h in HAUL:add('Costa',f'Plotting an intercept with {h}.');add('Park',f'Rendezvous complete. Holding near {h}.')
for s in SYS:
 add('Costa',f'Arriving in {s}.')
 add('Tolwyn',f'Resume relief operations in {s}.');add('Tolwyn',f'Proceed to {s}.')
for t in ['Intercept cancelled by new orders.','Holding station at the assigned nav point.']:add('Park',t)
for t in ['I’ll balance drive and deck loads.','Returning power control to you.','Routing power to deck operations.','Restoring drive power.']:add('Iqbal',t)
for t in ['Concordia, you have the conn.','Their relief allocation takes priority.']:add('Tolwyn',t)
for p,h in zip(PORT,HAUL):
 add(h,'Concordia, our tender has lost its navigation fix. Request immediate escort.')
 add(h,f'Cargo received at {p} Terminal. Thank you, Concordia.')
 add(h,f'Transfer complete. {h} convoy jumping out. Thank you, Concordia.')
 add(p+' Terminal',f'{h} convoy secured at {p} Terminal. Beginning transfer.')
for w in WING:
 for q in WING:
  if q!=w:add(w,q+',');add(w,f'Thanks for covering my return, {q}.')
 add(w,QUOTE[w])
 for n,s in zip(range(3,40,4),['three','seven','eleven','fifteen','nineteen','twenty-three','twenty-seven','thirty-one','thirty-five','thirty-nine']):add(w,f'that makes {n} together.',f'That makes {s} together.')
 for t in ['See you on the Observation Deck.','Contact in sight. Checking the transponder.','At Nav One. Beginning sweep.','Moving alongside.']:add(w,t)
 for p,h in zip(PORT,HAUL):
  add(w,h+' in sight.');add(w,f'Escort formed on {h}.');add(w,f'Bringing the convoy in to {p} Terminal.')
for t in ['Attention, all hands! Battle stations! This is not a drill!','You are cleared to land.','Stay in a parked orbit.','ALS linked and engaged. Three, two, one, mark!','All stations reporting ready for Jump.']:
 add(E_,t,t.replace('ALS','A.L.S.').replace('Jump','jump'));out[-1]['whole']=True
assert len({(x['who'],x['text']) for x in out})==len(out)
json.dump(out,open(sys.argv[1],'w',encoding='utf8'),ensure_ascii=False,indent=0)
from collections import Counter
print(len(out),Counter(x['who'] for x in out))
