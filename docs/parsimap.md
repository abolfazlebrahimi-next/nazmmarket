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
