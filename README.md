# The Western Shores of Turkey — Interactive Atlas

A static Leaflet atlas derived from the research report on John Freely's *The Western Shores of Turkey*. It maps 46 principal places across the book's 23-chapter journey from the Dardanelles to Antioch.

## Open the atlas

From this folder, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-map.ps1
```

Or use `npm start`. The launcher opens the atlas in your browser. A live internet connection is needed only for the shaded-relief basemap tiles; the site code and map controls are local.

## Explore

- Drag the two chapter handles to isolate one chapter or a range.
- Play the journey to move chapter by chapter along the coast.
- Filter by historical region or character of place.
- Search ancient and modern names, themes, eras, and chapter titles.
- Switch between ancient and modern labels.
- Select a marker or index entry for its significance and role in Freely's journey.

## Validate or modify

Run `npm test` to check the data, coordinates, chapter coverage, filters, and required files.

- `data.js` contains chapters, regions, site coordinates, and book-derived notes.
- `app.js` contains map, search, filter, route, detail, and playback behavior.
- `styles.css` defines the visual system and responsive layouts.
- `index.html` contains the accessible application shell.

The source research remains in the parent folder. Approximate map coordinates identify the archaeological site or its closest named modern settlement and can be refined in `data.js` as field research develops.
