window.Grafos = window.Grafos || {};

(function () {
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class ModalsController {
    constructor(ui) {
      this.ui = ui;
      this.store = window.Grafos.Store;
      this.canvas = ui.canvas;
      this.quickChildParentId = null;
      this.quickChildType = 'phone_num';
    }

    // 1. Layers & Conditional Visual Rules Popover
    renderLayersMenu() {
      const menu = document.getElementById('layers-dropdown');
      if (!menu) return;
      const L = this.store.layers;
      const defs = [
        ['groups', 'Marcos de Grupo'],
        ['notes', 'Notas Adhesivas'],
        ['screenshots', 'Capturas en Lienzo'],
        ['files', 'Archivos Anexados'],
        ['social', 'Perfiles y Redes Sociales'],
        ['infra', 'Infraestructura y Red'],
        ['people', 'Personas e Identidades'],
        ['other', 'Otras Entidades'],
        ['hr'],
        ['highlightHighRisk', 'Regla: Resaltar Riesgo ≥ 80%'],
        ['showDatesAndAdmiralty', 'Mostrar Fechas y Escala OTAN']
      ];

      menu.innerHTML = '';
      defs.forEach(item => {
        if (item[0] === 'hr') {
          menu.appendChild(document.createElement('hr'));
          return;
        }
        const [key, label] = item;
        const row = document.createElement('label');
        row.className = 'layer-check-row';
        row.innerHTML = `<input type="checkbox" ${L[key] !== false ? 'checked' : ''}> <span>${esc(label)}</span>`;
        row.querySelector('input').addEventListener('change', (e) => {
          L[key] = e.target.checked;
          this.canvas.render();
        });
        menu.appendChild(row);
      });
    }

    // 2. Timeline Drawer
    renderTimelineDrawer() {
      const drawer = document.getElementById('timeline-drawer');
      if (!drawer || drawer.classList.contains('hidden')) return;

      const g = this.store.graph;
      const events = [];
      g.nodes.forEach(n => {
        if (n.eventDate) {
          events.push({
            date: n.eventDate,
            kind: 'Entidad',
            title: n.label,
            sub: n.subtitle || n.type,
            color: n.color || '#38bdf8',
            nodeId: n.id
          });
        }
      });
      g.edges.forEach(e => {
        if (e.eventDate) {
          const s = this.store.getNode(e.source);
          const t = this.store.getNode(e.target);
          events.push({
            date: e.eventDate,
            kind: 'Conexión',
            title: `${s?.label || '?'} → ${t?.label || '?'}`,
            sub: e.label || '',
            color: e.color || '#94a3b8',
            edgeId: e.id,
            nodeId: e.source
          });
        }
      });

      events.sort((a, b) => a.date.localeCompare(b.date));
      document.getElementById('tl-count').textContent = `${events.length} eventos con fecha`;

      const track = document.getElementById('timeline-track');
      if (events.length === 0) {
        track.innerHTML = `<div style="color:var(--text-muted);font-size:12px;padding:6px 4px;">
          Aún no hay fechas registradas. Selecciona cualquier nodo o conexión y añade una <strong>Fecha de Evento</strong> en el Inspector (o importa una foto con datos EXIF).
        </div>`;
        return;
      }

      const tf = this.store.timelineFilter;
      track.innerHTML = '';
      events.forEach(ev => {
        const dShort = ev.date.slice(0, 10);
        const inRange = !tf.enabled || ((!tf.from || dShort >= tf.from) && (!tf.to || dShort <= tf.to));
        const card = document.createElement('div');
        card.className = 'tl-event-card';
        card.style.borderLeftColor = ev.color;
        if (!inRange) card.style.opacity = '0.35';
        card.innerHTML = `
          <div class="tl-event-date">${esc(ev.date.replace('T', ' '))}</div>
          <div class="tl-event-title" title="${esc(ev.title)}">${esc(ev.title)}</div>
          <div class="tl-event-kind">${esc(ev.kind)}${ev.sub ? ' · ' + esc(ev.sub) : ''}</div>
        `;
        card.addEventListener('click', () => {
          if (ev.edgeId) {
            this.store.selectSingle('edges', ev.edgeId);
          }
          if (ev.nodeId) {
            if (!ev.edgeId) this.store.selectSingle('nodes', ev.nodeId);
            this.canvas.centerOnNode(ev.nodeId);
          }
        });
        track.appendChild(card);
      });
    }

    // 3. Cases, Snapshots & Templates (Modal + Dashboard View)
    mountCasesInto(body, { activeTab = 'cases', onSwitchToCanvas = null } = {}) {
      const Cases = window.Grafos.Cases;
      Cases.loadMeta();
      if (this.store.loadedCaseId) Cases.syncCurrentCaseTitle(this.store.graph.projectTitle);

      const renderTab = (tab) => {
        const activeList = Cases.getActiveCases();
        const tabsHtml = `
          <div class="tabs-bar">
            <button class="tab-btn ${tab === 'cases' ? 'active' : ''}" data-ctab="cases">Mis Casos (${activeList.length})</button>
            <button class="tab-btn ${tab === 'snapshots' ? 'active' : ''}" data-ctab="snapshots">Snapshots del Caso (${(this.store.graph.snapshots || []).length})</button>
            <button class="tab-btn ${tab === 'templates' ? 'active' : ''}" data-ctab="templates">Plantillas de Investigación</button>
          </div>
        `;

        if (tab === 'cases') {
          const activeId = this.store.loadedCaseId;
          const rows = activeList.map(c => `
            <div class="attachment-item" style="cursor:default;${c.id === activeId ? 'border-color:var(--accent)' : ''}">
              <div class="attachment-main">
                <span class="file-ext-pill">${c.id === activeId ? 'ACTIVO' : 'CASO'}</span>
                <div class="attachment-meta">
                  <div class="attachment-name">${esc(c.title)}</div>
                  <div class="attachment-size">Actualizado: ${new Date(c.updatedAt).toLocaleString()}</div>
                </div>
              </div>
              <div class="attachment-btns">
                ${c.id !== activeId ? `<button class="tb-btn btn-sm tb-btn-primary case-open" data-cid="${c.id}">Abrir</button>` : ''}
                <button class="tb-btn btn-sm case-dup" data-cid="${c.id}">Duplicar</button>
                <button class="tb-btn btn-sm tb-btn-danger case-del" data-cid="${c.id}" title="Mover a Papelera">Papelera</button>
              </div>
            </div>
          `).join('');

          body.innerHTML = `${tabsHtml}
            <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
              <input id="new-case-title" type="text" class="field-input" style="flex:1;min-width:220px;" placeholder="Nombre del nuevo caso / investigación...">
              <button id="btn-create-new-case" class="tb-btn tb-btn-primary">+ Crear Caso</button>
              ${activeId ? '<button id="btn-dup-current-case" class="tb-btn">Duplicar Caso Actual</button>' : ''}
            </div>
            <div class="attachment-list">${rows || '<span class="field-label">No hay casos activos. Crea uno nuevo arriba.</span>'}</div>
          `;

          body.querySelector('#btn-create-new-case').addEventListener('click', async () => {
            const title = body.querySelector('#new-case-title').value.trim() || 'Nueva Investigación';
            await Cases.createCase(title);
            this.ui.updateAll();
            this.canvas.setViewport(0, 0, 1);
            renderTab('cases');
            this.ui.toast(`Caso creado: ${title}`);
          });
          body.querySelector('#btn-dup-current-case')?.addEventListener('click', async () => {
            const title = `${this.store.graph.projectTitle} (Copia)`;
            await Cases.createCase(title, this.store.graph);
            this.ui.updateAll();
            renderTab('cases');
            this.ui.toast('Caso duplicado');
          });
          body.querySelectorAll('.case-open').forEach(b => b.addEventListener('click', async () => {
            await Cases.switchCase(b.getAttribute('data-cid'));
            this.ui.updateAll();
            if (onSwitchToCanvas) onSwitchToCanvas();
            else renderTab('cases');
            this.ui.toast('Caso abierto');
          }));
          body.querySelectorAll('.case-dup').forEach(b => b.addEventListener('click', async () => {
            await Cases.duplicateCase(b.getAttribute('data-cid'), { open: false });
            this.ui.updateAll();
            renderTab('cases');
            this.ui.toast('Caso duplicado');
          }));
          body.querySelectorAll('.case-del').forEach(b => b.addEventListener('click', async () => {
            await Cases.trashCase(b.getAttribute('data-cid'));
            this.ui.updateAll();
            renderTab('cases');
            this.ui.toast('Caso movido a la Papelera');
          }));
        } else if (tab === 'snapshots') {
          const snaps = this.store.graph.snapshots || [];
          const rows = snaps.map((s, idx) => `
            <div class="attachment-item" style="cursor:default">
              <div class="attachment-main">
                <span class="file-ext-pill">v${snaps.length - idx}</span>
                <div class="attachment-meta">
                  <div class="attachment-name">${esc(s.name)}</div>
                  <div class="attachment-size">${new Date(s.createdAt).toLocaleString()} · ${s.data.nodes?.length || 0} nodos</div>
                </div>
              </div>
              <div class="attachment-btns">
                <button class="tb-btn btn-sm tb-btn-primary snap-restore" data-sidx="${idx}">Restaurar</button>
                <button class="tb-btn btn-sm tb-btn-danger snap-del" data-sidx="${idx}">&times;</button>
              </div>
            </div>
          `).join('');

          body.innerHTML = `${tabsHtml}
            <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
              <input id="new-snap-name" type="text" class="field-input" style="flex:1;min-width:220px;" placeholder="Ej: Antes de fusionar alias / Entrega 1...">
              <button id="btn-save-snap" class="tb-btn tb-btn-primary">+ Guardar Snapshot</button>
            </div>
            <div class="attachment-list">${rows || '<span class="field-label">No hay snapshots guardados en este caso.</span>'}</div>
          `;

          body.querySelector('#btn-save-snap').addEventListener('click', () => {
            const name = body.querySelector('#new-snap-name').value.trim() || `Snapshot ${(snaps.length + 1)}`;
            const snapCopy = window.Grafos.deepClone({
              projectTitle: this.store.graph.projectTitle,
              nodes: this.store.graph.nodes,
              edges: this.store.graph.edges,
              notes: this.store.graph.notes,
              groups: this.store.graph.groups,
              tasks: this.store.graph.tasks
            });
            this.store.graph.snapshots = this.store.graph.snapshots || [];
            this.store.graph.snapshots.unshift({
              id: window.Grafos.uid('snap'),
              name,
              createdAt: new Date().toISOString(),
              data: snapCopy
            });
            this.store.scheduleSave();
            renderTab('snapshots');
            this.ui.toast('Snapshot guardado');
          });
          body.querySelectorAll('.snap-restore').forEach(b => b.addEventListener('click', () => {
            const idx = Number(b.getAttribute('data-sidx'));
            const s = this.store.graph.snapshots[idx];
            if (!s) return;
            const currentSnaps = this.store.graph.snapshots;
            this.store.loadGraph({ ...s.data, snapshots: currentSnaps }, true);
            if (onSwitchToCanvas) onSwitchToCanvas();
            this.ui.toast(`Restaurado: ${s.name}`);
          }));
          body.querySelectorAll('.snap-del').forEach(b => b.addEventListener('click', () => {
            const idx = Number(b.getAttribute('data-sidx'));
            this.store.graph.snapshots.splice(idx, 1);
            this.store.scheduleSave();
            renderTab('snapshots');
          }));
        } else {
          const builtins = window.Grafos.BUILTIN_TEMPLATES;
          const customs = Cases.getCustomTemplates();
          const bHtml = builtins.map(t => `
            <div class="attachment-item" style="cursor:default">
              <div class="attachment-main">
                <span class="file-ext-pill">BASE</span>
                <div class="attachment-meta">
                  <div class="attachment-name">${esc(t.name)}</div>
                  <div class="attachment-size">${esc(t.description)}</div>
                </div>
              </div>
              <button class="tb-btn btn-sm tb-btn-primary tpl-use-builtin" data-tid="${t.id}">Usar</button>
            </div>
          `).join('');

          const cHtml = customs.map(t => `
            <div class="attachment-item" style="cursor:default">
              <div class="attachment-main">
                <span class="file-ext-pill">MIA</span>
                <div class="attachment-meta">
                  <div class="attachment-name">${esc(t.name)}</div>
                  <div class="attachment-size">${t.graph.nodes?.length || 0} nodos · ${new Date(t.createdAt).toLocaleDateString()}</div>
                </div>
              </div>
              <div class="attachment-btns">
                <button class="tb-btn btn-sm tb-btn-primary tpl-use-custom" data-tid="${t.id}">Usar</button>
                <button class="tb-btn btn-sm tb-btn-danger tpl-del-custom" data-tid="${t.id}">&times;</button>
              </div>
            </div>
          `).join('');

          body.innerHTML = `${tabsHtml}
            <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
              <input id="custom-tpl-name" type="text" class="field-input" style="flex:1;min-width:220px;" placeholder="Nombre para guardar el grafo actual como plantilla...">
              <button id="btn-save-custom-tpl" class="tb-btn tb-btn-primary">+ Guardar Actual como Plantilla</button>
            </div>
            <div class="insp-card-title" style="margin-bottom:6px;">Plantillas Predefinidas</div>
            <div class="attachment-list" style="margin-bottom:12px;">${bHtml}</div>
            <div class="insp-card-title" style="margin-bottom:6px;">Mis Plantillas (${customs.length})</div>
            <div class="attachment-list">${cHtml || '<span class="field-label">Aún no has guardado plantillas propias.</span>'}</div>
          `;

          body.querySelector('#btn-save-custom-tpl').addEventListener('click', () => {
            const name = body.querySelector('#custom-tpl-name').value.trim() || this.store.graph.projectTitle;
            Cases.saveCustomTemplate(name, this.store.graph);
            renderTab('templates');
            this.ui.toast('Plantilla guardada');
          });
          body.querySelectorAll('.tpl-use-builtin').forEach(b => b.addEventListener('click', async () => {
            const tpl = builtins.find(x => x.id === b.getAttribute('data-tid'));
            if (!tpl) return;
            await Cases.createCase(tpl.name, tpl.build());
            this.ui.updateAll();
            if (onSwitchToCanvas) onSwitchToCanvas();
            this.ui.toast(`Caso creado desde plantilla: ${tpl.name}`);
          }));
          body.querySelectorAll('.tpl-use-custom').forEach(b => b.addEventListener('click', async () => {
            const tpl = customs.find(x => x.id === b.getAttribute('data-tid'));
            if (!tpl) return;
            await Cases.createCase(tpl.name, tpl.graph);
            this.ui.updateAll();
            if (onSwitchToCanvas) onSwitchToCanvas();
            this.ui.toast(`Caso creado desde plantilla: ${tpl.name}`);
          }));
          body.querySelectorAll('.tpl-del-custom').forEach(b => b.addEventListener('click', () => {
            Cases.deleteCustomTemplate(b.getAttribute('data-tid'));
            renderTab('templates');
          }));
        }

        body.querySelectorAll('[data-ctab]').forEach(btn => {
          btn.addEventListener('click', () => renderTab(btn.getAttribute('data-ctab')));
        });
      };

      renderTab(activeTab);
    }

    openCasesModal(activeTab = 'cases') {
      const modal = document.getElementById('cases-modal');
      const body = document.getElementById('cases-modal-body');
      this.mountCasesInto(body, {
        activeTab,
        onSwitchToCanvas: () => {
          modal.classList.add('hidden');
          body.innerHTML = '';
          this.ui.dashboard?.switchView('canvas', { fit: true });
        }
      });
      modal.classList.remove('hidden');
    }

    // 4. Offline IoC Extractor
    mountIoCInto(body, { onDone = null } = {}) {

      // Gather text files already attached in the graph so user can extract from them with 1 click
      const textFiles = [];
      this.store.graph.nodes.forEach(n => {
        if (n.fileData && typeof n.fileData.textContent === 'string') {
          textFiles.push({ label: `${n.label} (nodo)`, text: n.fileData.textContent, sourceNodeId: n.id });
        }
        (n.attachments || []).forEach(a => {
          if (typeof a.textContent === 'string') {
            textFiles.push({ label: `${a.name} (en ${n.label})`, text: a.textContent, sourceNodeId: n.id });
          }
        });
      });

      const fileOpts = textFiles.map((f, i) => `<option value="${i}">${esc(f.label)}</option>`).join('');
      let detected = [];
      let sourceNodeId = null;

      body.innerHTML = `
        <div style="display:flex;gap:8px;margin-bottom:8px;align-items:center;flex-wrap:wrap;">
          ${textFiles.length ? `<select id="ioc-src-file" class="field-select" style="flex:1"><option value="">— O cargar desde archivo ya anexado —</option>${fileOpts}</select>` : ''}
          <label class="tb-btn" style="cursor:pointer;">Cargar archivo (.txt/.log/.json...)<input id="ioc-upload" type="file" hidden></label>
        </div>
        <textarea id="ioc-text" class="field-textarea" style="min-height:130px" placeholder="Pega aquí logs, correos, volcados JSON, reportes HTML o texto para extraer IPs, dominios, URLs, correos, hashes, teléfonos, wallets y @usuarios..."></textarea>
        <div style="display:flex;gap:8px;margin:10px 0;align-items:center;">
          <button id="ioc-analyze" class="tb-btn tb-btn-primary">Analizar y Extraer IoCs</button>
          <span id="ioc-summary" class="lb-meta"></span>
        </div>
        <div id="ioc-defang-notice" class="crypto-hint-box hidden" style="margin-bottom:8px;"></div>
        <div id="ioc-results" class="attachment-list" style="max-height:230px;overflow-y:auto;"></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
          <button id="ioc-import" class="tb-btn tb-btn-primary" disabled>Crear Nodos Seleccionados</button>
        </div>
      `;

      body.querySelector('#ioc-src-file')?.addEventListener('change', (e) => {
        const idx = e.target.value;
        if (idx === '') return;
        const tf = textFiles[Number(idx)];
        body.querySelector('#ioc-text').value = tf.text;
        sourceNodeId = tf.sourceNodeId;
      });
      body.querySelector('#ioc-upload').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        body.querySelector('#ioc-text').value = await f.text();
        sourceNodeId = null;
      });

      body.querySelector('#ioc-analyze').addEventListener('click', () => {
        const txt = body.querySelector('#ioc-text').value;
        detected = window.Grafos.OsintTools.extractIoCs(txt);
        const defangedCount = detected.filter(d => d && d.wasDefanged).length;
        const noticeEl = body.querySelector('#ioc-defang-notice');
        if (noticeEl) {
          if (defangedCount > 0) {
            noticeEl.textContent = `Se ${defangedCount === 1 ? 'restauró' : 'restauraron'} automáticamente ${defangedCount} IoC(s) ofuscado(s) (hxxp://, [.], [@]).`;
            noticeEl.classList.remove('hidden');
          } else {
            noticeEl.textContent = '';
            noticeEl.classList.add('hidden');
          }
        }
        body.querySelector('#ioc-summary').textContent = `${detected.length} indicadores encontrados`;
        const resEl = body.querySelector('#ioc-results');
        if (!detected.length) {
          resEl.innerHTML = '<span class="field-label">No se detectaron indicadores reconocibles.</span>';
          body.querySelector('#ioc-import').disabled = true;
          return;
        }
        resEl.innerHTML = detected.map((d, i) => `
          <label class="attachment-item" style="cursor:pointer;">
            <div class="attachment-main">
              <input type="checkbox" class="ioc-chk" data-idx="${i}" checked>
              <span class="file-ext-pill">${esc(d.labelType)}</span>
              ${d.wasDefanged ? '<span class="file-ext-pill" style="background:var(--accent-yellow);color:var(--text-ink);">REFANG</span>' : ''}
              <span class="attachment-name">${esc(d.value)}</span>
            </div>
          </label>
        `).join('');
        body.querySelector('#ioc-import').disabled = false;
      });

      body.querySelector('#ioc-import').addEventListener('click', () => {
        const chosen = [...body.querySelectorAll('.ioc-chk:checked')].map(c => detected[Number(c.getAttribute('data-idx'))]);
        if (!chosen.length) return;
        const center = sourceNodeId && this.store.getNode(sourceNodeId)
          ? { x: this.store.getNode(sourceNodeId).x, y: this.store.getNode(sourceNodeId).y }
          : this.canvas.getStageCenterWorld();

        const createdIds = [];
        chosen.forEach((item, idx) => {
          const existing = this.store.graph.nodes.find(n => (n.label || '').toLowerCase() === item.value.toLowerCase());
          let targetNode = existing;
          if (!targetNode) {
            const angle = (idx / Math.max(1, chosen.length)) * Math.PI * 2;
            const rad = 180 + Math.floor(idx / 10) * 90;
            targetNode = this.store.addNode({
              type: item.type,
              label: item.value,
              subtitle: `Extraído (${item.labelType})`,
              x: center.x + Math.cos(angle) * rad,
              y: center.y + Math.sin(angle) * rad
            });
          }
          createdIds.push(targetNode.id);
          if (sourceNodeId && sourceNodeId !== targetNode.id) {
            this.store.addEdge(sourceNodeId, targetNode.id, { label: 'Contiene IoC', style: 'dashed' });
          }
        });
        this.ui.toast(`Importados ${chosen.length} IoCs al grafo`);
        if (onDone) onDone();
      });
    }

    openIoCModal() {
      const modal = document.getElementById('ioc-modal');
      const body = document.getElementById('ioc-modal-body');
      this.mountIoCInto(body, {
        onDone: () => {
          modal.classList.add('hidden');
          body.innerHTML = '';
          this.canvas.fitToView();
        }
      });
      modal.classList.remove('hidden');
    }

    // 5. CSV / TSV Relations Importer
    mountCsvInto(body, { onDone = null } = {}) {
      let parsedRows = [];

      body.innerHTML = `
        <div style="display:flex;gap:8px;margin-bottom:8px;align-items:center;flex-wrap:wrap;">
          <label class="tb-btn" style="cursor:pointer;">Cargar archivo CSV / TSV<input id="csv-upload" type="file" accept=".csv,.tsv,.txt" hidden></label>
          <label class="layer-check-row"><input id="csv-has-header" type="checkbox" checked> Primera fila es cabecera</label>
        </div>
        <textarea id="csv-text" class="field-textarea" style="min-height:110px" placeholder="Ejemplo:\norigen,relacion,destino,tipo_origen,tipo_destino\nJuan Perez,Usa teléfono,+34 600111222,person,phone_num\nJuan Perez,Administra,acme.com,person,domain"></textarea>
        <div style="display:flex;gap:8px;margin:10px 0;align-items:center;">
          <button id="csv-preview-btn" class="tb-btn tb-btn-primary">Previsualizar Columnas</button>
          <span id="csv-info" class="lb-meta"></span>
        </div>
        <div id="csv-map-area"></div>
      `;

      body.querySelector('#csv-upload').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        body.querySelector('#csv-text').value = await f.text();
      });

      body.querySelector('#csv-preview-btn').addEventListener('click', () => {
        const txt = body.querySelector('#csv-text').value;
        parsedRows = window.Grafos.OsintTools.parseDelimited(txt);
        const hasHeader = body.querySelector('#csv-has-header').checked;
        if (parsedRows.length < (hasHeader ? 2 : 1)) {
          body.querySelector('#csv-info').textContent = 'Necesitas al menos una fila de datos.';
          return;
        }
        const headers = hasHeader ? parsedRows[0] : parsedRows[0].map((_, i) => `Columna ${i + 1}`);
        const dataRows = hasHeader ? parsedRows.slice(1) : parsedRows;
        body.querySelector('#csv-info').textContent = `${dataRows.length} relaciones detectadas`;

        const optHtml = (defIdx) => headers.map((h, i) => `<option value="${i}" ${i === defIdx ? 'selected' : ''}>${esc(h)}</option>`).join('');
        const mapArea = body.querySelector('#csv-map-area');
        mapArea.innerHTML = `
          <div class="field-row-2" style="margin-bottom:10px;">
            <div><label class="field-label">Columna Origen</label><select id="csv-col-src" class="field-select">${optHtml(0)}</select></div>
            <div><label class="field-label">Columna Relación</label><select id="csv-col-rel" class="field-select"><option value="-1">(Sin etiqueta)</option>${optHtml(Math.min(1, headers.length - 1))}</select></div>
            <div><label class="field-label">Columna Destino</label><select id="csv-col-dst" class="field-select">${optHtml(Math.min(2, headers.length - 1))}</select></div>
            <div><label class="field-label">Tipo Origen / Destino (opcional)</label>
              <div style="display:flex;gap:4px;">
                <select id="csv-col-st" class="field-select"><option value="-1">Auto/Genérico</option>${optHtml(3)}</select>
                <select id="csv-col-dt" class="field-select"><option value="-1">Auto/Genérico</option>${optHtml(4)}</select>
              </div>
            </div>
          </div>
          <button id="csv-import-go" class="tb-btn tb-btn-primary">Importar ${dataRows.length} Relaciones al Grafo</button>
        `;

        mapArea.querySelector('#csv-import-go').addEventListener('click', () => {
          const iSrc = Number(mapArea.querySelector('#csv-col-src').value);
          const iRel = Number(mapArea.querySelector('#csv-col-rel').value);
          const iDst = Number(mapArea.querySelector('#csv-col-dst').value);
          const iSt = Number(mapArea.querySelector('#csv-col-st').value);
          const iDt = Number(mapArea.querySelector('#csv-col-dt').value);
          const center = this.canvas.getStageCenterWorld();
          const TYPES = window.Grafos.Icons.TYPE_MAP;

          const getOrCreate = (label, typeHint, idx) => {
            const clean = String(label || '').trim();
            if (!clean) return null;
            const found = this.store.graph.nodes.find(n => (n.label || '').toLowerCase() === clean.toLowerCase());
            if (found) return found;
            const chosenType = TYPES[typeHint] ? typeHint : 'custom_node';
            const angle = (idx * 0.65);
            const r = 120 + (idx * 18);
            return this.store.addNode({
              type: chosenType,
              label: clean,
              x: center.x + Math.cos(angle) * r,
              y: center.y + Math.sin(angle) * r
            });
          };

          let count = 0;
          dataRows.forEach((row, idx) => {
            const sNode = getOrCreate(row[iSrc], iSt >= 0 ? row[iSt] : '', idx * 2);
            const dNode = getOrCreate(row[iDst], iDt >= 0 ? row[iDt] : '', idx * 2 + 1);
            if (sNode && dNode && sNode.id !== dNode.id) {
              const relLbl = iRel >= 0 ? (row[iRel] || 'Conectado a') : 'Conectado a';
              this.store.addEdge(sNode.id, dNode.id, { label: relLbl });
              count++;
            }
          });
          if (onDone) onDone();
          this.ui.toast(`Importadas ${count} conexiones desde CSV`);
        });
      });
    }

    openCsvModal() {
      const modal = document.getElementById('csv-modal');
      const body = document.getElementById('csv-modal-body');
      this.mountCsvInto(body, {
        onDone: () => {
          modal.classList.add('hidden');
          body.innerHTML = '';
          this.canvas.fitToView();
        }
      });
      modal.classList.remove('hidden');
    }

    // 5b. STIX 2.1 Bundle Importer
    mountStixInto(body, { onDone = null } = {}) {
      const Tools = window.Grafos.OsintTools;
      const TYPES = window.Grafos.Icons?.TYPE_MAP || {};
      let parsedNodes = [];
      let parsedEdges = [];

      body.innerHTML = `
        <div style="display:flex;gap:8px;margin-bottom:8px;align-items:center;flex-wrap:wrap;">
          <label class="tb-btn" style="cursor:pointer;">Cargar archivo (.json / .stix)<input id="stix-upload" type="file" accept=".json,.stix,application/json" hidden></label>
          <span class="field-label" style="margin:0;">Importa objetos STIX 2.1 (SDOs, SCOs y <code>relationship</code>) 100% offline.</span>
        </div>
        <textarea id="stix-text" class="field-textarea" style="min-height:130px" placeholder='Pega aquí un Bundle STIX 2.1 JSON ({"type": "bundle", "objects": [...]})...'></textarea>
        <div style="display:flex;gap:8px;margin:10px 0;align-items:center;flex-wrap:wrap;">
          <button type="button" id="stix-analyze" class="tb-btn tb-btn-primary">Analizar Bundle STIX 2.1</button>
          <span id="stix-summary" class="lb-meta"></span>
        </div>
        <div id="stix-notice" class="crypto-hint-box hidden" style="margin-bottom:8px;"></div>
        <div id="stix-preview"></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
          <button type="button" id="stix-import" class="tb-btn tb-btn-primary" disabled>Importar al Grafo</button>
        </div>
      `;

      const noticeEl = body.querySelector('#stix-notice');
      const summaryEl = body.querySelector('#stix-summary');
      const previewEl = body.querySelector('#stix-preview');
      const importBtn = body.querySelector('#stix-import');

      const showNotice = (msg, isError = false) => {
        if (!msg) {
          noticeEl.textContent = '';
          noticeEl.style.borderColor = '';
          noticeEl.style.color = '';
          noticeEl.classList.add('hidden');
          return;
        }
        noticeEl.textContent = msg;
        noticeEl.style.borderColor = isError ? 'var(--danger)' : '';
        noticeEl.style.color = isError ? '#fda4af' : '';
        noticeEl.classList.remove('hidden');
      };

      const updateImportBtn = () => {
        const checkedCount = body.querySelectorAll('.stix-node-chk:checked').length;
        importBtn.disabled = checkedCount === 0;
        importBtn.textContent = checkedCount > 0 ? `Importar al Grafo (${checkedCount})` : 'Importar al Grafo';
      };

      body.querySelector('#stix-upload').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        body.querySelector('#stix-text').value = await f.text();
        e.target.value = '';
      });

      body.querySelector('#stix-analyze').addEventListener('click', () => {
        showNotice('');
        const raw = body.querySelector('#stix-text').value.trim();
        if (!raw) {
          previewEl.innerHTML = '';
          summaryEl.textContent = '';
          importBtn.disabled = true;
          showNotice('Pega o carga un Bundle STIX 2.1 en formato JSON.', true);
          return;
        }
        if (!Tools || typeof Tools.parseStixBundle !== 'function') {
          showNotice('El analizador STIX 2.1 (OsintTools.parseStixBundle) no está disponible.', true);
          importBtn.disabled = true;
          return;
        }

        let jsonObj = null;
        try {
          jsonObj = JSON.parse(raw);
        } catch {
          previewEl.innerHTML = '';
          summaryEl.textContent = '';
          importBtn.disabled = true;
          showNotice('El texto introducido no es un JSON válido.', true);
          return;
        }

        let parsed = null;
        try {
          parsed = Tools.parseStixBundle(raw);
          const gotNodes = Array.isArray(parsed?.nodes) ? parsed.nodes : (Array.isArray(parsed?.entities) ? parsed.entities : []);
          if (!gotNodes.length && jsonObj && Array.isArray(jsonObj.objects) && jsonObj.objects.length > 0) {
            parsed = Tools.parseStixBundle(jsonObj);
          }
        } catch (err) {
          try {
            parsed = Tools.parseStixBundle(jsonObj);
          } catch (err2) {
            previewEl.innerHTML = '';
            summaryEl.textContent = '';
            importBtn.disabled = true;
            showNotice(err2?.message || err?.message || 'Error al analizar el Bundle STIX 2.1.', true);
            return;
          }
        }

        parsedNodes = Array.isArray(parsed?.nodes) ? parsed.nodes : (Array.isArray(parsed?.entities) ? parsed.entities : []);
        parsedEdges = Array.isArray(parsed?.relationships)
          ? parsed.relationships
          : (Array.isArray(parsed?.edges) ? parsed.edges : []);

        summaryEl.textContent = `${parsedNodes.length} entidades · ${parsedEdges.length} relaciones`;

        if (!parsedNodes.length) {
          previewEl.innerHTML = '<div class="dash-empty-inline">No se detectaron objetos STIX importables en el bundle.</div>';
          importBtn.disabled = true;
          importBtn.textContent = 'Importar al Grafo';
          return;
        }

        const existingLabels = new Set(
          (this.store.graph.nodes || []).map(n => String(n.label || '').trim().toLowerCase()).filter(Boolean)
        );

        const rowsHtml = parsedNodes.map((n, idx) => {
          const gType = TYPES[n.type] ? n.type : (TYPES.ioc ? 'ioc' : 'custom_node');
          const typeLabel = TYPES[gType]?.label || n.stixType || gType;
          const lbl = String(n.label || n.name || n.value || n.stixId || n.id || '').trim();
          const exists = lbl && existingLabels.has(lbl.toLowerCase());
          const tlp = String(n.tlp || 'CLEAR').toUpperCase();
          const tlpCls = tlp === 'RED' ? 'tlp-red' : (tlp === 'AMBER' ? 'tlp-amber' : (tlp === 'GREEN' ? 'tlp-green' : 'tlp-clear'));
          return `
            <tr>
              <td><input type="checkbox" class="stix-node-chk" data-idx="${idx}" checked></td>
              <td><span class="file-ext-pill">${esc(typeLabel)}</span></td>
              <td>
                <strong>${esc(lbl)}</strong>
                ${exists ? '<span class="file-ext-pill" style="margin-left:4px;">En grafo</span>' : ''}
              </td>
              <td style="color:var(--text-muted);font-size:11px;">${esc(n.subtitle || n.stixType || '—')}</td>
              <td><span class="tlp-pill ${tlpCls}">${esc(tlp)}</span></td>
            </tr>
          `;
        }).join('');

        previewEl.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="file-ext-pill">${parsedNodes.length} entidades</span>
              <span class="file-ext-pill" style="background:var(--accent-yellow);color:var(--text-ink);">${parsedEdges.length} relaciones STIX</span>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" id="stix-sel-all" class="tb-btn btn-sm">Marcar Todos</button>
              <button type="button" id="stix-sel-none" class="tb-btn btn-sm">Limpiar</button>
            </div>
          </div>
          <div class="crypto-tx-scroll" style="max-height:250px;">
            <table class="crypto-tx-table">
              <thead>
                <tr>
                  <th style="width:28px;"><input id="stix-chk-all" type="checkbox" checked></th>
                  <th>Tipo</th>
                  <th>Etiqueta / Indicador</th>
                  <th>STIX / Detalle</th>
                  <th>TLP</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        `;

        const chkAll = previewEl.querySelector('#stix-chk-all');
        const syncMaster = () => {
          const all = [...previewEl.querySelectorAll('.stix-node-chk')];
          const checked = all.filter(c => c.checked);
          if (chkAll) chkAll.checked = all.length > 0 && checked.length === all.length;
          updateImportBtn();
        };

        chkAll?.addEventListener('change', (e) => {
          previewEl.querySelectorAll('.stix-node-chk').forEach(c => { c.checked = e.target.checked; });
          updateImportBtn();
        });
        previewEl.querySelector('#stix-sel-all')?.addEventListener('click', () => {
          previewEl.querySelectorAll('.stix-node-chk').forEach(c => { c.checked = true; });
          syncMaster();
        });
        previewEl.querySelector('#stix-sel-none')?.addEventListener('click', () => {
          previewEl.querySelectorAll('.stix-node-chk').forEach(c => { c.checked = false; });
          syncMaster();
        });
        previewEl.querySelectorAll('.stix-node-chk').forEach(c => c.addEventListener('change', syncMaster));

        updateImportBtn();
      });

      importBtn.addEventListener('click', () => {
        const chosen = [...body.querySelectorAll('.stix-node-chk:checked')]
          .map(c => parsedNodes[Number(c.getAttribute('data-idx'))])
          .filter(Boolean);
        if (!chosen.length) return;

        const center = this.canvas ? this.canvas.getStageCenterWorld() : { x: 0, y: 0 };
        const labelToNode = new Map();
        (this.store.graph.nodes || []).forEach(n => {
          const k = String(n.label || '').trim().toLowerCase();
          if (k && !labelToNode.has(k)) labelToNode.set(k, n);
        });

        const stixIdToGraphId = new Map();
        let createdNodes = 0;
        let createdEdges = 0;

        chosen.forEach((item) => {
          const label = String(item.label || item.name || item.value || item.stixId || item.id || '').trim();
          if (!label) return;
          const lower = label.toLowerCase();
          let targetNode = labelToNode.get(lower);

          if (!targetNode) {
            const angle = (createdNodes / Math.max(1, chosen.length)) * Math.PI * 2;
            const rad = 170 + Math.floor(createdNodes / 10) * 90;
            const validType = TYPES[item.type] ? item.type : (TYPES.ioc ? 'ioc' : 'custom_node');
            targetNode = this.store.addNode({
              type: validType,
              label,
              subtitle: item.subtitle || item.stixType || '',
              x: chosen.length === 1 ? center.x : center.x + Math.cos(angle) * rad,
              y: chosen.length === 1 ? center.y : center.y + Math.sin(angle) * rad,
              tlp: item.tlp || 'CLEAR',
              risk: Number.isFinite(Number(item.risk)) ? Number(item.risk) : 0,
              eventDate: item.eventDate || '',
              notes: item.notes || item.description || '',
              properties: Array.isArray(item.properties) ? item.properties : []
            });
            labelToNode.set(lower, targetNode);
            createdNodes++;
          }

          if (item.stixId) stixIdToGraphId.set(item.stixId, targetNode.id);
          if (item.id) stixIdToGraphId.set(item.id, targetNode.id);
        });

        parsedEdges.forEach((rel) => {
          if (!rel) return;
          const srcRef = rel.sourceStixId || rel.source || rel.source_ref || rel.from;
          const dstRef = rel.targetStixId || rel.target || rel.target_ref || rel.to;
          const srcId = stixIdToGraphId.get(srcRef);
          const dstId = stixIdToGraphId.get(dstRef);
          if (!srcId || !dstId || srcId === dstId) return;

          const relLabel = String(rel.label || rel.relationship_type || 'Relacionado con').trim() || 'Relacionado con';
          const dup = (this.store.graph.edges || []).some(
            e => e.source === srcId && e.target === dstId && (e.label || '') === relLabel
          );
          if (!dup) {
            const edge = this.store.addEdge(srcId, dstId, {
              label: relLabel,
              notes: rel.notes || rel.description || '',
              eventDate: rel.eventDate || ''
            });
            if (edge) createdEdges++;
          }
        });

        this.ui?.toast?.(`STIX 2.1 importado: +${createdNodes} nodos, +${createdEdges} relaciones`);
        onDone?.();
      });
    }

    openStixModal() {
      let modal = document.getElementById('stix-modal');
      let body = document.getElementById('stix-modal-body');
      if (!modal || !body) {
        modal = document.createElement('div');
        modal.id = 'stix-modal';
        modal.className = 'modal-backdrop hidden';
        modal.innerHTML = `
          <div class="modal-card modal-lg">
            <div class="modal-header">
              <h3>Importador STIX 2.1 Bundle</h3>
              <button type="button" class="modal-close" data-close-modal="stix-modal">&times;</button>
            </div>
            <div class="modal-body" id="stix-modal-body"></div>
          </div>
        `;
        document.body.appendChild(modal);
        body = modal.querySelector('#stix-modal-body');
        const close = () => {
          modal.classList.add('hidden');
          body.innerHTML = '';
        };
        modal.querySelector('[data-close-modal="stix-modal"]')?.addEventListener('click', close);
        modal.addEventListener('click', (e) => {
          if (e.target === modal) close();
        });
      }
      this.mountStixInto(body, {
        onDone: () => {
          modal.classList.add('hidden');
          body.innerHTML = '';
          this.canvas?.fitToView?.();
        }
      });
      modal.classList.remove('hidden');
    }

    // 6. OSINT Math Kit
    mountOsintCalcInto(body) {
      const Tools = window.Grafos.OsintTools;

      body.innerHTML = `
        <div class="help-grid">
          <div class="insp-card">
            <div class="insp-card-title">Discord Snowflake ID → Fecha</div>
            <div style="display:flex;gap:6px;">
              <input id="calc-sf-in" type="text" class="field-input" placeholder="Ej: 294810293847102938">
              <button id="calc-sf-btn" class="tb-btn btn-sm tb-btn-primary">Calcular</button>
            </div>
            <div id="calc-sf-out" class="field-label" style="font-family:monospace;white-space:pre-wrap"></div>
          </div>

          <div class="insp-card">
            <div class="insp-card-title">Calculadora IPv4 / CIDR</div>
            <div style="display:flex;gap:6px;">
              <input id="calc-cidr-in" type="text" class="field-input" placeholder="Ej: 198.51.100.0/24">
              <button id="calc-cidr-btn" class="tb-btn btn-sm tb-btn-primary">Calcular</button>
            </div>
            <div id="calc-cidr-out" class="field-label" style="font-family:monospace;white-space:pre-wrap"></div>
          </div>

          <div class="insp-card">
            <div class="insp-card-title">UNIX Timestamp ↔ Fecha</div>
            <div style="display:flex;gap:6px;">
              <input id="calc-ts-in" type="text" class="field-input" placeholder="Ej: 1735689600 o 2026-01-01">
              <button id="calc-ts-btn" class="tb-btn btn-sm tb-btn-primary">Convertir</button>
            </div>
            <div id="calc-ts-out" class="field-label" style="font-family:monospace;white-space:pre-wrap"></div>
          </div>

          <div class="insp-card">
            <div class="insp-card-title">Coordenadas GPS (Decimal ↔ DMS)</div>
            <div style="display:flex;gap:6px;">
              <input id="calc-gps-in" type="text" class="field-input" placeholder="Ej: 40.4168, -3.7038">
              <button id="calc-gps-btn" class="tb-btn btn-sm tb-btn-primary">Convertir</button>
            </div>
            <div id="calc-gps-out" class="field-label" style="font-family:monospace;white-space:pre-wrap"></div>
          </div>
        </div>

        <div class="insp-card" style="margin-top:12px;">
          <div class="insp-card-title">Codificador / Decodificador y Hash SHA-256</div>
          <textarea id="calc-txt-in" class="field-textarea" placeholder="Texto, Base64, Hex o cadena para calcular SHA-256..."></textarea>
          <div class="btn-row">
            <button class="tb-btn btn-sm" data-codec="b64_enc">Base64 Codificar</button>
            <button class="tb-btn btn-sm" data-codec="b64_dec">Base64 Decodificar</button>
            <button class="tb-btn btn-sm" data-codec="hex_enc">Hex Codificar</button>
            <button class="tb-btn btn-sm" data-codec="hex_dec">Hex Decodificar</button>
            <button class="tb-btn btn-sm" data-codec="url_enc">URL Encode</button>
            <button class="tb-btn btn-sm" data-codec="url_dec">URL Decode</button>
            <button id="calc-sha-btn" class="tb-btn btn-sm tb-btn-primary">SHA-256</button>
          </div>
          <textarea id="calc-txt-out" class="field-textarea" readonly placeholder="Resultado..."></textarea>
        </div>
      `;

      body.querySelector('#calc-sf-btn').onclick = () => {
        const res = Tools.decodeDiscordSnowflake(body.querySelector('#calc-sf-in').value);
        body.querySelector('#calc-sf-out').textContent = res
          ? `UTC:   ${res.iso}\nLocal: ${res.local}\nUnix:  ${res.unixSec} | Worker:${res.workerId} PID:${res.processId}`
          : 'ID Snowflake inválido (debe tener 15-22 dígitos).';
      };
      body.querySelector('#calc-cidr-btn').onclick = () => {
        const res = Tools.calcCidr(body.querySelector('#calc-cidr-in').value);
        body.querySelector('#calc-cidr-out').textContent = res
          ? `Red:       ${res.network}\nBroadcast: ${res.broadcast}\nMáscara:   ${res.mask}\nRango:     ${res.firstHost} - ${res.lastHost}\nHosts útiles: ${res.usableHosts}`
          : 'Formato CIDR inválido (ej: 192.168.1.0/24).';
      };
      body.querySelector('#calc-ts-btn').onclick = () => {
        const res = Tools.convertTimestamp(body.querySelector('#calc-ts-in').value);
        body.querySelector('#calc-ts-out').textContent = res
          ? `ISO UTC:  ${res.iso}\nLocal:    ${res.local}\nUnix (s): ${res.unixSec} | (ms): ${res.unixMs}`
          : 'Timestamp o fecha inválida.';
      };
      body.querySelector('#calc-gps-btn').onclick = () => {
        const res = Tools.parseCoordsPair(body.querySelector('#calc-gps-in').value);
        body.querySelector('#calc-gps-out').textContent = res
          ? `Decimal: ${res.lat}, ${res.lon}\nDMS:     ${res.dms}`
          : 'Formato no reconocido.';
      };
      body.querySelectorAll('[data-codec]').forEach(btn => {
        btn.onclick = () => {
          try {
            body.querySelector('#calc-txt-out').value = Tools.encodeDecode(btn.getAttribute('data-codec'), body.querySelector('#calc-txt-in').value);
          } catch {
            body.querySelector('#calc-txt-out').value = 'Error al decodificar la entrada.';
          }
        };
      });
      body.querySelector('#calc-sha-btn').onclick = async () => {
        const bytes = new TextEncoder().encode(body.querySelector('#calc-txt-in').value);
        body.querySelector('#calc-txt-out').value = await Tools.computeSha256FromBuffer(bytes.buffer);
      };
    }

    openOsintCalcModal() {
      const modal = document.getElementById('osint-calc-modal');
      const body = document.getElementById('osint-calc-body');
      this.mountOsintCalcInto(body);
      modal.classList.remove('hidden');
    }

    // 7. Quick Child Modal (Tab on selected node)
    openQuickChildModal(parentNodeId) {
      const parent = this.store.getNode(parentNodeId);
      if (!parent) return;
      this.quickChildParentId = parentNodeId;
      const modal = document.getElementById('quick-child-modal');
      document.getElementById('qchild-title').textContent = `Añadir hijo conectado a "${parent.label}"`;
      document.getElementById('qchild-label').value = '';
      document.getElementById('qchild-edge').value = 'Relacionado con';

      const quickTypes = ['person', 'phone_num', 'email', 'social_telegram', 'social_whatsapp', 'social_instagram', 'domain', 'ipv4', 'location', 'organization', 'crypto_wallet', 'url'];
      const grid = document.getElementById('qchild-type-grid');
      grid.innerHTML = '';
      quickTypes.forEach(tid => {
        const t = window.Grafos.Icons.TYPE_MAP[tid];
        if (!t) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `qc-type-btn ${this.quickChildType === tid ? 'selected' : ''}`;
        btn.innerHTML = `${window.Grafos.Icons.renderHtmlIcon(tid, 14, t.color)} <span>${esc(t.label)}</span>`;
        btn.onclick = () => {
          this.quickChildType = tid;
          grid.querySelectorAll('.qc-type-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
        };
        grid.appendChild(btn);
      });

      modal.classList.remove('hidden');
      setTimeout(() => document.getElementById('qchild-label').focus(), 20);
    }

    // 8. Crypto API Settings & Online Mode
    async mountCryptoConfigInto(body, { onSaved = null, onCancel = null, showCancel = false } = {}) {
      const Net = window.Grafos.Net || window.Grafos.Crypto;
      if (!Net) return;
      const s = Net.loadSettings();
      const hasProxy = await Net.detectProxy(true);
      const cacheStats = this.store.getOsintCacheStats ? await this.store.getOsintCacheStats() : { count: 0 };

      let activeTab = 'net';
      body.innerHTML = `
        <div class="tabs-bar">
          <button type="button" class="tab-btn active" data-cfgtab="net">Red y OPSEC</button>
          <button type="button" class="tab-btn" data-cfgtab="crypto">APIs Cripto</button>
          <button type="button" class="tab-btn" data-cfgtab="osint">APIs OSINT &amp; Threat</button>
          <button type="button" class="tab-btn" data-cfgtab="cache">Caché Local (${cacheStats.count})</button>
        </div>

        <div id="cfg-pane-net">
          <div class="insp-card" style="margin-bottom:10px;">
            <div class="insp-card-title">
              <span>Estado de Red y Proxy Anti-SSRF</span>
              <span class="file-ext-pill">${hasProxy ? 'PROXY LOCAL PYTHON ACTIVO' : 'MODO NAVEGADOR DIRECTO'}</span>
            </div>
            <label class="layer-check-row" style="font-weight:700;">
              <input id="ccfg-online" type="checkbox" ${s.onlineMode ? 'checked' : ''}>
              <span>Activar Modo Online (permitir consultas OSINT y Blockchain)</span>
            </label>
            <label class="layer-check-row" style="margin-top:4px;">
              <input id="ccfg-passive" type="checkbox" ${s.passiveOnly !== false ? 'checked' : ''}>
              <span>OPSEC: Solo fuentes pasivas de terceros (bloquea conexiones directas al objetivo)</span>
            </label>
            <div class="field-label" style="margin-top:6px;">
              ${hasProxy
                ? 'Las peticiones pasan por <code>launch.py</code> (<code>/api/proxy</code> con protección anti-SSRF y sin CORS). Puedes añadir <code>--proxy http://...</code> al iniciar <code>launch.py</code> para enrutar tráfico por Tor/VPN.'
                : 'Ejecuta <code>python3 launch.py</code> para habilitar el proxy local anti-CORS y acceder a endpoints sin cabeceras CORS (RDAP, crt.sh, Reddit, etc.).'}
            </div>
          </div>
        </div>

        <div id="cfg-pane-crypto" class="hidden">
          <div class="insp-card" style="margin-bottom:10px;">
            <div class="insp-card-title">Claves API Blockchain (opcionales)</div>
            <div class="field-label" style="margin-bottom:4px;color:var(--accent-yellow);">
              Nota BSC: Etherscan V2 gratuito no cubre BNB Smart Chain (chainid 56). Para historial completo en BSC usa una key gratuita de <strong>Moralis</strong>, <strong>NodeReal</strong> o <strong>Alchemy</strong>; sin key se usa <strong>JSON-RPC público</strong> o CSV.
            </div>
            <div>
              <label class="field-label">Etherscan API Key (V2: ETH, Polygon, Arbitrum, Optimism, Base...)</label>
              <input id="ccfg-escan-key" type="password" class="field-input" value="${esc(s.etherscanKey)}" placeholder="Pega tu API key de Etherscan..." autocomplete="off">
            </div>
            <div class="field-row-2">
              <div>
                <label class="field-label">Moralis API Key (Gratis BSC + EVM)</label>
                <input id="ccfg-moralis-key" type="password" class="field-input" value="${esc(s.moralisKey || '')}" placeholder="X-API-Key de Moralis..." autocomplete="off">
              </div>
              <div>
                <label class="field-label">NodeReal / BSCTrace Key (Gratis BSC)</label>
                <input id="ccfg-nodereal-key" type="password" class="field-input" value="${esc(s.noderealKey || '')}" placeholder="API Key NodeReal..." autocomplete="off">
              </div>
            </div>
            <div class="field-row-2">
              <div>
                <label class="field-label">Alchemy API Key (Gratis BSC + EVM)</label>
                <input id="ccfg-alchemy-key" type="password" class="field-input" value="${esc(s.alchemyKey || '')}" placeholder="API Key Alchemy..." autocomplete="off">
              </div>
              <div>
                <label class="field-label">BscScan Key (si tienes plan pago V2)</label>
                <input id="ccfg-bscan-key" type="password" class="field-input" value="${esc(s.bscscanKey)}" placeholder="Opcional..." autocomplete="off">
              </div>
            </div>
            <div>
              <label class="field-label">Estrategia de Proveedor EVM</label>
              <select id="ccfg-provider" class="field-select">
                <option value="auto" ${s.preferredProvider === 'auto' ? 'selected' : ''}>Automático (Keys configuradas → Blockscout/Routescan → RPC público)</option>
                <option value="etherscan_v2" ${s.preferredProvider === 'etherscan_v2' ? 'selected' : ''}>Solo Etherscan API V2</option>
                <option value="moralis" ${s.preferredProvider === 'moralis' ? 'selected' : ''}>Moralis Web3 API (requiere key gratuita)</option>
                <option value="nodereal" ${s.preferredProvider === 'nodereal' ? 'selected' : ''}>NodeReal / BSCTrace (requiere key gratuita)</option>
                <option value="alchemy" ${s.preferredProvider === 'alchemy' ? 'selected' : ''}>Alchemy Asset Transfers (requiere key gratuita)</option>
                <option value="blockscout" ${s.preferredProvider === 'blockscout' ? 'selected' : ''}>Blockscout V2 (sin key, ETH/L2)</option>
                <option value="routescan" ${s.preferredProvider === 'routescan' ? 'selected' : ''}>Routescan (sin key, ETH/L2)</option>
                <option value="rpc" ${s.preferredProvider === 'rpc' ? 'selected' : ''}>JSON-RPC Público (sin key, balance + logs recientes)</option>
              </select>
            </div>
          </div>
        </div>

        <div id="cfg-pane-osint" class="hidden">
          <div class="insp-card" style="margin-bottom:10px;">
            <div class="insp-card-title">Claves API OSINT &amp; Threat Intel (todas opcionales)</div>
            <div class="field-label">Sin claves ya funcionan DoH, RDAP, crt.sh, ipwho.is, Shodan InternetDB, Onionoo, Wayback, CIRCL CVE, OpenPGP, GitHub, Bluesky, Mastodon, Reddit, Gravatar, Nominatim y OpenSky.</div>
            <div class="field-row-2">
              <div>
                <label class="field-label">VirusTotal API Key (x-apikey)</label>
                <input id="ccfg-vt-key" type="password" class="field-input" value="${esc(s.virustotalKey || '')}" placeholder="Opcional (4 req/min gratis)..." autocomplete="off">
              </div>
              <div>
                <label class="field-label">AbuseIPDB API Key</label>
                <input id="ccfg-abuse-key" type="password" class="field-input" value="${esc(s.abuseipdbKey || '')}" placeholder="Opcional (1000 req/día)..." autocomplete="off">
              </div>
            </div>
            <div class="field-row-2">
              <div>
                <label class="field-label">URLScan.io API Key</label>
                <input id="ccfg-urlscan-key" type="password" class="field-input" value="${esc(s.urlscanKey || '')}" placeholder="Opcional (capturas web)..." autocomplete="off">
              </div>
              <div>
                <label class="field-label">Have I Been Pwned (HIBP Key)</label>
                <input id="ccfg-hibp-key" type="password" class="field-input" value="${esc(s.hibpKey || '')}" placeholder="Opcional (brechas email)..." autocomplete="off">
              </div>
            </div>
            <div class="field-row-2">
              <div>
                <label class="field-label">IPinfo.io Token</label>
                <input id="ccfg-ipinfo-key" type="password" class="field-input" value="${esc(s.ipinfoKey || '')}" placeholder="Opcional (50k req/mes)..." autocomplete="off">
              </div>
              <div>
                <label class="field-label">Abuse.ch Auth-Key (ThreatFox)</label>
                <input id="ccfg-abusech-key" type="password" class="field-input" value="${esc(s.abusechKey || '')}" placeholder="Opcional..." autocomplete="off">
              </div>
            </div>
          </div>
        </div>

        <div id="cfg-pane-cache" class="hidden">
          <div class="insp-card" style="margin-bottom:10px;">
            <div class="insp-card-title">Caché Local OSINT (IndexedDB: osint_cache)</div>
            <div class="field-label">Las respuestas consultadas se guardan localmente para ahorrar cuota y poder re-analizar resultados offline.</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;">
              <span id="ccfg-cache-count" class="file-ext-pill">${cacheStats.count} entradas en caché</span>
              <button id="ccfg-clear-cache" type="button" class="tb-btn tb-btn-danger">Vaciar Caché OSINT</button>
            </div>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
          <label class="layer-check-row">
            <input id="ccfg-show-keys" type="checkbox">
            <span>Mostrar claves en texto claro</span>
          </label>
          <span class="field-label" style="margin:0;">Claves guardadas solo en <code>localStorage</code> (no se exportan).</span>
        </div>

        <div style="display:flex;justify-content:space-between;gap:8px;">
          <button id="ccfg-clear" class="tb-btn tb-btn-danger">Borrar Claves</button>
          <div style="display:flex;gap:8px;">
            ${showCancel ? '<button id="ccfg-cancel" class="tb-btn">Cancelar</button>' : ''}
            <button id="ccfg-save" class="tb-btn tb-btn-primary">Guardar Configuración</button>
          </div>
        </div>
      `;

      body.querySelector('#ccfg-cancel')?.addEventListener('click', () => {
        if (onCancel) onCancel();
      });

      body.querySelectorAll('[data-cfgtab]').forEach(btn => {
        btn.addEventListener('click', () => {
          activeTab = btn.getAttribute('data-cfgtab');
          body.querySelectorAll('[data-cfgtab]').forEach(b => b.classList.toggle('active', b === btn));
          ['net', 'crypto', 'osint', 'cache'].forEach(k => {
            body.querySelector(`#cfg-pane-${k}`).classList.toggle('hidden', k !== activeTab);
          });
        });
      });

      const keyIds = ['#ccfg-escan-key', '#ccfg-bscan-key', '#ccfg-moralis-key', '#ccfg-nodereal-key', '#ccfg-alchemy-key', '#ccfg-vt-key', '#ccfg-abuse-key', '#ccfg-urlscan-key', '#ccfg-hibp-key', '#ccfg-ipinfo-key', '#ccfg-abusech-key'];
      body.querySelector('#ccfg-show-keys').addEventListener('change', (e) => {
        const t = e.target.checked ? 'text' : 'password';
        keyIds.forEach(sel => { const el = body.querySelector(sel); if (el) el.type = t; });
      });
      body.querySelector('#ccfg-clear').addEventListener('click', () => {
        keyIds.forEach(sel => { const el = body.querySelector(sel); if (el) el.value = ''; });
      });
      body.querySelector('#ccfg-clear-cache')?.addEventListener('click', async () => {
        if (this.store.clearOsintCache) await this.store.clearOsintCache();
        body.querySelector('#ccfg-cache-count').textContent = '0 entradas en caché';
        body.querySelector('[data-cfgtab="cache"]').textContent = 'Caché Local (0)';
        this.ui.toast('Caché OSINT vaciada');
      });
      body.querySelector('#ccfg-save').addEventListener('click', () => {
        const next = Net.saveSettings({
          onlineMode: body.querySelector('#ccfg-online').checked,
          passiveOnly: body.querySelector('#ccfg-passive').checked,
          etherscanKey: body.querySelector('#ccfg-escan-key').value,
          bscscanKey: body.querySelector('#ccfg-bscan-key').value,
          moralisKey: body.querySelector('#ccfg-moralis-key').value,
          noderealKey: body.querySelector('#ccfg-nodereal-key').value,
          alchemyKey: body.querySelector('#ccfg-alchemy-key').value,
          preferredProvider: body.querySelector('#ccfg-provider').value,
          virustotalKey: body.querySelector('#ccfg-vt-key').value,
          abuseipdbKey: body.querySelector('#ccfg-abuse-key').value,
          urlscanKey: body.querySelector('#ccfg-urlscan-key').value,
          hibpKey: body.querySelector('#ccfg-hibp-key').value,
          ipinfoKey: body.querySelector('#ccfg-ipinfo-key').value,
          abusechKey: body.querySelector('#ccfg-abusech-key').value
        });
        this.ui.updateNetworkBadge();
        this.ui.toast(next.onlineMode ? 'Modo Online activado y configuración guardada' : 'Modo Offline activado');
        if (typeof onSaved === 'function') onSaved(next);
      });
    }

    async openCryptoConfigModal(onSaved = null) {
      const modal = document.getElementById('crypto-config-modal');
      const body = document.getElementById('crypto-config-body');
      await this.mountCryptoConfigInto(body, {
        showCancel: true,
        onCancel: () => {
          modal.classList.add('hidden');
          body.innerHTML = '';
        },
        onSaved: (next) => {
          modal.classList.add('hidden');
          body.innerHTML = '';
          if (typeof onSaved === 'function') onSaved(next);
        }
      });
      modal.classList.remove('hidden');
    }

    // 9. Crypto Wallet & TX Tracer
    mountCryptoTracerInto(body, { nodeId = null, initialAddress = '', initialNetwork = '', initialFilterDir = 'all', initialAfterDate = '', initialTab = 'txs', onMaterialized = null } = {}) {
      const Crypto = window.Grafos.Crypto;
      if (!Crypto) return;

      const node = nodeId ? this.store.getNode(nodeId) : null;
      const cd = node ? Crypto.ensureCryptoData(node) : null;
      const startAddr = (initialAddress || (node ? Crypto.getNodeAddress(node) : '')).trim();
      const detectedStart = Crypto.detectCryptoString(startAddr);
      const startNet = initialNetwork || cd?.network || detectedStart?.defaultNetwork || 'eth';

      const chainOpts = Object.values(Crypto.CHAINS).map(c =>
        `<option value="${c.id}" ${c.id === startNet ? 'selected' : ''}>${esc(c.name)} (${esc(c.symbol)})</option>`
      ).join('');

      body.innerHTML = `
        <div class="crypto-tracer-bar">
          <div style="flex:2;min-width:240px;">
            <label class="field-label">Dirección de Wallet o TX Hash</label>
            <input id="ct-address" type="text" class="field-input" value="${esc(startAddr)}" placeholder="0x... (ETH/BSC/EVM), bc1.../1.../3... (BTC) o TX Hash">
          </div>
          <div style="min-width:165px;">
            <label class="field-label">Red / Blockchain</label>
            <select id="ct-network" class="field-select">${chainOpts}</select>
          </div>
          <div style="width:95px;">
            <label class="field-label">Límite TXs</label>
            <select id="ct-limit" class="field-select">
              <option value="25">25 TXs</option>
              <option value="50" selected>50 TXs</option>
              <option value="100">100 TXs</option>
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;">
            <label class="layer-check-row"><input id="ct-tokens" type="checkbox" checked> <span>Tokens ERC/BEP-20</span></label>
            <label class="layer-check-row"><input id="ct-internal" type="checkbox" checked> <span>TXs Internas</span></label>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="ct-fetch" class="tb-btn tb-btn-primary">Consultar Blockchain</button>
            <label class="tb-btn" style="cursor:pointer;" title="Importar CSV descargado desde BscScan o Etherscan (100% offline)">
              Importar CSV
              <input id="ct-csv-upload" type="file" accept=".csv,.tsv,.txt" hidden>
            </label>
            <button id="ct-cfg-btn" class="tb-btn" title="Configurar APIs y Modo Online">APIs</button>
          </div>
        </div>
        <div id="ct-status"></div>
        <div id="ct-workspace"></div>
      `;

      const addrIn = body.querySelector('#ct-address');
      const netSel = body.querySelector('#ct-network');
      const statusEl = body.querySelector('#ct-status');
      const workEl = body.querySelector('#ct-workspace');

      let currentResult = null;
      let currentTxDetail = null;
      let selectedTxIds = new Set();

      // Auto-select network when user pastes a BTC address
      addrIn.addEventListener('input', () => {
        const det = Crypto.detectCryptoString(addrIn.value);
        if (det?.family === 'btc') netSel.value = 'btc';
        else if (det?.family === 'evm' && netSel.value === 'btc') netSel.value = 'eth';
      });

      const renderWalletResult = (res) => {
        currentResult = res;
        currentTxDetail = null;
        const txs = res.txs || [];
        const holdings = res.holdings || [];
        const analysis = Crypto.analyzeWalletTxs(res.address, txs);
        if (selectedTxIds.size === 0) {
          txs.filter(t => !t.isSpam).slice(0, 25).forEach(t => selectedTxIds.add(t.id));
        }

        const assets = [...new Set(txs.filter(t => !t.isSpam).map(t => t.asset).filter(Boolean))];
        const assetOpts = assets.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
        const totalUsdStr = res.totalPortfolioUsd > 0 ? Crypto.formatUsd(res.totalPortfolioUsd) : '';
        const nativeUsdStr = res.nativeUsdValue > 0 ? Crypto.formatUsd(res.nativeUsdValue) : '';
        let activeSubTab = initialTab || 'txs';
        let chipMode = 'usd'; // 'usd' | 'count'

        const saveNodeCache = (targetNode) => {
          const targetCd = Crypto.ensureCryptoData(targetNode);
          const chain = Crypto.CHAINS[res.network] || Crypto.CHAINS.eth;
          targetCd.network = res.network;
          targetCd.address = res.address;
          targetCd.balance = res.balanceFormatted;
          targetCd.nativeUsdValue = res.nativeUsdValue || 0;
          targetCd.tokensUsdValue = res.tokensUsdValue || 0;
          targetCd.totalPortfolioUsd = res.totalPortfolioUsd || 0;
          targetCd.isContract = res.isContract;
          targetCd.contractName = res.contractName;
          if (!targetCd.entityTag && res.entityTag) targetCd.entityTag = res.entityTag;
          targetCd.txCount = txs.length;
          targetCd.firstSeen = analysis.firstSeen;
          targetCd.lastSeen = analysis.lastSeen;
          targetCd.providerUsed = res.providerUsed;
          targetCd.lastFetchedAt = new Date().toISOString();
          targetCd.cachedHoldings = holdings.slice(0, 60);
          targetCd.cachedTxs = txs.slice(0, 100);
          if (res.gasFunder) targetCd.gasFunder = res.gasFunder;
          if (!targetNode.eventDate && analysis.lastSeen) targetNode.eventDate = analysis.lastSeen;
          const usdBadge = res.totalPortfolioUsd > 0 ? ` (~${Crypto.formatUsd(res.totalPortfolioUsd)})` : '';
          if (!targetNode.subtitle || targetNode.subtitle.startsWith(chain.shortName) || targetNode.subtitle === 'BTC Wallet') {
            targetNode.subtitle = `${chain.shortName} · ${res.balanceFormatted}${usdBadge}`;
          }
        };

        const renderSummaryAndTabs = () => {
          const nonSpamHoldings = holdings.filter(h => !h.possibleSpam);
          workEl.innerHTML = `
            <div class="crypto-stat-grid" style="margin-bottom:8px;">
              <div class="crypto-stat-box"><div class="k">Balance Nativo</div><div class="v">${esc(res.balanceFormatted || '0')}${nativeUsdStr ? ` <span style="color:#34d399;font-size:10.5px;">(${esc(nativeUsdStr)})</span>` : ''}</div></div>
              <div class="crypto-stat-box"><div class="k">Portafolio Total (USD)</div><div class="v" style="color:#34d399;">${esc(totalUsdStr || '—')}</div></div>
              <div class="crypto-stat-box"><div class="k">Token Holdings</div><div class="v">${nonSpamHoldings.length} tokens${holdings.length > nonSpamHoldings.length ? ` (+${holdings.length - nonSpamHoldings.length} spam)` : ''}</div></div>
              <div class="crypto-stat-box"><div class="k">TXs Cargadas</div><div class="v">${txs.length}${analysis.spamCount ? ` (${analysis.spamCount} spam)` : ''}</div></div>
              <div class="crypto-stat-box"><div class="k">Tipo / Proveedor</div><div class="v">${res.isContract ? esc(res.contractName || 'Contrato') : 'EOA'} · ${esc(res.providerUsed || 'Caché')}</div></div>
            </div>

            ${analysis.hints.length ? `<div class="crypto-hint-box"><strong>Indicios clave:</strong> ${esc(analysis.hints.join(' · '))}</div>` : ''}

            <div class="tabs-bar" style="margin-bottom:8px;padding-bottom:6px;">
              <button type="button" class="tab-btn ${activeSubTab === 'txs' ? 'active' : ''}" data-cttab="txs">Transacciones y Trazado (${txs.length})</button>
              <button type="button" class="tab-btn ${activeSubTab === 'holdings' ? 'active' : ''}" data-cttab="holdings">Token Holdings (${holdings.length})</button>
              <button type="button" class="tab-btn ${activeSubTab === 'intel' ? 'active' : ''}" data-cttab="intel">Inteligencia y Patrones</button>
            </div>

            <div id="ct-tab-txs" class="${activeSubTab === 'txs' ? '' : 'hidden'}"></div>
            <div id="ct-tab-holdings" class="${activeSubTab === 'holdings' ? '' : 'hidden'}"></div>
            <div id="ct-tab-intel" class="${activeSubTab === 'intel' ? '' : 'hidden'}"></div>
          `;

          workEl.querySelectorAll('[data-cttab]').forEach(btn => {
            btn.addEventListener('click', () => {
              activeSubTab = btn.getAttribute('data-cttab');
              workEl.querySelectorAll('[data-cttab]').forEach(b => b.classList.toggle('active', b === btn));
              ['txs', 'holdings', 'intel'].forEach(k => {
                workEl.querySelector(`#ct-tab-${k}`).classList.toggle('hidden', k !== activeSubTab);
              });
            });
          });

          renderTxsTab();
          renderHoldingsTab();
          renderIntelTab();
        };

        const renderTxsTab = () => {
          const pane = workEl.querySelector('#ct-tab-txs');
          const sortedChips = [...analysis.counterparties].sort((a, b) =>
            chipMode === 'usd'
              ? (b.totalUsdVolume - a.totalUsdVolume) || (b.txCount - a.txCount)
              : (b.txCount - a.txCount) || (b.totalUsdVolume - a.totalUsdVolume)
          ).slice(0, 8);

          const chipsHtml = sortedChips.map(cp => {
            const inGraph = Crypto.findExistingWalletNode(this.store, cp.address, node?.id) ? '★ ' : '';
            const entBadge = cp.entity ? ` [${cp.entity.name.split(':')[0]}]` : '';
            const usdPart = cp.totalUsdVolume > 0 ? ` · ${Crypto.formatUsd(cp.totalUsdVolume)}` : '';
            return `<button type="button" class="crypto-cp-chip" data-cp="${esc(cp.address)}" title="Clic para filtrar por ${esc(cp.address)}">
              ${inGraph}${esc(Crypto.shortHash(cp.address))}${esc(entBadge)} (${cp.txCount} TXs${esc(usdPart)})
            </button>`;
          }).join('');

          pane.innerHTML = `
            <div class="crypto-presets-row">
              <button type="button" id="ct-pre-top10" class="tb-btn btn-sm tb-btn-primary">Top 10 más grandes (USD)</button>
              <button type="button" id="ct-pre-rel" class="tb-btn btn-sm">Solo relevantes (≥ $5 · sin spam)</button>
              <button type="button" id="ct-pre-entities" class="tb-btn btn-sm">Solo Exchanges / Bridges</button>
              <button type="button" id="ct-pre-reset" class="tb-btn btn-sm">Reset Filtros</button>
            </div>

            ${chipsHtml ? `
              <div style="margin-bottom:6px;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:3px;">
                  <span class="field-label" style="margin:0;">Principales contrapartes (clic para filtrar):</span>
                  <button type="button" id="ct-chip-mode" class="tb-btn btn-sm" style="height:22px;font-size:10.5px;">Orden chips: ${chipMode === 'usd' ? 'Volumen USD' : 'N.º TXs'}</button>
                </div>
                <div class="crypto-cp-list">${chipsHtml}</div>
              </div>
            ` : ''}

            <div class="crypto-filter-row">
              <input id="ct-filter-q" type="text" class="field-input" style="flex:1;min-width:150px;" placeholder="Filtrar dirección, entidad, hash, método...">
              <select id="ct-filter-dir" class="field-select" style="width:130px;">
                <option value="all" ${initialFilterDir === 'all' ? 'selected' : ''}>Todas (IN + OUT)</option>
                <option value="in" ${initialFilterDir === 'in' ? 'selected' : ''}>Entrantes (IN)</option>
                <option value="out" ${initialFilterDir === 'out' ? 'selected' : ''}>Salientes (OUT)</option>
              </select>
              <select id="ct-filter-asset" class="field-select" style="width:105px;">
                <option value="all">Activos</option>
                ${assetOpts}
              </select>
              <select id="ct-sort-by" class="field-select" style="width:140px;">
                <option value="date">Orden: Recientes</option>
                <option value="usd">Orden: Mayor USD</option>
                <option value="amount">Orden: Mayor Monto</option>
              </select>
              <input id="ct-filter-min" type="number" step="any" min="0" class="field-input" style="width:92px;" placeholder="Mín. USD">
              <input id="ct-filter-after" type="date" class="field-input" style="width:125px;" value="${esc(initialAfterDate || '')}" title="Desde fecha">
              <label class="layer-check-row"><input id="ct-hide-spam" type="checkbox" checked> <span>Sin spam/0</span></label>
              <button id="ct-sel-visible" class="tb-btn btn-sm">Marcar Visibles</button>
              <button id="ct-sel-none" class="tb-btn btn-sm">Limpiar</button>
            </div>

            <div class="crypto-tx-scroll">
              <table class="crypto-tx-table">
                <thead>
                  <tr>
                    <th style="width:28px;"><input id="ct-chk-all" type="checkbox"></th>
                    <th>Fecha</th>
                    <th>Dir</th>
                    <th>Contraparte / Entidad</th>
                    <th>Monto / Valor USD</th>
                    <th>Tipo / Método</th>
                    <th>Hash</th>
                  </tr>
                </thead>
                <tbody id="ct-tbody"></tbody>
              </table>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <label class="field-label" style="margin:0;">Modo de Trazado:</label>
                <select id="ct-graph-mode" class="field-select" style="width:270px;">
                  <option value="direct_agg">Flujo Directo (Wallet ↔ Wallet · Agrupado)</option>
                  <option value="direct_raw">Flujo Directo (1 arista por transacción)</option>
                  <option value="tx_nodes">Detallado con Nodos TX (Wallet → TX → Wallet)</option>
                </select>
              </div>
              <button id="ct-materialize" class="tb-btn tb-btn-primary">Trazar Seleccionadas en el Grafo</button>
            </div>
          `;

          let onlyKnownEntities = false;

          const getFilteredTxs = () => {
            const q = pane.querySelector('#ct-filter-q').value.trim().toLowerCase();
            const dir = pane.querySelector('#ct-filter-dir').value;
            const asset = pane.querySelector('#ct-filter-asset').value;
            const sortBy = pane.querySelector('#ct-sort-by').value;
            const minUsd = parseFloat(pane.querySelector('#ct-filter-min').value);
            const afterDate = pane.querySelector('#ct-filter-after').value;
            const hideSpam = pane.querySelector('#ct-hide-spam').checked;

            const list = txs.filter(tx => {
              if (hideSpam && tx.isSpam) return false;
              if (dir !== 'all' && tx.direction !== dir) return false;
              if (asset !== 'all' && tx.asset !== asset) return false;
              if (afterDate && tx.date && tx.date < afterDate) return false;
              if (Number.isFinite(minUsd)) {
                const metric = (tx.usdValue || 0) > 0 ? tx.usdValue : (tx.value || 0);
                if (metric < minUsd) return false;
              }
              const cpAddr = tx.direction === 'out' ? tx.to : tx.from;
              const ent = tx.counterpartyEntity || Crypto.identifyEntity(cpAddr);
              if (onlyKnownEntities && !ent) return false;
              if (q) {
                const hay = `${tx.from} ${tx.to} ${tx.hash} ${tx.asset} ${tx.method} ${tx.date} ${ent?.name || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
              }
              return true;
            });

            if (sortBy === 'usd') {
              list.sort((a, b) => ((b.usdValue || 0) - (a.usdValue || 0)) || ((b.value || 0) - (a.value || 0)));
            } else if (sortBy === 'amount') {
              list.sort((a, b) => (b.value || 0) - (a.value || 0));
            } else {
              list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            }
            return list;
          };

          const updateMatButton = () => {
            const cnt = txs.filter(t => selectedTxIds.has(t.id)).length;
            const btn = pane.querySelector('#ct-materialize');
            btn.textContent = `Trazar ${cnt} Seleccionadas en el Grafo`;
            btn.disabled = cnt === 0;
          };

          const renderRows = () => {
            const filtered = getFilteredTxs();
            const tbody = pane.querySelector('#ct-tbody');
            if (!filtered.length) {
              tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:16px;">No hay transacciones que coincidan con el filtro.</td></tr>';
            } else {
              tbody.innerHTML = filtered.map(tx => {
                const cpAddr = tx.direction === 'out' ? tx.to : tx.from;
                const inGraph = cpAddr && Crypto.findExistingWalletNode(this.store, cpAddr, node?.id);
                const ent = tx.counterpartyEntity || Crypto.identifyEntity(cpAddr);
                const dirCls = tx.direction === 'in' ? 'crypto-dir-in' : (tx.direction === 'out' ? 'crypto-dir-out' : 'crypto-dir-self');
                const dirLbl = tx.direction === 'in' ? 'IN' : (tx.direction === 'out' ? 'OUT' : 'SELF');
                const checked = selectedTxIds.has(tx.id) ? 'checked' : '';
                const entBadge = ent ? `<span class="crypto-entity-badge cat-${esc(ent.category)}">${esc(ent.name)}</span>` : '';
                const spamBadge = tx.isSpam ? `<span class="crypto-entity-badge cat-spam">SPAM</span>` : '';
                return `<tr style="${tx.isSpam ? 'opacity:0.55;' : ''}">
                  <td><input type="checkbox" class="ct-row-chk" data-tid="${esc(tx.id)}" ${checked}></td>
                  <td style="font-family:var(--font-mono);white-space:nowrap;">${esc(tx.datetime || tx.date || '—')}</td>
                  <td><span class="crypto-dir-pill ${dirCls}">${dirLbl}</span></td>
                  <td style="font-family:var(--font-mono);" title="${esc(cpAddr)}">
                    ${esc(Crypto.shortHash(cpAddr || '—', 8, 6))}${entBadge}${spamBadge}
                    ${inGraph ? '<span class="file-ext-pill" style="margin-left:4px;">En grafo</span>' : ''}
                  </td>
                  <td style="font-family:var(--font-mono);font-weight:600;">
                    ${esc(tx.valueText)}
                    ${tx.usdText ? `<div style="font-size:10px;color:#34d399;">${esc(tx.usdText)}</div>` : ''}
                  </td>
                  <td>${esc(tx.kind === 'token' ? 'Token' : (tx.kind === 'internal' ? 'Interna' : 'Nativa'))}${tx.method ? ` · ${esc(tx.method)}` : ''}${tx.isError ? ' <span style="color:#fda4af">(Error)</span>' : ''}</td>
                  <td style="font-family:var(--font-mono);" title="${esc(tx.hash)}">${esc(Crypto.shortHash(tx.hash, 6, 4))}</td>
                </tr>`;
              }).join('');
            }

            tbody.querySelectorAll('.ct-row-chk').forEach(chk => {
              chk.addEventListener('change', () => {
                const id = chk.getAttribute('data-tid');
                if (chk.checked) selectedTxIds.add(id);
                else selectedTxIds.delete(id);
                updateMatButton();
              });
            });
            updateMatButton();
          };

          ['#ct-filter-q', '#ct-filter-dir', '#ct-filter-asset', '#ct-sort-by', '#ct-filter-min', '#ct-filter-after', '#ct-hide-spam'].forEach(sel => {
            pane.querySelector(sel).addEventListener('input', renderRows);
            pane.querySelector(sel).addEventListener('change', renderRows);
          });

          pane.querySelector('#ct-chip-mode')?.addEventListener('click', () => {
            chipMode = chipMode === 'usd' ? 'count' : 'usd';
            renderTxsTab();
          });

          pane.querySelectorAll('.crypto-cp-chip').forEach(chip => {
            chip.addEventListener('click', () => {
              const cp = chip.getAttribute('data-cp');
              const qIn = pane.querySelector('#ct-filter-q');
              qIn.value = qIn.value.toLowerCase() === cp.toLowerCase() ? '' : cp;
              renderRows();
            });
          });

          pane.querySelector('#ct-pre-top10').addEventListener('click', () => {
            onlyKnownEntities = false;
            pane.querySelector('#ct-sort-by').value = 'usd';
            pane.querySelector('#ct-hide-spam').checked = true;
            pane.querySelector('#ct-filter-min').value = '';
            pane.querySelector('#ct-filter-q').value = '';
            const top = getFilteredTxs().slice(0, 10);
            selectedTxIds.clear();
            top.forEach(t => selectedTxIds.add(t.id));
            renderRows();
          });
          pane.querySelector('#ct-pre-rel').addEventListener('click', () => {
            onlyKnownEntities = false;
            pane.querySelector('#ct-hide-spam').checked = true;
            pane.querySelector('#ct-filter-min').value = '5';
            pane.querySelector('#ct-sort-by').value = 'usd';
            const vis = getFilteredTxs();
            selectedTxIds.clear();
            vis.slice(0, 30).forEach(t => selectedTxIds.add(t.id));
            renderRows();
          });
          pane.querySelector('#ct-pre-entities').addEventListener('click', () => {
            onlyKnownEntities = !onlyKnownEntities;
            renderRows();
          });
          pane.querySelector('#ct-pre-reset').addEventListener('click', () => {
            onlyKnownEntities = false;
            pane.querySelector('#ct-filter-q').value = '';
            pane.querySelector('#ct-filter-dir').value = 'all';
            pane.querySelector('#ct-filter-asset').value = 'all';
            pane.querySelector('#ct-sort-by').value = 'date';
            pane.querySelector('#ct-filter-min').value = '';
            pane.querySelector('#ct-filter-after').value = '';
            pane.querySelector('#ct-hide-spam').checked = true;
            renderRows();
          });

          pane.querySelector('#ct-chk-all').addEventListener('change', (e) => {
            const filtered = getFilteredTxs();
            if (e.target.checked) filtered.forEach(t => selectedTxIds.add(t.id));
            else filtered.forEach(t => selectedTxIds.delete(t.id));
            renderRows();
          });
          pane.querySelector('#ct-sel-visible').addEventListener('click', () => {
            getFilteredTxs().forEach(t => selectedTxIds.add(t.id));
            renderRows();
          });
          pane.querySelector('#ct-sel-none').addEventListener('click', () => {
            selectedTxIds.clear();
            renderRows();
          });

          pane.querySelector('#ct-materialize').addEventListener('click', () => {
            const chosen = txs.filter(t => selectedTxIds.has(t.id));
            if (!chosen.length) return;

            const chain = Crypto.CHAINS[res.network] || Crypto.CHAINS.eth;
            let targetNode = node || Crypto.findExistingWalletNode(this.store, res.address);
            if (!targetNode) {
              const c = this.canvas.getStageCenterWorld();
              targetNode = this.store.addNode({
                type: 'crypto_wallet',
                label: res.address,
                subtitle: `${chain.shortName} · ${res.balanceFormatted}`,
                color: chain.color,
                x: c.x,
                y: c.y
              });
            }

            saveNodeCache(targetNode);
            const modeVal = pane.querySelector('#ct-graph-mode').value;
            const matOpts = {
              network: res.network,
              mode: modeVal === 'tx_nodes' ? 'tx_nodes' : 'direct',
              aggregate: modeVal === 'direct_agg'
            };
            const stats = Crypto.materializeTraceToGraph(this.store, targetNode, chosen, matOpts);
            this.store.selectSingle('nodes', targetNode.id);
            this.store.scheduleSave();
            this.ui.updateAll();
            if (onMaterialized) onMaterialized();
            this.ui.toast(`Trazado aplicado: +${stats.nodesCreated} nodos, +${stats.edgesCreated} conexiones`);
          });

          renderRows();
        };

        const renderHoldingsTab = () => {
          const pane = workEl.querySelector('#ct-tab-holdings');
          const chain = Crypto.CHAINS[res.network] || Crypto.CHAINS.eth;
          let showSpamTokens = false;

          const drawHoldings = () => {
            const list = showSpamTokens ? holdings : holdings.filter(h => !h.possibleSpam);
            const rowsHtml = list.map(h => `
              <tr style="${h.possibleSpam ? 'opacity:0.5;' : ''}">
                <td>
                  <strong>${esc(h.symbol)}</strong>
                  <span style="color:var(--text-muted);font-size:11px;margin-left:4px;">${esc(h.name)}</span>
                  ${h.possibleSpam ? '<span class="crypto-entity-badge cat-spam">SPAM</span>' : ''}
                </td>
                <td style="font-family:var(--font-mono);">${esc(h.balanceFormatted)}</td>
                <td style="font-family:var(--font-mono);">${h.usdPrice > 0 ? esc(Crypto.formatUsd(h.usdPrice)) : '—'}</td>
                <td style="font-family:var(--font-mono);font-weight:600;color:#34d399;">${h.usdValue > 0 ? esc(Crypto.formatUsd(h.usdValue)) : '—'}</td>
                <td style="font-family:var(--font-mono);">${esc(Crypto.shortHash(h.address, 6, 4))}</td>
                <td><button type="button" class="tb-btn btn-sm ct-filter-by-tok" data-sym="${esc(h.symbol)}">Ver TXs</button></td>
              </tr>
            `).join('');

            pane.innerHTML = `
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
                <div class="field-label" style="margin:0;">
                  Moneda Nativa: <strong>${esc(res.balanceFormatted || '0')}</strong>${nativeUsdStr ? ` (${esc(nativeUsdStr)})` : ''} ·
                  Total Tokens: <strong>${res.tokensUsdValue > 0 ? esc(Crypto.formatUsd(res.tokensUsdValue)) : '—'}</strong> ·
                  Total Cartera: <strong style="color:#34d399;">${esc(totalUsdStr || '—')}</strong>
                </div>
                <label class="layer-check-row"><input id="ct-hold-spam" type="checkbox" ${showSpamTokens ? 'checked' : ''}> <span>Mostrar posibles tokens spam</span></label>
              </div>
              <div class="crypto-tx-scroll">
                <table class="crypto-tx-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Cantidad</th>
                      <th>Precio USD</th>
                      <th>Valor USD</th>
                      <th>Contrato</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style="background:rgba(56,189,248,0.05);">
                      <td><strong>${esc(chain.symbol)}</strong> <span style="color:var(--text-muted);font-size:11px;">(Nativo ${esc(chain.name)})</span></td>
                      <td style="font-family:var(--font-mono);">${esc(res.balanceFormatted || '0')}</td>
                      <td style="font-family:var(--font-mono);">—</td>
                      <td style="font-family:var(--font-mono);font-weight:600;color:#34d399;">${esc(nativeUsdStr || '—')}</td>
                      <td>—</td>
                      <td><button type="button" class="tb-btn btn-sm ct-filter-by-tok" data-sym="${esc(chain.symbol)}">Ver TXs</button></td>
                    </tr>
                    ${rowsHtml || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:14px;">No se detectaron otros token holdings relevantes en esta consulta.</td></tr>'}
                  </tbody>
                </table>
              </div>
            `;

            pane.querySelector('#ct-hold-spam').addEventListener('change', (e) => {
              showSpamTokens = e.target.checked;
              drawHoldings();
            });
            pane.querySelectorAll('.ct-filter-by-tok').forEach(btn => {
              btn.addEventListener('click', () => {
                const sym = btn.getAttribute('data-sym');
                const assetSel = workEl.querySelector('#ct-filter-asset');
                if (assetSel && [...assetSel.options].some(o => o.value === sym)) {
                  assetSel.value = sym;
                  assetSel.dispatchEvent(new Event('change'));
                }
                workEl.querySelector('[data-cttab="txs"]')?.click();
              });
            });
          };
          drawHoldings();
        };

        const renderIntelTab = () => {
          const pane = workEl.querySelector('#ct-tab-intel');
          const maxHr = Math.max(1, ...analysis.hourlyHistogram);
          const barsHtml = analysis.hourlyHistogram.map((cnt, hr) => {
            const pct = Math.round((cnt / maxHr) * 100);
            return `<div class="crypto-utc-bar-wrap" title="${String(hr).padStart(2, '0')}:00 UTC — ${cnt} TX(s)">
              <div class="crypto-utc-bar" style="height:${Math.max(4, pct)}%;opacity:${cnt > 0 ? 0.9 : 0.18};"></div>
              <span class="crypto-utc-lbl">${hr % 3 === 0 ? String(hr).padStart(2, '0') : ''}</span>
            </div>`;
          }).join('');

          const entHtml = analysis.detectedEntities.map(e => `
            <div class="crypto-holding-row">
              <div>
                <span class="crypto-entity-badge cat-${esc(e.category)}">${esc(e.category.toUpperCase())}</span>
                <strong style="margin-left:4px;">${esc(e.name)}</strong>
                <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-muted);">${esc(e.address)}</div>
              </div>
              <button type="button" class="tb-btn btn-sm ct-intel-filter" data-addr="${esc(e.address)}">Ver TXs</button>
            </div>
          `).join('');

          const topTxHtml = analysis.largestTxs.slice(0, 5).map(t => `
            <div class="crypto-holding-row">
              <div>
                <span class="crypto-dir-pill ${t.direction === 'in' ? 'crypto-dir-in' : 'crypto-dir-out'}">${t.direction === 'in' ? 'IN' : 'OUT'}</span>
                <strong style="margin-left:4px;">${esc(t.valueText)}</strong>
                ${t.usdText ? `<span style="color:#34d399;margin-left:4px;">(${esc(t.usdText)})</span>` : ''}
                <span style="color:var(--text-muted);font-size:11px;margin-left:6px;">${esc(t.date || '')} · ${esc(Crypto.shortHash(t.direction === 'out' ? t.to : t.from))}</span>
              </div>
              <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-dim);">${esc(Crypto.shortHash(t.hash, 6, 4))}</span>
            </div>
          `).join('');

          const gf = res.gasFunder || cd?.gasFunder || null;
          const gfHtml = gf ? `
            <div class="crypto-holding-row">
              <div>
                <div><strong>Origen:</strong> <code>${esc(gf.from)}</code> ${gf.entity ? `<span class="crypto-entity-badge cat-${esc(gf.entity.category)}">${esc(gf.entity.name)}</span>` : ''}</div>
                <div style="font-size:11px;color:var(--text-muted);">1.ª TX: ${esc(gf.valueText)} · ${esc(gf.datetime || gf.date)} · ${esc(gf.providerUsed)}</div>
              </div>
              <button type="button" id="ct-add-gas-funder" class="tb-btn btn-sm tb-btn-primary">⚡ Añadir al Grafo</button>
            </div>
          ` : `<div class="field-label">Pulsa <strong>Buscar Gas Funder</strong> para identificar qué dirección financió el primer envío de gas a esta wallet.</div>`;

          pane.innerHTML = `
            <div class="help-grid">
              <div class="insp-card">
                <div class="insp-card-title">
                  <span>Gas Funder (Origen Inicial de Fondos)</span>
                  <button type="button" id="ct-find-gas" class="tb-btn btn-sm tb-btn-primary">Buscar Gas Funder</button>
                </div>
                <div id="ct-gas-area">${gfHtml}</div>
              </div>

              <div class="insp-card">
                <div class="insp-card-title">
                  <span>Actividad Horaria (UTC)</span>
                  ${analysis.peakUtcWindow ? `<span class="file-ext-pill">Pico: ${esc(analysis.peakUtcWindow)}</span>` : ''}
                </div>
                <div class="crypto-utc-chart">${barsHtml}</div>
                <div class="field-label">Distribución 00:00 → 23:59 UTC (útil para inferir zona horaria del operador).</div>
              </div>
            </div>

            <div class="help-grid" style="margin-top:10px;">
              <div class="insp-card">
                <div class="insp-card-title"><span>Entidades Conocidas Detectadas (${analysis.detectedEntities.length})</span></div>
                <div class="crypto-holdings-mini">${entHtml || '<span class="field-label">No hay exchanges/bridges conocidos en estas TXs.</span>'}</div>
              </div>
              <div class="insp-card">
                <div class="insp-card-title"><span>Top 5 Movimientos Más Grandes</span></div>
                <div class="crypto-holdings-mini">${topTxHtml || '<span class="field-label">Sin movimientos registrados.</span>'}</div>
              </div>
            </div>
          `;

          const bindGasBtn = (gasObj) => {
            pane.querySelector('#ct-add-gas-funder')?.addEventListener('click', () => {
              const chain = Crypto.CHAINS[res.network] || Crypto.CHAINS.eth;
              let targetNode = node || Crypto.findExistingWalletNode(this.store, res.address);
              if (!targetNode) {
                const c = this.canvas.getStageCenterWorld();
                targetNode = this.store.addNode({ type: 'crypto_wallet', label: res.address, subtitle: `${chain.shortName} · ${res.balanceFormatted}`, color: chain.color, x: c.x, y: c.y });
              }
              saveNodeCache(targetNode);
              let funderNode = Crypto.findExistingWalletNode(this.store, gasObj.from, targetNode.id);
              if (!funderNode) {
                funderNode = this.store.addNode({
                  type: 'crypto_wallet',
                  label: gasObj.from,
                  subtitle: gasObj.entity ? `${chain.shortName} · ${gasObj.entity.name}` : `${chain.shortName} · Gas Funder`,
                  color: gasObj.entity?.category === 'exchange' ? '#10b981' : chain.color,
                  x: targetNode.x - 240,
                  y: targetNode.y - 80,
                  cryptoData: { network: res.network, address: gasObj.from, entityTag: gasObj.entity?.name || 'Gas Funder', cachedHoldings: [], cachedTxs: [] }
                });
              }
              this.store.addEdge(funderNode.id, targetNode.id, {
                label: `Financió Gas (${gasObj.valueText})`,
                color: '#38bdf8',
                width: 2.5,
                eventDate: gasObj.date || '',
                notes: `Primera TX de fondeo:\nHash: ${gasObj.hash}\nFecha: ${gasObj.datetime || gasObj.date}\nMonto: ${gasObj.valueText}`
              });
              this.store.selectSingle('nodes', funderNode.id);
              this.ui.updateAll();
              this.ui.toast('Gas Funder añadido y conectado en el grafo');
            });
          };
          if (gf) bindGasBtn(gf);

          pane.querySelector('#ct-find-gas').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.textContent = 'Buscando...';
            try {
              const found = await Crypto.findGasFunder(res.address, res.network);
              res.gasFunder = found;
              if (node) {
                saveNodeCache(node);
                this.store.scheduleSave();
              }
              pane.querySelector('#ct-gas-area').innerHTML = `
                <div class="crypto-holding-row">
                  <div>
                    <div><strong>Origen:</strong> <code>${esc(found.from)}</code> ${found.entity ? `<span class="crypto-entity-badge cat-${esc(found.entity.category)}">${esc(found.entity.name)}</span>` : ''}</div>
                    <div style="font-size:11px;color:var(--text-muted);">1.ª TX: ${esc(found.valueText)} · ${esc(found.datetime || found.date)} · ${esc(found.providerUsed)}</div>
                  </div>
                  <button type="button" id="ct-add-gas-funder" class="tb-btn btn-sm tb-btn-primary">⚡ Añadir al Grafo</button>
                </div>
              `;
              bindGasBtn(found);
            } catch (err) {
              pane.querySelector('#ct-gas-area').innerHTML = `<div class="crypto-hint-box" style="border-color:var(--danger);color:#fda4af;">${esc(err.message)}</div>`;
            } finally {
              btn.disabled = false;
              btn.textContent = 'Buscar Gas Funder';
            }
          });

          pane.querySelectorAll('.ct-intel-filter').forEach(btn => {
            btn.addEventListener('click', () => {
              const addr = btn.getAttribute('data-addr');
              workEl.querySelector('[data-cttab="txs"]')?.click();
              const qIn = workEl.querySelector('#ct-filter-q');
              if (qIn) { qIn.value = addr; qIn.dispatchEvent(new Event('input')); }
            });
          });
        };

        renderSummaryAndTabs();
      };

      const renderTxResult = (txRes) => {
        currentResult = null;
        currentTxDetail = txRes;
        const tokHtml = (txRes.tokenTransfers || []).map(tt => `
          <div class="attachment-item">
            <div class="attachment-main">
              <span class="file-ext-pill">${esc(tt.symbol || 'TOKEN')}</span>
              <div class="attachment-meta">
                <div class="attachment-name">${esc(Crypto.shortHash(tt.from))} → ${esc(Crypto.shortHash(tt.to))}</div>
                <div class="attachment-size">${esc(tt.valueText || `Raw: ${tt.rawAmount}`)} · Contrato: ${esc(Crypto.shortHash(tt.contract))}</div>
              </div>
            </div>
          </div>
        `).join('');

        workEl.innerHTML = `
          <div class="crypto-stat-grid" style="margin-bottom:10px;">
            <div class="crypto-stat-box"><div class="k">Valor Nativo</div><div class="v">${esc(txRes.valueText)}</div></div>
            <div class="crypto-stat-box"><div class="k">Estado</div><div class="v">${esc(txRes.status || '—')}</div></div>
            <div class="crypto-stat-box"><div class="k">Fecha</div><div class="v">${esc(txRes.datetime || txRes.date || '—')}</div></div>
            <div class="crypto-stat-box"><div class="k">Método / Info</div><div class="v">${esc(txRes.method || '—')}</div></div>
            <div class="crypto-stat-box"><div class="k">Proveedor</div><div class="v">${esc(txRes.providerUsed || '—')}</div></div>
          </div>
          <div class="insp-card" style="margin-bottom:10px;">
            <div class="insp-card-title">Direcciones Involucradas</div>
            <div class="field-label"><strong>Origen:</strong> <code>${esc(txRes.from || '—')}</code></div>
            <div class="field-label"><strong>Destino:</strong> <code>${esc(txRes.to || '—')}</code></div>
          </div>
          ${tokHtml ? `<div class="insp-card" style="margin-bottom:10px;"><div class="insp-card-title">Transfers de Tokens Detectados (${txRes.tokenTransfers.length})</div><div class="attachment-list">${tokHtml}</div></div>` : ''}
          <div style="display:flex;justify-content:flex-end;">
            <button id="ct-tx-materialize" class="tb-btn tb-btn-primary">Crear Nodos y Flujo de esta TX en el Grafo</button>
          </div>
        `;

        workEl.querySelector('#ct-tx-materialize').addEventListener('click', () => {
          const fakeNormalized = [{
            id: `tx:${txRes.hash}`,
            hash: txRes.hash,
            kind: 'native',
            timestamp: 0,
            date: txRes.date || '',
            datetime: txRes.datetime || '',
            from: txRes.from,
            to: txRes.to,
            direction: 'out',
            value: txRes.value,
            valueText: txRes.valueText,
            asset: txRes.asset,
            method: txRes.method || ''
          }];
          const chain = Crypto.CHAINS[txRes.network] || Crypto.CHAINS.eth;
          let srcW = Crypto.findExistingWalletNode(this.store, txRes.from);
          if (!srcW && txRes.from) {
            const c = this.canvas.getStageCenterWorld();
            srcW = this.store.addNode({
              type: 'crypto_wallet',
              label: txRes.from,
              subtitle: `${chain.shortName} Wallet`,
              color: chain.color,
              x: c.x - 160,
              y: c.y,
              cryptoData: { network: txRes.network, address: txRes.from, cachedTxs: [] }
            });
          }
          if (srcW) {
            const stats = Crypto.materializeTraceToGraph(this.store, srcW, fakeNormalized, { network: txRes.network, mode: 'tx_nodes' });
            this.ui.toast(`TX añadida: +${stats.nodesCreated} nodos, +${stats.edgesCreated} conexiones`);
            if (onMaterialized) onMaterialized();
          }
        });
      };

      const runLookup = async () => {
        const raw = addrIn.value.trim();
        const net = netSel.value;
        const det = Crypto.detectCryptoString(raw);
        if (!det) {
          statusEl.innerHTML = '<div class="crypto-hint-box" style="border-color:var(--danger);color:#fda4af;">Introduce una dirección válida (0x..., bc1..., 1..., 3...) o un TX Hash.</div>';
          return;
        }
        statusEl.innerHTML = '<div class="field-label" style="margin-bottom:8px;">Consultando blockchain...</div>';
        try {
          if (det.kind === 'tx') {
            const txRes = await Crypto.queryTransaction(raw, net);
            statusEl.innerHTML = '';
            renderTxResult(txRes);
          } else {
            const res = await Crypto.queryWallet(raw, net, {
              limit: Number(body.querySelector('#ct-limit').value) || 50,
              includeTokens: body.querySelector('#ct-tokens').checked,
              includeInternal: body.querySelector('#ct-internal').checked
            });
            selectedTxIds.clear();
            res.txs.slice(0, 25).forEach(t => selectedTxIds.add(t.id));
            statusEl.innerHTML = res.notice
              ? `<div class="crypto-hint-box" style="white-space:pre-wrap;">${esc(res.notice)}</div>`
              : '';

            // Persist cache back to existing node if launched from a node
            if (node && cd) {
              const chain = Crypto.CHAINS[res.network] || Crypto.CHAINS.eth;
              const an = Crypto.analyzeWalletTxs(res.address, res.txs);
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
              const usdPart = res.totalPortfolioUsd > 0 ? ` (~${Crypto.formatUsd(res.totalPortfolioUsd)})` : '';
              if (!node.subtitle || node.subtitle.startsWith(chain.shortName) || node.subtitle === 'BTC Wallet') {
                node.subtitle = `${chain.shortName} · ${res.balanceFormatted}${usdPart}`;
              }
              this.store.scheduleSave();
              this.ui.renderInspector();
            }

            renderWalletResult(res);
          }
        } catch (err) {
          if (err.code === 'OFFLINE_MODE') {
            statusEl.innerHTML = `
              <div class="crypto-hint-box" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span>${esc(err.message)}</span>
                <div style="display:flex;gap:6px;">
                  <button id="ct-quick-online" class="tb-btn btn-sm tb-btn-primary">Activar Modo Online y Reintentar</button>
                  <button id="ct-quick-cfg" class="tb-btn btn-sm">Configurar APIs</button>
                </div>
              </div>`;
            statusEl.querySelector('#ct-quick-online')?.addEventListener('click', () => {
              const cur = Crypto.loadSettings();
              Crypto.saveSettings({ ...cur, onlineMode: true });
              this.ui.updateNetworkBadge();
              runLookup();
            });
            statusEl.querySelector('#ct-quick-cfg')?.addEventListener('click', () => {
              this.openCryptoConfigModal(() => runLookup());
            });
          } else {
            statusEl.innerHTML = `<div class="crypto-hint-box" style="border-color:var(--danger);color:#fda4af;white-space:pre-wrap;">${esc(err.message)}</div>`;
          }
        }
      };

      body.querySelector('#ct-fetch').addEventListener('click', runLookup);
      body.querySelector('#ct-cfg-btn').addEventListener('click', () => this.openCryptoConfigModal());
      body.querySelector('#ct-csv-upload').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          let res = Crypto.parseExplorerCsvToWalletResult(text, addrIn.value.trim(), netSel.value);
          res = await Crypto.enrichWalletResult(res, { fetchPrices: true });
          if (!addrIn.value.trim()) addrIn.value = res.address;
          selectedTxIds.clear();
          res.txs.filter(t => !t.isSpam).slice(0, 25).forEach(t => selectedTxIds.add(t.id));
          statusEl.innerHTML = `<div class="crypto-hint-box">CSV importado correctamente (${res.txs.length} transacciones para ${esc(res.address)}).</div>`;
          renderWalletResult(res);
        } catch (err) {
          statusEl.innerHTML = `<div class="crypto-hint-box" style="border-color:var(--danger);color:#fda4af;">${esc(err.message)}</div>`;
        }
        e.target.value = '';
      });
      addrIn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') runLookup();
      });

      // If node already has cached transactions or holdings, render immediately for offline re-tracing
      if (cd && ((Array.isArray(cd.cachedTxs) && cd.cachedTxs.length > 0) || (Array.isArray(cd.cachedHoldings) && cd.cachedHoldings.length > 0))) {
        renderWalletResult({
          network: cd.network || startNet,
          address: cd.address || startAddr,
          balanceFormatted: cd.balance || '—',
          nativeUsdValue: cd.nativeUsdValue || 0,
          tokensUsdValue: cd.tokensUsdValue || 0,
          totalPortfolioUsd: cd.totalPortfolioUsd || 0,
          isContract: Boolean(cd.isContract),
          contractName: cd.contractName || '',
          entityTag: cd.entityTag || '',
          gasFunder: cd.gasFunder || null,
          providerUsed: cd.providerUsed ? `${cd.providerUsed} (caché)` : 'Caché local',
          holdings: cd.cachedHoldings || [],
          txs: cd.cachedTxs || []
        });
      }

      if (!cd?.cachedTxs?.length) {
        setTimeout(() => addrIn.focus(), 20);
      }
    }

    openCryptoTracerModal(opts = {}) {
      const modal = document.getElementById('crypto-tracer-modal');
      const body = document.getElementById('crypto-tracer-body');
      this.mountCryptoTracerInto(body, {
        ...opts,
        onMaterialized: () => {
          modal.classList.add('hidden');
          body.innerHTML = '';
          this.canvas.fitToView();
        }
      });
      modal.classList.remove('hidden');
    }

    // 10. Online OSINT Enrichment Preview & Materializer Modal
    async openOsintEnrichModal(nodeId, actionId) {
      const OsintOnline = window.Grafos.OsintOnline;
      const Net = window.Grafos.Net;
      if (!OsintOnline || !Net) return;
      const node = this.store.getNode(nodeId);
      if (!node) return;

      const modal = document.getElementById('osint-enrich-modal');
      const titleEl = document.getElementById('osint-enrich-title');
      const body = document.getElementById('osint-enrich-body');
      const actionDef = OsintOnline.getActionsForNode(node).find(a => a.id === actionId);
      titleEl.textContent = `${actionDef?.label || 'Enriquecimiento OSINT'} — ${node.label}`;
      modal.classList.remove('hidden');

      const execute = async (forceRefresh = false) => {
        body.innerHTML = `<div class="field-label" style="padding:18px;text-align:center;">Consultando fuentes OSINT para <strong>${esc(node.label)}</strong>...</div>`;
        try {
          const res = await OsintOnline.runAction(node, actionId, { forceRefresh });
          const selectedIds = new Set((res.items || []).filter(i => i.selected).map(i => i.id));
          const summaryHtml = (res.summaryLines || []).map(s => `
            <div class="crypto-stat-box"><div class="k">${esc(s.k)}</div><div class="v">${esc(s.v)}</div></div>
          `).join('');
          const warnHtml = (res.warnings || []).map(w => `<div class="crypto-hint-box">${esc(w)}</div>`).join('');
          const evCount = res.nodePatch?.evidences?.length || 0;

          body.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="file-ext-pill">${esc(res.providerSummary)}</span>
                ${res.fromCache ? '<span class="file-ext-pill" style="background:var(--accent-yellow);color:#09090b;">DESDE CACHÉ</span>' : ''}
                ${evCount ? `<span class="file-ext-pill" style="background:var(--accent-green);color:#09090b;">+${evCount} CAPTURA(S)</span>` : ''}
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" id="oe-refresh" class="tb-btn btn-sm">Actualizar sin caché</button>
                <button type="button" id="oe-cfg" class="tb-btn btn-sm">APIs</button>
              </div>
            </div>

            ${summaryHtml ? `<div class="crypto-stat-grid" style="margin-bottom:8px;">${summaryHtml}</div>` : ''}
            ${warnHtml}

            <div class="crypto-filter-row">
              <input id="oe-filter-q" type="text" class="field-input" style="flex:1;min-width:170px;" placeholder="Filtrar entidades descubiertas...">
              <button type="button" id="oe-sel-vis" class="tb-btn btn-sm">Marcar Visibles</button>
              <button type="button" id="oe-sel-none" class="tb-btn btn-sm">Limpiar</button>
            </div>

            <div class="crypto-tx-scroll">
              <table class="crypto-tx-table">
                <thead>
                  <tr>
                    <th style="width:28px;"><input id="oe-chk-all" type="checkbox"></th>
                    <th>Tipo</th>
                    <th>Valor / Entidad</th>
                    <th>Relación</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody id="oe-tbody"></tbody>
              </table>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
              <span class="field-label" style="margin:0;">También se enriquecerán los metadatos del nodo origen (${esc(node.label)}).</span>
              <button type="button" id="oe-apply" class="tb-btn tb-btn-primary">Materializar en el Grafo</button>
            </div>
          `;

          const getFiltered = () => {
            const q = body.querySelector('#oe-filter-q').value.trim().toLowerCase();
            return (res.items || []).filter(it => !q || `${it.type} ${it.label} ${it.subtitle} ${it.edgeLabel}`.toLowerCase().includes(q));
          };

          const renderRows = () => {
            const list = getFiltered();
            const tbody = body.querySelector('#oe-tbody');
            if (!list.length) {
              tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:16px;color:var(--text-muted);">Sin entidades adicionales para crear (solo enriquecimiento del nodo actual).</td></tr>';
            } else {
              tbody.innerHTML = list.map(it => {
                const exists = this.store.graph.nodes.some(n => n.id !== node.id && String(n.label || '').trim().toLowerCase() === String(it.label || '').trim().toLowerCase());
                const tInfo = window.Grafos.Icons.TYPE_MAP[it.type];
                return `<tr>
                  <td><input type="checkbox" class="oe-chk" data-oid="${esc(it.id)}" ${selectedIds.has(it.id) ? 'checked' : ''}></td>
                  <td><span class="file-ext-pill">${esc(tInfo?.label || it.type)}</span></td>
                  <td style="font-family:var(--font-mono);">
                    ${esc(it.label)}
                    ${exists ? '<span class="file-ext-pill" style="margin-left:4px;">En grafo</span>' : ''}
                    ${it.subtitle ? `<div style="font-size:10px;color:var(--text-muted);">${esc(it.subtitle)}</div>` : ''}
                  </td>
                  <td>${esc(it.edgeLabel || 'Relacionado')}</td>
                  <td style="font-family:var(--font-mono);">${esc(it.eventDate || '—')}</td>
                </tr>`;
              }).join('');
            }
            tbody.querySelectorAll('.oe-chk').forEach(c => {
              c.addEventListener('change', () => {
                const id = c.getAttribute('data-oid');
                if (c.checked) selectedIds.add(id); else selectedIds.delete(id);
                updateApplyBtn();
              });
            });
            updateApplyBtn();
          };

          const updateApplyBtn = () => {
            const cnt = (res.items || []).filter(i => selectedIds.has(i.id)).length;
            body.querySelector('#oe-apply').textContent = cnt > 0
              ? `Materializar (${cnt} entidades) en el Grafo`
              : 'Aplicar Enriquecimiento al Nodo';
          };

          body.querySelector('#oe-filter-q').addEventListener('input', renderRows);
          body.querySelector('#oe-chk-all').addEventListener('change', (e) => {
            const list = getFiltered();
            if (e.target.checked) list.forEach(i => selectedIds.add(i.id));
            else list.forEach(i => selectedIds.delete(i.id));
            renderRows();
          });
          body.querySelector('#oe-sel-vis').addEventListener('click', () => {
            getFiltered().forEach(i => selectedIds.add(i.id));
            renderRows();
          });
          body.querySelector('#oe-sel-none').addEventListener('click', () => {
            selectedIds.clear();
            renderRows();
          });
          body.querySelector('#oe-refresh').addEventListener('click', () => execute(true));
          body.querySelector('#oe-cfg').addEventListener('click', () => this.openCryptoConfigModal());
          body.querySelector('#oe-apply').addEventListener('click', () => {
            const stats = OsintOnline.materializeResults(this.store, node, res, selectedIds);
            modal.classList.add('hidden');
            this.ui.updateAll();
            if (stats.nodesCreated > 0) this.canvas.fitToView();
            this.ui.toast(`OSINT aplicado: +${stats.nodesCreated} nodos, +${stats.edgesCreated} conexiones`);
          });

          renderRows();
        } catch (err) {
          if (err.code === 'OFFLINE_MODE') {
            body.innerHTML = `
              <div class="crypto-hint-box" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span>${esc(err.message)}</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" id="oe-go-online" class="tb-btn btn-sm tb-btn-primary">Activar Modo Online y Reintentar</button>
                  <button type="button" id="oe-go-cfg" class="tb-btn btn-sm">Configuración</button>
                </div>
              </div>`;
            body.querySelector('#oe-go-online')?.addEventListener('click', () => {
              Net.saveSettings({ onlineMode: true });
              this.ui.updateNetworkBadge();
              execute(false);
            });
            body.querySelector('#oe-go-cfg')?.addEventListener('click', () => {
              this.openCryptoConfigModal(() => execute(false));
            });
          } else {
            body.innerHTML = `
              <div class="crypto-hint-box" style="border-color:var(--danger);color:#fda4af;white-space:pre-wrap;">${esc(err.message)}</div>
              <div style="display:flex;justify-content:flex-end;gap:8px;">
                <button type="button" id="oe-err-cfg" class="tb-btn btn-sm">Configuración / OPSEC</button>
                <button type="button" id="oe-err-retry" class="tb-btn btn-sm tb-btn-primary">Reintentar</button>
              </div>`;
            body.querySelector('#oe-err-cfg')?.addEventListener('click', () => this.openCryptoConfigModal(() => execute(false)));
            body.querySelector('#oe-err-retry')?.addEventListener('click', () => execute(true));
          }
        }
      };

      execute(false);
    }
  }

  window.Grafos.Modals = ModalsController;
})();
