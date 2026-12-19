// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  /** @type {L.Marker | null} */
  let gpsMarker = null;
  /** @type {L.CircleMarker | null} */
  let gpsCircle = null;

  /**
   * @param {number} acc
   * @param {number | null} alt
   */
  function formatGpsPopup(acc, alt) {
    const altHtml =
      typeof alt === 'number' && !Number.isNaN(alt)
        ? `<br/>Elevation: <strong>${Math.round(alt).toLocaleString()} m</strong>`
        : '';
    return `<strong>Your Live Location</strong><br/>Accuracy: ±${acc}m${altHtml}`;
  }

  App.stopGps = function (silent = false) {
    const state = App.state;
    if (state.gpsWatchId !== null) {
      navigator.geolocation.clearWatch(state.gpsWatchId);
      state.gpsWatchId = null;
    }
    state.gpsCenteredOnce = false;
    state.lastGpsLatLng = null;
    if (App.gpsLayer) App.gpsLayer.clearLayers();
    gpsMarker = null;
    gpsCircle = null;
    App.syncToolbarStates();
    if (!silent) App.showToast('GPS tracking stopped', 2000);
  };

  App.recenterOnGps = function () {
    const state = App.state;
    if (!state.lastGpsLatLng) {
      App.showToast('Waiting for GPS fix...');
      return;
    }
    App.map.setView(state.lastGpsLatLng, Math.max(App.map.getZoom(), 15), { animate: true });
    if (gpsMarker) gpsMarker.openPopup();
  };

  App.toggleGps = function () {
    const state = App.state;
    if (state.gpsWatchId !== null) {
      App.stopGps(false);
      return;
    }
    if (!('geolocation' in navigator)) {
      App.showToast('GPS is not supported by this browser');
      return;
    }
    App.showToast('Locating your GPS position...');
    state.gpsCenteredOnce = false;
    state.gpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const latlng = L.latLng(pos.coords.latitude, pos.coords.longitude);
        const acc = Math.round(pos.coords.accuracy || 0);
        const alt = pos.coords.altitude;
        state.lastGpsLatLng = latlng;

        const popupHtml = formatGpsPopup(acc, alt);
        if (!gpsMarker || !gpsCircle) {
          gpsCircle = L.circle(latlng, {
            radius: pos.coords.accuracy || 20,
            color: '#2563eb',
            weight: 1.5,
            fillColor: '#3b82f6',
            fillOpacity: 0.16,
            interactive: false,
          }).addTo(App.gpsLayer);

          const icon = L.divIcon({
            className: '',
            html: '<div class="gps-dot-wrap"><div class="gps-pulse"></div><div class="gps-core"></div></div>',
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          });
          gpsMarker = L.marker(latlng, { icon, zIndexOffset: 1500 }).addTo(App.gpsLayer);
          gpsMarker.bindPopup(popupHtml);
        } else {
          gpsMarker.setLatLng(latlng);
          gpsCircle.setLatLng(latlng);
          gpsCircle.setRadius(pos.coords.accuracy || 20);
          gpsMarker.setPopupContent(popupHtml);
        }

        App.syncToolbarStates();

        if (!state.gpsCenteredOnce) {
          state.gpsCenteredOnce = true;
          const distKm = latlng.distanceTo(App.TIGNES_CENTER) / 1000;
          const altText = typeof alt === 'number' && !Number.isNaN(alt) ? ` · ${Math.round(alt)}m` : '';
          if (distKm <= 30) {
            App.map.setView(latlng, Math.max(App.map.getZoom(), 15), { animate: true });
            App.showToast(`GPS locked (±${acc}m${altText})`);
          } else {
            App.showToast(
              `GPS active (±${acc}m${altText}) — ${Math.round(distKm).toLocaleString()} km from Tignes`,
              4200
            );
          }
        }
      },
      (err) => {
        App.stopGps(true);
        /** @type {Record<number, string>} */
        const reasons = {
          1: 'Location permission denied — enable GPS in browser settings',
          2: 'GPS position unavailable right now',
          3: 'GPS request timed out — try again outside',
        };
        App.showToast(reasons[err.code] || 'Could not get GPS location', 4000);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    App.syncToolbarStates();
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
