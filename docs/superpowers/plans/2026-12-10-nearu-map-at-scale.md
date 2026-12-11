# The map that can carry the country Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The map groups nearby pins into count bubbles and fetches the country the visitor is looking at, so two thousand five hundred places read as a map rather than a pile.

**Architecture:** Two pure modules hold everything that can be tested without a browser. `src/lib/map/places-collection.ts` builds the GeoJSON and the cluster radius maths; `src/lib/map/layers.ts` holds the three layer definitions. `NearuMap` gains an `onMove` callback and reports its centre once the movement settles, and `HomeClient` uses that centre as the centre of the query, so a pan brings the places of the place you panned to.

**Tech Stack:** Next.js 15 App Router, TypeScript, MapLibre GL 4, Vitest, plain CSS.

## Global Constraints

- Plain CSS. No Tailwind. New rules go in `src/app/globals.css`.
- The map style is `public/styles/nearu.json`. Its glyphs live in the `fonts` folder of the basemap bucket and the only font stack it uses is `Noto Sans Regular`.
- The places query is capped at 400 rows by `public.nearby_places`. This plan does not raise the cap.
- The radius slider keeps its meaning of "within so many kilometres of what you are looking at" and keeps its range of 1 to 150.
- The dot layer keeps the id `place-dots`, so the click handler and the styles that point at it keep working.
- Every commit is one focused change and ends with a green `npm test` and a green `npm run build`.
- On Windows, run npm through `cmd.exe /c "cd /d <repo> && ..."`. Run git through PowerShell so a single quoted commit message survives.
- Do not run `opennextjs-cloudflare build` on this machine. The build happens on Cloudflare.

## File Structure

- Create `src/lib/map/places-collection.ts` — the GeoJSON collection and the cluster radius maths. Pure, no dependencies.
- Create `src/lib/map/layers.ts` — the layer ids and the three layer definitions. Pure, no dependencies.
- Create `tests/unit/map-cluster.test.ts` — the tests for both modules.
- Modify `src/components/map/NearuMap.tsx` — the clustered source, the three layers, the cluster click, the `onMove` callback.
- Modify `src/components/map/HomeClient.tsx` — the centre of the map is the centre of the query.
- Modify `src/components/map/PlaceList.tsx` — the note when the map is showing the nearest four hundred.
- Modify `src/app/api/places/route.ts` — the `truncated` flag.
- Modify `src/lib/supabase/places.ts` — the limit constant.

---

### Task 1: The pins and the bubble sizes

**Files:**
- Create: `src/lib/map/places-collection.ts`
- Test: `tests/unit/map-cluster.test.ts`

**Interfaces:**
- Consumes: `NearbyPlace` from `src/lib/supabase/places`, `categoryById` from `src/lib/catalog`.
- Produces: `placesCollection(places: NearbyPlace[]): GeoJSON.FeatureCollection<GeoJSON.Point, PlaceProperties>`, `clusterRadius(count: number): number`, `CLUSTER_BASE_RADIUS: number`, `CLUSTER_RADIUS_STEPS: [number, number][]`, and the `PlaceProperties` type.

The bubble sizes live in one table. `clusterRadius` reads it, and the map's
layer expression reads it too, so the number on the bubble and the number the
code returns can never disagree.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/map-cluster.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  CLUSTER_BASE_RADIUS,
  clusterRadius,
  placesCollection
} from "../../src/lib/map/places-collection";
import type { NearbyPlace } from "../../src/lib/supabase/places";

const lodge: NearbyPlace = {
  id: "38d706bf-da45-41ad-9a7d-e5edbf4cc827",
  slug: "manda-hills-lodge-1a2b3c",
  name: "Manda Hills Lodge",
  tagline: null,
  category: "lodge",
  lat: -15.4172,
  lng: 28.3745,
  price_band: "k51_150",
  price_min: 350,
  price_max: 600,
  price_unit: "per_night",
  price_note: null,
  area: "Kabulonga",
  landmark: "after the Manda Road turnoff",
  owner_claimed: true,
  hours: { thu: { open: "18:00", close: "03:00" } },
  attributes: { parking: true },
  distance_m: 3200
};

