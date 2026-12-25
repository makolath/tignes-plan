// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  /** @type {L.LayerGroup | null} */
  let hubLayer = null;
  /** @type {L.LayerGroup | null} */
  let foodLayer = null;
  /** @type {L.LayerGroup | null} */
  let scenicLayer = null;

  /** @type {Map<string, L.Marker>} */
  const foodMarkerIndex = new Map();
  /** @type {Map<string, L.Marker>} */
  const scenicMarkerIndex = new Map();

  App.initPoiLayers = function () {
    if (!App.map) return;
    hubLayer = L.layerGroup().addTo(App.map);
    foodLayer = L.layerGroup().addTo(App.map);
    scenicLayer = L.layerGroup().addTo(App.map);
  };

  App.buildHubMarkers = function () {
    if (!hubLayer) return;
    const targetLayer = hubLayer;
    targetLayer.clearLayers();
    App.HUBS.forEach((h) => {
      const icon = L.divIcon({
        className: '',
        html: `<div class="hub-label ${h.isBase ? 'base' : ''}">${h.label}</div>`,
        iconSize: [0, 0],
        iconAnchor: [45, 10],
      });
      L.marker(h.coord, { icon, interactive: false, zIndexOffset: h.isBase ? 900 : 500 }).addTo(targetLayer);
    });
  };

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
    if (!foodLayer) return;
    foodLayer.clearLayers();
    foodMarkerIndex.clear();
    const PLAN = App.PLAN;
    const state = App.state;
    if (!PLAN) return;
    const esc = App.escapeHtml;
    const targetLayer = foodLayer;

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
        const marker = L.marker(stop.coord, { icon, zIndexOffset: 980 }).addTo(targetLayer);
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
          const marker = L.marker(stop.coord, { icon, zIndexOffset: 980 }).addTo(targetLayer);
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
      }).addTo(targetLayer);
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
    if (stop && panTo && App.map) {
      App.map.setView(stop.coord, Math.max(App.map.getZoom(), 15), { animate: true });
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
    if (!scenicLayer) return;
    scenicLayer.clearLayers();
    scenicMarkerIndex.clear();
    const PLAN = App.PLAN;
    const state = App.state;
    if (!PLAN || !state.showScenic || !PLAN.scenicSpots || !PLAN.scenicSpots.length) return;
    const esc = App.escapeHtml;
    const targetLayer = scenicLayer;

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
      const marker = L.marker(spot.coord, { icon, zIndexOffset: 1080 }).addTo(targetLayer);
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
    if (panTo && App.map) {
      App.map.setView(spot.coord, Math.max(App.map.getZoom(), 15), { animate: true });
    }
    if (marker) {
      setTimeout(() => marker.openPopup(), panTo ? 220 : 0);
    }
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
