# Models, voices and asset pipeline

Where each model, texture and sound comes from, and how to rebuild the packed `.bin` files.

## TCS Concordia

The simulator uses [Klavs’ Concordia FBX hosted by the Wing Commander CIC](https://download.wcnews.com/files/fans/klavs/Concordia-final.fbx). The model keeps its original proportions. The simulator adds a weathered green hull, blue-violet flight decks, hull number 65, runway markings and amber exhausts based on the Wing Commander II references. The hangar is fitted inside the hull.

The offline build embeds Concordia.bin. To regenerate it from the source FBX, run `node pack-concordia.mjs "path/to/Concordia-final.fbx"` followed by `node build.cjs`. The conversion bakes transforms, quantizes positions and normals, assigns paint regions and compresses the mesh. No source download is required to play. Redistribution terms for the FBX are unverified.

## Fighters

Concordia launches two each of the F-44G Rapier II, F-57 Sabre and P-64 Ferret from Adam “Klavs” Burch’s [Terran model archive](https://download.wcnews.com/files/fans/klavs_terran_models.zip). The Rapier and Sabre use the Concordia liveries.

Redistribution terms for the WC2 assets are unverified.

The Broadsword and Epee fly on reshaped Rapier and Sabre hulls, repainted in their Wing Commander II colours by `tools/paint_variants.py`.

## Escorts, cruisers, stations and traffic

The offline build embeds Klavs’ Waterloo (Gettysburg), about 240 simulation units long, repainted in Concordia's olive, slate and deck blue. To regenerate Waterloo.bin, place klavs_waterloo.zip in the project root and run `python pack-escorts.py` with Pillow, then `npm run build`. Redistribution terms are unverified. The destroyers William Tell and Hector are Origin's own WC2 Gilgamesh (see below), 150 units long, with engines placed at the model's own outlets.

Civilian traffic and the destroyers use Origin's own Wing Commander II source models from the [WC3D Collection on the Wing Commander CIC](https://www.wcnews.com/wcpedia/WC3D_Collection_Index): the Clydesdale transport (ANCLYDE.3DS) flies the freighter, tender, courier and auxiliary lanes, the Confederation space station (ANSPST.3DS) serves the three systems with fixed ports, and the Gilgamesh (ANGILGA.3DS) flies as William Tell and Hector. The station is a WC2 Star Base, 1,200 m against Concordia's 855 m, so it is 610 units across; convoys berth 400 units either side of it. The packer redraws the 1991 textures at 8× with crisp seams, hatches and vents and a matching bump map, lights the bridge and walkway windows, shades each hull with its own smoothing groups, subdivides curved hulls, and lifts faces that share a plane so they do not flicker. In the game, untextured hull colours take Concordia's plating and the bright 1991 palette is graded towards Concordia's. The hull lettering is mirrored on the port side so it reads correctly. The offline build embeds `Transports.bin` and `Capships.bin`. To regenerate them, download ANCLYDE.zip, ANSPST.zip, ANGILGA.zip and ANWATER.zip from that page into one folder, run `python tools/pack-transports.py path/to/folder` with Pillow and NumPy, then `npm run build`. The relief cruisers use the Waterloo model in Capships.bin. The models were copied from Origin's hard drive in 1998. Redistribution terms are unverified. Nav points have no beacon, as in Wing Commander II.

## Kilrathi ships

The Sartha, Drakhri, Jalkehi, Grikath, Dorkathi, Kamekh and Ralatha are Origin's own Wing Commander II source models from [the CIC archive](https://download.wcnews.com/files/wing2/3D/) (ANSARTHA, ANDRAK, ANJALKE, ANGRI, ANDORK, ANKAMEKH and ANRAL). The archive's Fralthra file is empty, so the cruiser is [Marc's fan model](https://download.wcnews.com/files/wing2/marc-fralthra.rar). Marc sent it to the CIC, which [published it for download](https://www.wcnews.com/news/update/6937). Neither the news post nor the archive states a license, so redistribution permission is unconfirmed.

`tools/pack-kilrathi.py` shares its code with `pack-transports.py`. It redraws the 1991 paint at 8x with rounded edges, subdivides curved hulls and lays plates, vents and machinery over them. Detail stays inside one painted area, so claw marks, bands and canopies are left clean. Put the zips and an unpacked `fralthra` folder in one directory, run `python tools/pack-kilrathi.py path/to/folder` and rebuild. It writes `Kilrathi-fighters.bin`, `Kilrathi-capships.bin` and `Kilrathi-elite.bin`.

`Kilrathi-elite.bin` holds the starbase K'tithrak Mang (ANKTITH), Prince Thrakhath's Bloodfang (ANBLOOD) and the Strakha stealth fighter (ANSTRAKH), from the same archive. Rerun `node tools/hull-scan.cjs` if the starbase's size changes. The playguide gives no length for the starbase or the Strakha, so those sizes are ours. Lengths follow the WC2 playguide at Concordia's scale.

## Crew heads and portraits

The four generated portrait sheets in [portraits](../portraits/) supply the facial textures and proportions. The radio portraits informed the named cast. Park, Costa, Iqbal and Shaw use the earlier bridge models as references. [Generation prompts](../portraits/prompts.json) record the source for each sheet.

The human meshes fit the eyes, nose, lips, chin and five widths along each face. A thin-plate spline moves the head, eyes, eyelids and lashes together in both the open and closed poses. The portrait fades into the skin near the ears, neck and moving eyelids. [groom.js](../groom.js) builds the hair over the fitted skull and sets the hairline, volume, colour and direction of the strands for each person. [tresses.js](../tresses.js) grows the hair of Costa and Angel: each guide leaves the scalp, is combed from the parting, falls under its own weight and slides over the skull, ears, neck and headset, and a thin card of strands follows it. [hair-locks.js](../hair-locks.js) shapes modelled locks from the radio portraits for Sparks, Edmond and Tolwyn, and from the earlier bob cut for Shadow. Profile depth and the back of each hairstyle are estimates. Hobbes has a separate sculpt, ears and muzzle in [kilrathi.js](../kilrathi.js).

To replace a portrait, keep the 2 × 2 layout with 627-pixel square cells. Update the landmarks and contour widths in [tools/pack-portraits.cjs](../tools/pack-portraits.cjs) and the hairline in `groom.js`. Run `node tools/pack-portraits.cjs` with ImageMagick 7 and the project dependencies installed, then `npm run build`. The packer reads `Heads.bin` and creates `Portraits.bin` with the textures, measurements, fitted meshes and projection coordinates. Run `node check-heads.cjs` to compare the sources with the lit models in `test-pictures/Portrait-front.jpg` and `test-pictures/Portrait-fit.jpg`. The same check renders four views of each layered hairstyle in `test-pictures/Cast-hair.jpg`.

The human heads use the [MakeHuman hm08 mesh and targets](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) and [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), released under [CC0](https://www.makehumancommunity.org/mpfb/faq/build_other_chargen.html). Credits include Manuel Bastioni, Data Collection AB, Joel Palmius and Jonas Hauquier. Hobbes uses a custom feline mesh. The articulated bodies and background deck crew remain procedural.

The offline build embeds `Heads.bin`. To regenerate it, install ImageMagick 7, check out the MakeHuman revision linked above and download the [system assets CC0 ZIP](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip) (SHA-256 `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107`). Run `python tools/pack-heads.py path/to/makehuman/data path/to/makehuman_system_assets_cc0.zip` followed by the portrait packer and `npm run build`. The head check also tests assignment changes and renders the full cast from several angles, with helmets and mid-blink, in `test-pictures`.

## Voices

The supplied bridge and flight-deck pictures informed the angled frames, blue uniforms, green consoles, red plotting grids and service gallery. Dialogue uses recorded, locally generated voices from `Voices.bin`, one per character, with the radio effect already applied. The voices are original and contain no game audio. `voices.js` plays them and drives the comm video's mouths. Bridge, flight and civilian messages name ships, places and pilots, so they are recorded as phrases that `voice-lines.js` joins into one call. A line without a recording falls back to a browser voice. `tools/pack-voices.py` rebuilds the bank or adds to it, `node check-voices.cjs` checks the recordings, and `node test-voices.mjs` flies long campaigns to find messages without one. The older audio banks are no longer loaded.

The voice references, clean takes and scripts are kept in [voice-kit](../voice-kit/README.md).

## Engine audio

`Engines.bin` contains SOUND10–13.DAD from the supplied Wing Commander Armada (1994) DATA.TRE. The offline build embeds those four samples. Regenerate with `python pack-engines.py "path/to/Wing Commander Armada (1994).zip"` and rebuild. The game archive is read only during extraction. Redistribution rights for these sounds have not been verified. Run `node check-engines.cjs` to test the mix in Chrome.
