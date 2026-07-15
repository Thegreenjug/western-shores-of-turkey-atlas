(function () {
    'use strict';

    const DATA = typeof SHORE_DATA !== 'undefined' ? SHORE_DATA : null;
    const missing = [];
    if (!DATA) missing.push('data.js');
    if (typeof L === 'undefined') missing.push('Leaflet');
    if (typeof noUiSlider === 'undefined') missing.push('noUiSlider');
    if (missing.length) {
        const alert = document.getElementById('dependency-alert');
        alert.hidden = false;
        alert.innerHTML = `<h2>The atlas could not start</h2><p>Missing: ${missing.join(', ')}</p>`;
        return;
    }

    const state = {
        map: null,
        markers: new Map(),
        route: null,
        labels: null,
        chapterRange: [1, 23],
        regions: Object.keys(DATA.regions),
        types: Object.keys(DATA.types),
        query: '',
        nameMode: 'ancient',
        showLabels: true,
        showRoute: true,
        visibleSites: [],
        selected: null,
        playing: false,
        playTimer: null
    };

    const byId = id => document.getElementById(id);
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    }[char]));
    const normalize = value => String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const siteName = site => state.nameMode === 'modern' ? site.modern : site.ancient;
    const chapterTitle = chapter => DATA.chapters[chapter - 1] || '';
    const regionFor = site => DATA.regions[site.region];
    const typeFor = site => DATA.types[site.type];
    const legFor = chapter => DATA.legs.find(leg => chapter >= leg.start && chapter <= leg.end);

    function initMap() {
        state.map = L.map('map', { center: [37.7, 29.5], zoom: 6, minZoom: 5, maxZoom: 13, zoomControl: false });
        L.control.zoom({ position: 'bottomright' }).addTo(state.map);
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}', {
            attribution: 'Terrain © Esri, US National Park Service', maxZoom: 8
        }).addTo(state.map);
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
            attribution: 'Relief © Esri', minZoom: 9, maxZoom: 13
        }).addTo(state.map);

        DATA.sites.forEach(site => {
            const region = regionFor(site);
            const type = typeFor(site);
            const icon = L.divIcon({
                className: 'site-marker-shell',
                html: `<button class="site-marker" style="--marker:${region.color}" aria-label="Open ${escapeHtml(site.ancient)}"><span>${type.icon}</span></button>`,
                iconSize: [30, 30], iconAnchor: [15, 15]
            });
            const marker = L.marker(site.coords, { icon, keyboard: true, title: site.ancient });
            marker.siteData = site;
            marker.on('click', () => showDetails(site, true));
            marker.bindTooltip(() => `<strong>${escapeHtml(siteName(site))}</strong><span>Chapter ${site.chapter} · ${escapeHtml(region.name)}</span>`, {
                direction: 'top', offset: [0, -14], className: 'atlas-tooltip'
            });
            state.markers.set(site.id, marker);
        });
        refresh();
        fitVisible();
    }

    function siteMatches(site) {
        const [start, end] = state.chapterRange;
        if (site.chapter < start || site.chapter > end) return false;
        if (!state.regions.includes(site.region) || !state.types.includes(site.type)) return false;
        if (!state.query) return true;
        return normalize([
            site.ancient, site.modern, site.era, site.significance, site.note,
            chapterTitle(site.chapter), regionFor(site).name, typeFor(site).name
        ].join(' ')).includes(normalize(state.query));
    }

    function refresh() {
        state.visibleSites = DATA.sites.filter(siteMatches).sort((a, b) => a.chapter - b.chapter || a.ancient.localeCompare(b.ancient));
        const visibleIds = new Set(state.visibleSites.map(site => site.id));
        state.markers.forEach((marker, id) => {
            const visible = visibleIds.has(id);
            if (visible && !state.map.hasLayer(marker)) marker.addTo(state.map);
            if (!visible && state.map.hasLayer(marker)) state.map.removeLayer(marker);
        });
        renderList();
        renderRoute();
        renderLabels();
        updateStats();
        updateJourneyHeading();
    }

    function renderList() {
        const list = byId('site-list');
        if (!state.visibleSites.length) {
            list.innerHTML = '<p class="empty-state">No places match these filters.</p>';
            return;
        }
        list.innerHTML = state.visibleSites.map(site => {
            const region = regionFor(site);
            return `<button class="site-list-item ${state.selected?.id === site.id ? 'selected' : ''}" data-site-id="${site.id}">
                <span class="list-number">${site.chapter}</span>
                <span class="list-copy"><strong>${escapeHtml(siteName(site))}</strong><small>${escapeHtml(region.name)} · ${escapeHtml(typeFor(site).name)}</small></span>
                <span class="list-dot" style="--dot:${region.color}"></span>
            </button>`;
        }).join('');
    }

    function renderRoute() {
        if (state.route) state.map.removeLayer(state.route);
        state.route = null;
        if (!state.showRoute || state.visibleSites.length < 2) return;
        const coordinates = state.visibleSites.map(site => site.coords);
        state.route = L.polyline(coordinates, {
            color: '#f1e6cc', opacity: 0.95, weight: 3, dashArray: '8 8', lineCap: 'round', className: 'journey-route'
        }).addTo(state.map);
        state.route.bringToBack();
    }

    function renderLabels() {
        if (state.labels) state.map.removeLayer(state.labels);
        state.labels = null;
        if (!state.showLabels) return;
        state.labels = L.layerGroup(state.visibleSites.map(site => L.marker(site.coords, {
            interactive: false,
            icon: L.divIcon({ className: 'map-label-shell', html: `<span>${escapeHtml(siteName(site))}</span>`, iconAnchor: [-12, 5] })
        }))).addTo(state.map);
    }

    function showDetails(site, pan) {
        state.selected = site;
        const region = regionFor(site);
        const type = typeFor(site);
        byId('info-content').innerHTML = `
            <p class="detail-chapter">Chapter ${site.chapter} · ${escapeHtml(chapterTitle(site.chapter))}</p>
            <h2>${escapeHtml(site.ancient)}</h2>
            <p class="modern-name">Today: ${escapeHtml(site.modern)}</p>
            <div class="detail-tags"><span style="--tag:${region.color}">${escapeHtml(region.name)}</span><span>${escapeHtml(type.name)}</span><span>${escapeHtml(site.era)}</span></div>
            <h3>Why it matters</h3><p>${escapeHtml(site.significance)}</p>
            <h3>In Freely’s journey</h3><p>${escapeHtml(site.note)}</p>
            <button class="chapter-focus" type="button" data-chapter="${site.chapter}">Show chapter ${site.chapter} only</button>`;
        byId('info-panel').classList.add('open');
        renderList();
        if (pan) state.map.flyTo(site.coords, Math.max(state.map.getZoom(), 8), { duration: 0.6 });
    }

    function closeDetails() {
        state.selected = null;
        byId('info-panel').classList.remove('open');
        renderList();
    }

    function updateStats() {
        byId('site-count').textContent = `${state.visibleSites.length}/${DATA.sites.length}`;
        byId('visible-count').textContent = state.visibleSites.length;
        byId('region-count').textContent = new Set(state.visibleSites.map(site => site.region)).size;
    }

    function updateJourneyHeading() {
        const [start, end] = state.chapterRange;
        byId('chapter-display').textContent = start === end ? `Chapter ${start}` : `Chapters ${start}–${end}`;
        const startLeg = legFor(start);
        const endLeg = legFor(end);
        byId('current-leg').textContent = start === 1 && end === 23 ? 'The complete journey' :
            startLeg?.id === endLeg?.id ? startLeg.name : `${startLeg?.name || ''} to ${endLeg?.name || ''}`;
        document.querySelectorAll('#leg-labels span').forEach(label => {
            const leg = DATA.legs.find(item => item.id === Number(label.dataset.leg));
            label.classList.toggle('active', !(leg.end < start || leg.start > end));
        });
    }

    function buildFilters() {
        byId('region-filters').innerHTML = Object.entries(DATA.regions).map(([id, region]) => `
            <label class="filter-item"><input type="checkbox" data-region="${id}" checked><span class="color-swatch" style="--swatch:${region.color}"></span><span>${escapeHtml(region.name)}</span></label>`).join('');
        byId('type-filters').innerHTML = Object.entries(DATA.types).map(([id, type]) => `
            <label class="filter-item"><input type="checkbox" data-type="${id}" checked><span class="type-icon">${type.icon}</span><span>${escapeHtml(type.name)}</span></label>`).join('');
    }

    function initSlider() {
        const slider = byId('chapter-slider');
        noUiSlider.create(slider, {
            start: [1, 23], connect: true, step: 1, margin: 0,
            range: { min: 1, max: 23 },
            tooltips: [{ to: value => `Ch. ${Math.round(value)}` }, { to: value => `Ch. ${Math.round(value)}` }]
        });
        slider.noUiSlider.on('update', values => {
            state.chapterRange = values.map(Number).map(Math.round);
            refresh();
        });
    }

    function fitVisible() {
        if (!state.visibleSites.length) return;
        state.map.fitBounds(L.latLngBounds(state.visibleSites.map(site => site.coords)), { padding: [42, 42], maxZoom: 9 });
    }

    function reset() {
        stopPlayback();
        state.query = '';
        byId('site-search').value = '';
        state.regions = Object.keys(DATA.regions);
        state.types = Object.keys(DATA.types);
        document.querySelectorAll('[data-region],[data-type]').forEach(box => box.checked = true);
        state.showRoute = true; state.showLabels = true;
        byId('route-toggle').checked = true; byId('labels-toggle').checked = true;
        byId('chapter-slider').noUiSlider.set([1, 23]);
        closeDetails();
        refresh();
        fitVisible();
    }

    function togglePlayback() {
        if (state.playing) return stopPlayback();
        state.playing = true;
        byId('play-btn').innerHTML = '❚❚ <span>Pause journey</span>';
        let chapter = state.chapterRange[0] === state.chapterRange[1] && state.chapterRange[0] < 23 ? state.chapterRange[0] : 1;
        byId('chapter-slider').noUiSlider.set([chapter, chapter]);
        state.playTimer = window.setInterval(() => {
            chapter += 1;
            if (chapter > 23) return stopPlayback();
            byId('chapter-slider').noUiSlider.set([chapter, chapter]);
            fitVisible();
        }, 1500);
    }

    function stopPlayback() {
        state.playing = false;
        window.clearInterval(state.playTimer);
        state.playTimer = null;
        if (byId('play-btn')) byId('play-btn').innerHTML = '▶ <span>Play journey</span>';
    }

    function bindEvents() {
        byId('region-filters').addEventListener('change', event => {
            if (!event.target.dataset.region) return;
            state.regions = [...document.querySelectorAll('[data-region]:checked')].map(box => box.dataset.region);
            refresh();
        });
        byId('type-filters').addEventListener('change', event => {
            if (!event.target.dataset.type) return;
            state.types = [...document.querySelectorAll('[data-type]:checked')].map(box => box.dataset.type);
            refresh();
        });
        byId('site-search').addEventListener('input', event => { state.query = event.target.value.trim(); refresh(); });
        byId('route-toggle').addEventListener('change', event => { state.showRoute = event.target.checked; renderRoute(); });
        byId('labels-toggle').addEventListener('change', event => { state.showLabels = event.target.checked; renderLabels(); });
        byId('site-list').addEventListener('click', event => {
            const button = event.target.closest('[data-site-id]');
            if (!button) return;
            showDetails(DATA.sites.find(site => site.id === button.dataset.siteId), true);
        });
        byId('info-content').addEventListener('click', event => {
            const button = event.target.closest('[data-chapter]');
            if (!button) return;
            const chapter = Number(button.dataset.chapter);
            byId('chapter-slider').noUiSlider.set([chapter, chapter]);
            fitVisible();
        });
        document.querySelectorAll('.name-btn').forEach(button => button.addEventListener('click', () => {
            state.nameMode = button.dataset.mode;
            document.querySelectorAll('.name-btn').forEach(item => item.classList.toggle('active', item === button));
            state.markers.forEach(marker => marker.setTooltipContent(`<strong>${escapeHtml(siteName(marker.siteData))}</strong><span>Chapter ${marker.siteData.chapter} · ${escapeHtml(regionFor(marker.siteData).name)}</span>`));
            renderList(); renderLabels();
        }));
        byId('fit-visible-btn').addEventListener('click', fitVisible);
        byId('reset-btn').addEventListener('click', reset);
        byId('reset-btn-top').addEventListener('click', reset);
        byId('play-btn').addEventListener('click', togglePlayback);
        byId('close-panel').addEventListener('click', closeDetails);
        byId('filters-toggle').addEventListener('click', event => {
            const content = byId('filter-content');
            const hidden = content.hidden = !content.hidden;
            event.currentTarget.textContent = hidden ? 'Show' : 'Hide';
            event.currentTarget.setAttribute('aria-expanded', String(!hidden));
        });
        document.addEventListener('keydown', event => { if (event.key === 'Escape') closeDetails(); });
    }

    function init() {
        buildFilters();
        initMap();
        initSlider();
        bindEvents();
    }

    document.addEventListener('DOMContentLoaded', init);
})();
