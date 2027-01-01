# Playing TCS Concordia

A guide to the controls and the systems you can watch or command. See the [README](../README.md) for how to install and launch the game.

## Getting around

On Mac or Linux, open **Concordia.html** in Chrome. On Windows, double-click **Launch Concordia.cmd**. The launcher prefers Chrome in app mode and falls back to the default browser. With Chrome, the game opens borderless full screen from the loading screen onward, in its own Chrome profile (%LOCALAPPDATA%\Concordia\Chrome), so it goes full screen even while Chrome is already open. The first launch copies your patrol saves over from your everyday Chrome profile. Press F11 to leave or return to full screen. You can also open **Concordia.html** directly in Chrome. The game runs offline and needs hardware-accelerated WebGL 2. The first launch also leaves a **TCS Concordia** shortcut beside the launcher, wearing the carrier icon (Concordia.ico); pin or copy it wherever you like. The game window and taskbar show the same icon.

Press **F** to launch six fighters. Choose **Flyby** or **Bow** and press **H** for an uninterrupted view. Press **H** again to restore the instruments. Drag to orbit and scroll to zoom. **Wing cam** follows an active craft. Click again to cycle through the wing. Drag to orbit the fighter and scroll to zoom, even while paused. **Flight deck** shows Concordia’s launch rails. **Hangar** follows each fighter between its stand and the exit. Press **F** again to recall the wing. Each pilot waits at a separate station for clearance. Try **Wing cam** during launch or recovery to follow a fighter through the opening.

Press **3** and select an orange diamond. The helm turns, accelerates and brakes automatically. Press **2** to watch the approach from the bridge or **1** to return outside. Deploying the wing speeds up surveys. Complete all three to finish the patrol, or continue exploring. Press **T** for 3× and 8× time, **Space** to pause, and **F** again to recover the wing.

Changing either helm slider takes over from automatic navigation.

## Main campaign

The patrol opens in Gwynedd, Enigma Sector, on Stardate 2665.112. **I** opens Rooms for briefings, crew reports, and the Observation Deck. Save patrol is available on every tab. **R** opens wing orders and the assignment selector. Change assignments with the whole wing ready on deck. The simulator saves and reloads the ship to fit the new models. Strike includes the Broadsword and Epee, and Mixed Escort pairs a Broadsword with a Rapier. The two new exteriors are provisional adaptations of the supplied models. Three escort ships keep station around Concordia and jump with her.

### Crew

Press **I**, then **Crew reports**, to inspect all eight pilots, the six watch officers, Sparks and Tolwyn. Drag to turn a model, scroll to zoom and double-click to reset the view. Pilot files show readiness, morale, confidence and service history. Officer files show current duties and dispatches. Pilots have a **Helmet** toggle. **Compare portraits** shows the local WC2 comm art where available, or a second camera angle. The gallery uses a fixed pose so pausing in the middle of a blink won't close the eyes in the photo.

On deck and in flight, the assigned callsign selects the head and helmet, including after a relief assignment. Sparks fills one technician position at the incident or turnaround stand. The bridge keeps its six existing stations. Tolwyn appears in the viewer. The original WC2 video remains the primary radio image.

## Captain’s orders

Press **O** or choose **Orders** to take the bridge chair. The clock keeps running. Select an officer to read their last twelve actions, then select them again for the full watch log. Amber text marks pending work. Escape closes the panel. **D** resumes the Director and **H** hides the controls while leaving transmissions visible.

