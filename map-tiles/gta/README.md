GTA V map tiles for the Legacy live map.

Source: https://github.com/Flamm64/GTA-V-World-Map

The tiles are kept outside `client/public` so `npm run build` does not copy
~1.2 GB into `dist`. Express serves them directly from `/map-tiles/gta/...`
with long cache headers.

Tile path format:

- `/map-tiles/gta/Satellite/{z}_{x}_{y}.jpg`
- `/map-tiles/gta/Roadmap/{z}_{x}_{y}.jpg`
- `/map-tiles/gta/Atlas/{z}_{x}_{y}.jpg`

Current zoom range used by the portal: z2-z7.
