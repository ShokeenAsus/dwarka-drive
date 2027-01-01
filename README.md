# Dwarka Drive

A 3D open-world driving game on the real map of Dwarka, New Delhi: true building outlines, named schools, societies and shops, service lanes and driveable flyovers, with people, two-wheelers and e-rickshaws on the streets, at any hour and in any weather. Built with Three.js and shipped as one HTML file.

## Play

Open `index.html` in a desktop or mobile browser. It needs internet for Three.js and the fonts.

| Key | Action |
| --- | --- |
| W A S D | Drive |
| Space | Drift |
| C | Change camera |
| L | Cabin light colour |
| Mouse drag, wheel | Look around, zoom |
| V | Free mouse look |
| B | Look back |
| M | Full map, search and routes |
| T | Time of day |
| Y | Clear, rain, fog |
| G | Garage |
| H | Horn |
| 1 to 6 | Swap car |
| R | Back on the road, car repaired |
| X | Mute |

The in-game help lists every control.

## Build

```
python build.py
```

This joins `src/` and `assets/` into `index.html`.

- `src/`: page, world, cars, physics, traffic and sound, weather and garage, lens effects, street life, main loop
- `assets/`: textures, packed 3D models and the packed map
- `map/`: the OpenStreetMap extract and the scripts that turn it into `assets/map.json.gz` (reference only, their paths need editing)
- `tools/`: scripts that prepared the car and tree models (reference only), plus `dev.js`, which loads any commit for a quick try-out
- `tests/`: Playwright checks (reference only, their paths need editing)

## Known limits

Building outlines, names and roads come from OpenStreetMap. Most building heights, all building fronts, ramp slopes, flyover heights, metro station details, power lines, speed breakers and road damage are estimates. Places that are not named in OpenStreetMap have no name here.

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL
- Supercar: [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, DGG, modified, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Other cars: Innerscene, CC0
- Ground textures: Babylon.js (CC BY 4.0), three.js, Poly Haven (CC0)
- Trees generated with ez-tree (MIT)
- Central Road (kerbs, dividers, Sector 10 market) and Road 205 (shaded strip, railings, painted walls) modelled by eye from street photos by skysign on [Mapillary](https://www.mapillary.com), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). No photos are included in the game.