* Ask Edmond for a situation report or Shaw for departure delays. **Recall & prepare jump** brings local flights home and waits for deck release. You choose the destination and authorize the jump with **4**. Existing immediate jump controls remain available.
* Ask Angel for continuous patrol, select an aircraft for Sparks, or delegate power to Iqbal. A priority repair waits for committed work and the aircraft’s return. The lift brings a replacement from stores. Manual power changes reclaim control.
* **Convoy rendezvous** gives Costa and Park the moving freighter as a target. Concordia stops on reaching the convoy. Manual helm orders cancel the intercept. Starting a patrol or rendezvous takes over from fleet automation.
* For unattended play, select **Start campaign** in Orders or use **U**. On selected return visits a tender calls for help. **O** lets you authorize a diversion ahead of the scheduled survey or relay the call. After 30 simulated seconds the local auxiliary responds automatically. Accelerated time shortens the decision window.
* **I → Crew reports** shows traits, preferred duties, morale, confidence, setbacks, rest and shared service. Nav and fleet debriefs affect the next automatic assignments. Pilot dialogue and the civilian incidents are original additions.

Dynamic reports are recorded too, and play at the same speeds as the radio. Landing traffic that can't wait cuts them off. The watch log remains available with sound off. Orders are menu selections. No model or network connection is required.

## 14th Fleet relief campaign

Press **U** or select **Campaign** on the top bar. With the wing aboard and no active watch, choose **Start campaign**. Close the panel with Escape to follow the Director, or leave it open to read the live log. **T** cycles simulation speed. **Take command** stops new assignments and automatic jumps. The current flight continues until it completes or you recall it. Manual helm, jump, launch and recall commands also return control to you. Campaign progress is included in patrol saves.

Tolwyn sends Concordia first to systems under attack, then to those with the fewest deliveries. Angel selects a rested pair to identify a courier, then dispatches another flight to check the freighter and tender and accompany the convoy to its station or relief cruiser. The fighters cover unloading and escort both transports to the jump point assigned in the briefing. Each system has two outbound freight routes, one at Nav 2 and one at Nav 3. Successive deliveries alternate between them. The tactical chart marks the active jump point during the escort. They return to Concordia once the convoy jumps out. The delivery counts after successful recovery. The group jumps onward and surveys the nav points again on subsequent visits. If a pair has to return early for repairs, Angel can dispatch a replacement. Kilrathi attack during transit. Each escort turns out to intercept attackers, then breaks back toward its assigned transport. The mission display lists freighter and tender hull percentages in that order. Losing either transport costs the delivery. If the campaign is still active, the fleet waits for a new convoy before retrying.

### The war for Enigma

Every system has a front, shown in percent on the campaign map. Deliveries, kills and finished operations raise it. Lost transports, failed operations and raiders that escape lower it.

* **Operations.** Once the supplies are in, the flight group gets the system's decisive mission, taken from the matching WC2 series: a strike on a Fralthra, Ralatha or Kamekh, an intercept of troop transports, or the defense of a station. Concordia closes to about two kilometres, a pair engages the fighters, and Broadswords follow with torpedoes. Phase shields stop fighter guns, so a cruiser or destroyer only falls to torpedoes or Concordia's Phase-Transit Cannon. Two failed attempts lose the operation.
* **Fighter sweeps.** In systems without a station, some attacks are fighters alone holding a nav point. The same battle never comes twice in a row in one system.
* **Scouts.** Raiders that get home report where Concordia is, and the next wave brings bombers or capital ships. Destroy them all and the Kilrathi have to send scouts again. A jump shakes them off.
* **Offensives.** About every twelve minutes the Kilrathi attack another system. The map counts down the time left to get there. Ground that nobody defends is lost.
* **Aces.** Rakti flies over Heaven's Gate, Kur against Ghorah Khar and Khasra in Tesla. An ace may eject the first time and come back, but not within the next twelve minutes.
* **Losing ground.** If the sector falls below 30%, the Kilrathi come for Concordia with bombers and capital ships in every system, until it is back at 40%.
* **Search and rescue.** Some jumps end with a distress beacon, yellow on the radar. The pilot has eight minutes of life support and the Kilrathi are closing in. A Broadsword comes up from the hold, because only its rear turret carries a tractor beam, and it needs eight steady seconds to pull the pilot in. If Concordia cannot make it, the local cruiser takes the call.
* **K'tithrak Mang.** When the sector stands at 66% or more, a flight shadows a Ralatha to its jump point and finds the Kilrathi headquarters. The starbase keeps its damage between waves, and Prince Thrakhath leads its defense.

