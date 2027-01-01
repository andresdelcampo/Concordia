## Campaign direction

The simulator follows TCS Concordia, CVS-65, in the main Wing Commander II campaign. Use WC2 and its two expansions as references for art, language and procedures, then Wing Commander I, manuals and novels. Expansion craft stay out of the main roster. Keep original additions identifiable in data, including Park, Costa, Iqbal and Shaw. Separate optional settings from the default campaign and keep game assets in the player’s own installation wherever possible.

Admiral Tolwyn leads the 14th Fleet and Angel commands the flight group. Persistent callsigns, faces, friendships and losses take priority over new ship systems. Concordia launches pairs from opposite rails. Traffic control clears returns, ALS handles the landing, and the Repair Deck handles turnaround. The Director uses low deck views, banking departures, location captions and close views of speakers.

Prioritize cockpit fidelity and crew interactions, followed by Broadsword and Epee fidelity, the three interiors, nav patrols with optional combat, fleet campaigns, then intelligent officers and VR.

The loadout command takes standard, strike or escort while the ship is idle. Concordia keeps one of each fighter type and a second Rapier in the racks. The eight remaining airframes stay in the hold. Loadout changes preserve tail IDs and service records. The wingOrder command accepts the available peaceful commands in campaign.js. Timings and world velocities retain the original simulation units. KPS conversion belongs to the presentation layer.

# Concordia simulation architecture

## Review and scope

The original flight equations, relay autopilot, deck paths and survey rules were already plain JavaScript with useful regression tests. Three.js assets, materials, interiors and postprocessing had separate modules. Those are good seams to keep. The original browser loop also had to invoke navigation, subdivide time, reassign power, reconcile deck changes and infer fighter attitude from the previous rendered frame. The root save was a carrier with a nested wing and a single deployment flag. That made independent orders and repeatable runs difficult.

This milestone moves operational decisions into the existing engine. The offline build, camera modes, art pipeline, controls, storage key and patrol scenario stay in place. There is no graphics runtime, wall clock, input device, network or language model in the simulation.

## Ownership and execution

- `sim.js` owns the world, command validation, clock, shared surveys, event delivery and save loading. `fresh()` creates one carrier group for the current scenario. `addCarrier(world, 'second')` adds another with its own helm, power and deck. Both start at the origin unless the scenario positions them differently. There is no player field. The browser currently displays the first carrier group only.
- `world.ships` contains one record per operational vessel. All have stable string IDs, kind, position in metres, velocity in m/s, heading and pitch in degrees. Heading zero faces negative Z. Positive heading turns toward positive X. Fighters reference a home carrier by ID. `complement(world, id)` returns live references in flight post order. Array order does not determine a fighter's identity or clearance priority.
- `flight.js` advances the helm, heat, propulsion and deck timer, then each fighter follows its own mission. A patrol request persists through waiting, departure and station keeping. Recovery takes effect after a committed launch. A committed landing finishes before redeployment. The deck timer and occupied lanes constrain clearances. Docked fighters occupy individual stands. The engine tracks steering velocity, turn rate, bank, holding stations and the transition between the approach and the stand. `hangar.js` opens corridors in the rendered hull and its shadow pass. The wing, interior and exterior cameras share the same scene and fighter instances. On the deck, `lean` derives pitch and bank from the acceleration and turn rate of the path, and a landing swings through 180 degrees almost in place as it settles. `landing-gear.js` holds the gear of each fighter type except the Ferret, which has none: `settled` gives the height and pitch at which it lies on its lower fins and nose. `tools/paint_ferret.py` applies WC2 colors to the original `Fighters.bin`, and then `tools/paint_variants.py` adds the Epee and Broadsword textures. `check-hangar.cjs` renders these maneuvers and measures hull clearances.
- `profiles.js` associates visual metadata with deck geometry in saved model order. Mesh loaders and camera transforms remain presentation concerns. Changing hull is an explicit scenario command that adapts incompatible flight phases while preserving IDs, assignments and survey progress. Changing camera sends no command.
- `main.js` translates controls, passes elapsed time, draws live telemetry, formats events, plays sound and stores JSON. Bridge and hangar views read the same records. Treat these references as read-only outside scenario construction and simulation code. The boundary is by convention, without per-frame copies.

