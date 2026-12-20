# Concordia: Wing Commander II alignment review

## Summary

The ship itself is close to Wing Commander II. The hull, the flight deck, the hangar and the direction of landing all match the game. The biggest departures are the cockpits, the communications, the names on the bridge and the setting around the ship.

- **Two of the three cockpits are on the wrong ship.** The Rapier shows the Morningstar cockpit from Special Operations 2. The Sabre shows a Wing Commander I cockpit. The real Sabre cockpit is already in the project, but no ship uses it.
- **The WC2 cockpit files can now be read in full.** That includes the exact position of the radar, both screens, the speed readouts, the lamps and the fuel, gun, shield and armor bars for all seven flyable ships. A small reader script comes with this report.
- **The radio sounds like an airport, not the Concordia.** WC2 has its own landing dialogue, alerts and wingman orders, and most of them are missing.
- **The setting is generic.** Orison, numbered relays, metres per second and six invented officers replace the Enigma Sector, nav points, KPS and Major Edmond.

Nothing in the project or in the game install was changed for this review.

### Decisions needed from you

1. **When does the game take place?** Recommended: the main WC2 campaign, with no Special Operations ships. It opens in 2665 in the game's own captions and ends with the fall of K'tithrak Mang, which the CIC wiki dates to 2667. This decides which fighters and people can appear.
2. **Do the game's characters serve aboard?** Recommended: yes for posts that WC2 names (Tolwyn, Angel, Edmond, Sparks). Keep original officers only for posts WC2 leaves unnamed.
3. **Should Meridian and the Star Destroyer stay in the main game?** Recommended: keep them as optional extras, and start in the Concordia with no Star Wars craft on her deck.
4. **Will this ever be shared outside your own computer?** The current build already embeds game screenshots and voice clips. Recommended: treat them as private reference and replace them with new artwork before sharing anything.

The corrections below assume the recommended answers.

## Corrections for the developing agent

File names refer to the working tree on 14 December 2026. That tree is still changing, so search for the quoted text if a name has moved.

### First: wrong today and cheap to fix

1. **Assign the right cockpits.** In `pilot-view.js`, `active=override??a.type` uses the ship type as the picture index. Map it instead: Rapier to `canopy-twin`, Sabre to `canopy-split`, Ferret to `canopy-single`. The twin picture is the WC1 version of the Rapier, so it is a stopgap, but it is far closer than the Morningstar. Done when each ship opens its own cockpit.
2. **Show speed in KPS.** Use `SET` and `KPS` for the labels, replacing `LIM`, `VEL` and `M/S` in `pilot-view.js`, `instruments.js`, `operations.js` and `game.template`. Multiply displayed speeds by 2.083. The carrier's limit of 48 then reads 100 KPS, which is her exact canon maximum, and the patrol speed of 112 reads 233 KPS, close to the Rapier's 250 and the Sabre's 220 cruise. The simulation does not change.
3. **Correct the radar colors.** In `scope()`, draw the carrier white, friendly fighters blue, friendly capital ships gray, enemy fighters red and enemy capital ships orange. Yellow means distress, so a damaged friend should be blue with a yellow ring. Red currently marks a damaged friend, which in WC2 reads as an enemy.
4. **Rename the setting.** Replace Orison with an Enigma Sector system such as Gwynedd, Niven or Ghorah Khar. Replace `Relay 01` to `03` with `Nav 1` to `Nav 3`, and `FREE` with `NO NAV SET`. Change the window title from Fleet Command to TCS Concordia.
5. **Replace the radio lines.** Use the phrase list under Bridge, crew and communications in `comms.js` and `pack-watch.ps1`.
6. **Take the Imperial shuttle off the Concordia's deck.** Use a Clydesdale or Free Trader transport in its place.
7. **Remove the website watermark** baked into the Ferret cockpit picture.

### Next: needed to feel like WC2

8. **Rebuild the cockpits** following the plan in the Cockpits section. Order: Rapier, Sabre, Ferret, then Broadsword and Epee.
9. **Hide or connect every painted gauge.** Fuel, gun power, shields and armor are still fixed pixels from the source pictures. They never change in flight.
10. **Give pilots names and callsigns.** Pilots are currently P1 to P8. Use the roster in the crew section.
11. **Fly pairs of one type.** The current pairs mix Rapier with Sabre, Ferret with Rapier and Sabre with Ferret. Use one type per pair, and allow mixed escort flights when a Broadsword strike needs cover.
12. **Add the Broadsword.** It is the Concordia's torpedo bomber and the center of the WC2 campaign. The Epee comes after it.
13. **Launch pairs together.** Let a wing leave from both runways within about a second of each other. The deck queue currently sends them one at a time.
14. **Name the automatic landing system.** Show and voice the request, the clearance and the ALS handover.
15. **Move the bridge toward the WC2 set.** See the area guide. The long console arc and gray arches matter most.

