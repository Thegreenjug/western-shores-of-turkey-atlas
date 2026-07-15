const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = __dirname;
const requiredFiles = [
    'index.html', 'styles.css', 'data.js', 'app.js',
    'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
    'vendor/nouislider/nouislider.min.js', 'vendor/nouislider/nouislider.min.css'
];

const failures = [];
requiredFiles.forEach(file => {
    if (!fs.existsSync(path.join(root, file))) failures.push(`Missing ${file}`);
});

if (!failures.length) {
    const context = {};
    vm.createContext(context);
    vm.runInContext(`${fs.readFileSync(path.join(root, 'data.js'), 'utf8')}\n;globalThis.__data = SHORE_DATA;`, context);
    const data = context.__data;
    const regions = new Set(Object.keys(data.regions));
    const types = new Set(Object.keys(data.types));
    const ids = new Set();

    if (data.chapters.length !== 23) failures.push(`Expected 23 chapters, found ${data.chapters.length}`);
    if (data.legs[0].start !== 1 || data.legs.at(-1).end !== 23) failures.push('Journey legs do not span chapters 1–23');
    if (data.sites.length < 40) failures.push(`Expected a detailed location index, found ${data.sites.length} sites`);

    data.sites.forEach((site, index) => {
        const label = site.id || `site ${index}`;
        if (ids.has(site.id)) failures.push(`Duplicate id: ${label}`);
        ids.add(site.id);
        if (!Array.isArray(site.coords) || site.coords.length !== 2 || site.coords.some(value => !Number.isFinite(value))) failures.push(`Invalid coordinates: ${label}`);
        if (site.coords?.[0] < 35 || site.coords?.[0] > 42 || site.coords?.[1] < 25 || site.coords?.[1] > 38) failures.push(`Coordinates outside journey bounds: ${label}`);
        if (!regions.has(site.region)) failures.push(`Unknown region for ${label}: ${site.region}`);
        if (!types.has(site.type)) failures.push(`Unknown type for ${label}: ${site.type}`);
        if (!Number.isInteger(site.chapter) || site.chapter < 1 || site.chapter > 23) failures.push(`Invalid chapter for ${label}`);
        ['ancient', 'modern', 'era', 'significance', 'note'].forEach(field => {
            if (!site[field]) failures.push(`Missing ${field} for ${label}`);
        });
    });

    for (let chapter = 1; chapter <= 23; chapter += 1) {
        if (!data.sites.some(site => site.chapter === chapter)) failures.push(`Chapter ${chapter} has no mapped place`);
    }

    try { new Function(fs.readFileSync(path.join(root, 'app.js'), 'utf8')); }
    catch (error) { failures.push(`app.js syntax error: ${error.message}`); }

    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    ['map', 'site-list', 'info-panel', 'chapter-slider', 'region-filters', 'type-filters'].forEach(id => {
        if (!html.includes(`id="${id}"`)) failures.push(`Missing HTML hook: #${id}`);
    });
}

if (failures.length) {
    console.error(`Smoke test failed (${failures.length}):`);
    failures.forEach(failure => console.error(`- ${failure}`));
    process.exit(1);
}

console.log('Smoke test passed: files, 23 chapters, location data, coordinates, filters, and HTML hooks are valid.');
