# TCS Concordia

A carrier simulator set aboard TCS Concordia, CVS-65, during the events of Wing Commander II. You watch, or command, the life of a fleet carrier: fighters launching and landing, deck crews servicing and swapping aircraft, the bridge running patrols, jumps and convoy escorts, and a crew whose pilots tire, gain confidence and build friendships over a long campaign.

This is a free, non-commercial, unofficial fan project. It is a work in progress.

**Sneak peek:** [watch it on YouTube](https://youtu.be/jJjFzHlL7-o)

## Install and play (Windows, Mac and Linux)

The game runs in [Google Chrome](https://www.google.com/chrome/) on Windows, Mac and Linux. Everyone uses the same download: **[Concordia-Preview-1.zip](https://github.com/andresdelcampo/Concordia/releases/download/preview-1/Concordia-Preview-1.zip)**, from the [Preview 1 release](https://github.com/andresdelcampo/Concordia/releases/tag/preview-1). Then follow the steps for your system.

### Windows

1. In your Downloads folder, right-click the ZIP and choose **Extract All...**
2. In the extracted **Concordia** folder, double-click **Launch Concordia**. The game opens full screen. **F11** leaves full screen and **Alt+F4** quits.
3. If Windows shows "Windows protected your PC", click **More info** and then **Run anyway**.

### Mac

1. In your Downloads folder, double-click the ZIP to extract it.
2. In the extracted **Concordia** folder, right-click **Concordia.html** and choose **Open With > Google Chrome**.
3. Press **Control+Command+F** for full screen.

### Linux

1. Extract the ZIP.
2. In the extracted **Concordia** folder, open **Concordia.html** with Chrome.
3. Press **F11** for full screen.

**Launch Concordia** is only a Windows shortcut for opening the game full screen. Mac and Linux players don't need it: the whole game is in **Concordia.html**.

### Once it is running

Press **P** to start a patrol, **H** to hide the controls and **D** to let the Director camera follow the action. [Playing TCS Concordia](docs/playing.md) covers every control and system.

If the game is very slow or the screen stays black, turn on **Use graphics acceleration when available** in Chrome's settings, under **System**.

Want the latest changes, or to modify the game? See [how to build it yourself](docs/building.md).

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
- The **[wc2-re](https://github.com/neuromancer/wc2-re)** project, whose reconstruction of the original program documents how WC2's pilots decide and shoot.
- **Marc** for the Kilrathi Fralthra cruiser, from the model shared through the [Wing Commander CIC](https://www.wcnews.com/news/update/6937). No license is stated for it.
- **The Wing Commander CIC** for hosting the fan models, the [WC3D Collection](https://www.wcnews.com/wcpedia/WC3D_Collection_Index) of Origin's original WC2 models (the Clydesdale transport, space station, Gilgamesh destroyer and the other Kilrathi ships) and the WC2 manuals.
- **The MakeHuman community** (Manuel Bastioni, Data Collection AB, Joel Palmius, Jonas Hauquier and others) for the CC0 head meshes and assets.
- **Three.js** (MIT license), whose license is embedded in the built game.

[Models, voices and asset pipeline](docs/assets.md) lists each source in detail.

## Disclaimer

Wing Commander is a trademark of Electronic Arts Inc. This project is not affiliated with, endorsed by or sponsored by Electronic Arts or Origin Systems. Wing Commander characters, ships and settings belong to their owners and appear here only in a free, non-commercial fan work. If you hold rights to anything in this repository and want it removed, please open an issue.

## Documentation

- [Playing TCS Concordia](docs/playing.md): controls, campaigns, orders and systems
- [Building it yourself](docs/building.md): step by step from the source code
- [Using your own Wing Commander II files](docs/wc2-files.md): optional original cockpits
- [Models, voices and asset pipeline](docs/assets.md)
- [Development](docs/development.md): tests and checks
- [Simulation architecture](docs/architecture.md)
- [Wing Commander II alignment review](docs/wc2-alignment-review.md): how the game was checked against WC2

---

For more of my projects, visit [Software Workshop](https://andresdelcampo.github.io/software-showcase/).