### Later: depth

16. Add the Observation Deck, briefing room and barracks. Use these three in place of any planned rec room.
17. Give escorts canon names and classes: the cruiser TCS Gettysburg and destroyers such as TCS William Tell and TCS Agincourt.
18. Add side and rear views, then the Sabre's rear turret and the Broadsword's three turrets.
19. Add Kilrathi contacts with the correct WC2 types, starting with Sartha and Drakhri, when combat arrives.
20. Scale the Ferret down by about 28%. Its model is 14.75 units long where the Rapier is 19.9. Canon lengths are 10.2 m and 19.0 m. The Sabre is already right.

## What already matches

These are right. Later work should not undo them.

- The CVS-65 registry, the green hull, the blue-violet decks, and the twin open runways with red and yellow bow markings.
- Launching from the hangar, forward along the runway and over the bow.
- Landing over the bow, flying aft into the hangar, then turning 180 degrees and settling on a marked stand.
- The two-level hangar with numbered bays, hazard stripes, the 65 sign and the variable gravity signs.
- Green consoles, a red plotting grid and blue uniforms on the bridge.
- Own ship on the left screen and navigation on the right screen in the cockpit. This is exactly how WC2 divides them.
- Deck crew around the fighters, boarding ladders, inspections after landing, and wingmen who escort a damaged fighter home.

## Cockpits

### What the build shows now

| Ship | Picture in use | What that picture is | Correct source |
| --- | --- | --- | --- |
| Rapier | `canopy-arch` | F-95 Morningstar, Special Operations 2 | `PCSHIP.V01` |
| Sabre | `canopy-twin` | Wing Commander I cockpit, most likely the WC1 Rapier (`PCSHIP.V01` in WC1) | `PCSHIP.V04`, already present as `canopy-split` |
| Ferret | `canopy-single` | Ferret, correct, with a website watermark | `PCSHIP.V00` |

&#91;image: Build cockpits on the left beside the correct WC2 cockpits on the right\]

*Left: the pictures the build assigns to the Rapier (top) and the Sabre (bottom). The bottom test picture was taken from a Rapier, so its screen says Rapier. Right: the real WC2 Rapier and Sabre, read from the game files.*

The live radar, speed and screen overlays that were recently added are a good base. They can move to the correct positions below without a redesign.

### How to read the originals

The cockpits are in the `GAMEDAT` folder of your own copy of the game. The files are `PCSHIP.V00` Ferret, `V01` Rapier, `V02` Broadsword, `V03` Epee, `V04` Sabre, `V15` Crossbow and `V41` Morningstar. The attached `wc2_cockpits.py` reads all seven. Run it with the `GAMEDAT` folder and an output folder. It writes 28 transparent pictures and one `cockpit-layout.json`.

The format, for anyone porting it to JavaScript:

1. **Container.** A 32-bit file size, then a table of 32-bit entries. The low 24 bits are the offset and the high 8 bits are the type. The first offset tells you how long the table is. Type 1 is LZW-compressed, which applies to WC1 cockpits. The WC2 cockpits are not compressed.
2. **Sections.** Sections 0 to 3 are the front, two side and rear views, each 320 by 200. Sections 9 and 10 in the Ferret file hold the lit and unlit lamps. The last 314-byte section is the gauge layout.
3. **Picture.** Four signed 16-bit values give the extent right, left, up and down from an anchor point. Pixel spans follow, each with a length key and an x and y position. Odd keys are run-length encoded, and a zero key ends the picture. Pixels never written are the windows, so transparency comes free.
4. **Palette.** The first 768 bytes of `WC2PAL` are 256 RGB colors, 8 bits per channel.
5. **Layout.** 157 signed 16-bit numbers in the same 320 by 200 space. A value of -99 means the ship lacks that gauge.

Gauge positions read from the layout sections, as x and y or as left, top, right, bottom:

