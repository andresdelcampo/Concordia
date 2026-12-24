# TCS Concordia

A carrier simulator set aboard TCS Concordia, CVS-65, during the events of Wing Commander II. You watch, or command, the life of a fleet carrier: fighters launching and landing, deck crews servicing and swapping aircraft, the bridge running patrols, jumps and convoy escorts, and a crew whose pilots tire, gain confidence and build friendships over a long campaign.

This is a free, non-commercial, unofficial fan project. It is a work in progress, and combat is not in yet.

**Sneak peek:** [watch it on YouTube](https://youtu.be/jJjFzHlL7-o)

## Install and play (Windows, step by step)

You don't need to know any programming. You set the game up once, which takes a few minutes, and from then on you just double-click to play.

**1. Install the two programs the game needs**

- [Google Chrome](https://www.google.com/chrome/), if you don't have it already.
- [Node.js](https://nodejs.org/). Download the **LTS** Windows installer, run it and keep clicking **Next** with the default options. Node.js is only used to put the game together.

**2. Download the game**

- Click **[Download Concordia (ZIP)](https://github.com/andresdelcampo/Concordia/archive/refs/heads/main.zip)**. It is about 73 MB. You can also get it from the green **Code** button at the top of this page, under **Download ZIP**.

**3. Extract the ZIP**

- Open your **Downloads** folder, right-click **Concordia-main.zip** and choose **Extract All...**, then **Extract**.
- Open the extracted **Concordia-main** folder. If there is another **Concordia-main** folder inside, open that one too. You are in the right place when you can see **Launch Concordia** and **README** among many other files.

Don't skip the extraction: the game can't be built from inside the ZIP.

**4. Build the game (only once)**

- In that same folder, click an empty part of the address bar at the top of the window (where the folder's name is), type `cmd` and press **Enter**. A black window opens.
- Type this line, press **Enter** and wait until it finishes. It needs an internet connection:

  ```
  npm ci
  ```

- Then type this one and press **Enter**:

  ```
  npm run build
  ```

- When it finishes without errors, there is a new file called **Concordia.html** in the folder. That is the whole game. You can close the black window.

**5. Play**

- Double-click **Launch Concordia**. The game opens full screen in its own Chrome window and no longer needs the internet.
- If Windows shows a blue "Windows protected your PC" message, click **More info** and then **Run anyway**. It can appear for scripts downloaded from the internet.
- The first launch also creates a **TCS Concordia** shortcut in the folder, which you can copy to your desktop.

Once it is running, press **P** to start a patrol, **H** to hide the controls and **D** to let the Director camera follow the action. Press **F11** to leave or return to full screen, and **Alt+F4** to quit. [Playing TCS Concordia](docs/playing.md) covers every control and system.

### If something goes wrong

| What you see | What to do |
| --- | --- |
| `'npm' is not recognized...` | Node.js is missing, or the black window was already open when you installed it. Install Node.js, close the black window and repeat step 4. |
| `npm ci` complains about a missing `package-lock.json`, or `Missing script: "build"` | The black window is in the wrong folder. Close it, open the folder that contains **Launch Concordia** and repeat step 4. |
| `running scripts is disabled on this system` | You are in PowerShell. Type `cmd`, press **Enter** and try the command again. |
| The launcher says it can't find **Concordia.html**, or Chrome shows "Your file couldn't be accessed" | The game hasn't been built yet. Do step 4. |
| The game is very slow or the screen stays black | In Chrome's settings, under **System**, turn on **Use graphics acceleration when available**, and check that your graphics drivers are up to date. |

To update to a newer version, download the ZIP again and repeat steps 2 to 5.

### For developers, Mac and Linux

You need [Node.js](https://nodejs.org/) 18 or later and a browser with hardware-accelerated WebGL 2.

```
git clone https://github.com/andresdelcampo/Concordia.git
cd Concordia
npm ci
npm run build
```

Then open `Concordia.html` in your browser. The full-screen launcher is for Windows only.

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
- [Using your own Wing Commander II files](docs/wc2-files.md): optional original cockpits
- [Models, voices and asset pipeline](docs/assets.md)
- [Development](docs/development.md): tests and checks
- [Simulation architecture](docs/architecture.md)
- [Wing Commander II alignment review](docs/wc2-alignment-review.md): how the game was checked against WC2

---

For more of my projects, visit [Software Workshop](https://andresdelcampo.github.io/software-showcase/).