The stardate moves with every jump. Lines nobody has recorded yet appear as captions.

**Y** or **Traffic** cycles through local traffic. Gwynedd, Ghorah Khar and Pembroke have fixed stations. In Niven, Heaven's Gate and Tesla a relief cruiser jumps in to receive each escorted convoy and departs after the transfer. Relayed distress calls bring in a cruiser and its auxiliary. Drag and scroll to inspect them. **3** shows their positions on the tactical chart. **L** shows nearby traffic on the bridge. Crew reports include shared missions, friendships, rest and commendations. The rest clock affects automatic assignments only.

**Shift+K** cycles through distinct WC2 formations, including capital ships with their original escorts. It switches to Director and places the encounter near an active convoy or nav patrol, otherwise near airborne defenders or Concordia. The rotation is saved with the game. This is live combat with normal damage. Wait for any current fight or jump to finish before using it again.

**Kilrathi raids** begin with an inbound warning. Press **P** to start Carrier Defense or **F** to launch the wing from an idle deck. Fighters patrolling near Concordia intercept automatically. Fighters on a mission handle threats along their route. Emergency escorts stay with their wingman. Press **K** repeatedly to follow surviving enemies. On the tactical chart (**3**), red fighters and orange capital ships show remaining shield and armor points in that order.

**Grikath torpedo runs** threaten Concordia. Two local fighters escort the bombers on carrier attacks. Their type comes from another nav point in the same WC2 mission. They fly ahead of the Grikaths, split up to engage pursuing fighters and regroup when the threat passes. If an escort hits an interceptor, the interceptor briefly turns to defend itself. Fighters on carrier defense prioritize incoming bombers, and fighter hits interrupt their lock. If no cover is assigned, Concordia scrambles an available fighter pair. A close-range ambush can get through before they launch. Press **P** to establish a defensive patrol early. Concordia's turrets also try to shoot down incoming torpedoes. A curtain of flak goes up along the torpedo's track, but only the aimed twin bursts can stop it, and each costs eight units of weapon charge. A late shot or a miss can let the torpedo through. The Director follows fighter interception, turret fire and the explosion in space or on the shields.

**Capital ship strikes** launch automatically when Concordia detects a Kilrathi capital ship or a patrol reports one. Keep two flights available for bombers and cover. Airborne defenders can provide cover, and a standard deck draws Broadswords from the hold. Flights already assigned to nav or convoy missions stay on task. Press **D** to follow the launch, lock, torpedo and breakaway. A bomber needs 1.5 seconds of steady aim before release. Kilrathi fighters stay near the capital ship to intercept approaching Broadswords. A hit can break a bomber's lock. Friendly escorts go after its pursuers and can force them to turn away. The Director follows the interception and cover fire before returning to the torpedo run. Kilrathi capital ships fire twin flak rounds at incoming Broadsword torpedoes. Each ship reloads independently. The Director shows the burst and any interception. A bomber turns out after firing and can make another pass if the target survives. Newly launched flights recover when the strike ends.

