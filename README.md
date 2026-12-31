# Dwarka Drive

A 3D open-world driving game on the real street map of Dwarka, New Delhi, at sunset. Built with Three.js and shipped as one HTML file.

## Play

Open `index.html` in a desktop or mobile browser. It needs internet for Three.js and the fonts.

| Key | Action |
| --- | --- |
| W A S D | Drive |
| Space | Drift |
| C | Change camera |
| L | Cabin light colour |
| M | Full map and routes |
| 1 to 6 | Swap car |
| X | Mute |

The in-game help lists every control.

## Build

```
python build.py
```

This joins `src/` and `assets/` into `index.html`.

- `src/`: page, map data, world, cars, physics, traffic, main loop
- `assets/`: textures and packed 3D models
- `map/`, `tools/`: source map data and the scripts that prepared it (reference only, their paths need editing)
- `tests/`: Playwright checks (reference only, their paths need editing)

## Known limits

The ground is flat, so flyovers and UER-II are not raised. Building heights and fronts are estimates.

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL
- Supercar: [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, DGG, modified, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Other cars: Innerscene, CC0
- Ground textures: Babylon.js (CC BY 4.0), three.js, Poly Haven (CC0)
- Trees generated with ez-tree (MIT)