describe("placesCollection", () => {
  it("puts every place on the map as a point", () => {
    const collection = placesCollection([lodge]);
    expect(collection.type).toBe("FeatureCollection");
    expect(collection.features).toHaveLength(1);
    expect(collection.features[0].geometry.coordinates).toEqual([28.3745, -15.4172]);
  });

  it("carries the id and the category on every pin", () => {
    const collection = placesCollection([lodge]);
    expect(collection.features[0].properties).toEqual({
      id: lodge.id,
      category: "lodge",
      label: "Lodge"
    });
  });

  it("copes with nothing to show", () => {
    expect(placesCollection([]).features).toHaveLength(0);
  });
});

describe("clusterRadius", () => {
  it("grows with the number of places in the bubble", () => {
    expect(clusterRadius(1)).toBeLessThan(clusterRadius(20));
    expect(clusterRadius(20)).toBeLessThan(clusterRadius(80));
    expect(clusterRadius(80)).toBeLessThan(clusterRadius(300));
  });

  it("stops growing, so a big bubble does not cover the screen", () => {
    expect(clusterRadius(300)).toBe(clusterRadius(3000));
  });

  it("grows exactly where the table says it does", () => {
    expect(clusterRadius(9)).toBe(CLUSTER_BASE_RADIUS);
    expect(clusterRadius(10)).toBe(22);
    expect(clusterRadius(49)).toBe(22);
    expect(clusterRadius(50)).toBe(28);
    expect(clusterRadius(199)).toBe(28);
    expect(clusterRadius(200)).toBe(34);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/map-cluster.test.ts"`

Expected: FAIL with "Cannot find module '../../src/lib/map/places-collection'".

- [ ] **Step 3: Write the implementation**

Create `src/lib/map/places-collection.ts`:

```ts
import type { NearbyPlace } from "../supabase/places";
import { categoryById } from "../catalog";

/**
 * What every pin carries.
 *
 * The id is what a click is matched on, and the category is what gives the
 * pin its colour and its name.
 */
export interface PlaceProperties {
  id: string;
  category: string;
  label: string;
}

/**
 * The pins, as the map wants them.
 *
 * The coordinates are longitude first, because that is the order the map
 * reads them in.
 */
export function placesCollection(
  places: NearbyPlace[]
): GeoJSON.FeatureCollection<GeoJSON.Point, PlaceProperties> {
  return {
    type: "FeatureCollection",
    features: places.map((place) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [place.lng, place.lat] },
      properties: {
        id: place.id,
        category: place.category,
        label: categoryById(place.category).label
      }
    }))
  };
}

/** The size of a bubble with fewer than ten places in it. */
export const CLUSTER_BASE_RADIUS = 16;

/**
 * Where the bubble grows, and how big it gets.
 *
 * The bubble grows with the number of places in it, but it stops growing. A
 * bubble for three hundred places would cover half the screen, and the number
 * on it would be too small to read.
 *
 * The map reads the same table, so there is one answer to how big a bubble
 * is and not two that can drift apart.
 */
export const CLUSTER_RADIUS_STEPS: [number, number][] = [
  [10, 22],
  [50, 28],
  [200, 34]
];

/** The radius of a bubble. */
export function clusterRadius(count: number): number {
  let radius = CLUSTER_BASE_RADIUS;
  for (const [cut, size] of CLUSTER_RADIUS_STEPS) {
    if (count >= cut) radius = size;
  }
  return radius;
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/map-cluster.test.ts"`

Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```
git add src/lib/map/places-collection.ts tests/unit/map-cluster.test.ts
git commit -m 'feat: build the pins and the bubble sizes as pure functions'
```

### Task 2: The three layers

**Files:**
- Create: `src/lib/map/layers.ts`
- Test: `tests/unit/map-cluster.test.ts`

**Interfaces:**
- Consumes: `CATEGORIES` from `src/lib/catalog`.
- Produces: `SOURCE_ID`, `CLUSTER_LAYER_ID`, `CLUSTER_COUNT_LAYER_ID`, `DOT_LAYER_ID`, `CLUSTER_MAX_ZOOM`, `CLUSTER_RADIUS`, `MapLayer` and `clusterLayers(): MapLayer[]`.

The map's own types are not used here on purpose. This module stays free of a
library that only runs in the browser, and the one cast that turns a layer
into a map layer happens where the map is made.

- [ ] **Step 1: Write the failing test**

Add to `tests/unit/map-cluster.test.ts`:

```ts
import {
  CLUSTER_COUNT_LAYER_ID,
  CLUSTER_LAYER_ID,
  CLUSTER_MAX_ZOOM,
  CLUSTER_RADIUS,
  DOT_LAYER_ID,
  SOURCE_ID,
  clusterLayers
} from "../../src/lib/map/layers";

describe("clusterLayers", () => {
  it("draws a bubble, a number on it and the single pins", () => {
    const layers = clusterLayers();
    expect(layers.map((layer) => layer.id)).toEqual([
      CLUSTER_LAYER_ID,
      CLUSTER_COUNT_LAYER_ID,
      DOT_LAYER_ID
    ]);
  });

  it("draws the bubbles and the numbers over the clustered places", () => {
    const layers = clusterLayers();
    expect(layers[0].filter).toEqual(["has", "point_count"]);
    expect(layers[1].filter).toEqual(["has", "point_count"]);
  });

  it("draws the single pins over the places that are not in a bubble", () => {
    expect(clusterLayers()[2].filter).toEqual(["!", ["has", "point_count"]]);
  });

  it("keeps the id the dot layer already had", () => {
    expect(DOT_LAYER_ID).toBe("place-dots");
    expect(SOURCE_ID).toBe("places");
  });

  it("writes the number in the font the style already has", () => {
    const count = clusterLayers()[1];
    expect(count.layout?.["text-font"]).toEqual(["Noto Sans Regular"]);
    expect(count.layout?.["text-field"]).toEqual(["get", "point_count_abbreviated"]);
  });

  it("groups places that are near each other, and stops at the zoom where they are shown one by one", () => {
    expect(CLUSTER_RADIUS).toBe(48);
    expect(CLUSTER_MAX_ZOOM).toBe(13);
  });
});

describe("the bubble on the map and the bubble in the code", () => {
  it("are the same size at every count", () => {
    const layers = clusterLayers();
    const expression = layers[0].paint?.["circle-radius"];
    for (const count of [1, 9, 10, 11, 49, 50, 51, 199, 200, 201, 400]) {
      expect(stepRadius(expression, count)).toBe(clusterRadius(count));
    }
  });
});

/**
 * What MapLibre's step expression gives for a count.
 *
 * The expression is ["step", input, base, stop, value, stop, value], and MapLibre
 * takes the new value when the count reaches the stop. The map reads the
 * table and this test reads the expression, so the two are held together.
 */
function stepRadius(expression: unknown, count: number): number {
  const parts = expression as Array<string | number>;
  let value = parts[2] as number;
  for (let index = 3; index < parts.length; index += 2) {
    if (count >= (parts[index] as number)) value = parts[index + 1] as number;
  }
  return value;
}
```

- [ ] **Step 2: Run the test to see it fail**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/map-cluster.test.ts"`

Expected: FAIL with "Cannot find module '../../src/lib/map/layers'".

- [ ] **Step 3: Write the implementation**

Create `src/lib/map/layers.ts`:

```ts
import { CATEGORIES } from "../catalog";
import { CLUSTER_BASE_RADIUS, CLUSTER_RADIUS_STEPS } from "./places-collection";

/** The source the places are drawn from. */
export const SOURCE_ID = "places";
/** The bubble around a group of places. */
export const CLUSTER_LAYER_ID = "place-clusters";
/** The number written on the bubble. */
export const CLUSTER_COUNT_LAYER_ID = "place-cluster-count";
/** A place that is not in a bubble. */
export const DOT_LAYER_ID = "place-dots";

/** Above this zoom the places are shown one by one. */
export const CLUSTER_MAX_ZOOM = 13;
/** How near two places have to be to be counted as one, in pixels on the screen. */
export const CLUSTER_RADIUS = 48;

/**
 * A layer as the map takes it.
 *
 * The map's own types are not used, so this module stays free of a library
 * that only runs in the browser.
 */
export interface MapLayer {
  id: string;
  type: "circle" | "symbol";
  source: string;
  filter?: unknown[];
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
}

/**
 * The three layers that draw the places.
 *
 * The bubble grows with the number of places in it, and the number on it is
 * the number of places that were loaded, not of every place in Zambia.
 */
export function clusterLayers(): MapLayer[] {
  return [
    {
      id: CLUSTER_LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "#0E7C66",
        "circle-stroke-width": 2,
        "circle-stroke-color": "#FFFFFF",
        "circle-radius": [
          "step",
          ["get", "point_count"],
          CLUSTER_BASE_RADIUS,
          ...CLUSTER_RADIUS_STEPS.flat()
        ]
      }
    },
    {
      id: CLUSTER_COUNT_LAYER_ID,
      type: "symbol",
      source: SOURCE_ID,
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["get", "point_count_abbreviated"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 12,
        // The number on a bubble must not be lost to a label collision with
        // the place names on the basemap underneath it.
        "text-allow-overlap": true
      },
      paint: { "text-color": "#FFFFFF" }
    },
    {
      id: DOT_LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-radius": 6,
        "circle-color": [
          "match",
          ["get", "category"],
          ...CATEGORIES.flatMap((category) => [category.id, category.color]),
          "#0E7C66"
        ],
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#FFFFFF"
      }
    }
  ];
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/map-cluster.test.ts"`

Expected: PASS, 14 tests.

- [ ] **Step 5: Commit**

```
git add src/lib/map/layers.ts tests/unit/map-cluster.test.ts
git commit -m 'feat: draw the places as bubbles with a number on them'
```

---

### Task 3: The map draws the bubbles and zooms into one

**Files:**
- Modify: `src/components/map/NearuMap.tsx`

**Interfaces:**
- Consumes: `placesCollection` from `src/lib/map/places-collection`, and the ids and `clusterLayers` from `src/lib/map/layers`.
- Produces: the same props as before. Nothing new is exported.

- [ ] **Step 1: Change the source to a clustered one**

In `src/components/map/NearuMap.tsx`, delete the local `placesCollection` function and the `PLACES_SOURCE_ID` and `PLACES_LAYER_ID` constants, and import instead:

```ts
import { placesCollection } from "../../lib/map/places-collection";
import {
  CLUSTER_LAYER_ID,
  CLUSTER_MAX_ZOOM,
  CLUSTER_RADIUS,
  DOT_LAYER_ID,
  SOURCE_ID,
  clusterLayers
} from "../../lib/map/layers";
```

Replace the block that adds the source and the layer with:

```ts
      instance.addSource(SOURCE_ID, {
        type: "geojson",
        data: placesCollection(latest.current.places),
        // The places are grouped, so two thousand of them read as a map
        // instead of a pile of overlapping dots.
        cluster: true,
        clusterMaxZoom: CLUSTER_MAX_ZOOM,
        clusterRadius: CLUSTER_RADIUS
      });
      for (const layer of clusterLayers()) {
        instance.addLayer(layer as unknown as maplibregl.LayerSpecification);
      }
```

- [ ] **Step 2: Move the click handler to the dot layer and add the cluster click**

Replace the existing click handler with:

```ts
      instance.on("click", DOT_LAYER_ID, (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        const id = feature.properties?.id as string;
        const match = latest.current.places.find((place) => place.id === id);
        if (match) latest.current.onSelect(match);
      });
      instance.on("click", CLUSTER_LAYER_ID, (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        const clusterId = feature.properties?.cluster_id as number | undefined;
        const source = instance.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (clusterId === undefined || !source) return;
        const geometry = feature.geometry as GeoJSON.Point;
        // The bubble opens up into the places inside it.
        //
        // The promise can be refused. The data behind the map changes when
        // the filters or the radius change, and that rebuilds the clusters
        // with new ids, so a click on a bubble that is still on screen can
        // ask for a cluster that no longer exists. A refusal is logged and
        // nothing else: the visitor clicks again and the click lands on a
        // bubble that is still there.
        void source
          .getClusterExpansionZoom(clusterId)
          .then((zoom) => {
            // The map may have gone while the answer was on its way.
            // MapLibre 4 has no isRemoved(), so the flag it sets is read.
            if (instance._removed) return;
            instance.easeTo({ center: geometry.coordinates as [number, number], zoom });
          })
          .catch((error: unknown) => {
            console.warn(
              "The bubble could not be opened: " +
                (error instanceof Error ? error.message : "unknown reason")
            );
          });
      });
```

- [ ] **Step 3: Point the data update at the new source**

In the effect that updates the data, replace `PLACES_SOURCE_ID` with `SOURCE_ID`:

```ts
    const source = instance.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
```

- [ ] **Step 4: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds. `getClusterExpansionZoom` returns a promise in
MapLibre 4, so there is no callback to pass.

- [ ] **Step 5: Commit**

```
git add src/components/map/NearuMap.tsx
git commit -m 'feat: group the pins into bubbles and open them on a click'
```

---

### Task 4: The map says where it is looking, and the query follows it

**Files:**
- Modify: `src/components/map/NearuMap.tsx`
- Modify: `src/components/map/HomeClient.tsx`

**Interfaces:**
- Consumes: nothing new.
- Produces: `NearuMap` takes an optional `onMove?: (view: { lat: number; lng: number; zoom: number }) => void`. `HomeClient` passes `handleMove`.

Today the map fetches around the device's location once and never again, so
panning to Ndola still shows Lusaka. The map now reports where it settled and
the query is made around that.

- [ ] **Step 1: Give `NearuMap` an `onMove` prop**

In `src/components/map/NearuMap.tsx`, add to the props interface:

```ts
  /**
   * Called once the map has settled, so the query can follow it.
   *
   * The zoom comes with the centre. A map that is not asked for its zoom
   * keeps a stale one, and a stale zoom yanks the map back to where it was
   * every time the visitor pans.
   */
  onMove?: (view: { lat: number; lng: number; zoom: number }) => void;
```

and to the component signature:

```ts
export function NearuMap({ places, center, zoom, provinceId, onSelect, onMove }: Props) {
```

Add a ref so the listener always calls the current handler:

```ts
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);
```

- [ ] **Step 2: Report the centre when the movement settles**

In the effect that creates the map, next to the attribution control, add:

```ts
    // The map says where it settled, so the places that are fetched are the
    // places around where the visitor is looking.
    instance.on("moveend", () => {
      const centre = instance.getCenter();
      onMoveRef.current?.({
        lat: centre.lat,
        lng: centre.lng,
        zoom: instance.getZoom()
      });
    });
```

- [ ] **Step 3: Stop the map and the query chasing each other**

The map flies to the centre it is given. When the centre came from the map
itself the map is already there, and flying to where it already is would
fight with the visitor's own dragging. Replace the effect that flies to the
centre with:

```ts
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    // The map reports where it is looking, so a view that is already the view
    // is not a place to fly to. Without this the map and the query chase
    // each other.
    const current = instance.getCenter();
    const sameCentre =
      Math.abs(current.lat - center.lat) < 0.0005 &&
      Math.abs(current.lng - center.lng) < 0.0005;
    const wantedZoom = zoom ?? instance.getZoom();
    const sameZoom = Math.abs(instance.getZoom() - wantedZoom) < 0.01;
    if (sameCentre && sameZoom) return;
    // The map moves to a place, so it flies there rather than jumping. A
    // province is wide and a city is not, so the zoom travels with it.
    instance.flyTo({
      center: [center.lng, center.lat],
      zoom: wantedZoom,
      duration: 900
    });
  }, [center.lat, center.lng, zoom]);
```

- [ ] **Step 4: Make the query follow the map**

In `src/components/map/HomeClient.tsx`, add the handler next to `handleSelect`:

```ts
  const handleMove = useCallback((view: { lat: number; lng: number; zoom: number }) => {
    // A view that has barely moved is not a new view, and saying so keeps
    // the query from running again for nothing.
    setPosition((current) =>
      Math.abs(current.lat - view.lat) < 0.0005 && Math.abs(current.lng - view.lng) < 0.0005
        ? current
        : { lat: view.lat, lng: view.lng }
    );
    setZoom((current) => (Math.abs(current - view.zoom) < 0.01 ? current : view.zoom));
  }, []);
```

and pass it to the map:

```tsx
<NearuMap
  places={places}
  center={position}
  zoom={zoom}
  provinceId={provinceId}
  onSelect={handleSelect}
  onMove={handleMove}
/>
```

The fetch effect already depends on `position` and already aborts the request
that is still running, so a pan brings the places of the place that was
panned to, and a fast pan sends one query.

- [ ] **Step 5: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 6: Commit**

```
git add src/components/map/NearuMap.tsx src/components/map/HomeClient.tsx
git commit -m 'feat: fetch the places around where the map is looking'
```

---

### Task 5: The map admits when it is showing the nearest four hundred

**Files:**
- Modify: `src/lib/supabase/places.ts`
- Modify: `src/app/api/places/route.ts`
- Modify: `src/components/map/HomeClient.tsx`
- Modify: `src/components/map/PlaceList.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: `NEARBY_PLACE_LIMIT` in `src/lib/supabase/places.ts`. `PlaceList` takes an optional `truncated?: boolean`. The API answers with `truncated` beside `places` and `count`.

The query stops at four hundred places. The map should say so rather than
let the visitor think the four hundred are everything.

- [ ] **Step 1: Name the limit once**

In `src/lib/supabase/places.ts`, above `listNearbyPlaces`, add:

```ts
/** The most places one query brings back. The database's default is the same number. */
export const NEARBY_PLACE_LIMIT = 400;
```

and change the default in `listNearbyPlaces` to use it:

```ts
    limit: options.limit ?? NEARBY_PLACE_LIMIT
```

- [ ] **Step 2: Say when the query ran out of places**

In `src/app/api/places/route.ts`, import `NEARBY_PLACE_LIMIT` and answer with
the flag:

```ts
    const places = await listNearbyPlaces(client, {
      lat: params.lat,
      lng: params.lng,
      radiusM: params.radiusM,
      categories: params.categories,
      query: params.query,
      limit: NEARBY_PLACE_LIMIT
    });
```

and change the answer to:

```ts
    return NextResponse.json({
      places: filtered,
      count: filtered.length,
      truncated: places.length >= NEARBY_PLACE_LIMIT
    });
```

- [ ] **Step 3: Carry the flag to the list**

In `src/components/map/HomeClient.tsx`, add the state and set it from the
answer:

```ts
  const [truncated, setTruncated] = useState(false);
```

```ts
      .then((data) => {
        setPlaces(data.places ?? []);
        setTruncated(Boolean(data.truncated));
        setError(null);
      })
```

and pass it to the list:

```tsx
<PlaceList places={places} onSelect={handleSelect} truncated={truncated} />
```

- [ ] **Step 4: Say it in the list**

In `src/components/map/PlaceList.tsx`, add the prop and the note:

```tsx
interface Props {
  places: NearbyPlace[];
  onSelect: (place: NearbyPlace) => void;
  /** The query ran out of places, so this is the nearest of them. */
  truncated?: boolean;
}
```

```tsx
export function PlaceList({ places, onSelect, truncated }: Props) {
```

and change the returned markup to:

```tsx
  return (
    <>
      {truncated ? (
        <p className="place-list-note">
          We looked at the nearest {NEARBY_PLACE_LIMIT.toLocaleString()} places. Narrow the
          filters to see the ones that match.
        </p>
      ) : null}
      {places.length === 0 ? (
        <div className="place-list empty">
          <p>Nothing here yet.</p>
          <p>Are you the owner of a place in this area? Send us a message and we will put it on the map.</p>
        </div>
      ) : (
        <ul className="place-list">
          {places.map((place) => {
            const open = isOpenAt(place.hours, new Date());
            const status = open === null ? null : open ? "Open now" : nextOpenLabel(place.hours, new Date());
            return (
              <li key={place.id}>
                <button type="button" onClick={() => onSelect(place)}>
                  <span className="place-name">
                    <span
                      className="place-dot"
                      style={{ background: categoryById(place.category).color }}
                      aria-hidden="true"
                    />
                    {place.name}
                    {place.owner_claimed ? <span title="Listed by owner">✓</span> : null}
                  </span>
                  <span className="place-meta">
                    {categoryLabel(place.category)} · {formatPrice(place.price_min, place.price_max, place.price_unit)}
                  </span>
                  <span className="place-meta">
                    {status ?? ""}
                    {place.distance_m != null ? " · " + (place.distance_m / 1000).toFixed(1) + " km" : ""}
                  </span>
                  {place.landmark ? <span className="place-meta">{place.landmark}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
```

The note sits above both branches, so the admission survives the filters
emptying the list. The number comes from the constant, so the sentence and the
query cannot drift apart.

The component needs the limit, so import it with the type it already imports:

```ts
import { NEARBY_PLACE_LIMIT, type NearbyPlace } from "../../lib/supabase/places";
```
- [ ] **Step 5: Style the note**

In `src/app/globals.css`, next to the other `.place-list` rules, add:

```css
.place-list-note {
  color: var(--muted);
  font-size: 13px;
  margin: 0 0 8px;
}
```

- [ ] **Step 6: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 7: Commit**

```
git add src/lib/supabase/places.ts src/app/api/places/route.ts src/components/map/HomeClient.tsx src/components/map/PlaceList.tsx src/app/globals.css
git commit -m 'feat: say when the map is showing the nearest four hundred'
```

---

### Task 6: See it on the live site

**Files:**
- None. This task checks the work.

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: Run everything**

Run: `cmd.exe /c "cd /d <repo> && npm test && npm run build"`

Expected: every test passes and the build succeeds.

- [ ] **Step 2: Push and wait**

Run: `git push origin main`, then watch the build in Workers and Pages,
nearu, Deployments, Builds. The build takes about three minutes.

- [ ] **Step 3: Open the map**

Open `https://nearu.mwanawamungoni1000.workers.dev/` and pan from Lusaka to
Kabwe. The places that are loaded follow the map: the list changes to the
places around Kabwe, and the map shows them there.

- [ ] **Step 4: Publish a category and look at the bubbles**

This is the operator's button and it is the point of the queue. In
`/admin/queue`, set the category filter to Hotel and press
"Publish everything in this filter". Then open the map and look at Lusaka:
the hotels are grouped into bubbles with a number on each, and a click on a
bubble opens it up.

- [ ] **Step 5: Fix what looks wrong**

If the bubbles are the wrong size, the number is unreadable, or the click
does not open the bubble, fix it in `src/lib/map/layers.ts` and commit again.

