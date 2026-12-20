# TCS Concordia

A carrier simulator set aboard TCS Concordia, CVS-65, during the events of Wing Commander II. You watch, or command, the life of a fleet carrier: fighters launching and landing, deck crews servicing and swapping aircraft, the bridge running patrols, jumps and convoy escorts, and a crew whose pilots tire, gain confidence and build friendships over a long campaign.

This is a free, non-commercial, unofficial fan project. It is a work in progress, and combat is not in yet.

**Sneak peek:** [watch it on YouTube](https://youtu.be/jJjFzHlL7-o)

## Quick start

You need [Node.js](https://nodejs.org/) 18 or later and a browser with hardware-accelerated WebGL 2. Chrome is recommended, and the launcher is for Windows.

```powershell
npm ci
npm run build
```

The build writes a single, offline file, `Concordia.html`. Double-click **Launch Concordia.cmd** to open it full screen in its own Chrome window, or open `Concordia.html` directly in your browser. No internet connection is needed to play.

Once it is running, press **P** to start a patrol, **H** to hide the controls and **D** to let the Director camera follow the action. [Playing TCS Concordia](docs/playing.md) covers every control and system.

## Wing Commander II art

The animated comm-window portraits and the upscaled briefing room come from Wing Commander II and are included. The cockpit frames are not: if you own the game, the build picks them up from your local install. See [Using your own Wing Commander II files](docs/wc2-files.md). Without them the game still runs, with simpler stand-ins.

## Tech

TCS Concordia is a browser game written in plain JavaScript.

- **Rendering:** [Three.js](https://threejs.org/) on WebGL 2.
- **Build:** Node.js and [esbuild](https://esbuild.github.io/) bundle the code, models, voices and textures into one self-contained HTML file (`build.cjs`).
- **Simulation:** a deterministic engine that also runs headless in Node (`npm run headless`).
- **Tests:** Node test scripts (`npm test`) and Chrome checks driven by [Playwright](https://playwright.dev/).
- **Asset tools:** Python and Node scripts that convert the source models, heads and voice recordings into packed `.bin` files.
- **Voices:** original voices generated locally with Qwen3-TTS and OmniVoice.

More in [Development](docs/development.md) and [Simulation architecture](docs/architecture.md).

## Credits

- **Adam “Klavs” Burch** for the TCS Concordia, the Rapier, Sabre and Ferret fighters and the Waterloo-class cruiser, from his models hosted by the [Wing Commander CIC](https://www.wcnews.com/).
- **The Wing Commander CIC** for hosting the fan models, the [WC3D Collection](https://www.wcnews.com/wcpedia/WC3D_Collection_Index) of Origin's original WC2 models (the Clydesdale transport, space station and Gilgamesh destroyer) and the WC2 manuals.
- **The MakeHuman community** (Manuel Bastioni, Data Collection AB, Joel Palmius, Jonas Hauquier and others) for the CC0 head meshes and assets.
- **Three.js** (MIT license), whose license is embedded in the built game.

[Models, voices and asset pipeline](docs/assets.md) lists each source in detail.

## Disclaimer

Wing Commander is a trademark of Electronic Arts Inc. This project is not affiliated with, endorsed by or sponsored by Electronic Arts or Origin Systems. Wing Commander characters, ships and settings belong to their owners and appear here only in a free, non-commercial fan work. If you hold rights to anything in this repository and want it removed, please open an issue.

## Documentation

- [Playing TCS Concordia](docs/playing.md): controls, campaigns, orders and systems
- [Using your own Wing Commander II files](docs/wc2-files.md)
- [Models, voices and asset pipeline](docs/assets.md)
- [Development](docs/development.md): tests and checks
- [Simulation architecture](docs/architecture.md)
- [Wing Commander II alignment review](docs/wc2-alignment-review.md): how the game was checked against WC2