| Ship | Radar center | Left screen | Right screen | SET | KPS | Fuel |
| --- | --- | --- | --- | --- | --- | --- |
| Ferret | 92, 137 | none | 123, 99, 195, 161 | 156, 168 | 156, 177 | 51, 168, 67, 197 |
| Rapier | 103, 133 | 0, 98, 72, 164 | 246, 98, 318, 164 | 104, 16 | 201, 16 | 135, 11, 184, 14 |
| Broadsword | 159, 133 | 5, 133, 76, 196 | 242, 133, 312, 196 | 276, 121 | 38, 121 | 193, 120, 223, 148 |
| Epee | 159, 124 | 56, 91, 129, 156 | 189, 91, 262, 156 | 234, 81 | 88, 81 | 230, 171, 260, 183 |
| Sabre | 159, 132 | 6, 133, 76, 196 | 242, 133, 312, 196 | 256, 122 | 57, 122 | 201, 126, 231, 138 |

I checked these by drawing them over the artwork for all seven ships, and they line up. The JSON file also has the lamps, gun power and the six shield and armor bars.

&#91;image: Seven WC2 cockpits with gauge positions drawn over them\]

*Gauge positions drawn over the original art. Top to bottom, left then right: Ferret, Rapier, Broadsword, Epee, Sabre, Crossbow, Morningstar. Yellow marks screens and lamps, cyan marks radar, fuel and guns, white marks shields and armor, red marks speed readouts.*

### How to modernize them

Use the original picture as a blueprint, not as the finished surface. Enlarging 320 by 200 artwork will always look soft next to the 3D ships.

1. **Build the frame and dashboard as 3D geometry.** Trace the window edge from the transparent pixels and the panel edges from the picture. Give the struts real depth so they shift slightly when the pilot's head moves.
2. **Keep the silhouette and the main color.** These identify each ship: gray double arch for the Ferret, tan diagonal struts for the Rapier, blue-violet arch for the Sabre, green wide arch for the Broadsword, copper hoop for the Epee.
3. **Make every gauge a live surface** placed at the layout coordinates. Draw the screens at four to eight times the original size, with a light scan-line effect.
4. **Give the screens their WC2 jobs.** The left one shows own ship, with weapons and damage pages. The right one shows target, navigation and communications, and a speaking pilot's face when a message arrives. The Ferret has only the right one, mounted in the center.
5. **Redraw the radar the WC2 way.** It is not an overhead map. The center circle is ahead of you, the outer ring is behind you, and the four sections between are above, below, left and right. Brightness shows distance.
6. **Use the WC2 targeting marks.** Red brackets are hostile, blue are friendly, white are speaking to you, and a solid box means locked. A white cross marks the nav point.
7. **Wire the lamps.** AUTO lights when autopilot is available, LOCK on missile lock, EJECT when the ship is badly hurt.
8. **Keep the pilot's blue flight suit** and hand on the stick, as simple 3D parts that follow the controls.
9. **Offer a classic mode** that shows the original picture at whole-number scaling, read from your own copy of the game.

Build the Rapier first and get your approval on it before the other ships follow the same method.

## Launch and landing

The flight paths are right. The changes are in timing, camera and procedure.

&#91;image: WC2 launch frames above and landing frames below\]

*WC2 launch (top two rows) and landing (bottom two rows), rebuilt from the game's animation frames. The second fighter leaves while the first is still in view.*

### Launch

1. The bridge or flight deck calls the pilots: "Scramble fighters!" or "Report to the Flight Deck for immediate launch!"
2. Pilots run to their ships, board by ladder and report "All systems green."
3. The pair leaves almost together, one from each runway, forward over the bow.
4. Both fighters bank and roll past a camera fixed low on the deck. This is the signature WC2 launch shot, so add it to the Director.
5. The wing forms up. The leader says "Form on my wing" and the wingman answers "Ready to AutoNav on your mark."

The build holds each launch until the fighter ahead is clear. Keep that rule within a runway. Across the two runways, allow a gap of about one second.

### Landing

1. The pilot targets the Concordia and asks: "Concordia, this is Alpha One, requesting landing clearance."
2. Traffic control clears or refuses. WC2 refuses while enemies are near the ship.
3. Once the fighter is close, the automatic landing system takes over: "ALS linked and engaged." The count is "3... 2... 1... mark!"
4. The fighter crosses the bow, flies aft down the runway, enters the hangar, turns and settles.
5. The deck crew greets the pilot: "Welcome back, sir." Damage is visible on the parked ship.
6. A debriefing follows. It can be formal or a short talk on the deck.

