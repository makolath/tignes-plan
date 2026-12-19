// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  const PLAN = window.TIGNES_PLAN;
  const GEOM = window.TIGNES_GEOM;
  App.PLAN = PLAN;
  App.GEOM = GEOM;

  /** @type {Record<string, boolean | string>} */
  const DEFAULT_TOGGLES = {};
  /** @type {Record<string, ToggleDef>} */
  const TOGGLE_DEFS = {};

  if (PLAN && PLAN.days) {
    PLAN.days.forEach((d) => {
      d.toggles.forEach((t) => {
        DEFAULT_TOGGLES[t.id] = t.default;
        TOGGLE_DEFS[t.id] = t;
      });
    });
  }

  App.DEFAULT_TOGGLES = DEFAULT_TOGGLES;
  App.TOGGLE_DEFS = TOGGLE_DEFS;

  App.state = {
    activeView: 'day1',
    basemap: 'ign',
    toggles: { ...DEFAULT_TOGGLES },
    showBg: true,
    showGhosts: true,
    showLeftPanel: true,
    showRightPanel: true,
    mobileSheet: 'peek',
    mobileSheetTab: 'options',
    stepIndex: -1,
    playTimer: null,
    resolvedSteps: [],
    gpsWatchId: null,
    gpsCenteredOnce: false,
    lastGpsLatLng: null,
  };

  App.loadSavedState = function () {
    if (!PLAN) return;
    const state = App.state;

    try {
      const raw = localStorage.getItem(App.STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.activeView === 'all' || PLAN.days.some((d) => d.id === saved.activeView)) {
          state.activeView = saved.activeView;
        }
        if (saved.basemap === 'ign' || saved.basemap === 'sat' || saved.basemap === 'topo') {
          state.basemap = saved.basemap;
        }
        if (typeof saved.showBg === 'boolean') state.showBg = saved.showBg;
        if (typeof saved.showGhosts === 'boolean') state.showGhosts = saved.showGhosts;
        if (saved.toggles && typeof saved.toggles === 'object') {
          Object.keys(DEFAULT_TOGGLES).forEach((k) => {
            if (!(k in saved.toggles)) return;
            const def = TOGGLE_DEFS[k];
            const val = saved.toggles[k];
            if (def.kind === 'boolean' && typeof val === 'boolean') {
              state.toggles[k] = val;
            } else if (def.kind === 'choice' && def.options && def.options.some((o) => o.value === val)) {
              state.toggles[k] = val;
            }
          });
        }
      }
    } catch (_) {}

    // URL hash overrides localStorage (#day=day4&d4_bellevarde=face_black)
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) {
      const params = new URLSearchParams(hash);
      const dayParam = params.get('day');
      if (dayParam && (dayParam === 'all' || PLAN.days.some((d) => d.id === dayParam))) {
        state.activeView = dayParam;
      }
      params.forEach((val, key) => {
        const def = TOGGLE_DEFS[key];
        if (!def) return;
        if (def.kind === 'boolean') {
          state.toggles[key] = val === '1' || val === 'true';
        } else if (def.options && def.options.some((o) => o.value === val)) {
          state.toggles[key] = val;
        }
      });
    }
  };

  App.persistState = function () {
    if (!PLAN) return;
    const state = App.state;
    try {
      localStorage.setItem(
        App.STORAGE_KEY,
        JSON.stringify({
          activeView: state.activeView,
          basemap: state.basemap,
          showBg: state.showBg,
          showGhosts: state.showGhosts,
          toggles: state.toggles,
        })
      );
    } catch (_) {}

    const params = new URLSearchParams();
    params.set('day', state.activeView);
    const day = PLAN.days.find((d) => d.id === state.activeView);
    if (day) {
      day.toggles.forEach((t) => {
        if (state.toggles[t.id] !== t.default) {
          params.set(
            t.id,
            t.kind === 'boolean' ? (state.toggles[t.id] ? '1' : '0') : String(state.toggles[t.id])
          );
        }
      });
    }
    try {
      history.replaceState(null, '', '#' + params.toString());
    } catch (_) {}
  };

  App.getComboKey = function (day) {
    return day.toggles.map((t) => `${t.id}=${String(App.state.toggles[t.id])}`).join('|');
  };

  /**
   * Resolve active & inactive segments for a day, with safe fallback to default toggles
   * if a stored combination key is ever missing after future plan edits.
   * @param {DayPlan} day
   * @returns {ResolvedDay}
   */
  App.resolveDay = function (day) {
    if (!PLAN) {
      return {
        activeSegments: [],
        inactiveSegments: [],
        steps: [],
        stats: { lifts: 0, totalPistes: 0, counts: { green: 0, blue: 0, red: 0, black: 0 }, skiKm: '0.0', vertDrop: 0 },
      };
    }

    const key = App.getComboKey(day);
    const defKey = day.toggles.map((t) => `${t.id}=${String(t.default)}`).join('|');
    const segIds =
      (day.routedCombos && (day.routedCombos[key] || day.routedCombos[defKey])) || [];
    const activeIdSet = new Set(segIds);

    /** @type {Set<string>} */
    const inactiveIdSet = new Set();
    if (day.routedCombos) {
      Object.values(day.routedCombos).forEach((ids) => {
        ids.forEach((sid) => {
          if (!activeIdSet.has(sid)) inactiveIdSet.add(sid);
        });
      });
    }
    const inactiveSegments = Array.from(inactiveIdSet)
      .map((sid) => PLAN.routedSegments[sid])
      .filter(Boolean);

    /** @type {IndexedRoutedSegment[]} */
    const activeSegments = [];
    /** @type {IndexedRoutedStep[]} */
    const steps = [];
    let lifts = 0;
    let skiMeters = 0;
    let vertDrop = 0;
    const counts = { green: 0, blue: 0, red: 0, black: 0 };

    segIds.forEach((sid) => {
      const seg = PLAN.routedSegments[sid];
      if (!seg) return;
      /** @type {IndexedRoutedStep[]} */
      const segSteps = [];
      seg.steps.forEach((rawStep) => {
        /** @type {IndexedRoutedStep} */
        const stepObj = {
          ...rawStep,
          index: steps.length,
          segmentLabel: seg.label,
          segmentTag: seg.tag,
        };
        steps.push(stepObj);
        segSteps.push(stepObj);

        if (rawStep.kind === 'lift' || rawStep.kind === 'lift_download') {
          lifts++;
        } else if (rawStep.kind === 'piste') {
          skiMeters += rawStep.length_m || 0;
          if (rawStep.elev_delta != null && rawStep.elev_delta < 0) {
            vertDrop += Math.abs(rawStep.elev_delta);
          }
          if (rawStep.type === 'green' || rawStep.type === 'blue' || rawStep.type === 'red' || rawStep.type === 'black') {
            counts[rawStep.type]++;
          }
        }
      });
      if (segSteps.length) {
        activeSegments.push({ label: seg.label, tag: seg.tag, steps: segSteps });
      }
    });

    const totalPistes = counts.green + counts.blue + counts.red + counts.black;
    return {
      activeSegments,
      inactiveSegments,
      steps,
      stats: {
        lifts,
        totalPistes,
        counts,
        skiKm: (skiMeters / 1000).toFixed(1),
        vertDrop: Math.round(vertDrop),
      },
    };
  };

  App.shareCurrentPlan = async function () {
    if (!PLAN) return;
    App.persistState();
    const url = window.location.href;
    const day = PLAN.days.find((d) => d.id === App.state.activeView);
    const title = day
      ? `Tignes Day ${day.dayNumber}: ${day.title}`
      : "Tignes & Val d'Isère 6-Day Plan";
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (_) {}
    }
    try {
      await navigator.clipboard.writeText(url);
      App.showToast('Link copied! Paste it in your group chat');
    } catch (_) {
      App.showToast('Copy the URL from your browser address bar');
    }
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
