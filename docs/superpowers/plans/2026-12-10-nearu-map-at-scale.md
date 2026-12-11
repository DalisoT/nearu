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
    expect(CLUSTER_RADIUS).toBeGreaterThan(0);
    expect(CLUSTER_MAX_ZOOM).toBeGreaterThan(9);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/map-cluster.test.ts"`

Expected: FAIL with "Cannot find module '../../src/lib/map/layers'".

- [ ] **Step 3: Write the implementation**

Create `src/lib/map/layers.ts`:

```ts
import { CATEGORIES } from "../catalog";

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
/** How near two places have to be to be counted as one. */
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
        "circle-radius": ["step", ["get", "point_count"], 16, 10, 22, 50, 28, 200, 34]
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
        "text-size": 12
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

Expected: PASS, 13 tests.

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
  CLUSTER_COUNT_LAYER_ID,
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
        void source.getClusterExpansionZoom(clusterId).then((zoom) => {
          instance.easeTo({ center: geometry.coordinates as [number, number], zoom });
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
- Produces: `NearuMap` takes an optional `onMove?: (centre: { lat: number; lng: number }) => void`. `HomeClient` passes `handleMove`.

Today the map fetches around the device's location once and never again, so
panning to Ndola still shows Lusaka. The map now reports where it settled and
the query is made around that.

- [ ] **Step 1: Give `NearuMap` an `onMove` prop**

In `src/components/map/NearuMap.tsx`, add to the props interface:

```ts
  /** Called once the map has settled on a new centre, so the query can follow it. */
  onMove?: (centre: { lat: number; lng: number }) => void;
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
      onMoveRef.current?.({ lat: centre.lat, lng: centre.lng });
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
    // The map reports where it is looking, so a centre that is already the
    // centre is not a place to fly to.
    const current = instance.getCenter();
    if (
      Math.abs(current.lat - center.lat) < 0.0005 &&
      Math.abs(current.lng - center.lng) < 0.0005
    ) {
      return;
    }
    // The map moves to a place, so it flies there rather than jumping. A
    // province is wide and a city is not, so the zoom travels with it.
    instance.flyTo({
      center: [center.lng, center.lat],
      zoom: zoom ?? instance.getZoom(),
      duration: 900
    });
  }, [center.lat, center.lng, zoom]);
```

- [ ] **Step 4: Make the query follow the map**

In `src/components/map/HomeClient.tsx`, add the handler next to `handleSelect`:

```ts
  const handleMove = useCallback((centre: { lat: number; lng: number }) => {
    // A centre that has barely moved is not a new centre, and saying so keeps
    // the query from running again for nothing.
    setPosition((current) =>
      Math.abs(current.lat - centre.lat) < 0.0005 && Math.abs(current.lng - centre.lng) < 0.0005
        ? current
        : centre
    );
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
/** The most places one query brings back. The database caps it as well. */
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
          Showing the nearest four hundred. Zoom in or narrow the filters for more.
        </p>
      ) : null}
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
    </>
  );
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

