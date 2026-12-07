// Inspects the hosted PMTiles extract and rewrites scripts/pmtiles-layers.json
// from the live file, so the style in public/styles/nearu.json can be checked
// against the layers the extract really carries.
//
// Run from the repo root:
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env.local scripts/inspect-pmtiles.mjs
//
// NEXT_PUBLIC_PMTILES_URL must point at the hosted extract.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PMTiles } from "pmtiles";
import { LUSAKA_BBOX, tileUrlsForBbox } from "../src/lib/geo.ts";

// The extract is capped at zoom 12 so the offline pack stays small on metered data.
const OFFLINE_MAX_ZOOM = 12;
const LAYER_LIST_PATH = fileURLToPath(
  new URL("../scripts/pmtiles-layers.json", import.meta.url)
);

function coversGreaterLusaka(header) {
  return (
    header.minLon <= LUSAKA_BBOX.minLng &&
    header.maxLon >= LUSAKA_BBOX.maxLng &&
    header.minLat <= LUSAKA_BBOX.minLat &&
    header.maxLat >= LUSAKA_BBOX.maxLat
  );
}

async function main() {
  const remote = process.env.NEXT_PUBLIC_PMTILES_URL;
  if (!remote) {
    console.error("Set NEXT_PUBLIC_PMTILES_URL before running this script");
    process.exit(1);
  }

  const tiles = new PMTiles(remote);
  const header = await tiles.getHeader();
  const metadata = await tiles.getMetadata();
  const layers = (metadata?.vector_layers ?? []).map((layer) => layer.id).sort();

  if (layers.length === 0) {
    console.error(
      "The extract reports no vector layers, so it is the wrong file. Re-run the pmtiles extract."
    );
    process.exit(1);
  }

  writeFileSync(LAYER_LIST_PATH, JSON.stringify(layers, null, 2) + "\n");

  console.log("tiles addressed:", header.numAddressedTiles);
  console.log("tiles with content:", header.numTileContents);
  console.log("zoom range:", header.minZoom, "-", header.maxZoom);
  console.log("layers:", layers.join(", "));

  if (!coversGreaterLusaka(header)) {
    console.warn(
      "Warning: the extract bounds do not cover Greater Lusaka (" +
        header.minLon +
        "," +
        header.minLat +
        " -> " +
        header.maxLon +
        "," +
        header.maxLat +
        ")."
    );
  }

  if (header.maxZoom > OFFLINE_MAX_ZOOM) {
    console.warn(
      "Warning: the extract reaches zoom " +
        header.maxZoom +
        ". Zoom " +
        OFFLINE_MAX_ZOOM +
        " keeps the offline pack small."
    );
  }

  const offlineTiles = tileUrlsForBbox(
    LUSAKA_BBOX,
    OFFLINE_MAX_ZOOM,
    OFFLINE_MAX_ZOOM,
    "{z}/{x}/{y}"
  );
  console.log(
    "offline tiles for Greater Lusaka at zoom " + OFFLINE_MAX_ZOOM + ":",
    offlineTiles.length
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