Fighters approach in formation and split up once the enemy is close or opens fire. From there each pilot reads the situation as WC2's computer pilots do: burn after a distant target, throttle back to turn inside a close one, cut across a turn, or roll and break when someone is on their tail. They fly over, under or around the big ships in their way. Kilrathi capital ships hold off at gun range and run alongside to trade broadsides in ripples of eight shells. Big ships on both sides fill the space around enemy fighters with flak. A close burst wears a fighter down but does not finish it. Torpedoes run all the way in to the hull. Laser shots are red, neutron rounds orange, particle shots blue and mass driver rounds metallic. Shots leave the guns straight ahead, about two volleys a second, and draw on a bank of energy that has to recharge. Many rounds miss, especially at long range, so expect several passes before a kill. A pilot who is hit breaks away before coming back. A beaten ship loses its engines, burns and tumbles for a second or two, and then blows up. Gun volleys, impacts and ship explosions have separate sounds. The Director frames the incoming formation, then follows one enemy through its fight: from over the tail of the fighter chasing it, from ahead of it, over its own tail, or from the side. Once a ship is badly damaged it trails fire, and one continuous shot stays with it while it fights on, until it goes up. It rides behind each torpedo it picks up until the torpedo hits or is shot down. With Audio on, click once in the game to start playback if Chrome is waiting for input. Concordia spends weapon power on point defense. Enemy hits drain shields and a breach overheats the reactor. Sabres and Broadswords carry torpedoes for Ralatha destroyers and Fralthra cruisers. A fighter that loses its armor breaks off with its partner and returns for service. There are no permanent friendly losses.

On **Jump now**, healthy Broadswords on patrol follow Concordia and return for landing. Other fighters outside the carrier stay in their current system until you come back. Sartha, Drakhri and Jalkehi operate locally. Grikath and Kilrathi capital ships can jump.

## Fighting the battle yourself

The Director and the pilots fight every battle without help. These keys let you step in.

### Take the stick

Press **Z** to fly a fighter that is out on patrol. Your wingman stays with you, and the other flights carry on as before. Move the pointer away from the middle of the screen to turn, or use the arrow keys.

| Key | Action |
| --- | --- |
| Pointer or arrow keys, **Q** / **E** | Turn, roll |
| **+** / **−** or the wheel, **0** | Throttle, full stop |
| **Shift** or **Tab** | Afterburner |
| Left button or **Space** | Guns |
| Right button or **Enter** | Missile or torpedo |
| **T**, **R** | Next target, target in the sights |
| **W**, **X** | Choose a weapon, drop a chaff pod |
| **B**, **F**, **A**, **H**, **G**, **Y** | Wingman: break and attack, form up, attack my target, help me out, report damage. Y taunts the Kilrathi |
| **V**, **C** | Outside view, look around |
| **I** | Reverse up and down |
| **P**, **L** | Pause, head home |
| **Z** or **Esc** | Hand the fighter back to its pilot |

Heat seekers need the target's engines in front of them, image recognition missiles need a lock, and a chaff pod can draw either away. Torpedoes need a steady aim before they will leave the rail, and nothing else from a fighter gets through a cruiser's phase shields.

The two Kilrathi closest to you come after you, and the other flights leave them to you and your wingman. Four white ticks around the sight mean your rounds are hitting. The sight steadies a little near the lead cross, so small corrections are enough. An amber warning tells you when somebody is on your tail and which way to turn. In the outside view a round radar shows what is ahead in the middle and what is behind along the rim. When the sky is clear you get your score and your hit rate. If you are beaten, the pilot takes the fighter home, and **Z** puts you in another one.

### Battle view

Press **A** to follow the fighting yourself, and again for the next ship. Press **S** to change the camera: chase, tactical, battle, nose and missile. **D** returns to the Director.

### The big guns

* Press **Shift+X**, or use the Engineering console on the bridge, to order the **Phase-Transit Cannon**. Concordia turns her bow onto the nearest capital ship and charges for about 14 seconds. One hit destroys anything short of a starbase. It needs 60% weapon charge, takes a minute and a half to cool, and now and then it breaks down. Press **X** again to stand down. During the campaign the officers fire it by themselves when the shields are nearly gone.
* When a Kilrathi capital ship comes within gun range, Concordia and her escorts answer with **anti-matter guns**. They wear a cruiser down through its phase shields. A torpedo or the cannon has to finish it.

### Pilots

Each pilot fights in their own way, and gets a little better with every kill. Kills are on their page in **Crew reports**. A pilot in a badly damaged fighter breaks off and heads home while the wingman covers them. Kilrathi aces are tougher, aim better and fly harder than the rest. When a raid on Concordia is destroyed, the screen shows who shot down whom, and if the flight with the most kills is free, it comes home over the bridge with a roll.

