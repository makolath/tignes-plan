// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  /** @type {SearchFeature[]} */
  let searchIndex = [];

  /** @param {string} s */
  function normalizeQuery(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/œ/gi, 'oe')
      .toLowerCase()
      .trim();
  }

  function buildSearchIndex() {
    if (!App.PLAN || !App.GEOM) return [];

    /** @type {Map<string, Set<string>>} */
    const daysByKey = new Map();
    /** @type {Map<string, SearchFeature>} */
    const byKey = new Map();

    // 1. Index all pistes & lifts that appear anywhere in the 6-day plan
    App.PLAN.days.forEach((day) => {
      const segIds = new Set();
      Object.values(day.routedCombos || {}).forEach((ids) => {
        ids.forEach((sid) => segIds.add(sid));
      });
      segIds.forEach((sid) => {
        const seg = App.PLAN && App.PLAN.routedSegments[sid];
        if (!seg) return;
        seg.steps.forEach((st) => {
          if (st.kind === 'shuttle' || !st.name || st.name.startsWith('Link ')) return;
          const kind = st.kind === 'piste' ? 'piste' : 'lift';
          const k = `${kind}|${normalizeQuery(st.name)}`;
          let dset = daysByKey.get(k);
          if (!dset) {
            dset = new Set();
            daysByKey.set(k, dset);
          }
          dset.add(day.id);
          if (!byKey.has(k) && st.coords && st.coords.length >= 2) {
            byKey.set(k, {
              name: st.name,
              kind,
              subtitle: kind === 'piste' ? `${st.type} piste` : `${st.type} lift`,
              badgeClass: `type-${st.type}`,
              badgeLabel: st.type,
              isDrag: false,
              dayIds: [],
              coords: st.coords,
            });
          }
        });
      });
    });

    // 2. Merge all named OSM background pistes (including off-route runs)
    /** @type {Record<string, { label: string; cls: string }>} */
    const diffInfo = {
      novice: { label: 'green', cls: 'type-green' },
      easy: { label: 'blue', cls: 'type-blue' },
      intermediate: { label: 'red', cls: 'type-red' },
      advanced: { label: 'black', cls: 'type-black' },
      expert: { label: 'black', cls: 'type-black' },
    };

    App.GEOM.background.pistes.forEach((p) => {
      if (!p.name || !p.geom || p.geom.length < 2) return;
      const k = `piste|${normalizeQuery(p.name)}`;
      const di = diffInfo[p.diff] || { label: p.diff || 'piste', cls: 'type-blue' };
      const existing = byKey.get(k);
      if (!existing) {
        byKey.set(k, {
          name: p.name,
          kind: 'piste',
          subtitle: `${di.label.charAt(0).toUpperCase() + di.label.slice(1)} piste`,
          badgeClass: di.cls,
          badgeLabel: di.label,
          isDrag: false,
          dayIds: [],
          coords: p.geom,
        });
      } else if (p.geom.length > existing.coords.length) {
        existing.coords = p.geom;
      }
    });

    // 3. Merge all named OSM background lifts (including drag lifts with warning)
    App.GEOM.background.lifts.forEach((l) => {
      if (!l.name || !l.geom || l.geom.length < 2) return;
      const cleanName = l.name.replace(/^(TSD6|TCD10|TCD8|TSF3|TS)\s+/i, '').trim() || l.name;
      const k = `lift|${normalizeQuery(cleanName)}`;
      const rawKind = String(l.kind || 'lift').toLowerCase();
      const isDrag = App.DRAG_LIFT_KINDS.has(rawKind);
      const prettyKind = rawKind.replace(/_/g, ' ');
      const badgeClass = isDrag
        ? 'type-drag'
        : rawKind === 'gondola' || rawKind === 'cable_car' || rawKind === 'funicular'
          ? 'type-gondola'
          : 'type-chairlift';
      const existing = byKey.get(k);
      if (!existing) {
        byKey.set(k, {
          name: cleanName,
          kind: 'lift',
          subtitle: isDrag ? `Drag lift (${prettyKind})` : `${prettyKind}`,
          badgeClass,
          badgeLabel: isDrag ? '⚠ drag' : prettyKind,
          isDrag,
          dayIds: [],
          coords: l.geom,
        });
      } else if (l.geom.length > existing.coords.length) {
        existing.coords = l.geom;
      }
    });

    // 4. Index curated mountain food stops
    App.PLAN.days.forEach((day) => {
      (day.foodStops || []).forEach((stop) => {
        const k = `food|${normalizeQuery(stop.name)}`;
        if (!byKey.has(k)) {
          byKey.set(k, {
            name: stop.name,
            kind: 'food',
            subtitle: `${stop.elevation}m · ${stop.vibe}`,
            badgeClass: 'type-food',
            badgeLabel: '🍴 food',
            isDrag: false,
            dayIds: [day.id],
            coords: [stop.coord],
            foodStopId: stop.id,
          });
        }
        let dset = daysByKey.get(k);
        if (!dset) {
          dset = new Set();
          daysByKey.set(k, dset);
        }
        dset.add(day.id);
      });
    });

    // 5. Index iconic scenic photo spots
    (App.PLAN.scenicSpots || []).forEach((spot) => {
      const k = `scenic|${normalizeQuery(spot.name)}`;
      if (!byKey.has(k)) {
        byKey.set(k, {
          name: spot.name,
          kind: 'scenic',
          subtitle: `${spot.elevation}m · ${spot.category}`,
          badgeClass: 'type-scenic',
          badgeLabel: '📷 photo',
          isDrag: false,
          dayIds: [...spot.dayIds],
          coords: [spot.coord],
          scenicSpotId: spot.id,
        });
      }
      let dset = daysByKey.get(k);
      if (!dset) {
        dset = new Set();
        daysByKey.set(k, dset);
      }
      spot.dayIds.forEach((did) => dset.add(did));
    });

    // Attach sorted dayIds
    const out = Array.from(byKey.entries()).map(([k, feat]) => {
      const dset = daysByKey.get(k);
      feat.dayIds = dset ? Array.from(dset).sort() : [];
      return feat;
    });
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }

  /**
   * @param {string} query
   * @returns {SearchFeature[]}
   */
  function runSearch(query) {
    const q = normalizeQuery(query);
    if (!q) return [];
    /** @type {{ feat: SearchFeature; score: number }[]} */
    const scored = [];
    for (const feat of searchIndex) {
      const normName = normalizeQuery(feat.name);
      const idx = normName.indexOf(q);
      if (idx === -1) continue;
      let score = idx === 0 ? 0 : 10 + idx;
      if (feat.dayIds.length > 0) score -= 5;
      if (feat.isDrag) score += 3;
      scored.push({ feat, score });
    }
    scored.sort((a, b) => a.score - b.score || a.feat.name.localeCompare(b.feat.name));
    return scored.slice(0, 12).map((s) => s.feat);
  }

  /**
   * @param {HTMLElement | null} resultsEl
   * @param {string} query
   * @param {() => void} onSelectDone
   */
  function renderResults(resultsEl, query, onSelectDone) {
    if (!resultsEl) return;
    const trimmed = query.trim();
    if (!trimmed) {
      resultsEl.innerHTML = '';
      resultsEl.classList.remove('open');
      return;
    }

    const esc = App.escapeHtml;
    const matches = runSearch(trimmed);
    resultsEl.innerHTML = '';

    if (!matches.length) {
      resultsEl.innerHTML = '<div class="search-empty">No matching pistes or lifts found</div>';
      resultsEl.classList.add('open');
      return;
    }

    matches.forEach((feat) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'search-item';
      const dayChips = feat.dayIds.length
        ? `<span class="search-days">${feat.dayIds.map((d) => `D${d.replace(/^day/, '')}`).join(' · ')}</span>`
        : '<span class="search-days off-route">Resort</span>';
      row.innerHTML = `
        <span class="search-item-main">
          <span class="search-item-name">${esc(feat.name)}</span>
          ${dayChips}
        </span>
        <span class="step-type ${esc(feat.badgeClass)}">${esc(feat.badgeLabel)}</span>
      `;
      row.onclick = () => {
        onSelectDone();
        if (App.isMobile()) App.setMobileSheet('peek');
        App.focusSearchFeature(feat);
      };
      resultsEl.appendChild(row);
    });
    resultsEl.classList.add('open');
  }

  App.closeSearch = function () {
    const mobileBox = document.getElementById('mobileSearchBox');
    const mobileBtn = document.getElementById('btnMobileSearch');
    const mobileInput = /** @type {HTMLInputElement | null} */ (document.getElementById('mobileSearchInput'));
    const mobileResults = document.getElementById('mobileSearchResults');
    const desktopResults = document.getElementById('desktopSearchResults');

    if (mobileBox) mobileBox.classList.remove('open');
    if (mobileBtn) mobileBtn.classList.remove('hidden');
    if (mobileInput) mobileInput.value = '';
    if (mobileResults) {
      mobileResults.innerHTML = '';
      mobileResults.classList.remove('open');
    }
    if (desktopResults) {
      desktopResults.innerHTML = '';
      desktopResults.classList.remove('open');
    }
  };

  App.initSearch = function () {
    searchIndex = buildSearchIndex();

    const mobileBtn = document.getElementById('btnMobileSearch');
    const mobileBox = document.getElementById('mobileSearchBox');
    const mobileInput = /** @type {HTMLInputElement | null} */ (document.getElementById('mobileSearchInput'));
    const mobileClose = document.getElementById('btnMobileSearchClose');
    const mobileResults = document.getElementById('mobileSearchResults');

    if (mobileBtn && mobileBox && mobileInput) {
      mobileBtn.onclick = (e) => {
        e.stopPropagation();
        mobileBox.classList.add('open');
        mobileBtn.classList.add('hidden');
        mobileInput.focus();
      };
      if (mobileClose) {
        mobileClose.onclick = (e) => {
          e.stopPropagation();
          App.closeSearch();
        };
      }
      mobileInput.addEventListener('input', () => {
        renderResults(mobileResults, mobileInput.value, () => App.closeSearch());
      });
      mobileInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const first = mobileResults ? /** @type {HTMLButtonElement | null} */ (mobileResults.querySelector('.search-item')) : null;
          if (first) first.click();
        }
      });
    }

    const desktopInput = /** @type {HTMLInputElement | null} */ (document.getElementById('desktopSearchInput'));
    const desktopClear = document.getElementById('btnDesktopSearchClear');
    const desktopResults = document.getElementById('desktopSearchResults');

    if (desktopInput && desktopResults) {
      const syncDesktopClear = () => {
        if (desktopClear) desktopClear.classList.toggle('hidden', !desktopInput.value.trim());
      };
      desktopInput.addEventListener('input', () => {
        syncDesktopClear();
        renderResults(desktopResults, desktopInput.value, () => {
          desktopResults.classList.remove('open');
          desktopInput.blur();
        });
      });
      desktopInput.addEventListener('focus', () => {
        if (desktopInput.value.trim()) {
          renderResults(desktopResults, desktopInput.value, () => {
            desktopResults.classList.remove('open');
            desktopInput.blur();
          });
        }
      });
      desktopInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const first = /** @type {HTMLButtonElement | null} */ (desktopResults.querySelector('.search-item'));
          if (first) first.click();
        }
      });
      if (desktopClear) {
        desktopClear.onclick = () => {
          desktopInput.value = '';
          syncDesktopClear();
          desktopResults.innerHTML = '';
          desktopResults.classList.remove('open');
          desktopInput.focus();
        };
      }
    }

    // Close search dropdowns when clicking outside
    document.addEventListener('click', (e) => {
      const target = /** @type {Node | null} */ (e.target);
      if (!target) return;
      if (mobileBox && mobileBox.classList.contains('open') && !mobileBox.contains(target) && target !== mobileBtn) {
        App.closeSearch();
      }
      const desktopWrap = document.getElementById('desktopSearchWrap');
      if (desktopResults && desktopWrap && !desktopWrap.contains(target)) {
        desktopResults.classList.remove('open');
      }
    });
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