## Using the engine

Run `npm run headless` for a 180-second example that prints JSON events and final telemetry. It runs with Node alone. A consumer can also import the engine directly.

```js
import {fresh, command, step, advance, restore} from './sim.js'

const world = fresh()
command(world, 'cv', {type: 'navigate', value: 0})
command(world, 'cv/1', {type: 'patrol'})
step(world, console.log)
advance(world, 10, 3, console.log)
const resumed = restore(JSON.stringify(world))
command(resumed, 'cv/1', {type: 'recover'})
advance(resumed, 60, 1, console.log)
```

Commands return false on rejection and apply immediately between ticks, including while paused. A carrier accepts `navigate` (zero-based relay), `heading` (0 to under 360), `speed` (0–48), `power` (system 0–2, value ±1) and `model` (deck index). Manual helm cancels navigation. `patrol` and `recover` target one fighter or every fighter assigned to a carrier. Future controllers can issue the same commands.

`step` advances one 60 Hz tick. `advance` takes elapsed seconds, a nonnegative multiplier and an optional event callback. Zero speed pauses. Fractional ticks carry forward. The browser caps elapsed time per frame at 200 ms to avoid large catch-up jumps. For replay, use identical initial state, tick counts and command order. Cross-platform floating point identity is untested.

Events carry tick, entity ID and type. Survey events include the relay index. Callbacks run during a tick. Record events and issue any resulting commands after stepping. Concordia keeps a bounded operational history in the carrier record.

Version 6 separates the six flight posts from the twelve airframes on deck and in the racks, six stand reservations and eight pilot records. Versions 2–5 and flat saves migrate through the existing loaders. Active aircraft inherit their previous sortie counts. Older pilots get experience credit for completed sorties. The loader reconstructs the spare reservation for an incident already under way. Deck coordinates now leave a clear transfer aisle aft, so older docked fighters align to the new marks on the next tick.

Version 5 adds officer records, orders, recent events, an incident scheduler and optional fighter faults. Older saves acquire the new defaults without changing their flight phases. Version 4 adds deck preparation ticks, wave-off progress and a retry flag to each fighter. Version 3 saves retain the standing order, formation timing, pilot records, turnaround timers, clock remainder, assignments, flight phases, sortie counts, deck timers and surveys. Version 2 saves inherit pilot IDs from stable deck slots and pilot sortie counts from their fighters. Legacy saves migrate on load, rounding to the nearest tick. Unreadable saves disable autosaving until explicit reset. Camera and playback settings remain session-local.

## The war

`war.js` keeps the carrier field `war`: a front per system (`hold`, `alert`, `ops`, `threat`), the next Kilrathi offensive, the named pilots, the days that passed and the state of K'tithrak Mang. It is plain JSON, drawn from a hash of a serial number, so replays stay exact. `validateWar` checks it on load, and older saves start with a new war.

An operation names a record of `wc2-data.js`, or of `extra` for fights outside that table. `fleet-orders.js` turns it into a route with `nav` and `record`, `warband.js` builds the enemy group, and `combat.js` and `strike.js` fight it as `s.skirmish`. `watchWar` follows the group, `verdict` judges the flight by its target, and `settleFlight` moves the front. Starbases carry `base`: they neither move nor leave, and `starbase(s)` supplies them while no assault is under way. Run `node test-war.mjs`.

A rescue is an operation with an `until` tick. `beacon` adds one on arrival, `borrowBomber` in `strike.js` puts a Broadsword under the lead, and `scan` on the route measures the tractor beam (`reelTicks`). `castaway` gives the pilot's position, and `rescue-view.js` draws the pilot, the beacon and the beam. It never counts as the system's decisive mission.

