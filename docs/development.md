# Development

See [Simulation architecture](architecture.md) for the review, command API, save format and air wing operations. Run `npm run headless` with Node.js to watch a survey and recovery as JSON events without a browser. Use `npm test` for engine tests and `npm run build` for the offline application.

Run `node scale.cjs` to measure Concordia and her fighters and test that both launch rails are clear. Interior sets use separate coordinates. The art pass uses a sky reflection probe, surface relief, contact shadows and deck reflections. An accelerated WebGL 2 browser is recommended, particularly at high resolutions.

Run `npm test` for the full engine suite, `node soak-command.mjs` for two simulated hours with minute-by-minute save checks and `node check-command.cjs` after rebuilding for the offline Chrome walkthrough. Screenshots use the prefix `test-pictures/command-`.

Run `npm ci` and `node build.cjs` to rebuild the single-file game. Run `node test.cjs` for simulation tests and `node check.cjs` for Chrome interaction tests and screenshots. The Three.js MIT license is embedded in Concordia.html.

## Chrome checks

Run `node check-storage.cjs` to capture deck, storage, crew and bridge views. Run `node check-watch.cjs` after building for a ten-minute simulated watch in offline Chrome. It accelerates quiet periods, plays the emergency at normal speed and captures hidden-interface frames as `test-pictures/Watch-*.jpg`. All Chrome checks write screenshots under `test-pictures/`.

Run `node check-bridge.cjs` after rebuilding to check camera changes, context-menu suppression and the emergency stations in offline Chrome.
