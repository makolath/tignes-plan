// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  /** @type {L.Map} */
  let map;
  /** @type {Record<'ign' | 'sat' | 'topo', L.TileLayer>} */
  let basemaps;
  /** @type {L.TileLayer} */
  let currentBasemap;
  /** @type {L.LayerGroup} */
  let bgLayer;
  /** @type {L.LayerGroup} */
  let ghostLayer;
  /** @type {L.LayerGroup} */
  let routeCasingLayer;
  /** @type {L.LayerGroup} */
  let routeLayer;
  /** @type {L.LayerGroup} */
  let arrowLayer;
  /** @type {L.LayerGroup} */
  let junctionLayer;
  /** @type {L.LayerGroup} */
  let hitLayer;
  /** @type {L.LayerGroup} */
  let highlightLayer;
  /** @type {L.LayerGroup} */
  let hubLayer;
  /** @type {L.LayerGroup} */
  let foodLayer;
  /** @type {L.LayerGroup} */
  let scenicLayer;
  /** @type {L.LayerGroup} */
  let gpsLayer;
  /** @type {L.Renderer} */
  let bgRenderer;

  /** @type {Map<number, L.Polyline>} */
  const stepLayerIndex = new Map();
  /** @type {Map<string, L.Marker>} */
  const foodMarkerIndex = new Map();
  /** @type {Map<string, L.Marker>} */
  const scenicMarkerIndex = new Map();
  /** @type {Map<string, L.Polyline>} */
  const resortPisteLayerIndex = new Map();
  App.stepLayerIndex = stepLayerIndex;

  App.initMap = function () {
    map = L.map('map', {
      center: [45.458, 6.945],
      zoom: 13,
      minZoom: 11,
      maxZoom: 18,
      zoomControl: true,
    });

    map.attributionControl.addAttribution(
      'Pistes &amp; lifts &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors (ODbL)'
    );

    basemaps = {
      ign: L.tileLayer('tiles/ign_topo/{z}/{x}/{y}.webp', {
        minZoom: 11,
        minNativeZoom: 11,
        maxNativeZoom: 15,
        maxZoom: 18,
        bounds: App.RESORT_BOUNDS,
        errorTileUrl: App.TRANSPARENT_TILE,
        attribution:
          '&copy; <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a> Plan IGN v2 (Licence Ouverte 2.0)',
      }),
      sat: L.tileLayer('tiles/ign_sat/{z}/{x}/{y}.webp', {
        minZoom: 11,
        minNativeZoom: 11,
        maxNativeZoom: 15,
        maxZoom: 18,
        bounds: App.RESORT_BOUNDS,
        errorTileUrl: App.TRANSPARENT_TILE,
        attribution:
          '&copy; <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a> BD ORTHO (Licence Ouverte 2.0)',
      }),
      topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        maxZoom: 17,
        attribution:
          'Map style: &copy; <a href="https://opentopomap.org/" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA)',
      }),
    };

    currentBasemap = basemaps[App.state.basemap].addTo(map);
    bgRenderer = L.canvas({ padding: 0.5, tolerance: 12 });

    bgLayer = L.layerGroup().addTo(map);
    ghostLayer = L.layerGroup().addTo(map);
    routeCasingLayer = L.layerGroup().addTo(map);
    routeLayer = L.layerGroup().addTo(map);
    arrowLayer = L.layerGroup().addTo(map);
    junctionLayer = L.layerGroup().addTo(map);
    hitLayer = L.layerGroup().addTo(map);
    highlightLayer = L.layerGroup().addTo(map);
    hubLayer = L.layerGroup().addTo(map);
    foodLayer = L.layerGroup().addTo(map);
    scenicLayer = L.layerGroup().addTo(map);
    gpsLayer = L.layerGroup().addTo(map);

    App.map = map;
    App.gpsLayer = gpsLayer;
    App.syncPopupPadding();

    // Tapping empty map space clears focused step, descent, resort piste, or off-route search highlight
    map.on('click', () => {
      App.clearMapFocus();
    });

    // Delegated click handler for interactive buttons inside Leaflet popups
    const mapEl = document.getElementById('map');
    if (mapEl) {
      mapEl.addEventListener('click', (e) => {
        const target = /** @type {HTMLElement | null} */ (e.target);
        if (!target) return;
        const jumpStepBtn = /** @type {HTMLElement | null} */ (target.closest('[data-jump-step]'));
        if (jumpStepBtn) {
          e.stopPropagation();
          const idx = parseInt(jumpStepBtn.dataset.jumpStep || '', 10);
          if (!Number.isNaN(idx)) App.focusStep(idx, true, undefined, true);
          return;
        }
        const jumpDayBtn = /** @type {HTMLElement | null} */ (target.closest('[data-jump-day]'));
        if (jumpDayBtn && jumpDayBtn.dataset.jumpDay) {
          e.stopPropagation();
          App.selectView(jumpDayBtn.dataset.jumpDay);
          return;
        }
        const selectFoodBtn = /** @type {HTMLElement | null} */ (target.closest('[data-select-food]'));
        if (selectFoodBtn && selectFoodBtn.dataset.selectFood) {
          e.stopPropagation();
          const [did, sid] = selectFoodBtn.dataset.selectFood.split('|');
          if (did && sid) App.selectFoodStop(did, sid, true);
        }
      });
    }
  };

  App.setBasemap = function (key) {
    if (!basemaps || !basemaps[key]) return;
    App.state.basemap = key;
    map.removeLayer(currentBasemap);
    currentBasemap = basemaps[key].addTo(map);
  };

  App.getFitPadding = function () {
    const state = App.state;
    if (App.isMobile()) {
      const bottomPad = state.mobileSheet === 'half' ? Math.round(window.innerHeight * 0.5) : 132;
      return { paddingTopLeft: [18, 70], paddingBottomRight: [56, bottomPad] };
    }
    return {
      paddingTopLeft: [state.showLeftPanel ? 345 : 48, 96],
      paddingBottomRight: [state.showRightPanel ? 345 : 48, 76],
    };
  };

  App.syncPopupPadding = function () {
    if (!L.Popup || !L.Popup.prototype || !L.Popup.prototype.options) return;
    const pad = App.getFitPadding();
    const w = window.innerWidth || 1024;
    const h = window.innerHeight || 768;
    const maxSide = Math.max(12, Math.floor((w - 300) / 2));
    const maxVert = Math.max(16, Math.floor((h - 240) / 2));
    const pl = Math.min(pad.paddingTopLeft[0], maxSide);
    const pr = Math.min(pad.paddingBottomRight[0], maxSide);
    const pt = Math.min(pad.paddingTopLeft[1], maxVert);
    const pb = Math.min(pad.paddingBottomRight[1], maxVert);
    L.Popup.prototype.options.autoPanPaddingTopLeft = [pl, pt];
    L.Popup.prototype.options.autoPanPaddingBottomRight = [pr, pb];
  };

  App.clearMapFocus = function () {
    const hasHighlight = !!highlightLayer && highlightLayer.getLayers().length > 0;
    if (
      App.state.stepIndex >= 0 ||
      App.state.activeDescentId >= 0 ||
      App.state.focusedResortPisteId ||
      hasHighlight
    ) {
      App.stopPlay();
      App.state.stepIndex = -1;
      App.state.activeDescentId = -1;
      App.state.focusedResortPisteId = null;
      App.highlightCurrentStep(false);
      App.updatePlaybackUI();
      return true;
    }
    return false;
  };

  App.buildBackgroundLayer = function () {
    bgLayer.clearLayers();
    if (App.state.activeView === 'full' || !App.state.showBg || !App.GEOM) return;

    const esc = App.escapeHtml;
    /** @type {Record<string, string>} */
    const diffLabel = {
      novice: 'Green',
      easy: 'Blue',
      intermediate: 'Red',
      advanced: 'Black',
      expert: 'Black',
    };

    App.GEOM.background.pistes.forEach((p) => {
      const color = App.BG_DIFF_COLOR[p.diff] || '#64748b';
      L.polyline(p.geom, {
        renderer: bgRenderer,
        color: '#ffffff',
        weight: 4.5,
        opacity: 0.52,
        lineCap: 'round',
        interactive: false,
      }).addTo(bgLayer);

      const line = L.polyline(p.geom, {
        renderer: bgRenderer,
        color,
        weight: 2.8,
        opacity: 0.72,
        lineCap: 'round',
        bubblingMouseEvents: false,
      }).addTo(bgLayer);

      const title = p.name || 'Unnamed piste';
      const label = `${esc(title)} (${diffLabel[p.diff] || esc(p.diff)})`;
      line.bindPopup(`<div style="font-size:12px"><strong>${esc(title)}</strong><br/>${diffLabel[p.diff] || esc(p.diff)} piste <span style="color:#64748b">(not in current route)</span></div>`);
      if (!App.isMobile()) {
        line.bindTooltip(label, { sticky: true });
      }
    });

    App.GEOM.background.lifts.forEach((l) => {
      const rawKind = String(l.kind || 'lift').toLowerCase();
      const isDrag = App.DRAG_LIFT_KINDS.has(rawKind);
      const line = L.polyline(l.geom, {
        renderer: bgRenderer,
        color: isDrag ? '#b45309' : '#475569',
        weight: isDrag ? 2.3 : 2.1,
        dashArray: isDrag ? '3 5' : '5 5',
        opacity: isDrag ? 0.8 : 0.68,
        bubblingMouseEvents: false,
      }).addTo(bgLayer);
      const title = l.name || 'Ski lift';
      const kind = rawKind.replace(/_/g, ' ');
      const dragBadge = isDrag
        ? `<div class="popup-drag-warn">⚠️ Drag lift (${esc(kind)}) — avoid on snowboard</div>`
        : `${esc(kind)}`;
      line.bindPopup(`<div style="font-size:12px"><strong>${esc(title)}</strong><br/>${dragBadge}</div>`);
      if (!App.isMobile()) {
        line.bindTooltip(isDrag ? `⚠️ ${esc(title)} (${esc(kind)} — drag lift)` : `${esc(title)} (${esc(kind)})`, { sticky: true });
      }
    });
  };

  App.buildHubMarkers = function () {
    hubLayer.clearLayers();
    App.HUBS.forEach((h) => {
      const icon = L.divIcon({
        className: '',
        html: `<div class="hub-label ${h.isBase ? 'base' : ''}">${h.label}</div>`,
        iconSize: [0, 0],
        iconAnchor: [45, 10],
      });
      L.marker(h.coord, { icon, interactive: false, zIndexOffset: h.isBase ? 900 : 500 }).addTo(hubLayer);
    });
  };

  /**
   * Keep the current zoom level (never zooming in abruptly on Prev/Next/Play);
   * only zoom out if the target bounds don't fit at the current zoom, and only pan
   * if the target bounds aren't already fully visible inside the padded viewport.
   * @param {L.LatLngBounds} bounds
   */
  function focusBoundsStable(bounds) {
    const pad = App.getFitPadding();
    const [pl, pt] = pad.paddingTopLeft;
    const [pr, pb] = pad.paddingBottomRight;
    const curZoom = map.getZoom();
    const fitZoom = map.getBoundsZoom(bounds, false, L.point(pl + pr, pt + pb));
    const targetZoom = Math.min(curZoom, fitZoom);

    const size = map.getSize();
    if (targetZoom === curZoom && size.x - pr > pl && size.y - pb > pt) {
      const nw = map.containerPointToLatLng([pl, pt]);
      const se = map.containerPointToLatLng([size.x - pr, size.y - pb]);
      if (L.latLngBounds(nw, se).contains(bounds)) {
        return;
      }
    }

    const centerPx = map.project(bounds.getCenter(), targetZoom);
    const shiftedCenter = map.unproject(
      centerPx.add(L.point((pr - pl) / 2, (pb - pt) / 2)),
      targetZoom
    );
    map.setView(shiftedCenter, targetZoom, { animate: true });
  }

  /** @param {IndexedRoutedStep[]} steps */
  function getBoundsForSteps(steps) {
    /** @type {L.LatLngTuple[]} */
    const pts = [];
    steps.forEach((st) => {
      if (st.coords) st.coords.forEach((pt) => pts.push(pt));
    });
    return pts.length ? L.latLngBounds(pts) : null;
  }

  /**
   * @param {L.LatLngTuple[]} coords
   * @param {number} frac
   * @returns {{ latlng: L.LatLngTuple; deg: number } | null}
   */
  function getPointAndBearingAtFraction(coords, frac) {
    if (!coords || coords.length < 2) return null;
    let total = 0;
    /** @type {number[]} */
    const lens = [];
    const cosLat = Math.cos((Math.PI * 45.46) / 180);
    for (let i = 0; i < coords.length - 1; i++) {
      const dlat = (coords[i + 1][0] - coords[i][0]) * 111320;
      const dlon = (coords[i + 1][1] - coords[i][1]) * 111320 * cosLat;
      const d = Math.hypot(dlat, dlon);
      lens.push(d);
      total += d;
    }
    if (total < 1) return null;
    const target = total * frac;
    let acc = 0;
    for (let i = 0; i < lens.length; i++) {
      if (acc + lens[i] >= target || i === lens.length - 1) {
        const t = lens[i] > 0 ? (target - acc) / lens[i] : 0;
        const lat = coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t;
        const lon = coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t;
        const dy = (coords[i + 1][0] - coords[i][0]) * 111320;
        const dx = (coords[i + 1][1] - coords[i][1]) * 111320 * cosLat;
        const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
        return { latlng: [lat, lon], deg };
      }
      acc += lens[i];
    }
    return null;
  }

  /**
   * @param {L.LatLngTuple[]} coords
   * @param {string} color
   * @param {number} lengthM
   */
  function addDirectionArrows(coords, color, lengthM) {
    if (!coords || coords.length < 2 || lengthM < 180) return;
    const fracs = lengthM > 1400 ? [0.33, 0.67] : [0.5];
    fracs.forEach((f) => {
      const res = getPointAndBearingAtFraction(coords, f);
      if (!res) return;
      const icon = L.divIcon({
        className: 'route-arrow',
        html: `<svg viewBox="0 0 16 16" style="transform:rotate(${res.deg.toFixed(1)}deg)"><path d="M8 2 L14 13 L8 10 L2 13 Z" fill="${color}" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      L.marker(res.latlng, { icon, interactive: false, zIndexOffset: 250 }).addTo(arrowLayer);
    });
  }

  /**
   * @param {FoodStop} stop
   * @param {DayPlan} day
   * @param {boolean} isSelected
   */
  function buildFoodPopupHtml(stop, day, isSelected) {
    const esc = App.escapeHtml;
    const statusBadge = isSelected
      ? '<span class="food-status-badge selected">Selected Lunch</span>'
      : '<span class="food-status-badge alt">Alternative Option</span>';
    const selectAction = !isSelected
      ? `<button class="popup-select-food-btn" data-select-food="${esc(day.id)}|${esc(stop.id)}">✓ Set as Day ${day.dayNumber} Lunch</button>`
      : '';
    const ratingHtml =
      typeof stop.rating === 'number'
        ? `<span class="food-rating popup-rating">★ ${stop.rating.toFixed(1)} / 5</span>`
        : '';
    return `<div class="food-popup">
      <div class="food-popup-head">
        <span class="food-popup-title">🍴 ${esc(stop.name)}</span>
        ${statusBadge}
      </div>
      <div class="food-popup-meta">
        <strong>${stop.elevation.toLocaleString()}m</strong> · ${esc(stop.area)}
      </div>
      <div class="food-popup-vibe">
        ${ratingHtml}<span>${esc(stop.vibe)}</span> · <strong>${esc(stop.price)}</strong>
      </div>
      <div class="food-popup-desc">${esc(stop.description)}</div>
      <div class="food-popup-tip">💡 ${esc(stop.tip)}</div>
      <div class="food-popup-booking">📅 ${esc(stop.booking)}</div>
      <div class="food-popup-actions">
        <a class="popup-maps-link" href="${esc(stop.mapsUrl)}" target="_blank" rel="noopener noreferrer">📍 Open in Google Maps</a>
        ${selectAction}
      </div>
    </div>`;
  }

  App.renderFoodMarkers = function () {
    foodLayer.clearLayers();
    foodMarkerIndex.clear();
    const PLAN = App.PLAN;
    const state = App.state;
    if (!PLAN) return;
    const esc = App.escapeHtml;

    if (state.activeView === 'all') {
      PLAN.days.forEach((day) => {
        const stop = App.getSelectedFoodStop(day);
        if (!stop) return;
        const icon = L.divIcon({
          className: '',
          html: '<div class="food-pin food-pin-compact"><span class="food-pin-dot">🍴</span></div>',
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        const marker = L.marker(stop.coord, { icon, zIndexOffset: 980 }).addTo(foodLayer);
        marker.bindPopup(buildFoodPopupHtml(stop, day, true));
        if (!App.isMobile()) {
          const ratingTag = typeof stop.rating === 'number' ? ` · ★ ${stop.rating.toFixed(1)}` : '';
          marker.bindTooltip(`Day ${day.dayNumber}: 🍴 ${esc(stop.name)}${ratingTag}`, { sticky: true });
        }
        foodMarkerIndex.set(`${day.id}:${stop.id}`, marker);
      });
      return;
    }

    if (state.activeView === 'full') {
      PLAN.days.forEach((day) => {
        const selected = App.getSelectedFoodStop(day);
        (day.foodStops || []).forEach((stop) => {
          const isSel = !!selected && stop.id === selected.id;
          const icon = L.divIcon({
            className: '',
            html: '<div class="food-pin food-pin-compact"><span class="food-pin-dot">🍴</span></div>',
            iconSize: [26, 26],
            iconAnchor: [13, 13],
          });
          const marker = L.marker(stop.coord, { icon, zIndexOffset: 980 }).addTo(foodLayer);
          marker.bindPopup(buildFoodPopupHtml(stop, day, isSel));
          if (!App.isMobile()) {
            const ratingTag = typeof stop.rating === 'number' ? ` · ★ ${stop.rating.toFixed(1)}` : '';
            marker.bindTooltip(`🍴 ${esc(stop.name)}${ratingTag} (Day ${day.dayNumber})`, { sticky: true });
          }
          foodMarkerIndex.set(`${day.id}:${stop.id}`, marker);
        });
      });
      return;
    }

    const day = PLAN.days.find((d) => d.id === state.activeView) || PLAN.days[0];
    if (!day || !day.foodStops || !day.foodStops.length) return;
    const selected = App.getSelectedFoodStop(day);

    day.foodStops.forEach((stop) => {
      const isSelected = !!selected && stop.id === selected.id;
      const html = isSelected
        ? `<div class="food-pin food-pin-active"><span class="food-pin-dot">🍴</span><span class="food-pin-tag">${esc(stop.name)}</span></div>`
        : `<div class="food-pin food-pin-faded"><span class="food-pin-dot">🍴</span></div>`;
      const icon = L.divIcon({
        className: '',
        html,
        iconSize: isSelected ? [32, 32] : [26, 26],
        iconAnchor: isSelected ? [16, 16] : [13, 13],
      });
      const marker = L.marker(stop.coord, {
        icon,
        zIndexOffset: isSelected ? 1150 : 760,
      }).addTo(foodLayer);
      marker.bindPopup(buildFoodPopupHtml(stop, day, isSelected));
      if (!App.isMobile()) {
        const ratingTag = typeof stop.rating === 'number' ? ` · ★ ${stop.rating.toFixed(1)}` : '';
        marker.bindTooltip(
          `🍴 ${esc(stop.name)} (${stop.elevation}m${ratingTag}${isSelected ? ' · Selected Lunch' : ' · Lunch Alternative'})`,
          { sticky: true }
        );
      }
      foodMarkerIndex.set(stop.id, marker);
    });
  };

  App.focusFoodStop = function (stopId, panTo = true, dayId) {
    const PLAN = App.PLAN;
    if (!PLAN) return;
    const lookupDayId = dayId || App.state.activeView;
    const marker =
      foodMarkerIndex.get(stopId) ||
      foodMarkerIndex.get(`${lookupDayId}:${stopId}`) ||
      Array.from(foodMarkerIndex.entries()).find(([k]) => k.endsWith(`:${stopId}`))?.[1];

    /** @type {FoodStop | null} */
    let stop = null;
    for (const d of PLAN.days) {
      if (dayId && d.id !== dayId) continue;
      const found = (d.foodStops || []).find((s) => s.id === stopId);
      if (found) {
        stop = found;
        break;
      }
    }
    if (stop && panTo) {
      map.setView(stop.coord, Math.max(map.getZoom(), 15), { animate: true });
    }
    if (marker) {
      setTimeout(() => marker.openPopup(), panTo ? 220 : 0);
    }
  };

  /** @param {ScenicSpot} spot */
  function buildScenicPopupHtml(spot) {
    const esc = App.escapeHtml;
    const activeView = App.state.activeView;
    const showDays = activeView === 'all' || !spot.dayIds.includes(activeView);
    const dayBtns =
      showDays && spot.dayIds.length
        ? `<div class="popup-also">Visited on: ${spot.dayIds
            .map((did) => {
              const num = did.replace(/^day/, '');
              return `<button class="popup-day-btn" data-jump-day="${esc(did)}">Day ${esc(num)}</button>`;
            })
            .join(' ')}</div>`
        : '';
    return `<div class="scenic-popup">
      <div class="food-popup-head">
        <span class="food-popup-title">📷 ${esc(spot.name)}</span>
        <span class="scenic-cat-badge">${esc(spot.category)}</span>
      </div>
      <div class="food-popup-meta">
        <strong>${spot.elevation.toLocaleString()}m</strong> · ${esc(spot.area)}
      </div>
      <div class="food-popup-desc">${esc(spot.description)}</div>
      <div class="scenic-popup-tip">📸 ${esc(spot.photoTip)}</div>
      ${dayBtns}
      <div class="food-popup-actions">
        <a class="popup-maps-link" href="${esc(spot.mapsUrl)}" target="_blank" rel="noopener noreferrer">📍 Open in Google Maps</a>
      </div>
    </div>`;
  }

  App.renderScenicMarkers = function () {
    scenicLayer.clearLayers();
    scenicMarkerIndex.clear();
    const PLAN = App.PLAN;
    const state = App.state;
    if (!PLAN || !state.showScenic || !PLAN.scenicSpots || !PLAN.scenicSpots.length) return;
    const esc = App.escapeHtml;

    const spots =
      state.activeView === 'all' || state.activeView === 'full'
        ? PLAN.scenicSpots
        : PLAN.scenicSpots.filter((s) => s.dayIds.includes(state.activeView));

    spots.forEach((spot) => {
      const icon = L.divIcon({
        className: '',
        html: '<div class="scenic-pin"><span class="scenic-pin-dot">📷</span></div>',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const marker = L.marker(spot.coord, { icon, zIndexOffset: 1080 }).addTo(scenicLayer);
      marker.bindPopup(buildScenicPopupHtml(spot));
      if (!App.isMobile()) {
        marker.bindTooltip(`📷 ${esc(spot.name)} (${spot.elevation}m · ${esc(spot.category)})`, { sticky: true });
      }
      scenicMarkerIndex.set(spot.id, marker);
    });
  };

  App.focusScenicSpot = function (spotId, panTo = true) {
    const PLAN = App.PLAN;
    if (!PLAN || !PLAN.scenicSpots) return;
    const spot = PLAN.scenicSpots.find((s) => s.id === spotId);
    if (!spot) return;

    if (!App.state.showScenic) {
      App.state.showScenic = true;
      App.persistState();
      App.syncToolbarStates();
      App.renderScenicMarkers();
    }
    const marker = scenicMarkerIndex.get(spotId);
    if (panTo) {
      map.setView(spot.coord, Math.max(map.getZoom(), 15), { animate: true });
    }
    if (marker) {
      setTimeout(() => marker.openPopup(), panTo ? 220 : 0);
    }
  };

  App.renderMap = function (fit = false) {
    const state = App.state;
    const PLAN = App.PLAN;
    if (!PLAN) return;
    const esc = App.escapeHtml;

    ghostLayer.clearLayers();
    routeCasingLayer.clearLayers();
    routeLayer.clearLayers();
    arrowLayer.clearLayers();
    junctionLayer.clearLayers();
    hitLayer.clearLayers();
    highlightLayer.clearLayers();
    stepLayerIndex.clear();
    resortPisteLayerIndex.clear();

    if (state.activeView === 'full') {
      state.resolvedSteps = [];
      state.resolvedDescents = [];
      state.resolvedFlow = [];
      const resortPistes = App.getFullResortPistes();
      const pisteById = new Map(resortPistes.map((p) => [p.id, p]));

      // Draw unnamed pistes subtly first
      if (App.GEOM && App.GEOM.background) {
        App.GEOM.background.pistes.forEach((p) => {
          if (p.name && p.name.trim()) return;
          const color = App.BG_DIFF_COLOR[p.diff] || '#64748b';
          L.polyline(p.geom, {
            renderer: bgRenderer,
            color: '#ffffff',
            weight: 4.5,
            opacity: 0.55,
            lineCap: 'round',
            interactive: false,
          }).addTo(routeCasingLayer);
          L.polyline(p.geom, {
            renderer: bgRenderer,
            color,
            weight: 2.5,
            opacity: 0.65,
            lineCap: 'round',
            interactive: false,
          }).addTo(routeLayer);
        });

        // Draw all lifts (chairlifts/gondolas vivid + drag lifts amber warning)
        App.GEOM.background.lifts.forEach((l) => {
          const rawKind = String(l.kind || 'lift').toLowerCase();
          const isDrag = App.DRAG_LIFT_KINDS.has(rawKind);
          const color = isDrag
            ? '#b45309'
            : rawKind === 'gondola' || rawKind === 'cable_car' || rawKind === 'funicular'
              ? '#ea580c'
              : '#7c3aed';
          const line = L.polyline(l.geom, {
            renderer: bgRenderer,
            color,
            weight: isDrag ? 2.1 : 2.4,
            dashArray: isDrag ? '3 5' : '6 5',
            opacity: isDrag ? 0.78 : 0.72,
            bubblingMouseEvents: false,
          }).addTo(routeLayer);
          const title = l.name || 'Ski lift';
          const kindLabel = rawKind.replace(/_/g, ' ');
          const dragBadge = isDrag
            ? `<div class="popup-drag-warn">⚠️ Drag lift (${esc(kindLabel)}) — avoid on snowboard</div>`
            : `${esc(kindLabel)}`;
          line.bindPopup(`<div style="font-size:12px"><strong>${esc(title)}</strong><br/>${dragBadge}</div>`);
          if (!App.isMobile()) {
            line.bindTooltip(isDrag ? `⚠️ ${esc(title)} (${esc(kindLabel)})` : `${esc(title)} (${esc(kindLabel)})`, { sticky: true });
          }
        });
      }

      // Draw all named resort pistes vividly with click-to-highlight
      resortPistes.forEach((piste) => {
        const color = App.TYPE_COLOR[piste.type] || '#2563eb';
        const dayBtns = piste.dayIds.length
          ? `<div class="popup-also">In 5-day plan: ${piste.dayIds
              .map((did) => `<button class="popup-day-btn" data-jump-day="${esc(did)}">Day ${esc(did.replace(/^day/, ''))}</button>`)
              .join(' ')}</div>`
          : '<div style="margin-top:4px;font-size:11px;color:#64748b">Off-plan resort piste (Day 6 free exploration)</div>';
        const popupHtml = `<div style="min-width:190px;max-width:260px">
          <div style="font-weight:800;font-size:13.5px">${esc(piste.name)}</div>
          <div style="margin-top:2px;font-size:11.5px;color:#475569;text-transform:capitalize">
            ${esc(piste.type)} piste · <strong>${App.formatDist(piste.length_m)}</strong>
          </div>
          ${dayBtns}
        </div>`;

        piste.geoms.forEach((coords, gIdx) => {
          L.polyline(coords, {
            renderer: bgRenderer,
            color: '#ffffff',
            weight: 6.2,
            opacity: 0.82,
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false,
          }).addTo(routeCasingLayer);

          const line = L.polyline(coords, {
            renderer: bgRenderer,
            color,
            weight: 3.4,
            opacity: 0.92,
            lineCap: 'round',
            lineJoin: 'round',
            bubblingMouseEvents: false,
          }).addTo(routeLayer);

          line.bindPopup(popupHtml);
          line.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            App.focusResortPiste(piste.id, false, false, true);
          });
          if (!App.isMobile()) {
            line.bindTooltip(`${esc(piste.name)} (${esc(piste.type)} · ${App.formatDist(piste.length_m)})`, { sticky: true });
          }
          if (gIdx === 0 || !resortPisteLayerIndex.has(piste.id)) {
            resortPisteLayerIndex.set(piste.id, line);
          }
        });
      });

      if (state.focusedResortPisteId && !pisteById.has(state.focusedResortPisteId)) {
        state.focusedResortPisteId = null;
      }

      if (fit) {
        map.fitBounds(App.RESORT_BOUNDS, App.getFitPadding());
      }
      App.renderFoodMarkers();
      App.renderScenicMarkers();
      App.highlightCurrentStep(false);
      App.updatePlaybackUI();
      return;
    }

    if (state.activeView === 'all') {
      state.resolvedSteps = [];
      state.resolvedDescents = [];
      state.resolvedFlow = [];
      /** @type {IndexedRoutedStep[]} */
      const allSteps = [];
      PLAN.days.forEach((day) => {
        const res = App.resolveDay(day);
        res.steps.forEach((st) => {
          allSteps.push(st);
          if (!st.coords || st.coords.length < 2) return;
          const isLift = st.kind === 'lift' || st.kind === 'lift_download' || st.kind === 'shuttle';
          L.polyline(st.coords, { color: '#ffffff', weight: isLift ? 5 : 6, opacity: 0.75, interactive: false }).addTo(routeCasingLayer);
          L.polyline(st.coords, {
            color: day.color,
            weight: isLift ? 2.5 : 3.8,
            dashArray: isLift ? '6 5' : null,
            opacity: 0.9,
            interactive: false,
          }).addTo(routeLayer);
          const hit = L.polyline(st.coords, {
            color: day.color,
            weight: 18,
            opacity: 0,
            bubblingMouseEvents: false,
          }).addTo(hitLayer);
          hit.bindPopup(
            `<div style="font-size:12px"><strong>Day ${day.dayNumber}: ${esc(st.name)}</strong> (${esc(st.type)})<div style="margin-top:6px"><button class="popup-day-btn" data-jump-day="${esc(day.id)}">Open Day ${day.dayNumber}</button></div></div>`
          );
          if (!App.isMobile()) {
            hit.bindTooltip(`<strong>Day ${day.dayNumber}:</strong> ${esc(st.name)} (${esc(st.type)})`, { sticky: true });
          }
        });
      });
      if (fit) {
        const b = getBoundsForSteps(allSteps);
        if (b) map.fitBounds(b, App.getFitPadding());
      }
      App.renderFoodMarkers();
      App.renderScenicMarkers();
      App.updatePlaybackUI();
      return;
    }

    const day = PLAN.days.find((d) => d.id === state.activeView) || PLAN.days[0];
    if (!day) return;
    const resolved = App.resolveDay(day);
    state.resolvedSteps = resolved.steps;
    state.resolvedDescents = resolved.descents;
    state.resolvedFlow = resolved.flowItems;

    // 1. Inactive alternative ghosts
    if (state.showGhosts) {
      resolved.inactiveSegments.forEach((seg) => {
        seg.steps.forEach((st) => {
          if (!st.coords || st.coords.length < 2) return;
          const gl = L.polyline(st.coords, {
            color: seg.tag === 'black' ? '#111827' : '#64748b',
            weight: 3,
            dashArray: '4 7',
            opacity: 0.42,
            bubblingMouseEvents: false,
          }).addTo(ghostLayer);
          gl.bindTooltip(`<em>Inactive option (${esc(seg.label)}):</em> ${esc(st.name)} [${esc(st.type)}]`, { sticky: true });
        });
      });
    }

    // Index repeated occurrences of the same piste/lift within the day
    /** @type {Map<string, number[]>} */
    const occurrencesByKey = new Map();
    resolved.steps.forEach((st, idx) => {
      const k = `${st.kind}|${st.name}`;
      const arr = occurrencesByKey.get(k);
      if (arr) arr.push(idx);
      else occurrencesByKey.set(k, [idx]);
    });

    // 2. Active sliced OSM route steps + flow arrows + turn-off junctions
    resolved.steps.forEach((st, idx) => {
      if (!st.coords || st.coords.length < 2) return;
      const isShuttle = st.kind === 'shuttle';
      const isDownload = st.kind === 'lift_download';
      const isLift = st.kind === 'lift' || isDownload;
      const color = isShuttle || isDownload ? '#0d9488' : (App.TYPE_COLOR[st.type] || '#2563eb');
      const dash = isShuttle ? '8 8' : (isLift ? '8 6' : null);

      L.polyline(st.coords, {
        color: '#ffffff',
        weight: isLift || isShuttle ? 7 : 9.5,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(routeCasingLayer);

      L.polyline(st.coords, {
        color,
        weight: isLift || isShuttle ? 3.5 : 5.5,
        dashArray: dash,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(routeLayer);

      addDirectionArrows(st.coords, color, st.length_m || 0);

      if (st.junction_end && idx < resolved.steps.length - 1) {
        const nxt = resolved.steps[idx + 1];
        if (st.is_partial || (st.kind === 'piste' && nxt.kind === 'piste')) {
          const nxtColor = nxt.kind === 'shuttle' ? '#0d9488' : (App.TYPE_COLOR[nxt.type] || '#2563eb');
          L.circleMarker(st.junction_end, {
            radius: st.is_partial ? 5 : 3.8,
            color: '#ffffff',
            weight: 2,
            fillColor: nxtColor,
            fillOpacity: 1,
            interactive: false,
          }).addTo(junctionLayer);
        }
      }

      const ytUrl = st.videoUrl || '';
      const ytTitle = st.videoTitle || '';
      const ytTime = App.formatYtTime(ytUrl);
      const videoLine = ytUrl
        ? `<div>
            <a class="popup-yt-link" href="${esc(ytUrl)}" target="_blank" rel="noopener noreferrer">▶ Watch Video${ytTime}</a>
            ${ytTitle ? `<div class="popup-yt-title">${esc(ytTitle)}</div>` : ''}
          </div>`
        : '';

      const lenKm = (st.length_m / 1000).toFixed(2);
      const fullKm = (st.full_length_m / 1000).toFixed(2);
      const lenLine = st.is_partial
        ? `<strong>Section:</strong> ${lenKm} km of ${fullKm} km (${st.pct_ridden}%)`
        : `<strong>Length:</strong> ${lenKm} km`;
      const elevLine =
        st.elev_start != null && st.elev_end != null && st.elev_delta != null
          ? `<strong>Elevation:</strong> ${st.elev_start}m → ${st.elev_end}m (${st.elev_delta > 0 ? '+' : ''}${st.elev_delta}m${st.avg_grade_pct ? ` · ${st.avg_grade_pct}% avg` : ''})`
          : '';
      const timeNote = isLift ? ' (incl. queue/boarding)' : isShuttle ? ' (wait + bus)' : '';
      const timeLine = st.estMinutes
        ? `<strong>Est. time:</strong> ${App.formatDuration(st.estMinutes)}${timeNote}`
        : '';

      const occ = occurrencesByKey.get(`${st.kind}|${st.name}`) || [idx];
      const otherOcc = occ.filter((i) => i !== idx);
      const alsoLine = otherOcc.length
        ? `<div class="popup-also">Also ridden: ${otherOcc.map((i) => `<button class="popup-jump-btn" data-jump-step="${i}">Step #${i + 1}</button>`).join(' ')}</div>`
        : '';

      const popupHtml = `<div style="min-width:210px;max-width:270px">
        <div style="font-weight:800;font-size:13.5px">${esc(st.name)}${st.is_partial ? ' <span style="font-size:10.5px;color:#2563eb">(partial)</span>' : ''}</div>
        <div style="margin-top:3px;font-size:11.5px;color:#475569">
          <strong>Step #${idx + 1}</strong> · ${esc(st.type)} · ${esc(st.segmentLabel)}
        </div>
        <div style="margin-top:4px;font-size:11.5px;color:#0f172a;line-height:1.45">
          ${lenLine}${elevLine ? '<br/>' + elevLine : ''}${timeLine ? '<br/>' + timeLine : ''}
        </div>
        ${alsoLine}
        ${videoLine}
      </div>`;

      // Wide 22px invisible touch hitbox with bubblingMouseEvents:false so map.on('click') doesn't undo selection
      const hit = L.polyline(st.coords, {
        color,
        weight: 22,
        opacity: 0,
        lineCap: 'round',
        lineJoin: 'round',
        bubblingMouseEvents: false,
      }).addTo(hitLayer);

      hit.bindPopup(popupHtml);
      hit.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        let targetIdx = idx;
        if (occ.length > 1) {
          const curPos = occ.indexOf(state.stepIndex);
          targetIdx = curPos === -1 ? occ[0] : occ[(curPos + 1) % occ.length];
        }
        App.focusStep(targetIdx, false, targetIdx !== idx ? e.latlng : false, true);
      });
      if (!App.isMobile()) {
        const partialTag = st.is_partial ? ` · ${st.pct_ridden}% (${lenKm}km)` : ` · ${lenKm}km`;
        const stepTag = occ.length > 1 ? occ.map((i) => `#${i + 1}`).join('/') : `#${idx + 1}`;
        hit.bindTooltip(`${stepTag} ${esc(st.name)} (${esc(st.type)}${partialTag})`, { sticky: true });
      }

      stepLayerIndex.set(idx, hit);
    });

    if (fit) {
      const b = getBoundsForSteps(resolved.steps);
      if (b) map.fitBounds(b, App.getFitPadding());
    }

    if (state.stepIndex >= resolved.steps.length) state.stepIndex = -1;
    if (state.activeDescentId >= resolved.descents.length) state.activeDescentId = -1;
    App.renderFoodMarkers();
    App.renderScenicMarkers();
    App.highlightCurrentStep(false);
    App.updatePlaybackUI();
  };

  App.highlightStepOnMap = function (st, panTo = false) {
    highlightLayer.clearLayers();
    if (!st || !st.coords || st.coords.length < 2) return;
    const isLift = st.kind === 'lift' || st.kind === 'lift_download' || st.kind === 'shuttle';
    const color =
      st.kind === 'shuttle' || st.kind === 'lift_download'
        ? '#0d9488'
        : (App.TYPE_COLOR[st.type] || '#2563eb');

    // Layer A: Full descent context underlay in soft sky-blue when focusing a piste sub-section
    if (st.kind === 'piste' && st.descentId >= 0) {
      const descent = App.state.resolvedDescents[st.descentId];
      if (descent && descent.steps.length > 1) {
        descent.steps.forEach((dst) => {
          if (!dst.coords || dst.coords.length < 2) return;
          L.polyline(dst.coords, {
            color: '#38bdf8',
            weight: 12,
            opacity: 0.46,
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false,
          }).addTo(highlightLayer);
        });
        descent.steps.forEach((dst) => {
          if (!dst.coords || dst.coords.length < 2 || dst.index === st.index) return;
          const dColor = App.TYPE_COLOR[dst.type] || '#2563eb';
          L.polyline(dst.coords, {
            color: dColor,
            weight: 4.2,
            opacity: 0.85,
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false,
          }).addTo(highlightLayer);
        });
        const dFirst = descent.steps[0];
        const dLast = descent.steps[descent.steps.length - 1];
        if (dFirst && dFirst.junction_start && dFirst.index !== st.index) {
          L.circleMarker(dFirst.junction_start, {
            radius: 5.5,
            color: '#ffffff',
            weight: 2,
            fillColor: '#0284c7',
            fillOpacity: 0.95,
            interactive: false,
          }).addTo(highlightLayer);
        }
        if (dLast && dLast.junction_end && dLast.index !== st.index) {
          L.circleMarker(dLast.junction_end, {
            radius: 5.5,
            color: '#ffffff',
            weight: 2,
            fillColor: '#0284c7',
            fillOpacity: 0.95,
            interactive: false,
          }).addTo(highlightLayer);
        }
      }
    }

    // Layer B: Bright yellow spotlight on the specific active sub-section or lift
    L.polyline(st.coords, {
      color: '#facc15',
      weight: 14,
      opacity: 0.94,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }).addTo(highlightLayer);
    L.polyline(st.coords, {
      color,
      weight: isLift ? 3.5 : 5.5,
      dashArray: isLift ? '8 6' : null,
      opacity: 1,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }).addTo(highlightLayer);

    if (st.junction_start) {
      L.circleMarker(st.junction_start, {
        radius: 6,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#16a34a',
        fillOpacity: 1,
        interactive: false,
      }).addTo(highlightLayer);
    }
    if (st.junction_end) {
      L.circleMarker(st.junction_end, {
        radius: 6.5,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#f59e0b',
        fillOpacity: 1,
        interactive: false,
      }).addTo(highlightLayer);
    }

    if (panTo) {
      focusBoundsStable(L.latLngBounds(st.coords));
    }
  };

  App.focusStep = function (idx, panTo = true, openPopupAt, scrollIntoList = false) {
    const state = App.state;
    if (idx < 0 || idx >= state.resolvedSteps.length) return;
    App.stopPlay();
    state.activeDescentId = -1;
    state.stepIndex = idx;
    App.highlightCurrentStep(panTo, scrollIntoList);
    App.updatePlaybackUI();
    if (openPopupAt === false) return;
    const layer = stepLayerIndex.get(idx);
    if (layer) {
      if (openPopupAt) {
        setTimeout(() => layer.openPopup(openPopupAt), 0);
      } else {
        layer.openPopup();
      }
    }
  };

  App.highlightDescentOnMap = function (descent, panTo = false) {
    highlightLayer.clearLayers();
    if (!descent || !descent.steps.length) return;

    /** @type {L.LatLngTuple[]} */
    const allPts = [];

    // Outer yellow glow across every piste in the descent
    descent.steps.forEach((st) => {
      if (!st.coords || st.coords.length < 2) return;
      st.coords.forEach((pt) => allPts.push(pt));
      L.polyline(st.coords, {
        color: '#facc15',
        weight: 13.5,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(highlightLayer);
    });

    // Inner true difficulty color lines so transitions stay legible
    descent.steps.forEach((st, idx) => {
      if (!st.coords || st.coords.length < 2) return;
      const color = App.TYPE_COLOR[st.type] || '#2563eb';
      L.polyline(st.coords, {
        color,
        weight: 5,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(highlightLayer);

      if (idx > 0 && st.junction_start) {
        L.circleMarker(st.junction_start, {
          radius: 4.5,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
          interactive: false,
        }).addTo(highlightLayer);
      }
    });

    const first = descent.steps[0];
    const last = descent.steps[descent.steps.length - 1];
    if (first && first.junction_start) {
      L.circleMarker(first.junction_start, {
        radius: 6.5,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#16a34a',
        fillOpacity: 1,
        interactive: false,
      }).addTo(highlightLayer);
    }
    if (last && last.junction_end) {
      L.circleMarker(last.junction_end, {
        radius: 7,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#f59e0b',
        fillOpacity: 1,
        interactive: false,
      }).addTo(highlightLayer);
    }

    if (panTo && allPts.length) {
      focusBoundsStable(L.latLngBounds(allPts));
    }
  };

  App.focusDescent = function (descentId, panTo = true, scrollIntoList = false) {
    const state = App.state;
    if (descentId < 0 || descentId >= state.resolvedDescents.length) return;
    App.stopPlay();
    state.stepIndex = -1;
    state.activeDescentId = descentId;
    if (map && map.closePopup) map.closePopup();
    App.highlightCurrentStep(panTo, scrollIntoList);
    App.updatePlaybackUI();
  };

  App.highlightResortPisteOnMap = function (piste, panTo = false) {
    highlightLayer.clearLayers();
    if (!piste || !piste.geoms.length) return;
    /** @type {L.LatLngTuple[]} */
    const allPts = [];
    const color = App.TYPE_COLOR[piste.type] || '#2563eb';
    piste.geoms.forEach((coords) => {
      coords.forEach((pt) => allPts.push(pt));
      L.polyline(coords, {
        color: '#facc15',
        weight: 13,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(highlightLayer);
      L.polyline(coords, {
        color,
        weight: 5,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(highlightLayer);
    });
    if (panTo && allPts.length) {
      focusBoundsStable(L.latLngBounds(allPts));
    }
  };

  App.focusResortPiste = function (pisteId, panTo = true, openPopupAt, scrollIntoList = false) {
    const state = App.state;
    const piste = App.getFullResortPistes().find((p) => p.id === pisteId);
    if (!piste) return;
    App.stopPlay();
    state.stepIndex = -1;
    state.activeDescentId = -1;
    state.focusedResortPisteId = pisteId;
    App.highlightCurrentStep(panTo, scrollIntoList);
    App.updatePlaybackUI();
    if (openPopupAt === false) return;
    const layer = resortPisteLayerIndex.get(pisteId);
    if (layer) {
      if (openPopupAt) {
        setTimeout(() => layer.openPopup(openPopupAt), 0);
      } else {
        layer.openPopup();
      }
    }
  };

  App.focusSearchFeature = function (feature) {
    if (!feature || !feature.coords || feature.coords.length < 1) return;
    const state = App.state;
    const esc = App.escapeHtml;
    App.stopPlay();

    // If it's a food stop on the active day or in Full view, focus its live restaurant marker directly!
    if (feature.kind === 'food' && feature.foodStopId) {
      const foodDayId = feature.dayIds[0];
      if (state.activeView === 'full' || feature.dayIds.includes(state.activeView)) {
        App.focusFoodStop(feature.foodStopId, true, foodDayId);
        return;
      }
      if (foodDayId) {
        App.selectView(foodDayId);
        setTimeout(() => App.focusFoodStop(feature.foodStopId || '', true, foodDayId), 120);
        return;
      }
    }

    // If it's a scenic photo spot, jump to its day (or stay on All/Full) and open its pin!
    if (feature.kind === 'scenic' && feature.scenicSpotId) {
      if (state.activeView === 'all' || state.activeView === 'full' || feature.dayIds.includes(state.activeView)) {
        App.focusScenicSpot(feature.scenicSpotId, true);
        return;
      }
      if (feature.dayIds.length) {
        App.selectView(feature.dayIds[0]);
        setTimeout(() => App.focusScenicSpot(feature.scenicSpotId || '', true), 120);
        return;
      }
    }

    // In Full view, focus the real multi-way resort piste directly (selects in A-Z list + stats pill!)
    if (state.activeView === 'full' && feature.kind === 'piste' && feature.resortPisteId) {
      App.focusResortPiste(feature.resortPisteId, true, undefined, true);
      return;
    }

    const geoms = feature.geoms && feature.geoms.length ? feature.geoms : [feature.coords];
    if (!geoms[0] || geoms[0].length < 2) return;

    // If the searched piste/lift is on today's active route, focus that route step directly!
    if (state.activeView !== 'all' && state.activeView !== 'full') {
      const normTarget = App.normalizeText(feature.name);
      const matchIdx = state.resolvedSteps.findIndex((st) => {
        if (feature.kind === 'piste') {
          if (st.kind !== 'piste') return false;
          if (feature.resortPisteId) {
            return App.matchResortPisteId(st.name, st.coords) === feature.resortPisteId;
          }
          return App.normalizeText(st.name) === normTarget;
        }
        return (
          (st.kind === 'lift' || st.kind === 'lift_download') &&
          App.normalizeText(st.name) === normTarget
        );
      });
      if (matchIdx >= 0) {
        App.focusStep(matchIdx, true, undefined, true);
        return;
      }
    }

    // Otherwise highlight ALL segments of the feature geometry on the map and show a rich popup
    state.stepIndex = -1;
    state.activeDescentId = -1;
    state.focusedResortPisteId = null;
    App.highlightCurrentStep(false);
    App.updatePlaybackUI();

    highlightLayer.clearLayers();
    const lineColor = feature.isDrag ? '#b45309' : '#2563eb';
    /** @type {L.LatLngTuple[]} */
    const allPts = [];
    /** @type {L.Polyline | null} */
    let primaryHl = null;
    geoms.forEach((coords) => {
      if (!coords || coords.length < 2) return;
      coords.forEach((pt) => allPts.push(pt));
      L.polyline(coords, {
        color: '#facc15',
        weight: 12,
        opacity: 0.9,
        lineCap: 'round',
        interactive: false,
      }).addTo(highlightLayer);
      const hl = L.polyline(coords, {
        color: lineColor,
        weight: feature.kind === 'lift' ? 3.5 : 5,
        dashArray: feature.kind === 'lift' ? '7 5' : null,
        opacity: 1,
        lineCap: 'round',
        bubblingMouseEvents: false,
      }).addTo(highlightLayer);
      if (!primaryHl) primaryHl = hl;
    });

    const dayBtns = feature.dayIds.length
      ? `<div class="popup-also">In plan: ${feature.dayIds
          .map((did) => {
            const num = did.replace(/^day/, '');
            return `<button class="popup-day-btn" data-jump-day="${esc(did)}">Day ${esc(num)}</button>`;
          })
          .join(' ')}</div>`
      : `<div style="margin-top:4px;font-size:11px;color:#64748b">Off-plan (great for Day 6 free exploration)</div>`;
    const dragWarn = feature.isDrag
      ? `<div class="popup-drag-warn">⚠️ Drag lift — avoid on snowboard</div>`
      : '';

    if (primaryHl) {
      /** @type {L.Polyline} */ (primaryHl).bindPopup(
        `<div style="min-width:190px;max-width:260px">
          <div style="font-weight:800;font-size:13.5px">${esc(feature.name)}</div>
          <div style="margin-top:2px;font-size:11.5px;color:#475569">${esc(feature.subtitle)}</div>
          ${dragWarn}
          ${dayBtns}
        </div>`
      );
      if (allPts.length) {
        map.fitBounds(L.latLngBounds(allPts), { ...App.getFitPadding(), maxZoom: 15, animate: true });
      }
      /** @type {L.Polyline} */ (primaryHl).openPopup();
    }
  };

  App.highlightCurrentStep = function (panTo = true, scrollIntoList = false) {
    const state = App.state;
    document.querySelectorAll('.step-item.active-step').forEach((el) => el.classList.remove('active-step'));
    document.querySelectorAll('.descent-block.active-descent').forEach((el) => el.classList.remove('active-descent'));
    document.querySelectorAll('.descent-block.has-active-step').forEach((el) => el.classList.remove('has-active-step'));

    if (state.activeView === 'full') {
      if (state.focusedResortPisteId) {
        const piste = App.getFullResortPistes().find((p) => p.id === state.focusedResortPisteId);
        if (piste) {
          App.highlightResortPisteOnMap(piste, panTo);
          document.querySelectorAll(`.step-item[data-resort-piste-id="${CSS.escape(piste.id)}"]`).forEach((el) => {
            el.classList.add('active-step');
            if (scrollIntoList) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
          App.updateStatsPill();
          return;
        }
      }
      highlightLayer.clearLayers();
      App.updateStatsPill();
      return;
    }

    if (state.activeDescentId >= 0 && state.activeDescentId < state.resolvedDescents.length) {
      const descent = state.resolvedDescents[state.activeDescentId];
      App.highlightDescentOnMap(descent, panTo);
      document.querySelectorAll(`.descent-block[data-descent-id="${state.activeDescentId}"]`).forEach((el) => {
        el.classList.add('active-descent');
        if (scrollIntoList) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      App.updateStatsPill();
      return;
    }

    if (state.stepIndex < 0 || state.stepIndex >= state.resolvedSteps.length) {
      highlightLayer.clearLayers();
      App.updateStatsPill();
      return;
    }
    const st = state.resolvedSteps[state.stepIndex];
    App.highlightStepOnMap(st, panTo);
    if (st.kind === 'piste' && st.descentId >= 0) {
      document.querySelectorAll(`.descent-block[data-descent-id="${st.descentId}"]`).forEach((el) => {
        el.classList.add('has-active-step');
      });
    }
    document.querySelectorAll(`.step-item[data-step-idx="${state.stepIndex}"]`).forEach((el) => {
      el.classList.add('active-step');
      if (scrollIntoList) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    App.updateStatsPill();
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
