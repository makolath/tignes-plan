// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  /** @param {HTMLElement | null} container */
  App.buildOptionsInto = function (container) {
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
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
