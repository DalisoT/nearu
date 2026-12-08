/**
 * Print the layer names and the attribute keys inside one tile of the basemap.
 *
 * The MapLibre style filters on attribute names such as class and kind. If a
 * name is wrong the layer silently renders nothing, which is very hard to
 * spot on a map. This reads a real tile over HTTP and tells you what is
 * actually in it.
 *
 *   node scripts/inspect-tile.mjs <pmtiles-url> [zoom]
 *
 * It decodes with @mapbox/vector-tile and pbf, which arrive as dependencies
 * of maplibre-gl rather than as direct ones. That is fine for a script that
 * only ever runs on this machine.
 */

import { PMTiles } from "pmtiles";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";

const url = process.argv[2];
const zoom = Number(process.argv[3] ?? 14);
const lng = 28.3228;
const lat = -15.3875;

if (!url) {
  console.error("Pass the pmtiles url as the first argument");
  process.exit(1);
}

const n = Math.pow(2, zoom);
const x = Math.floor(((lng + 180) / 360) * n);
const rad = (lat * Math.PI) / 180;
const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);

const tiles = new PMTiles(url);
const tile = await tiles.getZxy(zoom, x, y);
if (!tile) {
  console.error("No tile at " + zoom + "/" + x + "/" + y);
  process.exit(1);
}

const decoded = new VectorTile(new Pbf(tile.data));
console.log("tile " + zoom + "/" + x + "/" + y);

for (const name of Object.keys(decoded.layers)) {
  const layer = decoded.layers[name];
  const length = layer.length;
  const props = length > 0 ? layer.feature(0).properties : {};
  console.log("\n" + name + " (" + length + " features)");
  console.log("  keys: " + Object.keys(props).join(", "));
  console.log("  sample: " + JSON.stringify(props).slice(0, 280));
}