## A living carrier

Open **Concordia.html** in Director mode. Press **P** to start a watch and **H** to hide controls. If a watch is already running, just press **H**. Use the lower right bar to change cameras. **1** selects Orbit and **D** resumes Director. Tactical and Systems are in the top navigation. Sound starts enabled. Give Chrome one click or keypress if it is waiting for permission to play. Leave playback at **1×** to hear the radio.

* **2** toggles the raised runway view and the original bridge chair. Pan left to see local traffic on the red display. The Repair Deck has its own storage display. Drag to look across the six stations and scroll to zoom. The green displays identify each officer and show the current assignment. The windows look out over the moving carrier. **D** returns to the Director.
* Open **Cockpits** to select a pilot and aircraft. **C** enters a cockpit and cycles local aircraft, including parked fighters. **V** cycles the side, rear and forward views. **B** switches between the 3D cockpit and the original WC2 picture, if you have [your own WC2 files](wc2-files.md). **Esc** returns to Orbit. **H** hides the ship controls while keeping the cockpit visible. **D** resumes the Director. Right-clicking in the simulator no longer opens Chrome's context menu.
* **E** triggers a propulsion malfunction when a pair is on station. A fresh continuous watch also gets one automatically after 4 minutes 25 seconds of patrol time. Subsequent quiet intervals are 8 to 13 minutes. Resetting the scenario reproduces the schedule.
* Look for the uneven amber exhaust, the replacement patrol, and the blue technicians moving their cart into position. The escort holds off until the lead takes the lane. The roster (**R**) follows the fault through inspection and repair. Hull changes and a new full-wing launch are locked during the incident. You can still recall the wing.
* **Cruiser** in the Hangar strip opens the Waterloo cruiser's flight deck while she is in system. Click Cruiser again to face the twin apertures. Drag to look, Shift-drag to move, scroll to zoom and double-click to reset the current angle. From the Gettysburg exterior camera, **G** goes straight inside. From inside, **G** returns to Concordia. The two service stands and their parked Rapier and Epee are an interpretation of the model's existing chamber. They are scenery and do not draw from Concordia's flight roster.
* **Hangar** opens the main bay. **G** switches between the wide deck view and a closer look at the eight numbered storage bays. Concordia keeps two Rapiers, one Sabre, one Ferret, one Broadsword and one Epee in the racks across all three loadouts. Only types in the active wing rotate into service. Bays 3 and 6 start empty. A travelling hoist takes the grounded aircraft to a free bay for testing. A matching spare then rides back to the stand, picks up a relief pilot and joins the rotation.

### Following an aircraft

Press **R** to read the flight roster. Hover over a callsign to see the pilot’s name. A3 identifies the original aircraft and R4 identifies the reserve initially stored in bay 4. Those numbers stay with the people and aircraft when they move. The percentage is airframe condition. Hover over the left column for separate pilot and airframe sortie totals.

On a fresh uninterrupted watch, look for Bravo's emergency around 04:25. The Director follows engineering and the exchange around 05:11–05:39. The replacement Ferret should reach station with Bravo around 06:55. The original Ferret stays aboard as a serviceable spare after its power test. Orders, deck power and existing saves can change these times.

During longer watches, flight operations also withdraws worn aircraft below 80% condition. Each stand accepts a particular model. The two tiers share a single hoist, so launches and landings wait while a transfer is in progress. Emergency recall remains available.

## Station and Gettysburg round trips

Open **Flight Ops (R)** and choose **To station** or **To cruiser** next to the flight you want to send. **Tactical (3)** offers the same destinations for the next ready pair. **M** selects the local station (Caernarvon, Olympus Station or Pembroke Station). **Shift+M** selects Gettysburg. The cruiser’s hangar view also has a **Send pair** button.