## Command watch

The six physical seats and their task strings remain in `ops.officers`. The optional version 6 carrier field `command` holds the decision records for those six roles plus fleet command and the deck chief. `command-watch.js` initializes new ships and backfills old saves after pilot identification. Each role has a domain, current intent, pending explanation and twelve recent actions. The shared journal keeps 96 entries with stable sequence numbers, simulation ticks, speakers, channels and optional broadcast times. Read `carrier.command.log` for these decisions, including synchronous queries made while paused. Existing physical events still go through the step callback and the separate 40-event ring.

`command(world,id,{type:'captain',value:'report'})` accepts Concordia orders. Values are `campaign`, `handover`, `report`, `delay`, `patrol`, `prepare`, `meet`, `repair` with a `tail` airframe ID, `power` with boolean `enabled`, and `escort` or `relay` during a pending diversion. Immediate delegated orders use the public command path and respect manual takeover. Ongoing helm, power and refit actions share the fleet controller's validated executor and order journal. Queries leave campaign ownership intact. Preparation reports readiness and reserves jump authorization for the captain.

1. Existing deck, watch, flight, jump and route controllers advance. `observe` updates careers at debrief before fleet accounting. `careers.js` keeps 16 recent results per pilot. Successful flights build shared experience, confidence and morale. Interrupted flights record setbacks. The planner ranks eligible pairs by service, preference, familiarity and confidence/morale, replacing resting crew with available reserves. Normal manual launches keep their existing rules.
2. `duty` checks departure and repair dependencies every tick, samples station intentions and the moving intercept every second, and revisits delegated power every five seconds. The fleet controller waits for repair release, a rested pair and any required diversion decision. On selected revisits a convoy requests help before the survey. An authorized escort advances the supply mission. A relay or timeout stores an aid timestamp on the port. The local auxiliary moves alongside the tender and back using the same clock as the other traffic.
3. Broadcast slots start at least five seconds apart. Duplicate lines within two minutes and excessive backlogs remain in the journal. Sparks stays off the radio. `signal` is read by the Director, instruments and browser. Recorded calls can interrupt browser speech. Camera choices, browser voices and external art never enter the simulation.

### Optional language provider

`advisor.js` supplies a host boundary. Pass only the JSON string from `briefing(world,id)` and the player's words to a provider. The provider returns text such as `{"type":"captain","value":"repair","tail":"cv/3"}`. `proposal(text)` rejects unknown intents, extra keys, invalid argument types and oversized responses. The host chooses whether and when to call `submit(world,id,text)`, which parses again and sends the order through `command` against current state. Never give a provider the world, a callback into the engine or access to the executor. Record accepted inputs and ticks for replay. No provider is installed or polled. The menu uses the same submission path.

## Relief campaign

The optional carrier command `{type:'fleet',value:true}` starts or resumes automatic operations. Send false to hand back command. The controller in `fleet-orders.js` issues ordinary helm, patrol and jump commands between ticks. A campaign assignment extends the existing paired route with a task, title and pilot IDs. Only surveys write to the nav scan counters. After a successful landing the controller updates the port, commendations and 60-entry log. The six ports and duty records are optional in version 6 saves.

`traffic.js` samples closed routes from simulation time. Each terminal has a separate convoy diversion timestamp. This allows its ships to continue moving during a visit to a different system. The terminals, cargo ships and courier are Origin's WC2 Star Base and Clydesdale (wc2-models.js loads Transports.bin). Convoys berth `berth` units either side of the 610-unit terminal, across the departure track. The relief carriers are Concordia's sister ships, sharing her hull. The traffic follows scripted lanes without collision avoidance. Run `node test-relief.mjs` for replay and campaign progress, and `node check-relief.cjs` for the offline browser run.

## Kilrathi warbands

