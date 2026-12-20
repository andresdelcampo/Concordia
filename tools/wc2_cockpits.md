# WC2 cockpit reader

`wc2_cockpits.py` reads the seven flyable cockpits from your own copy of Wing Commander II, including the Special Operations ships. It needs Python 3.8 or later and no packages. The game folder is only read.

```powershell
python tools/wc2_cockpits.py "<path to GAMEDAT>" "<output folder>"
python -m unittest discover -s tools
```

Set `WC2_GAMEDAT` to the game folder before running the tests to include the check against real files. Keep the output folder out of the repository. The PNGs are Origin/EA artwork.

## Output

There are four transparent 320x200 PNGs per ship and one `cockpit-layout.json`. Example, shortened:

```json
{
 "format": "wc2-cockpit-layout",
 "version": 1,
 "space": {"width": 320, "height": 200, "rectangles": "left, top, right, bottom, inclusive"},
 "missing": [],
 "ships": {
  "P-64C Ferret": {
   "file": "PCSHIP.V00",
   "views": {"front": "ferret-front.png", "side1": "...", "side2": "...", "rear": "..."},
   "gauges": {
    "radarCenter": {"value": [92, 137], "words": [111, 112], "confidence": "confirmed"},
    "leftVDU": {"value": null, "words": [103, 104, 105, 106], "confidence": "confirmed"}
   },
   "bars": {
    "fuel": {"value": [51, 168, 67, 197], "words": [32, 33, 34, 35], "confidence": "confirmed",
             "unknown": [{"word": 31, "value": 0}, {"word": 36, "value": 30}]}
   },
   "unknown": [{"word": 0, "value": 18}],
   "raw": [18, 14, 92, 137],
   "layoutSections": [11, 12, 13],
   "sections": [{"index": 4, "type": 224, "bytes": 2432, "role": "unknown"}]
  }
 }
}
```

- `value` is a point or a rectangle. `null` means the ship lacks that gauge. The source marks this with -99 or -98.
- `words` gives the positions of those numbers in `raw`, which always has all 157 signed values.
- `confidence` is `confirmed` when the artwork names the gauge, and `inferred` when the position fits but nothing states its purpose.
- `unknown` lists every remaining number with its position. Nothing is dropped.
- `missing` lists ship files that were not found. The other ships are still written. A damaged file stops the run before anything is written.

## Still uncertain

- `side1` and `side2` are mirror images on six ships and identical on the Broadsword. Which one is left is not proven.
- Only the Ferret labels its shield and armor bars. The same order is inferred for the rest.
- The last 256 bytes of `WC2PAL`, the binary sections marked `unknown` and four numbers per bar have no known purpose.
- The radar dial is opaque in the PNGs. Its magenta is a fill that the game draws over.
