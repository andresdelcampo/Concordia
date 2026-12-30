# Building TCS Concordia yourself

These are the Windows steps. On Mac or Linux, go to [Mac, Linux and developers](#mac-linux-and-developers).

## Windows, step by step

To just play, use the ready-made download in the [README](../README.md). Follow these steps only if you want changes made since that release. You don't need to know any programming.

**1. Install the two programs the game needs**

- [Google Chrome](https://www.google.com/chrome/), if you don't have it already.
- [Node.js](https://nodejs.org/). Download the **LTS** Windows installer, run it and keep clicking **Next** with the default options. Node.js is only used to put the game together.

**2. Download the game**

- Click **[Download Concordia (ZIP)](https://github.com/andresdelcampo/Concordia/archive/refs/heads/main.zip)**. It is about 73 MB. You can also get it from the green **Code** button on the [project page](https://github.com/andresdelcampo/Concordia), under **Download ZIP**.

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

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `'npm' is not recognized...` | Node.js is missing, or the black window was already open when you installed it. Install Node.js, close the black window and repeat step 4. |
| `npm ci` complains about a missing `package-lock.json`, or `Missing script: "build"` | The black window is in the wrong folder. Close it, open the folder that contains **Launch Concordia** and repeat step 4. |
| `running scripts is disabled on this system` | You are in PowerShell. Type `cmd`, press **Enter** and try the command again. |
| The launcher says it can't find **Concordia.html**, or Chrome shows "Your file couldn't be accessed" | The game hasn't been built yet. Do step 4. |

To update to a newer version, download the ZIP again and repeat steps 2 to 5.

## Mac, Linux and developers

You need [Node.js](https://nodejs.org/) 18 or later and a browser with hardware-accelerated WebGL 2.

```
git clone https://github.com/andresdelcampo/Concordia.git
cd Concordia
npm ci
npm run build
```

Then open `Concordia.html` in Chrome. The full-screen launcher is for Windows only.