Run `python tools/wc2_encounters.py "<GAMEDAT>" > wc2-data.js` in a UTF-8 shell to regenerate the tables. In the 177824-byte WC2 MODULE.000, each mission has ten 101-byte nav records and sixteen 60-byte ship records. The extractor follows nav slot references, keeps side 1 ships with supported models and preserves repeated hulls. The 67 rows are candidate groups. The simulation treats the ships at one point as simultaneous, including any scripted reinforcements. SHIP.Vxx supplies speed and forward shield and armor values. INTELSHP.005 through .008 supply 27 decision triples per fighter. Probability rolls use these data. Situation selection, action meanings, speed scaling, weapons and timing are simulator rules.

`warband.js` cycles through each system’s matching series every 400 seconds, starting at 20 seconds. Pembroke uses Novaya Kiev. Enigma and K’Tithrak Mang are absent from this sector. Each carrier stores the current raid and the other visited systems’ outcomes until the cycle changes. Off-system combat pauses. Surviving ships withdraw after 150 seconds and leave the simulation after 340. Only jump-capable hulls receive jump poses.

`strike.js` coordinates a single anti-ship flight package across carrier raids and mission encounters. It borrows Broadswords by serial number from the hold for a standard deck. The displaced frame stays in the hold until that pilot post is ready again. The flight uses the normal launch queue, and only posts launched for the strike receive recovery orders from it. `node check-warband.cjs strike` starts offline Chrome at a saved lock and follows the release.

`combat.js` handles targeting, damage and transient weapon effects at 60 Hz. `flight.js` uses intercept vectors within normal flight constraints. Return orders take precedence. Guns fire along the nose from their own mounts and drain an energy bank (`burst`, `armed`, `volley`). `scatter` gives each volley a repeatable error that grows with range and with the target's turn rate, a miss flies on past the target, and whoever is hit breaks away for a moment. The damage constants are at `guns` in `combat.js`. `arrive` keeps a wing in formation until it is close or hit. `spared` holds back the fatal hit on the ship that the Director is following until its last stand has been on screen for 2.5 seconds, `condemn` and `burn` then let it burn for one to two seconds before `destruction`. `spotlight` picks the enemy whose fight the Director follows and saves it in `focus`.

`flakScreen` fires fused shells around fighters near a big ship, `airburst` does the light blast damage, `pointDefense` adds the curtain around torpedoes, and `broadside` ripples eight shells at another big ship.

