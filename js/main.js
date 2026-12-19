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
    layersPopover.classList.remove('open');
    btnMobileLayers.classList.remove('active');
  }

  btnMobileLayers.onclick = (e) => {
    e.stopPropagation();
    const isOpen = layersPopover.classList.toggle('open');
    btnMobileLayers.classList.toggle('active', isOpen);
  };

  document.addEventListener('click', (e) => {
    if (!layersPopover.contains(e.target) && e.target !== btnMobileLayers) {
      closeLayersPopover();
    }
  });

  // Basemap buttons (desktop + mobile popover)
  document.querySelectorAll('[data-basemap]').forEach((btn) => {
    btn.onclick = () => {
      App.setBasemap(btn.dataset.basemap);
      App.persistState();
      App.syncToolbarStates();
    };
  });

  // Shared action buttons
  document.querySelectorAll('[data-action]').forEach((btn) => {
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
      } else if (act === 'fitDay') {
        App.renderMap(true);
      } else if (act === 'toggleGps') {
        App.toggleGps();
      } else if (act === 'recenterGps') {
        App.recenterOnGps();
      } else if (act === 'sharePlan') {
        App.shareCurrentPlan();
        closeLayersPopover();
      } else if (act === 'stepPrev') {
        App.stopPlay();
        if (!state.resolvedSteps.length) return;
        state.stepIndex = state.stepIndex <= 0 ? state.resolvedSteps.length - 1 : state.stepIndex - 1;
        App.highlightCurrentStep(true);
        App.updatePlaybackUI();
      } else if (act === 'stepNext') {
        App.stopPlay();
        if (!state.resolvedSteps.length) return;
        state.stepIndex = (state.stepIndex + 1) % state.resolvedSteps.length;
        App.highlightCurrentStep(true);
        App.updatePlaybackUI();
      } else if (act === 'stepPlay') {
        if (state.playTimer) {
          App.stopPlay();
          return;
        }
        if (!state.resolvedSteps.length) return;
        if (App.isMobile()) App.setMobileSheet('peek');
        const advance = () => {
          state.stepIndex = (state.stepIndex + 1) % state.resolvedSteps.length;
          App.highlightCurrentStep(true);
          App.updatePlaybackUI();
        };
        advance();
        state.playTimer = setInterval(advance, 1400);
        App.updatePlaybackUI();
      }
    };
  });

  // Mobile sheet tabs
  document.querySelectorAll('[data-sheet-tab]').forEach((btn) => {
    btn.onclick = () => App.openSheetTab(btn.dataset.sheetTab);
  });

  // Desktop sidebar collapse arrows (zero map jump)
  document.getElementById('btnToggleLeft').onclick = (e) => {
    state.showLeftPanel = !state.showLeftPanel;
    document.getElementById('leftPanel').classList.toggle('collapsed', !state.showLeftPanel);
    document.getElementById('appRoot').classList.toggle('left-collapsed', !state.showLeftPanel);
    e.currentTarget.innerHTML = state.showLeftPanel ? '&#9664;' : '&#9654;';
    e.currentTarget.title = state.showLeftPanel
      ? 'Hide Days & Alternatives sidebar'
      : 'Show Days & Alternatives sidebar';
  };

  document.getElementById('btnToggleRight').onclick = (e) => {
    state.showRightPanel = !state.showRightPanel;
    document.getElementById('rightPanel').classList.toggle('collapsed', !state.showRightPanel);
    document.getElementById('appRoot').classList.toggle('right-collapsed', !state.showRightPanel);
    e.currentTarget.innerHTML = state.showRightPanel ? '&#9654;' : '&#9664;';
    e.currentTarget.title = state.showRightPanel
      ? 'Hide Route List sidebar'
      : 'Show Route List sidebar';
  };

  // Boot UI & Map
  App.syncToolbarStates();
  App.buildBackgroundLayer();
  App.buildHubMarkers();
  App.renderTabs();
  App.renderPanels();
  App.setMobileSheet('peek');
  App.renderMap(true);
})(window.TignesApp = window.TignesApp || {});
