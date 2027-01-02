# Concordia voice kit

What is needed to add or redo a line in the same voices. The simulator does not load this folder at run time; it lives in the project so the voices stay with the game. Run the scripts from here, e.g. `phrases/scripts/perform.py phrases/scripts/corpus.json phrases/voices.json OUT 0`. Reference paths in `phrases/voices.json` are relative to that file.

- `references/`: the clip that defines each voice, with its exact words in `references.json`.
- `clean-takes/`: the 101 chosen takes before the radio effect, listed in `lines.json`. Hobbes's are before his pitch is lowered (`asetrate=24000*0.74,aresample=24000,atempo=1.22`).
- `scripts/`: voice design, cloning, checking and the radio effect. Paths inside them point to a temporary working folder and need adjusting.

Angel and Sparks use OmniVoice from VoiceStudio. Everyone else uses Qwen3-TTS from `D:\Models\Models-Voice\Qwen3-TTS`, run with VoiceStudio's Python.
In the project, `tools/pack-voices.py` packs finished lines into `Voices.bin`.

## Phrases (December 2026)

`phrases/` holds the bridge, flight and civilian messages and Major Edmond's new voice. She now has a neutral American accent: the older Edmond clips in `references/` and `clean-takes/` are retired.

- `voices.json`: the reference clip for every voice. `takes/`: the accepted clean takes.
- `scripts/`: `corpus.json` lists the phrases (the current list; `corpus.py` still says Lark Terminal where the game now has Caernarvon Station). Record on the PC with `guard.py`, which runs `perform.py` one speaker at a time and stops when memory gets low or a step hangs (run it with an ordinary Python and pass VoiceStudio's as its first argument). Then run `judge.py`, `render.py`, and `tools/pack-voices.py FOLDER --add` in the project.

Costa is now a woman (`phrases/references/CostaF-1.wav`). Her earlier male voice belongs to the Caernarvon Station comms officer: the reference is `clean-takes/006.flac`, and his old Costa takes are in `phrases/retired/costa-male/`.

`scripts/convoy.json` (takes 662 to 703) holds the convoy calls added on 17 December 2026: departures by jump point, and the receivers TCS Vigilant, Dawn and Beacon, which share the terminal voices.

`scripts/landings.json` (takes 704 to 856, 18 December 2026) holds landings on TCS Gettysburg and at Mirage and Keel Terminals. Gettysburg's flight controller was designed with the last entry of `scripts/cast.json`; his reference is `references/Gettysburg-2.wav`.

`scripts/reactor.json` (takes 857 to 879, 19 December 2026) holds Iqbal's reactor power lines and Costa's "Debris inbound. Point defence active." The shield percentages are recorded in steps of ten.

`scripts/charging.json` (takes 880 to 891, 30 December 2026) holds Shaw's jump drive charge in steps of ten and Angel's "Combat damage." and "Transport lost."

`scripts/war.json` (not recorded yet, January 2027) holds the lines of the war for Enigma: Tolwyn's and Angel's orders, and the landings at Olympus and Pembroke Stations, which replace Mirage and Keel Terminals. Until they are recorded the game shows them as captions.
