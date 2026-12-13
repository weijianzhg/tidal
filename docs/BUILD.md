# Building Tidal

From the project folder, use Node.js 22.23 or later. The game has no npm dependencies. Run

```sh
node build.mjs
node --test *.test.mjs
```

Open the generated **index.html** in a browser. The release file **Tidal.html** is the same file renamed. On Ubuntu, `node desktop/package-windows.mjs` rebuilds the game and creates the Windows ZIP using `gdk-pixbuf-thumbnailer` and `zip`.

The [game source](../game) includes the helm, navigation, animals, shaders and synthesised audio. The wave spectrum and transforms are in [spectrum.js](../spectrum.js), [ocean.wgsl](../ocean.wgsl) and [cpu-fft.js](../cpu-fft.js). The sky uses two AI-generated panoramas. Their prompts are in [assets](../assets).

## Fishing references

The in-game guide draws on [MarLIN’s brown shrimp profile](https://www.marlin.ac.uk/species/detail/2031) and [Seafish’s shrimp beam trawl description](https://www.seafish.org/responsible-sourcing/fishing-gear-database/gear/beam-trawl-shrimp-beam-trawl/). The chart, weather response, fuel consumption, prices and catches are simulated for play.