`dogfight.js` is the pilot behind both sides' fighters. `situation` sorts a pair of ships into the decision rows of INTELSHP, `think` rolls a manoeuvre from the same tables, and each manoeuvre is a short list of headings and throttle settings. `tracking` adds the target's angular rate to the turn, so a pursuer does not lag behind. The meaning of the rows and opcodes was checked against the [wc2-re](https://github.com/neuromancer/wc2-re) reconstruction of the original program. No code was copied from it.

`avoid.js` keeps ships apart. It approximates each big hull with a smooth box from measured mesh sizes. `clearCourse` looks 2.6 seconds ahead and bends a fighter's course over, under or around the hull, and `keepOut` is the final guarantee that no ship ends a tick inside another. Fighters also sidestep each other. Kilrathi capital ships close to about 570 units, then match the target's course and trade broadsides. Friendly fighters use the same functions in `flight.js` while on patrol, but not during launch and recovery. Update `extents` when a hull model or its size changes. `platingPoint` finds where a torpedo or shell meets the real hull, using the cell grids in `hull-shapes.js`. Run `node tools/hull-scan.cjs` when a hull model or its size changes. `node test-avoidance.mjs` checks clearance, fight length and hit rate.

Run `node test-warband.mjs` and, after a build, `node check-warband.cjs 0` for the offline camera check.

The simulation timestamps combat effects. The optional effect callback on advance delivers new sounds even for a projectile that expires between frames. `combat-audio.js` synthesizes each weapon, hit and explosion in layers a slice at a time after startup, then places every sound by distance and direction from the lens, with a shared reverb, and muffles the mix indoors. Mute and pause stop active voices.

Battle effects are drawing only and never feed back into the simulation. `battle-show.js` reads each effect once and turns it into particles through `battle-fx.js`, whose shaders work out motion and cooling from the simulation clock. The fire is a 64-frame film of a ray-marched cloud, computed on the graphics card the first time a battle is drawn. `cinema.js` draws the fire and smoke at half size against the finished depth, adds the glare, and lights hulls from up to eight battle lamps using the depth of the picture. `shields.js` lights the struck side of a shield. `wrecks.js` breaks a lost ship's own model into burning pieces, as a function of `lostAt`, and puts scorch marks and torpedo craters on ships that are still fighting. `wearing` gives each Kilrathi ship and each of Concordia's fighters materials of its own for that. `cockpit-view.js` reads the pilot's armor and the time since the last hit for its sparks, torn screens, cracked canopy and smoke. `quality.js` watches the time between pictures and steps down to coarser fire and a slightly smaller picture on slow graphics cards, and takes shadows off hangar rooms that nobody can see. `score.js` holds the battle music as notes, synthesizes its own orchestra and picks a section from the state of the fight on each bar line. Effects on `scene.userData` (`battle`, `alert`, `falter`, `indoors`, `sun`) connect these to `cinema.js`.

combat-camera.js keeps a small unsaved memory per ship: how long each raider has been on screen, and which torpedo the lens is following. The fight in `focus` is shown as `chaseShot`, `frontShot` or `wideShot`, `lastShot` stays with a crippled fighter from its last stand through its explosion in one move, and `doomShot` does the same for a dying capital ship. Transports and capital ships always get that shot. weapon-view.js draws torpedoes as models with an exhaust plume.

The Director asks `combat-camera.js` for a shot before selecting a routine cut. Each encounter records the participants of a volley for three simulation seconds. The camera reads those IDs and the remaining impact flashes, so the shot can be reconstructed after a reload without a render clock. Mission combat has priority over carrier defense. Run `node test-combat-director.mjs` for camera and replay checks.

## Autonomous nav patrol

Mission combat runs independently of the carrier raid. The local group in `s.skirmish` uses the same steering, weapons effects and damage routines. Within 620 m of a contested point, patrols pursue their targets and suspend scanning. Convoy escorts turn into attacks and break back to their own transport. Each shot uses a fixed lead point and resolves damage after flight time. The extractor decodes the fighter gun types and lateral mount offsets from SHIP records. The supplied `art/combat-fire.png` sheet is the color reference for fire and is no longer drawn. The port stores each transport's shields and armor because `traffic.js` recomputes their positions each tick. The ambush starts nine seconds after rendezvous and can continue after recall. Survivors break off after 58 seconds on patrols and 65 seconds on escorts, and fly away for ten more before they leave the simulation. Losing either ship prevents delivery credit and suppresses transfer messages until the replacement convoy arrives.

Send `{type:'navPatrol'}` to Concordia. The controller in `missions.js` chooses a ready pair with at least 80% condition and stores its assignment in `s.routes`. One flight may survey at a time. Other flights can be inbound. Carrier Defense and manual wing deployment resume once all routes close. Use `recallPair` or `recover` to interrupt a sortie.

`navigation.js` supplies velocity requests to the existing turn and acceleration controller. The lead cancels carrier motion on the outbound legs and the wingman follows its ground track. After integration, each tick with both fighters within 270 m counts toward a two-second survey. Progress belongs to the flight even when the system has already been surveyed. After Nav 3 the fighters close on the moving ship and join its normal recovery pattern.

The optional version 6 fields `routes` and `debrief` survive reload. A completed landing also records the route result in the pilot history. Run `node test-nav.mjs` for simulation coverage and `node check-nav.cjs` after rebuilding for an offline browser sortie.

## Carrier Defense (continuous watch)

`fresh()` selects Concordia. The browser also switches an older save to Concordia through the model command before its first frame. The other hulls remain selectable. Changing hull during a watch cancels that order.

- Send `{type:'watch'}` to an idle Concordia. Each tick, `patrol.js` checks the carrier's active and relief pairs and assigns missions through the same fighter order function as manual commands. Fixed slot pairs 0, 1 and 2 are Alpha, Bravo and Gold. A pair needs both pilots ready before it can enter the queue.
- The first team to spend five seconds together in patrol becomes active. Its lead emits `onStation`. After 36 seconds the controller queues the next ready pair. Both replacements must be on station before automatic recovery of the previous pair. Flight physics and deck clearance stay in `flight.js`.
- Send `{type:'recallPair',value:0}` to recall Alpha early. Manual recall takes priority over coverage. A committed launch finishes, and the next ready pair replaces the recalled flight. Carrier `recover` ends the watch. While the watch owns assignments, individual manual orders are rejected. A full-wing order supersedes the watch.
- Each flight post holds the currently assigned pilot record with ID, availability and completed sorties. A pilot is unavailable from launch until 720 ticks after securing on Concordia. Turnaround is a countdown while attached to the stand. A deployed or servicing pilot cannot launch.
- Director mode reads the same live records as other cameras. Camera selection, audio and roster visibility are session-local. The browser resumes a saved watch with Director selected.
- `engines.js` mixes the local Armada recordings through Web Audio. It reads flight phase, velocity and camera position each frame. It has no effect on simulation state or replay.

## A living carrier

`operations.js` owns the six stations on each carrier. The browser and a future text controller can both submit typed orders to `command`. Validation and setpoint changes remain synchronous. Accepted carrier orders retain the responsible officer, arguments and tick in a 24-entry journal. Heading, speed and route orders also track execution and supersession. Each carrier keeps its last 40 structured events. The callback receives a copy. No language model runs in the application.

1. Before patrol allocation, `coordinate` checks the saved quiet timer and active emergency. Only continuous watch time outside an incident counts down. The initial interval uses the scenario seed (65 by default). A 32-bit linear congruential generator schedules later intervals. For a quiet regression run set `s.ops.automatic=false` at scenario construction. Send `command(world,'cv',{type:'emergency'})` for the same fault on demand. A pair must be patrolling together. The watch must have accepted it on station.
2. Flight operations advances the relief deadline immediately. Only the replacement pair has the first 17 seconds to start launching. A committed transfer always finishes. Once the lead returns, it alone can enter the lane until secured. The normal handoff waits for coverage, with a 28-second emergency limit if relief cannot establish itself. Without a watch the pair returns after 12 seconds. The lead has a reduced steering speed and the escort targets an offset in carrier coordinates until final approach.
3. At shutdown the pilot remains unavailable. Engineering holds the service timer at 540 ticks during six seconds of diagnosis and five seconds of component work. Committed traffic finishes first. Two 840-tick hoist legs follow. The withdrawn airframe is tested in its new berth during the second leg. A four-second power check on deck precedes release. Emergency handoffs take priority over preventive work.
4. After flight integration, `report` updates tasks from actual heading, propulsion, route, deck and radio state. The browser reads the saved task and change tick for the officer animation. `watchroom.js` uses the real scene at the Concordia eye position with a local scale of 0.31. Other hulls retain their original bridge. Crew, lift and lighting animation derive from the incident and deck clocks. Camera choices never issue orders.
5. The Director follows incident phase, then resumes routine coverage. The radio shares a single scheduling clock between recorded WC2 clips and the offline speech bank. The engine mix smooths gain, filter and pan changes. Room filtering approximates occlusion. There is no acoustic ray tracing or separate engineering room.

`test-watch.mjs` checks emergency replay, priority, pilot availability, journal ownership, migration, rotation and a second simulation advanced without Director calls. The engine itself has no Three.js dependency. `check-watch.cjs` exercises the standalone build with sound and a hidden interface.

## Bridge and pilot presentation

`officers.js` builds articulated seated figures from shaped sections. `hands.js` sculpts one continuous hand from a distance field and skins it to sixteen bones; the deck crew wear the same hand as a glove, frozen in three poses. `typing.js` turns the clock into key strokes, `keyboard.js` lays out the keys on the tray and dips the one being pressed, and `officers.js` solves shoulder, elbow, wrist and each finger back from that key. `stationLight` in `crew-materials.js` lights the seated crew from their own console glass and the overhead strips. In `heads.js` the irises are lifted out of the portraits, so the eyes move on their own. `instruments.js` shares a heading-relative scope and a cached top-view depth projection of each fighter mesh between the textured bridge consoles and the pilot view. Flight instruments refresh on simulation time. The 3D camera follows the selected pilot seat and attitude every frame. `pilot-view.js` offsets the projection to the canopy sightline, cuts the uploaded artwork at runtime and draws the instruments on a separate canvas beneath the controls. Leaving this view restores the projection, fighter visibility and trails. No camera data enters the save. [sewing.js](../sewing.js) lays shoulder boards, emblems, pockets and seams on the finished jacket, so they follow its folds.

The radio skips launch and routine wave-off speech and starts a new landing group after more than 22 simulation seconds between consecutive clearances. Deck physics are unchanged.

## Storage and deck transfers

The six fighter entries in world.ships are commandable flight posts. The post ID and i select a callsign and a pair, and post.sorties preserves the legacy flight count. Use post.frame.id for aircraft identity, post.pilot.id for the person, and post.stand for the allocated cradle. The original active tails share the old post IDs at commissioning. During an exchange post.frame is null. Events carry the flight ID, airframe and assigned pilot when applicable. A post can take the vacant aft cradle from a still-airborne same-model post on approach.

An airframe has exactly one owner among post.frame, ops.storage[0..7], ops.hold and ops.move.frame. The carrier also owns two off-watch pilots in ops.pool. Each replenishment selects the healthiest ready spare of the correct type, then the least flown and finally the lowest bay number. Standby pilots are ranked by fewer sorties then experience. Duty and maintenance histories each retain 32 entries. Pilot experience grows by two per sortie and four for an emergency.

Send `command(world,'cv',{type:'refit',value:'cv/2'})` to request engineering service for a specific idle aircraft by tail ID. The same scheduler checks for condition below 80 during automatic watches. A Rapier, Sabre or Ferret loses 3, 4 or 2 points per recovery respectively. Their scheduled work covers coolant pumps, power buses and turbines. An emergency grounds the lead for regulator service. This is a deterministic wear model with timed component tests. It does not simulate individual circuits.

The shared transfer corridor locks out new landings and departures from the start of component work until the unloaded sling retracts after delivery. storage.position evaluates a carrier-local pose from the saved hoist clock, rack and stand. The loaded carriage crosses above the other stands, changes height in the clear aisle at Z 76.9 and backs into the rack. The return route retraces the same path. The aircraft stays pointed toward the bow throughout both transfers. Rendering and spatial audio sample this same path. The crane rig is procedural. Collision checks use fitted dimensions and reserved routes.

`berths.js` builds recessed, uniformly scaled bays inside the aft hull. Upper bays 1–4 sit over bays 5–8. The red deck display reads the same inventory and active stands. The port display converts contact positions to carrier-relative bearings. **G** alternates the deck and storage cameras. **2** switches between the raised sightline and the bridge chair.

Concordia uses separate departure and arrival paths in `flight.js`. Lift and yaw precede forward travel. Tangent arcs join the stands to the nearest rail. On arrival two forward turns bring the nose back toward the bow before lowering. `test-watch.mjs` measures movement along each fighter’s heading in the rotating carrier frame and checks conservative plan-view clearances against the storage boundary.

## Living flight deck

- `deck.js` advances the 420-tick preflight and 720-tick turnaround. While attached, the fighter remains in bay mode. The `walkout`, `boarding`, `canopy`, `startup` and `clear` events lead up to departure. Clearance requires an available pilot, completed preparation, a free corridor and an expired deck timer. Cancelling before departure unwinds preparation.
- `approach.js` holds the recovery geometry for all three hulls. Waiting pilots fly a banked parked orbit of 140 m, stacked by row, and widen or tighten it so the next one lines up as the lane opens. `planFinal` offers a curve to the gate only if it needs no hard turn, steep descent or crossing of another orbit. Speed then falls at a constant rate to the gate and again along the deck to the stand. `a.final` holds the committed curve and `a.gateSpeed` the crossing speed. In free flight `fly` in `flight.js` limits the turn rate to 58 degrees/s, and to less at low speed, so fighters always turn while moving.
- `formation.js` computes predictive separation for free-flying fighters from a shared snapshot, applies pilot-specific steering response and supplies formation targets. Returning pilots report `inbound`. A busy corridor triggers one `waveOff` before the parked orbit. The `landing`, `secured`, `inspection` and `ready` events follow.
- `crew.js` derives the pilot, marshaller, technician, cart, glazing and lighting from the simulation clock and stand assignment. `director.js` selects shots from those same records. The existing wing camera handles close tracking through the doorway. `comms.js` plays recorded speech and mechanical sounds at normal speed.
- Crew paths are choreographed. Separation handles nearby fighters in free flight. There is no general mesh collision solver or individual shift schedule for deck technicians.

`test-airwing.mjs` checks airframe conservation, both tiers, pilot changes, motion along the nose, occupied stand clearance, reload on both legs, reserve sorties and older incident saves. A one-hour simulation checks that all ten eligible aircraft fly, the two inactive types stay parked and a pair remains on patrol after initial coverage. Chrome screenshots go to `test-pictures/`.

Run `npm test` for a ten-minute simulated watch, deck clearance, continuous coverage, cancellation, availability and replay. Run `npm run build` then `node check-patrol.cjs` to exercise the offline controls in Chrome. Run `node check-deck.cjs` to capture selected Director frames across ten simulated minutes, or `node check-engines.cjs` for the audio mix.


## Concordia system jumps

**4** opens the Enigma Sector chart. The six systems in `systems.js` use a schematic layout with direct jumps between all stars. Each has three local nav points, its own survey progress, lighting and sky orientation. The existing `world.scans` remains Gwynedd's survey for save compatibility. Use `surveys(world,carrier)` and `systemOf(carrier).nav` to read the current system.

Send `{type:'jump',value:1,mode:'recall'}` to end the watch, recover the wing and depart for Niven after docking. During recovery, `{type:'cancelJump'}` cancels departure and leaves recovery in effect. Jumping immediately ends the watch and stops queued launches. At tick 120 of the 240-tick transition, craft outside the carrier remain in the departure system in away mode. They retain their pilot, airframe, flight post, position and fuel while off-system. Local orders and sensors skip them. Returning to that system places the carrier at the recorded departure point and automatically requests recovery. Unoccupied systems use the origin. Both modes clear local navigation and emit an arrival event. The browser runs the exterior shot at normal speed and restores the selected time multiplier afterwards.

Run `node check-jump.cjs` after building for the offline Chrome check. The simulation tests include mid-jump replay and separate survey records.

## Combat modules

- `combat.js` runs raids and mission fights, resolves every shot and keeps the story the Director follows (`group.focus`, `group.exchange`, `group.gunnery`, `group.tally`). Shots are entries in `group.effects`. All of it is plain JSON, and a restored save must play out identically.
- `dogfight.js` holds the pilots' decisions, `temper.js` how each of them differs, `missiles.js` guided missiles and chaff.
- `ptc.js` holds the state of the Phase-Transit Cannon and `cannon.js` runs it. They are separate because `command-watch.js` imports the first, and `combat.js` must stay out of that loop.
- `stick.js` flies the fighter the player has taken, from `s.stick`. `stick-keys.js` reads the controls and `stick-view.js` draws the sights.
- `flypast.js` brings the best pair over the deck after a won raid.
- `combat-camera.js` frames the Director's combat shots and `battle-camera.js` the manual battle view. `battle-show.js` and `battle-fx.js` only read the state and draw.
