window.Grafos = window.Grafos || {};

(function () {
  const PALETTE_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#ef4444', '#818cf8', '#c084fc', '#fb7185', '#2dd4bf', '#94a3b8'];
  const NOTE_COLORS = ['#fef08a', '#bae6fd', '#bbf7d0', '#fecdd3', '#ddd6fe', '#fed7aa'];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  class UIController {
    constructor(canvas) {
      this.canvas = canvas;
      this.store = window.Grafos.Store;
      this.icons = window.Grafos.Icons;

      this.collapsedCategories = new Set();
      this.quickCreatePos = { x: 0, y: 0 };
      this.quickCreateSelectedType = 'person';
      this.iconPickerTargetNodeId = null;
      this.lightboxContext = null;
      this._lastInspectorKey = null;
      this._pendingFocusSelector = null;

      this.ensureToastContainer();
      this.modals = new window.Grafos.Modals(this);
      this.renderPalette();
      this.bindGlobalUI();
      this.updateNetworkBadge();
    }

    async updateNetworkBadge() {
      const btn = document.getElementById('btn-network-mode');
      const Crypto = window.Grafos.Crypto;
      if (!btn || !Crypto) return;
      const s = Crypto.loadSettings();
      const hasProxy = s.onlineMode ? await Crypto.detectProxy() : false;
      btn.classList.toggle('is-online', s.onlineMode);
      if (s.onlineMode) {
        btn.textContent = hasProxy ? 'ONLINE · PROXY' : 'ONLINE';
        btn.title = 'Modo Online activo para consultas blockchain. Haz clic para configurar APIs o volver a Offline.';
      } else {
        btn.textContent = 'OFFLINE';
        btn.title = 'Modo estricto sin peticiones de red. Haz clic para activar Modo Online / APIs Cripto.';
      }
      this.dashboard?.refresh();
    }

    ensureToastContainer() {
      if (!document.querySelector('.toast-container')) {
        const tc = document.createElement('div');
        tc.className = 'toast-container';
        document.body.appendChild(tc);
      }
    }

    toast(msg, duration = 2600) {
      const tc = document.querySelector('.toast-container');
      if (!tc) return;
      const t = document.createElement('div');
      t.className = 'toast';
      t.textContent = msg;
      tc.appendChild(t);
      setTimeout(() => {
        t.style.opacity = '0';
        t.style.transition = 'opacity 0.25s';
        setTimeout(() => t.remove(), 260);
      }, duration);
    }

    setTool(toolName) {
      this.store.tool = toolName;
      this.canvas.connectSourceId = null;
      this.canvas.layerPreview.innerHTML = '';

      document.querySelectorAll('[data-tool]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-tool') === toolName);
      });

      const banner = document.getElementById('mode-banner');
      const bannerText = document.getElementById('mode-banner-text');
      const hints = {
        connect: 'Modo Conectar: haz clic en el nodo origen y luego en el nodo destino',
        note: 'Modo Nota: haz clic en el lienzo donde deseas colocar la anotación',
        group: 'Modo Grupo: haz clic en el lienzo para crear el marco contenedor'
      };
      if (hints[toolName]) {
        bannerText.textContent = hints[toolName];
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
      this.canvas.render();
    }

    closeOverlays() {
      document.getElementById('context-menu')?.classList.add('hidden');
      document.querySelectorAll('.dropdown-menu').forEach(m => m.classList.add('hidden'));
    }

    renderPalette(filter = '') {
      const container = document.getElementById('entity-palette');
      if (!container) return;
      const q = filter.trim().toLowerCase();
      container.innerHTML = '';

      const makePaletteItem = (t, catColor) => {
        const isFav = this.store.favoriteTypes.has(t.id);
        const item = document.createElement('div');
        item.className = 'palette-item';
        item.draggable = true;
        item.title = `Arrastrar o clic para añadir: ${t.label}`;
        item.innerHTML = `
          <div class="palette-item-icon" style="background:${catColor}22; color:${catColor}">
            ${this.icons.renderHtmlIcon(t.id, 15, catColor)}
          </div>
          <span class="palette-item-label">${escapeHtml(t.label)}</span>
          <button type="button" class="palette-fav-btn ${isFav ? 'is-fav' : ''}" title="${isFav ? 'Quitar de favoritos' : 'Fijar en favoritos'}">${isFav ? '★' : '☆'}</button>
        `;
        item.querySelector('.palette-fav-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          this.store.toggleFavorite(t.id);
          this.renderPalette(document.getElementById('palette-search').value);
        });
        item.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('application/grafos-type', t.id);
          e.dataTransfer.effectAllowed = 'copy';
        });
        item.addEventListener('click', () => {
          const center = this.canvas.getStageCenterWorld();
          const jitter = () => (Math.random() - 0.5) * 40;
          this.store.addNode({
            type: t.id,
            x: center.x + jitter(),
            y: center.y + jitter()
          });
        });
        return item;
      };

      // Favorites section when not filtering
      if (!q && this.store.favoriteTypes.size > 0) {
        const favTypes = this.icons.ENTITY_TYPES.filter(t => this.store.favoriteTypes.has(t.id));
        if (favTypes.length > 0) {
          const favCat = document.createElement('div');
          favCat.className = 'palette-category';
          favCat.innerHTML = `<button class="palette-cat-btn"><span class="palette-cat-left"><span class="palette-cat-dot" style="background:#fbbf24"></span><span>★ Favoritos</span></span><span class="palette-cat-count">${favTypes.length}</span></button>`;
          const grid = document.createElement('div');
          grid.className = 'palette-items';
          favTypes.forEach(t => grid.appendChild(makePaletteItem(t, t.color)));
          favCat.appendChild(grid);
          container.appendChild(favCat);
        }
      }

      this.icons.CATEGORIES.forEach(cat => {
        const items = this.icons.ENTITY_TYPES.filter(t => {
          if (t.category !== cat.id) return false;
          if (!q) return true;
          return `${t.label} ${t.keywords} ${cat.name}`.toLowerCase().includes(q);
        });
        if (items.length === 0) return;

        const isCollapsed = !q && this.collapsedCategories.has(cat.id);
        const catEl = document.createElement('div');
        catEl.className = 'palette-category';

        const headerBtn = document.createElement('button');
        headerBtn.className = 'palette-cat-btn';
        headerBtn.innerHTML = `
          <span class="palette-cat-left">
            <span class="palette-cat-dot" style="background:${cat.color}"></span>
            <span>${escapeHtml(cat.name)}</span>
          </span>
          <span class="palette-cat-count">${items.length} ${isCollapsed ? '▸' : '▾'}</span>
        `;
        headerBtn.addEventListener('click', () => {
          if (this.collapsedCategories.has(cat.id)) {
            this.collapsedCategories.delete(cat.id);
          } else {
            this.collapsedCategories.add(cat.id);
          }
          this.renderPalette(document.getElementById('palette-search').value);
        });
        catEl.appendChild(headerBtn);

        if (!isCollapsed) {
          const grid = document.createElement('div');
          grid.className = 'palette-items';
          items.forEach(t => grid.appendChild(makePaletteItem(t, cat.color)));
          catEl.appendChild(grid);
        }

        container.appendChild(catEl);
      });
    }

    updateAll() {
      this.canvas.render();
      this.renderInspector();
      this.updateStatusBar();
      this.updateHistoryButtons();
      this.modals?.renderTimelineDrawer();

      const titleEl = document.getElementById('project-title-input');
      if (titleEl) {
        titleEl.disabled = !this.store.loadedCaseId;
        if (document.activeElement !== titleEl) {
          titleEl.value = this.store.loadedCaseId
            ? (this.store.graph.projectTitle || 'Investigación Sin Título')
            : 'Sin proyecto abierto';
        }
      }

      const autosaveEl = document.getElementById('autosave-status');
      if (autosaveEl && !this.store.loadedCaseId) {
        autosaveEl.textContent = 'Hub de Proyectos';
      }

      const focusBanner = document.getElementById('focus-banner');
      const focusText = document.getElementById('focus-banner-text');
      if (focusBanner) {
        const hasOverlay = Boolean(this.store.focusNodeIds || this.store.diffOverlay || this.store.highlightOverlay);
        focusBanner.classList.toggle('hidden', !hasOverlay);
        if (focusText) {
          if (this.store.diffOverlay) focusText.textContent = `Comparación (Diff): ${this.store.diffOverlay.label || 'activo'}`;
          else if (this.store.highlightOverlay) focusText.textContent = this.store.highlightOverlay.label || 'Resaltado activo';
          else focusText.textContent = 'Modo Enfoque activo';
        }
      }
      this.dashboard?.refresh();
    }

    updateHistoryButtons() {
      const undoBtn = document.getElementById('btn-undo');
      const redoBtn = document.getElementById('btn-redo');
      if (undoBtn) undoBtn.disabled = this.store.undoStack.length === 0;
      if (redoBtn) redoBtn.disabled = this.store.redoStack.length === 0;
    }

    updateStatusBar() {
      const g = this.store.graph;
      const shotCount = g.nodes.filter(n => n.shape === 'screenshot').length +
        g.nodes.reduce((acc, n) => acc + (n.evidences ? n.evidences.length : 0), 0);
      const fileCount = g.nodes.filter(n => n.shape === 'file').length +
        g.nodes.reduce((acc, n) => acc + (n.attachments ? n.attachments.length : 0), 0);
      document.getElementById('stat-nodes').textContent = `${g.nodes.length} nodos`;
      document.getElementById('stat-edges').textContent = `${g.edges.length} conexiones`;
      document.getElementById('stat-notes').textContent = `${g.notes.length} notas`;
      document.getElementById('stat-screenshots').textContent = `${shotCount} capturas`;
      const statFiles = document.getElementById('stat-files');
      if (statFiles) statFiles.textContent = `${fileCount} archivos`;
    }

    renderInspector() {
      const panel = document.getElementById('inspector-content');
      const title = document.getElementById('inspector-title');
      if (!panel) return;

      const sel = this.store.selection;
      const total = this.store.getSelectionCount();
      let inspKey = 'summary';
      if (total > 1) inspKey = 'multi';
      else if (sel.nodes.size === 1) inspKey = `node:${[...sel.nodes][0]}`;
      else if (sel.edges.size === 1) inspKey = `edge:${[...sel.edges][0]}`;
      else if (sel.notes.size === 1) inspKey = `note:${[...sel.notes][0]}`;
      else if (sel.groups.size === 1) inspKey = `group:${[...sel.groups][0]}`;

      const prevScrollTop = this._lastInspectorKey === inspKey ? panel.scrollTop : 0;
      this._lastInspectorKey = inspKey;
      const finishRender = () => {
        panel.scrollTop = prevScrollTop;
        if (this._pendingFocusSelector) {
          const targetEl = panel.querySelector(this._pendingFocusSelector);
          this._pendingFocusSelector = null;
          if (targetEl) {
            targetEl.focus();
            targetEl.scrollIntoView({ block: 'nearest' });
          }
        }
      };

      if (total === 0) {
        title.textContent = 'Resumen del Grafo';
        this.renderGraphSummaryInspector(panel);
        finishRender();
        return;
      }

      if (total > 1) {
        title.textContent = `Selección Múltiple (${total})`;
        this.renderMultiInspector(panel);
        finishRender();
        return;
      }

      if (sel.nodes.size === 1) {
        const node = this.store.getNode([...sel.nodes][0]);
        if (node) {
          title.textContent = node.shape === 'screenshot'
            ? 'Captura en Lienzo'
            : (node.shape === 'file' ? 'Archivo Anexado' : 'Propiedades de Entidad');
          this.renderNodeInspector(panel, node);
          finishRender();
          return;
        }
      }

      if (sel.edges.size === 1) {
        const edge = this.store.getEdge([...sel.edges][0]);
        if (edge) {
          title.textContent = 'Propiedades de Conexión';
          this.renderEdgeInspector(panel, edge);
          finishRender();
          return;
        }
      }

      if (sel.notes.size === 1) {
        const note = this.store.getNote([...sel.notes][0]);
        if (note) {
          title.textContent = 'Nota Adhesiva';
          this.renderNoteInspector(panel, note);
          finishRender();
          return;
        }
      }

      if (sel.groups.size === 1) {
        const grp = this.store.getGroup([...sel.groups][0]);
        if (grp) {
          title.textContent = 'Marco de Grupo';
          this.renderGroupInspector(panel, grp);
          finishRender();
          return;
        }
      }
    }

    renderGraphSummaryInspector(panel) {
      const g = this.store.graph;
      const countsByCat = {};
      g.nodes.forEach(n => {
        const t = this.icons.TYPE_MAP[n.type];
        const catId = t ? t.category : 'evidence';
        countsByCat[catId] = (countsByCat[catId] || 0) + 1;
      });

      const catRows = Object.entries(countsByCat).map(([cid, cnt]) => {
        const cat = this.icons.CAT_MAP[cid] || { name: cid, color: '#38bdf8' };
        return `<div class="neighbor-item" style="cursor:default">
          <span><span class="palette-cat-dot" style="background:${cat.color}"></span>${escapeHtml(cat.name)}</span>
          <strong>${cnt}</strong>
        </div>`;
      }).join('');

      g.tasks = g.tasks || [];
      const doneCount = g.tasks.filter(t => t.done).length;
      const pct = g.tasks.length ? Math.round((doneCount / g.tasks.length) * 100) : 0;
      const tasksHtml = g.tasks.map((tk, idx) => `
        <div class="checklist-row ${tk.done ? 'is-done' : ''}" data-tk-idx="${idx}">
          <label style="display:flex;align-items:center;gap:6px;flex:1;cursor:pointer;">
            <input type="checkbox" class="tk-chk" ${tk.done ? 'checked' : ''}>
            <span>${escapeHtml(tk.text)}</span>
          </label>
          <button class="kv-del tk-del" title="Quitar tarea">&times;</button>
        </div>
      `).join('');

      panel.innerHTML = `
        <div class="insp-card">
          <div class="insp-card-title">Estadísticas</div>
          <div class="field-row-2">
            <div><span class="field-label">Entidades</span><strong>${g.nodes.length}</strong></div>
            <div><span class="field-label">Conexiones</span><strong>${g.edges.length}</strong></div>
            <div><span class="field-label">Notas</span><strong>${g.notes.length}</strong></div>
            <div><span class="field-label">Grupos</span><strong>${g.groups.length}</strong></div>
          </div>
        </div>
        <div class="insp-card">
          <div class="insp-card-title">Acciones Rápidas</div>
          <div class="btn-row">
            <button id="insp-quick-entity" class="tb-btn btn-sm tb-btn-primary">+ Entidad</button>
            <button id="insp-quick-note" class="tb-btn btn-sm">+ Nota</button>
            <button id="insp-quick-group" class="tb-btn btn-sm">+ Grupo</button>
            <button id="insp-quick-shot" class="tb-btn btn-sm">+ Captura</button>
            <button id="insp-quick-file" class="tb-btn btn-sm">+ Archivo</button>
          </div>
        </div>
        <div class="insp-card">
          <div class="insp-card-title">
            <span>Checklist de Investigación</span>
            <span>${doneCount}/${g.tasks.length} (${pct}%)</span>
          </div>
          <div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
          <div style="display:flex;gap:5px;">
            <input id="new-task-input" type="text" class="field-input" placeholder="Nueva tarea o hipótesis a verificar...">
            <button id="btn-add-task" class="tb-btn btn-sm tb-btn-primary">+</button>
          </div>
          <div class="attachment-list">${tasksHtml || '<span class="field-label">Sin tareas pendientes.</span>'}</div>
        </div>
        <div class="insp-card">
          <div class="insp-card-title">Entidades por Categoría</div>
          <div class="neighbor-list">${catRows || '<span class="field-label">No hay entidades en el lienzo todavía.</span>'}</div>
        </div>
        <div class="insp-card">
          <div class="insp-card-title">Privacidad</div>
          <span class="field-label" style="line-height:1.45">
            Modo estrictamente local. Ningún dato sale de tu equipo. Usa <strong>Exportar → Informe Interactivo (.html)</strong> o <strong>.grafos.json</strong>.
          </span>
        </div>
      `;

      const addTask = () => {
        const inp = panel.querySelector('#new-task-input');
        const txt = inp.value.trim();
        if (!txt) return;
        this.store.pushHistory();
        g.tasks.push({ id: window.Grafos.uid('tk'), text: txt, done: false });
        this.store.scheduleSave();
        this.renderInspector();
      };
      panel.querySelector('#btn-add-task').addEventListener('click', addTask);
      panel.querySelector('#new-task-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') addTask(); });
      panel.querySelectorAll('.checklist-row').forEach(row => {
        const idx = Number(row.getAttribute('data-tk-idx'));
        row.querySelector('.tk-chk').addEventListener('change', (e) => {
          this.store.pushHistory();
          g.tasks[idx].done = e.target.checked;
          this.store.scheduleSave();
          this.renderInspector();
        });
        row.querySelector('.tk-del').addEventListener('click', () => {
          this.store.pushHistory();
          g.tasks.splice(idx, 1);
          this.store.scheduleSave();
          this.renderInspector();
        });
      });

      panel.querySelector('#insp-quick-entity')?.addEventListener('click', () => {
        const c = this.canvas.getStageCenterWorld();
        this.openQuickCreate(c.x, c.y);
      });
      panel.querySelector('#insp-quick-note')?.addEventListener('click', () => {
        const c = this.canvas.getStageCenterWorld();
        this.store.addNote({ x: c.x - 110, y: c.y - 65 });
      });
      panel.querySelector('#insp-quick-group')?.addEventListener('click', () => {
        const c = this.canvas.getStageCenterWorld();
        this.store.addGroup({ x: c.x - 160, y: c.y - 115 });
      });
      panel.querySelector('#insp-quick-shot')?.addEventListener('click', () => {
        document.getElementById('file-add-screenshot').click();
      });
      panel.querySelector('#insp-quick-file')?.addEventListener('click', () => {
        document.getElementById('file-add-attachment').click();
      });
    }

    renderNodeInspector(panel, node) {
      const typeInfo = this.icons.TYPE_MAP[node.type] || this.icons.TYPE_MAP.custom_node;
      const isShot = node.shape === 'screenshot';
      const isFile = node.shape === 'file';

      const swatchHtml = PALETTE_COLORS.map(c =>
        `<button class="swatch-btn ${node.color === c ? 'active' : ''}" data-color="${c}" style="background:${c}" title="${c}"></button>`
      ).join('');

      const propsHtml = (node.properties || []).map((p, idx) => `
        <div class="kv-row" data-prop-idx="${idx}">
          <input type="text" class="field-input prop-key" value="${escapeHtml(p.key)}" placeholder="Campo">
          <input type="text" class="field-input prop-val" value="${escapeHtml(p.value)}" placeholder="Valor">
          <button class="kv-del" title="Quitar campo">&times;</button>
        </div>
      `).join('');

      const evidencesHtml = (node.evidences || []).map((ev, idx) => `
        <div class="evidence-thumb" data-ev-idx="${idx}">
          <img src="${escapeHtml(ev.dataUrl)}" alt="Evidencia">
          <div class="evidence-caption">${escapeHtml(ev.caption || `Captura #${idx + 1}`)}</div>
          <div class="evidence-actions">
            <button class="evidence-mini-btn ev-promote" title="Convertir en nodo visible en el grafo">Nodo</button>
            <button class="evidence-mini-btn ev-del" title="Eliminar captura">&times;</button>
          </div>
        </div>
      `).join('');

      const attachmentsHtml = (node.attachments || []).map((att, idx) => `
        <div class="attachment-item" data-att-idx="${idx}">
          <div class="attachment-main">
            <span class="file-ext-pill">${escapeHtml(att.ext || 'FILE')}</span>
            <div class="attachment-meta">
              <div class="attachment-name" title="${escapeHtml(att.name)}">${escapeHtml(att.name)}</div>
              <div class="attachment-size">${window.Grafos.Files.formatFileSize(att.size)}</div>
            </div>
          </div>
          <div class="attachment-btns">
            <button class="evidence-mini-btn att-promote" title="Promover a nodo en el grafo">Nodo</button>
            <button class="evidence-mini-btn att-dl" title="Descargar archivo">↓</button>
            <button class="evidence-mini-btn att-del" title="Quitar archivo">&times;</button>
          </div>
        </div>
      `).join('');

      // Connected edges
      const relEdges = this.store.graph.edges.filter(e => e.source === node.id || e.target === node.id);
      const neighborsHtml = relEdges.map(e => {
        const isOut = e.source === node.id;
        const other = this.store.getNode(isOut ? e.target : e.source);
        if (!other) return '';
        const arrow = e.direction === 'bidirectional' ? '↔' : (isOut ? '→' : '←');
        return `<div class="neighbor-item" data-jump-node="${other.id}">
          <span><span class="neighbor-dir">${arrow}</span> ${escapeHtml(other.label)}</span>
          <span style="color:var(--text-dim); font-size:10.5px">${escapeHtml(e.label || '')}</span>
        </div>`;
      }).join('');

      const socialHtml = this.buildSocialInspectorHtml(node);
      const cryptoHtml = this.buildCryptoInspectorHtml(node);
      const onlineOsintHtml = this.buildOnlineOsintInspectorHtml(node);
      const nodeLinks = window.Grafos.Export ? window.Grafos.Export.extractNodeLinks(node) : [];
      const linksCardHtml = nodeLinks.length > 0 ? `
        <div class="insp-card">
          <div class="insp-card-title"><span>Enlaces Funcionales (${nodeLinks.length})</span></div>
          <div class="attachment-list">
            ${nodeLinks.map(l => `<a class="node-link-item" href="${escapeHtml(l.href)}" target="_blank" rel="noopener noreferrer">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(l.label)}</span>
              <span>↗</span>
            </a>`).join('')}
          </div>
        </div>
      ` : '';

      panel.innerHTML = `
        <div class="insp-card">
          <div class="insp-entity-head">
            <button id="btn-change-icon" class="insp-entity-icon-btn" title="${isFile ? 'Ver contenido del archivo' : 'Cambiar icono o subir imagen'}">
              ${node.customIcon
                ? `<img src="${escapeHtml(node.customIcon)}" style="width:32px;height:32px;border-radius:6px;object-fit:cover;">`
                : (isShot
                    ? `<img src="${escapeHtml(node.screenshotData)}" style="width:34px;height:34px;border-radius:4px;object-fit:cover;">`
                    : (isFile
                        ? `<span class="file-ext-pill" style="font-size:11px">${escapeHtml((node.fileData?.ext || 'FILE').slice(0, 5))}</span>`
                        : this.icons.renderHtmlIcon(node.type, 24, node.color || typeInfo.color)))}
            </button>
            <div style="flex:1; min-width:0">
              <div style="font-size:11px; color:var(--text-muted)">${isShot ? 'Captura en Lienzo' : (isFile ? `Archivo (${escapeHtml(node.fileData?.ext || 'FILE')})` : escapeHtml(typeInfo.label))}</div>
              <input id="insp-node-label" type="text" class="field-input" value="${escapeHtml(node.label)}" placeholder="Etiqueta...">
            </div>
          </div>

          <div>
            <label class="field-label">Subtítulo / Dato secundario</label>
            <input id="insp-node-subtitle" type="text" class="field-input" value="${escapeHtml(node.subtitle || '')}" placeholder="Ej: IP, alias, puerto, rol...">
          </div>

          ${isShot ? `
            <div class="btn-row">
              <button id="btn-open-shot-lb" class="tb-btn btn-sm tb-btn-primary">Ver Captura Completa</button>
            </div>
          ` : (isFile ? `
            <div class="btn-row">
              <button id="btn-open-file-viewer" class="tb-btn btn-sm tb-btn-primary">Ver Contenido / Info</button>
              <button id="btn-download-file-node" class="tb-btn btn-sm">Descargar</button>
            </div>
          ` : `
            <div class="field-row-2">
              <div>
                <label class="field-label">Forma</label>
                <select id="insp-node-shape" class="field-select">
                  <option value="circle" ${node.shape === 'circle' ? 'selected' : ''}>Círculo (Maltego)</option>
                  <option value="card" ${node.shape === 'card' ? 'selected' : ''}>Tarjeta</option>
                  <option value="hex" ${node.shape === 'hex' ? 'selected' : ''}>Hexágono</option>
                  <option value="diamond" ${node.shape === 'diamond' ? 'selected' : ''}>Rombo (IoC)</option>
                </select>
              </div>
              <div>
                <label class="field-label">Tamaño</label>
                <select id="insp-node-size" class="field-select">
                  <option value="sm" ${node.size === 'sm' ? 'selected' : ''}>Pequeño</option>
                  <option value="md" ${node.size === 'md' ? 'selected' : ''}>Mediano</option>
                  <option value="lg" ${node.size === 'lg' ? 'selected' : ''}>Grande</option>
                </select>
              </div>
            </div>
          `)}

          <div>
            <label class="field-label">Color</label>
            <div class="color-swatches">${swatchHtml}
              <input id="insp-node-color-custom" type="color" value="${node.color || '#38bdf8'}" style="width:22px;height:20px;border:none;background:none;padding:0;cursor:pointer;">
            </div>
          </div>

          <div class="field-row-2">
            <div>
              <label class="field-label">Clasificación TLP</label>
              <select id="insp-node-tlp" class="field-select">
                <option value="CLEAR" ${node.tlp === 'CLEAR' ? 'selected' : ''}>TLP:CLEAR</option>
                <option value="GREEN" ${node.tlp === 'GREEN' ? 'selected' : ''}>TLP:GREEN</option>
                <option value="AMBER" ${node.tlp === 'AMBER' ? 'selected' : ''}>TLP:AMBER</option>
                <option value="RED" ${node.tlp === 'RED' ? 'selected' : ''}>TLP:RED</option>
              </select>
            </div>
            <div>
              <label class="field-label">Marcador</label>
              <select id="insp-node-bookmark" class="field-select">
                <option value="none" ${node.bookmark === 'none' ? 'selected' : ''}>Sin marcador</option>
                <option value="red" ${node.bookmark === 'red' ? 'selected' : ''}>Rojo (Crítico)</option>
                <option value="amber" ${node.bookmark === 'amber' ? 'selected' : ''}>Ámbar (Revisar)</option>
                <option value="green" ${node.bookmark === 'green' ? 'selected' : ''}>Verde (Verificado)</option>
                <option value="blue" ${node.bookmark === 'blue' ? 'selected' : ''}>Azul (Pivote)</option>
                <option value="purple" ${node.bookmark === 'purple' ? 'selected' : ''}>Morado (Evidencia)</option>
              </select>
            </div>
          </div>

          <div>
            <label class="field-label">Nivel de Relevancia / Riesgo: <strong id="risk-val">${node.risk || 0}%</strong></label>
            <input id="insp-node-risk" type="range" min="0" max="100" value="${node.risk || 0}" style="width:100%">
          </div>

          <div class="field-row-2">
            <div>
              <label class="field-label">Fecha Evento (Cronología)</label>
              <input id="insp-node-date" type="date" class="field-input" value="${escapeHtml((node.eventDate || '').slice(0, 10))}">
            </div>
            <div>
              <label class="field-label">Escala OTAN (A1–F6)</label>
              <select id="insp-node-admiralty" class="field-select">
                <option value="">Sin evaluar</option>
                ${['A1','A2','A3','B1','B2','B3','C2','C3','C4','D3','D4','E4','F6'].map(code =>
                  `<option value="${code}" ${node.admiralty === code ? 'selected' : ''}>${code}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <label class="layer-check-row" style="margin-top:2px;">
            <input id="insp-node-sensitive" type="checkbox" ${node.sensitive ? 'checked' : ''}>
            <span>Marcar como dato sensible (Modo Censura)</span>
          </label>

          ${node.fileData?.sha256 || node.sha256 ? `<div class="field-label" style="font-family:monospace;font-size:10px;word-break:break-all;">SHA-256: ${escapeHtml(node.fileData?.sha256 || node.sha256)}</div>` : ''}
          ${node.exif ? `<div class="insp-card" style="padding:7px;gap:4px;">
            <div class="insp-card-title"><span>Metadatos EXIF Detectados</span>${node.exif.lat !== undefined ? `<button id="btn-exif-gps" class="tb-btn btn-sm tb-btn-primary">Crear Nodo GPS</button>` : ''}</div>
            <div class="field-label">${escapeHtml([node.exif.make, node.exif.model, node.exif.dateTimeOriginal || node.exif.dateTime, node.exif.lat !== undefined ? `${node.exif.lat}, ${node.exif.lon}` : ''].filter(Boolean).join(' · '))}</div>
          </div>` : ''}
        </div>

        ${cryptoHtml}
        ${onlineOsintHtml}
        ${socialHtml}
        ${linksCardHtml}

        <div class="insp-card">
          <div class="insp-card-title">
            <span>Atributos Personalizados</span>
            <button id="btn-add-prop" class="tb-btn btn-sm">+ Campo</button>
          </div>
          <div id="props-container" style="display:flex;flex-direction:column;gap:5px;">
            ${propsHtml || '<span class="field-label">Sin atributos extra.</span>'}
          </div>
        </div>

        <div class="insp-card">
          <div class="insp-card-title">Anotaciones</div>
          <textarea id="insp-node-notes" class="field-textarea" placeholder="Notas, hallazgos, fuentes...">${escapeHtml(node.notes || '')}</textarea>
        </div>

        ${!isShot ? `
        <div class="insp-card">
          <div class="insp-card-title">
            <span>Capturas Adjuntas (${(node.evidences || []).length})</span>
            <label class="tb-btn btn-sm" style="cursor:pointer;">
              + Subir
              <input id="insp-upload-ev" type="file" accept="image/*" multiple hidden>
            </label>
          </div>
          <div class="evidence-grid">
            ${evidencesHtml}
          </div>
          ${(node.evidences || []).length === 0 ? '<span class="field-label">Sube capturas aquí o pega en el lienzo con Ctrl+V.</span>' : ''}
        </div>` : ''}

        ${!isFile ? `
        <div class="insp-card">
          <div class="insp-card-title">
            <span>Archivos Anexados (${(node.attachments || []).length})</span>
            <label class="tb-btn btn-sm" style="cursor:pointer;">
              + Adjuntar
              <input id="insp-upload-att" type="file" multiple hidden>
            </label>
          </div>
          <div class="attachment-list">
            ${attachmentsHtml}
          </div>
          ${(node.attachments || []).length === 0 ? '<span class="field-label">Anexa .json, .html, .py, .txt, .pdf o cualquier archivo.</span>' : ''}
        </div>` : ''}

        <div class="insp-card">
          <div class="insp-card-title">
            <span>Conexiones (${relEdges.length})</span>
            <div style="display:flex;gap:4px;">
              <button id="btn-quick-child" class="tb-btn btn-sm tb-btn-primary" title="Añadir entidad hija conectada (Tab)">+ Hijo</button>
              <button id="btn-connect-from" class="tb-btn btn-sm">+ Conectar</button>
            </div>
          </div>
          <div class="neighbor-list">
            ${neighborsHtml || '<span class="field-label">Sin conexiones aún.</span>'}
          </div>
        </div>

        <div class="insp-card">
          <div class="btn-row">
            <button id="btn-isolate-1hop" class="tb-btn btn-sm">Aislar Vecinos</button>
            <button id="btn-dup-node" class="tb-btn btn-sm">Duplicar</button>
            <button id="btn-del-node" class="tb-btn btn-sm tb-btn-danger">Eliminar</button>
          </div>
        </div>
      `;

      // Bind live updates
      const commitField = (fn) => {
        this.store.pushHistory();
        fn();
        this.canvas.render();
      };
      const bindLiveText = (el, onChange) => {
        if (!el) return;
        let histPushed = false;
        el.addEventListener('focus', () => { histPushed = false; });
        el.addEventListener('input', (e) => {
          if (!histPushed) {
            this.store.pushHistory();
            histPushed = true;
          }
          onChange(e.target.value);
          this.store.scheduleSave();
        });
      };

      bindLiveText(panel.querySelector('#insp-node-label'), (val) => {
        node.label = val;
        this.canvas.renderNodes();
      });
      bindLiveText(panel.querySelector('#insp-node-subtitle'), (val) => {
        node.subtitle = val;
        this.canvas.renderNodes();
      });

      panel.querySelector('#btn-change-icon')?.addEventListener('click', () => {
        if (isShot && node.screenshotData) {
          this.openLightbox({ dataUrl: node.screenshotData, title: node.label, caption: node.notes || '', nodeId: node.id });
        } else if (isFile && node.fileData) {
          this.openFileViewer({ fileData: node.fileData, notes: node.notes || '', nodeId: node.id });
        } else {
          this.openIconPicker(node.id);
        }
      });

      panel.querySelector('#btn-open-shot-lb')?.addEventListener('click', () => {
        this.openLightbox({ dataUrl: node.screenshotData, title: node.label, caption: node.notes || '', nodeId: node.id });
      });

      panel.querySelector('#btn-open-file-viewer')?.addEventListener('click', () => {
        if (node.fileData) {
          this.openFileViewer({ fileData: node.fileData, notes: node.notes || '', nodeId: node.id });
        }
      });
      panel.querySelector('#btn-download-file-node')?.addEventListener('click', () => {
        if (node.fileData) this.downloadAttachedFile(node.fileData);
      });

      panel.querySelector('#insp-node-shape')?.addEventListener('change', (e) => {
        commitField(() => { node.shape = e.target.value; });
      });
      panel.querySelector('#insp-node-size')?.addEventListener('change', (e) => {
        commitField(() => { node.size = e.target.value; });
      });

      panel.querySelectorAll('.swatch-btn').forEach(b => {
        b.addEventListener('click', () => {
          commitField(() => { node.color = b.getAttribute('data-color'); });
          this.renderInspector();
        });
      });
      panel.querySelector('#insp-node-color-custom').addEventListener('input', (e) => {
        node.color = e.target.value;
        this.canvas.render();
        this.store.scheduleSave();
      });

      panel.querySelector('#insp-node-tlp').addEventListener('change', (e) => {
        commitField(() => { node.tlp = e.target.value; });
      });
      panel.querySelector('#insp-node-bookmark').addEventListener('change', (e) => {
        commitField(() => { node.bookmark = e.target.value; });
      });
      panel.querySelector('#insp-node-risk').addEventListener('input', (e) => {
        node.risk = Number(e.target.value);
        panel.querySelector('#risk-val').textContent = `${node.risk}%`;
        this.canvas.renderNodes();
        this.store.scheduleSave();
      });
      panel.querySelector('#insp-node-date').addEventListener('change', (e) => {
        commitField(() => { node.eventDate = e.target.value; });
        this.modals.renderTimelineDrawer();
      });
      panel.querySelector('#insp-node-admiralty').addEventListener('change', (e) => {
        commitField(() => { node.admiralty = e.target.value; });
      });
      panel.querySelector('#insp-node-sensitive').addEventListener('change', (e) => {
        commitField(() => { node.sensitive = e.target.checked; });
      });
      panel.querySelector('#btn-exif-gps')?.addEventListener('click', () => {
        if (!node.exif || node.exif.lat === undefined) return;
        const coord = `${node.exif.lat}, ${node.exif.lon}`;
        const gpsNode = this.store.addNode({
          type: 'location',
          label: coord,
          subtitle: `GPS EXIF de ${node.label}`,
          eventDate: (node.exif.dateTimeOriginal || node.exif.dateTime || '').slice(0, 10).replace(/:/g, '-'),
          x: node.x + 210,
          y: node.y - 40
        });
        this.store.addEdge(node.id, gpsNode.id, { label: 'Tomada en (EXIF)', color: '#f59e0b' });
        this.toast('Nodo GPS creado desde metadatos EXIF');
      });
      panel.querySelector('#btn-quick-child').addEventListener('click', () => {
        this.modals.openQuickChildModal(node.id);
      });
      bindLiveText(panel.querySelector('#insp-node-notes'), (val) => {
        node.notes = val;
      });

      // Custom properties
      panel.querySelector('#btn-add-prop').addEventListener('click', () => {
        this.store.pushHistory();
        node.properties = node.properties || [];
        const newIdx = node.properties.length;
        node.properties.push({ key: '', value: '' });
        this._pendingFocusSelector = `.kv-row[data-prop-idx="${newIdx}"] .prop-key`;
        this.store.scheduleSave();
        this.renderInspector();
      });
      panel.querySelectorAll('.kv-row[data-prop-idx]').forEach(row => {
        const idx = Number(row.getAttribute('data-prop-idx'));
        if (!node.properties?.[idx]) return;
        bindLiveText(row.querySelector('.prop-key'), (val) => {
          node.properties[idx].key = val;
        });
        bindLiveText(row.querySelector('.prop-val'), (val) => {
          node.properties[idx].value = val;
        });
        row.querySelector('.kv-del')?.addEventListener('click', () => {
          this.store.pushHistory();
          node.properties.splice(idx, 1);
          this.store.scheduleSave();
          this.renderInspector();
        });
      });

      // Evidence upload & actions
      panel.querySelector('#insp-upload-ev')?.addEventListener('change', async (e) => {
        const files = [...(e.target.files || [])];
        if (!files.length) return;
        this.store.pushHistory();
        node.evidences = node.evidences || [];
        for (const f of files) {
          if (!f.type.startsWith('image/')) continue;
          const buf = await f.arrayBuffer();
          const sha256 = await window.Grafos.OsintTools.computeSha256FromBuffer(buf);
          const exif = window.Grafos.OsintTools.extractJpegExif(buf);
          const dataUrl = await readFileAsDataUrl(f);
          node.evidences.push({
            id: window.Grafos.uid('ev'),
            dataUrl,
            caption: f.name,
            sha256,
            exif,
            createdAt: new Date().toISOString()
          });
        }
        this.store.scheduleSave();
        this.updateAll();
      });

      panel.querySelectorAll('.evidence-thumb[data-ev-idx]').forEach(card => {
        const idx = Number(card.getAttribute('data-ev-idx'));
        const ev = node.evidences?.[idx];
        if (!ev) return;
        card.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          this.openLightbox({
            dataUrl: ev.dataUrl,
            title: `${node.label} — Evidencia`,
            caption: ev.caption || '',
            evidenceRef: { nodeId: node.id, evIdx: idx }
          });
        });
        card.querySelector('.ev-del')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.store.pushHistory();
          node.evidences.splice(idx, 1);
          this.store.scheduleSave();
          this.updateAll();
        });
        card.querySelector('.ev-promote')?.addEventListener('click', (e) => {
          e.stopPropagation();
          const shotNode = this.store.addNode({
            type: 'screenshot_node',
            label: ev.caption || 'Captura de Evidencia',
            screenshotData: ev.dataUrl,
            notes: ev.caption || '',
            x: node.x + 210,
            y: node.y + 40
          });
          this.store.addEdge(shotNode.id, node.id, { label: 'Evidencia de', style: 'dashed', color: '#c084fc' });
          this.toast('Captura promovida a nodo en el lienzo');
        });
      });

      // Attachments upload & actions
      panel.querySelector('#insp-upload-att')?.addEventListener('change', async (e) => {
        const files = [...(e.target.files || [])];
        if (!files.length) return;
        this.store.pushHistory();
        node.attachments = node.attachments || [];
        for (const f of files) {
          const payload = await window.Grafos.Files.readFilePayload(f);
          node.attachments.push(payload);
        }
        this.store.scheduleSave();
        this.updateAll();
        this.toast(`${files.length} archivo(s) adjuntado(s)`);
      });

      panel.querySelectorAll('.attachment-item[data-att-idx]').forEach(row => {
        const idx = Number(row.getAttribute('data-att-idx'));
        const att = node.attachments?.[idx];
        if (!att) return;
        row.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          this.openFileViewer({
            fileData: att,
            notes: att.notes || '',
            attachmentRef: { nodeId: node.id, attIdx: idx }
          });
        });
        row.querySelector('.att-dl')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.downloadAttachedFile(att);
        });
        row.querySelector('.att-del')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.store.pushHistory();
          node.attachments.splice(idx, 1);
          this.store.scheduleSave();
          this.updateAll();
        });
        row.querySelector('.att-promote')?.addEventListener('click', (e) => {
          e.stopPropagation();
          const fileNode = this.store.addNode({
            type: 'file_node',
            label: att.name,
            fileData: att,
            notes: att.notes || '',
            x: node.x + 210,
            y: node.y + 40
          });
          this.store.addEdge(fileNode.id, node.id, { label: 'Anexado a', style: 'dashed', color: fileNode.color });
          this.toast('Archivo promovido a nodo en el lienzo');
        });
      });

      panel.querySelectorAll('.neighbor-item[data-jump-node]').forEach(el => {
        el.addEventListener('click', () => {
          const nid = el.getAttribute('data-jump-node');
          this.store.selectSingle('nodes', nid);
          this.canvas.centerOnNode(nid);
        });
      });

      panel.querySelector('#btn-connect-from').addEventListener('click', () => {
        this.setTool('connect');
        this.canvas.connectSourceId = node.id;
      });
      panel.querySelector('#btn-isolate-1hop').addEventListener('click', () => {
        this.store.focusNodeIds = window.Grafos.Layouts.getNeighborhood([node.id], 1);
        this.updateAll();
      });
      panel.querySelector('#btn-dup-node').addEventListener('click', () => this.store.duplicateSelection());
      panel.querySelector('#btn-del-node').addEventListener('click', () => this.store.deleteSelection());
      this.bindSocialInspectorEvents(panel, node);
      this.bindCryptoInspectorEvents(panel, node);
      this.bindOnlineOsintInspectorEvents(panel, node);
    }

    buildOnlineOsintInspectorHtml(node) {
      const OsintOnline = window.Grafos.OsintOnline;
      if (!OsintOnline) return '';
      const actions = OsintOnline.getActionsForNode(node);
      if (!actions.length) return '';

      const btnsHtml = actions.map((a, idx) => `
        <button type="button" class="tb-btn btn-sm ${idx === 0 ? 'tb-btn-primary' : ''} osint-online-act" data-oact="${escapeHtml(a.id)}" title="${escapeHtml(a.label)}">
          ${escapeHtml(a.label)} <span style="opacity:0.75;font-size:10px;">(${escapeHtml(a.badge)})</span>
        </button>
      `).join('');

      return `
        <div class="insp-card">
          <div class="insp-card-title">
            <span>Enriquecimiento Online OSINT</span>
          </div>
          <div class="btn-row">${btnsHtml}</div>
          ${node.osintMeta?.providerSummary ? `<div class="field-label">Última consulta: ${escapeHtml(node.osintMeta.providerSummary)}</div>` : ''}
        </div>
      `;
    }

    bindOnlineOsintInspectorEvents(panel, node) {
      panel.querySelectorAll('.osint-online-act').forEach(btn => {
        btn.addEventListener('click', () => {
          const actionId = btn.getAttribute('data-oact');
          this.modals.openOsintEnrichModal(node.id, actionId);
        });
      });
    }

    buildCryptoInspectorHtml(node) {
      const Crypto = window.Grafos.Crypto;
      if (!Crypto || (node.type !== 'crypto_wallet' && node.type !== 'transaction')) return '';

      const cd = Crypto.ensureCryptoData(node);
      const chainOpts = Object.values(Crypto.CHAINS).map(c =>
        `<option value="${c.id}" ${cd.network === c.id ? 'selected' : ''}>${escapeHtml(c.name)} (${escapeHtml(c.symbol)})</option>`
      ).join('');

      if (node.type === 'transaction') {
        const txHash = cd.txHash || (Crypto.detectCryptoString(node.label)?.kind === 'tx' ? node.label.trim() : '');
        return `
          <div class="insp-card crypto-card">
            <div class="insp-card-title">
              <span>Investigación Cripto · Transacción</span>
            </div>
            <div class="field-row-2">
              <div>
                <label class="field-label">Red</label>
                <select id="insp-crypto-net" class="field-select">${chainOpts}</select>
              </div>
              <div>
                <label class="field-label">Monto / Activo</label>
                <input id="insp-crypto-val" type="text" class="field-input" value="${escapeHtml(cd.valueText || '')}" readonly placeholder="Sin consultar">
              </div>
            </div>
            <div>
              <label class="field-label">TX Hash</label>
              <input id="insp-crypto-txhash" type="text" class="field-input" value="${escapeHtml(txHash)}" placeholder="0x... o TXID">
            </div>
            <div class="btn-row">
              <button id="btn-crypto-fetch-tx" type="button" class="tb-btn btn-sm tb-btn-primary">Consultar TX</button>
              <button id="btn-crypto-open-tracer" type="button" class="tb-btn btn-sm">Abrir en Trazador</button>
            </div>
            ${(cd.from || cd.to) ? `
              <div class="crypto-stat-grid">
                <div class="crypto-stat-box"><div class="k">Origen</div><div class="v">${escapeHtml(Crypto.shortHash(cd.from || '—', 8, 6))}</div></div>
                <div class="crypto-stat-box"><div class="k">Destino</div><div class="v">${escapeHtml(Crypto.shortHash(cd.to || '—', 8, 6))}</div></div>
              </div>
              <button id="btn-crypto-tx-nodes" type="button" class="tb-btn btn-sm">⚡ Crear Nodos Origen y Destino</button>
            ` : ''}
          </div>
        `;
      }

      const addr = Crypto.getNodeAddress(node);
      const detected = Crypto.detectCryptoString(addr);
      const knownEnt = Crypto.identifyEntity(addr);
      const totalUsd = cd.totalPortfolioUsd > 0 ? Crypto.formatUsd(cd.totalPortfolioUsd) : '';
      const nativeUsd = cd.nativeUsdValue > 0 ? Crypto.formatUsd(cd.nativeUsdValue) : '';
      const holdings = (cd.cachedHoldings || []).filter(h => !h.possibleSpam);
      const holdingsHtml = holdings.slice(0, 6).map(h => `
        <div class="crypto-holding-row">
          <span><strong>${escapeHtml(h.symbol)}</strong> ${escapeHtml(h.balanceFormatted)}</span>
          <span style="font-family:var(--font-mono);color:#34d399;">${h.usdValue > 0 ? escapeHtml(Crypto.formatUsd(h.usdValue)) : '—'}</span>
        </div>
      `).join('');

      return `
        <div class="insp-card crypto-card">
          <div class="insp-card-title">
            <span>Investigación Cripto · Billetera</span>
            ${cd.isContract
              ? `<span class="file-ext-pill">${escapeHtml(cd.contractName || 'CONTRATO')}</span>`
              : (knownEnt ? `<span class="crypto-entity-badge cat-${escapeHtml(knownEnt.category)}">${escapeHtml(knownEnt.name)}</span>` : '')}
          </div>
          <div class="field-row-2">
            <div>
              <label class="field-label">Red / Blockchain</label>
              <select id="insp-crypto-net" class="field-select">${chainOpts}</select>
            </div>
            <div>
              <label class="field-label">Etiqueta / Entidad</label>
              <input id="insp-crypto-tag" type="text" class="field-input" value="${escapeHtml(cd.entityTag || (knownEnt?.name || ''))}" placeholder="Exchange, Sospechoso...">
            </div>
          </div>
          <div>
            <label class="field-label">Dirección de Wallet</label>
            <input id="insp-crypto-addr" type="text" class="field-input" value="${escapeHtml(cd.address || (detected ? addr : ''))}" placeholder="0x..., bc1..., 1..., 3...">
            ${detected ? `<div class="field-label" style="margin-top:2px;color:#34d399;">Formato: ${escapeHtml(detected.format)}</div>` : ''}
          </div>
          ${(cd.balance || cd.txCount || cd.firstSeen || totalUsd) ? `
            <div class="crypto-stat-grid">
              <div class="crypto-stat-box"><div class="k">Balance Nativo</div><div class="v">${escapeHtml(cd.balance || '—')}${nativeUsd ? ` (${escapeHtml(nativeUsd)})` : ''}</div></div>
              <div class="crypto-stat-box"><div class="k">Portafolio USD</div><div class="v" style="color:#34d399;">${escapeHtml(totalUsd || '—')}</div></div>
              <div class="crypto-stat-box"><div class="k">TXs Caché</div><div class="v">${cd.txCount || cd.cachedTxs.length || 0}</div></div>
              <div class="crypto-stat-box"><div class="k">Actividad</div><div class="v">${escapeHtml([cd.firstSeen, cd.lastSeen].filter(Boolean).join(' → ') || '—')}</div></div>
            </div>
          ` : ''}
          <div class="btn-row">
            <button id="btn-crypto-fetch-wallet" type="button" class="tb-btn btn-sm tb-btn-primary">Consultar Wallet</button>
            <button id="btn-crypto-open-tracer" type="button" class="tb-btn btn-sm">Trazar Flujo</button>
            <button id="btn-crypto-follow-out" type="button" class="tb-btn btn-sm" title="Seguir solo movimientos salientes desde la fecha de entrada">Seguir Salientes</button>
            <button id="btn-crypto-gas-funder" type="button" class="tb-btn btn-sm" title="Buscar quién envió el primer gas a esta wallet">Gas Funder</button>
          </div>
          ${holdings.length > 0 ? `
            <div style="margin-top:4px;padding-top:6px;border-top:1px solid var(--border);">
              <div class="insp-card-title" style="margin-bottom:4px;">
                <span>Token Holdings (${holdings.length})</span>
                <button id="btn-crypto-open-holdings" type="button" class="tb-btn btn-sm">Ver Todos</button>
              </div>
              <div class="crypto-holdings-mini">${holdingsHtml}</div>
            </div>
          ` : ''}
          ${cd.providerUsed ? `<div class="field-label">Fuente: ${escapeHtml(cd.providerUsed)}</div>` : ''}
        </div>
      `;
    }

    bindCryptoInspectorEvents(panel, node) {
      const Crypto = window.Grafos.Crypto;
      if (!Crypto || (node.type !== 'crypto_wallet' && node.type !== 'transaction')) return;
      const cd = Crypto.ensureCryptoData(node);

      panel.querySelector('#insp-crypto-net')?.addEventListener('change', (e) => {
        this.store.pushHistory();
        cd.network = e.target.value;
        const chain = Crypto.CHAINS[cd.network];
        if (chain) node.color = chain.color;
        this.store.scheduleSave();
        this.canvas.renderNodes();
      });

      const tagIn = panel.querySelector('#insp-crypto-tag');
      if (tagIn) {
        let histPushed = false;
        tagIn.addEventListener('focus', () => { histPushed = false; });
        tagIn.addEventListener('input', () => {
          if (!histPushed) { this.store.pushHistory(); histPushed = true; }
          cd.entityTag = tagIn.value;
          this.store.scheduleSave();
        });
      }

      const addrIn = panel.querySelector('#insp-crypto-addr');
      if (addrIn) {
        let histPushed = false;
        addrIn.addEventListener('focus', () => { histPushed = false; });
        addrIn.addEventListener('input', () => {
          if (!histPushed) { this.store.pushHistory(); histPushed = true; }
          cd.address = addrIn.value.trim();
          const det = Crypto.detectCryptoString(cd.address);
          if (det?.family === 'btc') cd.network = 'btc';
          if (cd.address && (!node.label || node.label === 'Wallet Cripto')) {
            node.label = cd.address;
            const lblIn = panel.querySelector('#insp-node-label');
            if (lblIn) lblIn.value = cd.address;
            this.canvas.renderNodes();
          }
          this.store.scheduleSave();
        });
      }

      const txIn = panel.querySelector('#insp-crypto-txhash');
      if (txIn) {
        let histPushed = false;
        txIn.addEventListener('focus', () => { histPushed = false; });
        txIn.addEventListener('input', () => {
          if (!histPushed) { this.store.pushHistory(); histPushed = true; }
          cd.txHash = txIn.value.trim();
          this.store.scheduleSave();
        });
      }

      panel.querySelector('#btn-crypto-open-tracer')?.addEventListener('click', () => {
        const val = node.type === 'transaction'
          ? (cd.txHash || node.label || '')
          : Crypto.getNodeAddress(node);
        this.modals.openCryptoTracerModal({
          nodeId: node.id,
          initialAddress: val,
          initialNetwork: cd.network
        });
      });

      panel.querySelector('#btn-crypto-open-holdings')?.addEventListener('click', () => {
        this.modals.openCryptoTracerModal({
          nodeId: node.id,
          initialAddress: Crypto.getNodeAddress(node),
          initialNetwork: cd.network,
          initialTab: 'holdings'
        });
      });

      panel.querySelector('#btn-crypto-follow-out')?.addEventListener('click', () => {
        const inDates = this.store.graph.edges
          .filter(e => e.target === node.id && e.eventDate)
          .map(e => e.eventDate.slice(0, 10))
          .sort();
        this.modals.openCryptoTracerModal({
          nodeId: node.id,
          initialAddress: Crypto.getNodeAddress(node),
          initialNetwork: cd.network,
          initialFilterDir: 'out',
          initialAfterDate: inDates[0] || ''
        });
      });

      panel.querySelector('#btn-crypto-gas-funder')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const addr = Crypto.getNodeAddress(node);
        if (!Crypto.detectCryptoString(addr)) {
          this.toast('Introduce una dirección EVM válida primero.');
          return;
        }
        const prevText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Buscando...';
        try {
          const gf = await Crypto.findGasFunder(addr, cd.network || 'eth');
          const chain = Crypto.CHAINS[cd.network || 'eth'] || Crypto.CHAINS.eth;
          this.store.pushHistory();
          cd.gasFunder = gf;
          let funderNode = Crypto.findExistingWalletNode(this.store, gf.from, node.id);
          if (!funderNode) {
            funderNode = this.store.addNode({
              type: 'crypto_wallet',
              label: gf.from,
              subtitle: gf.entity ? `${chain.shortName} · ${gf.entity.name}` : `${chain.shortName} · Gas Funder`,
              color: gf.entity?.category === 'exchange' ? '#10b981' : chain.color,
              x: node.x - 240,
              y: node.y - 80,
              cryptoData: { network: cd.network || 'eth', address: gf.from, entityTag: gf.entity?.name || 'Gas Funder', cachedHoldings: [], cachedTxs: [] }
            });
          }
          this.store.addEdge(funderNode.id, node.id, {
            label: `Financió Gas (${gf.valueText})`,
            color: '#38bdf8',
            width: 2.5,
            eventDate: gf.date || '',
            notes: `Primera TX de fondeo:\nHash: ${gf.hash}\nFecha: ${gf.datetime || gf.date}\nMonto: ${gf.valueText}`
          });
          this.store.selectSingle('nodes', node.id);
          this.store.scheduleSave();
          this.updateAll();
          this.toast(`Gas Funder conectado: ${Crypto.shortHash(gf.from)} (${gf.valueText})`);
        } catch (err) {
          if (err.code === 'OFFLINE_MODE') {
            this.toast('Modo Offline activo: activa Modo Online para consultar.');
            this.modals.openCryptoConfigModal();
          } else {
            this.toast(err.message, 4500);
          }
        } finally {
          btn.disabled = false;
          btn.textContent = prevText;
        }
      });

      panel.querySelector('#btn-crypto-fetch-wallet')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const addr = Crypto.getNodeAddress(node);
        if (!Crypto.detectCryptoString(addr)) {
          this.toast('Escribe una dirección cripto válida (0x..., bc1..., 1..., 3...) en la etiqueta o campo Dirección.');
          return;
        }
        const prevText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Consultando...';
        try {
          const res = await Crypto.queryWallet(addr, cd.network || 'eth', { limit: 50 });
          const an = Crypto.analyzeWalletTxs(res.address, res.txs);
          this.store.pushHistory();
          cd.network = res.network;
          cd.address = res.address;
          cd.balance = res.balanceFormatted;
          cd.nativeUsdValue = res.nativeUsdValue || 0;
          cd.tokensUsdValue = res.tokensUsdValue || 0;
          cd.totalPortfolioUsd = res.totalPortfolioUsd || 0;
          cd.isContract = res.isContract;
          cd.contractName = res.contractName;
          if (!cd.entityTag && res.entityTag) cd.entityTag = res.entityTag;
          cd.txCount = res.txs.length;
          cd.firstSeen = an.firstSeen;
          cd.lastSeen = an.lastSeen;
          cd.providerUsed = res.providerUsed;
          cd.lastFetchedAt = new Date().toISOString();
          cd.cachedHoldings = (res.holdings || []).slice(0, 60);
          cd.cachedTxs = res.txs.slice(0, 100);
          const chain = Crypto.CHAINS[res.network] || Crypto.CHAINS.eth;
          const usdPart = res.totalPortfolioUsd > 0 ? ` (~${Crypto.formatUsd(res.totalPortfolioUsd)})` : '';
          node.subtitle = `${chain.shortName} · ${res.balanceFormatted}${usdPart}`;
          if (!node.eventDate && an.lastSeen) node.eventDate = an.lastSeen;
          this.store.scheduleSave();
          this.updateAll();
          this.toast(`Actualizado (${res.providerUsed}): ${res.balanceFormatted}${usdPart} · ${cd.cachedHoldings.length} tokens · ${res.txs.length} TXs`);
        } catch (err) {
          if (err.code === 'OFFLINE_MODE') {
            this.toast('Modo Offline activo: activa Modo Online para consultar.');
            this.modals.openCryptoConfigModal();
          } else {
            this.toast(err.message, 4500);
          }
        } finally {
          btn.disabled = false;
          btn.textContent = prevText;
        }
      });

      panel.querySelector('#btn-crypto-fetch-tx')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const hash = (cd.txHash || node.label || '').trim();
        if (!Crypto.detectCryptoString(hash)) {
          this.toast('Introduce un TX Hash válido.');
          return;
        }
        const prevText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Consultando...';
        try {
          const txRes = await Crypto.queryTransaction(hash, cd.network || 'eth');
          this.store.pushHistory();
          cd.txHash = txRes.hash;
          cd.from = txRes.from;
          cd.to = txRes.to;
          cd.value = txRes.value;
          cd.valueText = txRes.valueText;
          cd.asset = txRes.asset;
          cd.datetime = txRes.datetime;
          cd.method = txRes.method;
          cd.providerUsed = txRes.providerUsed;
          node.subtitle = `${txRes.valueText} · ${txRes.date || txRes.status}`;
          if (!node.eventDate && txRes.date) node.eventDate = txRes.date;
          this.store.scheduleSave();
          this.updateAll();
          this.toast(`TX consultada (${txRes.providerUsed}): ${txRes.valueText}`);
        } catch (err) {
          if (err.code === 'OFFLINE_MODE') {
            this.toast('Modo Offline activo: activa Modo Online para consultar.');
            this.modals.openCryptoConfigModal();
          } else {
            this.toast(err.message, 4500);
          }
        } finally {
          btn.disabled = false;
          btn.textContent = prevText;
        }
      });

      panel.querySelector('#btn-crypto-tx-nodes')?.addEventListener('click', () => {
        const chain = Crypto.CHAINS[cd.network || 'eth'] || Crypto.CHAINS.eth;
        let created = 0;
        if (cd.from) {
          let src = Crypto.findExistingWalletNode(this.store, cd.from, node.id);
          if (!src) {
            src = this.store.addNode({
              type: 'crypto_wallet',
              label: cd.from,
              subtitle: `${chain.shortName} Wallet`,
              color: chain.color,
              x: node.x - 220,
              y: node.y,
              cryptoData: { network: cd.network || 'eth', address: cd.from, cachedTxs: [] }
            });
            created++;
          }
          this.store.addEdge(src.id, node.id, { label: `Envía ${cd.valueText || ''}`, color: '#10b981', eventDate: node.eventDate || '' });
        }
        if (cd.to) {
          let dst = Crypto.findExistingWalletNode(this.store, cd.to, node.id);
          if (!dst) {
            dst = this.store.addNode({
              type: 'crypto_wallet',
              label: cd.to,
              subtitle: `${chain.shortName} Wallet`,
              color: chain.color,
              x: node.x + 220,
              y: node.y,
              cryptoData: { network: cd.network || 'eth', address: cd.to, cachedTxs: [] }
            });
            created++;
          }
          this.store.addEdge(node.id, dst.id, { label: `Recibe ${cd.valueText || ''}`, color: '#f59e0b', eventDate: node.eventDate || '' });
        }
        this.store.selectSingle('nodes', node.id);
        this.toast(`Materializados ${created} nodos de wallet desde la TX`);
      });
    }

    buildSocialInspectorHtml(node) {
      const Social = window.Grafos.Social;
      if (!Social || !Social.isSocialType(node.type)) return '';

      const schema = Social.getPlatformSchema(node.type);
      const data = Social.ensureSocialData(node);

      const platformOptions = Object.entries(Social.PLATFORMS).map(([pid, pdef]) =>
        `<option value="${pid}" ${node.type === pid ? 'selected' : ''}>${escapeHtml(pdef.name)}</option>`
      ).join('');

      const fieldsHtml = schema.fields.map(f => {
        const val = data.fields[f.key] || '';
        if (f.type === 'select') {
          const opts = (f.options || []).map(op =>
            `<option value="${escapeHtml(op)}" ${val === op ? 'selected' : ''}>${escapeHtml(op)}</option>`
          ).join('');
          return `<div>
            <label class="field-label">${escapeHtml(f.label)}</label>
            <select class="field-select social-field-input" data-skey="${f.key}">
              <option value="">— Seleccionar —</option>
              ${opts}
            </select>
          </div>`;
        }
        if (f.type === 'textarea') {
          return `<div>
            <label class="field-label">${escapeHtml(f.label)}</label>
            <textarea class="field-textarea social-field-input" data-skey="${f.key}" placeholder="${escapeHtml(f.placeholder || '')}">${escapeHtml(val)}</textarea>
          </div>`;
        }
        return `<div>
          <label class="field-label">${escapeHtml(f.label)}</label>
          <div class="social-field-wrap">
            <input type="text" class="field-input social-field-input" data-skey="${f.key}" value="${escapeHtml(val)}" placeholder="${escapeHtml(f.placeholder || '')}">
            ${f.correlate ? `<button type="button" class="social-corr-btn" data-corr-key="${f.key}" data-corr-type="${f.correlate.targetType}" data-corr-edge="${escapeHtml(f.correlate.edgeLabel)}" title="Crear o conectar nodo en el grafo">⚡ Nodo</button>` : ''}
          </div>
        </div>`;
      }).join('');

      const listsHtml = (schema.lists || []).map(listKey => {
        const def = Social.COMMON_LIST_DEFS[listKey];
        if (!def) return '';
        const items = data.lists[listKey] || [];
        const rows = items.map((item, idx) => `
          <div class="social-list-row" data-list-key="${listKey}" data-list-idx="${idx}">
            <input type="text" class="field-input s-list-a" value="${escapeHtml(item.a || '')}" placeholder="${escapeHtml(def.placeholderA)}">
            <input type="text" class="field-input s-list-b" value="${escapeHtml(item.b || '')}" placeholder="${escapeHtml(def.placeholderB)}">
            <button type="button" class="social-corr-btn s-list-corr" title="Crear o conectar en el grafo">⚡</button>
            <button type="button" class="kv-del s-list-del" title="Eliminar fila">&times;</button>
          </div>
        `).join('');
        return `<div class="social-list-block">
          <div class="insp-card-title">
            <span>${escapeHtml(def.label)} (${items.length})</span>
            <button type="button" class="tb-btn btn-sm s-list-add" data-add-list="${listKey}">+ Añadir</button>
          </div>
          ${rows || '<span class="field-label">Sin registros aún.</span>'}
        </div>`;
      }).join('');

      const correlations = Social.findLocalCorrelations(node, this.store.graph.nodes);
      const corrHtml = correlations.map(m => {
        const alreadyLinked = this.store.graph.edges.some(e =>
          (e.source === node.id && e.target === m.node.id) ||
          (e.target === node.id && e.source === m.node.id)
        );
        return `<div class="corr-match-item">
          <div style="min-width:0;flex:1">
            <div style="font-weight:600;cursor:pointer" class="corr-jump" data-jump-node="${m.node.id}">${escapeHtml(m.node.label)}</div>
            <div class="corr-match-tags">Coincide: ${escapeHtml(m.shared.join(', '))}</div>
          </div>
          ${alreadyLinked
            ? '<span style="font-size:10.5px;color:#34d399">Conectado</span>'
            : `<button type="button" class="social-corr-btn corr-link-existing" data-target-id="${m.node.id}" data-shared="${escapeHtml(m.shared[0])}">Conectar</button>`}
        </div>`;
      }).join('');

      return `
        <div class="insp-card social-card">
          <div class="insp-card-title">
            <span>Ficha OSINT · ${escapeHtml(schema.name)}</span>
          </div>
          <div>
            <label class="field-label">Red Social / Plataforma</label>
            <select id="insp-social-platform" class="field-select">${platformOptions}</select>
          </div>
          ${fieldsHtml}
          ${listsHtml}
        </div>
        <div class="insp-card">
          <div class="insp-card-title">
            <span>Correlaciones en el Grafo (${correlations.length})</span>
          </div>
          <div class="neighbor-list">
            ${corrHtml || '<span class="field-label">No hay coincidencias automáticas con otros nodos todavía.</span>'}
          </div>
        </div>
      `;
    }

    bindSocialInspectorEvents(panel, node) {
      const Social = window.Grafos.Social;
      if (!Social || !Social.isSocialType(node.type)) return;
      const data = Social.ensureSocialData(node);

      panel.querySelector('#insp-social-platform')?.addEventListener('change', (e) => {
        const oldSchema = Social.getPlatformSchema(node.type);
        const nextType = e.target.value;
        const nextSchema = Social.getPlatformSchema(nextType);
        const typeInfo = this.icons.TYPE_MAP[nextType];
        this.store.pushHistory();
        node.type = nextType;
        if (typeInfo) node.color = typeInfo.color;
        if (node.subtitle === oldSchema.name || (node.subtitle && node.subtitle.startsWith(`${oldSchema.name} ·`))) {
          node.subtitle = node.subtitle.replace(oldSchema.name, nextSchema.name);
        }
        this.store.scheduleSave();
        this.updateAll();
      });

      panel.querySelectorAll('.social-field-input').forEach(el => {
        const skey = el.getAttribute('data-skey');
        const isSelect = el.tagName.toLowerCase() === 'select';
        const evt = isSelect ? 'change' : 'input';
        let histPushed = false;
        el.addEventListener('focus', () => { histPushed = false; });
        el.addEventListener(evt, () => {
          if (!histPushed) {
            this.store.pushHistory();
            histPushed = true;
          }
          data.fields[skey] = el.value;
          // Auto-sync helpful subtitle if empty or previously auto-set
          const primaryId = data.fields.tg_id || data.fields.ig_id || data.fields.x_id ||
            data.fields.discord_id || data.fields.vk_id || data.fields.tt_id ||
            data.fields.fb_id || data.fields.channel_id || data.fields.reddit_id ||
            data.fields.gh_id || data.fields.twitch_id || data.fields.kick_id ||
            data.fields.did || data.fields.user_id || data.fields.phone || '';
          const schema = Social.getPlatformSchema(node.type);
          if (!node.subtitle || node.subtitle.startsWith(schema.name)) {
            node.subtitle = primaryId ? `${schema.name} · ${primaryId}` : schema.name;
            const subInput = panel.querySelector('#insp-node-subtitle');
            if (subInput && document.activeElement !== subInput) subInput.value = node.subtitle;
            this.canvas.renderNodes();
          }
          this.store.scheduleSave();
        });
      });

      // Materialize / Correlate single field to graph node
      panel.querySelectorAll('[data-corr-key]').forEach(btn => {
        btn.addEventListener('click', () => {
          const skey = btn.getAttribute('data-corr-key');
          const targetType = btn.getAttribute('data-corr-type');
          const edgeLabel = btn.getAttribute('data-corr-edge');
          const val = (data.fields[skey] || '').trim();
          this.correlateValueToGraph(node, val, targetType, edgeLabel);
        });
      });

      // Add row to social list
      panel.querySelectorAll('.s-list-add').forEach(btn => {
        btn.addEventListener('click', () => {
          const listKey = btn.getAttribute('data-add-list');
          this.store.pushHistory();
          if (!Array.isArray(data.lists[listKey])) data.lists[listKey] = [];
          const newIdx = data.lists[listKey].length;
          data.lists[listKey].push({ a: '', b: '' });
          this._pendingFocusSelector = `.social-list-row[data-list-key="${listKey}"][data-list-idx="${newIdx}"] .s-list-a`;
          this.store.scheduleSave();
          this.renderInspector();
        });
      });

      // Edit / Correlate / Delete list rows
      panel.querySelectorAll('.social-list-row').forEach(row => {
        const listKey = row.getAttribute('data-list-key');
        const idx = Number(row.getAttribute('data-list-idx'));
        const def = Social.COMMON_LIST_DEFS[listKey];
        if (!Array.isArray(data.lists[listKey]) || !data.lists[listKey][idx]) return;

        const inpA = row.querySelector('.s-list-a');
        const inpB = row.querySelector('.s-list-b');
        let histA = false;
        let histB = false;
        inpA?.addEventListener('focus', () => { histA = false; });
        inpA?.addEventListener('input', (e) => {
          if (!histA) { this.store.pushHistory(); histA = true; }
          data.lists[listKey][idx].a = e.target.value;
          this.store.scheduleSave();
        });
        inpB?.addEventListener('focus', () => { histB = false; });
        inpB?.addEventListener('input', (e) => {
          if (!histB) { this.store.pushHistory(); histB = true; }
          data.lists[listKey][idx].b = e.target.value;
          this.store.scheduleSave();
        });
        row.querySelector('.s-list-del')?.addEventListener('click', () => {
          this.store.pushHistory();
          data.lists[listKey].splice(idx, 1);
          this.store.scheduleSave();
          this.renderInspector();
        });
        row.querySelector('.s-list-corr')?.addEventListener('click', () => {
          const entry = data.lists[listKey][idx];
          const val = (entry?.a || '').trim();
          const note = (entry?.b || '').trim();
          let edgeLbl = def.correlateLabel;
          if (listKey === 'groups' && /anterior|antes|ex|prev/i.test(note)) {
            edgeLbl = 'Perteneció a';
          } else if (listKey === 'groups' && /actual|admin|miembro/i.test(note)) {
            edgeLbl = 'Pertenece a';
          }
          this.correlateValueToGraph(node, val, def.correlateType, edgeLbl, note);
        });
      });

      // Connect detected existing correlation
      panel.querySelectorAll('.corr-link-existing').forEach(btn => {
        btn.addEventListener('click', () => {
          const targetId = btn.getAttribute('data-target-id');
          const shared = btn.getAttribute('data-shared');
          this.store.addEdge(node.id, targetId, {
            label: `Coincide: ${shared}`,
            direction: 'bidirectional',
            style: 'dashed',
            color: '#f59e0b'
          });
          this.store.selectSingle('nodes', node.id);
          this.toast('Nodos correlacionados');
        });
      });
      panel.querySelectorAll('.corr-jump').forEach(el => {
        el.addEventListener('click', () => {
          const nid = el.getAttribute('data-jump-node');
          this.store.selectSingle('nodes', nid);
          this.canvas.centerOnNode(nid);
        });
      });
    }

    correlateValueToGraph(sourceNode, rawValue, targetType, edgeLabel, subtitle = '') {
      const val = String(rawValue || '').trim();
      if (!val) {
        this.toast('Escribe primero un dato en ese campo para correlacionarlo.');
        return;
      }
      const norm = (s) => String(s || '').trim().toLowerCase().replace(/^@/, '');
      const existing = this.store.graph.nodes.find(n =>
        n.id !== sourceNode.id && norm(n.label) === norm(val)
      );

      let targetNode = existing;
      if (!targetNode) {
        const angle = Math.random() * Math.PI * 2;
        targetNode = this.store.addNode({
          type: targetType,
          label: val,
          subtitle,
          x: sourceNode.x + Math.cos(angle) * 200,
          y: sourceNode.y + Math.sin(angle) * 160
        });
      }

      const alreadyEdge = this.store.graph.edges.some(e =>
        (e.source === sourceNode.id && e.target === targetNode.id) ||
        (e.target === sourceNode.id && e.source === targetNode.id)
      );
      if (!alreadyEdge) {
        this.store.addEdge(sourceNode.id, targetNode.id, {
          label: edgeLabel,
          direction: 'directed',
          color: targetNode.color || '#38bdf8'
        });
      }
      // Keep focus on the social profile node so the analyst can keep correlating fields
      this.store.selectSingle('nodes', sourceNode.id);
      this.toast(existing ? `Conectado con nodo existente: ${val}` : `Nodo creado y conectado: ${val}`);
    }

    renderEdgeInspector(panel, edge) {
      const src = this.store.getNode(edge.source);
      const tgt = this.store.getNode(edge.target);
      const swatchHtml = ['#64748b', ...PALETTE_COLORS].map(c =>
        `<button class="swatch-btn ${edge.color === c ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`
      ).join('');

      panel.innerHTML = `
        <div class="insp-card">
          <div class="insp-card-title">Relación</div>
          <div style="font-size:12px; color:var(--text-main)">
            <strong>${escapeHtml(src ? src.label : '?')}</strong> → <strong>${escapeHtml(tgt ? tgt.label : '?')}</strong>
          </div>
          <div>
            <label class="field-label">Etiqueta de conexión</label>
            <input id="insp-edge-label" type="text" class="field-input" value="${escapeHtml(edge.label || '')}" placeholder="Ej: Propietario de, Resuelve a...">
          </div>
          <div class="field-row-2">
            <div>
              <label class="field-label">Dirección</label>
              <select id="insp-edge-dir" class="field-select">
                <option value="directed" ${edge.direction === 'directed' ? 'selected' : ''}>Origen → Destino</option>
                <option value="reverse" ${edge.direction === 'reverse' ? 'selected' : ''}>Origen ← Destino</option>
                <option value="bidirectional" ${edge.direction === 'bidirectional' ? 'selected' : ''}>Bidireccional ↔</option>
                <option value="undirected" ${edge.direction === 'undirected' ? 'selected' : ''}>Sin flecha —</option>
              </select>
            </div>
            <div>
              <label class="field-label">Estilo de Línea</label>
              <select id="insp-edge-style" class="field-select">
                <option value="solid" ${edge.style === 'solid' ? 'selected' : ''}>Sólida</option>
                <option value="dashed" ${edge.style === 'dashed' ? 'selected' : ''}>Discontinua</option>
                <option value="dotted" ${edge.style === 'dotted' ? 'selected' : ''}>Punteada</option>
              </select>
            </div>
          </div>
          <div class="field-row-2">
            <div>
              <label class="field-label">Trazado</label>
              <select id="insp-edge-curve" class="field-select">
                <option value="curved" ${edge.curve !== 'straight' ? 'selected' : ''}>Curvo (auto-paralelo)</option>
                <option value="straight" ${edge.curve === 'straight' ? 'selected' : ''}>Recto</option>
              </select>
            </div>
            <div>
              <label class="field-label">Grosor: <span id="ew-val">${edge.width || 2}px</span></label>
              <input id="insp-edge-width" type="range" min="1" max="6" step="0.5" value="${edge.width || 2}" style="width:100%">
            </div>
          </div>
          <div>
            <label class="field-label">Color</label>
            <div class="color-swatches">${swatchHtml}</div>
          </div>
          <div class="field-row-2">
            <div>
              <label class="field-label">Fecha Evento</label>
              <input id="insp-edge-date" type="date" class="field-input" value="${escapeHtml((edge.eventDate || '').slice(0, 10))}">
            </div>
            <div>
              <label class="field-label">Escala OTAN</label>
              <select id="insp-edge-admiralty" class="field-select">
                <option value="">Sin evaluar</option>
                ${['A1','A2','A3','B1','B2','B3','C2','C3','C4','D3','D4','E4','F6'].map(code =>
                  `<option value="${code}" ${edge.admiralty === code ? 'selected' : ''}>${code}</option>`
                ).join('')}
              </select>
            </div>
          </div>
          <div>
            <label class="field-label">Notas de la conexión</label>
            <textarea id="insp-edge-notes" class="field-textarea" placeholder="Detalles de la relación, fechas, evidencia...">${escapeHtml(edge.notes || '')}</textarea>
          </div>
          <div class="btn-row">
            <button id="btn-flip-edge" class="tb-btn btn-sm">Invertir Sentido ⇄</button>
            <button id="btn-del-edge" class="tb-btn btn-sm tb-btn-danger">Eliminar Conexión</button>
          </div>
        </div>
      `;

      panel.querySelector('#insp-edge-label').addEventListener('input', (e) => {
        edge.label = e.target.value;
        this.canvas.renderEdges();
        this.store.scheduleSave();
      });
      panel.querySelector('#insp-edge-dir').addEventListener('change', (e) => {
        this.store.pushHistory();
        edge.direction = e.target.value;
        this.canvas.renderEdges();
      });
      panel.querySelector('#insp-edge-style').addEventListener('change', (e) => {
        this.store.pushHistory();
        edge.style = e.target.value;
        this.canvas.renderEdges();
      });
      panel.querySelector('#insp-edge-curve').addEventListener('change', (e) => {
        this.store.pushHistory();
        edge.curve = e.target.value;
        this.canvas.renderEdges();
      });
      panel.querySelector('#insp-edge-width').addEventListener('input', (e) => {
        edge.width = Number(e.target.value);
        panel.querySelector('#ew-val').textContent = `${edge.width}px`;
        this.canvas.renderEdges();
        this.store.scheduleSave();
      });
      panel.querySelectorAll('.swatch-btn').forEach(b => {
        b.addEventListener('click', () => {
          this.store.pushHistory();
          edge.color = b.getAttribute('data-color');
          this.canvas.renderEdges();
          this.renderInspector();
        });
      });
      panel.querySelector('#insp-edge-notes').addEventListener('input', (e) => {
        edge.notes = e.target.value;
        this.store.scheduleSave();
      });
      panel.querySelector('#insp-edge-date').addEventListener('change', (e) => {
        this.store.pushHistory();
        edge.eventDate = e.target.value;
        this.modals.renderTimelineDrawer();
        this.store.scheduleSave();
      });
      panel.querySelector('#insp-edge-admiralty').addEventListener('change', (e) => {
        this.store.pushHistory();
        edge.admiralty = e.target.value;
        this.store.scheduleSave();
      });
      panel.querySelector('#btn-flip-edge').addEventListener('click', () => {
        this.store.pushHistory();
        const tmp = edge.source;
        edge.source = edge.target;
        edge.target = tmp;
        this.updateAll();
      });
      panel.querySelector('#btn-del-edge').addEventListener('click', () => this.store.deleteSelection());
    }

    renderNoteInspector(panel, note) {
      const swatchHtml = NOTE_COLORS.map(c =>
        `<button class="swatch-btn ${note.color === c ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`
      ).join('');

      panel.innerHTML = `
        <div class="insp-card">
          <div class="insp-card-title">Anotación en Lienzo</div>
          <div>
            <label class="field-label">Título</label>
            <input id="insp-note-title" type="text" class="field-input" value="${escapeHtml(note.title || '')}">
          </div>
          <div>
            <label class="field-label">Contenido</label>
            <textarea id="insp-note-text" class="field-textarea" style="min-height:130px">${escapeHtml(note.text || '')}</textarea>
          </div>
          <div>
            <label class="field-label">Color de Nota</label>
            <div class="color-swatches">${swatchHtml}</div>
          </div>
          <div class="btn-row">
            <button id="btn-dup-note" class="tb-btn btn-sm">Duplicar</button>
            <button id="btn-del-note" class="tb-btn btn-sm tb-btn-danger">Eliminar</button>
          </div>
        </div>
      `;

      panel.querySelector('#insp-note-title').addEventListener('input', (e) => {
        note.title = e.target.value;
        this.canvas.renderNotes();
        this.store.scheduleSave();
      });
      panel.querySelector('#insp-note-text').addEventListener('input', (e) => {
        note.text = e.target.value;
        this.canvas.renderNotes();
        this.store.scheduleSave();
      });
      panel.querySelectorAll('.swatch-btn').forEach(b => {
        b.addEventListener('click', () => {
          this.store.pushHistory();
          note.color = b.getAttribute('data-color');
          this.canvas.renderNotes();
          this.renderInspector();
        });
      });
      panel.querySelector('#btn-dup-note').addEventListener('click', () => this.store.duplicateSelection());
      panel.querySelector('#btn-del-note').addEventListener('click', () => this.store.deleteSelection());
    }

    renderGroupInspector(panel, grp) {
      const swatchHtml = PALETTE_COLORS.map(c =>
        `<button class="swatch-btn ${grp.color === c ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`
      ).join('');

      panel.innerHTML = `
        <div class="insp-card">
          <div class="insp-card-title">Marco / Clúster</div>
          <div>
            <label class="field-label">Nombre del Grupo</label>
            <input id="insp-grp-label" type="text" class="field-input" value="${escapeHtml(grp.label || '')}">
          </div>
          <div>
            <label class="field-label">Color del Marco</label>
            <div class="color-swatches">${swatchHtml}</div>
          </div>
          <div>
            <label class="field-label">Notas del Grupo</label>
            <textarea id="insp-grp-notes" class="field-textarea">${escapeHtml(grp.notes || '')}</textarea>
          </div>
          <div class="btn-row">
            <button id="btn-del-grp" class="tb-btn btn-sm tb-btn-danger">Eliminar Marco</button>
          </div>
        </div>
      `;
      panel.querySelector('#insp-grp-label').addEventListener('input', (e) => {
        grp.label = e.target.value;
        this.canvas.renderGroups();
        this.store.scheduleSave();
      });
      panel.querySelectorAll('.swatch-btn').forEach(b => {
        b.addEventListener('click', () => {
          this.store.pushHistory();
          grp.color = b.getAttribute('data-color');
          this.canvas.renderGroups();
          this.renderInspector();
        });
      });
      panel.querySelector('#insp-grp-notes').addEventListener('input', (e) => {
        grp.notes = e.target.value;
        this.store.scheduleSave();
      });
      panel.querySelector('#btn-del-grp').addEventListener('click', () => this.store.deleteSelection());
    }

    renderMultiInspector(panel) {
      const selNodes = [...this.store.selection.nodes].map(id => this.store.getNode(id)).filter(Boolean);

      panel.innerHTML = `
        <div class="insp-card">
          <div class="insp-card-title">Alineación de Nodos (${selNodes.length})</div>
          <div class="btn-row">
            <button class="tb-btn btn-sm" data-align="left">Izquierda</button>
            <button class="tb-btn btn-sm" data-align="center-x">Centro X</button>
            <button class="tb-btn btn-sm" data-align="right">Derecha</button>
            <button class="tb-btn btn-sm" data-align="top">Arriba</button>
            <button class="tb-btn btn-sm" data-align="center-y">Centro Y</button>
            <button class="tb-btn btn-sm" data-align="bottom">Abajo</button>
          </div>
        </div>
        ${selNodes.length === 2 ? `
        <div class="insp-card">
          <div class="insp-card-title">Análisis entre 2 Entidades</div>
          <div class="btn-row">
            <button id="btn-connect-pair" class="tb-btn btn-sm tb-btn-primary">Conectar Ambos</button>
            <button id="btn-shortest-path" class="tb-btn btn-sm">Camino Más Corto</button>
          </div>
        </div>` : ''}
        <div class="insp-card">
          <div class="insp-card-title">Acciones en Lote</div>
          <div class="btn-row">
            ${selNodes.length >= 2 ? '<button id="btn-merge-nodes" class="tb-btn btn-sm tb-btn-primary">Fusionar Nodos</button>' : ''}
            ${selNodes.length >= 2 ? '<button id="btn-wrap-group" class="tb-btn btn-sm">Agrupar en Marco</button>' : ''}
            <button id="btn-dup-multi" class="tb-btn btn-sm">Duplicar</button>
            <button id="btn-del-multi" class="tb-btn btn-sm tb-btn-danger">Eliminar Selección</button>
          </div>
        </div>
      `;

      panel.querySelectorAll('[data-align]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (selNodes.length < 2) return;
          this.store.pushHistory();
          const mode = btn.getAttribute('data-align');
          const xs = selNodes.map(n => n.x);
          const ys = selNodes.map(n => n.y);
          if (mode === 'left') { const v = Math.min(...xs); selNodes.forEach(n => n.x = v); }
          if (mode === 'right') { const v = Math.max(...xs); selNodes.forEach(n => n.x = v); }
          if (mode === 'center-x') { const v = xs.reduce((a, b) => a + b, 0) / xs.length; selNodes.forEach(n => n.x = Math.round(v)); }
          if (mode === 'top') { const v = Math.min(...ys); selNodes.forEach(n => n.y = v); }
          if (mode === 'bottom') { const v = Math.max(...ys); selNodes.forEach(n => n.y = v); }
          if (mode === 'center-y') { const v = ys.reduce((a, b) => a + b, 0) / ys.length; selNodes.forEach(n => n.y = Math.round(v)); }
          this.updateAll();
        });
      });

      panel.querySelector('#btn-connect-pair')?.addEventListener('click', () => {
        this.store.addEdge(selNodes[0].id, selNodes[1].id);
      });

      panel.querySelector('#btn-shortest-path')?.addEventListener('click', () => {
        const res = window.Grafos.Layouts.findShortestPath(selNodes[0].id, selNodes[1].id);
        if (!res) {
          this.toast('No existe un camino entre estas dos entidades.');
          return;
        }
        this.store.focusNodeIds = res.nodes;
        this.store.clearSelection();
        res.nodes.forEach(id => this.store.selection.nodes.add(id));
        res.edges.forEach(id => this.store.selection.edges.add(id));
        this.toast(`Camino encontrado (${res.nodes.size} nodos, ${res.edges.size} saltos)`);
        this.updateAll();
      });

      panel.querySelector('#btn-wrap-group')?.addEventListener('click', () => {
        const pad = 90;
        const minX = Math.min(...selNodes.map(n => n.x)) - pad;
        const minY = Math.min(...selNodes.map(n => n.y)) - pad;
        const maxX = Math.max(...selNodes.map(n => n.x)) + pad;
        const maxY = Math.max(...selNodes.map(n => n.y)) + pad;
        this.store.addGroup({
          x: minX,
          y: minY,
          width: Math.max(240, maxX - minX),
          height: Math.max(180, maxY - minY),
          label: 'Grupo de Análisis'
        });
      });

      panel.querySelector('#btn-merge-nodes')?.addEventListener('click', () => {
        this.store.mergeNodes(selNodes.map(n => n.id));
        this.toast(`Fusionados ${selNodes.length} nodos en uno`);
      });
      panel.querySelector('#btn-dup-multi')?.addEventListener('click', () => this.store.duplicateSelection());
      panel.querySelector('#btn-del-multi')?.addEventListener('click', () => this.store.deleteSelection());
    }

    // Context Menu
    showContextMenu(clientX, clientY, ctx) {
      const menu = document.getElementById('context-menu');
      menu.innerHTML = '';
      const addItem = (label, kbd, onClick, danger = false) => {
        const btn = document.createElement('button');
        btn.className = `ctx-item ${danger ? 'danger' : ''}`;
        btn.innerHTML = `<span>${escapeHtml(label)}</span>${kbd ? `<span class="ctx-kbd">${kbd}</span>` : ''}`;
        btn.addEventListener('click', () => {
          this.closeOverlays();
          onClick();
        });
        menu.appendChild(btn);
      };
      const addSep = () => {
        const hr = document.createElement('hr');
        hr.className = 'ctx-sep';
        menu.appendChild(hr);
      };

      const addSelectionExportItems = () => {
        const count = this.store.selection.nodes.size +
          this.store.selection.notes.size +
          this.store.selection.groups.size;
        if (count === 0) return false;
        addItem('Exportar zona seleccionada (PNG alta calidad)', '', () => window.Grafos.Export.exportSelectionPNG());
        addItem('Exportar zona seleccionada (SVG)', '', () => window.Grafos.Export.exportSelectionSVG());
        return true;
      };

      if (ctx.kind === 'node') {
        const node = this.store.getNode(ctx.id);
        addItem('Añadir hijo conectado...', 'Tab', () => this.modals.openQuickChildModal(ctx.id));
        addItem('Conectar desde aquí', 'L', () => {
          this.setTool('connect');
          this.canvas.connectSourceId = ctx.id;
        });
        if (this.store.selection.nodes.size >= 2) {
          addItem('Fusionar nodos seleccionados', '', () => {
            this.store.mergeNodes([...this.store.selection.nodes]);
            this.toast('Nodos fusionados');
          });
        }
        if (node && node.shape === 'screenshot' && node.screenshotData) {
          addItem('Ampliar captura', 'DblClic', () => this.openLightbox({
            dataUrl: node.screenshotData, title: node.label, caption: node.notes || '', nodeId: node.id
          }));
        } else if (node && node.shape === 'file' && node.fileData) {
          addItem('Ver contenido del archivo', 'DblClic', () => this.openFileViewer({
            fileData: node.fileData, notes: node.notes || '', nodeId: node.id
          }));
          addItem('Descargar archivo', '', () => this.downloadAttachedFile(node.fileData));
        } else if (node) {
          if (node.type === 'crypto_wallet' || node.type === 'transaction') {
            addItem('Rastrear y trazar flujo cripto...', '', () => {
              const Crypto = window.Grafos.Crypto;
              const cd = Crypto?.ensureCryptoData(node);
              const val = node.type === 'transaction'
                ? (cd?.txHash || node.label || '')
                : (Crypto ? Crypto.getNodeAddress(node) : node.label);
              this.modals.openCryptoTracerModal({ nodeId: node.id, initialAddress: val, initialNetwork: cd?.network || '' });
            });
            if (node.type === 'crypto_wallet') {
              addItem('Ver Token Holdings...', '', () => {
                const Crypto = window.Grafos.Crypto;
                const cd = Crypto?.ensureCryptoData(node);
                this.modals.openCryptoTracerModal({ nodeId: node.id, initialAddress: Crypto.getNodeAddress(node), initialNetwork: cd?.network || '', initialTab: 'holdings' });
              });
              addItem('Seguir flujo saliente (siguiente salto)...', '', () => {
                const Crypto = window.Grafos.Crypto;
                const cd = Crypto?.ensureCryptoData(node);
                const inDates = this.store.graph.edges.filter(e => e.target === node.id && e.eventDate).map(e => e.eventDate.slice(0, 10)).sort();
                this.modals.openCryptoTracerModal({ nodeId: node.id, initialAddress: Crypto.getNodeAddress(node), initialNetwork: cd?.network || '', initialFilterDir: 'out', initialAfterDate: inDates[0] || '' });
              });
            }
          }
          const onlineActs = window.Grafos.OsintOnline ? window.Grafos.OsintOnline.getActionsForNode(node) : [];
          onlineActs.slice(0, 2).forEach(act => {
            addItem(`Online: ${act.label}`, act.badge, () => this.modals.openOsintEnrichModal(node.id, act.id));
          });
          addItem('Cambiar icono...', '', () => this.openIconPicker(ctx.id));
        }
        addItem('Aislar vecinos (1 salto)', '', () => {
          this.store.focusNodeIds = window.Grafos.Layouts.getNeighborhood([ctx.id], 1);
          this.updateAll();
        });
        addItem('Aislar vecinos (2 saltos)', '', () => {
          this.store.focusNodeIds = window.Grafos.Layouts.getNeighborhood([ctx.id], 2);
          this.updateAll();
        });
        addSep();
        addSelectionExportItems();
        addSep();
        addItem('Duplicar', 'Ctrl+D', () => this.store.duplicateSelection());
        addItem('Eliminar', 'Supr', () => this.store.deleteSelection(), true);
      } else if (ctx.kind === 'edge') {
        addItem('Invertir dirección', '⇄', () => {
          const edge = this.store.getEdge(ctx.id);
          if (!edge) return;
          this.store.pushHistory();
          const t = edge.source; edge.source = edge.target; edge.target = t;
          this.updateAll();
        });
        addSep();
        addItem('Eliminar conexión', 'Supr', () => this.store.deleteSelection(), true);
      } else if (ctx.kind === 'note' || ctx.kind === 'group') {
        addSelectionExportItems();
        addSep();
        addItem('Duplicar', 'Ctrl+D', () => this.store.duplicateSelection());
        addItem('Eliminar', 'Supr', () => this.store.deleteSelection(), true);
      } else {
        if (addSelectionExportItems()) {
          addSep();
        }
        addItem('Crear entidad aquí...', 'DblClic', () => this.openQuickCreate(ctx.world.x, ctx.world.y));
        addItem('Añadir nota adhesiva', 'N', () => this.store.addNote({ x: ctx.world.x, y: ctx.world.y }));
        addItem('Añadir marco de grupo', 'G', () => this.store.addGroup({ x: ctx.world.x, y: ctx.world.y }));
        addItem('Insertar captura de pantalla...', '', () => document.getElementById('file-add-screenshot').click());
        addItem('Anexar archivo (.json, .py, .html...)', '', () => document.getElementById('file-add-attachment').click());
        addSep();
        addItem('Ajustar todo en pantalla', 'F', () => this.canvas.fitToView());
      }

      // Position safely inside viewport
      menu.classList.remove('hidden');
      const vw = window.innerWidth, vh = window.innerHeight;
      const rect = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(clientX, vw - rect.width - 10))}px`;
      menu.style.top = `${Math.max(8, Math.min(clientY, vh - rect.height - 10))}px`;
    }

    // Quick Create Modal
    openQuickCreate(wx, wy) {
      this.quickCreatePos = { x: wx, y: wy };
      const modal = document.getElementById('quick-create-modal');
      const search = document.getElementById('qc-search');
      const label = document.getElementById('qc-label');
      const sub = document.getElementById('qc-subtitle');
      search.value = '';
      label.value = '';
      sub.value = '';
      this.renderQuickCreateGrid('');
      modal.classList.remove('hidden');
      setTimeout(() => label.focus(), 20);
    }

    renderQuickCreateGrid(filter) {
      const grid = document.getElementById('qc-type-grid');
      const q = filter.trim().toLowerCase();
      const list = this.icons.ENTITY_TYPES.filter(t =>
        !q || `${t.label} ${t.keywords}`.toLowerCase().includes(q)
      ).slice(0, 24);

      grid.innerHTML = '';
      list.forEach(t => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `qc-type-btn ${this.quickCreateSelectedType === t.id ? 'selected' : ''}`;
        btn.innerHTML = `${this.icons.renderHtmlIcon(t.id, 15, t.color)} <span>${escapeHtml(t.label)}</span>`;
        btn.addEventListener('click', () => {
          this.quickCreateSelectedType = t.id;
          grid.querySelectorAll('.qc-type-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
        grid.appendChild(btn);
      });
    }

    // Icon Picker Modal
    openIconPicker(nodeId) {
      this.iconPickerTargetNodeId = nodeId;
      const modal = document.getElementById('icon-picker-modal');
      const search = document.getElementById('ip-search');
      search.value = '';
      this.renderIconPickerGrid('');
      modal.classList.remove('hidden');
      setTimeout(() => search.focus(), 20);
    }

    renderIconPickerGrid(filter) {
      const grid = document.getElementById('ip-grid');
      const q = filter.trim().toLowerCase();
      grid.innerHTML = '';
      this.icons.ENTITY_TYPES.filter(t =>
        !q || `${t.label} ${t.keywords}`.toLowerCase().includes(q)
      ).forEach(t => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ip-item';
        btn.innerHTML = `
          <div style="width:36px;height:36px;border-radius:50%;background:${t.color}22;border:1.5px solid ${t.color};display:flex;align-items:center;justify-content:center">
            ${this.icons.renderHtmlIcon(t.id, 20, t.color)}
          </div>
          <span>${escapeHtml(t.label)}</span>
        `;
        btn.addEventListener('click', () => {
          const node = this.store.getNode(this.iconPickerTargetNodeId);
          if (node) {
            this.store.pushHistory();
            node.type = t.id;
            node.customIcon = '';
            node.color = t.color;
            this.store.scheduleSave();
            this.updateAll();
          }
          document.getElementById('icon-picker-modal').classList.add('hidden');
        });
        grid.appendChild(btn);
      });
    }

    // Lightbox Modal
    openLightbox({ dataUrl, title, caption, nodeId, evidenceRef }) {
      this.lightboxContext = { dataUrl, nodeId, evidenceRef };
      document.getElementById('lb-title').textContent = title || 'Captura de Pantalla';
      document.getElementById('lb-image').src = dataUrl;
      document.getElementById('lb-caption').value = caption || '';
      document.getElementById('lightbox-modal').classList.remove('hidden');
    }

    // File Viewer Modal
    openFileViewer({ fileData, notes, nodeId, attachmentRef }) {
      this.fileViewerContext = { fileData, nodeId, attachmentRef };
      document.getElementById('fv-ext-badge').textContent = fileData.ext || 'FILE';
      document.getElementById('fv-title').textContent = fileData.name || 'Archivo';
      const shaNote = fileData.sha256 ? ` · SHA256: ${fileData.sha256.slice(0, 16)}…` : '';
      document.getElementById('fv-meta').textContent = `${window.Grafos.Files.formatFileSize(fileData.size)} · ${fileData.mimeType || 'archivo'}${shaNote}`;
      document.getElementById('fv-notes').value = notes || '';

      const body = document.getElementById('fv-body');
      const copyBtn = document.getElementById('fv-copy');
      const fmtBtn = document.getElementById('fv-format-json');
      body.innerHTML = '';

      if (typeof fileData.textContent === 'string') {
        const pre = document.createElement('pre');
        pre.className = 'file-viewer-pre';
        pre.textContent = fileData.textContent;
        body.appendChild(pre);
        copyBtn.classList.remove('hidden');
        fmtBtn.classList.toggle('hidden', (fileData.ext || '').toUpperCase() !== 'JSON');
      } else {
        const wrap = document.createElement('div');
        wrap.className = 'file-viewer-binary';
        wrap.innerHTML = `
          <span class="file-ext-pill" style="font-size:14px;padding:6px 14px;">${escapeHtml(fileData.ext || 'BIN')}</span>
          <div><strong>${escapeHtml(fileData.name)}</strong> (${window.Grafos.Files.formatFileSize(fileData.size)})</div>
          <div style="font-size:12px;">Archivo binario guardado localmente en el proyecto. Usa <strong>Descargar</strong> para abrirlo con tu aplicación externa.</div>
        `;
        body.appendChild(wrap);
        copyBtn.classList.add('hidden');
        fmtBtn.classList.add('hidden');
      }
      document.getElementById('file-viewer-modal').classList.remove('hidden');
    }

    downloadAttachedFile(fileData) {
      if (!fileData) return;
      const a = document.createElement('a');
      a.href = fileData.dataUrl || ('data:text/plain;charset=utf-8,' + encodeURIComponent(fileData.textContent || ''));
      a.download = fileData.name || 'archivo';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    async handleAttachmentFiles(files, worldPos) {
      const center = worldPos || this.canvas.getStageCenterWorld();
      let offset = 0;
      for (const file of files) {
        const payload = await window.Grafos.Files.readFilePayload(file);
        this.store.addNode({
          type: 'file_node',
          label: payload.name,
          fileData: payload,
          x: center.x + offset,
          y: center.y + offset
        });
        offset += 35;
      }
      this.toast(`${files.length} archivo(s) anexado(s) al lienzo (doble clic para ver)`);
    }

    async handleScreenshotFiles(files, worldPos) {
      const center = worldPos || this.canvas.getStageCenterWorld();
      let offset = 0;
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const buf = await file.arrayBuffer();
        const sha256 = await window.Grafos.OsintTools.computeSha256FromBuffer(buf);
        const exif = window.Grafos.OsintTools.extractJpegExif(buf);
        const dataUrl = await readFileAsDataUrl(file);
        const evDate = (exif?.dateTimeOriginal || exif?.dateTime || '').slice(0, 10).replace(/:/g, '-');
        this.store.addNode({
          type: 'screenshot_node',
          label: file.name || 'Captura de Pantalla',
          screenshotData: dataUrl,
          sha256,
          exif,
          eventDate: /^\d{4}-\d{2}-\d{2}$/.test(evDate) ? evDate : '',
          x: center.x + offset,
          y: center.y + offset,
          width: 260,
          height: 165
        });
        offset += 35;
      }
      this.toast('Captura añadida al lienzo (doble clic para ampliar)');
    }

    bindGlobalUI() {
      // Close overlays on outside click
      window.addEventListener('click', (e) => {
        if (!e.target.closest('.dropdown-wrap') && !e.target.closest('.context-menu')) {
          this.closeOverlays();
        }
      });

      const SHARED_MODAL_BODY_IDS = [
        'cases-modal-body',
        'ioc-modal-body',
        'csv-modal-body',
        'stix-modal-body',
        'osint-calc-body',
        'crypto-config-body',
        'crypto-tracer-body'
      ];
      const closeModalById = (id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.add('hidden');
        SHARED_MODAL_BODY_IDS.forEach(bid => {
          const b = el.querySelector(`#${bid}`);
          if (b) b.innerHTML = '';
        });
      };

      // Modal close buttons
      document.querySelectorAll('[data-close-modal]').forEach(btn => {
        btn.addEventListener('click', () => {
          closeModalById(btn.getAttribute('data-close-modal'));
        });
      });
      document.querySelectorAll('.modal-backdrop').forEach(bd => {
        bd.addEventListener('click', (e) => {
          if (e.target === bd) closeModalById(bd.id);
        });
      });

      // Topbar project title
      document.getElementById('project-title-input').addEventListener('input', (e) => {
        this.store.graph.projectTitle = e.target.value;
        this.store.scheduleSave();
        this.dashboard?.updateCaseSwitcher();
      });

      // Palette search
      document.getElementById('palette-search').addEventListener('input', (e) => {
        this.renderPalette(e.target.value);
      });

      // Sidebar collapse
      document.getElementById('btn-collapse-left').addEventListener('click', () => {
        const sb = document.getElementById('left-sidebar');
        sb.classList.toggle('collapsed');
        document.getElementById('btn-collapse-left').textContent = sb.classList.contains('collapsed') ? '▶' : '◀';
      });
      document.getElementById('btn-collapse-right').addEventListener('click', () => {
        const sb = document.getElementById('right-sidebar');
        sb.classList.toggle('collapsed');
        document.getElementById('btn-collapse-right').textContent = sb.classList.contains('collapsed') ? '◀' : '▶';
      });

      // Drag & drop from palette or OS files onto canvas stage
      const stage = document.getElementById('canvas-stage');
      const dropOverlay = document.getElementById('drop-overlay');
      stage.addEventListener('dragover', (e) => {
        e.preventDefault();
        if ([...(e.dataTransfer?.types || [])].includes('Files')) {
          dropOverlay.classList.remove('hidden');
        }
      });
      stage.addEventListener('dragleave', (e) => {
        if (!stage.contains(e.relatedTarget)) dropOverlay.classList.add('hidden');
      });
      stage.addEventListener('drop', async (e) => {
        e.preventDefault();
        dropOverlay.classList.add('hidden');
        const pt = this.canvas.screenToWorld(e.clientX, e.clientY);

        const entityType = e.dataTransfer.getData('application/grafos-type');
        if (entityType) {
          this.store.addNode({ type: entityType, x: pt.x, y: pt.y });
          return;
        }

        const files = [...(e.dataTransfer.files || [])];
        if (files.length === 0) return;

        // Check if single .grafos.json project file
        if (files.length === 1 && files[0].name.endsWith('.json')) {
          try {
            const txt = await files[0].text();
            const parsed = JSON.parse(txt);
            const looksLikeProject = parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.edges) &&
              (files[0].name.endsWith('.grafos.json') || confirm('Este JSON parece un proyecto de Grafos. ¿Deseas abrirlo como proyecto? (Cancelar = anexarlo como archivo de datos en el lienzo)'));
            if (looksLikeProject) {
              this.store.loadGraph(parsed);
              this.canvas.fitToView();
              this.toast('Proyecto cargado correctamente');
              return;
            }
          } catch { /* fall through to attach as normal file */ }
        }

        const images = files.filter(f => f.type.startsWith('image/'));
        const otherFiles = files.filter(f => !f.type.startsWith('image/'));
        if (images.length > 0) {
          await this.handleScreenshotFiles(images, pt);
        }
        if (otherFiles.length > 0) {
          await this.handleAttachmentFiles(otherFiles, { x: pt.x + images.length * 35, y: pt.y + images.length * 35 });
        }
      });

      // Clipboard Ctrl+V screenshot paste anywhere (outside text inputs)
      window.addEventListener('paste', async (e) => {
        const items = [...(e.clipboardData?.items || [])];
        const imgItems = items.filter(it => it.type.startsWith('image/'));
        if (imgItems.length === 0) return;

        e.preventDefault();
        const files = imgItems.map(it => it.getAsFile()).filter(Boolean);
        await this.handleScreenshotFiles(files, this.canvas.lastMouseWorld || this.canvas.getStageCenterWorld());
      });

      // Tool buttons
      document.querySelectorAll('[data-tool]').forEach(btn => {
        btn.addEventListener('click', () => this.setTool(btn.getAttribute('data-tool')));
      });
      document.getElementById('btn-cancel-mode').addEventListener('click', () => this.setTool('select'));
      document.getElementById('btn-clear-focus').addEventListener('click', () => {
        this.store.focusNodeIds = null;
        this.store.diffOverlay = null;
        this.store.highlightOverlay = null;
        this.updateAll();
      });

      // File / Project buttons
      document.getElementById('btn-new-graph').addEventListener('click', () => {
        if (this.store.graph.nodes.length > 0 && !confirm('¿Crear un grafo nuevo vacío? Asegúrate de haber exportado si deseas conservar una copia aparte.')) {
          return;
        }
        this.store.loadGraph(window.Grafos.createEmptyGraph());
        this.canvas.setViewport(0, 0, 1);
      });

      const loadDemo = () => {
        this.store.loadGraph(window.Grafos.createDemoGraph());
        setTimeout(() => this.canvas.fitToView(), 30);
        this.toast('Caso Demo OSINT cargado');
      };
      document.getElementById('btn-load-demo').addEventListener('click', loadDemo);
      document.getElementById('btn-empty-demo').addEventListener('click', loadDemo);
      document.getElementById('btn-empty-quick').addEventListener('click', () => {
        const c = this.canvas.getStageCenterWorld();
        this.openQuickCreate(c.x, c.y);
      });

      document.getElementById('btn-open-json').addEventListener('click', () => {
        document.getElementById('file-open-json').click();
      });
      document.getElementById('file-open-json').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          this.store.loadGraph(data);
          setTimeout(() => this.canvas.fitToView(), 30);
          this.toast('Proyecto abierto');
        } catch {
          this.toast('No se pudo leer el archivo .grafos.json');
        }
        e.target.value = '';
      });

      document.getElementById('file-merge-json').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          this.store.mergeGraph(data);
          this.toast('Grafo fusionado en el lienzo actual');
        } catch {
          this.toast('Archivo JSON inválido');
        }
        e.target.value = '';
      });

      // Dropdown positioning helper
      const toggleDropdown = (btnId, menuId) => {
        const btn = document.getElementById(btnId);
        const menu = document.getElementById(menuId);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const wasHidden = menu.classList.contains('hidden');
          this.closeOverlays();
          if (wasHidden) {
            const r = btn.getBoundingClientRect();
            menu.style.left = `${Math.min(r.left, window.innerWidth - 230)}px`;
            menu.style.top = `${r.bottom + 4}px`;
            menu.classList.remove('hidden');
          }
        });
      };
      toggleDropdown('btn-export-menu', 'export-dropdown');
      toggleDropdown('btn-layout-menu', 'layout-dropdown');
      toggleDropdown('btn-layers-menu', 'layers-dropdown');
      toggleDropdown('btn-osint-menu', 'osint-dropdown');

      document.getElementById('btn-layers-menu').addEventListener('click', () => {
        this.modals.renderLayersMenu();
      });

      document.getElementById('btn-cases-modal').addEventListener('click', () => {
        this.modals.openCasesModal('cases');
      });

      document.getElementById('btn-toggle-timeline').addEventListener('click', (e) => {
        const drawer = document.getElementById('timeline-drawer');
        const opening = drawer.classList.contains('hidden');
        drawer.classList.toggle('hidden', !opening);
        e.currentTarget.classList.toggle('active', opening);
        if (opening) this.modals.renderTimelineDrawer();
      });
      document.getElementById('tl-close').addEventListener('click', () => {
        document.getElementById('timeline-drawer').classList.add('hidden');
        document.getElementById('btn-toggle-timeline').classList.remove('active');
      });
      document.getElementById('tl-apply').addEventListener('click', () => {
        this.store.timelineFilter = {
          enabled: true,
          from: document.getElementById('tl-from').value,
          to: document.getElementById('tl-to').value
        };
        this.canvas.render();
        this.modals.renderTimelineDrawer();
      });
      document.getElementById('tl-reset').addEventListener('click', () => {
        document.getElementById('tl-from').value = '';
        document.getElementById('tl-to').value = '';
        this.store.timelineFilter = { enabled: false, from: '', to: '' };
        this.canvas.render();
        this.modals.renderTimelineDrawer();
      });

      document.getElementById('btn-network-mode')?.addEventListener('click', () => {
        this.modals.openCryptoConfigModal();
      });

      document.querySelectorAll('#osint-dropdown button').forEach(b => {
        b.addEventListener('click', () => {
          const k = b.getAttribute('data-osint');
          this.closeOverlays();
          if (k === 'crypto-trace') this.modals.openCryptoTracerModal();
          if (k === 'crypto-config') this.modals.openCryptoConfigModal();
          if (k === 'ioc') this.modals.openIoCModal();
          if (k === 'csv') this.modals.openCsvModal();
          if (k === 'stix') this.modals.openStixModal();
          if (k === 'calc') this.modals.openOsintCalcModal();
        });
      });

      document.getElementById('btn-toggle-redact').addEventListener('click', (e) => {
        this.store.redactMode = !this.store.redactMode;
        e.currentTarget.classList.toggle('active', this.store.redactMode);
        this.canvas.render();
        this.dashboard?.refresh();
        this.toast(this.store.redactMode ? 'Modo Censura ACTIVADO (TLP:RED y sensibles ocultos)' : 'Modo Censura desactivado');
      });

      document.querySelectorAll('#export-dropdown button').forEach(b => {
        b.addEventListener('click', () => {
          const kind = b.getAttribute('data-export');
          this.closeOverlays();
          if (kind === 'html') window.Grafos.Export.exportInteractiveHTML();
          if (kind === 'md') window.Grafos.Export.exportMarkdown();
          if (kind === 'pdf') window.Grafos.Export.exportPrintablePDF();
          if (kind === 'json') window.Grafos.Export.exportJSON();
          if (kind === 'stix') window.Grafos.Export.exportSTIX();
          if (kind === 'graphml') window.Grafos.Export.exportGraphML();
          if (kind === 'edges-csv') window.Grafos.Export.exportEdgesCSV();
          if (kind === 'png') window.Grafos.Export.exportPNG();
          if (kind === 'svg') window.Grafos.Export.exportSVG();
          if (kind === 'geojson') window.Grafos.Export.exportGeoJSON();
          if (kind === 'kml') window.Grafos.Export.exportKML();
          if (kind === 'merge-json') document.getElementById('file-merge-json').click();
        });
      });

      document.querySelectorAll('#layout-dropdown button').forEach(b => {
        b.addEventListener('click', () => {
          const lType = b.getAttribute('data-layout');
          this.closeOverlays();
          window.Grafos.Layouts.applyLayout(lType);
          if (this.store.selection.nodes.size < 2) {
            setTimeout(() => this.canvas.fitToView(), 30);
          }
        });
      });

      // Undo / Redo
      document.getElementById('btn-undo').addEventListener('click', () => this.store.undo());
      document.getElementById('btn-redo').addEventListener('click', () => this.store.redo());

      // Screenshot & Attachment toolbar buttons
      document.getElementById('btn-add-screenshot').addEventListener('click', () => {
        document.getElementById('file-add-screenshot').click();
      });
      document.getElementById('file-add-screenshot').addEventListener('change', async (e) => {
        const files = [...(e.target.files || [])];
        if (files.length) await this.handleScreenshotFiles(files);
        e.target.value = '';
      });
      document.getElementById('btn-add-file').addEventListener('click', () => {
        document.getElementById('file-add-attachment').click();
      });
      document.getElementById('file-add-attachment').addEventListener('change', async (e) => {
        const files = [...(e.target.files || [])];
        if (files.length) await this.handleAttachmentFiles(files);
        e.target.value = '';
      });

      // Grid & Snap
      document.getElementById('btn-toggle-grid').addEventListener('click', (e) => {
        this.store.showGrid = !this.store.showGrid;
        e.currentTarget.classList.toggle('active', this.store.showGrid);
        this.canvas.applyViewportTransform();
      });
      document.getElementById('btn-toggle-snap').addEventListener('click', (e) => {
        this.store.snapToGrid = !this.store.snapToGrid;
        e.currentTarget.classList.toggle('active', this.store.snapToGrid);
        this.toast(this.store.snapToGrid ? 'Ajuste a cuadrícula activado' : 'Ajuste a cuadrícula desactivado');
      });

      // Global search
      const searchIn = document.getElementById('global-search-input');
      const clearSearch = document.getElementById('btn-clear-search');
      searchIn.addEventListener('input', () => {
        this.store.searchQuery = searchIn.value;
        clearSearch.classList.toggle('hidden', !searchIn.value);
        this.canvas.render();
      });
      searchIn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && searchIn.value.trim() && this.dashboard && this.dashboard.activeView !== 'canvas') {
          this.dashboard.switchView('canvas');
        }
      });
      clearSearch.addEventListener('click', () => {
        searchIn.value = '';
        this.store.searchQuery = '';
        clearSearch.classList.add('hidden');
        this.canvas.render();
      });

      // Zoom controls
      document.getElementById('btn-zoom-in').addEventListener('click', () => this.canvas.zoomBy(1.18));
      document.getElementById('btn-zoom-out').addEventListener('click', () => this.canvas.zoomBy(0.84));
      document.getElementById('zoom-readout').addEventListener('click', () => {
        const c = this.canvas.getStageCenterWorld();
        const rect = this.canvas.svg.getBoundingClientRect();
        this.canvas.setViewport(rect.width / 2 - c.x, rect.height / 2 - c.y, 1);
      });
      document.getElementById('btn-fit-view').addEventListener('click', () => this.canvas.fitToView());

      // Quick Create modal events
      document.getElementById('qc-search').addEventListener('input', (e) => {
        this.renderQuickCreateGrid(e.target.value);
      });
      const submitQuickCreate = () => {
        const lbl = document.getElementById('qc-label').value.trim();
        const sub = document.getElementById('qc-subtitle').value.trim();
        const t = this.icons.TYPE_MAP[this.quickCreateSelectedType];
        this.store.addNode({
          type: this.quickCreateSelectedType,
          label: lbl || (t ? t.label : 'Entidad'),
          subtitle: sub,
          x: this.quickCreatePos.x,
          y: this.quickCreatePos.y
        });
        document.getElementById('quick-create-modal').classList.add('hidden');
      };
      document.getElementById('qc-submit').addEventListener('click', submitQuickCreate);
      document.getElementById('qc-label').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitQuickCreate();
      });

      // Icon picker search & custom upload
      document.getElementById('ip-search').addEventListener('input', (e) => {
        this.renderIconPickerGrid(e.target.value);
      });
      document.getElementById('ip-custom-upload').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file || !file.type.startsWith('image/')) return;
        const dataUrl = await readFileAsDataUrl(file);
        const node = this.store.getNode(this.iconPickerTargetNodeId);
        if (node) {
          this.store.pushHistory();
          node.customIcon = dataUrl;
          this.store.scheduleSave();
          this.updateAll();
        }
        document.getElementById('icon-picker-modal').classList.add('hidden');
        e.target.value = '';
      });

      // Lightbox actions
      document.getElementById('lb-download').addEventListener('click', () => {
        if (!this.lightboxContext?.dataUrl) return;
        const a = document.createElement('a');
        a.href = this.lightboxContext.dataUrl;
        a.download = 'captura-evidencia.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      });
      document.getElementById('lb-save-caption').addEventListener('click', () => {
        const cap = document.getElementById('lb-caption').value;
        if (!this.lightboxContext) return;
        this.store.pushHistory();
        if (this.lightboxContext.nodeId) {
          const n = this.store.getNode(this.lightboxContext.nodeId);
          if (n) { n.notes = cap; n.label = cap || n.label; }
        } else if (this.lightboxContext.evidenceRef) {
          const { nodeId, evIdx } = this.lightboxContext.evidenceRef;
          const n = this.store.getNode(nodeId);
          if (n && n.evidences?.[evIdx]) n.evidences[evIdx].caption = cap;
        }
        this.store.scheduleSave();
        this.updateAll();
        this.toast('Pie de captura actualizado');
      });

      // File Viewer modal actions
      document.getElementById('fv-download').addEventListener('click', () => {
        if (this.fileViewerContext?.fileData) {
          this.downloadAttachedFile(this.fileViewerContext.fileData);
        }
      });
      document.getElementById('fv-copy').addEventListener('click', async () => {
        const txt = this.fileViewerContext?.fileData?.textContent;
        if (typeof txt !== 'string') return;
        try {
          await navigator.clipboard.writeText(txt);
          this.toast('Contenido copiado al portapapeles');
        } catch {
          this.toast('No se pudo copiar automáticamente');
        }
      });
      document.getElementById('fv-format-json').addEventListener('click', () => {
        const pre = document.querySelector('#fv-body .file-viewer-pre');
        if (!pre) return;
        try {
          pre.textContent = JSON.stringify(JSON.parse(pre.textContent), null, 2);
          this.toast('JSON formateado');
        } catch {
          this.toast('El archivo no es un JSON válido para formatear');
        }
      });
      document.getElementById('fv-save-notes').addEventListener('click', () => {
        if (!this.fileViewerContext) return;
        const noteText = document.getElementById('fv-notes').value;
        this.store.pushHistory();
        if (this.fileViewerContext.nodeId) {
          const n = this.store.getNode(this.fileViewerContext.nodeId);
          if (n) n.notes = noteText;
        } else if (this.fileViewerContext.attachmentRef) {
          const { nodeId, attIdx } = this.fileViewerContext.attachmentRef;
          const n = this.store.getNode(nodeId);
          if (n && n.attachments?.[attIdx]) n.attachments[attIdx].notes = noteText;
        }
        this.store.scheduleSave();
        this.updateAll();
        this.toast('Nota del archivo guardada');
      });

      // Quick Child Modal submit
      const submitQuickChild = () => {
        const parent = this.store.getNode(this.modals.quickChildParentId);
        if (!parent) return;
        const lbl = document.getElementById('qchild-label').value.trim();
        const edgeLbl = document.getElementById('qchild-edge').value.trim() || 'Relacionado con';
        const typeId = this.modals.quickChildType;
        const t = this.icons.TYPE_MAP[typeId];
        const angle = Math.random() * Math.PI * 2;
        const child = this.store.addNode({
          type: typeId,
          label: lbl || (t ? t.label : 'Entidad'),
          x: parent.x + Math.cos(angle) * 195,
          y: parent.y + Math.sin(angle) * 155
        });
        this.store.addEdge(parent.id, child.id, { label: edgeLbl, color: child.color });
        this.store.selectSingle('nodes', child.id);
        document.getElementById('quick-child-modal').classList.add('hidden');
      };
      document.getElementById('qchild-submit').addEventListener('click', submitQuickChild);
      document.getElementById('qchild-label').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitQuickChild();
      });

      // Help modal & guide tabs
      document.getElementById('btn-help').addEventListener('click', () => {
        document.getElementById('help-modal').classList.remove('hidden');
      });
      document.querySelectorAll('#help-modal [data-help-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-help-tab');
          document.querySelectorAll('#help-modal [data-help-tab]').forEach(b => {
            b.classList.toggle('active', b === btn);
          });
          document.querySelectorAll('#help-modal .help-tab-panel').forEach(p => {
            p.classList.toggle('hidden', p.id !== `help-panel-${target}`);
          });
        });
      });

      // Keyboard shortcuts
      window.addEventListener('keydown', (e) => {
        const hasOpenModal = Boolean(document.querySelector('.modal-backdrop:not(.hidden)'));

        if (e.code === 'Space' && !hasOpenModal && !this.isTypingTarget(e.target)) {
          e.preventDefault();
          this.canvas.spacePressed = true;
          this.canvas.svg.classList.add('space-ready');
          return;
        }

        if (e.key === 'Escape') {
          this.closeOverlays();
          document.querySelectorAll('.modal-backdrop').forEach(m => closeModalById(m.id));
          this.setTool('select');
          return;
        }

        if (hasOpenModal || this.isTypingTarget(e.target)) return;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) this.store.redo(); else this.store.undo();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          this.store.redo();
          return;
        }
        if (e.key === '?') {
          document.getElementById('help-modal').classList.remove('hidden');
          return;
        }

        if (this.dashboard && this.dashboard.activeView !== 'canvas') return;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
          e.preventDefault();
          this.store.duplicateSelection();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
          e.preventDefault();
          this.store.graph.nodes.forEach(n => this.store.selection.nodes.add(n.id));
          this.store.emit('selection');
          return;
        }

        if (e.key === 'Tab' && this.store.selection.nodes.size === 1) {
          e.preventDefault();
          const nid = [...this.store.selection.nodes][0];
          this.modals.openQuickChildModal(nid);
          return;
        }

        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          this.store.deleteSelection();
        } else if (e.key.toLowerCase() === 'v') {
          this.setTool('select');
        } else if (e.key.toLowerCase() === 'l') {
          this.setTool('connect');
        } else if (e.key.toLowerCase() === 'n') {
          this.setTool('note');
        } else if (e.key.toLowerCase() === 'g') {
          this.setTool('group');
        } else if (e.key.toLowerCase() === 'f') {
          this.canvas.fitToView();
        } else if (e.key === '+' || e.key === '=') {
          this.canvas.zoomBy(1.18);
        } else if (e.key === '-') {
          this.canvas.zoomBy(0.84);
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') {
          this.canvas.spacePressed = false;
          this.canvas.svg.classList.remove('space-ready');
        }
      });
    }

    isTypingTarget(el) {
      if (!el) return false;
      const tag = el.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    }
  }

  window.Grafos.UIController = UIController;
})();
