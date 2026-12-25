// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  App.STORAGE_KEY = 'tignes_plan_state_v6';
  App.TRANSPARENT_TILE =
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  App.RESORT_BOUNDS = L.latLngBounds([45.408, 6.862], [45.515, 7.065]);
  App.TIGNES_CENTER = L.latLng(45.4689, 6.9067);

  App.TYPE_COLOR = {
    green: '#16a34a',
    blue: '#2563eb',
    red: '#dc2626',
    black: '#111827',
    chairlift: '#9333ea',
    gondola: '#ea580c',
    funicular: '#ea580c',
    town: '#0f172a',
    peak: '#0f172a',
  };

  App.BG_DIFF_COLOR = {
    novice: '#16a34a',
    easy: '#2563eb',
    intermediate: '#dc2626',
    advanced: '#1e293b',
    expert: '#0f172a',
  };

  App.DRAG_LIFT_KINDS = new Set(['t-bar', 'platter', 'drag_lift', 'rope_tow', 'j-bar']);

  App.HUBS = [
    { id: 'Tignes 2100', label: 'Tignes Le Lac (Base)', isBase: true, coord: [45.4689, 6.9067] },
    { id: 'Val Claret', label: 'Val Claret', coord: [45.4545, 6.8995] },
    { id: 'La Daille', label: 'La Daille', coord: [45.4602, 6.9640] },
    { id: "Val D'Isere", label: "Val d'Isère", coord: [45.4468, 6.9768] },
    { id: 'Rocher De Bellevarde', label: 'Bellevarde (2827m)', coord: [45.4433, 6.9507] },
    { id: 'Brevieres', label: 'Les Brévières (1550m)', coord: [45.5062, 6.9211] },
    { id: 'Fornet', label: 'Le Fornet (1930m)', coord: [45.4504, 7.0116] },
    { id: 'Grand Motte', label: 'Grande Motte (3456m)', coord: [45.4175, 6.8725] },
  ];

  App.isMobile = function () {
    return window.innerWidth <= 960;
  };

  const COS_RESORT_LAT = Math.cos((Math.PI * 45.46) / 180);
  App.distMeters = function (a, b) {
    const dlat = (b[0] - a[0]) * 111320;
    const dlon = (b[1] - a[1]) * 111320 * COS_RESORT_LAT;
    return Math.hypot(dlat, dlon);
  };

  App.normalizeText = function (str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/œ/gi, 'oe')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  };

  App.formatDist = function (m) {
    if (m == null) return '';
    return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
  };

  App.formatDuration = function (minutes) {
    if (minutes == null || Number.isNaN(minutes) || minutes <= 0) return '';
    if (minutes < 0.75) return '<1m';
    const rounded = Math.round(minutes);
    if (rounded < 60) return `~${rounded}m`;
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
  };

  App.formatYtTime = function (url) {
    if (!url) return '';
    const m = url.match(/[?&]t=(\d+)/);
    if (!m) return '';
    const s = parseInt(m[1], 10);
    return ` (${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')})`;
  };

  App.escapeHtml = function (str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  /** @type {ReturnType<typeof setTimeout> | null} */
  let toastTimer = null;
  App.showToast = function (msg, ms = 3200) {
    const el = document.getElementById('appToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
