# Parsimap vector basemap

Customer address picker, seller location pickers/store map, and courier location/dispatch maps now render the Parsimap `parsimap-streets-v11` vector style using MapLibre GL JS 5.16.0. The MapLibre-maintained Leaflet adapter preserves existing picking, draggable markers, stored latitude/longitude, courier markers and 10 km coverage geometry. Leaflet remains the interaction/overlay layer; this is not a rewrite of order or location data.

The style endpoint and worker setup were checked against the official example:
https://github.com/parsimap/map-rendering-examples/blob/main/web/maplibre-gl-js/react-vite/src/Map.tsx

Version 5.16 creates classic workers and ships a self-contained worker as `maplibre-gl-csp-worker.js`. Import it as `?no-inline&url` and call setWorkerUrl. Do not use `?worker&url`: Vite development transforms that endpoint to a module with imports, producing `Cannot use import statement outside a module` in MapLibre's classic Worker. `no-inline` also keeps a real worker asset in the single-file customer production build. Upload the ENTIRE dist output, including the worker file, not only index.html. Hosting CSP must permit the provider's style/tile/font resources and the emitted local worker. WebGL is required. Failures show a map error (courier dispatch retains the explicitly labelled coordinate grid); no silent OSM/CARTO basemap substitution remains.

The user-designated browser MAP token is the default in shared/parsimap.mjs; it is necessarily public in browser requests. Optional VITE_PMI_MAP_TOKEN overrides it at build time. Restrict its allowed origins in the Parsimap dashboard for customer/seller/courier domains and intended local development origins. Never use the SERVICE token in a VITE variable, frontend source or public build. No service token was saved by this change. Rotate the service token disclosed in chat/screenshots if needed.

Only map rendering changes here. Search/reverse geocoding remain on their previous Nominatim integration; the private Parsimap service token is not used. Admin contains no map renderer to migrate. All four application APIs remain same-origin /api, with local development proxy to backend port 4000. No backend deployment or database migration is needed for this map change.

Deployment: install dependencies using each app's lockfile and rebuild/publish frontend, seller-frontend and courier-frontend. TypeScript, production builds and map/local-API regression tests were run. Sandbox outbound restrictions prevent live provider/token verification; browser mobile/WebGL/picking/dragging behavior still requires live smoke testing. No claim of token validity, remaining credit or configured allowed origins is made.


## Browser regression check

A browser reproduction confirmed that `?worker&url` raised a worker parse error during local development, even when a background-only style appeared loaded. After switching to the raw classic worker URL, a mocked GeoJSON feature is processed by the worker and rendered. The smoke check also covers zoom, mobile viewport resizing and cleanup without browser errors. It does not contact Parsimap and does not validate the real token or network access.

With the customer Vite dev server running, run:

```
CHROMIUM_PATH=/path/to/chromium npm --prefix frontend run test:map-browser
```

The frontend's playwright-core dev dependency does not download a browser; select an installed Chromium executable. The test route is /test/fixtures/parsimap.html, which is a development fixture and is not emitted by the production build.

Map errors now expose only safe categories for authorization, WebGL, worker or network failure; raw provider URLs and tokens are not shown. Restart each frontend dev server and hard-refresh after updating. If the real map still fails, inspect the displayed category and the HTTP status of the Parsimap style request; do not share token-bearing URLs.

## Persian/Arabic label shaping

MapLibre 5 also needs an RTL text plugin for Persian street/place labels. Each map renderer now registers the BSD-licensed @mapbox/mapbox-gl-rtl-text 0.3.0 plugin eagerly, once per application, after the classic worker URL is configured. Both the worker and the RTL plugin are emitted as local assets: no external script CDN or service token is used. The pinned plugin's package exports omit the prebuilt classic distribution, so its dist asset is imported by app-relative path from node_modules with `?no-inline&url`. Install using the updated lockfiles before building.

The plugin supplies Arabic joining/shaping and bidirectional layout; application code does not reverse geographic names or change stored address text. A plugin failure shows a separate Persian-label warning without replacing a loaded street map with a coordinate grid. Upload all dist files, including the mapbox-gl-rtl-text asset.

The Chromium smoke test now waits for MapLibre's RTL status to reach loaded and executes the plugin in a real classic worker with a Persian place name, checking joined glyph forms and visual bidi order. GeoJSON rendering, zoom/resize and cleanup tests continue to pass. Live provider glyph/font delivery and mobile-device visual rendering have not been verified here.

## Initial framing and courier grid visibility

Customer MapPicker starts at zoom 15 rather than fitting the entire service circle. When no draft pin exists, an initial GPS lookup recenters at zoom 16 and adds an approximate-position dot; it never selects/saves an address. Denied/unavailable GPS retains the default local view. Interaction, a selected pin or unmount prevents a late GPS response from overriding the user's view.

Courier DispatchMap no longer mounts a permanent coordinate-grid tile layer above the MapLibre canvas. Only failure creates a fallback grid. The MapLibre layer stays mounted after the 20-second timeout; late successful load removes the grid and restores the street map without requiring another retry.

With both customer and courier Vite servers running, `CHROMIUM_PATH=/path/to/chromium node scripts/test-map-views-browser.mjs` checks actual React map views with mocked provider data and a simulated GPS fix. It asserts that no address is selected on initial GPS, and that the courier view recovers from delayed style loading without any covering coordinate-grid tiles. Test fixtures are not part of production builds.
