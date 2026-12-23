// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  if (!App.PLAN || !App.GEOM) {
    document.body.innerHTML =
      '<div style="padding:24px;font-family:sans-serif">Failed to load <code>map_data.js</code>. Make sure it is in the same folder as <code>index.html</code>.</div>';
    return;
  }

  // Register offline PWA Service Worker when served over HTTP(S)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const state = App.state;

  // Load persisted state before initializing map
  App.loadSavedState();
  App.initMap();
  App.initSheetDrag();

  // Mobile Layers Popover
  const layersPopover = document.getElementById('layersPopover');
  const btnMobileLayers = document.getElementById('btnMobileLayers');

  function closeLayersPopover() {
    if (layersPopover) layersPopover.classList.remove('open');
    if (btnMobileLayers) btnMobileLayers.classList.remove('active');
  }

  if (btnMobileLayers && layersPopover) {
    btnMobileLayers.onclick = (e) => {
      e.stopPropagation();
      const isOpen = layersPopover.classList.toggle('open');
      btnMobileLayers.classList.toggle('active', isOpen);
    };

    document.addEventListener('click', (e) => {
      const target = /** @type {Node | null} */ (e.target);
      if (target && !layersPopover.contains(target) && target !== btnMobileLayers) {
        closeLayersPopover();
      }
    });
  }

  // Basemap buttons (desktop + mobile popover)
  document.querySelectorAll('[data-basemap]').forEach((el) => {
    const btn = /** @type {HTMLElement} */ (el);
    btn.onclick = () => {
      const bm = btn.dataset.basemap;
      if (bm === 'ign' || bm === 'sat' || bm === 'topo') {
        if (bm === 'topo' && navigator.onLine === false) {
          App.showToast('OpenTopo requires internet — use IGN Topo or Satellite offline', 4000);
        }
        App.setBasemap(bm);
        App.persistState();
        App.syncToolbarStates();
      }
    };
  });

  async function syncOfflineTileButtonStatus() {
    if (!('caches' in window) || (location.protocol !== 'https:' && location.protocol !== 'http:')) return;
    const btn = /** @type {HTMLButtonElement | null} */ (document.querySelector('[data-action="precacheTiles"]'));
    if (!btn) return;
    try {
      const cache = await caches.open('tignes-tiles-v1');
      const keys = await cache.keys();
      if (keys.length >= 900) {
        btn.textContent = `✓ Offline Map Ready (${keys.length} tiles)`;
        btn.classList.add('active');
      } else if (keys.length > 0) {
        btn.textContent = `⬇ Save Offline Map (${keys.length} cached)`;
      }
    } catch (_) {}
  }

  let precacheRunning = false;

  App.precacheOfflineTiles = async function (btn) {
    if (precacheRunning) return;
    if (!('caches' in window) || (location.protocol !== 'https:' && location.protocol !== 'http:')) {
      App.showToast('Offline download works when opened via HTTPS web link', 3600);
      return;
    }
    precacheRunning = true;
    btn.disabled = true;
    btn.textContent = '⬇ Checking cached tiles...';

    try {
      const resp = await fetch('./tiles_manifest.json');
      if (!resp.ok) throw new Error('Manifest unavailable');
      /** @type {{ ign?: string[]; sat?: string[] }} */
      const manifest = await resp.json();
      const allPaths = [...(manifest.ign || []), ...(manifest.sat || [])];
      if (!allPaths.length) {
        App.showToast('No static tiles found to cache');
        return;
      }

      const cache = await caches.open('tignes-tiles-v1');
      /** @type {string[]} */
      const missing = [];
      for (const relPath of allPaths) {
        const hit = await cache.match('./' + relPath);
        if (!hit) missing.push('./' + relPath);
      }

      if (!missing.length) {
        btn.textContent = `✓ Offline Map Ready (${allPaths.length} tiles)`;
        btn.classList.add('active');
        App.showToast(`All ${allPaths.length} offline map tiles are already saved!`);
        return;
      }

      let done = allPaths.length - missing.length;
      let failed = 0;
      const batchSize = 12;
      for (let i = 0; i < missing.length; i += batchSize) {
        const chunk = missing.slice(i, i + batchSize);
        await Promise.all(
          chunk.map(async (url) => {
            try {
              const r = await fetch(url);
              if (r.ok) {
                await cache.put(url, r);
                done++;
              } else {
                failed++;
              }
            } catch (_) {
              failed++;
            }
          })
        );
        const pct = Math.round((done / allPaths.length) * 100);
        btn.textContent = `⬇ Saving... ${pct}% (${done}/${allPaths.length})`;
      }

      if (failed === 0) {
        btn.textContent = `✓ Offline Map Ready (${allPaths.length} tiles)`;
        btn.classList.add('active');
        App.showToast(`Saved all ${allPaths.length} map tiles for offline use!`, 4000);
      } else {
        btn.textContent = `⬇ Resume Offline Save (${done}/${allPaths.length})`;
        App.showToast(`Saved ${done}/${allPaths.length} tiles (${failed} failed — retry on Wi-Fi)`, 4200);
      }
    } catch (_) {
      btn.textContent = '⬇ Save Offline Map (IGN + Sat)';
      App.showToast('Offline download failed — check internet connection', 3600);
    } finally {
      btn.disabled = false;
      precacheRunning = false;
    }
  };

  function stepPrev() {
    App.stopPlay();
    if (!state.resolvedSteps.length) return;
    state.activeDescentId = -1;
    state.stepIndex = state.stepIndex <= 0 ? state.resolvedSteps.length - 1 : state.stepIndex - 1;
    App.highlightCurrentStep(true, true);
    App.updatePlaybackUI();
  }

  function stepNext() {
    App.stopPlay();
    if (!state.resolvedSteps.length) return;
    state.activeDescentId = -1;
    state.stepIndex = (state.stepIndex + 1) % state.resolvedSteps.length;
    App.highlightCurrentStep(true, true);
    App.updatePlaybackUI();
  }

  function stepPlayToggle() {
    if (state.playTimer !== null) {
      App.stopPlay();
      return;
    }
    if (!state.resolvedSteps.length) return;
    state.activeDescentId = -1;
    if (App.isMobile()) App.setMobileSheet('peek');
    if (state.stepIndex >= state.resolvedSteps.length - 1) {
      state.stepIndex = -1;
    }
    const advance = () => {
      state.stepIndex += 1;
      App.highlightCurrentStep(true, true);
      if (state.stepIndex >= state.resolvedSteps.length - 1) {
        App.stopPlay();
        return;
      }
      App.updatePlaybackUI();
    };
    advance();
    if (state.stepIndex < state.resolvedSteps.length - 1) {
      state.playTimer = setInterval(advance, 1400);
      App.updatePlaybackUI();
    }
  }

  // Shared action buttons
  document.querySelectorAll('[data-action]').forEach((el) => {
    const btn = /** @type {HTMLElement} */ (el);
    btn.onclick = () => {
      const act = btn.dataset.action;
      if (act === 'toggleBg') {
        state.showBg = !state.showBg;
        App.persistState();
        App.syncToolbarStates();
        App.buildBackgroundLayer();
      } else if (act === 'toggleGhosts') {
        state.showGhosts = !state.showGhosts;
        App.persistState();
        App.syncToolbarStates();
        App.renderMap(false);
      } else if (act === 'toggleScenic') {
        state.showScenic = !state.showScenic;
        App.persistState();
        App.syncToolbarStates();
        App.renderScenicMarkers();
      } else if (act === 'fitDay') {
        App.renderMap(true);
      } else if (act === 'toggleGps') {
        App.toggleGps();
      } else if (act === 'recenterGps') {
        App.recenterOnGps();
      } else if (act === 'sharePlan') {
        App.shareCurrentPlan();
        closeLayersPopover();
      } else if (act === 'precacheTiles') {
        App.precacheOfflineTiles(/** @type {HTMLButtonElement} */ (btn));
      } else if (act === 'stepPrev') {
        stepPrev();
      } else if (act === 'stepNext') {
        stepNext();
      } else if (act === 'stepPlay') {
        stepPlayToggle();
      }
    };
  });

  // Desktop keyboard shortcuts: Left/Right step, Space play/pause, "/" search, Esc clear/close
  document.addEventListener('keydown', (e) => {
    const active = /** @type {HTMLElement | null} */ (document.activeElement);
    const inInput = !!active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT');

    if (e.key === 'Escape') {
      App.closeSearch();
      closeLayersPopover();
      if (inInput && active) {
        active.blur();
        return;
      }
      if (state.stepIndex >= 0 || state.activeDescentId >= 0 || state.focusedResortPisteId) {
        App.stopPlay();
        state.stepIndex = -1;
        state.activeDescentId = -1;
        state.focusedResortPisteId = null;
        App.highlightCurrentStep(false);
        App.updatePlaybackUI();
      }
      return;
    }

    if (inInput || e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === '/' && !App.isMobile()) {
      const deskSearch = /** @type {HTMLInputElement | null} */ (document.getElementById('desktopSearchInput'));
      if (deskSearch) {
        e.preventDefault();
        if (!state.showLeftPanel) {
          const toggleLeft = document.getElementById('btnToggleLeft');
          if (toggleLeft) toggleLeft.click();
        }
        deskSearch.focus();
      }
    } else if (e.key === 'ArrowLeft' && state.activeView !== 'all' && state.activeView !== 'full') {
      e.preventDefault();
      stepPrev();
    } else if (e.key === 'ArrowRight' && state.activeView !== 'all' && state.activeView !== 'full') {
      e.preventDefault();
      stepNext();
    } else if (e.key === ' ' && state.activeView !== 'all' && state.activeView !== 'full') {
      e.preventDefault();
      stepPlayToggle();
    }
  });

  // Mobile sheet tabs
  document.querySelectorAll('[data-sheet-tab]').forEach((el) => {
    const btn = /** @type {HTMLElement} */ (el);
    btn.onclick = () => {
      const tab = btn.dataset.sheetTab;
      if (tab === 'options' || tab === 'route') App.openSheetTab(tab);
    };
  });

  // Desktop sidebar collapse arrows (zero map jump, persisted in localStorage)
  const btnToggleLeft = document.getElementById('btnToggleLeft');
  if (btnToggleLeft) {
    btnToggleLeft.onclick = () => {
      state.showLeftPanel = !state.showLeftPanel;
      App.syncSidebarDom();
      App.persistState();
    };
  }

  const btnToggleRight = document.getElementById('btnToggleRight');
  if (btnToggleRight) {
    btnToggleRight.onclick = () => {
      state.showRightPanel = !state.showRightPanel;
      App.syncSidebarDom();
      App.persistState();
    };
  }

  // Live URL hash updates (e.g., pasting a friend's shared link into an open tab)
  window.addEventListener('hashchange', () => {
    const prevView = state.activeView;
    if (App.applyHashState()) {
      App.stopPlay();
      state.stepIndex = -1;
      state.activeDescentId = -1;
      state.focusedResortPisteId = null;
      if (prevView === 'full' || state.activeView === 'full') {
        App.buildBackgroundLayer();
      }
      App.syncToolbarStates();
      App.setMobileSheet(state.mobileSheet);
      App.renderTabs();
      App.renderPanels();
      App.renderMap(true);
    }
  });

  // Sync rendered panels, tabs, and map tooltips cleanly when crossing mobile/desktop breakpoint
  if (window.matchMedia) {
    const mq = window.matchMedia('(min-width: 961px)');
    const onBreakpointChange = () => {
      App.closeSearch();
      closeLayersPopover();
      App.syncSidebarDom();
      App.renderTabs();
      App.renderPanels();
      App.buildBackgroundLayer();
      App.renderMap(false);
    };
    if (mq.addEventListener) mq.addEventListener('change', onBreakpointChange);
  }

  // Boot UI & Map
  App.initSearch();
  App.syncSidebarDom();
  App.syncToolbarStates();
  syncOfflineTileButtonStatus();
  App.buildBackgroundLayer();
  App.buildHubMarkers();
  App.renderTabs();
  App.renderPanels();
  App.setMobileSheet('peek');
  App.renderMap(true);
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