For a busy deck, replace "Go around" with WC2's own delay: "Stay in a parked orbit, we're clearing a freighter for departure." Holding in orbit also fits the existing holding pattern code better than an airport go-around.

## Bridge, crew and communications

### Who serves aboard

| Post | Build today | WC2 |
| --- | --- | --- |
| Fleet commander | none | Admiral Sir Geoffrey Tolwyn, Commander 14th Fleet |
| Flight group commander | Lt Cdr R. Vega | Col. Jeannette "Angel" Devereaux, Commander Flight Group |
| Communications | Ens T. Okafor | Major Edmond |
| Deck crew chief | none | CPO Janet "Sparks" McCullough |
| Executive officer | Cdr E. Shaw | not named in the game |
| Helm | Lt I. Park | not named in the game |
| Navigation | Lt M. Costa | not named in the game |
| Engineering | Lt S. Iqbal | not named in the game |

Park, Costa, Iqbal and Shaw can stay as original junior officers. Vega can stay as the deck controller working under Angel. Okafor can be Edmond's relief.

**Pilots for the roster in the main campaign:** Hobbes, Spirit, Stingray, Jazz, Doomsday, Shadow and Downtown. Shadow dies early in the story and others leave it later, so the chosen date decides who is available. Bear belongs to Special Operations 1. Maniac and his Wild Eagles belong to Special Operations 2.

Wing names in the game include Alpha, Bravo, Gold and Zebra, so Alpha and Bravo are fine. Use Gold in place of Charlie.

### Phrase list

| Moment | Build today | WC2 wording |
| --- | --- | --- |
| Landing granted | "Cleared to land" | "You are cleared to land." / "ALS is linked and ready for your landing." |
| Deck busy | "Go around" | "Stay in a parked orbit." / "Remain in a circular patrol pattern." |
| Recall | "All flights, return to base" | "Return to base." |
| Launch | "Aye, Captain. Launching the patrol" | "Scramble fighters!" |
| Fighter in trouble | "Losing thrust. Request immediate recovery" | Pilot calls by callsign. Control answers "You are cleared to land." |
| Ship alert | none | "Attention, all hands! Battle stations! This is not a drill!" |
| Jump | none | "Signal Jump Alert throughout the ship." / "All stations reporting ready for Jump." |
| Back aboard | "Secured" | "Glad you made it back alive, sir." |
| Pilot lost | none | Search and Rescue is sent for ejected pilots |

The player's order menu in WC2 has these commands: break and attack, keep formation, form on my wing, attack my target, help me out here, return to base, keep radio silence, broadcast freely and damage report. Use these names for wing orders.

Messages should show the speaker's face and name on the right-hand cockpit screen or the bridge communications screen. Faces are a large part of how WC2 communicates.

The current synthetic announcer is one flat voice for everyone. If it stays for now, give each post its own voice and pace. The game's own clips are in `COMMUNIC.S01` to `S37`, but they carry the same sharing limits as the artwork.

### What the screens should say

- **Navigation:** system name, Nav 1 to 3, distance, carrier heading. Use "jump point" and "patrol route", not "relay" and "survey".
- **Communications:** speaker, callsign and traffic control status, with an ALS line: standing by, linked or engaged.
- **Flight operations:** wing, fighter type, pilot callsign, status, and "Clear" or "Hold" for each runway.
- **Engineering:** engines, phase shields, jump drive and the Phase Transit Cannon. The cannon runs along the ship's length and draws on the reactor, so it fits the existing power-sharing system well.
- **Main red grid:** local space around the ship. It is the only large red display on the WC2 bridge, so keep the second red board for the flight deck control room.

## Look of each area

The room pictures are in `MEDIUM.V00` and the door signs in `DOORS.V00`.

| Area | WC2 look | Change for the build |
| --- | --- | --- |
| Bridge | Wide and cool. One long curved console row with round stools, tall windows between gray arches, blue floor, a ladder and a railed upper level | Extend the six-seat room into the long arc. Make the frames light gray and reduce the amber strips |
| Flight deck | Blue-violet floor, two levels of white-lit bays, black and yellow stripes, large lit numbers, gray lift doors | Already close. Light the bays from inside in white |
| Repair deck | Numbered bays with red interiors | Already close. Label it Repair Deck |
| Briefing room | Gray and dark, black wall screen with a green map, a railed round platform where Angel stands | New. The best first interior, because it can show the patrol route |
| Barracks | Red bunks, blue-gray walls, small red and green panels | New. Use it for saved games and pilot records |
| Observation Deck | Green, with sofas, chandeliers, a grand piano and a wide view of space | New. This is where pilots relax in WC2 |
| Offices and comm rooms | Blue or green panels. The communications room is lit red | Later |

