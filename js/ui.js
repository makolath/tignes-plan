// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  App.syncToolbarStates = function () {
    const state = App.state;
    document.querySelectorAll('[data-basemap]').forEach((el) => {
      const b = /** @type {HTMLElement} */ (el);
      b.classList.toggle('active', b.dataset.basemap === state.basemap);
    });
    const isFull = state.activeView === 'full';
    const isAll = state.activeView === 'all';
    document.querySelectorAll('[data-action="toggleBg"]').forEach((el) => {
      const b = /** @type {HTMLButtonElement} */ (el);
      b.classList.toggle('active', !isFull && state.showBg);
      b.disabled = isFull;
    });
    document.querySelectorAll('[data-action="toggleGhosts"]').forEach((el) => {
      const b = /** @type {HTMLButtonElement} */ (el);
      const disabled = isFull || isAll;
      b.classList.toggle('active', !disabled && state.showGhosts);
      b.disabled = disabled;
    });
    document.querySelectorAll('[data-action="toggleScenic"]').forEach((b) => {
      b.classList.toggle('active', state.showScenic);
    });
    const gpsActive = state.gpsWatchId !== null;
    document.querySelectorAll('[data-action="toggleGps"]').forEach((b) => {
      b.classList.toggle('gps-active', gpsActive);
    });
    const deskGps = document.getElementById('desktopGpsBtn');
    if (deskGps) deskGps.textContent = gpsActive ? '📍 GPS On' : '📍 GPS';
    document.querySelectorAll('[data-action="recenterGps"]').forEach((b) => {
      b.classList.toggle('hidden', !gpsActive || !state.lastGpsLatLng);
    });
  };

  App.updatePlaybackUI = function () {
    const state = App.state;
    const bar = document.getElementById('playbackBar');
    const status = document.getElementById('pbStatus');
    const deskPlay = document.getElementById('desktopPlayBtn');
    const mobileMini = document.getElementById('mobileStepMini');
    const mobilePlay = mobileMini ? mobileMini.querySelector('[data-action="stepPlay"]') : null;
    const mobileModeBtn = document.getElementById('mobileStepModeBtn');

    document.querySelectorAll('[data-step-mode]').forEach((el) => {
      const b = /** @type {HTMLElement} */ (el);
      const isAct = b.dataset.stepMode === state.stepMode;
      b.classList.toggle('active', isAct);
      b.setAttribute('aria-pressed', String(isAct));
    });
    if (mobileModeBtn) {
      mobileModeBtn.textContent = state.stepMode === 'runs' ? 'Runs' : 'Steps';
      mobileModeBtn.classList.toggle('is-steps', state.stepMode === 'steps');
    }

    if (state.activeView === 'all' || state.activeView === 'full') {
      if (bar) bar.style.display = 'none';
      if (status) status.style.display = 'none';
      if (mobileMini) mobileMini.classList.add('hidden');
      return;
    }
    if (bar) bar.style.display = 'flex';
    if (status) status.style.display = 'block';
    if (mobileMini) mobileMini.classList.remove('hidden');
    if (deskPlay) deskPlay.textContent = state.playTimer ? '⏸ Pause' : '▶ Play';
    if (mobilePlay) mobilePlay.textContent = state.playTimer ? '⏸' : '▶';

    if (status) {
      if (state.activeDescentId >= 0 && state.activeDescentId < state.resolvedDescents.length) {
        const d = state.resolvedDescents[state.activeDescentId];
        const fi = state.resolvedFlow.findIndex(
          (f) => f.kind === 'descent' && f.descentId === state.activeDescentId
        );
        const prefix = fi >= 0 ? `${fi + 1}/${state.resolvedFlow.length} · ` : '';
        status.textContent = `${prefix}⛷ ${d.fromLabel} → ${d.toLabel}`;
      } else if (state.stepIndex >= 0 && state.stepIndex < state.resolvedSteps.length) {
        const st = state.resolvedSteps[state.stepIndex];
        if (state.stepMode === 'runs' && st.kind !== 'piste') {
          const fi = state.resolvedFlow.findIndex(
            (f) => f.kind === 'step' && f.stepIndex === state.stepIndex
          );
          const prefix = fi >= 0 ? `${fi + 1}/${state.resolvedFlow.length} · ` : '';
          status.textContent = `${prefix}🚠 ${st.name}`;
        } else {
          status.textContent = `#${state.stepIndex + 1}/${state.resolvedSteps.length}: ${st.name}`;
        }
      } else if (state.stepMode === 'runs') {
        status.textContent = `${state.resolvedFlow.length} runs/lifts · Click route or Play`;
      } else {
        status.textContent = `${state.resolvedSteps.length} steps · Click route or Play`;
      }
    }
  };

  App.stopPlay = function () {
    const state = App.state;
    if (state.playTimer !== null) {
      clearInterval(state.playTimer);
      state.playTimer = null;
      App.updatePlaybackUI();
    }
  };

  App.syncSidebarDom = function () {
    const state = App.state;
    const btnToggleLeft = document.getElementById('btnToggleLeft');
    const leftPanel = document.getElementById('leftPanel');
    const btnToggleRight = document.getElementById('btnToggleRight');
    const rightPanel = document.getElementById('rightPanel');
    const appRoot = document.getElementById('appRoot');

    if (leftPanel && appRoot && btnToggleLeft) {
      leftPanel.classList.toggle('collapsed', !state.showLeftPanel);
      appRoot.classList.toggle('left-collapsed', !state.showLeftPanel);
      btnToggleLeft.innerHTML = state.showLeftPanel ? '&#9664;' : '&#9654;';
      btnToggleLeft.setAttribute('aria-expanded', String(state.showLeftPanel));
      btnToggleLeft.title = state.showLeftPanel
        ? 'Hide Days & Alternatives sidebar'
        : 'Show Days & Alternatives sidebar';
    }
    if (rightPanel && appRoot && btnToggleRight) {
      rightPanel.classList.toggle('collapsed', !state.showRightPanel);
      appRoot.classList.toggle('right-collapsed', !state.showRightPanel);
      btnToggleRight.innerHTML = state.showRightPanel ? '&#9654;' : '&#9664;';
      btnToggleRight.setAttribute('aria-expanded', String(state.showRightPanel));
      btnToggleRight.title = state.showRightPanel
        ? 'Hide Route List sidebar'
        : 'Show Route List sidebar';
    }
    if (App.syncPopupPadding) App.syncPopupPadding();
  };

  // Mobile Bottom Sheet
  App.setMobileSheet = function (mode) {
    const state = App.state;
    state.mobileSheet = mode;
    const root = document.getElementById('appRoot');
    if (root) root.dataset.sheet = mode;
    const optBtn = document.getElementById('btnSheetOptions');
    const routeBtn = document.getElementById('btnSheetRoute');
    const optLabel =
      state.activeView === 'full' ? 'Resort Info' : state.activeView === 'all' ? 'Overview' : 'Options';
    const routeLabel =
      state.activeView === 'full' ? 'All Pistes' : state.activeView === 'all' ? '5+1 Days' : 'Route List';
    if (optBtn) {
      const isActive = state.mobileSheetTab === 'options';
      optBtn.textContent = optLabel;
      optBtn.classList.toggle('active', isActive);
      optBtn.setAttribute('aria-pressed', String(isActive));
    }
    if (routeBtn) {
      const isActive = state.mobileSheetTab === 'route';
      routeBtn.textContent = routeLabel;
      routeBtn.classList.toggle('active', isActive);
      routeBtn.setAttribute('aria-pressed', String(isActive));
    }
    if (App.syncPopupPadding) App.syncPopupPadding();
  };

  App.openSheetTab = function (tab) {
    const state = App.state;
    if (state.mobileSheet !== 'peek' && state.mobileSheetTab === tab) {
      App.setMobileSheet('peek');
      return;
    }
    state.mobileSheetTab = tab;
    App.renderMobileSheetBody();
    App.setMobileSheet('half');
  };

  App.initSheetDrag = function () {
    const zone = document.getElementById('sheetHandleZone');
    if (!zone) return;
    /** @type {number | null} */
    let startY = null;
    let moved = false;

    zone.addEventListener(
      'touchstart',
      (e) => {
        const target = /** @type {HTMLElement | null} */ (e.target);
        if (target && target.closest('button')) return;
        startY = e.touches[0].clientY;
        moved = false;
      },
      { passive: true }
    );

    zone.addEventListener(
      'touchmove',
      (e) => {
        if (startY === null) return;
        if (Math.abs(e.touches[0].clientY - startY) > 22) moved = true;
      },
      { passive: true }
    );

    zone.addEventListener(
      'touchend',
      (e) => {
        if (startY === null) return;
        const dy = e.changedTouches[0].clientY - startY;
        startY = null;
        const cur = App.state.mobileSheet;
        if (!moved) {
          const next = cur === 'peek' ? 'half' : cur === 'half' ? 'full' : 'peek';
          App.setMobileSheet(next);
          return;
        }
        if (dy < -30) {
          App.setMobileSheet(cur === 'peek' ? 'half' : 'full');
        } else if (dy > 30) {
          App.setMobileSheet(cur === 'full' ? 'half' : 'peek');
        }
      },
      { passive: true }
    );
  };

  /** @param {HTMLElement | null} container */
  function buildDayTabsInto(container) {
    if (!container || !App.PLAN) return;
    container.innerHTML = '';
    App.PLAN.days.forEach((d) => {
      const btn = document.createElement('button');
      const isActive = App.state.activeView === d.id;
      btn.className = `day-tab ${isActive ? 'active' : ''}`;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.textContent = `D${d.dayNumber}`;
      btn.title = `Day ${d.dayNumber}: ${d.title}`;
      btn.onclick = () => App.selectView(d.id);
      container.appendChild(btn);
    });
    const allBtn = document.createElement('button');
    const isAll = App.state.activeView === 'all';
    allBtn.className = `day-tab ${isAll ? 'active' : ''}`;
    allBtn.setAttribute('aria-pressed', String(isAll));
    allBtn.textContent = 'All';
    allBtn.title = 'Overlay all 5 planned days';
    allBtn.onclick = () => App.selectView('all');
    container.appendChild(allBtn);

    const fullBtn = document.createElement('button');
    const isFull = App.state.activeView === 'full';
    fullBtn.className = `day-tab ${isFull ? 'active' : ''}`;
    fullBtn.setAttribute('aria-pressed', String(isFull));
    fullBtn.textContent = 'Full';
    fullBtn.title = 'Full Resort Map, Info & Alphabetical Piste List';
    fullBtn.onclick = () => App.selectView('full');
    container.appendChild(fullBtn);
  }

  App.renderTabs = function () {
    if (App.isMobile()) {
      buildDayTabsInto(document.getElementById('mobileDayTabs'));
    } else {
      buildDayTabsInto(document.getElementById('desktopDayTabs'));
    }
  };

  /** @param {HTMLElement | null} container */
  function buildOptionsInto(container) {
    if (!container || !App.PLAN) return;
    const state = App.state;
    const esc = App.escapeHtml;
    container.innerHTML = '';

    if (state.activeView === 'full') {
      const allPistes = App.getFullResortPistes();
      const liftCount = App.GEOM && App.GEOM.background ? App.GEOM.background.lifts.length : 75;
      const foodCount = App.PLAN.days.reduce((acc, d) => acc + (d.foodStops ? d.foodStops.length : 0), 0);
      const scenicCount = (App.PLAN.scenicSpots || []).length;
      const sectors = [
        { name: 'Tignes Le Lac (Base)', elev: '2,100m', note: 'Home base · Palafour, Toviere & Almes', coord: [45.4689, 6.9067], zoom: 14 },
        { name: 'Val Claret & Grande Motte', elev: '2,100 – 3,456m', note: 'Glacier summit, Funiculaire & Double M', coord: [45.436, 6.890], zoom: 13 },
        { name: 'Tignes 1800 & Les Brevieres', elev: '1,550 – 1,800m', note: 'Tree-lined runs, La Sache & Tignes Dam', coord: [45.498, 6.918], zoom: 14 },
        { name: 'La Daille & Bellevarde', elev: '1,785 – 2,827m', note: 'Funival, Olympic Face, Grand Pre & Folie Douce', coord: [45.445, 6.952], zoom: 14 },
        { name: "Val d'Isere & Solaise Bowl", elev: '1,850 – 2,903m', note: 'Solaise plateau, Arcelle, Cugnai & Lac Ouillette', coord: [45.431, 6.994], zoom: 14 },
        { name: 'Le Fornet & Pisaillas Glacier', elev: '1,930 – 3,189m', note: 'Far east glacier, Mangard & Leissieres lift', coord: [45.435, 7.032], zoom: 13 },
      ];

      container.innerHTML = `
        <h2 class="day-title">Tignes – Val d'Isère</h2>
        <p class="day-subtitle">Combined French Alps ski domain (formerly Espace Killy) spanning two high-altitude valleys and two glaciers.</p>
        <div class="meta-pills">
          <span class="meta-pill">⛰ 1,550m – 3,456m</span>
          <span class="meta-pill">📏 300 km pistes</span>
          <span class="meta-pill">🧊 2 Glaciers</span>
          <span class="meta-pill">↓ 1,906m max drop</span>
        </div>
        <div class="resort-info-card">
          <div class="resort-info-title">Domain Highlights</div>
          <ul class="resort-info-list">
            <li><strong>High &amp; snow-sure:</strong> Over 60% of the ski area sits above 2,200m, linking Grande Motte (3,456m) and Pisaillas (3,189m).</li>
            <li><strong>On this map:</strong> ${allPistes.length} named pistes, ${liftCount} lifts (drag lifts flagged amber), ${foodCount} mountain restaurants (🍴), and ${scenicCount} iconic photo spots (📷).</li>
            <li><strong>Lift hours (January):</strong> ~09:00–16:30. Start crossing back between Val d'Isère and Tignes by ~15:15–15:30 to comfortably make Tommeuses / Tovière / Borsat.</li>
            <li><strong>Free shuttles:</strong> Frequent free buses link Tignes Le Lac ↔ Val Claret ↔ Lavachet ↔ Tignes 1800, plus Val d'Isère village ↔ La Daille ↔ Le Fornet.</li>
            <li><strong>Emergency:</strong> Dial <strong>112</strong> anywhere on the mountain.</li>
          </ul>
        </div>
        <div class="section-title"><span>Jump to Resort Sector</span></div>
        <div class="sector-grid" data-sector-grid="1"></div>
      `;

      const grid = container.querySelector('[data-sector-grid]');
      if (grid) {
        sectors.forEach((sec) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sector-btn';
          btn.innerHTML = `
            <span class="sector-btn-top">
              <span class="sector-btn-name">${esc(sec.name)}</span>
              <span class="sector-btn-elev">${esc(sec.elev)}</span>
            </span>
            <span class="sector-btn-note">${esc(sec.note)}</span>
          `;
          btn.onclick = () => {
            if (App.isMobile()) App.setMobileSheet('peek');
            App.map.setView(/** @type {L.LatLngTuple} */ (sec.coord), sec.zoom, { animate: true });
          };
          grid.appendChild(btn);
        });
      }
      return;
    }

    if (state.activeView === 'all') {
      const t = App.computeAllDaysTotals();
      const totalDiffKm = Math.max(0.1, t.diffKm.green + t.diffKm.blue + t.diffKm.red + t.diffKm.black);
      const rawPctG = (t.diffKm.green / totalDiffKm) * 100;
      const rawPctB = (t.diffKm.blue / totalDiffKm) * 100;
      const rawPctR = (t.diffKm.red / totalDiffKm) * 100;
      const rawPctK = (t.diffKm.black / totalDiffKm) * 100;
      const pctG = Math.round(rawPctG);
      const pctB = Math.round(rawPctB);
      const pctR = Math.round(rawPctR);
      const pctK = Math.round(rawPctK);
      const elevRange =
        t.minElev != null && t.maxElev != null
          ? `${t.minElev.toLocaleString()}m – ${t.maxElev.toLocaleString()}m`
          : '1,550m – 3,456m';

      container.innerHTML = `
        <h2 class="day-title">All 5 Planned Days Coverage</h2>
        <p class="day-subtitle">Live totals and resort coverage calculated from your currently selected alternatives across all 5 planned days (plus Day 6 free).</p>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-val">${t.skiKm} km</div>
            <div class="kpi-lbl">Total Ski Distance</div>
            <div class="kpi-sub">~${t.avgKmPerDay} km / day</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-val">${t.descentCount} runs</div>
            <div class="kpi-lbl">Full Descents</div>
            <div class="kpi-sub">${t.pisteStepCount} piste sections</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-val">↓ ${t.vertDrop.toLocaleString()}m</div>
            <div class="kpi-lbl">Total Descent</div>
            <div class="kpi-sub">~${t.avgDropPerDay.toLocaleString()}m / day</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-val">↑ ${t.vertAscent.toLocaleString()}m</div>
            <div class="kpi-lbl">Total Lift Ascent</div>
            <div class="kpi-sub">${t.liftRides} lift rides · 0 drag</div>
          </div>
        </div>

        <div class="coverage-card">
          <div class="resort-info-title">Resort Coverage (Selected Plan)</div>
          <div class="cov-row">
            <div class="cov-head">
              <span>All Resort Pistes</span>
              <strong>${t.matchedResortPistes} / ${t.resortTotalPistes} (${t.pisteCoveragePct}%)</strong>
            </div>
            <div class="cov-track"><div class="cov-fill cov-blue" style="width:${t.pisteCoveragePct}%"></div></div>
          </div>
          <div class="cov-row">
            <div class="cov-head">
              <span>Green – Red Pistes</span>
              <strong>${t.matchedNonBlackPistes} / ${t.resortNonBlackPistes} (${t.nonBlackCoveragePct}%)</strong>
            </div>
            <div class="cov-track"><div class="cov-fill cov-green" style="width:${t.nonBlackCoveragePct}%"></div></div>
          </div>
          <div class="cov-row">
            <div class="cov-head">
              <span>Non-Drag Lifts</span>
              <strong>${t.matchedNonDragLifts} / ${t.resortNonDragLifts} (${t.liftCoveragePct}%)</strong>
            </div>
            <div class="cov-track"><div class="cov-fill cov-purple" style="width:${t.liftCoveragePct}%"></div></div>
          </div>
        </div>

        <div class="coverage-card">
          <div class="resort-info-title">Difficulty Mix (by Ski Distance)</div>
          <div class="diff-stack-bar" title="Green ${pctG}% · Blue ${pctB}% · Red ${pctR}% · Black ${pctK}%">
            ${t.diffKm.green > 0 ? `<span style="width:${rawPctG.toFixed(2)}%;background:#16a34a"></span>` : ''}
            ${t.diffKm.blue > 0 ? `<span style="width:${rawPctB.toFixed(2)}%;background:#2563eb"></span>` : ''}
            ${t.diffKm.red > 0 ? `<span style="width:${rawPctR.toFixed(2)}%;background:#dc2626"></span>` : ''}
            ${t.diffKm.black > 0 ? `<span style="width:${rawPctK.toFixed(2)}%;background:#111827"></span>` : ''}
          </div>
          <div class="diff-legend-grid">
            <div class="diff-leg-item"><span class="dot" style="background:#16a34a"></span><span>Green</span><strong>${t.diffKm.green} km</strong><em>(${t.diffCounts.green})</em></div>
            <div class="diff-leg-item"><span class="dot" style="background:#2563eb"></span><span>Blue</span><strong>${t.diffKm.blue} km</strong><em>(${t.diffCounts.blue})</em></div>
            <div class="diff-leg-item"><span class="dot" style="background:#dc2626"></span><span>Red</span><strong>${t.diffKm.red} km</strong><em>(${t.diffCounts.red})</em></div>
            <div class="diff-leg-item"><span class="dot" style="background:#111827"></span><span>Black</span><strong>${t.diffKm.black} km</strong><em>(${t.diffCounts.black})</em></div>
          </div>
        </div>

        <div class="meta-pills" style="margin-top:8px">
          <span class="meta-pill">⛰ ${elevRange}</span>
          <span class="meta-pill">⚫ ${t.activeBlackOptions} black option${t.activeBlackOptions === 1 ? '' : 's'} on</span>
          <span class="meta-pill">➕ ${t.activeBonusOptions} bonus lap${t.activeBonusOptions === 1 ? '' : 's'} on</span>
        </div>
      `;
      return;
    }

    const day = App.PLAN.days.find((d) => d.id === state.activeView) || App.PLAN.days[0];
    if (!day) return;

    const hero = document.createElement('div');
    hero.innerHTML = `
      <h2 class="day-title">Day ${day.dayNumber}: ${esc(day.title)}</h2>
      <p class="day-subtitle">${esc(day.subtitle)}</p>
      <div class="meta-pills">
        <span class="meta-pill">☀️ ${esc(day.bestWeather)}</span>
        <span class="meta-pill">⏱️ Free: ${esc(day.freeTime)}</span>
      </div>
    `;
    container.appendChild(hero);

    const tHeader = document.createElement('div');
    tHeader.className = 'section-title';
    tHeader.innerHTML =
      '<span>Alternative Routes</span><button class="tool-btn" data-reset-day="1" style="font-size:10.5px;padding:3px 8px">Reset</button>';
    container.appendChild(tHeader);

    const resetBtn = /** @type {HTMLButtonElement | null} */ (tHeader.querySelector('[data-reset-day]'));
    if (resetBtn) {
      resetBtn.onclick = () => {
        day.toggles.forEach((t) => {
          state.toggles[t.id] = t.default;
        });
        if (App.DEFAULT_FOOD_CHOICES[day.id]) {
          state.foodChoices[day.id] = App.DEFAULT_FOOD_CHOICES[day.id];
        }
        state.stepIndex = -1;
        state.activeDescentId = -1;
        App.stopPlay();
        App.persistState();
        App.renderPanels();
        App.renderMap(false);
      };
    }

    const scopePrefix = container.id || 'panel';
    day.toggles.forEach((t) => {
      const card = document.createElement('div');
      const catClass = `cat-${t.category || 'variant'}`;
      const isOn = t.kind === 'boolean' ? !!state.toggles[t.id] : state.toggles[t.id] !== t.default;
      card.className = `toggle-card ${catClass} ${isOn ? 'is-on' : ''}`;

      const badgeClass = `tag-${t.category || 'variant'}`;
      const badgeText = t.category || 'option';
      const impact = App.getToggleStartStep(day, t);
      const stepPillHtml = impact
        ? `<button type="button" class="toggle-step-pill" data-jump-toggle-step="${impact.stepIndex}" title="${
            impact.appendsAtEnd
              ? `Adds steps after Step #${impact.stepIndex + 1} — click to view on map`
              : `First affected step: #${impact.stepIndex + 1} — click to view on map`
          }">${impact.appendsAtEnd ? `After #${impact.stepIndex + 1}` : `#${impact.stepIndex + 1}`}</button>`
        : '';

      if (t.kind === 'boolean') {
        card.innerHTML = `
          <div class="toggle-row">
            <div class="toggle-info">
              <div class="toggle-label"><span class="tag-badge ${badgeClass}">${badgeText}</span>${stepPillHtml} ${esc(t.label)}</div>
              <div class="toggle-desc">${esc(t.description)}</div>
            </div>
            <label class="switch">
              <input type="checkbox" ${state.toggles[t.id] ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
          </div>
        `;
        const checkbox = /** @type {HTMLInputElement | null} */ (card.querySelector('input'));
        if (checkbox) {
          checkbox.addEventListener('change', (e) => {
            const input = /** @type {HTMLInputElement} */ (e.target);
            state.toggles[t.id] = input.checked;
            state.stepIndex = -1;
            state.activeDescentId = -1;
            App.stopPlay();
            App.persistState();
            App.renderPanels();
            App.renderMap(false);
          });
          const infoEl = card.querySelector('.toggle-info');
          if (infoEl) {
            infoEl.addEventListener('click', (e) => {
              const target = /** @type {HTMLElement | null} */ (e.target);
              if (target && target.closest('button')) return;
              checkbox.checked = !checkbox.checked;
              checkbox.dispatchEvent(new Event('change'));
            });
          }
        }
      } else {
        card.innerHTML = `
          <div class="toggle-label"><span class="tag-badge ${badgeClass}">${badgeText}</span>${stepPillHtml} ${esc(t.label)}</div>
          <div class="toggle-desc">${esc(t.description)}</div>
          <div class="choice-list"></div>
        `;
        const list = card.querySelector('.choice-list');
        const radioName = `${scopePrefix}_${t.id}`;
        (t.options || []).forEach((opt) => {
          const sel = state.toggles[t.id] === opt.value;
          const lbl = document.createElement('label');
          lbl.className = `choice-opt ${sel ? 'selected' : ''}`;
          lbl.innerHTML = `<input type="radio" name="${esc(radioName)}" value="${esc(opt.value)}" ${sel ? 'checked' : ''} /> <span>${esc(opt.label)}</span>`;
          const radio = /** @type {HTMLInputElement | null} */ (lbl.querySelector('input'));
          if (radio) {
            radio.addEventListener('change', () => {
              state.toggles[t.id] = opt.value;
              state.stepIndex = -1;
              state.activeDescentId = -1;
              App.stopPlay();
              App.persistState();
              App.renderPanels();
              App.renderMap(false);
            });
          }
          if (list) list.appendChild(lbl);
        });
      }
      const stepPillBtn = /** @type {HTMLButtonElement | null} */ (card.querySelector('[data-jump-toggle-step]'));
      if (stepPillBtn) {
        stepPillBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const idx = parseInt(stepPillBtn.dataset.jumpToggleStep || '', 10);
          if (!Number.isNaN(idx)) {
            if (App.isMobile()) App.setMobileSheet('peek');
            App.focusStep(idx, true, undefined, true);
          }
        });
      }
      container.appendChild(card);
    });

    // Lunch / Food Stop Selector Card (alongside piste alternatives)
    if (day.foodStops && day.foodStops.length) {
      const selectedFood = App.getSelectedFoodStop(day);
      const foodCard = document.createElement('div');
      foodCard.className = 'toggle-card cat-food is-on';
      foodCard.innerHTML = `
        <div class="toggle-label"><span class="tag-badge tag-food">lunch</span> Mountain Food Stop</div>
        <div class="toggle-desc">Pick a lunch stop on today's route — selected spot stays bright on the map, others stay faded.</div>
        <div class="choice-list"></div>
      `;
      const fList = foodCard.querySelector('.choice-list');
      const radioName = `${scopePrefix}_food_${day.id}`;
      day.foodStops.forEach((stop) => {
        const isSel = !!selectedFood && selectedFood.id === stop.id;
        const lbl = document.createElement('label');
        lbl.className = `choice-opt food-opt ${isSel ? 'selected' : ''}`;
        const ratingHtml =
          typeof stop.rating === 'number'
            ? `<span class="food-rating" title="Google Maps rating">★ ${stop.rating.toFixed(1)}</span>`
            : '';
        lbl.innerHTML = `
          <input type="radio" name="${esc(radioName)}" value="${esc(stop.id)}" ${isSel ? 'checked' : ''} />
          <span class="food-opt-body">
            <span class="food-opt-top">
              <span class="food-opt-name">${esc(stop.name)}</span>
              <span class="food-opt-badges">${ratingHtml}<span class="food-opt-price">${esc(stop.price)}</span></span>
            </span>
            <span class="food-opt-sub">${stop.elevation}m · ${esc(stop.vibe)}</span>
          </span>
        `;
        const radio = /** @type {HTMLInputElement | null} */ (lbl.querySelector('input'));
        if (radio) {
          radio.addEventListener('change', () => {
            App.selectFoodStop(day.id, stop.id, true);
          });
        }
        lbl.addEventListener('click', () => {
          if (isSel) {
            if (App.isMobile()) App.setMobileSheet('peek');
            App.focusFoodStop(stop.id, true);
          }
        });
        if (fList) fList.appendChild(lbl);
      });
      container.appendChild(foodCard);
    }

    // Scenic / Iconic Photo Spots on today's route
    const dayScenic = (App.PLAN.scenicSpots || []).filter((s) => s.dayIds.includes(day.id));
    if (dayScenic.length) {
      const scenicCard = document.createElement('div');
      scenicCard.className = 'toggle-card cat-scenic';
      scenicCard.innerHTML = `
        <div class="toggle-label"><span class="tag-badge tag-scenic">photo</span> Iconic Photo Spots (${dayScenic.length})</div>
        <div class="toggle-desc">Tap any viewpoint to locate it on the map and see photo tips.</div>
        <div class="scenic-list"></div>
      `;
      const sList = scenicCard.querySelector('.scenic-list');
      dayScenic.forEach((spot) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'scenic-item-btn';
        btn.innerHTML = `
          <span class="scenic-item-icon">📷</span>
          <span class="scenic-item-body">
            <span class="scenic-item-name">${esc(spot.name)}</span>
            <span class="scenic-item-sub">${spot.elevation.toLocaleString()}m · ${esc(spot.category)}</span>
          </span>
        `;
        btn.onclick = () => {
          if (App.isMobile()) App.setMobileSheet('peek');
          App.focusScenicSpot(spot.id, true);
        };
        if (sList) sList.appendChild(btn);
      });
      container.appendChild(scenicCard);
    }

    if (day.tips && day.tips.length) {
      const details = document.createElement('details');
      details.className = 'tips-details';
      details.innerHTML = `<summary>🏂 Snowboarder Tips (${day.tips.length})</summary><ul>${day.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      container.appendChild(details);
    }
  }

  /** @param {IndexedRoutedStep} st */
  function buildStepMetaHtml(st) {
    const timeStr = App.formatDuration(st.estMinutes);
    if (st.kind === 'shuttle') {
      return `<span>${App.formatDist(st.length_m)} · Free bus</span><span class="step-time" title="Est. wait + bus ride">⏱ ${timeStr}</span>`;
    }
    const parts = [];
    if (st.is_partial && st.full_length_m > 0) {
      parts.push(
        `<strong>${App.formatDist(st.length_m)}</strong> / ${App.formatDist(st.full_length_m)} (${st.pct_ridden}%)`
      );
    } else if (st.length_m > 0) {
      parts.push(`<strong>${App.formatDist(st.length_m)}</strong>`);
    }
    if (st.elev_start != null && st.elev_end != null && st.elev_delta != null) {
      const sign = st.elev_delta > 0 ? '+' : '';
      const grade = st.avg_grade_pct ? ` · ${st.avg_grade_pct}%` : '';
      parts.push(`${st.elev_start}→${st.elev_end}m (${sign}${st.elev_delta}m${grade})`);
    }
    const timeTip =
      st.kind === 'lift' || st.kind === 'lift_download'
        ? 'Est. lift ride + mid-Jan queue/boarding'
        : 'Est. riding time (intermediate snowboarder pace)';
    const timeHtml = timeStr ? `<span class="step-time" title="${timeTip}">⏱ ${timeStr}</span>` : '';
    let pills = '';
    if (st.kind === 'piste' && st.avg_grade_pct != null && st.avg_grade_pct < 7.0 && st.length_m >= 250) {
      pills += '<span class="mini-pill mini-flat" title="Gentle/flat section — keep snowboard speed up!">flat</span>';
    }
    return `<span>${parts.join(' · ')}</span>${timeHtml}${pills}`;
  }

  /** @param {HTMLElement | null} container */
  function buildRouteInto(container) {
    if (!container || !App.PLAN) return;
    const state = App.state;
    const esc = App.escapeHtml;
    container.innerHTML = '';

    if (state.activeView === 'full') {
      const allPistes = App.getFullResortPistes();
      const filter = state.fullPisteFilter || 'all';
      const filtered = filter === 'all' ? allPistes : allPistes.filter((p) => p.type === filter);

      if (App.isMobile()) {
        const counts = { green: 0, blue: 0, red: 0, black: 0 };
        allPistes.forEach((p) => counts[p.type]++);
        const bar = document.createElement('div');
        bar.className = 'filter-chip-row';
        const defs = [
          { key: 'all', label: `All (${allPistes.length})`, dot: '' },
          { key: 'green', label: `${counts.green}`, dot: '#16a34a' },
          { key: 'blue', label: `${counts.blue}`, dot: '#2563eb' },
          { key: 'red', label: `${counts.red}`, dot: '#dc2626' },
          { key: 'black', label: `${counts.black}`, dot: '#111827' },
        ];
        defs.forEach((d) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `filter-chip ${filter === d.key ? 'active' : ''}`;
          btn.innerHTML = `${d.dot ? `<span class="dot" style="background:${d.dot}"></span>` : ''}${d.label}`;
          btn.onclick = () => {
            state.fullPisteFilter = /** @type {'all' | 'green' | 'blue' | 'red' | 'black'} */ (d.key);
            App.renderPanels();
          };
          bar.appendChild(btn);
        });
        container.appendChild(bar);
      }

      const grp = document.createElement('div');
      grp.className = 'seg-group';
      filtered.forEach((piste) => {
        const row = document.createElement('div');
        row.className = `step-item ${state.focusedResortPisteId === piste.id ? 'active-step' : ''}`;
        row.dataset.resortPisteId = piste.id;
        const planTag = piste.dayIds.length
          ? `<span class="mini-pill mini-partial">${piste.dayIds.map((d) => `D${d.replace(/^day/, '')}`).join('·')}</span>`
          : '';
        row.innerHTML = `
          <div class="step-main">
            <div class="step-top-row">
              <span class="step-name piste-${esc(piste.type)}" title="${esc(piste.type)} piste">${esc(piste.name)}</span>
              ${planTag}
              <span class="resort-piste-len">${App.formatDist(piste.length_m)}</span>
            </div>
          </div>
        `;
        row.onmouseenter = () => {
          if (!App.isMobile()) App.highlightResortPisteOnMap(piste, false);
        };
        row.onmouseleave = () => {
          if (!App.isMobile()) App.highlightCurrentStep(false);
        };
        row.onclick = () => {
          if (App.isMobile()) App.setMobileSheet('peek');
          App.focusResortPiste(piste.id, true);
        };
        grp.appendChild(row);
      });
      container.appendChild(grp);
      return;
    }

    if (state.activeView === 'all') {
      App.PLAN.days.forEach((d) => {
        const res = App.resolveDay(d);
        const card = document.createElement('div');
        card.className = 'toggle-card';
        card.style.cursor = 'pointer';
        card.style.borderLeft = `4px solid ${d.color}`;
        card.innerHTML = `
          <div class="toggle-label">Day ${d.dayNumber}: ${esc(d.title)}</div>
          <div class="toggle-desc">${esc(d.subtitle)}</div>
          <div class="meta-pills" style="margin:6px 0 0">
            <span class="meta-pill">🚠 ${res.stats.lifts} lifts</span>
            <span class="meta-pill">🏂 ${res.stats.skiKm} km</span>
            <span class="meta-pill">↓ ${res.stats.vertDrop.toLocaleString()}m</span>
            <span class="meta-pill" title="Active skiing &amp; lifts (${App.formatDuration(res.stats.estWithLunchMin)} incl. lunch)">⏱ ${App.formatDuration(res.stats.estActiveMin)}</span>
          </div>
        `;
        card.onclick = () => App.selectView(d.id);
        container.appendChild(card);
      });
      const freeCard = document.createElement('div');
      freeCard.className = 'toggle-card';
      freeCard.style.cursor = 'pointer';
      freeCard.style.borderLeft = '4px solid #64748b';
      freeCard.innerHTML = `
        <div class="toggle-label">Day 6: Free Exploration / Weather Buffer</div>
        <div class="toggle-desc">100% open day to revisit favorites, hit uncovered runs, or swap earlier if weather closes a glacier. Tap to open Full Resort map.</div>
        <div class="meta-pills" style="margin:6px 0 0">
          <span class="meta-pill">🗺 Open Full Resort Map</span>
        </div>
      `;
      freeCard.onclick = () => App.selectView('full');
      container.appendChild(freeCard);
      return;
    }

    const day = App.PLAN.days.find((d) => d.id === state.activeView) || App.PLAN.days[0];
    if (!day) return;
    const resolved = App.resolveDay(day);

    /** @param {IndexedRoutedStep} st */
    function buildStepRow(st) {
      const row = document.createElement('div');
      row.className = `step-item ${state.stepIndex === st.index ? 'active-step' : ''}`;
      row.dataset.stepIdx = String(st.index);
      const ytUrl = st.videoUrl || '';
      const ytBadge = ytUrl
        ? `<a class="yt-btn" href="${esc(ytUrl)}" target="_blank" rel="noopener noreferrer" title="Watch on YouTube${App.formatYtTime(ytUrl)}: ${esc(st.videoTitle || st.name)}">▶</a>`
        : '';
      const partialBadge = st.is_partial
        ? `<span class="mini-pill mini-partial" title="Riding ${st.pct_ridden}% of full piste">${st.pct_ridden}%</span>`
        : '';
      const isPiste = st.kind === 'piste';
      const badgeTypeClass = st.kind === 'lift_download' ? 'lift_download' : st.type;
      const badgeTypeLabel = st.kind === 'lift_download' ? 'download' : st.type;
      const nameClass = isPiste ? `step-name piste-${esc(st.type)}` : 'step-name';
      const nameTitle = isPiste ? ` title="${esc(st.type)} piste"` : '';
      const typeBadgeHtml = isPiste
        ? ''
        : `<span class="step-type type-${esc(badgeTypeClass)}">${esc(badgeTypeLabel)}</span>`;

      row.innerHTML = `
        <span class="step-num">${st.index + 1}</span>
        <div class="step-main">
          <div class="step-top-row">
            <span class="${nameClass}"${nameTitle}>${esc(st.name)}</span>
            ${partialBadge}
            ${ytBadge}
            ${typeBadgeHtml}
          </div>
          <div class="step-meta">${buildStepMetaHtml(st)}</div>
        </div>
      `;
      const ytEl = row.querySelector('.yt-btn');
      if (ytEl) ytEl.addEventListener('click', (e) => e.stopPropagation());
      row.onmouseenter = () => {
        if (!App.isMobile()) App.highlightStepOnMap(st, false);
      };
      row.onmouseleave = () => {
        if (!App.isMobile()) App.highlightCurrentStep(false);
      };
      row.onclick = () => {
        if (App.isMobile()) App.setMobileSheet('peek');
        App.focusStep(st.index, true);
      };
      return row;
    }

    /** @type {Set<number>} */
    const seenDescentIds = new Set();
    const activeStepDescentId =
      state.stepIndex >= 0 && state.stepIndex < resolved.steps.length && resolved.steps[state.stepIndex].kind === 'piste'
        ? resolved.steps[state.stepIndex].descentId
        : -1;

    resolved.activeSegments.forEach((seg) => {
      const grp = document.createElement('div');
      grp.className = 'seg-group';
      const tagHtml = seg.tag !== 'core' ? `<span class="tag-badge tag-${seg.tag}">${seg.tag}</span>` : '';
      const segTimeStr = App.formatDuration(seg.estMinutes);
      const segTimeHtml = segTimeStr ? `<span class="seg-time" title="Est. time for this section (riding + lifts)">${segTimeStr}</span>` : '';
      grp.innerHTML = `<div class="seg-header"><span>${esc(seg.label)}</span><span class="seg-header-right">${segTimeHtml}${tagHtml}</span></div>`;

      let idx = 0;
      while (idx < seg.steps.length) {
        const st = seg.steps[idx];
        if (st.kind !== 'piste' || st.descentId < 0) {
          grp.appendChild(buildStepRow(st));
          idx++;
          continue;
        }

        // Collect all consecutive pistes in this segment belonging to the same lift-to-lift descent
        const dId = st.descentId;
        /** @type {IndexedRoutedStep[]} */
        const chunk = [];
        while (idx < seg.steps.length && seg.steps[idx].kind === 'piste' && seg.steps[idx].descentId === dId) {
          chunk.push(seg.steps[idx]);
          idx++;
        }

        const descent = resolved.descents[dId];
        if (!descent) {
          chunk.forEach((c) => grp.appendChild(buildStepRow(c)));
          continue;
        }

        const isContinuation = seenDescentIds.has(descent.id);
        seenDescentIds.add(descent.id);

        const block = document.createElement('div');
        const isActiveDescent = state.activeDescentId === descent.id;
        const hasActiveStep = !isActiveDescent && activeStepDescentId === descent.id;
        block.className = `descent-block${isActiveDescent ? ' active-descent' : ''}${hasActiveStep ? ' has-active-step' : ''}`;
        block.dataset.descentId = String(descent.id);

        const bar = document.createElement('button');
        bar.type = 'button';
        bar.className = `descent-bar${isContinuation ? ' is-cont' : ''}`;
        bar.title = `Highlight full descent from ${descent.fromLabel} to ${descent.toLabel}`;

        if (isContinuation) {
          bar.innerHTML = `
            <span class="descent-bar-left">
              <span class="descent-bar-title">↳ cont. ${esc(descent.fromLabel)} → ${esc(descent.toLabel)}</span>
            </span>
            <span class="descent-cont-badge">continued</span>
          `;
        } else {
          const diffDots = descent.difficulties
            .map((diff) => `<span class="dot" style="background:${App.TYPE_COLOR[diff] || '#2563eb'}" title="${esc(diff)}"></span>`)
            .join('');
          const pisteCountLabel = descent.steps.length === 1 ? '1 piste' : `${descent.steps.length} pistes`;
          const runTime = App.formatDuration(descent.estMinutes);
          const statsLabel = `${App.formatDist(descent.length_m)}${descent.vertDrop > 0 ? ` · ↓${descent.vertDrop}m` : ''}${runTime ? ` · ${runTime}` : ''}`;
          bar.innerHTML = `
            <span class="descent-bar-left">
              <span class="descent-bar-title">⛷ ${esc(descent.fromLabel)} → ${esc(descent.toLabel)}</span>
              <span class="descent-bar-sub">
                <span class="descent-dots">${diffDots}</span>
                <span>${pisteCountLabel}</span>
              </span>
            </span>
            <span class="descent-bar-stats">${esc(statsLabel)}</span>
          `;
        }
        bar.onmouseenter = () => {
          if (!App.isMobile()) App.highlightDescentOnMap(descent, false);
        };
        bar.onmouseleave = () => {
          if (!App.isMobile()) App.highlightCurrentStep(false);
        };
        bar.onclick = () => {
          if (App.isMobile()) App.setMobileSheet('peek');
          App.focusDescent(descent.id, true);
        };
        block.appendChild(bar);

        const subList = document.createElement('div');
        subList.className = 'descent-steps';
        chunk.forEach((c) => subList.appendChild(buildStepRow(c)));
        block.appendChild(subList);

        grp.appendChild(block);
      }
      container.appendChild(grp);
    });
  }

  let lastMobileRenderKey = '';
  let lastDesktopRenderView = '';

  App.renderMobileSheetBody = function () {
    const body = document.getElementById('mobileSheetBody');
    const renderKey = `${App.state.activeView}|${App.state.mobileSheetTab}`;
    const prevScroll = body && lastMobileRenderKey === renderKey ? body.scrollTop : 0;
    if (App.state.mobileSheetTab === 'options') {
      buildOptionsInto(body);
    } else {
      buildRouteInto(body);
    }
    lastMobileRenderKey = renderKey;
    if (body) body.scrollTop = prevScroll;
  };

  App.updateStatsPill = function () {
    if (!App.PLAN) return;
    const state = App.state;
    const sheetHeading = document.getElementById('sheetDayHeading');
    const sheetStats = document.getElementById('sheetDayStats');
    const rightHeader = document.getElementById('rightHeader');
    const rightPill = rightHeader ? rightHeader.querySelector('[data-right-pill]') : null;

    if (state.activeView === 'full') {
      const allPistes = App.getFullResortPistes();
      const focusedPiste = state.focusedResortPisteId
        ? allPistes.find((p) => p.id === state.focusedResortPisteId)
        : null;
      if (focusedPiste) {
        const pillText = `${App.formatDist(focusedPiste.length_m)} · ${focusedPiste.type}`;
        if (sheetHeading) sheetHeading.textContent = focusedPiste.name;
        if (sheetStats) {
          sheetStats.textContent = pillText;
          sheetStats.classList.add('is-focused');
        }
        if (rightPill) {
          rightPill.textContent = pillText;
          rightPill.classList.add('is-focused');
        }
        return;
      }
      if (sheetHeading) sheetHeading.textContent = "Tignes – Val d'Isère (Full)";
      if (sheetStats) {
        sheetStats.textContent = `${allPistes.length} pistes · 300 km`;
        sheetStats.classList.remove('is-focused');
      }
      if (rightPill) {
        rightPill.textContent = `${allPistes.length} pistes · A–Z`;
        rightPill.classList.remove('is-focused');
      }
      return;
    }

    if (state.activeView === 'all') {
      const totals = App.computeAllDaysTotals();
      if (sheetHeading) sheetHeading.textContent = 'All 5+1 Days Overview';
      if (sheetStats) {
        sheetStats.textContent = `${totals.skiKm}km · ↓${totals.vertDrop.toLocaleString()}m`;
        sheetStats.classList.remove('is-focused');
      }
      if (rightPill) {
        rightPill.textContent = `${totals.skiKm} km · ↓${totals.vertDrop.toLocaleString()}m`;
        rightPill.classList.remove('is-focused');
      }
      return;
    }

    const day = App.PLAN.days.find((d) => d.id === state.activeView) || App.PLAN.days[0];
    if (!day) return;

    const focusedDescent =
      state.activeDescentId >= 0 && state.activeDescentId < state.resolvedDescents.length
        ? state.resolvedDescents[state.activeDescentId]
        : null;

    if (focusedDescent) {
      const distStr = App.formatDist(focusedDescent.length_m);
      const elevStr = focusedDescent.vertDrop > 0 ? ` · ↓${focusedDescent.vertDrop}m` : '';
      const timeStr = App.formatDuration(focusedDescent.estMinutes);
      const pillText = `${distStr}${elevStr}${timeStr ? ` · ${timeStr}` : ''}`;
      if (sheetHeading) sheetHeading.textContent = `⛷ ${focusedDescent.fromLabel} → ${focusedDescent.toLabel}`;
      if (sheetStats) {
        sheetStats.textContent = pillText;
        sheetStats.classList.add('is-focused');
      }
      if (rightPill) {
        rightPill.textContent = pillText;
        rightPill.classList.add('is-focused');
      }
      return;
    }

    const focused =
      state.stepIndex >= 0 && state.stepIndex < state.resolvedSteps.length
        ? state.resolvedSteps[state.stepIndex]
        : null;

    if (focused) {
      const distStr = App.formatDist(focused.length_m);
      let elevStr = '';
      if (focused.kind === 'shuttle') {
        elevStr = ' · 🚌';
      } else if (focused.elev_delta != null) {
        const arrow = focused.elev_delta > 0 ? '↑' : focused.elev_delta < 0 ? '↓' : '→';
        elevStr = ` · ${arrow}${Math.abs(focused.elev_delta)}m`;
      }
      const timeStr = App.formatDuration(focused.estMinutes);
      const pillText = `${distStr}${elevStr}${timeStr ? ` · ${timeStr}` : ''}`;
      if (sheetHeading) sheetHeading.textContent = `#${focused.index + 1} ${focused.name}`;
      if (sheetStats) {
        sheetStats.textContent = pillText;
        sheetStats.classList.add('is-focused');
      }
      if (rightPill) {
        rightPill.textContent = pillText;
        rightPill.classList.add('is-focused');
      }
      return;
    }

    const resolved = App.resolveDay(day);
    const { lifts, skiKm, estActiveMin, estWithLunchMin } = resolved.stats;
    const activeStr = App.formatDuration(estActiveMin);
    const lunchStr = App.formatDuration(estWithLunchMin);
    if (sheetHeading) sheetHeading.textContent = `D${day.dayNumber}: ${day.title}`;
    if (sheetStats) {
      sheetStats.textContent = `${skiKm}km · ${activeStr} · 🚠${lifts}`;
      sheetStats.title = `Active skiing & lifts: ${activeStr} (${lunchStr} incl. lunch)`;
      sheetStats.classList.remove('is-focused');
    }
    if (rightPill) {
      rightPill.textContent = `🚠 ${lifts} · 🏂 ${skiKm} km`;
      rightPill.classList.remove('is-focused');
    }
  };

  App.renderPanels = function () {
    if (!App.PLAN) return;

    if (App.isMobile()) {
      App.updateStatsPill();
      App.renderMobileSheetBody();
      return;
    }

    const leftBody = document.getElementById('leftBody');
    const rightBody = document.getElementById('rightBody');
    const sameView = lastDesktopRenderView === App.state.activeView;
    const prevLeftScroll = leftBody && sameView ? leftBody.scrollTop : 0;
    const prevRightScroll = rightBody && sameView ? rightBody.scrollTop : 0;

    buildOptionsInto(leftBody);
    buildRouteInto(rightBody);
    lastDesktopRenderView = App.state.activeView;
    if (leftBody) leftBody.scrollTop = prevLeftScroll;
    if (rightBody) rightBody.scrollTop = prevRightScroll;

    const rightHeader = document.getElementById('rightHeader');

    if (App.state.activeView === 'full') {
      const allPistes = App.getFullResortPistes();
      const counts = { green: 0, blue: 0, red: 0, black: 0 };
      allPistes.forEach((p) => counts[p.type]++);
      const filter = App.state.fullPisteFilter || 'all';
      if (rightHeader) {
        rightHeader.innerHTML = `
          <div class="right-header-top">
            <h2>All Pistes (${allPistes.length})</h2>
            <span class="meta-pill" data-right-pill="1">${allPistes.length} pistes · A–Z</span>
          </div>
          <div class="filter-chip-row" data-desktop-piste-filters="1">
            <button type="button" class="filter-chip ${filter === 'all' ? 'active' : ''}" data-piste-filter="all">All</button>
            <button type="button" class="filter-chip ${filter === 'green' ? 'active' : ''}" data-piste-filter="green"><span class="dot" style="background:#16a34a"></span>${counts.green}G</button>
            <button type="button" class="filter-chip ${filter === 'blue' ? 'active' : ''}" data-piste-filter="blue"><span class="dot" style="background:#2563eb"></span>${counts.blue}B</button>
            <button type="button" class="filter-chip ${filter === 'red' ? 'active' : ''}" data-piste-filter="red"><span class="dot" style="background:#dc2626"></span>${counts.red}R</button>
            <button type="button" class="filter-chip ${filter === 'black' ? 'active' : ''}" data-piste-filter="black"><span class="dot" style="background:#111827"></span>${counts.black}K</button>
          </div>
        `;
        rightHeader.querySelectorAll('[data-piste-filter]').forEach((el) => {
          const btn = /** @type {HTMLElement} */ (el);
          btn.onclick = () => {
            const val = btn.dataset.pisteFilter;
            if (val === 'all' || val === 'green' || val === 'blue' || val === 'red' || val === 'black') {
              App.state.fullPisteFilter = val;
              App.renderPanels();
            }
          };
        });
      }
    } else if (App.state.activeView === 'all') {
      if (rightHeader) {
        rightHeader.innerHTML = `
          <div class="right-header-top">
            <h2>5+1 Day Schedule</h2>
            <span class="meta-pill" data-right-pill="1">Click to open</span>
          </div>
        `;
      }
    } else {
      const day = App.PLAN.days.find((d) => d.id === App.state.activeView) || App.PLAN.days[0];
      if (!day) return;
      const resolved = App.resolveDay(day);
      const { lifts, counts, skiKm, vertDrop, estActiveMin, estWithLunchMin } = resolved.stats;
      const activeDur = App.formatDuration(estActiveMin);
      const lunchDur = App.formatDuration(estWithLunchMin);
      if (rightHeader) {
        rightHeader.innerHTML = `
          <div class="right-header-top">
            <h2>Day ${day.dayNumber} Route (${resolved.steps.length})</h2>
            <span class="meta-pill" data-right-pill="1">🚠 ${lifts} · 🏂 ${skiKm} km</span>
          </div>
          <div class="diff-bar">
            <span class="diff-chip diff-time" title="Active skiing &amp; lifts (~${estActiveMin} min) · With ~70 min mountain lunch: ${lunchDur}">⏱ ${activeDur} <span class="diff-time-sub">(${lunchDur} w/ lunch)</span></span>
            <span class="diff-chip">↓ ${vertDrop.toLocaleString()}m</span>
            <span class="diff-chip"><span class="dot" style="background:#16a34a"></span>${counts.green}G</span>
            <span class="diff-chip"><span class="dot" style="background:#2563eb"></span>${counts.blue}B</span>
            <span class="diff-chip"><span class="dot" style="background:#dc2626"></span>${counts.red}R</span>
            <span class="diff-chip"><span class="dot" style="background:#111827"></span>${counts.black}K</span>
          </div>
        `;
      }
    }

    App.updateStatsPill();
  };

  App.selectView = function (viewId) {
    const prevView = App.state.activeView;
    App.stopPlay();
    App.state.activeView = viewId;
    App.state.stepIndex = -1;
    App.state.activeDescentId = -1;
    App.state.focusedResortPisteId = null;
    App.persistState();
    if (prevView === 'full' || viewId === 'full') {
      App.buildBackgroundLayer();
    }
    App.syncToolbarStates();
    App.setMobileSheet(App.state.mobileSheet);
    App.renderTabs();
    App.renderPanels();
    App.renderMap(true);
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