One spare pair can make a visit during an ongoing mission. The assigned flight keeps its orders, and fleet automation waits for the visitors before the next assignment or jump. Gettysburg must be in system and clear of her jump. She stays until the visitors launch. The station option requires a local star base.

The Director follows both fighters into the station’s lower ring or through Gettysburg’s twin bow openings. They land side by side on turntables. During a 38-second stop the pilots climb down, wait on deck and board again. Once the ladders clear, the turntables swing the fighters outward. Launch officers release them four seconds apart. Both return to Concordia for normal recovery and service.

Use the flight’s **Recall** button to bring them back early. Once committed to landing, they clear the bay on the outward launch path before steering home. **Shift+Y** cycles through the station inspection cameras. **D** resumes the Director.

## Nav patrol

Press **N** or select **Patrol** beside a flight in Flight Ops. Angel assigns a ready pair to visit Nav 1, 2 and 3 in order. Both fighters must reach each point to survey it, even on a previously surveyed route. Scanning pauses while they engage Kilrathi. In Gwynedd, expect three Sartha at Nav 1 and three Drakhri at Nav 3. Press **K** to follow the attackers or **3** to see contacts relayed by the flight. The debrief includes the kill count. Concordia can keep moving or change course. The pair finds the ship again, enters the normal landing queue and goes through servicing.

Use **3** to track the flight and its remaining route, **C** for the cockpit and **D** for Director. **I** opens the briefing with assigned pilots, aircraft and the latest debrief. **N** recalls the outbound pair early. Once it is inbound, **N** can send another ready pair. Fuel reserve or a propulsion failure also brings the flight home. Nav reports appear as text.

## Carrier Defense

For the full sequence, press **P**, then **H**, and leave playback at **1×**. Over seven seconds the pilot walks to the ladder, climbs aboard and seals the canopy. The yellow marshaller signals clearance and moves aside as the engines spool up. The amber guide lights lead out of the bay. Green lights mark an incoming flight. Watch for the blue technician and service cart when the fighter settles back onto its stand.

Select **Hangar** to keep a wide view of the crew or **Director** to follow the action. The roster shows preparation and service stages. A recall before takeoff reverses the preparations. A pilot who encounters a busy approach can go around once and wait for clearance.

Press **P** from Orbit to start Carrier Defense and enter Director view. Press **H** for an unobstructed shot. The camera follows the launch, frames the pair against Concordia and follows returning fighters back through the hangar doors. Use **D** to return to Director after choosing another camera. During combat the Director follows the attackers and defenders, then returns to the sortie or deck. A nav interception or convoy fight takes priority over a simultaneous carrier raid. Manual cameras remain under your control.

Alpha, Bravo and Gold rotate in pairs. After 36 seconds on station, the next ready pair starts launching. The outgoing pair stays out until both replacements are established. Each pilot needs 12 seconds on deck after landing.

Press **R** or click the fighter icons to toggle the roster. It shows callsigns, aircraft, launch order, service time and condition. Recall brings a specific pair home immediately after any committed launch. An early recall of the only pair on station can leave a gap while replacements launch. Press **P** again or **F** to end the order and recover all aircraft. Full-wing launch with **F** remains available outside continuous patrol.

## Reactor and reserves

Engineering shares ten bars between three systems. Each accepts one to six bars. Use + to draw from the largest other system or − to supply the smallest.

| System | Effect per bar at normal temperature and Balanced priority |
| --- | --- |
| Drive | Adds 16.7 KPS of available speed, improves acceleration and turning, and restores 1% jump charge per second. |
| Deck | Shortens launch and recovery intervals and restores 1.6% weapon charge per second. Inspection and repair take 18 and 15 seconds divided by deck bars, plus any clearance waits. The lift and safety checks keep their physical timing. |
| Sensors | Detects civilian traffic out to 400 m per bar on radar and the tactical chart. Each bar adds 140 m to the 400 m survey radius, speeds surveys and restores 0.65% shields per second. Friendly escorts and wing telemetry stay linked. |