&#91;image: WC2 bridge, flight deck, briefing room and barracks\]

*WC2 bridge, flight deck, briefing room and barracks.*

WC2 has no rec room and no bar. Those belong to the Tiger's Claw in the first game. Aboard the Concordia, pilots meet on the Observation Deck or play poker in the barracks.

Door signs that can be used as written: "CVS 65 Concordia, Bridge, secure area, duty personnel only", "Pilot Briefing Room, Restricted", "Comm Alpha" and "Forward Observation Deck, not to be occupied during full alert".

Scenes open with a short caption such as "Flight Deck, TCS Concordia" and a date such as "Stardate 2665.112". The Director can use the same captions when it moves to a new area.

## Project vision edits

The vision's structure holds up well. An independent simulation, a world that runs without the player and persistent pilots all suit the Concordia. The edits below give it a home.

**Opening paragraph.** Replace "with deep roots in the Wing Commander series" with:

> The game is set aboard TCS Concordia, CVS-65, during the events of Wing Commander II. Wing Commander II and its two Special Operations are the authority for art, names, procedures and language. Where they are silent, use the first Wing Commander, then the manuals and novels. Original additions are welcome where canon is silent, and are marked as such in the data.

**Objective 4, autonomous carrier operations.** Add:

> Operations follow Concordia practice: paired launches from both runways, landing clearance from traffic control, recovery by the automatic landing system, and turnaround on the Repair Deck.

**Objective 5, fleet and tactical command.** Add:

> The player works within a chain of command. Admiral Tolwyn commands the fleet, and Angel commands the flight group.

**Objective 6, persistent pilots.** Add:

> Pilots have callsigns, faces, friendships and losses. Wing Commander tells its story through people, so this comes before added ship systems.

**Objective 7, data-driven spacecraft.** Keep the rule against tying the engine to one universe, and add:

> The shipped content is Wing Commander II. Ships from other settings are optional packages that never mix with it by default. Original game artwork and audio stay outside the engine and are read from the player's own copy where possible.

**Cinematic presentation.** Add:

> The Director follows the visual language of WC2: fixed deck cameras, fighters rolling past the lens, location captions and close views of the person speaking.

**Long-term priorities.** Suggested order for the next stages:

1. Cockpits rebuilt for the Rapier, Sabre and Ferret
2. Canon communications, crew and pilots
3. Broadsword and Epee
4. Briefing room, then barracks and Observation Deck
5. Patrol missions by nav points, with optional combat
6. Fleet command and campaigns
7. Intelligent officers and VR

This moves cockpits and pilots ahead of fleet command. They are what makes the game feel like Wing Commander, and combat can still stay optional. Peaceful patrols, escort duty and recoveries are all ordinary Concordia work.

## Sources and limits

- **Game files:** a scratch copy of your Wing Commander II Deluxe Edition, including both Special Operations. Dialogue, signs, names, rooms and cockpits quoted here come from it.
- **WC2 manual:** [Playguide](https://download.wcnews.com/files/manuals/WC2%20Playguide-Manual.pdf) for cockpit screens, radar colors, landing rules, speeds and ship sizes.
- **Wing Commander CIC:** [TCS Concordia](https://www.wcnews.com/wcpedia/TCS_Concordia), [Confederation class](https://www.wcnews.com/wcpedia/Confederation-Class), [Major Edmond](https://wcnews.com/encyclopedia/showrecord.php?id=184), [WC2 room pictures](https://www.wcnews.com/news/6413) and [Morningstar](https://www.wcnews.com/wcpedia/F-95_Morningstar).

**What was not checked**

- I read the code and the existing test pictures. I did not run the game or its tests.
- The WC1 cockpit is identified by its file and its likeness to the WC2 Rapier, not by a name in the file.
- Two small parts of the cockpit format are still unknown: sections 4 to 7, and a few numbers in the layout. Neither is needed for this work.
- WC2 gives no name for the Concordia's helm, navigation, engineering or executive officers. Some may be named in the novels, which I did not search.

The artwork and voices in the game belong to Origin and EA. The pictures in this report are for private reference.
