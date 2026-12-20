# Using your own Wing Commander II files

The game ships with one piece of Wing Commander II art: the animated comm-window portraits in [art/wc2-comms.js](../art/wc2-comms.js), which the build embeds. The cockpit frames and ship interiors are not included. If you own the game, they can be decoded from your own install. The tools only read the game folder and write to a folder outside the repository, which the build then links by file path.

Run these commands from the project directory in PowerShell, replacing GAMEDAT with your game directory.

```powershell
$assets = Join-Path $env:USERPROFILE 'AppData\Local\Concordia\WC2'
python -B tools/wc2_cockpits.py 'GAMEDAT' $assets
python -B tools/wc2_rooms.py 'GAMEDAT' $assets
npm run build
```

Set WC2_COCKPITS before building to use a different folder. Only main campaign ships are selected from the seven decoded sets. The 3D cockpits do not need these files: they are only used by the classic picture view (**B** in a cockpit). Without them, **B** does nothing and the 3D cockpit stays on, and the rooms keep their text and controls. Because the build links them by path, a `Concordia.html` built with them only shows them on the same computer.

To rebuild the comm portraits yourself, run `py -3.11 tools/wc2_comms.py GAMEDAT $assets` (needs numpy, Pillow and Upscayl). A `comms.js` in that folder takes the place of the bundled one.

See [tools/wc2_cockpits.md](../tools/wc2_cockpits.md) for the cockpit file format.