The footer shows **S**hields, **W**eapons and **J**ump charge as percentages. Choose Shields, Weapons or Jump to double that recharge rate and halve the others. Cooling lowers the target temperature by 25°C and halves all recharge rates. Sustained six-bar drive can overheat even with the wing aboard. Above 85°C thrust and turning fall to 65% and all charging slows by another half.

The first jump starts ready. Later departures wait for 100% charge. Cancel during recall or charging from Nav / Jump. Arrival drains 35 shield points and starts seven debris encounters three seconds apart. Point defence automatically spends 30 weapon points per intercept. A missed fragment costs 40 shield points. If the shields cannot absorb it, the reactor spikes to at least 98°C.

Delegate power to Iqbal to adjust one bar each second for cooling, debris, repairs, flight operations, jump readiness, scanning and transit. He starts cooling at 82°C and holds it until 68°C. His current task appears in Engineering. Changing a bar or priority takes manual control.

The current patrol saves every three seconds and on exit in the browser profile for that local file. Keep the same path and browser to continue. Time stops when closed. Open **?** to reset the patrol. Sound is enabled at startup. If the browser suspends playback, the first click or keypress starts the audio. Use Audio to mute or unmute.

## Bridge and pilot instruments

The [Wing Commander II play guide](https://download.wcnews.com/files/manuals/gametap/ElectronicArts_WingCommander2_Usermanual_b6441.pdf#page=7) informed the radar, speed comparison and damage views. Bridge displays show live data at each station. Fighter silhouettes come from the flight models. The cockpit uses local WC2 frames with live screens, lamps, fuel, and airframe condition. KPS is the displayed speed, calculated from simulation speed × 2.083. Fighter speeds are relative to Concordia. The two sides are provisionally ordered side1 then side2. Only the Ferret confirms the armor bar order. Other ships use the inferred coordinates with a common airframe condition. Unsimulated shield and gun gauges are blank.

## Radio and engine audio

Enable audio and click the game to hear crew actions and traffic control. **Music** turns the battle score on or off. The score starts when a raid closes in and follows the fight. Radio plays at 1× and 3×; the ALS countdown only plays at 1×, where it matches the touchdown, and 8× is silent. The ALS handover follows landing clearance. The voices are built in and need no connection. Use the flight roster for wing orders. Radio silence quiets the fighters' own chatter for one sortie: deck calls, Angel's orders, emergency and landing traffic carry on, the Audio button reads Silence while it holds, and it lifts once the wing is back aboard or the game reloads. The comm screen shows Edmond, Angel, Tolwyn and the pilots, graded like a green phosphor tube. Sparks speaks in person after a landing and never appears on it.

Wing cam and Director emphasize the tracked fighter. Engine pitch follows speed relative to Concordia. Nearby fighters pan across the stereo field and distant engines lose volume and high frequencies. Launch thrust starts at rail alignment, with separate sounds for recovery and close passes.

## Escort group and bridge radar

Press **J** to cycle through the ships in formation. **More views** offers exterior cameras for **Cruiser**, **Destroyer** and **Station** when present. Select **Destroyer** again to switch ships. From the cruiser or station exterior, press **G** to go inside. **Hangar → Station** cycles through the local station’s deck cameras. William Tell stays with Concordia during the campaign. Hector joins for surveys, strikes and convoy runs, and Gettysburg reinforces convoy runs. Taking manual command recalls the full formation. Drag to orbit and scroll to zoom. The Director includes formation shots during quiet stretches. In Rooms → Observation Deck, click the view to cycle through the escorts.

Press **L** to inspect the port traffic board and again to return to the bridge. The local displays are heading-up. The tactical chart stays north-up. Gold diamonds identify escorts, squares mark nav points and the bright ring shows sensor reach. Fleet positions remain available beyond that ring. The board lists true bearings and horizontal distances. WT and AG match the destroyers’ bow markings.
