window.Grafos = window.Grafos || {};

(function () {
  const ACTIVE_VIEW_KEY = 'grafos_active_view';
  const NAV_COLLAPSED_KEY = 'grafos_nav_collapsed';
  const NAV_CLOSED_GROUPS_KEY = 'grafos_nav_closed_groups';

  const FOLDER_COLORS = ['#22d3ee', '#facc15', '#4ade80', '#fb7185', '#c084fc', '#f97316', '#94a3b8'];

  const VIEW_META = {
    projects:    { group: 'Workspace',     title: 'Proyectos' },
    dashboard:   { group: 'Workspace',     title: 'Dashboard Caso' },
    canvas:      { group: 'Workspace',     title: 'Lienzo de Grafo' },
    entities:    { group: 'Investigación', title: 'Entidades y Red' },
    ach:         { group: 'Investigación', title: 'Hipótesis (ACH)' },
    timeline:    { group: 'Investigación', title: 'Cronología' },
    diff:        { group: 'Investigación', title: 'Comparador (Diff)' },
    cases:       { group: 'Investigación', title: 'Casos y Plantillas' },
    screenshots: { group: 'Evidencias',    title: 'Capturas y EXIF' },
    files:       { group: 'Evidencias',    title: 'Archivos Anexados' },
    intel:       { group: 'Kit OSINT',     title: 'Inteligencia y Reglas' },
    crypto:      { group: 'Kit OSINT',     title: 'Trazador Cripto' },
    importers:   { group: 'Kit OSINT',     title: 'IoCs, CSV y STIX' },
    calc:        { group: 'Kit OSINT',     title: 'Calculadora OSINT' },
    storyboards: { group: 'Salida y OPSEC', title: 'Storyboards' },
    export:      { group: 'Salida y OPSEC', title: 'Exportar e Informes' },
    settings:    { group: 'Salida y OPSEC', title: 'Red, APIs y Censura' }
  };

  const CASE_SCOPED_VIEWS = new Set([
    'dashboard', 'entities', 'ach', 'timeline', 'diff', 'screenshots', 'files', 'storyboards', 'export'
  ]);

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getInitial(str) {
    const clean = String(str || '').trim();
    return clean ? clean[0].toUpperCase() : 'G';
  }

  function tlpClass(tlp) {
    const v = String(tlp || 'CLEAR').toUpperCase();
    if (v === 'RED') return 'tlp-red';
    if (v === 'AMBER') return 'tlp-amber';
    if (v === 'GREEN') return 'tlp-green';
    return 'tlp-clear';
  }

  function haversineKm(a, b) {
    const toRad = d => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lon - a.lon);
    const s1 = Math.sin(dLat / 2);
    const s2 = Math.sin(dLon / 2);
    const h = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  class DashboardController {
    constructor(ui, canvas) {
      this.ui = ui;
      this.canvas = canvas;
      this.store = window.Grafos.Store;
      this.icons = window.Grafos.Icons;
      this.modals = ui.modals;

      this.activeView = 'projects';
      this.pendingFitToView = true;
      this.projectsState = { folderFilter: 'all', q: '', sort: 'updated', viewMode: 'grid', showCreator: false, crossQuery: '', crossResults: null };
      this.exportDefang = false;
      this.entitiesState = { tab: 'all', q: '', tlp: 'all', minRisk: 0, selectedIds: new Set() };
      this.timelineState = { kind: 'all', from: '', to: '' };
      this.intelTab = 'network';
      this.importerTab = 'ioc';
      this.diffState = { baseId: 'snap:0', targetId: 'current' };
      this._mountedViews = new Set();

      this._timeLapseTimer = null;
      this._timeLapseEvents = [];
      this._storyboardIdx = 0;

      this.restoreSidebarState();
      this.bindNavigation();
      this.bindCaseSwitcher();
      this.bindProjectsHubInputs();
      this.bindCommandPalette();
      this.bindCanvasHuds();
      this.switchView('projects', { silent: true });
    }

    loadSavedView() {
      return 'projects';
    }

    restoreSidebarState() {
      const sb = document.getElementById('nav-sidebar');
      if (!sb) return;
      try {
        if (localStorage.getItem(NAV_COLLAPSED_KEY) === '1') sb.classList.add('collapsed');
        const closed = JSON.parse(localStorage.getItem(NAV_CLOSED_GROUPS_KEY) || '[]');
        if (Array.isArray(closed)) {
          closed.forEach(gid => document.querySelector(`.nav-group[data-group="${gid}"]`)?.classList.add('is-closed'));
        }
      } catch { /* ignore */ }
    }

    bindNavigation() {
      document.getElementById('btn-toggle-nav-sidebar')?.addEventListener('click', () => {
        const sb = document.getElementById('nav-sidebar');
        if (!sb) return;
        sb.classList.toggle('collapsed');
        try {
          localStorage.setItem(NAV_COLLAPSED_KEY, sb.classList.contains('collapsed') ? '1' : '0');
        } catch { /* ignore */ }
      });

      document.getElementById('nav-brand-home')?.addEventListener('click', (e) => {
        e.preventDefault();
        this.switchView('projects');
      });

      document.querySelectorAll('.nav-group-trigger').forEach(btn => {
        btn.addEventListener('click', () => {
          const grp = btn.closest('.nav-group');
          if (!grp) return;
          grp.classList.toggle('is-closed');
          const closed = [...document.querySelectorAll('.nav-group.is-closed')].map(el => el.getAttribute('data-group'));
          try { localStorage.setItem(NAV_CLOSED_GROUPS_KEY, JSON.stringify(closed)); } catch { /* ignore */ }
        });
      });

      document.querySelectorAll('[data-nav-view]').forEach(btn => {
        btn.addEventListener('click', () => this.switchView(btn.getAttribute('data-nav-view')));
      });

      window.addEventListener('keydown', (e) => {
        if (e.altKey && !e.ctrlKey && !e.metaKey && !this.ui.isTypingTarget(e.target)) {
          const map = { '0': 'projects', '1': 'dashboard', '2': 'canvas', '3': 'entities', '4': 'ach', '5': 'timeline', '6': 'intel', '7': 'crypto', '8': 'export' };
          if (map[e.key]) {
            e.preventDefault();
            this.switchView(map[e.key]);
          }
        }
      });
    }

    async openProject(caseId, targetView = 'dashboard') {
      const Cases = window.Grafos.Cases;
      if (!Cases || !caseId) return;
      await Cases.switchCase(caseId);
      this._mountedViews.clear();
      this.pendingFitToView = true;
      this.ui.updateAll();
      this.switchView(targetView, { fit: targetView === 'canvas' });
      this.ui.toast(`Proyecto abierto: ${this.store.graph.projectTitle}`);
    }

    bindProjectsHubInputs() {
      document.getElementById('file-import-project-hub')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        const Cases = window.Grafos.Cases;
        if (!file || !Cases) return;
        try {
          const parsed = JSON.parse(await file.text());
          const title = parsed.projectTitle || file.name.replace(/\.(grafos\.)?json$/i, '') || 'Proyecto Importado';
          const folderId = (this.projectsState.folderFilter !== 'all' && this.projectsState.folderFilter !== 'pinned' && this.projectsState.folderFilter !== 'unfiled' && this.projectsState.folderFilter !== 'trash')
            ? this.projectsState.folderFilter
            : null;
          await Cases.createCase(title, parsed, { open: false, folderId });
          this.ui.updateAll();
          this.ui.toast(`Proyecto importado: ${title}`);
        } catch {
          this.ui.toast('No se pudo importar el archivo .grafos.json');
        }
        e.target.value = '';
      });

      document.getElementById('file-import-enc-hub')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        const Cases = window.Grafos.Cases;
        const Intel = window.Grafos.Intel;
        if (!file || !Cases || !Intel) return;
        const pass = prompt('Introduce la contraseña para descifrar este proyecto:');
        if (!pass) { e.target.value = ''; return; }
        try {
          const graphObj = await Intel.decryptJsonPayload(await file.text(), pass);
          const title = graphObj.projectTitle || file.name.replace(/\.enc\.json$/i, '') || 'Proyecto Descifrado';
          await Cases.createCase(title, graphObj, { open: false });
          this.ui.updateAll();
          this.ui.toast(`Proyecto descifrado en Hub: ${title}`);
        } catch (err) {
          this.ui.toast(err.message || 'Error al descifrar');
        }
        e.target.value = '';
      });

      document.getElementById('file-import-workspace-hub')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        const Cases = window.Grafos.Cases;
        if (!file || !Cases) return;
        try {
          const bundle = JSON.parse(await file.text());
          let mode = 'merge';
          if (Cases.meta.cases.length > 0) {
            const wantMerge = confirm(
              '¿FUSIONAR este respaldo con tus proyectos actuales?\n\n' +
              'Aceptar = Fusionar (conserva proyectos existentes)\n' +
              'Cancelar = Elegir Reemplazar todo o Cancelar'
            );
            if (!wantMerge) {
              const wantReplace = confirm(
                'ATENCIÓN: ¿REEMPLAZAR todo el workspace actual con el respaldo?\n' +
                'Esto eliminará todos los proyectos y carpetas actuales antes de restaurar.'
              );
              if (!wantReplace) {
                e.target.value = '';
                return;
              }
              mode = 'replace';
            }
          }
          const res = await Cases.importWorkspaceBundle(bundle, { mode });
          this._mountedViews.clear();
          this.projectsState.crossResults = null;
          this.projectsState.folderFilter = 'all';
          this.ui.updateAll();
          this.ui.toast(`Workspace restaurado (${mode === 'replace' ? 'reemplazo' : 'fusión'}): ${res.casesImported} proyecto(s), ${res.foldersImported} carpeta(s)`);
        } catch (err) {
          this.ui.toast(err?.message || 'Archivo de workspace inválido');
        }
        e.target.value = '';
      });
    }

    bindCaseSwitcher() {
      const wrap = document.getElementById('case-switcher-wrap');
      const btn = document.getElementById('case-switcher-btn');
      const pop = document.getElementById('case-switcher-popover');
      const searchIn = document.getElementById('case-switcher-search');
      if (!wrap || !btn || !pop) return;

      const renderList = () => {
        const Cases = window.Grafos.Cases;
        if (!Cases) return;
        Cases.loadMeta();
        if (this.store.loadedCaseId) Cases.syncCurrentCaseTitle(this.store.graph.projectTitle);
        const activeId = this.store.loadedCaseId;
        const q = (searchIn?.value || '').trim().toLowerCase();
        const listEl = document.getElementById('case-switcher-list');
        if (!listEl) return;

        const filtered = Cases.getActiveCases().filter(c => !q || String(c.title || '').toLowerCase().includes(q));
        let html = '';
        if (activeId) {
          html += `<button type="button" class="cs-item cs-close-proj" id="cs-close-active-btn">
            <span class="cs-item-avatar">←</span>
            <span class="cs-item-meta">
              <span class="cs-item-title">Cerrar proyecto actual</span>
              <span class="cs-item-date">Volver al Hub de Proyectos</span>
            </span>
          </button>`;
        }
        if (!filtered.length) {
          html += '<div class="cs-empty">Sin proyectos activos</div>';
        } else {
          html += filtered.map(c => `
            <button type="button" class="cs-item ${c.id === activeId ? 'is-active' : ''}" data-cs-id="${esc(c.id)}">
              <span class="cs-item-avatar">${esc(getInitial(c.title))}</span>
              <span class="cs-item-meta">
                <span class="cs-item-title">${c.pinned ? '★ ' : ''}${esc(c.title)}</span>
                <span class="cs-item-date">${c.stats?.nodes ?? 0} nodos · ${new Date(c.updatedAt).toLocaleDateString()}</span>
              </span>
              ${c.id === activeId ? '<span class="cs-active-tag">ACTIVO</span>' : ''}
            </button>
          `).join('');
        }
        listEl.innerHTML = html;

        listEl.querySelector('#cs-close-active-btn')?.addEventListener('click', async () => {
          pop.classList.add('hidden');
          await Cases.closeCurrentCase();
          this._mountedViews.clear();
          this.ui.updateAll();
          this.switchView('projects');
          this.ui.toast('Proyecto cerrado');
        });

        listEl.querySelectorAll('[data-cs-id]').forEach(item => {
          item.addEventListener('click', async () => {
            const cid = item.getAttribute('data-cs-id');
            pop.classList.add('hidden');
            if (cid === this.store.loadedCaseId) {
              this.switchView('dashboard');
              return;
            }
            await this.openProject(cid, this.activeView === 'projects' ? 'dashboard' : this.activeView);
          });
        });
      };

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const opening = pop.classList.contains('hidden');
        this.ui.closeOverlays();
        if (opening) {
          if (searchIn) searchIn.value = '';
          renderList();
          pop.classList.remove('hidden');
          setTimeout(() => searchIn?.focus(), 20);
        } else {
          pop.classList.add('hidden');
        }
      });
      searchIn?.addEventListener('input', renderList);
      window.addEventListener('click', (e) => { if (!wrap.contains(e.target)) pop.classList.add('hidden'); });

      document.getElementById('cs-new-case')?.addEventListener('click', async () => {
        const Cases = window.Grafos.Cases;
        if (!Cases) return;
        const name = prompt('Nombre del nuevo proyecto / investigación:', 'Nueva Investigación');
        if (name === null) return;
        pop.classList.add('hidden');
        await Cases.createCase(name.trim() || 'Nueva Investigación', null, { open: true });
        this._mountedViews.clear();
        this.pendingFitToView = true;
        this.ui.updateAll();
        this.switchView('dashboard');
        this.ui.toast(`Proyecto creado: ${name.trim() || 'Nueva Investigación'}`);
      });

      document.getElementById('cs-dup-case')?.addEventListener('click', async () => {
        const Cases = window.Grafos.Cases;
        if (!Cases) return;
        pop.classList.add('hidden');
        if (!this.store.loadedCaseId) {
          this.switchView('projects');
          this.ui.toast('Selecciona un proyecto para duplicar desde el Hub.');
          return;
        }
        await Cases.duplicateCase(this.store.loadedCaseId, { open: true });
        this._mountedViews.clear();
        this.ui.updateAll();
        this.renderActiveView(true);
        this.ui.toast('Proyecto duplicado y abierto');
      });

      document.getElementById('cs-manage-cases')?.addEventListener('click', () => {
        pop.classList.add('hidden');
        this.switchView('projects');
      });
    }

    bindCommandPalette() {
      const modal = document.getElementById('command-palette-modal');
      const input = document.getElementById('cmd-search-input');
      const resultsEl = document.getElementById('cmd-results');
      if (!modal || !input || !resultsEl) return;

      const renderResults = () => {
        const q = input.value.trim().toLowerCase();
        const viewEntries = Object.entries(VIEW_META).filter(([id, meta]) =>
          !q || `${meta.group} ${meta.title} ${id}`.toLowerCase().includes(q)
        );
        const nodes = this.store.graph.nodes.filter(n =>
          !q || `${n.label} ${n.subtitle || ''} ${n.type}`.toLowerCase().includes(q)
        ).slice(0, 12);

        let html = '';
        if (viewEntries.length) {
          html += `<div class="cmd-group-title">Apartados</div>`;
          html += viewEntries.map(([id, meta]) => `
            <button type="button" class="cmd-item" data-cmd-view="${esc(id)}">
              <span class="file-ext-pill">${esc(meta.group)}</span>
              <span class="cmd-item-label">${esc(meta.title)}</span>
              <span class="cmd-item-hint">Ir al apartado ↵</span>
            </button>
          `).join('');
        }
        if (nodes.length) {
          html += `<div class="cmd-group-title">Entidades en el caso (${nodes.length})</div>`;
          html += nodes.map(n => {
            const t = this.icons.TYPE_MAP[n.type];
            return `
              <button type="button" class="cmd-item" data-cmd-node="${esc(n.id)}">
                <span class="file-ext-pill">${esc(t?.label || n.type)}</span>
                <span class="cmd-item-label">${esc(n.label)}</span>
                <span class="cmd-item-hint">${esc(n.subtitle || 'Centrar en lienzo')}</span>
              </button>
            `;
          }).join('');
        }
        if (!html) html = '<div class="cs-empty" style="padding:18px;">Sin resultados para esta búsqueda.</div>';
        resultsEl.innerHTML = html;

        resultsEl.querySelectorAll('[data-cmd-view]').forEach(b => {
          b.addEventListener('click', () => { modal.classList.add('hidden'); this.switchView(b.getAttribute('data-cmd-view')); });
        });
        resultsEl.querySelectorAll('[data-cmd-node]').forEach(b => {
          b.addEventListener('click', () => { modal.classList.add('hidden'); this.jumpToNode(b.getAttribute('data-cmd-node')); });
        });
      };

      const openCmd = () => {
        this.ui.closeOverlays();
        input.value = '';
        renderResults();
        modal.classList.remove('hidden');
        setTimeout(() => input.focus(), 20);
      };

      document.getElementById('btn-open-cmd')?.addEventListener('click', openCmd);
      input.addEventListener('input', renderResults);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') resultsEl.querySelector('.cmd-item')?.click(); });
      window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'j')) {
          e.preventDefault();
          if (modal.classList.contains('hidden')) openCmd();
          else modal.classList.add('hidden');
        }
      });
    }

    // ------------------------------------------------------------------------
    // CANVAS HUDs: TIME-LAPSE PLAYBACK, BRIEFING MODE & STORYBOARD PLAYER
    // ------------------------------------------------------------------------
    bindCanvasHuds() {
      const tlpBtn = document.getElementById('btn-toggle-timelapse');
      const tlpBar = document.getElementById('timelapse-bar');
      const tlpSlider = document.getElementById('tlp-slider');
      const tlpPlay = document.getElementById('tlp-play');
      const tlpBadge = document.getElementById('tlp-date-badge');
      const tlpLabel = document.getElementById('tlp-event-label');

      const stopTimer = () => {
        if (this._timeLapseTimer) {
          clearInterval(this._timeLapseTimer);
          this._timeLapseTimer = null;
        }
        if (tlpPlay) tlpPlay.textContent = '▶ Reproducir';
      };

      const applyTimeLapseStep = (idx) => {
        if (!this._timeLapseEvents.length) return;
        const clamped = Math.max(0, Math.min(this._timeLapseEvents.length - 1, idx));
        const ev = this._timeLapseEvents[clamped];
        if (tlpSlider) tlpSlider.value = String(clamped);
        if (tlpBadge) tlpBadge.textContent = ev.date;
        if (tlpLabel) tlpLabel.textContent = ev.label;
        this.store.timeLapse = { active: true, cutoff: ev.date };
        this.canvas.render();
      };

      this.openTimeLapse = () => {
        const g = this.store.graph;
        const events = [];
        g.nodes.forEach(n => {
          if (n.eventDate) events.push({ date: n.eventDate.slice(0, 10), label: `Entidad: ${n.label}` });
        });
        g.edges.forEach(e => {
          if (e.eventDate) {
            const s = this.store.getNode(e.source);
            const t = this.store.getNode(e.target);
            events.push({ date: e.eventDate.slice(0, 10), label: `${s?.label || '?'} → ${t?.label || '?'}` });
          }
        });
        events.sort((a, b) => a.date.localeCompare(b.date));
        if (!events.length) {
          this.ui.toast('No hay nodos o conexiones con fecha para reproducir en Time-Lapse.');
          return;
        }
        this.switchView('canvas');
        this._timeLapseEvents = events;
        if (tlpSlider) {
          tlpSlider.min = '0';
          tlpSlider.max = String(events.length - 1);
        }
        tlpBar?.classList.remove('hidden');
        tlpBtn?.classList.add('active');
        applyTimeLapseStep(0);
      };

      const closeTimeLapse = () => {
        stopTimer();
        this.store.timeLapse = { active: false, cutoff: '' };
        tlpBar?.classList.add('hidden');
        tlpBtn?.classList.remove('active');
        this.canvas.render();
      };

      tlpBtn?.addEventListener('click', () => {
        if (tlpBar?.classList.contains('hidden')) this.openTimeLapse();
        else closeTimeLapse();
      });
      document.getElementById('tlp-close')?.addEventListener('click', closeTimeLapse);
      tlpSlider?.addEventListener('input', (e) => {
        stopTimer();
        applyTimeLapseStep(Number(e.target.value));
      });
      tlpPlay?.addEventListener('click', () => {
        if (this._timeLapseTimer) {
          stopTimer();
          return;
        }
        if (Number(tlpSlider.value) >= this._timeLapseEvents.length - 1) applyTimeLapseStep(0);
        tlpPlay.textContent = '⏸ Pausar';
        this._timeLapseTimer = setInterval(() => {
          const nxt = Number(tlpSlider.value) + 1;
          if (nxt >= this._timeLapseEvents.length) {
            stopTimer();
          } else {
            applyTimeLapseStep(nxt);
          }
        }, 950);
      });

      // Briefing / Presentation Mode
      const briefBtn = document.getElementById('btn-toggle-briefing');
      briefBtn?.addEventListener('click', () => {
        const viewCanvas = document.getElementById('view-canvas');
        if (!viewCanvas) return;
        const active = viewCanvas.classList.toggle('is-briefing');
        this.store.presentationMode = active;
        briefBtn.classList.toggle('active', active);
        this.ui.toast(active ? 'Modo Briefing activado (paneles ocultos)' : 'Modo Briefing desactivado');
      });

      // Storyboard HUD
      document.getElementById('sbh-prev')?.addEventListener('click', () => this.playStoryboard(this._storyboardIdx - 1));
      document.getElementById('sbh-next')?.addEventListener('click', () => this.playStoryboard(this._storyboardIdx + 1));
      document.getElementById('sbh-close')?.addEventListener('click', () => {
        document.getElementById('storyboard-hud')?.classList.add('hidden');
        this.store.highlightOverlay = null;
        this.ui.updateAll();
      });
    }

    playStoryboard(idx = 0) {
      const scenes = this.store.graph.storyboards || [];
      if (!scenes.length) {
        this.ui.toast('No hay escenas guardadas en el Storyboard.');
        return;
      }
      this._storyboardIdx = (idx + scenes.length) % scenes.length;
      const sc = scenes[this._storyboardIdx];
      this.switchView('canvas');
      document.getElementById('storyboard-hud')?.classList.remove('hidden');
      document.getElementById('sbh-title').textContent = sc.title || `Escena ${this._storyboardIdx + 1}`;
      document.getElementById('sbh-desc').textContent = sc.description || '';
      document.getElementById('sbh-step').textContent = `${this._storyboardIdx + 1} / ${scenes.length}`;

      this.store.highlightOverlay = sc.nodeIds?.length
        ? { nodeIds: new Set(sc.nodeIds), label: `Storyboard: ${sc.title}` }
        : null;
      this.ui.updateAll();

      requestAnimationFrame(() => {
        if (sc.focusCenter) {
          const rect = this.canvas.svg.getBoundingClientRect();
          const z = sc.focusCenter.zoom || 1;
          this.canvas.setViewport(rect.width / 2 - sc.focusCenter.x * z, rect.height / 2 - sc.focusCenter.y * z, z);
        } else if (sc.nodeIds?.length) {
          this.canvas.centerOnNode(sc.nodeIds[0]);
        }
      });
    }

    switchView(viewId, { silent = false, fit = false } = {}) {
      if (!VIEW_META[viewId]) viewId = 'dashboard';
      this.activeView = viewId;
      try { localStorage.setItem(ACTIVE_VIEW_KEY, viewId); } catch { /* ignore */ }

      document.querySelectorAll('.dash-view').forEach(sec => {
        sec.classList.toggle('hidden', sec.getAttribute('data-view') !== viewId);
      });
      document.querySelectorAll('[data-nav-view]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-nav-view') === viewId);
      });

      const meta = VIEW_META[viewId];
      const badge = document.getElementById('current-view-badge');
      if (badge) badge.textContent = `${meta.group.toUpperCase()} / ${meta.title.toUpperCase()}`;

      if (viewId === 'canvas') {
        this.canvas.render();
        if (fit || this.pendingFitToView) {
          this.pendingFitToView = false;
          requestAnimationFrame(() => this.canvas.fitToView());
        }
      } else {
        this.renderActiveView(false);
      }

      if (!silent) this.ui.closeOverlays();
    }

    jumpToNode(nodeId) {
      if (!nodeId) return;
      this.switchView('canvas');
      this.store.selectSingle('nodes', nodeId);
      requestAnimationFrame(() => this.canvas.centerOnNode(nodeId));
    }

    updateCaseSwitcher() {
      const av = document.getElementById('case-switcher-avatar');
      const nm = document.getElementById('case-switcher-name');
      const sub = document.getElementById('case-switcher-sub');
      if (!this.store.loadedCaseId) {
        if (av) av.textContent = 'P';
        if (nm) nm.textContent = 'Sin proyecto abierto';
        if (sub) sub.textContent = 'Elegir desde Proyectos';
        return;
      }
      const g = this.store.graph;
      const title = g.projectTitle || 'Investigación Sin Título';
      if (av) av.textContent = getInitial(title);
      if (nm) nm.textContent = title;
      if (sub) sub.textContent = `${g.nodes.length} nodos · ${g.edges.length} enlaces`;
    }

    updateNavBadges() {
      const g = this.store.graph;
      const Cases = window.Grafos.Cases;
      const hasProj = Boolean(this.store.loadedCaseId);
      const shotCount = hasProj
        ? g.nodes.filter(n => n.shape === 'screenshot').length + g.nodes.reduce((acc, n) => acc + (n.evidences ? n.evidences.length : 0), 0)
        : 0;
      const fileCount = hasProj
        ? g.nodes.filter(n => n.shape === 'file').length + g.nodes.reduce((acc, n) => acc + (n.attachments ? n.attachments.length : 0), 0)
        : 0;
      const datedCount = hasProj
        ? g.nodes.filter(n => n.eventDate).length + g.edges.filter(e => e.eventDate).length
        : 0;

      const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val); };
      setTxt('nav-badge-nodes', hasProj ? g.nodes.length : 0);
      setTxt('nav-badge-events', datedCount);
      setTxt('nav-badge-shots', shotCount);
      setTxt('nav-badge-files', fileCount);
      if (Cases) {
        Cases.loadMeta();
        const activeCount = Cases.getActiveCases().length;
        setTxt('nav-badge-cases', activeCount);
        setTxt('nav-badge-projects', activeCount);
      }

      document.querySelectorAll('[data-nav-view]').forEach(btn => {
        const vid = btn.getAttribute('data-nav-view');
        btn.classList.toggle('nav-needs-project', !hasProj && CASE_SCOPED_VIEWS.has(vid));
      });
    }

    refresh() {
      this.updateCaseSwitcher();
      this.updateNavBadges();
      if (this.activeView !== 'canvas') this.renderActiveView(false);
    }

    renderNoProjectPrompt(host) {
      if (!host) return;
      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-card" style="max-width:620px;margin:40px auto;text-align:center;padding:28px;">
            <div class="dash-card-head" style="justify-content:center;"><h2>Ningún Proyecto Abierto</h2></div>
            <p class="export-card-desc">Para explorar entidades, hipótesis ACH, cronología o evidencias, primero abre un caso desde el <strong>Centro de Proyectos</strong> o crea uno nuevo.</p>
            <div class="btn-row" style="justify-content:center;margin-top:8px;">
              <button type="button" id="nop-go-projects" class="tb-btn tb-btn-primary">Ir al Centro de Proyectos →</button>
              <button type="button" id="nop-create-now" class="tb-btn">+ Crear Proyecto Rápido</button>
            </div>
          </div>
        </div>
      `;
      host.querySelector('#nop-go-projects')?.addEventListener('click', () => this.switchView('projects'));
      host.querySelector('#nop-create-now')?.addEventListener('click', async () => {
        const name = prompt('Nombre del nuevo proyecto:', 'Nueva Investigación');
        if (name === null) return;
        await window.Grafos.Cases.createCase(name.trim() || 'Nueva Investigación', null, { open: true });
        this._mountedViews.clear();
        this.ui.updateAll();
        this.switchView('dashboard');
      });
    }

    renderActiveView(forceStateful = false) {
      const v = this.activeView;
      if (v === 'projects') {
        this.renderProjectsView();
        return;
      }
      if (!this.store.loadedCaseId && CASE_SCOPED_VIEWS.has(v)) {
        this.renderNoProjectPrompt(document.getElementById(`view-${v}`));
        return;
      }
      if (v === 'dashboard') this.renderDashboardView();
      else if (v === 'entities') this.renderEntitiesView();
      else if (v === 'ach') this.renderAchView();
      else if (v === 'timeline') this.renderTimelineView();
      else if (v === 'diff') this.renderDiffView();
      else if (v === 'intel') this.renderIntelView();
      else if (v === 'storyboards') this.renderStoryboardsView();
      else if (v === 'screenshots') this.renderScreenshotsView();
      else if (v === 'files') this.renderFilesView();
      else if (v === 'export') this.renderExportView();
      else if (v === 'cases' && (forceStateful || !this._mountedViews.has('cases'))) {
        this._mountedViews.add('cases');
        this.renderCasesView();
      } else if (v === 'crypto' && (forceStateful || !this._mountedViews.has('crypto'))) {
        this._mountedViews.add('crypto');
        this.renderCryptoView();
      } else if (v === 'importers' && (forceStateful || !this._mountedViews.has('importers'))) {
        this._mountedViews.add('importers');
        this.renderImportersView();
      } else if (v === 'calc' && (forceStateful || !this._mountedViews.has('calc'))) {
        this._mountedViews.add('calc');
        this.renderCalcView();
      } else if (v === 'settings') {
        if (forceStateful || !this._mountedViews.has('settings')) {
          this._mountedViews.add('settings');
          this.renderSettingsView();
        } else {
          this.updateSettingsRedactCard();
        }
      }
    }

    // ------------------------------------------------------------------------
    // 0. MAIN PROJECTS HUB (HOME DASHBOARD)
    // ------------------------------------------------------------------------
    renderProjectsView() {
      const host = document.getElementById('view-projects');
      const Cases = window.Grafos.Cases;
      if (!host || !Cases) return;
      Cases.loadMeta();

      const st = this.projectsState;
      const activeCases = Cases.getActiveCases();
      const trashedCases = Cases.getTrashedCases();
      const folders = Cases.getFolders();
      const folderMap = new Map(folders.map(f => [f.id, f]));
      const pinnedCount = activeCases.filter(c => c.pinned).length;
      const unfiledCount = activeCases.filter(c => !c.folderId).length;
      const isTrash = st.folderFilter === 'trash';

      // Filter list
      let list = isTrash ? [...trashedCases] : [...activeCases];
      if (!isTrash) {
        if (st.folderFilter === 'pinned') list = list.filter(c => c.pinned);
        else if (st.folderFilter === 'unfiled') list = list.filter(c => !c.folderId);
        else if (st.folderFilter !== 'all') list = list.filter(c => c.folderId === st.folderFilter);
      }

      const q = st.q.trim().toLowerCase();
      if (q) {
        list = list.filter(c => {
          const fname = c.folderId ? (folderMap.get(c.folderId)?.name || '') : '';
          return `${c.title} ${fname}`.toLowerCase().includes(q);
        });
      }

      // Sort (pinned first unless inside trash)
      list.sort((a, b) => {
        if (!isTrash && Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        if (st.sort === 'name') return String(a.title || '').localeCompare(String(b.title || ''));
        if (st.sort === 'nodes') return (b.stats?.nodes || 0) - (a.stats?.nodes || 0);
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });

      const folderItemsHtml = folders.map(f => {
        const cnt = activeCases.filter(c => c.folderId === f.id).length;
        const activeCls = st.folderFilter === f.id ? 'active' : '';
        return `
          <div class="proj-folder-row ${activeCls}">
            <button type="button" class="proj-folder-btn" data-proj-fld="${esc(f.id)}">
              <span class="proj-fld-dot" style="background:${esc(f.color || '#22d3ee')}"></span>
              <span class="proj-fld-name">${esc(f.name)}</span>
              <span class="nav-item-badge">${cnt}</span>
            </button>
            <button type="button" class="proj-fld-mini" data-fld-rename="${esc(f.id)}" title="Renombrar carpeta">✎</button>
            <button type="button" class="proj-fld-mini danger" data-fld-del="${esc(f.id)}" title="Eliminar carpeta">&times;</button>
          </div>
        `;
      }).join('');

      const builtins = window.Grafos.BUILTIN_TEMPLATES || [];
      const customs = Cases.getCustomTemplates() || [];
      const tplOpts = [
        `<option value="blank">Proyecto en blanco</option>`,
        `<option value="demo">Caso Demo Completo (OSINT + Cripto)</option>`,
        ...builtins.map(t => `<option value="b:${esc(t.id)}">Plantilla: ${esc(t.name)}</option>`),
        ...customs.map(t => `<option value="c:${esc(t.id)}">Mi Plantilla: ${esc(t.name)}</option>`)
      ].join('');

      const folderSelectOpts = (selectedId) => [
        `<option value="" ${!selectedId ? 'selected' : ''}>Sin carpeta</option>`,
        ...folders.map(f => `<option value="${esc(f.id)}" ${selectedId === f.id ? 'selected' : ''}>📁 ${esc(f.name)}</option>`)
      ].join('');

      const cardsHtml = list.map(c => {
        const fld = c.folderId ? folderMap.get(c.folderId) : null;
        const isCurrent = c.id === this.store.loadedCaseId;
        const s = c.stats || { nodes: 0, edges: 0, evidences: 0, highRisk: 0, tlpRed: 0 };
        if (isTrash) {
          return `
            <div class="proj-card is-trashed">
              <div class="proj-card-top">
                <span class="tlp-pill tlp-red">EN PAPELERA</span>
                ${fld ? `<span class="proj-fld-pill" style="border-color:${esc(fld.color)}">${esc(fld.name)}</span>` : ''}
              </div>
              <div class="proj-card-title">${esc(c.title)}</div>
              <div class="proj-card-metrics">
                <span><strong>${s.nodes}</strong> nodos</span>
                <span><strong>${s.edges}</strong> enlaces</span>
                <span><strong>${s.evidences}</strong> evid.</span>
              </div>
              <div class="proj-card-date">Eliminado: ${new Date(c.trashedAt).toLocaleString()}</div>
              <div class="proj-card-actions">
                <button type="button" class="tb-btn btn-sm tb-btn-primary proj-restore" data-pid="${esc(c.id)}">Restaurar</button>
                <button type="button" class="tb-btn btn-sm tb-btn-danger proj-purge" data-pid="${esc(c.id)}">Eliminar definitivo</button>
              </div>
            </div>
          `;
        }
        return `
          <div class="proj-card ${isCurrent ? 'is-open-proj' : ''}">
            <div class="proj-card-top">
              <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                <button type="button" class="proj-pin-btn ${c.pinned ? 'is-pinned' : ''}" data-proj-pin="${esc(c.id)}" title="${c.pinned ? 'Desfijar' : 'Fijar arriba'}">${c.pinned ? '★' : '☆'}</button>
                ${fld
                  ? `<span class="proj-fld-pill" style="border-color:${esc(fld.color)}"><span class="proj-fld-dot" style="background:${esc(fld.color)}"></span>${esc(fld.name)}</span>`
                  : `<span class="proj-fld-pill">Sin carpeta</span>`}
              </div>
              <div style="display:flex;align-items:center;gap:4px;">
                ${isCurrent ? '<span class="cs-active-tag">ABIERTO</span>' : ''}
                ${s.tlpRed > 0 ? `<span class="tlp-pill tlp-red">${s.tlpRed} RED</span>` : ''}
              </div>
            </div>

            <button type="button" class="proj-card-title-btn proj-open-dash" data-pid="${esc(c.id)}">${esc(c.title)}</button>

            <div class="proj-card-metrics">
              <span><strong>${s.nodes}</strong> nodos</span>
              <span><strong>${s.edges}</strong> enlaces</span>
              <span><strong>${s.evidences}</strong> evid.</span>
              <span><strong>${s.highRisk}</strong> riesgo≥80</span>
            </div>

            <div class="proj-card-date">Actualizado: ${new Date(c.updatedAt).toLocaleString()}</div>

            <div class="proj-card-move">
              <select class="field-select proj-move-sel" data-pid="${esc(c.id)}" title="Mover a carpeta">
                ${folderSelectOpts(c.folderId)}
              </select>
            </div>

            <div class="proj-card-actions">
              <button type="button" class="tb-btn btn-sm tb-btn-primary proj-open-dash" data-pid="${esc(c.id)}">Abrir</button>
              <button type="button" class="tb-btn btn-sm proj-open-canvas" data-pid="${esc(c.id)}" title="Abrir directo en Lienzo">Lienzo</button>
              <button type="button" class="tb-btn btn-sm proj-dup" data-pid="${esc(c.id)}" title="Duplicar proyecto">Duplicar</button>
              <button type="button" class="tb-btn btn-sm proj-rename" data-pid="${esc(c.id)}" title="Renombrar">✎</button>
              <button type="button" class="tb-btn btn-sm proj-export" data-pid="${esc(c.id)}" title="Exportar .grafos.json">↓</button>
              <button type="button" class="tb-btn btn-sm tb-btn-danger proj-trash" data-pid="${esc(c.id)}" title="Mover a Papelera"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg></button>
            </div>
          </div>
        `;
      }).join('');

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Centro de Proyectos OSINT</h1>
              <p class="dash-subtitle">${activeCases.length} proyecto(s) activo(s) · ${folders.length} carpeta(s) · ${trashedCases.length} en papelera</p>
            </div>
            <div class="dash-header-actions">
              <button type="button" id="proj-btn-new-folder" class="tb-btn">+ Nueva Carpeta</button>
              <button type="button" id="proj-btn-import-json" class="tb-btn">Importar JSON</button>
              <button type="button" id="proj-btn-import-enc" class="tb-btn">Importar Cifrado</button>
              <button type="button" id="proj-btn-backup-ws" class="tb-btn" title="Exportar respaldo completo del workspace (.grafos-workspace.json)">Backup Workspace</button>
              <button type="button" id="proj-btn-restore-ws" class="tb-btn" title="Restaurar workspace desde archivo .grafos-workspace.json">Restaurar Workspace</button>
              <button type="button" id="proj-btn-toggle-create" class="tb-btn tb-btn-primary">+ Nuevo Proyecto</button>
            </div>
          </div>

          <!-- Inline Project Creator -->
          <div id="proj-creator-box" class="dash-card proj-creator-box ${st.showCreator ? '' : 'hidden'}">
            <div class="dash-card-head">
              <h2>Crear Nuevo Proyecto</h2>
              <button type="button" id="proj-creator-close" class="modal-close">&times;</button>
            </div>
            <div class="proj-creator-grid">
              <div>
                <label class="field-label">Nombre del proyecto</label>
                <input id="proj-new-title" type="text" class="field-input" placeholder="Ej: Operación Red Norte, Caso #204...">
              </div>
              <div>
                <label class="field-label">Carpeta destino</label>
                <select id="proj-new-folder" class="field-select">${folderSelectOpts(st.folderFilter !== 'all' && st.folderFilter !== 'pinned' && st.folderFilter !== 'unfiled' && st.folderFilter !== 'trash' ? st.folderFilter : '')}</select>
              </div>
              <div>
                <label class="field-label">Base / Plantilla</label>
                <select id="proj-new-tpl" class="field-select">${tplOpts}</select>
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
              <button type="button" id="proj-create-stay" class="tb-btn">Crear en Hub</button>
              <button type="button" id="proj-create-open" class="tb-btn tb-btn-primary">Crear y Abrir →</button>
            </div>
          </div>

          <div class="projects-layout">
            <!-- Left Folders & Views Rail -->
            <aside class="proj-folders-rail">
              <div class="proj-rail-section">
                <button type="button" class="proj-rail-btn ${st.folderFilter === 'all' ? 'active' : ''}" data-proj-fld="all">
                  <span>Todos los Proyectos</span>
                  <span class="nav-item-badge">${activeCases.length}</span>
                </button>
                <button type="button" class="proj-rail-btn ${st.folderFilter === 'pinned' ? 'active' : ''}" data-proj-fld="pinned">
                  <span>★ Fijados</span>
                  <span class="nav-item-badge">${pinnedCount}</span>
                </button>
                <button type="button" class="proj-rail-btn ${st.folderFilter === 'unfiled' ? 'active' : ''}" data-proj-fld="unfiled">
                  <span>Sin Carpeta</span>
                  <span class="nav-item-badge">${unfiledCount}</span>
                </button>
              </div>

              <div class="proj-rail-head">
                <span>Carpetas (${folders.length})</span>
                <button type="button" id="proj-rail-add-fld" class="proj-fld-mini" title="Crear carpeta">+</button>
              </div>
              <div class="proj-rail-section">
                ${folderItemsHtml || '<div class="field-label" style="padding:4px 6px;">Sin carpetas aún.</div>'}
              </div>

              <div class="proj-rail-sep"></div>
              <button type="button" class="proj-rail-btn proj-trash-btn ${isTrash ? 'active' : ''}" data-proj-fld="trash">
                <span style="display:inline-flex;align-items:center;gap:6px;"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg>Papelera</span>
                <span class="nav-item-badge" style="${trashedCases.length ? 'background:var(--accent-coral);color:var(--text-ink);border-color:#000;' : ''}">${trashedCases.length}</span>
              </button>
            </aside>

            <!-- Right Projects Grid/List -->
            <div class="proj-main-col">
              <div class="proj-crosscase-bar">
                <div class="proj-crosscase-input-wrap">
                  <input id="proj-crosscase-q" type="text" class="field-input" value="${esc(st.crossQuery || '')}" placeholder="Búsqueda Cross-Case: IP, wallet, @usuario, dominio o nota en todos tus proyectos...">
                  <button type="button" id="proj-crosscase-go" class="tb-btn tb-btn-primary">Buscar en Todo el Workspace</button>
                  ${st.crossResults !== null ? '<button type="button" id="proj-crosscase-clear" class="tb-btn btn-sm">Limpiar</button>' : ''}
                </div>
                <div id="proj-crosscase-results"></div>
              </div>

              <div class="dash-filter-bar">
                <input id="proj-filter-q" type="text" class="field-input" style="flex:1;min-width:200px;" value="${esc(st.q)}" placeholder="Buscar proyectos o carpetas...">
                <select id="proj-sort-sel" class="field-select" style="width:170px;">
                  <option value="updated" ${st.sort === 'updated' ? 'selected' : ''}>Orden: Más recientes</option>
                  <option value="name" ${st.sort === 'name' ? 'selected' : ''}>Orden: Nombre (A–Z)</option>
                  <option value="nodes" ${st.sort === 'nodes' ? 'selected' : ''}>Orden: Más entidades</option>
                </select>
                <div style="display:flex;gap:4px;">
                  <button type="button" class="tb-btn btn-sm ${st.viewMode === 'grid' ? 'active' : ''}" data-proj-vmode="grid">Cuadrícula</button>
                  <button type="button" class="tb-btn btn-sm ${st.viewMode === 'list' ? 'active' : ''}" data-proj-vmode="list">Lista</button>
                </div>
                ${isTrash && trashedCases.length ? '<button type="button" id="proj-empty-trash" class="tb-btn btn-sm tb-btn-danger">Vaciar Papelera</button>' : ''}
              </div>

              ${isTrash && trashedCases.length ? `<div class="crypto-hint-box">Los proyectos en la Papelera no aparecen en tu espacio de trabajo hasta que los restaures o elimines definitivamente.</div>` : ''}

              <div class="${st.viewMode === 'list' ? 'proj-list' : 'proj-grid'}">
                ${cardsHtml || `<div class="dash-card" style="grid-column:1/-1;"><div class="dash-empty-inline">${isTrash ? 'La Papelera está vacía.' : 'No hay proyectos en esta vista. Haz clic en <strong>+ Nuevo Proyecto</strong> para empezar.'}</div></div>`}
              </div>
            </div>
          </div>
        </div>
      `;

      // Creator toggle & submit
      host.querySelector('#proj-btn-toggle-create')?.addEventListener('click', () => {
        st.showCreator = !st.showCreator;
        this.renderProjectsView();
        if (st.showCreator) setTimeout(() => host.querySelector('#proj-new-title')?.focus(), 20);
      });
      host.querySelector('#proj-creator-close')?.addEventListener('click', () => {
        st.showCreator = false;
        this.renderProjectsView();
      });

      const createFromForm = async (openAfter) => {
        const titleIn = host.querySelector('#proj-new-title')?.value.trim();
        const fldId = host.querySelector('#proj-new-folder')?.value || null;
        const tplKey = host.querySelector('#proj-new-tpl')?.value || 'blank';
        let baseGraph = null;
        let defaultTitle = 'Nueva Investigación';
        if (tplKey === 'demo') {
          baseGraph = window.Grafos.createDemoGraph();
          defaultTitle = baseGraph.projectTitle;
        } else if (tplKey.startsWith('b:')) {
          const t = builtins.find(x => x.id === tplKey.slice(2));
          if (t) { baseGraph = t.build(); defaultTitle = t.name; }
        } else if (tplKey.startsWith('c:')) {
          const t = customs.find(x => x.id === tplKey.slice(2));
          if (t) { baseGraph = t.graph; defaultTitle = t.name; }
        }
        const finalTitle = titleIn || defaultTitle;
        st.showCreator = false;
        const newId = await Cases.createCase(finalTitle, baseGraph, { open: openAfter, folderId: fldId });
        this.ui.updateAll();
        if (openAfter) {
          this._mountedViews.clear();
          this.pendingFitToView = true;
          this.switchView('dashboard');
          this.ui.toast(`Proyecto abierto: ${finalTitle}`);
        } else {
          if (fldId) st.folderFilter = fldId;
          this.renderProjectsView();
          this.ui.toast(`Proyecto creado: ${finalTitle} (${newId.slice(-4)})`);
        }
      };
      host.querySelector('#proj-create-stay')?.addEventListener('click', () => createFromForm(false));
      host.querySelector('#proj-create-open')?.addEventListener('click', () => createFromForm(true));

      // Folder creation / rename / delete
      const promptNewFolder = () => {
        const name = prompt('Nombre de la nueva carpeta:');
        if (!name || !name.trim()) return;
        const color = FOLDER_COLORS[folders.length % FOLDER_COLORS.length];
        const created = Cases.createFolder(name.trim(), color);
        if (created) st.folderFilter = created.id;
        this.renderProjectsView();
        this.ui.toast(`Carpeta creada: ${name.trim()}`);
      };
      host.querySelector('#proj-btn-new-folder')?.addEventListener('click', promptNewFolder);
      host.querySelector('#proj-rail-add-fld')?.addEventListener('click', promptNewFolder);

      host.querySelectorAll('[data-fld-rename]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const fid = b.getAttribute('data-fld-rename');
        const cur = folderMap.get(fid);
        const nextName = prompt('Nuevo nombre de la carpeta:', cur?.name || '');
        if (nextName && nextName.trim()) {
          Cases.renameFolder(fid, nextName.trim());
          this.renderProjectsView();
        }
      }));
      host.querySelectorAll('[data-fld-del]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const fid = b.getAttribute('data-fld-del');
        if (!confirm('¿Eliminar esta carpeta? Los proyectos pasarán a "Sin Carpeta".')) return;
        Cases.deleteFolder(fid);
        if (st.folderFilter === fid) st.folderFilter = 'all';
        this.renderProjectsView();
      }));

      // Imports & Workspace Backup/Restore
      host.querySelector('#proj-btn-import-json')?.addEventListener('click', () => document.getElementById('file-import-project-hub')?.click());
      host.querySelector('#proj-btn-import-enc')?.addEventListener('click', () => document.getElementById('file-import-enc-hub')?.click());
      host.querySelector('#proj-btn-backup-ws')?.addEventListener('click', async () => {
        try {
          const bundle = await Cases.exportWorkspaceBundle();
          const json = JSON.stringify(bundle, null, 2);
          const stamp = new Date().toISOString().slice(0, 10);
          const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `grafos-workspace-${stamp}.grafos-workspace.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          this.ui.toast(`Backup Workspace exportado (${bundle.meta.cases.length} proyecto(s), ${bundle.meta.folders.length} carpeta(s))`);
        } catch (err) {
          this.ui.toast(err?.message || 'Error al exportar workspace');
        }
      });
      host.querySelector('#proj-btn-restore-ws')?.addEventListener('click', () => document.getElementById('file-import-workspace-hub')?.click());

      // Cross-case global search
      const renderCrossCase = () => {
        const resBox = host.querySelector('#proj-crosscase-results');
        if (!resBox) return;
        if (st.crossResults === null) {
          resBox.innerHTML = '';
          return;
        }
        const totalMatches = st.crossResults.reduce((acc, r) => acc + r.matches.length, 0);
        if (!st.crossResults.length) {
          resBox.innerHTML = `<div class="proj-cc-panel"><div class="dash-empty-inline">Sin coincidencias para "<strong>${esc(st.crossQuery)}</strong>" en proyectos activos.</div></div>`;
          return;
        }
        const groupsHtml = st.crossResults.map(r => {
          const ce = r.caseEntry;
          const fld = ce.folderId ? folderMap.get(ce.folderId) : null;
          const matchesHtml = r.matches.map(m => `
            <button type="button" class="proj-cc-match-btn" data-cc-pid="${esc(ce.id)}" data-cc-nid="${esc(m.nodeId)}">
              <span class="file-ext-pill">${esc(this.icons.TYPE_MAP[m.type]?.label || m.type)}</span>
              <span class="proj-cc-match-label">${esc(m.label)}</span>
              ${m.subtitle ? `<span class="proj-cc-match-sub">${esc(m.subtitle)}</span>` : ''}
              <span class="tlp-pill ${tlpClass(m.tlp)}" style="margin-left:auto;">${esc(m.tlp || 'CLEAR')}</span>
            </button>
          `).join('');
          return `
            <div class="proj-cc-case">
              <div class="proj-cc-case-head">
                <button type="button" class="proj-cc-case-open" data-cc-case="${esc(ce.id)}">${ce.pinned ? '★ ' : ''}${esc(ce.title)}</button>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  ${fld ? `<span class="proj-fld-pill" style="border-color:${esc(fld.color)}">${esc(fld.name)}</span>` : ''}
                  ${r.titleMatched ? '<span class="file-ext-pill">TÍTULO</span>' : ''}
                  <span class="nav-item-badge">${r.matches.length} entidad(es)</span>
                </div>
              </div>
              ${matchesHtml ? `<div class="proj-cc-matches">${matchesHtml}</div>` : ''}
            </div>
          `;
        }).join('');

        resBox.innerHTML = `
          <div class="proj-cc-panel">
            <div class="proj-cc-summary">
              <span><strong>${st.crossResults.length}</strong> proyecto(s) · <strong>${totalMatches}</strong> entidad(es) coincidente(s) para "<code>${esc(st.crossQuery)}</code>"</span>
            </div>
            <div class="proj-cc-groups">${groupsHtml}</div>
          </div>
        `;

        resBox.querySelectorAll('[data-cc-case]').forEach(btn => btn.addEventListener('click', () => {
          this.openProject(btn.getAttribute('data-cc-case'), 'dashboard');
        }));
        resBox.querySelectorAll('[data-cc-pid]').forEach(btn => btn.addEventListener('click', async () => {
          const pid = btn.getAttribute('data-cc-pid');
          const nid = btn.getAttribute('data-cc-nid');
          await Cases.switchCase(pid);
          this._mountedViews.clear();
          this.pendingFitToView = false;
          this.ui.updateAll();
          this.jumpToNode(nid);
          this.ui.toast(`Saltando a entidad en "${this.store.graph.projectTitle}"`);
        }));
      };
      renderCrossCase();

      const runCrossSearch = async () => {
        const qVal = (host.querySelector('#proj-crosscase-q')?.value || '').trim();
        st.crossQuery = qVal;
        if (!qVal) {
          st.crossResults = null;
          this.renderProjectsView();
          return;
        }
        st.crossResults = await Cases.searchAcrossAllCases(qVal);
        this.renderProjectsView();
      };
      host.querySelector('#proj-crosscase-go')?.addEventListener('click', runCrossSearch);
      host.querySelector('#proj-crosscase-q')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); runCrossSearch(); }
      });
      host.querySelector('#proj-crosscase-clear')?.addEventListener('click', () => {
        st.crossQuery = '';
        st.crossResults = null;
        this.renderProjectsView();
      });

      // Filters & view controls
      host.querySelectorAll('[data-proj-fld]').forEach(b => b.addEventListener('click', () => {
        st.folderFilter = b.getAttribute('data-proj-fld');
        this.renderProjectsView();
      }));
      const qIn = host.querySelector('#proj-filter-q');
      qIn?.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        st.q = e.target.value;
        this.renderProjectsView();
        const nxt = host.querySelector('#proj-filter-q');
        if (nxt) { nxt.focus(); nxt.setSelectionRange(pos, pos); }
      });
      host.querySelector('#proj-sort-sel')?.addEventListener('change', (e) => { st.sort = e.target.value; this.renderProjectsView(); });
      host.querySelectorAll('[data-proj-vmode]').forEach(b => b.addEventListener('click', () => {
        st.viewMode = b.getAttribute('data-proj-vmode');
        this.renderProjectsView();
      }));

      // Trash actions
      host.querySelector('#proj-empty-trash')?.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar definitivamente los ${trashedCases.length} proyecto(s) de la Papelera? Esta acción no se puede deshacer.`)) return;
        const cnt = await Cases.emptyTrash();
        this.ui.updateAll();
        this.ui.toast(`Papelera vaciada (${cnt})`);
      });
      host.querySelectorAll('.proj-restore').forEach(b => b.addEventListener('click', () => {
        Cases.restoreCase(b.getAttribute('data-pid'));
        this.ui.updateAll();
        this.ui.toast('Proyecto restaurado');
      }));
      host.querySelectorAll('.proj-purge').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('¿Eliminar definitivamente este proyecto?')) return;
        await Cases.deleteCase(b.getAttribute('data-pid'));
        this.ui.updateAll();
        this.ui.toast('Proyecto eliminado definitivamente');
      }));

      // Active card actions
      host.querySelectorAll('.proj-pin-btn').forEach(b => b.addEventListener('click', () => {
        Cases.togglePinCase(b.getAttribute('data-proj-pin'));
        this.renderProjectsView();
      }));
      host.querySelectorAll('.proj-open-dash').forEach(b => b.addEventListener('click', () => this.openProject(b.getAttribute('data-pid'), 'dashboard')));
      host.querySelectorAll('.proj-open-canvas').forEach(b => b.addEventListener('click', () => this.openProject(b.getAttribute('data-pid'), 'canvas')));
      host.querySelectorAll('.proj-dup').forEach(b => b.addEventListener('click', async () => {
        await Cases.duplicateCase(b.getAttribute('data-pid'), { open: false });
        this.ui.updateAll();
        this.ui.toast('Proyecto duplicado');
      }));
      host.querySelectorAll('.proj-move-sel').forEach(sel => sel.addEventListener('change', (e) => {
        Cases.moveCaseToFolder(sel.getAttribute('data-pid'), e.target.value || null);
        this.renderProjectsView();
        this.ui.toast('Carpeta actualizada');
      }));
      host.querySelectorAll('.proj-rename').forEach(b => b.addEventListener('click', async () => {
        const pid = b.getAttribute('data-pid');
        const cur = Cases.meta.cases.find(x => x.id === pid);
        const nxt = prompt('Nuevo nombre del proyecto:', cur?.title || '');
        if (nxt && nxt.trim()) {
          await Cases.renameCase(pid, nxt.trim());
          this.ui.updateAll();
          this.ui.toast('Proyecto renombrado');
        }
      }));
      host.querySelectorAll('.proj-export').forEach(b => b.addEventListener('click', async () => {
        const pid = b.getAttribute('data-pid');
        const data = (this.store.loadedCaseId === pid) ? this.store.graph : await Cases.loadCaseData(pid);
        if (!data) return;
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
        const safeName = String(data.projectTitle || 'proyecto').toLowerCase().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'proyecto';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `${safeName}.grafos.json`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        this.ui.toast('JSON exportado');
      }));
      host.querySelectorAll('.proj-trash').forEach(b => b.addEventListener('click', async () => {
        await Cases.trashCase(b.getAttribute('data-pid'));
        this.ui.updateAll();
        this.ui.toast('Movido a la Papelera');
      }));
    }

    // ------------------------------------------------------------------------
    // 1. DASHBOARD OVERVIEW
    // ------------------------------------------------------------------------
    renderDashboardView() {
      const host = document.getElementById('view-dashboard');
      if (!host) return;
      const g = this.store.graph;
      const Intel = window.Grafos.Intel;
      const Net = window.Grafos.Net || window.Grafos.Crypto;
      const netSettings = Net ? Net.loadSettings() : { onlineMode: false };

      const shotCount = g.nodes.filter(n => n.shape === 'screenshot').length +
        g.nodes.reduce((acc, n) => acc + (n.evidences ? n.evidences.length : 0), 0);
      const fileCount = g.nodes.filter(n => n.shape === 'file').length +
        g.nodes.reduce((acc, n) => acc + (n.attachments ? n.attachments.length : 0), 0);
      const totalEvidences = shotCount + fileCount;

      g.tasks = g.tasks || [];
      const doneTasks = g.tasks.filter(t => t.done).length;
      const taskPct = g.tasks.length ? Math.round((doneTasks / g.tasks.length) * 100) : 0;

      const avgRisk = g.nodes.length ? Math.round(g.nodes.reduce((s, n) => s + (Number(n.risk) || 0), 0) / g.nodes.length) : 0;
      const highRiskCount = g.nodes.filter(n => (Number(n.risk) || 0) >= 80).length;
      const sensitiveCount = g.nodes.filter(n => n.tlp === 'RED' || n.sensitive).length;

      const struct = Intel ? Intel.analyzeGraphStructure(g) : { hubs: [], clusters: [], cycles: [], orphans: [], correlations: [] };
      const unlinkedCorrs = struct.correlations.filter(c => !c.alreadyConnected).length;

      const catCounts = {};
      g.nodes.forEach(n => {
        const t = this.icons.TYPE_MAP[n.type];
        const cid = t ? t.category : 'evidence';
        catCounts[cid] = (catCounts[cid] || 0) + 1;
      });
      const catEntries = Object.entries(catCounts).sort((a, b) => b[1] - a[1]);
      const catMax = catEntries[0]?.[1] || 1;
      const catBarsHtml = catEntries.length ? catEntries.map(([cid, cnt]) => {
        const cat = this.icons.CAT_MAP[cid] || { name: cid, color: '#22d3ee' };
        const pct = Math.round((cnt / catMax) * 100);
        return `
          <div class="dash-bar-row">
            <span class="dash-bar-label"><span class="palette-cat-dot" style="background:${cat.color}"></span>${esc(cat.name)}</span>
            <div class="dash-bar-track"><div class="dash-bar-fill" style="width:${pct}%;background:${cat.color}"></div></div>
            <strong class="dash-bar-num">${cnt}</strong>
          </div>
        `;
      }).join('') : '<div class="dash-empty-inline">Sin entidades registradas en el caso.</div>';

      const tlpCounts = { CLEAR: 0, GREEN: 0, AMBER: 0, RED: 0 };
      g.nodes.forEach(n => { const k = tlpCounts[n.tlp] !== undefined ? n.tlp : 'CLEAR'; tlpCounts[k]++; });

      const degreeMap = {};
      g.edges.forEach(e => {
        degreeMap[e.source] = (degreeMap[e.source] || 0) + 1;
        degreeMap[e.target] = (degreeMap[e.target] || 0) + 1;
      });
      const focusNodes = [...g.nodes]
        .sort((a, b) => ((b.risk || 0) - (a.risk || 0)) || ((degreeMap[b.id] || 0) - (degreeMap[a.id] || 0)))
        .slice(0, 6);

      const focusRowsHtml = focusNodes.length ? focusNodes.map(n => {
        const t = this.icons.TYPE_MAP[n.type] || { label: n.type, color: '#22d3ee' };
        const deg = degreeMap[n.id] || 0;
        const displayLbl = (this.store.redactMode && (n.tlp === 'RED' || n.sensitive)) ? '████████ [CENSURADO]' : n.label;
        return `
          <button type="button" class="dash-list-row dash-jump-node" data-nid="${esc(n.id)}">
            <span class="dash-list-icon" style="background:${t.color}22;color:${t.color}">${this.icons.renderHtmlIcon(n.type, 15, t.color)}</span>
            <span class="dash-list-main">
              <span class="dash-list-title">${esc(displayLbl)}</span>
              <span class="dash-list-sub">${esc(t.label)} · ${deg} conexión(es)</span>
            </span>
            <span class="tlp-pill ${tlpClass(n.tlp)}">TLP:${esc(n.tlp || 'CLEAR')}</span>
            <span class="risk-pill ${(n.risk || 0) >= 80 ? 'is-high' : ''}">${n.risk || 0}%</span>
          </button>
        `;
      }).join('') : '<div class="dash-empty-inline">Añade entidades en el lienzo o importa IoCs para verlas aquí.</div>';

      const events = [];
      g.nodes.forEach(n => { if (n.eventDate) events.push({ date: n.eventDate, title: n.label, kind: 'Entidad', nodeId: n.id }); });
      g.edges.forEach(e => {
        if (e.eventDate) {
          const s = this.store.getNode(e.source);
          const t = this.store.getNode(e.target);
          events.push({ date: e.eventDate, title: `${s?.label || '?'} → ${t?.label || '?'}`, kind: e.label || 'Conexión', nodeId: e.source });
        }
      });
      events.sort((a, b) => b.date.localeCompare(a.date));
      const recentEventsHtml = events.slice(0, 6).map(ev => `
        <button type="button" class="dash-list-row dash-jump-node" data-nid="${esc(ev.nodeId)}">
          <span class="dash-date-pill">${esc(ev.date.slice(0, 10))}</span>
          <span class="dash-list-main">
            <span class="dash-list-title">${esc(ev.title)}</span>
            <span class="dash-list-sub">${esc(ev.kind)}</span>
          </span>
          <span class="dash-arrow">↗</span>
        </button>
      `).join('') || '<div class="dash-empty-inline">Aún no hay nodos o conexiones con fecha registrada.</div>';

      const tasksHtml = g.tasks.map((tk, idx) => `
        <div class="checklist-row ${tk.done ? 'is-done' : ''}" data-dtk-idx="${idx}">
          <label style="display:flex;align-items:center;gap:8px;flex:1;cursor:pointer;">
            <input type="checkbox" class="dtk-chk" ${tk.done ? 'checked' : ''}>
            <span>${esc(tk.text)}</span>
          </label>
          <button type="button" class="kv-del dtk-del" title="Quitar tarea">&times;</button>
        </div>
      `).join('');

      // Narrative mentions resolved from [[label]]
      const mdText = g.narrativeMd || '';
      const mentionChips = [];
      mdText.replace(/\[\[([^\]]+)\]\]/g, (_, lbl) => {
        const found = g.nodes.find(n => (n.label || '').toLowerCase() === lbl.trim().toLowerCase());
        if (found) mentionChips.push(found);
        return _;
      });

      const auditRows = (g.auditLog || []).slice(0, 8).map(a => `
        <div class="audit-row">
          <span class="audit-ts">${esc(new Date(a.ts).toLocaleTimeString())}</span>
          <span class="audit-act">${esc(a.action)}</span>
          <span class="audit-det">${esc(a.detail)}</span>
        </div>
      `).join('') || '<div class="dash-empty-inline">Sin actividad registrada aún.</div>';

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">${esc(g.projectTitle || 'Investigación Sin Título')}</h1>
              <p class="dash-subtitle">Resumen ejecutivo · ${g.groups.length} grupos · ${g.notes.length} notas · riesgo medio ${avgRisk}%</p>
            </div>
            <div class="dash-header-actions">
              <button type="button" id="dash-btn-quick-node" class="tb-btn">+ Nueva Entidad</button>
              <button type="button" id="dash-btn-demo" class="tb-btn">Cargar Demo</button>
              <button type="button" id="dash-btn-open-canvas" class="tb-btn tb-btn-primary">Abrir Lienzo de Grafo →</button>
            </div>
          </div>

          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-label">Entidades</div>
              <div class="kpi-value">${g.nodes.length}</div>
              <div class="kpi-foot">${highRiskCount} con riesgo ≥ 80%</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Conexiones</div>
              <div class="kpi-value">${g.edges.length}</div>
              <div class="kpi-foot">${struct.clusters.length} clúster(es) · ${struct.cycles.length} ciclo(s)</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Evidencias</div>
              <div class="kpi-value">${totalEvidences}</div>
              <div class="kpi-foot">${shotCount} capturas · ${fileCount} archivos</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Checklist</div>
              <div class="kpi-value">${doneTasks}<span class="kpi-sub">/${g.tasks.length}</span></div>
              <div class="kpi-foot">${taskPct}% completado</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Postura OPSEC</div>
              <div class="kpi-value ${netSettings.onlineMode ? 'kpi-warn' : 'kpi-ok'}">${netSettings.onlineMode ? 'ONLINE' : 'OFFLINE'}</div>
              <div class="kpi-foot">${this.store.redactMode ? 'Censura ACTIVA' : `${sensitiveCount} nodo(s) sensibles/RED`}</div>
            </div>
          </div>

          <!-- Intel Signal Strip -->
          <div class="intel-strip">
            <button type="button" class="intel-chip" data-dash-go="intel">
              <strong>${unlinkedCorrs}</strong> correlaciones sin vincular
            </button>
            <button type="button" class="intel-chip" data-dash-go="intel">
              <strong>${struct.hubs[0] ? esc(struct.hubs[0].node.label) : '—'}</strong> hub puente principal
            </button>
            <button type="button" class="intel-chip" data-dash-go="ach">
              <strong>${g.ach?.hypotheses?.length || 0}</strong> hipótesis ACH activas
            </button>
            <button type="button" class="intel-chip" data-dash-go="storyboards">
              <strong>${g.storyboards?.length || 0}</strong> escenas Storyboard
            </button>
          </div>

          <div class="dash-grid-2">
            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Checklist de Investigación</h2>
                <span class="file-ext-pill">${doneTasks}/${g.tasks.length} (${taskPct}%)</span>
              </div>
              <div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${taskPct}%"></div></div>
              <div style="display:flex;gap:6px;">
                <input id="dash-new-task" type="text" class="field-input" placeholder="Añadir hipótesis o paso a verificar...">
                <button id="dash-add-task" type="button" class="tb-btn tb-btn-primary">+</button>
              </div>
              <div class="attachment-list" style="max-height:200px;overflow-y:auto;">
                ${tasksHtml || '<div class="dash-empty-inline">Sin tareas pendientes todavía.</div>'}
              </div>
            </div>

            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Distribución por Categoría y TLP</h2>
                <button type="button" class="tb-btn btn-sm" data-dash-go="entities">Ver Tabla →</button>
              </div>
              <div class="dash-bars-list">${catBarsHtml}</div>
              <div class="tlp-summary-row">
                <span class="tlp-pill tlp-clear">CLEAR: ${tlpCounts.CLEAR}</span>
                <span class="tlp-pill tlp-green">GREEN: ${tlpCounts.GREEN}</span>
                <span class="tlp-pill tlp-amber">AMBER: ${tlpCounts.AMBER}</span>
                <span class="tlp-pill tlp-red">RED: ${tlpCounts.RED}</span>
              </div>
            </div>
          </div>

          <div class="dash-grid-2">
            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Entidades Clave y Riesgo</h2>
                <button type="button" class="tb-btn btn-sm" data-dash-go="entities">Todas →</button>
              </div>
              <div class="dash-list">${focusRowsHtml}</div>
            </div>

            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Cronología Reciente</h2>
                <button type="button" class="tb-btn btn-sm" data-dash-go="timeline">Ver Completa →</button>
              </div>
              <div class="dash-list">${recentEventsHtml}</div>
            </div>
          </div>

          <!-- Narrative Notebook & Audit Trail -->
          <div class="dash-grid-2">
            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Libreta de Narrativa (Markdown + [[Menciones]])</h2>
                <span class="field-label" style="margin:0;">Se incluye en HTML y MD</span>
              </div>
              <textarea id="dash-narrative-md" class="field-textarea" style="min-height:110px;" placeholder="Redacta hallazgos o conclusiones del caso. Usa [[Nombre de Entidad]] para crear saltos rápidos al grafo...">${esc(mdText)}</textarea>
              ${mentionChips.length ? `
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${mentionChips.map(n => `<button type="button" class="crypto-cp-chip dash-jump-node" data-nid="${esc(n.id)}">↗ ${esc(n.label)}</button>`).join('')}
                </div>
              ` : ''}
            </div>

            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Bitácora / Cadena de Custodia</h2>
                <span class="file-ext-pill">${(g.auditLog || []).length} registros</span>
              </div>
              <div class="audit-list">${auditRows}</div>
            </div>
          </div>
        </div>
      `;

      host.querySelector('#dash-btn-open-canvas')?.addEventListener('click', () => this.switchView('canvas'));
      host.querySelector('#dash-btn-quick-node')?.addEventListener('click', () => {
        this.switchView('canvas');
        requestAnimationFrame(() => {
          const c = this.canvas.getStageCenterWorld();
          this.ui.openQuickCreate(c.x, c.y);
        });
      });
      host.querySelector('#dash-btn-demo')?.addEventListener('click', () => {
        this.store.loadGraph(window.Grafos.createDemoGraph());
        this.pendingFitToView = true;
        this.ui.updateAll();
        this.ui.toast('Caso Demo OSINT cargado');
      });

      const addTask = () => {
        const inp = host.querySelector('#dash-new-task');
        const txt = inp?.value.trim();
        if (!txt) return;
        this.store.pushHistory();
        g.tasks.push({ id: window.Grafos.uid('tk'), text: txt, done: false });
        this.store.scheduleSave();
        this.ui.updateAll();
      };
      host.querySelector('#dash-add-task')?.addEventListener('click', addTask);
      host.querySelector('#dash-new-task')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addTask(); });
      host.querySelectorAll('[data-dtk-idx]').forEach(row => {
        const idx = Number(row.getAttribute('data-dtk-idx'));
        row.querySelector('.dtk-chk')?.addEventListener('change', (e) => {
          this.store.pushHistory();
          g.tasks[idx].done = e.target.checked;
          this.store.scheduleSave();
          this.ui.updateAll();
        });
        row.querySelector('.dtk-del')?.addEventListener('click', () => {
          this.store.pushHistory();
          g.tasks.splice(idx, 1);
          this.store.scheduleSave();
          this.ui.updateAll();
        });
      });

      host.querySelector('#dash-narrative-md')?.addEventListener('input', (e) => {
        g.narrativeMd = e.target.value;
        this.store.scheduleSave();
      });

      host.querySelectorAll('[data-dash-go]').forEach(b => b.addEventListener('click', () => this.switchView(b.getAttribute('data-dash-go'))));
      host.querySelectorAll('.dash-jump-node').forEach(b => b.addEventListener('click', () => this.jumpToNode(b.getAttribute('data-nid'))));
    }

    // ------------------------------------------------------------------------
    // 2. ENTITIES & BULK ACTIONS + GEO DISTANCE
    // ------------------------------------------------------------------------
    renderEntitiesView() {
      const host = document.getElementById('view-entities');
      if (!host) return;
      const g = this.store.graph;
      const st = this.entitiesState;

      // Prune stale selected IDs
      const existingIds = new Set(g.nodes.map(n => n.id));
      st.selectedIds.forEach(id => { if (!existingIds.has(id)) st.selectedIds.delete(id); });

      const degreeMap = {};
      g.edges.forEach(e => {
        degreeMap[e.source] = (degreeMap[e.source] || 0) + 1;
        degreeMap[e.target] = (degreeMap[e.target] || 0) + 1;
      });

      const geoNodes = g.nodes.filter(n => n.geo && Number.isFinite(n.geo.lat) && Number.isFinite(n.geo.lon));
      const tabDefs = [
        { id: 'all', label: `Todas (${g.nodes.length})` },
        { id: 'people', label: 'Personas' },
        { id: 'social', label: 'Redes Sociales' },
        { id: 'infra', label: 'Infraestructura' },
        { id: 'crypto', label: 'Cripto' },
        { id: 'evidence', label: 'Evidencias' },
        { id: 'geo', label: `Geolocalizadas (${geoNodes.length})` },
        { id: 'edges', label: `Conexiones (${g.edges.length})` }
      ];
      const tabsHtml = tabDefs.map(t =>
        `<button type="button" class="tab-btn ${st.tab === t.id ? 'active' : ''}" data-ent-tab="${t.id}">${esc(t.label)}</button>`
      ).join('');

      let bodyHtml = '';
      if (st.tab === 'edges') {
        const q = st.q.trim().toLowerCase();
        const filteredEdges = g.edges.filter(e => {
          const s = this.store.getNode(e.source);
          const d = this.store.getNode(e.target);
          return !q || `${s?.label || ''} ${d?.label || ''} ${e.label || ''} ${e.notes || ''}`.toLowerCase().includes(q);
        });
        const rows = filteredEdges.map(e => {
          const s = this.store.getNode(e.source);
          const d = this.store.getNode(e.target);
          return `
            <tr>
              <td><strong>${esc(s?.label || '?')}</strong> → <strong>${esc(d?.label || '?')}</strong></td>
              <td>${esc(e.label || '—')}</td>
              <td><span class="file-ext-pill">${esc(e.style || 'solid')}</span></td>
              <td style="font-family:var(--font-mono);">${esc(e.eventDate || '—')}</td>
              <td>${esc(e.admiralty || '—')}</td>
              <td>
                <div style="display:flex;gap:5px;">
                  <button type="button" class="tb-btn btn-sm ent-jump-edge" data-eid="${esc(e.id)}" data-nid="${esc(e.source)}">Ver</button>
                  <button type="button" class="tb-btn btn-sm tb-btn-danger ent-del-edge" data-eid="${esc(e.id)}">&times;</button>
                </div>
              </td>
            </tr>
          `;
        }).join('');
        bodyHtml = `
          <div class="dash-table-wrap">
            <table class="dash-table">
              <thead><tr><th>Origen → Destino</th><th>Etiqueta</th><th>Estilo</th><th>Fecha</th><th>OTAN</th><th>Acciones</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="6" class="dash-table-empty">Sin conexiones que coincidan.</td></tr>'}</tbody>
            </table>
          </div>
        `;
      } else {
        const q = st.q.trim().toLowerCase();
        const filteredNodes = g.nodes.filter(n => {
          const t = this.icons.TYPE_MAP[n.type];
          const cat = t ? t.category : 'other';
          if (st.tab === 'people' && cat !== 'people') return false;
          if (st.tab === 'social' && cat !== 'social') return false;
          if (st.tab === 'infra' && cat !== 'infra' && cat !== 'threat') return false;
          if (st.tab === 'crypto' && cat !== 'crypto' && n.type !== 'crypto_wallet') return false;
          if (st.tab === 'evidence' && n.shape !== 'screenshot' && n.shape !== 'file' && cat !== 'evidence') return false;
          if (st.tab === 'geo' && !(n.geo && Number.isFinite(n.geo.lat))) return false;
          if (st.tlp !== 'all' && (n.tlp || 'CLEAR') !== st.tlp) return false;
          if ((n.risk || 0) < st.minRisk) return false;
          if (q) {
            const hay = `${n.label} ${n.subtitle || ''} ${n.type} ${n.notes || ''} ${t?.label || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const rows = filteredNodes.map(n => {
          const t = this.icons.TYPE_MAP[n.type] || { label: n.type, color: '#22d3ee' };
          const isRedacted = this.store.redactMode && (n.tlp === 'RED' || n.sensitive);
          const lbl = isRedacted ? '████████ [CENSURADO]' : n.label;
          const sub = isRedacted ? '•••' : (n.subtitle || '');
          const chk = st.selectedIds.has(n.id) ? 'checked' : '';
          return `
            <tr>
              <td style="width:28px;"><input type="checkbox" class="ent-row-chk" data-nid="${esc(n.id)}" ${chk}></td>
              <td>
                <div class="ent-cell">
                  <span class="dash-list-icon" style="background:${t.color}22;color:${t.color}">${this.icons.renderHtmlIcon(n.type, 15, t.color)}</span>
                  <div>
                    <div class="ent-name">${esc(lbl)}</div>
                    ${sub ? `<div class="ent-sub">${esc(sub)}</div>` : ''}
                  </div>
                </div>
              </td>
              <td><span class="file-ext-pill">${esc(t.label)}</span></td>
              <td><span class="tlp-pill ${tlpClass(n.tlp)}">TLP:${esc(n.tlp || 'CLEAR')}</span></td>
              <td style="font-family:var(--font-mono);">${esc(n.admiralty || '—')}</td>
              <td><span class="risk-pill ${(n.risk || 0) >= 80 ? 'is-high' : ''}">${n.risk || 0}%</span></td>
              <td style="font-family:var(--font-mono);">${degreeMap[n.id] || 0}</td>
              <td>
                <div style="display:flex;gap:5px;">
                  <button type="button" class="tb-btn btn-sm tb-btn-primary ent-jump" data-nid="${esc(n.id)}">Lienzo</button>
                  <button type="button" class="tb-btn btn-sm ent-isolate" data-nid="${esc(n.id)}" title="Aislar 1 salto">1-Salto</button>
                  <button type="button" class="tb-btn btn-sm tb-btn-danger ent-del-node" data-nid="${esc(n.id)}">&times;</button>
                </div>
              </td>
            </tr>
          `;
        }).join('');

        const bulkHtml = st.selectedIds.size > 0 ? `
          <div class="bulk-bar">
            <strong>${st.selectedIds.size} seleccionada(s):</strong>
            <select id="bulk-tlp-sel" class="field-select" style="width:125px;">
              <option value="">Cambiar TLP...</option>
              <option value="CLEAR">TLP:CLEAR</option>
              <option value="GREEN">TLP:GREEN</option>
              <option value="AMBER">TLP:AMBER</option>
              <option value="RED">TLP:RED</option>
            </select>
            <button type="button" id="bulk-sens-btn" class="tb-btn btn-sm">Marcar Sensibles</button>
            <button type="button" id="bulk-group-btn" class="tb-btn btn-sm">Envolver en Grupo</button>
            <button type="button" id="bulk-del-btn" class="tb-btn btn-sm tb-btn-danger">Eliminar Selección</button>
            <button type="button" id="bulk-clear-btn" class="tb-btn btn-sm">Limpiar</button>
          </div>
        ` : '';

        let geoPairHtml = '';
        if (st.tab === 'geo' && geoNodes.length >= 2) {
          const opts = geoNodes.map((n, i) => `<option value="${i}">${esc(n.label)} (${n.geo.lat.toFixed(4)}, ${n.geo.lon.toFixed(4)})</option>`).join('');
          geoPairHtml = `
            <div class="dash-card" style="margin-top:10px;">
              <div class="dash-card-head"><h2>Medición de Distancia Geográfica (Haversine Local)</h2></div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <select id="geo-a" class="field-select" style="flex:1;">${opts}</select>
                <span>↔</span>
                <select id="geo-b" class="field-select" style="flex:1;">${opts}</select>
                <button type="button" id="geo-calc-btn" class="tb-btn tb-btn-primary">Calcular</button>
                <strong id="geo-dist-out" class="file-ext-pill">—</strong>
              </div>
            </div>
          `;
        }

        bodyHtml = `
          ${bulkHtml}
          <div class="dash-table-wrap">
            <table class="dash-table">
              <thead><tr><th style="width:28px;"><input type="checkbox" id="ent-chk-all"></th><th>Entidad</th><th>Tipo</th><th>TLP</th><th>OTAN</th><th>Riesgo</th><th>Conex.</th><th>Acciones</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="8" class="dash-table-empty">No hay entidades que coincidan con los filtros.</td></tr>'}</tbody>
            </table>
          </div>
          ${geoPairHtml}
        `;
      }

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Entidades y Red</h1>
              <p class="dash-subtitle">Catálogo estructurado con edición en lote, filtros TLP/riesgo y salto directo al lienzo</p>
            </div>
            <div class="dash-header-actions">
              <button type="button" id="ent-btn-new" class="tb-btn tb-btn-primary">+ Nueva Entidad</button>
            </div>
          </div>

          <div class="tabs-bar">${tabsHtml}</div>

          <div class="dash-filter-bar">
            <input id="ent-filter-q" type="text" class="field-input" style="flex:1;min-width:220px;" value="${esc(st.q)}" placeholder="Buscar por etiqueta, subtítulo, tipo o notas...">
            ${st.tab !== 'edges' ? `
              <select id="ent-filter-tlp" class="field-select" style="width:140px;">
                <option value="all" ${st.tlp === 'all' ? 'selected' : ''}>Todos los TLP</option>
                <option value="CLEAR" ${st.tlp === 'CLEAR' ? 'selected' : ''}>TLP:CLEAR</option>
                <option value="GREEN" ${st.tlp === 'GREEN' ? 'selected' : ''}>TLP:GREEN</option>
                <option value="AMBER" ${st.tlp === 'AMBER' ? 'selected' : ''}>TLP:AMBER</option>
                <option value="RED" ${st.tlp === 'RED' ? 'selected' : ''}>TLP:RED</option>
              </select>
              <select id="ent-filter-risk" class="field-select" style="width:150px;">
                <option value="0" ${st.minRisk === 0 ? 'selected' : ''}>Cualquier riesgo</option>
                <option value="50" ${st.minRisk === 50 ? 'selected' : ''}>Riesgo ≥ 50%</option>
                <option value="80" ${st.minRisk === 80 ? 'selected' : ''}>Riesgo ≥ 80%</option>
              </select>
            ` : ''}
          </div>

          ${bodyHtml}
        </div>
      `;

      host.querySelector('#ent-btn-new')?.addEventListener('click', () => {
        this.switchView('canvas');
        requestAnimationFrame(() => {
          const c = this.canvas.getStageCenterWorld();
          this.ui.openQuickCreate(c.x, c.y);
        });
      });
      host.querySelectorAll('[data-ent-tab]').forEach(b => b.addEventListener('click', () => { st.tab = b.getAttribute('data-ent-tab'); this.renderEntitiesView(); }));

      const qInput = host.querySelector('#ent-filter-q');
      qInput?.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        st.q = e.target.value;
        this.renderEntitiesView();
        const nextIn = host.querySelector('#ent-filter-q');
        if (nextIn) { nextIn.focus(); nextIn.setSelectionRange(pos, pos); }
      });
      host.querySelector('#ent-filter-tlp')?.addEventListener('change', (e) => { st.tlp = e.target.value; this.renderEntitiesView(); });
      host.querySelector('#ent-filter-risk')?.addEventListener('change', (e) => { st.minRisk = Number(e.target.value) || 0; this.renderEntitiesView(); });

      // Selection & Bulk Actions
      host.querySelectorAll('.ent-row-chk').forEach(chk => {
        chk.addEventListener('change', () => {
          const nid = chk.getAttribute('data-nid');
          if (chk.checked) st.selectedIds.add(nid); else st.selectedIds.delete(nid);
          this.renderEntitiesView();
        });
      });
      host.querySelector('#ent-chk-all')?.addEventListener('change', (e) => {
        host.querySelectorAll('.ent-row-chk').forEach(chk => {
          const nid = chk.getAttribute('data-nid');
          if (e.target.checked) st.selectedIds.add(nid); else st.selectedIds.delete(nid);
        });
        this.renderEntitiesView();
      });
      host.querySelector('#bulk-clear-btn')?.addEventListener('click', () => { st.selectedIds.clear(); this.renderEntitiesView(); });
      host.querySelector('#bulk-tlp-sel')?.addEventListener('change', (e) => {
        const val = e.target.value;
        if (!val) return;
        this.store.pushHistory();
        st.selectedIds.forEach(id => { const n = this.store.getNode(id); if (n) n.tlp = val; });
        this.store.scheduleSave();
        this.ui.updateAll();
        this.ui.toast(`TLP:${val} aplicado a ${st.selectedIds.size} entidades`);
      });
      host.querySelector('#bulk-sens-btn')?.addEventListener('click', () => {
        this.store.pushHistory();
        st.selectedIds.forEach(id => { const n = this.store.getNode(id); if (n) n.sensitive = true; });
        this.store.scheduleSave();
        this.ui.updateAll();
        this.ui.toast('Entidades marcadas como sensibles');
      });
      host.querySelector('#bulk-group-btn')?.addEventListener('click', () => {
        const nodes = [...st.selectedIds].map(id => this.store.getNode(id)).filter(Boolean);
        if (!nodes.length) return;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        nodes.forEach(n => {
          minX = Math.min(minX, n.x - 85); minY = Math.min(minY, n.y - 75);
          maxX = Math.max(maxX, n.x + 85); maxY = Math.max(maxY, n.y + 85);
        });
        this.store.addGroup({ x: minX, y: minY, width: Math.max(240, maxX - minX), height: Math.max(180, maxY - minY), label: `Grupo (${nodes.length})` });
        st.selectedIds.clear();
        this.switchView('canvas', { fit: true });
      });
      host.querySelector('#bulk-del-btn')?.addEventListener('click', () => {
        if (!confirm(`¿Eliminar ${st.selectedIds.size} entidades seleccionadas?`)) return;
        this.store.clearSelection();
        st.selectedIds.forEach(id => this.store.selection.nodes.add(id));
        st.selectedIds.clear();
        this.store.deleteSelection();
      });

      // Geo Distance
      host.querySelector('#geo-calc-btn')?.addEventListener('click', () => {
        const ia = Number(host.querySelector('#geo-a').value);
        const ib = Number(host.querySelector('#geo-b').value);
        if (!geoNodes[ia] || !geoNodes[ib]) return;
        const km = haversineKm(geoNodes[ia].geo, geoNodes[ib].geo);
        host.querySelector('#geo-dist-out').textContent = `${km.toFixed(2)} km`;
      });

      host.querySelectorAll('.ent-jump').forEach(b => b.addEventListener('click', () => this.jumpToNode(b.getAttribute('data-nid'))));
      host.querySelectorAll('.ent-isolate').forEach(b => b.addEventListener('click', () => {
        this.store.isolateNeighborhood(b.getAttribute('data-nid'), 1);
        this.switchView('canvas', { fit: true });
      }));
      host.querySelectorAll('.ent-del-node').forEach(b => b.addEventListener('click', () => {
        this.store.selectSingle('nodes', b.getAttribute('data-nid'));
        this.store.deleteSelection();
      }));
      host.querySelectorAll('.ent-jump-edge').forEach(b => b.addEventListener('click', () => {
        this.switchView('canvas');
        this.store.selectSingle('edges', b.getAttribute('data-eid'));
        const nid = b.getAttribute('data-nid');
        if (nid) requestAnimationFrame(() => this.canvas.centerOnNode(nid));
      }));
      host.querySelectorAll('.ent-del-edge').forEach(b => b.addEventListener('click', () => {
        this.store.selectSingle('edges', b.getAttribute('data-eid'));
        this.store.deleteSelection();
      }));
    }

    // ------------------------------------------------------------------------
    // 2b. ACH — ANALYSIS OF COMPETING HYPOTHESES
    // ------------------------------------------------------------------------
    renderAchView() {
      const host = document.getElementById('view-ach');
      if (!host) return;
      const Intel = window.Grafos.Intel;
      if (!Intel) return;
      const g = this.store.graph;
      const { ach, validEvidenceIds, ranked } = Intel.evaluateAchMatrix(g);

      const unlinkedNodes = g.nodes.filter(n => !ach.evidenceIds.includes(n.id));
      const nodeOpts = unlinkedNodes.map(n => `<option value="${esc(n.id)}">${esc(n.label)} (${esc(n.admiralty || 'Sin OTAN')})</option>`).join('');

      const rankHtml = ranked.length ? ranked.map((r, idx) => `
        <div class="kpi-card ${idx === 0 ? 'ach-leader' : ''}">
          <div class="kpi-label">${idx === 0 ? '★ HIPÓTESIS MÁS PROBABLE' : `POSICIÓN #${idx + 1}`}</div>
          <div class="ach-rank-title">${esc(r.hypothesis.title)}</div>
          <div class="kpi-foot">
            Refutaciones pond.: <strong style="color:var(--accent-coral);">${r.refutationWeight.toFixed(2)}</strong> (${r.refutes}) ·
            Confirmaciones: <strong style="color:var(--accent-green);">${r.confirms}</strong>
          </div>
        </div>
      `).join('') : '<div class="dash-card"><div class="dash-empty-inline">Añade al menos 2 hipótesis rivales para comparar la evidencia de forma objetiva.</div></div>';

      const matrixHeaderCols = ach.hypotheses.map(h => `
        <th>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span>${esc(h.title)}</span>
            <button type="button" class="kv-del ach-del-hyp" data-hid="${esc(h.id)}" title="Eliminar hipótesis">&times;</button>
          </div>
        </th>
      `).join('');

      const matrixRows = validEvidenceIds.map(eid => {
        const node = this.store.getNode(eid);
        if (!node) return '';
        const w = Intel.getAdmiraltyWeight(node.admiralty);
        const row = ach.matrix[eid] || {};
        const cells = ach.hypotheses.map(h => {
          const val = row[h.id] || 'neutral';
          const cls = val === 'confirm' ? 'ach-cell-confirm' : (val === 'refute' ? 'ach-cell-refute' : 'ach-cell-neutral');
          const lbl = val === 'confirm' ? '+ Confirma' : (val === 'refute' ? '− Refuta' : '○ Neutro');
          return `<td><button type="button" class="ach-cell-btn ${cls}" data-eid="${esc(eid)}" data-hid="${esc(h.id)}">${lbl}</button></td>`;
        }).join('');
        return `
          <tr>
            <td>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <div>
                  <strong style="cursor:pointer;" class="dash-jump-node" data-nid="${esc(eid)}">${esc(node.label)}</strong>
                  <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-muted);">OTAN: ${esc(node.admiralty || 'C3*')} (peso ${w})</div>
                </div>
                <button type="button" class="kv-del ach-del-ev" data-eid="${esc(eid)}" title="Quitar de matriz">&times;</button>
              </div>
            </td>
            ${cells}
          </tr>
        `;
      }).join('');

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Matriz de Hipótesis en Competencia (ACH)</h1>
              <p class="dash-subtitle">Metodología estándar de inteligencia: gana la hipótesis con menor peso de refutación ponderado por escala OTAN (A1–F6)</p>
            </div>
          </div>

          <div class="ach-rank-grid">${rankHtml}</div>

          <div class="dash-card">
            <div class="dash-card-head"><h2>Configurar Hipótesis y Evidencia del Grafo</h2></div>
            <div class="dash-grid-2">
              <div style="display:flex;gap:6px;">
                <input id="ach-new-hyp" type="text" class="field-input" placeholder="Ej: H3: Infraestructura operada por tercero contratado...">
                <button id="ach-add-hyp" type="button" class="tb-btn tb-btn-primary">+ Hipótesis</button>
              </div>
              <div style="display:flex;gap:6px;">
                <select id="ach-pick-ev" class="field-select" style="flex:1;">
                  ${nodeOpts ? `<option value="">— Vincular nodo del grafo como evidencia —</option>${nodeOpts}` : '<option value="">Todas las entidades ya están vinculadas</option>'}
                </select>
                <button id="ach-add-ev" type="button" class="tb-btn tb-btn-primary" ${nodeOpts ? '' : 'disabled'}>+ Evidencia</button>
              </div>
            </div>
          </div>

          <div class="dash-table-wrap">
            <table class="dash-table">
              <thead><tr><th style="min-width:220px;">Evidencia (clic en celda para alternar)</th>${matrixHeaderCols}</tr></thead>
              <tbody>${matrixRows || '<tr><td colspan="6" class="dash-table-empty">Vincula entidades o capturas del grafo para evaluarlas frente a tus hipótesis.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      host.querySelector('#ach-add-hyp')?.addEventListener('click', () => {
        const inp = host.querySelector('#ach-new-hyp');
        const txt = inp?.value.trim();
        if (!txt) return;
        this.store.pushHistory();
        ach.hypotheses.push({ id: window.Grafos.uid('hyp'), title: txt });
        Intel.recordAudit(g, 'Hipótesis ACH añadida', txt);
        this.store.scheduleSave();
        this.ui.updateAll();
      });
      host.querySelector('#ach-add-ev')?.addEventListener('click', () => {
        const nid = host.querySelector('#ach-pick-ev')?.value;
        if (!nid || ach.evidenceIds.includes(nid)) return;
        this.store.pushHistory();
        ach.evidenceIds.push(nid);
        this.store.scheduleSave();
        this.ui.updateAll();
      });
      host.querySelectorAll('.ach-del-hyp').forEach(b => b.addEventListener('click', () => {
        const hid = b.getAttribute('data-hid');
        this.store.pushHistory();
        ach.hypotheses = ach.hypotheses.filter(h => h.id !== hid);
        this.store.scheduleSave();
        this.ui.updateAll();
      }));
      host.querySelectorAll('.ach-del-ev').forEach(b => b.addEventListener('click', () => {
        const eid = b.getAttribute('data-eid');
        this.store.pushHistory();
        ach.evidenceIds = ach.evidenceIds.filter(id => id !== eid);
        this.store.scheduleSave();
        this.ui.updateAll();
      }));
      host.querySelectorAll('.ach-cell-btn').forEach(b => b.addEventListener('click', () => {
        const eid = b.getAttribute('data-eid');
        const hid = b.getAttribute('data-hid');
        ach.matrix[eid] = ach.matrix[eid] || {};
        const cur = ach.matrix[eid][hid] || 'neutral';
        ach.matrix[eid][hid] = cur === 'neutral' ? 'confirm' : (cur === 'confirm' ? 'refute' : 'neutral');
        this.store.scheduleSave();
        this.renderAchView();
      }));
      host.querySelectorAll('.dash-jump-node').forEach(b => b.addEventListener('click', () => this.jumpToNode(b.getAttribute('data-nid'))));
    }

    // ------------------------------------------------------------------------
    // 3. FULL CHRONOLOGY + HISTOGRAM + TIME-LAPSE TRIGGER
    // ------------------------------------------------------------------------
    renderTimelineView() {
      const host = document.getElementById('view-timeline');
      if (!host) return;
      const g = this.store.graph;
      const st = this.timelineState;

      const allEvents = [];
      g.nodes.forEach(n => {
        if (n.eventDate) allEvents.push({ date: n.eventDate, kind: 'node', kindLabel: 'Entidad', title: n.label, sub: n.subtitle || n.type, color: n.color || '#22d3ee', nodeId: n.id });
      });
      g.edges.forEach(e => {
        if (e.eventDate) {
          const s = this.store.getNode(e.source);
          const d = this.store.getNode(e.target);
          allEvents.push({ date: e.eventDate, kind: 'edge', kindLabel: 'Conexión', title: `${s?.label || '?'} → ${d?.label || '?'}`, sub: e.label || '', color: e.color || '#facc15', edgeId: e.id, nodeId: e.source });
        }
      });
      allEvents.sort((a, b) => a.date.localeCompare(b.date));

      // Histogram grouped by YYYY-MM-DD
      const dateBuckets = new Map();
      allEvents.forEach(ev => {
        const d = ev.date.slice(0, 10);
        dateBuckets.set(d, (dateBuckets.get(d) || 0) + 1);
      });
      const bucketEntries = [...dateBuckets.entries()].sort((a, b) => a[0].localeCompare(b[0]));
      const maxBucket = Math.max(1, ...bucketEntries.map(x => x[1]));
      const histHtml = bucketEntries.map(([d, cnt]) => {
        const pct = Math.max(12, Math.round((cnt / maxBucket) * 100));
        return `
          <button type="button" class="tl-hist-bar-btn" data-tl-day="${esc(d)}" title="${esc(d)}: ${cnt} evento(s)">
            <span class="tl-hist-cnt">${cnt}</span>
            <span class="tl-hist-bar" style="height:${pct}%"></span>
            <span class="tl-hist-day">${esc(d.slice(5))}</span>
          </button>
        `;
      }).join('');

      const filtered = allEvents.filter(ev => {
        if (st.kind !== 'all' && ev.kind !== st.kind) return false;
        const dShort = ev.date.slice(0, 10);
        if (st.from && dShort < st.from) return false;
        if (st.to && dShort > st.to) return false;
        return true;
      });

      const cardsHtml = filtered.map(ev => `
        <div class="tl-full-card" style="border-left-color:${esc(ev.color)};" data-tl-nid="${esc(ev.nodeId)}" data-tl-eid="${esc(ev.edgeId || '')}">
          <div class="tl-full-date">${esc(ev.date.replace('T', ' '))}</div>
          <div class="tl-full-body">
            <div class="tl-full-title">${esc(ev.title)}</div>
            <div class="tl-full-sub"><span class="file-ext-pill">${esc(ev.kindLabel)}</span> ${esc(ev.sub || '')}</div>
          </div>
          <button type="button" class="tb-btn btn-sm tb-btn-primary">Ver en Lienzo →</button>
        </div>
      `).join('');

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Cronología y Reproducción Temporal</h1>
              <p class="dash-subtitle">${allEvents.length} evento(s) con fecha entre entidades, conexiones y metadatos EXIF</p>
            </div>
            <div class="dash-header-actions">
              <button type="button" id="tlv-play-timelapse" class="tb-btn tb-btn-primary" ${allEvents.length ? '' : 'disabled'}>▶ Reproducir Time-Lapse en Lienzo</button>
            </div>
          </div>

          ${bucketEntries.length ? `
            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Picos de Actividad por Fecha (clic para filtrar día)</h2>
                <span class="field-label" style="margin:0;">${bucketEntries.length} fecha(s)</span>
              </div>
              <div class="tl-hist-wrap">${histHtml}</div>
            </div>
          ` : ''}

          <div class="dash-filter-bar">
            <select id="tlv-kind" class="field-select" style="width:160px;">
              <option value="all" ${st.kind === 'all' ? 'selected' : ''}>Todos los eventos</option>
              <option value="node" ${st.kind === 'node' ? 'selected' : ''}>Solo Entidades</option>
              <option value="edge" ${st.kind === 'edge' ? 'selected' : ''}>Solo Conexiones</option>
            </select>
            <label class="field-label" style="margin:0;">Desde:</label>
            <input id="tlv-from" type="date" class="field-input tl-date-in" value="${esc(st.from)}">
            <label class="field-label" style="margin:0;">Hasta:</label>
            <input id="tlv-to" type="date" class="field-input tl-date-in" value="${esc(st.to)}">
            <button type="button" id="tlv-reset" class="tb-btn btn-sm">Limpiar</button>
          </div>

          <div class="tl-full-list">
            ${cardsHtml || '<div class="dash-card"><div class="dash-empty-inline">No hay eventos cronológicos para este rango.</div></div>'}
          </div>
        </div>
      `;

      host.querySelector('#tlv-play-timelapse')?.addEventListener('click', () => this.openTimeLapse());
      host.querySelectorAll('.tl-hist-bar-btn').forEach(b => b.addEventListener('click', () => {
        const d = b.getAttribute('data-tl-day');
        st.from = d; st.to = d;
        this.renderTimelineView();
      }));
      host.querySelector('#tlv-kind')?.addEventListener('change', (e) => { st.kind = e.target.value; this.renderTimelineView(); });
      host.querySelector('#tlv-from')?.addEventListener('change', (e) => { st.from = e.target.value; this.renderTimelineView(); });
      host.querySelector('#tlv-to')?.addEventListener('change', (e) => { st.to = e.target.value; this.renderTimelineView(); });
      host.querySelector('#tlv-reset')?.addEventListener('click', () => { st.kind = 'all'; st.from = ''; st.to = ''; this.renderTimelineView(); });
      host.querySelectorAll('.tl-full-card').forEach(card => {
        card.addEventListener('click', () => {
          const eid = card.getAttribute('data-tl-eid');
          const nid = card.getAttribute('data-tl-nid');
          this.switchView('canvas');
          if (eid) this.store.selectSingle('edges', eid);
          else if (nid) this.store.selectSingle('nodes', nid);
          if (nid) requestAnimationFrame(() => this.canvas.centerOnNode(nid));
        });
      });
    }

    // ------------------------------------------------------------------------
    // 3b. GRAPH DIFF VIEW (Snapshot Comparison + Visual Canvas Overlay)
    // ------------------------------------------------------------------------
    renderDiffView() {
      const host = document.getElementById('view-diff');
      if (!host) return;
      const Intel = window.Grafos.Intel;
      if (!Intel) return;
      const g = this.store.graph;
      const snaps = g.snapshots || [];

      const resolveSource = (id) => {
        if (id === 'current') return { label: 'Estado Actual', data: g };
        if (id.startsWith('snap:')) {
          const s = snaps[Number(id.slice(5))];
          if (s) return { label: s.name, data: s.data };
        }
        return null;
      };

      const optionsHtml = (selVal) => {
        const list = [
          ...snaps.map((s, idx) => ({ id: `snap:${idx}`, label: `Snapshot: ${s.name} (${s.data?.nodes?.length || 0} nodos)` })),
          { id: 'current', label: `Estado Actual del Grafo (${g.nodes.length} nodos)` }
        ];
        return list.map(o => `<option value="${esc(o.id)}" ${o.id === selVal ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
      };

      if (snaps.length === 0) {
        host.innerHTML = `
          <div class="dash-page">
            <div class="dash-header">
              <div><h1 class="dash-title">Comparador Visual de Grafo (Graph Diff)</h1><p class="dash-subtitle">Compara qué entidades y relaciones cambiaron entre snapshots temporales</p></div>
              <button type="button" id="diff-save-snap" class="tb-btn tb-btn-primary">+ Guardar Snapshot Ahora</button>
            </div>
            <div class="dash-card"><div class="dash-empty-inline">Necesitas al menos 1 Snapshot guardado en el caso para comparar contra el estado actual.</div></div>
          </div>
        `;
        host.querySelector('#diff-save-snap')?.addEventListener('click', () => {
          g.snapshots.unshift({
            id: window.Grafos.uid('snap'),
            name: `Snapshot ${new Date().toLocaleTimeString()}`,
            createdAt: new Date().toISOString(),
            data: window.Grafos.deepClone({ projectTitle: g.projectTitle, nodes: g.nodes, edges: g.edges, notes: g.notes, groups: g.groups, tasks: g.tasks })
          });
          this.store.scheduleSave();
          this.renderDiffView();
        });
        return;
      }

      const baseObj = resolveSource(this.diffState.baseId) || resolveSource('snap:0');
      const targetObj = resolveSource(this.diffState.targetId) || resolveSource('current');
      const diff = Intel.diffGraphs(baseObj.data, targetObj.data);

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Comparador Visual (Graph Diff)</h1>
              <p class="dash-subtitle">Detecta entidades nuevas, modificadas o desaparecidas entre versiones del caso</p>
            </div>
            <div class="dash-header-actions">
              <button type="button" id="diff-overlay-btn" class="tb-btn tb-btn-primary" ${this.diffState.targetId === 'current' ? '' : 'disabled'}>Ver Diff en el Lienzo →</button>
            </div>
          </div>

          <div class="dash-filter-bar">
            <label class="field-label" style="margin:0;">Base:</label>
            <select id="diff-base-sel" class="field-select" style="flex:1;">${optionsHtml(this.diffState.baseId)}</select>
            <span>→</span>
            <label class="field-label" style="margin:0;">Comparar con:</label>
            <select id="diff-tgt-sel" class="field-select" style="flex:1;">${optionsHtml(this.diffState.targetId)}</select>
          </div>

          <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));">
            <div class="kpi-card"><div class="kpi-label">Nodos Nuevos</div><div class="kpi-value kpi-ok">+${diff.addedNodes.length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Nodos Modificados</div><div class="kpi-value kpi-warn">~${diff.modifiedNodes.length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Nodos Eliminados</div><div class="kpi-value" style="color:var(--accent-coral);">-${diff.removedNodes.length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Conexiones Nuevas</div><div class="kpi-value">+${diff.addedEdges.length}</div></div>
          </div>

          <div class="dash-grid-2">
            <div class="dash-card">
              <div class="dash-card-head"><h2>Entidades Nuevas (+${diff.addedNodes.length})</h2></div>
              <div class="dash-list">
                ${diff.addedNodes.map(n => `<div class="dash-list-row"><span class="tlp-pill tlp-green">+NUEVO</span><span class="dash-list-main"><span class="dash-list-title">${esc(n.label)}</span><span class="dash-list-sub">${esc(n.type)}</span></span></div>`).join('') || '<div class="dash-empty-inline">Sin nodos añadidos.</div>'}
              </div>
            </div>

            <div class="dash-card">
              <div class="dash-card-head"><h2>Entidades Modificadas (~${diff.modifiedNodes.length})</h2></div>
              <div class="dash-list">
                ${diff.modifiedNodes.map(m => `<div class="dash-list-row"><span class="tlp-pill tlp-amber">~MOD</span><span class="dash-list-main"><span class="dash-list-title">${esc(m.after.label)}</span><span class="dash-list-sub">${esc(m.changes.join(' · '))}</span></span></div>`).join('') || '<div class="dash-empty-inline">Sin modificaciones.</div>'}
              </div>
            </div>
          </div>

          <div class="dash-card">
            <div class="dash-card-head"><h2>Entidades Eliminadas (-${diff.removedNodes.length}) y Conexiones (-${diff.removedEdges.length})</h2></div>
            <div class="dash-list">
              ${diff.removedNodes.map(n => `<div class="dash-list-row"><span class="tlp-pill tlp-red">-ELIMINADO</span><span class="dash-list-main"><span class="dash-list-title" style="text-decoration:line-through;">${esc(n.label)}</span><span class="dash-list-sub">${esc(n.type)}</span></span></div>`).join('') || '<div class="dash-empty-inline">Sin entidades eliminadas respecto a la base.</div>'}
            </div>
          </div>
        </div>
      `;

      host.querySelector('#diff-base-sel')?.addEventListener('change', (e) => { this.diffState.baseId = e.target.value; this.renderDiffView(); });
      host.querySelector('#diff-tgt-sel')?.addEventListener('change', (e) => { this.diffState.targetId = e.target.value; this.renderDiffView(); });
      host.querySelector('#diff-overlay-btn')?.addEventListener('click', () => {
        this.store.diffOverlay = {
          label: `${baseObj.label} → ${targetObj.label}`,
          addedNodeIds: diff.addedNodeIds,
          modifiedNodeIds: diff.modifiedNodeIds,
          addedEdgeIds: diff.addedEdgeIds
        };
        this.switchView('canvas', { fit: true });
        this.ui.updateAll();
      });
    }

    // ------------------------------------------------------------------------
    // 4. CASES, SNAPSHOTS & TEMPLATES VIEW
    // ------------------------------------------------------------------------
    renderCasesView() {
      const host = document.getElementById('view-cases');
      if (!host) return;
      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Casos, Snapshots y Plantillas</h1>
              <p class="dash-subtitle">Gestión múltiple de investigaciones locales en IndexedDB, puntos de restauración y plantillas OSINT</p>
            </div>
          </div>
          <div id="cases-view-mount" class="dash-card"></div>
        </div>
      `;
      this.modals.mountCasesInto(host.querySelector('#cases-view-mount'), {
        activeTab: 'cases',
        onSwitchToCanvas: () => {
          this._mountedViews.clear();
          this.switchView('canvas', { fit: true });
        }
      });
    }

    // ------------------------------------------------------------------------
    // 5. SCREENSHOTS & EXIF GALLERY VIEW
    // ------------------------------------------------------------------------
    renderScreenshotsView() {
      const host = document.getElementById('view-screenshots');
      if (!host) return;
      const g = this.store.graph;
      const shots = [];
      g.nodes.forEach(n => {
        if (n.shape === 'screenshot' && n.screenshotData) {
          shots.push({ title: n.label, caption: n.notes || '', dataUrl: n.screenshotData, sha256: n.sha256 || '', exif: n.exif || null, nodeId: n.id, parentLabel: 'Nodo directo en lienzo', evidenceRef: null });
        }
        (n.evidences || []).forEach((ev, evIdx) => {
          shots.push({ title: ev.caption || `Captura #${evIdx + 1}`, caption: ev.caption || '', dataUrl: ev.dataUrl, sha256: ev.sha256 || '', exif: ev.exif || null, nodeId: n.id, parentLabel: `Adjunto en: ${n.label}`, evidenceRef: { nodeId: n.id, evIdx } });
        });
      });

      const cardsHtml = shots.map((s, idx) => {
        const exifMeta = s.exif ? [s.exif.make, s.exif.model, s.exif.dateTimeOriginal || s.exif.dateTime].filter(Boolean).join(' · ') : '';
        const hasGps = s.exif && s.exif.lat !== undefined;
        return `
          <div class="shot-card">
            <div class="shot-thumb-wrap" data-shot-open="${idx}"><img src="${esc(s.dataUrl)}" alt="${esc(s.title)}"></div>
            <div class="shot-card-body">
              <div class="shot-card-title">${esc(s.title)}</div>
              <div class="shot-card-sub">${esc(s.parentLabel)}</div>
              ${exifMeta ? `<div class="shot-exif-tag">EXIF: ${esc(exifMeta)}</div>` : ''}
              ${hasGps ? `<div class="shot-exif-tag" style="color:var(--accent-green);">GPS: ${s.exif.lat}, ${s.exif.lon}</div>` : ''}
              ${s.sha256 ? `<div class="shot-sha">SHA256: ${esc(s.sha256.slice(0, 18))}…</div>` : ''}
              <div class="btn-row" style="margin-top:6px;">
                <button type="button" class="tb-btn btn-sm tb-btn-primary" data-shot-open="${idx}">Ampliar</button>
                <button type="button" class="tb-btn btn-sm" data-shot-jump="${esc(s.nodeId)}">Lienzo</button>
                ${hasGps ? `<button type="button" class="tb-btn btn-sm" data-shot-gps="${idx}">+ Nodo GPS</button>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div><h1 class="dash-title">Capturas de Pantalla y EXIF</h1><p class="dash-subtitle">${shots.length} captura(s) almacenadas localmente con SHA-256 y extracción EXIF</p></div>
            <div class="dash-header-actions"><button type="button" id="shots-upload-btn" class="tb-btn tb-btn-primary">+ Subir Captura</button></div>
          </div>
          <div class="shot-gallery-grid">
            ${cardsHtml || '<div class="dash-card" style="grid-column:1/-1;"><div class="dash-empty-inline">No hay capturas en el caso actual.</div></div>'}
          </div>
        </div>
      `;

      host.querySelector('#shots-upload-btn')?.addEventListener('click', () => document.getElementById('file-add-screenshot')?.click());
      host.querySelectorAll('[data-shot-open]').forEach(el => el.addEventListener('click', () => {
        const s = shots[Number(el.getAttribute('data-shot-open'))];
        if (s) this.ui.openLightbox({ dataUrl: s.dataUrl, title: s.title, caption: s.caption, nodeId: s.evidenceRef ? null : s.nodeId, evidenceRef: s.evidenceRef });
      }));
      host.querySelectorAll('[data-shot-jump]').forEach(el => el.addEventListener('click', () => this.jumpToNode(el.getAttribute('data-shot-jump'))));
      host.querySelectorAll('[data-shot-gps]').forEach(el => el.addEventListener('click', () => {
        const s = shots[Number(el.getAttribute('data-shot-gps'))];
        const srcNode = s ? this.store.getNode(s.nodeId) : null;
        if (!s?.exif || !srcNode) return;
        const gpsNode = this.store.addNode({ type: 'location', label: `${s.exif.lat}, ${s.exif.lon}`, subtitle: 'Coordenadas EXIF', geo: { lat: s.exif.lat, lon: s.exif.lon }, x: srcNode.x + 190, y: srcNode.y + 80 });
        this.store.addEdge(srcNode.id, gpsNode.id, { label: 'EXIF GPS' });
        this.jumpToNode(gpsNode.id);
        this.ui.toast('Nodo GPS creado desde EXIF');
      }));
    }

    // ------------------------------------------------------------------------
    // 6. ATTACHED FILES VIEW
    // ------------------------------------------------------------------------
    renderFilesView() {
      const host = document.getElementById('view-files');
      if (!host) return;
      const g = this.store.graph;
      const files = [];
      g.nodes.forEach(n => {
        if (n.shape === 'file' && n.fileData) files.push({ fileData: n.fileData, notes: n.notes || '', nodeId: n.id, parentLabel: 'Nodo de archivo', attachmentRef: null });
        (n.attachments || []).forEach((att, attIdx) => files.push({ fileData: att, notes: att.notes || '', nodeId: n.id, parentLabel: `Adjunto en: ${n.label}`, attachmentRef: { nodeId: n.id, attIdx } }));
      });

      const rowsHtml = files.map((f, idx) => `
        <tr>
          <td><span class="file-ext-pill">${esc(f.fileData.ext || 'FILE')}</span></td>
          <td><strong>${esc(f.fileData.name)}</strong></td>
          <td>${esc(f.parentLabel)}</td>
          <td style="font-family:var(--font-mono);">${window.Grafos.Files.formatFileSize(f.fileData.size)}</td>
          <td style="font-family:var(--font-mono);font-size:11px;">${esc((f.fileData.sha256 || '—').slice(0, 16))}${f.fileData.sha256 ? '…' : ''}</td>
          <td>
            <div style="display:flex;gap:5px;">
              <button type="button" class="tb-btn btn-sm tb-btn-primary" data-file-view="${idx}">Visor</button>
              <button type="button" class="tb-btn btn-sm" data-file-dl="${idx}">↓</button>
              <button type="button" class="tb-btn btn-sm" data-file-jump="${esc(f.nodeId)}">Lienzo</button>
            </div>
          </td>
        </tr>
      `).join('');

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div><h1 class="dash-title">Archivos Anexados</h1><p class="dash-subtitle">${files.length} archivo(s) incrustados en el proyecto con integridad SHA-256</p></div>
            <div class="dash-header-actions"><button type="button" id="files-upload-btn" class="tb-btn tb-btn-primary">+ Anexar Archivo</button></div>
          </div>
          <div class="dash-table-wrap">
            <table class="dash-table">
              <thead><tr><th>Tipo</th><th>Nombre</th><th>Ubicación</th><th>Tamaño</th><th>SHA-256</th><th>Acciones</th></tr></thead>
              <tbody>${rowsHtml || '<tr><td colspan="6" class="dash-table-empty">Sin archivos anexados todavía.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;

      host.querySelector('#files-upload-btn')?.addEventListener('click', () => document.getElementById('file-add-attachment')?.click());
      host.querySelectorAll('[data-file-view]').forEach(b => b.addEventListener('click', () => {
        const f = files[Number(b.getAttribute('data-file-view'))];
        if (f) this.ui.openFileViewer({ fileData: f.fileData, notes: f.notes, nodeId: f.attachmentRef ? null : f.nodeId, attachmentRef: f.attachmentRef });
      }));
      host.querySelectorAll('[data-file-dl]').forEach(b => b.addEventListener('click', () => {
        const f = files[Number(b.getAttribute('data-file-dl'))];
        if (f) this.ui.downloadAttachedFile(f.fileData);
      }));
      host.querySelectorAll('[data-file-jump]').forEach(b => b.addEventListener('click', () => this.jumpToNode(b.getAttribute('data-file-jump'))));
    }

    // ------------------------------------------------------------------------
    // 6b. GRAPH INTELLIGENCE, CROSS-DOMAIN UTC & PLAYBOOKS
    // ------------------------------------------------------------------------
    renderIntelView() {
      const host = document.getElementById('view-intel');
      if (!host) return;
      const Intel = window.Grafos.Intel;
      if (!Intel) return;
      const g = this.store.graph;

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Inteligencia de Grafo, Perfilado UTC y Playbooks</h1>
              <p class="dash-subtitle">Detección de puentes, ciclos, clústeres, huellas temporales cruzadas (on-chain + off-chain) y automatización</p>
            </div>
          </div>
          <div class="tabs-bar">
            <button type="button" class="tab-btn ${this.intelTab === 'network' ? 'active' : ''}" data-itab="network">Red, Puentes y Correlaciones</button>
            <button type="button" class="tab-btn ${this.intelTab === 'temporal' ? 'active' : ''}" data-itab="temporal">Perfilador Temporal UTC</button>
            <button type="button" class="tab-btn ${this.intelTab === 'playbooks' ? 'active' : ''}" data-itab="playbooks">Reglas y Playbooks</button>
            <button type="button" class="tab-btn ${this.intelTab === 'dorks' ? 'active' : ''}" data-itab="dorks">Dorks y Pivotes (Offline)</button>
          </div>
          <div id="intel-tab-body"></div>
        </div>
      `;

      const body = host.querySelector('#intel-tab-body');
      const renderSub = () => {
        if (this.intelTab === 'network') {
          const st = Intel.analyzeGraphStructure(g);
          const corrHtml = st.correlations.map((c, idx) => `
            <div class="corr-match-item">
              <div>
                <strong>${esc(c.nodeA.label)}</strong> ↔ <strong>${esc(c.nodeB.label)}</strong>
                <div class="corr-match-tags">Pivote: ${esc(c.pivotValue)} (${esc(c.kindA)} / ${esc(c.kindB)}) ${c.isDuplicateCandidate ? '· POSIBLE DUPLICADO' : ''}</div>
              </div>
              <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                ${!c.alreadyConnected ? `<button type="button" class="tb-btn btn-sm tb-btn-primary intel-conn" data-cidx="${idx}">Conectar</button>` : '<span class="file-ext-pill">Conectados</span>'}
                <button type="button" class="tb-btn btn-sm intel-merge" data-cidx="${idx}">Fusionar</button>
              </div>
            </div>
          `).join('');

          const hubsHtml = st.hubs.slice(0, 6).map(h => `
            <button type="button" class="dash-list-row dash-jump-node" data-nid="${esc(h.node.id)}">
              <span class="file-ext-pill">B:${h.betweenness}</span>
              <span class="dash-list-main"><span class="dash-list-title">${esc(h.node.label)}</span><span class="dash-list-sub">${h.degree} enlaces · intermediación estructural</span></span>
              <span class="dash-arrow">↗</span>
            </button>
          `).join('');

          const clustersHtml = st.clusters.map((cl, idx) => `
            <div class="attachment-item" style="cursor:default;">
              <div class="attachment-main">
                <span class="file-ext-pill">CLÚSTER #${idx + 1}</span>
                <div class="attachment-meta">
                  <div class="attachment-name">${cl.length} entidades: ${esc(cl.slice(0, 4).map(n => n.label).join(', '))}${cl.length > 4 ? '…' : ''}</div>
                </div>
              </div>
              <div class="attachment-btns">
                <button type="button" class="tb-btn btn-sm intel-hl-cluster" data-cl="${idx}">Resaltar</button>
                <button type="button" class="tb-btn btn-sm tb-btn-primary intel-wrap-cluster" data-cl="${idx}">Agrupar</button>
              </div>
            </div>
          `).join('');

          const cyclesHtml = st.cycles.map((cy, idx) => {
            const labels = cy.map(id => this.store.getNode(id)?.label || id).join(' → ');
            return `
              <div class="attachment-item" style="cursor:default;">
                <div class="attachment-main">
                  <span class="file-ext-pill" style="background:var(--accent-coral);">CICLO ${cy.length}</span>
                  <div class="attachment-name">${esc(labels)}</div>
                </div>
                <button type="button" class="tb-btn btn-sm intel-hl-cycle" data-cy="${idx}">Resaltar</button>
              </div>
            `;
          }).join('');

          body.innerHTML = `
            <div class="dash-grid-2">
              <div class="dash-card">
                <div class="dash-card-head"><h2>Correlaciones Cruzadas y Duplicados (${st.correlations.length})</h2></div>
                <div class="attachment-list">${corrHtml || '<div class="dash-empty-inline">Sin pivotes repetidos sin resolver entre nodos.</div>'}</div>
              </div>
              <div class="dash-card">
                <div class="dash-card-head"><h2>Nodos Puente / Brokers (Betweenness Centrality)</h2></div>
                <div class="dash-list">${hubsHtml || '<div class="dash-empty-inline">Añade conexiones para calcular intermediación.</div>'}</div>
              </div>
            </div>

            <div class="dash-grid-2" style="margin-top:14px;">
              <div class="dash-card">
                <div class="dash-card-head"><h2>Comunidades Detectadas (${st.clusters.length})</h2></div>
                <div class="attachment-list">${clustersHtml || '<div class="dash-empty-inline">No hay clústeres multi-nodo todavía.</div>'}</div>
              </div>
              <div class="dash-card">
                <div class="dash-card-head"><h2>Ciclos / Flujos Circulares (${st.cycles.length}) y Huérfanos (${st.orphans.length})</h2></div>
                <div class="attachment-list">
                  ${cyclesHtml || '<div class="dash-empty-inline">No se detectaron ciclos cerrados.</div>'}
                  ${st.orphans.map(o => `<button type="button" class="dash-list-row dash-jump-node" data-nid="${esc(o.id)}"><span class="tlp-pill tlp-amber">HUÉRFANO</span><span class="dash-list-title">${esc(o.label)}</span></button>`).join('')}
                </div>
              </div>
            </div>
          `;

          body.querySelectorAll('.intel-conn').forEach(b => b.addEventListener('click', () => {
            const c = st.correlations[Number(b.getAttribute('data-cidx'))];
            if (!c) return;
            this.store.addEdge(c.nodeA.id, c.nodeB.id, { label: `Pivote: ${c.pivotValue}`, style: 'dashed', color: '#22d3ee' });
            this.renderIntelView();
            this.ui.toast('Conexión creada');
          }));
          body.querySelectorAll('.intel-merge').forEach(b => b.addEventListener('click', () => {
            const c = st.correlations[Number(b.getAttribute('data-cidx'))];
            if (!c || !confirm(`¿Fusionar "${c.nodeB.label}" dentro de "${c.nodeA.label}"?`)) return;
            this.store.mergeNodes([c.nodeA.id, c.nodeB.id]);
            this.renderIntelView();
            this.ui.toast('Entidades fusionadas');
          }));
          body.querySelectorAll('.intel-hl-cluster').forEach(b => b.addEventListener('click', () => {
            const idx = Number(b.getAttribute('data-cl'));
            const cl = st.clusters[idx];
            if (!cl) return;
            this.store.highlightOverlay = { nodeIds: new Set(cl.map(n => n.id)), label: `Clúster #${idx + 1} (${cl.length} nodos)` };
            this.switchView('canvas', { fit: true });
            this.ui.updateAll();
          }));
          body.querySelectorAll('.intel-wrap-cluster').forEach(b => b.addEventListener('click', () => {
            const idx = Number(b.getAttribute('data-cl'));
            const cl = st.clusters[idx];
            if (!cl?.length) return;
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            cl.forEach(n => { minX = Math.min(minX, n.x - 85); minY = Math.min(minY, n.y - 75); maxX = Math.max(maxX, n.x + 85); maxY = Math.max(maxY, n.y + 85); });
            this.store.addGroup({ x: minX, y: minY, width: Math.max(240, maxX - minX), height: Math.max(180, maxY - minY), label: `Comunidad #${idx + 1}` });
            this.switchView('canvas', { fit: true });
          }));
          body.querySelectorAll('.intel-hl-cycle').forEach(b => b.addEventListener('click', () => {
            const idx = Number(b.getAttribute('data-cy'));
            const cy = st.cycles[idx];
            if (!cy) return;
            this.store.highlightOverlay = { nodeIds: new Set(cy), label: `Ciclo detectado (${cy.length} nodos)` };
            this.switchView('canvas', { fit: true });
            this.ui.updateAll();
          }));
          body.querySelectorAll('.dash-jump-node').forEach(b => b.addEventListener('click', () => this.jumpToNode(b.getAttribute('data-nid'))));
        } else if (this.intelTab === 'temporal') {
          const tf = Intel.analyzeTemporalFingerprint(g);
          const maxH = Math.max(1, ...tf.globalHist);
          const barsHtml = tf.globalHist.map((cnt, hr) => {
            const pct = Math.round((cnt / maxH) * 100);
            return `<div class="crypto-utc-bar-wrap" title="${String(hr).padStart(2, '0')}:00 UTC — ${cnt} muestra(s)">
              <div class="crypto-utc-bar" style="height:${Math.max(4, pct)}%;opacity:${cnt > 0 ? 0.95 : 0.18};"></div>
              <span class="crypto-utc-lbl">${hr % 3 === 0 ? String(hr).padStart(2, '0') : ''}</span>
            </div>`;
          }).join('');

          const profRows = tf.profiles.map(p => `
            <tr>
              <td><strong style="cursor:pointer;" class="dash-jump-node" data-nid="${esc(p.node.id)}">${esc(p.node.label)}</strong></td>
              <td><span class="file-ext-pill">${esc(p.sourceKind)}</span></td>
              <td style="font-family:var(--font-mono);">${p.count}</td>
              <td style="font-family:var(--font-mono);">${esc(p.estimate?.sleepWindowUtc || 'Muestras insuficientes (<3)')}</td>
              <td><strong>${esc(p.estimate?.estimatedOffset || '—')}</strong></td>
            </tr>
          `).join('');

          const pairRows = tf.pairs.map(pr => `
            <div class="corr-match-item">
              <span><strong>${esc(pr.a.node.label)}</strong> ↔ <strong>${esc(pr.b.node.label)}</strong></span>
              <span class="file-ext-pill" style="background:var(--accent-green);">${pr.similarityPct}% coincidencia UTC</span>
            </div>
          `).join('');

          body.innerHTML = `
            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Huella Horaria Global del Caso (00:00–23:59 UTC)</h2>
                <span class="file-ext-pill">${tf.globalEstimate ? `Zona probable: ${esc(tf.globalEstimate.estimatedOffset)} · Descanso: ${esc(tf.globalEstimate.sleepWindowUtc)}` : 'Muestras insuficientes (<3 con hora)'}</span>
              </div>
              <div class="crypto-utc-chart">${barsHtml}</div>
            </div>

            <div class="dash-grid-2" style="margin-top:14px;">
              <div class="dash-card">
                <div class="dash-card-head"><h2>Perfiles Temporales por Entidad (${tf.profiles.length})</h2></div>
                <div class="dash-table-wrap">
                  <table class="dash-table">
                    <thead><tr><th>Entidad</th><th>Fuente</th><th>Muestras</th><th>Ventana inactiva</th><th>UTC est.</th></tr></thead>
                    <tbody>${profRows || '<tr><td colspan="5" class="dash-table-empty">Sin timestamps horarios (usa Trazador Cripto o fotos EXIF).</td></tr>'}</tbody>
                  </table>
                </div>
              </div>
              <div class="dash-card">
                <div class="dash-card-head"><h2>Coincidencia Conductual Cruzada</h2></div>
                <div class="attachment-list">${pairRows || '<div class="dash-empty-inline">Se requieren 2+ entidades con ≥ 2 eventos horarios para comparar patrones.</div>'}</div>
              </div>
            </div>
          `;
          body.querySelectorAll('.dash-jump-node').forEach(b => b.addEventListener('click', () => this.jumpToNode(b.getAttribute('data-nid'))));
        } else if (this.intelTab === 'dorks') {
          const Tools = window.Grafos.OsintTools;
          const scope = this._dorksScope || 'all';
          const platFilter = this._dorksPlat || 'all';
          const targetNodes = (scope === 'selected' && this.store.selection.nodes.size > 0)
            ? g.nodes.filter(n => this.store.selection.nodes.has(n.id))
            : g.nodes;
          const allDorks = Tools?.buildDorksForNodes ? Tools.buildDorksForNodes(targetNodes) : [];
          const platforms = [...new Set(allDorks.map(d => d.platform))];
          const dorks = platFilter === 'all' ? allDorks : allDorks.filter(d => d.platform === platFilter);

          const rowsHtml = dorks.map((d, idx) => {
            const safeHref = /^https:\/\//i.test(d.url) ? d.url : '#';
            return `
              <div class="dork-row">
                <span class="file-ext-pill">${esc(d.platform)}</span>
                <span class="dork-node-lbl" title="${esc(d.nodeLabel)}">${esc(d.nodeLabel)}</span>
                <code class="dork-query">${esc(d.query)}</code>
                <div class="dork-actions">
                  <button type="button" class="tb-btn btn-sm dork-copy-btn" data-didx="${idx}">Copiar</button>
                  <a class="tb-btn btn-sm tb-btn-primary" href="${esc(safeHref)}" target="_blank" rel="noopener noreferrer">Abrir ↗</a>
                </div>
              </div>
            `;
          }).join('');

          body.innerHTML = `
            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Generador Offline de Dorks y Pivotes (${dorks.length})</h2>
                <span class="file-ext-pill">100% LOCAL · CERO PETICIONES</span>
              </div>
              <p class="export-card-desc">Construye consultas exactas para Google, Shodan, Censys, GitHub, crt.sh y Wayback a partir de tus entidades sin enviar ningún dato por red. Los enlaces solo se abren cuando haces clic en "Abrir".</p>
              <div class="dash-filter-bar">
                <select id="dorks-scope-sel" class="field-select" style="width:240px;">
                  <option value="all" ${scope === 'all' ? 'selected' : ''}>Todas las entidades (${g.nodes.length})</option>
                  <option value="selected" ${scope === 'selected' ? 'selected' : ''}>Solo selección del lienzo (${this.store.selection.nodes.size})</option>
                </select>
                <select id="dorks-plat-sel" class="field-select" style="width:230px;">
                  <option value="all" ${platFilter === 'all' ? 'selected' : ''}>Todas las plataformas (${allDorks.length})</option>
                  ${platforms.map(p => `<option value="${esc(p)}" ${platFilter === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
                </select>
                <button type="button" id="dorks-copy-all" class="tb-btn btn-sm" ${dorks.length ? '' : 'disabled'}>Copiar Todos (${dorks.length})</button>
              </div>
              <div class="dork-list">
                ${rowsHtml || '<div class="dash-empty-inline">Añade dominios, IPs, emails, billeteras, personas o perfiles sociales para generar dorks locales.</div>'}
              </div>
            </div>
          `;

          const copyText = async (txt, okMsg) => {
            try {
              if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(txt);
              else {
                const ta = document.createElement('textarea');
                ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
              }
              this.ui.toast(okMsg);
            } catch {
              this.ui.toast('No se pudo copiar al portapapeles');
            }
          };

          body.querySelector('#dorks-scope-sel')?.addEventListener('change', (e) => {
            this._dorksScope = e.target.value;
            renderSub();
          });
          body.querySelector('#dorks-plat-sel')?.addEventListener('change', (e) => {
            this._dorksPlat = e.target.value;
            renderSub();
          });
          body.querySelector('#dorks-copy-all')?.addEventListener('click', () => {
            const payload = dorks.map(d => `[${d.platform} | ${d.nodeLabel}] ${d.query}`).join('\n');
            copyText(payload, `${dorks.length} query(s) copiados`);
          });
          body.querySelectorAll('.dork-copy-btn').forEach(btn => btn.addEventListener('click', () => {
            const d = dorks[Number(btn.getAttribute('data-didx'))];
            if (d) copyText(d.query, `Query de ${d.platform} copiado`);
          }));
        } else {
          const rules = Intel.ensurePlaybooks(g);
          const preview = Intel.runLocalPlaybooks(this.store, true);
          const enrichableNodes = g.nodes.filter(n => window.Grafos.OsintOnline?.getActionsForNode(n).length > 0);

          const rulesHtml = rules.map((r, idx) => `
            <label class="attachment-item" style="cursor:pointer;">
              <div class="attachment-main">
                <input type="checkbox" class="pb-rule-chk" data-ridx="${idx}" ${r.enabled ? 'checked' : ''}>
                <div class="attachment-meta">
                  <div class="attachment-name">${esc(r.name)}</div>
                  <div class="attachment-size">${r.builtin ? 'Regla nativa' : `Si ${esc(r.matchField)} contiene "${esc(r.matchContains)}"`}</div>
                </div>
              </div>
              ${!r.builtin ? `<button type="button" class="kv-del pb-rule-del" data-ridx="${idx}">&times;</button>` : ''}
            </label>
          `).join('');

          body.innerHTML = `
            <div class="dash-grid-2">
              <div class="dash-card">
                <div class="dash-card-head">
                  <h2>Reglas Locales de Triaje (${preview.length} coincidencias)</h2>
                  <button type="button" id="pb-apply-all" class="tb-btn btn-sm tb-btn-primary" ${preview.length ? '' : 'disabled'}>Aplicar (${preview.length})</button>
                </div>
                <div class="attachment-list">${rulesHtml}</div>
                <div class="field-label" style="margin-top:6px;">Crear regla personalizada (Si → Entonces):</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <select id="pb-c-field" class="field-select" style="width:110px;">
                    <option value="text">Texto/Nota</option>
                    <option value="type">Tipo</option>
                    <option value="tlp">TLP</option>
                  </select>
                  <input id="pb-c-needle" type="text" class="field-input" style="flex:1;min-width:120px;" placeholder="Contiene (ej: phishing, tor...)">
                  <input id="pb-c-risk" type="number" min="0" max="100" class="field-input" style="width:90px;" placeholder="Riesgo %">
                  <button type="button" id="pb-c-add" class="tb-btn tb-btn-primary">+ Regla</button>
                </div>
              </div>

              <div class="dash-card">
                <div class="dash-card-head"><h2>Playbook Online Encadenado (1 Clic)</h2></div>
                <p class="export-card-desc">Ejecuta en cadena todas las consultas pasivas de un nodo (ej. Dominio → DNS + RDAP + crt.sh + Wayback) y materializa el árbol completo.</p>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <select id="pb-chain-node" class="field-select" style="flex:1;">
                    ${enrichableNodes.map(n => `<option value="${esc(n.id)}">${esc(n.label)} (${esc(n.type)})</option>`).join('') || '<option value="">Sin nodos enriquecibles (Dominio, IP, Email, URL...)</option>'}
                  </select>
                  <button type="button" id="pb-chain-run" class="tb-btn tb-btn-primary" ${enrichableNodes.length ? '' : 'disabled'}>Ejecutar Cadena</button>
                </div>
                <div id="pb-chain-status" class="field-label"></div>
                ${preview.length ? `
                  <div class="insp-card-title" style="margin-top:8px;">Vista previa de ajustes locales</div>
                  <div class="attachment-list" style="max-height:170px;overflow-y:auto;">
                    ${preview.map(p => `<div class="audit-row"><span class="audit-act">${esc(p.rule)}</span><span class="audit-det">${esc(p.detail)}</span></div>`).join('')}
                  </div>
                ` : ''}
              </div>
            </div>
          `;

          body.querySelectorAll('.pb-rule-chk').forEach(chk => chk.addEventListener('change', () => {
            rules[Number(chk.getAttribute('data-ridx'))].enabled = chk.checked;
            this.store.scheduleSave();
            renderSub();
          }));
          body.querySelectorAll('.pb-rule-del').forEach(btn => btn.addEventListener('click', () => {
            rules.splice(Number(btn.getAttribute('data-ridx')), 1);
            this.store.scheduleSave();
            renderSub();
          }));
          body.querySelector('#pb-apply-all')?.addEventListener('click', () => {
            const res = Intel.runLocalPlaybooks(this.store, false);
            this.ui.toast(`Playbooks aplicados: ${res.length} ajuste(s)`);
            renderSub();
          });
          body.querySelector('#pb-c-add')?.addEventListener('click', () => {
            const field = body.querySelector('#pb-c-field').value;
            const needle = body.querySelector('#pb-c-needle').value.trim();
            const risk = Number(body.querySelector('#pb-c-risk').value);
            if (!needle) return;
            rules.push({
              id: window.Grafos.uid('pb'),
              name: `Si ${field} contiene "${needle}" → riesgo ≥ ${Number.isFinite(risk) ? risk : 75}%`,
              enabled: true,
              matchField: field,
              matchContains: needle,
              setRisk: Number.isFinite(risk) && risk > 0 ? risk : 75
            });
            this.store.scheduleSave();
            renderSub();
          });
          body.querySelector('#pb-chain-run')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const nid = body.querySelector('#pb-chain-node')?.value;
            const target = this.store.getNode(nid);
            const stEl = body.querySelector('#pb-chain-status');
            if (!target) return;
            btn.disabled = true;
            stEl.textContent = `Ejecutando consultas encadenadas sobre ${target.label}...`;
            try {
              const out = await Intel.runOnlineChainForNode(this.store, target);
              stEl.textContent = `Completado (${out.executed.join(' → ')}): +${out.totalNodes} nodos, +${out.totalEdges} conexiones.`;
              this.ui.toast(`Playbook completado: +${out.totalNodes} nodos`);
            } catch (err) {
              stEl.textContent = `Bloqueado/Error: ${err.message}`;
            } finally {
              btn.disabled = false;
            }
          });
        }
      };

      host.querySelectorAll('[data-itab]').forEach(b => b.addEventListener('click', () => {
        this.intelTab = b.getAttribute('data-itab');
        host.querySelectorAll('[data-itab]').forEach(x => x.classList.toggle('active', x === b));
        renderSub();
      }));
      renderSub();
    }

    // ------------------------------------------------------------------------
    // 7. CRYPTO TRACER VIEW
    // ------------------------------------------------------------------------
    renderCryptoView() {
      const host = document.getElementById('view-crypto');
      if (!host) return;
      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Trazador de Billeteras y Flujos Cripto</h1>
              <p class="dash-subtitle">Consulta EVM (ETH, BSC, Polygon, L2) y Bitcoin, análisis de contrapartes, holdings y materialización al grafo</p>
            </div>
          </div>
          <div id="crypto-view-mount" class="dash-card"></div>
        </div>
      `;
      this.modals.mountCryptoTracerInto(host.querySelector('#crypto-view-mount'), {
        onMaterialized: () => this.switchView('canvas', { fit: true })
      });
    }

    // ------------------------------------------------------------------------
    // 8. IMPORTERS VIEW
    // ------------------------------------------------------------------------
    renderImportersView() {
      const host = document.getElementById('view-importers');
      if (!host) return;
      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div><h1 class="dash-title">Importadores Offline (IoCs, CSV y STIX 2.1)</h1><p class="dash-subtitle">Extrae indicadores con Defang/Refang, importa relaciones CSV o carga paquetes estándar CTI STIX 2.1</p></div>
          </div>
          <div class="tabs-bar">
            <button type="button" class="tab-btn ${this.importerTab === 'ioc' ? 'active' : ''}" data-imptab="ioc">Extractor de IoCs</button>
            <button type="button" class="tab-btn ${this.importerTab === 'csv' ? 'active' : ''}" data-imptab="csv">Importador CSV / TSV</button>
            <button type="button" class="tab-btn ${this.importerTab === 'stix' ? 'active' : ''}" data-imptab="stix">Importador STIX 2.1</button>
          </div>
          <div id="importers-view-mount" class="dash-card"></div>
        </div>
      `;
      const mountBox = host.querySelector('#importers-view-mount');
      const mountTab = () => {
        if (this.importerTab === 'ioc') this.modals.mountIoCInto(mountBox, { onDone: () => this.switchView('canvas', { fit: true }) });
        else if (this.importerTab === 'csv') this.modals.mountCsvInto(mountBox, { onDone: () => this.switchView('canvas', { fit: true }) });
        else this.modals.mountStixInto(mountBox, { onDone: () => this.switchView('canvas', { fit: true }) });
      };
      host.querySelectorAll('[data-imptab]').forEach(b => b.addEventListener('click', () => {
        this.importerTab = b.getAttribute('data-imptab');
        host.querySelectorAll('[data-imptab]').forEach(x => x.classList.toggle('active', x === b));
        mountTab();
      }));
      mountTab();
    }

    // ------------------------------------------------------------------------
    // 9. OSINT MATH CALCULATOR VIEW
    // ------------------------------------------------------------------------
    renderCalcView() {
      const host = document.getElementById('view-calc');
      if (!host) return;
      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div><h1 class="dash-title">Calculadora Matemática OSINT (100% Local)</h1><p class="dash-subtitle">Discord Snowflake, IPv4/CIDR, UNIX Timestamps, coordenadas GPS y codecs/SHA-256</p></div>
          </div>
          <div id="calc-view-mount"></div>
        </div>
      `;
      this.modals.mountOsintCalcInto(host.querySelector('#calc-view-mount'));
    }

    // ------------------------------------------------------------------------
    // 9b. STORYBOARDS & BRIEFING VIEW
    // ------------------------------------------------------------------------
    renderStoryboardsView() {
      const host = document.getElementById('view-storyboards');
      if (!host) return;
      const g = this.store.graph;
      g.storyboards = Array.isArray(g.storyboards) ? g.storyboards : [];
      const scenes = g.storyboards;
      const selIds = [...this.store.selection.nodes];

      const listHtml = scenes.map((sc, idx) => `
        <div class="attachment-item" style="cursor:default;">
          <div class="attachment-main">
            <span class="file-ext-pill">ESCENA ${idx + 1}</span>
            <div class="attachment-meta">
              <div class="attachment-name">${esc(sc.title)}</div>
              <div class="attachment-size">${esc(sc.description)} · ${(sc.nodeIds || []).length} nodo(s) enfocados</div>
            </div>
          </div>
          <div class="attachment-btns">
            <button type="button" class="tb-btn btn-sm tb-btn-primary sb-play-idx" data-sidx="${idx}">▶ Ver</button>
            <button type="button" class="tb-btn btn-sm sb-up" data-sidx="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="tb-btn btn-sm sb-dn" data-sidx="${idx}" ${idx === scenes.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="tb-btn btn-sm tb-btn-danger sb-del" data-sidx="${idx}">&times;</button>
          </div>
        </div>
      `).join('');

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Storyboards y Escenas Guiadas</h1>
              <p class="dash-subtitle">Guarda capítulos visuales de tu investigación; se reproducen en el Lienzo y dentro del Informe HTML exportado</p>
            </div>
            <div class="dash-header-actions">
              <button type="button" id="sb-play-all" class="tb-btn tb-btn-primary" ${scenes.length ? '' : 'disabled'}>▶ Reproducir Briefing (${scenes.length})</button>
            </div>
          </div>

          <div class="dash-card">
            <div class="dash-card-head"><h2>Nueva Escena de Storyboard</h2></div>
            <div class="dash-grid-2">
              <input id="sb-new-title" type="text" class="field-input" placeholder="Título (ej: 3. Cashout hacia Exchange)">
              <input id="sb-new-desc" type="text" class="field-input" placeholder="Explicación narrativa de lo que ocurre en esta escena...">
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <span class="field-label" style="margin:0;">Nodos seleccionados actualmente en el lienzo: <strong>${selIds.length}</strong> (si no hay selección, enfoca todos los visibles).</span>
              <button type="button" id="sb-add-btn" class="tb-btn tb-btn-primary">+ Guardar Escena</button>
            </div>
          </div>

          <div class="dash-card">
            <div class="dash-card-head"><h2>Secuencia de Escenas (${scenes.length})</h2></div>
            <div class="attachment-list">${listHtml || '<div class="dash-empty-inline">Aún no hay escenas creadas.</div>'}</div>
          </div>
        </div>
      `;

      host.querySelector('#sb-play-all')?.addEventListener('click', () => this.playStoryboard(0));
      host.querySelector('#sb-add-btn')?.addEventListener('click', () => {
        const title = host.querySelector('#sb-new-title').value.trim() || `Escena ${scenes.length + 1}`;
        const desc = host.querySelector('#sb-new-desc').value.trim();
        const vp = this.canvas.getViewport();
        const rect = this.canvas.svg.getBoundingClientRect();
        const center = rect.width > 0
          ? this.canvas.getStageCenterWorld()
          : { x: 0, y: 0 };
        scenes.push({
          id: window.Grafos.uid('sb'),
          title,
          description: desc,
          nodeIds: selIds.length ? selIds : g.nodes.map(n => n.id),
          focusCenter: { x: Math.round(center.x), y: Math.round(center.y), zoom: vp.zoom || 1 }
        });
        window.Grafos.Intel?.recordAudit(g, 'Escena Storyboard añadida', title);
        this.store.scheduleSave();
        this.renderStoryboardsView();
        this.ui.toast('Escena guardada en Storyboard');
      });
      host.querySelectorAll('.sb-play-idx').forEach(b => b.addEventListener('click', () => this.playStoryboard(Number(b.getAttribute('data-sidx')))));
      host.querySelectorAll('.sb-up').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-sidx'));
        if (i > 0) { [scenes[i - 1], scenes[i]] = [scenes[i], scenes[i - 1]]; this.store.scheduleSave(); this.renderStoryboardsView(); }
      }));
      host.querySelectorAll('.sb-dn').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-sidx'));
        if (i < scenes.length - 1) { [scenes[i + 1], scenes[i]] = [scenes[i], scenes[i + 1]]; this.store.scheduleSave(); this.renderStoryboardsView(); }
      }));
      host.querySelectorAll('.sb-del').forEach(b => b.addEventListener('click', () => {
        scenes.splice(Number(b.getAttribute('data-sidx')), 1);
        this.store.scheduleSave();
        this.renderStoryboardsView();
      }));
    }

    // ------------------------------------------------------------------------
    // 10. EXPORT, PSEUDONYMIZATION & AES-256-GCM ENCRYPTION VIEW
    // ------------------------------------------------------------------------
    renderExportView() {
      const host = document.getElementById('view-export');
      if (!host) return;
      const g = this.store.graph;
      const geoCount = g.nodes.filter(n => n.geo && Number.isFinite(n.geo.lat)).length;
      const piiCount = g.nodes.filter(n => n.sensitive || n.tlp === 'RED' || n.tlp === 'AMBER').length;

      const exportCards = [
        { k: 'html', badge: 'RECOMENDADO', title: 'Informe Interactivo (.html)', desc: 'Archivo HTML 100% offline con grafo navegable, Storyboards guiados, links y descarga de archivos.' },
        { k: 'md',   badge: 'TEXTO',       title: 'Informe Markdown (.md)', desc: 'Documento estructurado con entidades, narrativa, ranking ACH, conexiones y cronología.' },
        { k: 'pdf',  badge: 'IMPRESIÓN',   title: 'Informe Imprimible / PDF', desc: 'Vista de impresión limpia optimizada para generar PDF desde el navegador.' },
        { k: 'json', badge: 'PROYECTO',    title: 'Proyecto Editable (.grafos.json)', desc: 'Respaldo completo del caso incluyendo posiciones, propiedades, capturas y archivos.' },
        { k: 'stix', badge: 'CTI / STIX',  title: 'Bundle STIX 2.1 (.stix.json)', desc: 'Estándar OASIS CTI con SDOs, SCOs y relaciones interoperable con MISP u OpenCTI.' },
        { k: 'graphml', badge: 'XML / GEPHI', title: 'Grafo GraphML (.graphml)', desc: 'Formato XML estándar con atributos listo para abrir en Gephi, yEd y Maltego.' },
        { k: 'edges-csv', badge: 'TABLA CSV', title: 'Relaciones CSV (.csv)', desc: 'Tabla RFC-4180 de aristas (origen, relación, destino, fecha y escala OTAN).' },
        { k: 'svg',  badge: 'VECTORIAL',   title: 'Vectorial SVG (con Links)', desc: 'Gráfico escalable sin pérdida de calidad manteniendo enlaces interactivos.' },
        { k: 'png',  badge: 'IMAGEN',      title: 'Imagen PNG (Alta Res.)', desc: 'Renderizado directo del grafo actual listo para presentaciones o anexos.' },
        { k: 'geojson', badge: `${geoCount} GEO`, title: 'Ubicaciones GeoJSON (.geojson)', desc: 'Exporta los nodos con coordenadas geográficas para QGIS u otros visores GIS.' },
        { k: 'kml',  badge: `${geoCount} GEO`, title: 'Google Earth (.kml)', desc: 'Capa KML con marcadores geoespaciales de la investigación.' }
      ];

      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div>
              <h1 class="dash-title">Exportar, Pseudonimizar y Cifrar</h1>
              <p class="dash-subtitle">Entregables de "${esc(g.projectTitle)}" ${this.store.redactMode ? '· MODO CENSURA ACTIVO' : ''}</p>
            </div>
          </div>

          <div class="dash-card" style="padding:10px 14px;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;font-weight:700;">
              <input id="exp-defang-chk" type="checkbox" ${this.exportDefang ? 'checked' : ''}>
              <span>Defang automático de IoCs en HTML y Markdown (<code>hxxp://</code>, <code>[.]</code>, <code>[@]</code>)</span>
            </label>
            <span class="file-ext-pill" id="exp-defang-pill">${this.exportDefang ? 'DEFANG ACTIVO' : 'URLs NORMALES'}</span>
          </div>

          <div class="export-grid">
            ${exportCards.map(c => `
              <div class="dash-card export-card">
                <div class="dash-card-head">
                  <h2>${esc(c.title)}</h2>
                  <span class="file-ext-pill">${esc(c.badge)}</span>
                </div>
                <p class="export-card-desc">${esc(c.desc)}</p>
                <button type="button" class="tb-btn tb-btn-primary" data-exp-action="${c.k}">Exportar</button>
              </div>
            `).join('')}
          </div>

          <div class="dash-grid-2">
            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Exportación Pseudonimizada (Zero-Leak)</h2>
                <span class="file-ext-pill">${piiCount} TLP:RED/AMBER</span>
              </div>
              <p class="export-card-desc">Sustituye entidades sensibles por alias consistentes (<code>SUJETO_01</code>, <code>WALLET_01</code>, <code>IP_01</code>) manteniendo intacto el informe HTML y genera aparte tu <code>mapa-claves.json</code> privado.</p>
              <button type="button" id="exp-pseudo-btn" class="tb-btn tb-btn-primary">Generar Bundle Pseudonimizado</button>
            </div>

            <div class="dash-card">
              <div class="dash-card-head">
                <h2>Respaldo Cifrado AES-256-GCM (.grafos.enc.json)</h2>
                <span class="file-ext-pill">WEB CRYPTO NATIVO</span>
              </div>
              <p class="export-card-desc">Protege el caso completo con contraseña (PBKDF2 + AES-GCM) antes de compartirlo o archivarlo.</p>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <input id="exp-enc-pass" type="password" class="field-input" style="flex:1;min-width:150px;" placeholder="Contraseña (mín. 4 caracteres)">
                <button type="button" id="exp-enc-go" class="tb-btn tb-btn-primary">Exportar Cifrado</button>
                <label class="tb-btn" style="cursor:pointer;">
                  Abrir Cifrado
                  <input id="exp-enc-import" type="file" accept=".json,.enc.json" hidden>
                </label>
              </div>
            </div>
          </div>

          <div class="dash-card">
            <div class="dash-card-head"><h2>Importar y Gestión Rápida de Archivo</h2></div>
            <div class="btn-row">
              <button type="button" id="exp-open-json" class="tb-btn">Abrir .grafos.json…</button>
              <button type="button" id="exp-merge-json" class="tb-btn">Importar y Fusionar JSON…</button>
              <button type="button" id="exp-new-blank" class="tb-btn tb-btn-danger">Nuevo Grafo en Blanco</button>
            </div>
          </div>
        </div>
      `;

      host.querySelector('#exp-defang-chk')?.addEventListener('change', (e) => {
        this.exportDefang = e.target.checked;
        const pill = host.querySelector('#exp-defang-pill');
        if (pill) pill.textContent = this.exportDefang ? 'DEFANG ACTIVO' : 'URLs NORMALES';
      });

      host.querySelectorAll('[data-exp-action]').forEach(btn => {
        btn.addEventListener('click', () => {
          const kind = btn.getAttribute('data-exp-action');
          const defang = Boolean(this.exportDefang);
          if (kind === 'html') window.Grafos.Export.exportInteractiveHTML({ defang });
          if (kind === 'md') window.Grafos.Export.exportMarkdown({ defang });
          if (kind === 'pdf') window.Grafos.Export.exportPrintablePDF();
          if (kind === 'json') window.Grafos.Export.exportJSON();
          if (kind === 'stix') window.Grafos.Export.exportSTIX();
          if (kind === 'graphml') window.Grafos.Export.exportGraphML();
          if (kind === 'edges-csv') window.Grafos.Export.exportEdgesCSV();
          if (kind === 'png') window.Grafos.Export.exportPNG();
          if (kind === 'svg') window.Grafos.Export.exportSVG();
          if (kind === 'geojson') window.Grafos.Export.exportGeoJSON();
          if (kind === 'kml') window.Grafos.Export.exportKML();
        });
      });

      host.querySelector('#exp-pseudo-btn')?.addEventListener('click', () => {
        const res = window.Grafos.Export.exportPseudonymizedBundle();
        this.ui.toast(`Bundle pseudonimizado exportado (${res.count} alias)`);
      });
      host.querySelector('#exp-enc-go')?.addEventListener('click', async () => {
        const pass = host.querySelector('#exp-enc-pass')?.value || '';
        try {
          await window.Grafos.Export.exportEncryptedJSON(pass);
          this.ui.toast('Proyecto cifrado AES-256-GCM exportado');
        } catch (err) {
          this.ui.toast(err.message);
        }
      });
      host.querySelector('#exp-enc-import')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const pass = host.querySelector('#exp-enc-pass')?.value || prompt('Introduce la contraseña para descifrar el archivo:') || '';
        try {
          const txt = await file.text();
          await window.Grafos.Export.importEncryptedJSON(txt, pass);
          this.switchView('canvas', { fit: true });
          this.ui.toast('Proyecto descifrado y cargado');
        } catch (err) {
          this.ui.toast(err.message);
        }
        e.target.value = '';
      });

      host.querySelector('#exp-open-json')?.addEventListener('click', () => document.getElementById('file-open-json')?.click());
      host.querySelector('#exp-merge-json')?.addEventListener('click', () => document.getElementById('file-merge-json')?.click());
      host.querySelector('#exp-new-blank')?.addEventListener('click', () => document.getElementById('btn-new-graph')?.click());
    }

    // ------------------------------------------------------------------------
    // 11. NETWORK, APIs & OPSEC CENSORSHIP VIEW
    // ------------------------------------------------------------------------
    renderSettingsView() {
      const host = document.getElementById('view-settings');
      if (!host) return;
      host.innerHTML = `
        <div class="dash-page">
          <div class="dash-header">
            <div><h1 class="dash-title">Red, APIs y Censura OPSEC</h1><p class="dash-subtitle">Control estricto de conectividad Online/Offline, claves de terceros, caché local y ocultación TLP:RED</p></div>
          </div>
          <div id="settings-redact-card" class="dash-card" style="margin-bottom:14px;"></div>
          <div id="settings-config-mount" class="dash-card"></div>
        </div>
      `;
      this.updateSettingsRedactCard();
      this.modals.mountCryptoConfigInto(host.querySelector('#settings-config-mount'));
    }

    updateSettingsRedactCard() {
      const card = document.getElementById('settings-redact-card');
      if (!card) return;
      const sensitiveCount = this.store.graph.nodes.filter(n => n.tlp === 'RED' || n.sensitive).length;
      card.innerHTML = `
        <div class="dash-card-head">
          <h2>Modo Censura y Privacidad (TLP:RED)</h2>
          <span class="file-ext-pill" style="${this.store.redactMode ? 'background:var(--accent-coral);' : ''}">${this.store.redactMode ? 'CENSURA ACTIVA' : 'SIN CENSURA'}</span>
        </div>
        <p class="export-card-desc">Enmascara automáticamente en el lienzo, en tablas y en exportaciones los ${sensitiveCount} nodo(s) marcados como <code>TLP:RED</code> o sensibles.</p>
        <button type="button" id="set-toggle-redact" class="tb-btn ${this.store.redactMode ? 'tb-btn-danger' : 'tb-btn-primary'}">
          ${this.store.redactMode ? 'Desactivar Modo Censura' : 'Activar Modo Censura'}
        </button>
      `;
      card.querySelector('#set-toggle-redact')?.addEventListener('click', () => {
        document.getElementById('btn-toggle-redact')?.click();
        this.updateSettingsRedactCard();
      });
    }
  }

  window.Grafos.DashboardController = DashboardController;
})();
