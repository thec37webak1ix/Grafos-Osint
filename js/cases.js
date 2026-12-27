window.Grafos = window.Grafos || {};

(function () {
  const CASES_META_KEY = 'grafos_cases_meta_v1';
  const CUSTOM_TPL_KEY = 'grafos_custom_templates_v1';

  const BUILTIN_TEMPLATES = [
    {
      id: 'tpl_person',
      name: 'Investigación de Persona (OSINT)',
      description: 'Estructura base para perfilar un objetivo con redes sociales, contacto, ubicación y checklist.',
      build() {
        const g = window.Grafos.createEmptyGraph();
        g.projectTitle = 'Plantilla — Persona OSINT';
        g.tasks = [
          { id: 't1', text: 'Verificar identidad real y documentos', done: false },
          { id: 't2', text: 'Correlacionar teléfono y correo electrónico', done: false },
          { id: 't3', text: 'Revisar historial de usuarios y grupos en Telegram/RRSS', done: false },
          { id: 't4', text: 'Adjuntar capturas de perfil como evidencia', done: false }
        ];
        g.groups = [
          { id: 'g1', x: -340, y: -210, width: 320, height: 340, label: 'Identidad y Contacto', color: '#38bdf8', notes: '' },
          { id: 'g2', x: 50, y: -210, width: 360, height: 340, label: 'Perfiles Sociales', color: '#ec4899', notes: '' }
        ];
        g.nodes = [
          { id: 'p1', type: 'person', label: 'Objetivo Principal', subtitle: 'Nombre / Alias', x: -180, y: -100, color: '#38bdf8', shape: 'circle', size: 'lg', tlp: 'AMBER', bookmark: 'red', risk: 70, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'p2', type: 'phone_num', label: '+00 000 000 000', subtitle: 'Teléfono móvil', x: -250, y: 50, color: '#fb7185', shape: 'circle', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 0, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'p3', type: 'email', label: 'correo@ejemplo.com', subtitle: 'Email principal', x: -100, y: 50, color: '#818cf8', shape: 'circle', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 0, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'p4', type: 'social_telegram', label: '@usuario_tg', subtitle: 'Telegram', x: 160, y: -110, color: '#26A5E4', shape: 'circle', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 0, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'p5', type: 'social_instagram', label: '@usuario_ig', subtitle: 'Instagram', x: 310, y: -110, color: '#E4405F', shape: 'circle', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 0, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'p6', type: 'location', label: 'Ciudad / Coordenadas', subtitle: 'Ubicación frecuente', x: 230, y: 50, color: '#f59e0b', shape: 'circle', size: 'md', tlp: 'CLEAR', bookmark: 'none', risk: 0, properties: [], notes: '', evidences: [], attachments: [] }
        ];
        g.edges = [
          { id: 'e1', source: 'p1', target: 'p2', label: 'Usa teléfono', direction: 'directed', style: 'solid', curve: 'curved', color: '#fb7185', width: 2 },
          { id: 'e2', source: 'p1', target: 'p3', label: 'Usa email', direction: 'directed', style: 'solid', curve: 'curved', color: '#818cf8', width: 2 },
          { id: 'e3', source: 'p1', target: 'p4', label: 'Cuenta', direction: 'directed', style: 'solid', curve: 'curved', color: '#26A5E4', width: 2 },
          { id: 'e4', source: 'p1', target: 'p5', label: 'Cuenta', direction: 'directed', style: 'solid', curve: 'curved', color: '#E4405F', width: 2 },
          { id: 'e5', source: 'p1', target: 'p6', label: 'Frecuenta', direction: 'directed', style: 'dashed', curve: 'curved', color: '#f59e0b', width: 1.8 }
        ];
        return g;
      }
    },
    {
      id: 'tpl_phishing',
      name: 'Análisis de Phishing e Infraestructura',
      description: 'Mapa técnico para correlacionar URL sospechosa, dominio, IP, certificado SSL y artefactos.',
      build() {
        const g = window.Grafos.createEmptyGraph();
        g.projectTitle = 'Plantilla — Phishing / Infra';
        g.tasks = [
          { id: 't1', text: 'Anexar archivo HTML/EML de muestra', done: false },
          { id: 't2', text: 'Registrar IP y ASN de resolución', done: false },
          { id: 't3', text: 'Documentar certificado SSL y fechas', done: false }
        ];
        g.nodes = [
          { id: 'i1', type: 'phishing', label: 'Campaña Phishing', subtitle: 'Incidente inicial', x: 0, y: -150, color: '#ef4444', shape: 'diamond', size: 'lg', tlp: 'RED', bookmark: 'red', risk: 85, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'i2', type: 'url', label: 'https://login-ejemplo.test/auth', subtitle: 'URL Señuelo', x: -160, y: -10, color: '#818cf8', shape: 'circle', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 75, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'i3', type: 'domain', label: 'login-ejemplo.test', subtitle: 'Dominio', x: 0, y: -10, color: '#10b981', shape: 'circle', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 70, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'i4', type: 'ipv4', label: '203.0.113.10', subtitle: 'Servidor Hosting', x: -90, y: 130, color: '#10b981', shape: 'circle', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 60, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'i5', type: 'ssl_cert', label: 'Certificado TLS', subtitle: 'Emisor / Huella', x: 110, y: 130, color: '#10b981', shape: 'circle', size: 'md', tlp: 'GREEN', bookmark: 'none', risk: 30, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'i6', type: 'email', label: 'soporte@ejemplo.test', subtitle: 'Remitente', x: 170, y: -10, color: '#fb7185', shape: 'circle', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 65, properties: [], notes: '', evidences: [], attachments: [] }
        ];
        g.edges = [
          { id: 'e1', source: 'i1', target: 'i2', label: 'Usa URL', direction: 'directed', style: 'solid', curve: 'curved', color: '#ef4444', width: 2 },
          { id: 'e2', source: 'i2', target: 'i3', label: 'Pertenece a', direction: 'directed', style: 'solid', curve: 'curved', color: '#818cf8', width: 2 },
          { id: 'e3', source: 'i3', target: 'i4', label: 'Resuelve a', direction: 'directed', style: 'solid', curve: 'curved', color: '#10b981', width: 2 },
          { id: 'e4', source: 'i3', target: 'i5', label: 'Usa SSL', direction: 'directed', style: 'dashed', curve: 'curved', color: '#34d399', width: 1.8 },
          { id: 'e5', source: 'i1', target: 'i6', label: 'Enviado desde', direction: 'directed', style: 'solid', curve: 'curved', color: '#fb7185', width: 2 }
        ];
        return g;
      }
    },
    {
      id: 'tpl_finance',
      name: 'Rastreo Financiero y Cripto',
      description: 'Seguimiento de cuentas bancarias, billeteras cripto, transacciones y sociedades.',
      build() {
        const g = window.Grafos.createEmptyGraph();
        g.projectTitle = 'Plantilla — Rastreo Financiero';
        g.tasks = [
          { id: 't1', text: 'Documentar direcciones de wallet origen/destino', done: false },
          { id: 't2', text: 'Registrar fechas e importes de transacciones en cronología', done: false }
        ];
        g.nodes = [
          { id: 'f1', type: 'organization', label: 'Sociedad / Entidad', subtitle: 'Titular', x: -180, y: -80, color: '#f59e0b', shape: 'circle', size: 'lg', tlp: 'AMBER', bookmark: 'amber', risk: 70, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'f2', type: 'bank', label: 'Cuenta Bancaria IBAN', subtitle: 'Banco', x: -180, y: 80, color: '#eab308', shape: 'circle', size: 'md', tlp: 'RED', bookmark: 'none', risk: 60, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'f3', type: 'transaction', label: 'Transacción / TX', subtitle: 'Importe / Fecha', x: 30, y: 0, color: '#eab308', shape: 'diamond', size: 'md', tlp: 'AMBER', bookmark: 'none', risk: 50, properties: [], notes: '', evidences: [], attachments: [] },
          { id: 'f4', type: 'crypto_wallet', label: 'Wallet Cripto', subtitle: 'BTC / ETH / USDT', x: 230, y: 0, color: '#eab308', shape: 'circle', size: 'lg', tlp: 'RED', bookmark: 'red', risk: 85, properties: [], notes: '', evidences: [], attachments: [] }
        ];
        g.edges = [
          { id: 'e1', source: 'f1', target: 'f2', label: 'Titular de', direction: 'directed', style: 'solid', curve: 'curved', color: '#f59e0b', width: 2 },
          { id: 'e2', source: 'f2', target: 'f3', label: 'Origina', direction: 'directed', style: 'solid', curve: 'curved', color: '#eab308', width: 2 },
          { id: 'e3', source: 'f3', target: 'f4', label: 'Deposita en', direction: 'directed', style: 'solid', curve: 'curved', color: '#eab308', width: 2 }
        ];
        return g;
      }
    }
  ];

  function computeGraphStats(graphData) {
    const nodes = Array.isArray(graphData?.nodes) ? graphData.nodes : [];
    const edges = Array.isArray(graphData?.edges) ? graphData.edges : [];
    const shots = nodes.filter(n => n.shape === 'screenshot').length +
      nodes.reduce((acc, n) => acc + (n.evidences ? n.evidences.length : 0), 0);
    const files = nodes.filter(n => n.shape === 'file').length +
      nodes.reduce((acc, n) => acc + (n.attachments ? n.attachments.length : 0), 0);
    const highRisk = nodes.filter(n => (Number(n.risk) || 0) >= 80).length;
    const tlpRed = nodes.filter(n => n.tlp === 'RED').length;
    return { nodes: nodes.length, edges: edges.length, evidences: shots + files, highRisk, tlpRed };
  }

  function collectSearchValues(val, out, depth = 0) {
    if (val === null || val === undefined || depth > 5) return;
    const t = typeof val;
    if (t === 'string' || t === 'number' || t === 'boolean') {
      const s = String(val);
      if (s && s.length <= 4000) out.push(s);
      return;
    }
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) collectSearchValues(val[i], out, depth + 1);
      return;
    }
    if (t === 'object') {
      const keys = Object.keys(val);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === 'dataUrl' || k === 'screenshotData') continue;
        collectSearchValues(val[k], out, depth + 1);
      }
    }
  }

  function nodeMatchesQuery(node, q) {
    if (!node || !q) return false;
    if (String(node.label || '').toLowerCase().includes(q)) return true;
    if (String(node.subtitle || '').toLowerCase().includes(q)) return true;
    if (String(node.notes || '').toLowerCase().includes(q)) return true;
    if (node.fileData && String(node.fileData.name || '').toLowerCase().includes(q)) return true;

    const extra = [];
    if (Array.isArray(node.properties) && node.properties.length) {
      collectSearchValues(node.properties, extra);
    }
    if (node.socialData) collectSearchValues(node.socialData, extra);
    if (node.cryptoData) collectSearchValues(node.cryptoData, extra);
    return extra.length > 0 && extra.join('\n').toLowerCase().includes(q);
  }

  class CaseManager {
    constructor() {
      this.meta = { activeId: null, folders: [], cases: [] };
    }

    loadMeta() {
      try {
        const raw = localStorage.getItem(CASES_META_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.cases)) {
            this.meta = {
              activeId: parsed.activeId ?? null,
              folders: Array.isArray(parsed.folders) ? parsed.folders : [],
              cases: parsed.cases.map(c => ({
                folderId: null,
                pinned: false,
                trashedAt: null,
                stats: { nodes: 0, edges: 0, evidences: 0, highRisk: 0, tlpRed: 0 },
                ...c
              }))
            };
            return;
          }
        }
      } catch { /* ignore */ }
      this.meta = {
        activeId: null,
        folders: [],
        cases: []
      };
      this.saveMeta();
    }

    saveMeta() {
      try {
        localStorage.setItem(CASES_META_KEY, JSON.stringify(this.meta));
      } catch { /* ignore */ }
    }

    getActiveCases() {
      if (!this.meta.cases) this.loadMeta();
      return this.meta.cases.filter(c => !c.trashedAt);
    }

    getTrashedCases() {
      if (!this.meta.cases) this.loadMeta();
      return this.meta.cases.filter(c => Boolean(c.trashedAt));
    }

    getFolders() {
      if (!Array.isArray(this.meta.folders)) this.meta.folders = [];
      return this.meta.folders;
    }

    getActiveCaseId() {
      const store = window.Grafos.Store;
      if (store && store.loadedCaseId) return store.loadedCaseId;
      return this.meta.activeId || null;
    }

    syncCurrentCaseTitle(title, graphData = null) {
      const store = window.Grafos.Store;
      const id = store?.loadedCaseId;
      if (!id) return;
      let entry = this.meta.cases.find(c => c.id === id);
      const stats = graphData ? computeGraphStats(graphData) : (store?.graph ? computeGraphStats(store.graph) : undefined);
      if (!entry) {
        entry = {
          id,
          title: title || 'Investigación',
          folderId: null,
          pinned: false,
          trashedAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          stats: stats || { nodes: 0, edges: 0, evidences: 0, highRisk: 0, tlpRed: 0 }
        };
        this.meta.cases.unshift(entry);
      } else {
        entry.title = title || entry.title;
        entry.updatedAt = new Date().toISOString();
        if (stats) entry.stats = stats;
      }
      this.saveMeta();
    }

    async saveCaseData(caseId, graphData) {
      if (!caseId || !graphData) return;
      const store = window.Grafos.Store;
      const key = `case_${caseId}`;
      const clone = window.Grafos.deepClone(graphData);
      const entry = this.meta.cases.find(c => c.id === caseId);
      if (entry) {
        entry.stats = computeGraphStats(clone);
        entry.updatedAt = new Date().toISOString();
        this.saveMeta();
      }
      if (store.db) {
        try {
          await new Promise((resolve) => {
            const t = setTimeout(resolve, 250);
            const tx = store.db.transaction('projects', 'readwrite');
            tx.objectStore('projects').put(clone, key);
            tx.oncomplete = () => { clearTimeout(t); resolve(); };
            tx.onerror = () => { clearTimeout(t); resolve(); };
          });
          return;
        } catch { /* fallback */ }
      }
      try {
        localStorage.setItem(`grafos_${key}`, JSON.stringify(clone));
      } catch { /* ignore */ }
    }

    async loadCaseData(caseId) {
      if (!caseId) return null;
      const store = window.Grafos.Store;
      const key = `case_${caseId}`;
      if (store.db) {
        try {
          const res = await new Promise((resolve) => {
            const t = setTimeout(() => resolve(null), 250);
            const tx = store.db.transaction('projects', 'readonly');
            const req = tx.objectStore('projects').get(key);
            req.onsuccess = () => { clearTimeout(t); resolve(req.result || null); };
            req.onerror = () => { clearTimeout(t); resolve(null); };
          });
          if (res) return res;
        } catch { /* fallback */ }
      }
      try {
        const raw = localStorage.getItem(`grafos_${key}`);
        if (raw) return JSON.parse(raw);
      } catch { /* ignore */ }
      return null;
    }

    async switchCase(targetId) {
      const store = window.Grafos.Store;
      const currentId = store.loadedCaseId;
      if (currentId && currentId !== targetId) {
        await this.saveCaseData(currentId, store.graph);
        this.syncCurrentCaseTitle(store.graph.projectTitle, store.graph);
      }

      const targetMeta = this.meta.cases.find(c => c.id === targetId);
      if (targetMeta && targetMeta.trashedAt) {
        targetMeta.trashedAt = null;
      }

      this.meta.activeId = targetId;
      store.loadedCaseId = targetId;
      this.saveMeta();

      const loaded = await this.loadCaseData(targetId);
      if (loaded) {
        store.loadGraph(loaded, false);
      } else {
        const g = window.Grafos.createEmptyGraph();
        g.projectTitle = targetMeta ? targetMeta.title : 'Nuevo Caso';
        store.loadGraph(g, false);
      }
      this.syncCurrentCaseTitle(store.graph.projectTitle, store.graph);
      store.undoStack = [];
      store.redoStack = [];
    }

    async closeCurrentCase() {
      const store = window.Grafos.Store;
      if (store.loadedCaseId) {
        await this.saveCaseData(store.loadedCaseId, store.graph);
        this.syncCurrentCaseTitle(store.graph.projectTitle, store.graph);
      }
      store.loadedCaseId = null;
      this.meta.activeId = null;
      this.saveMeta();
      store.loadGraph(window.Grafos.createEmptyGraph(), false);
      store.undoStack = [];
      store.redoStack = [];
    }

    async createCase(title, graphObj = null, { open = true, folderId = null } = {}) {
      const store = window.Grafos.Store;
      if (open && store.loadedCaseId) {
        await this.saveCaseData(store.loadedCaseId, store.graph);
      }
      const id = window.Grafos.uid('case');
      const g = graphObj ? window.Grafos.deepClone(graphObj) : window.Grafos.createEmptyGraph();
      g.projectTitle = title || g.projectTitle || 'Nuevo Caso';
      const now = new Date().toISOString();
      this.meta.cases.unshift({
        id,
        title: g.projectTitle,
        folderId: folderId || null,
        pinned: false,
        trashedAt: null,
        createdAt: now,
        updatedAt: now,
        stats: computeGraphStats(g)
      });
      if (open) {
        this.meta.activeId = id;
        store.loadedCaseId = id;
      }
      this.saveMeta();
      await this.saveCaseData(id, g);
      if (open) {
        store.loadGraph(g, false);
        store.undoStack = [];
        store.redoStack = [];
      }
      return id;
    }

    async duplicateCase(caseId, { open = false } = {}) {
      const entry = this.meta.cases.find(c => c.id === caseId);
      if (!entry) return null;
      const store = window.Grafos.Store;
      const rawData = (store.loadedCaseId === caseId)
        ? window.Grafos.deepClone(store.graph)
        : await this.loadCaseData(caseId);
      const baseGraph = rawData || window.Grafos.createEmptyGraph();
      const copyTitle = `${entry.title || baseGraph.projectTitle || 'Caso'} (Copia)`;
      return this.createCase(copyTitle, baseGraph, { open, folderId: entry.folderId || null });
    }

    async renameCase(caseId, newTitle) {
      const clean = String(newTitle || '').trim();
      if (!clean) return;
      const entry = this.meta.cases.find(c => c.id === caseId);
      if (entry) {
        entry.title = clean;
        entry.updatedAt = new Date().toISOString();
        this.saveMeta();
      }
      const store = window.Grafos.Store;
      if (store.loadedCaseId === caseId) {
        store.graph.projectTitle = clean;
        store.scheduleSave();
      } else {
        const data = await this.loadCaseData(caseId);
        if (data) {
          data.projectTitle = clean;
          await this.saveCaseData(caseId, data);
        }
      }
    }

    togglePinCase(caseId) {
      const entry = this.meta.cases.find(c => c.id === caseId);
      if (!entry) return false;
      entry.pinned = !entry.pinned;
      this.saveMeta();
      return entry.pinned;
    }

    moveCaseToFolder(caseId, folderId) {
      const entry = this.meta.cases.find(c => c.id === caseId);
      if (!entry) return;
      entry.folderId = folderId || null;
      entry.updatedAt = new Date().toISOString();
      this.saveMeta();
    }

    // Soft-delete -> moves case to Trash ("Papelera")
    async trashCase(caseId) {
      const entry = this.meta.cases.find(c => c.id === caseId);
      if (!entry) return false;
      const store = window.Grafos.Store;
      if (store.loadedCaseId === caseId) {
        await this.saveCaseData(caseId, store.graph);
        store.loadedCaseId = null;
        this.meta.activeId = null;
        store.loadGraph(window.Grafos.createEmptyGraph(), false);
        store.undoStack = [];
        store.redoStack = [];
      }
      entry.trashedAt = new Date().toISOString();
      entry.pinned = false;
      this.saveMeta();
      return true;
    }

    restoreCase(caseId) {
      const entry = this.meta.cases.find(c => c.id === caseId);
      if (!entry) return false;
      entry.trashedAt = null;
      if (entry.folderId && !this.meta.folders.some(f => f.id === entry.folderId)) {
        entry.folderId = null;
      }
      entry.updatedAt = new Date().toISOString();
      this.saveMeta();
      return true;
    }

    async deleteCase(caseId) {
      // Backwards-compatible hard delete helper used by permanent deletion
      this.meta.cases = this.meta.cases.filter(c => c.id !== caseId);
      const store = window.Grafos.Store;
      if (store.db) {
        try {
          const tx = store.db.transaction('projects', 'readwrite');
          tx.objectStore('projects').delete(`case_${caseId}`);
        } catch { /* ignore */ }
      }
      try { localStorage.removeItem(`grafos_case_${caseId}`); } catch { /* ignore */ }
      if (store.loadedCaseId === caseId) {
        store.loadedCaseId = null;
        this.meta.activeId = null;
        store.loadGraph(window.Grafos.createEmptyGraph(), false);
      }
      this.saveMeta();
      return true;
    }

    async emptyTrash() {
      const trashed = this.getTrashedCases();
      for (const c of trashed) {
        await this.deleteCase(c.id);
      }
      return trashed.length;
    }

    // Folder Management
    createFolder(name, color = '#22d3ee') {
      const clean = String(name || '').trim();
      if (!clean) return null;
      this.meta.folders = this.meta.folders || [];
      const fld = {
        id: window.Grafos.uid('fld'),
        name: clean,
        color: color || '#22d3ee',
        createdAt: new Date().toISOString()
      };
      this.meta.folders.push(fld);
      this.saveMeta();
      return fld;
    }

    renameFolder(folderId, newName) {
      const clean = String(newName || '').trim();
      if (!clean) return;
      const fld = (this.meta.folders || []).find(f => f.id === folderId);
      if (!fld) return;
      fld.name = clean;
      this.saveMeta();
    }

    deleteFolder(folderId) {
      this.meta.folders = (this.meta.folders || []).filter(f => f.id !== folderId);
      this.meta.cases.forEach(c => {
        if (c.folderId === folderId) c.folderId = null;
      });
      this.saveMeta();
    }

    getCustomTemplates() {
      try {
        const raw = localStorage.getItem(CUSTOM_TPL_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    }

    saveCustomTemplate(name, graph) {
      const list = this.getCustomTemplates();
      const copy = window.Grafos.deepClone(graph);
      copy.snapshots = [];
      list.unshift({
        id: window.Grafos.uid('tpl'),
        name: name || graph.projectTitle || 'Plantilla Personalizada',
        createdAt: new Date().toISOString(),
        graph: copy
      });
      localStorage.setItem(CUSTOM_TPL_KEY, JSON.stringify(list.slice(0, 20)));
    }

    deleteCustomTemplate(tplId) {
      const list = this.getCustomTemplates().filter(t => t.id !== tplId);
      localStorage.setItem(CUSTOM_TPL_KEY, JSON.stringify(list));
    }

    /**
     * Export the entire workspace (folders, active & trashed cases, payloads, custom templates).
     */
    async exportWorkspaceBundle() {
      const store = window.Grafos.Store;
      if (store?.loadedCaseId && store.graph) {
        this.syncCurrentCaseTitle(store.graph.projectTitle, store.graph);
      }
      const metaClone = window.Grafos.deepClone({
        activeId: this.meta.activeId ?? null,
        folders: this.getFolders(),
        cases: Array.isArray(this.meta.cases) ? this.meta.cases : []
      });

      const casePayloads = {};
      for (const c of metaClone.cases) {
        const raw = (store && store.loadedCaseId === c.id)
          ? store.graph
          : await this.loadCaseData(c.id);
        if (raw) {
          casePayloads[c.id] = window.Grafos.deepClone(raw);
        } else {
          const fallback = window.Grafos.createEmptyGraph();
          fallback.projectTitle = c.title || fallback.projectTitle;
          casePayloads[c.id] = fallback;
        }
      }

      const customTemplates = window.Grafos.deepClone(this.getCustomTemplates());
      return {
        format: 'grafos-workspace-v1',
        exportedAt: new Date().toISOString(),
        meta: metaClone,
        casePayloads,
        customTemplates
      };
    }

    /**
     * Import a workspace bundle in 'merge' (default) or 'replace' mode.
     */
    async importWorkspaceBundle(bundleObj, { mode = 'merge' } = {}) {
      if (!bundleObj || bundleObj.format !== 'grafos-workspace-v1') {
        throw new Error('Bundle de workspace inválido: se esperaba formato grafos-workspace-v1.');
      }

      const store = window.Grafos.Store;
      const inMeta = (bundleObj.meta && typeof bundleObj.meta === 'object') ? bundleObj.meta : {};
      const inFolders = Array.isArray(inMeta.folders) ? inMeta.folders : [];
      const inCases = Array.isArray(inMeta.cases) ? inMeta.cases : [];
      const payloads = (bundleObj.casePayloads && typeof bundleObj.casePayloads === 'object') ? bundleObj.casePayloads : {};
      const inTemplates = Array.isArray(bundleObj.customTemplates) ? bundleObj.customTemplates : [];

      if (mode === 'replace') {
        const prevCases = Array.isArray(this.meta.cases) ? this.meta.cases : [];
        for (const prev of prevCases) {
          if (store?.db) {
            try {
              await new Promise((resolve) => {
                const t = setTimeout(resolve, 250);
                const tx = store.db.transaction('projects', 'readwrite');
                tx.objectStore('projects').delete(`case_${prev.id}`);
                tx.oncomplete = () => { clearTimeout(t); resolve(); };
                tx.onerror = () => { clearTimeout(t); resolve(); };
              });
            } catch { /* ignore */ }
          }
          try { localStorage.removeItem(`grafos_case_${prev.id}`); } catch { /* ignore */ }
        }

        if (store) {
          store.loadedCaseId = null;
          if (typeof store.loadGraph === 'function') {
            store.loadGraph(window.Grafos.createEmptyGraph(), false);
          }
          store.undoStack = [];
          store.redoStack = [];
        }

        this.meta = {
          activeId: null,
          folders: inFolders
            .filter(f => f && typeof f === 'object')
            .map(f => ({
              id: f.id || window.Grafos.uid('fld'),
              name: String(f.name || 'Carpeta'),
              color: f.color || '#22d3ee',
              createdAt: f.createdAt || new Date().toISOString()
            })),
          cases: inCases
            .filter(c => c && typeof c === 'object')
            .map(c => ({
              folderId: null,
              pinned: false,
              trashedAt: null,
              stats: { nodes: 0, edges: 0, evidences: 0, highRisk: 0, tlpRed: 0 },
              ...window.Grafos.deepClone(c),
              id: c.id || window.Grafos.uid('case')
            }))
        };
        this.saveMeta();

        let casesImported = 0;
        for (const c of this.meta.cases) {
          const rawPayload = payloads[c.id];
          const graphObj = rawPayload
            ? window.Grafos.deepClone(rawPayload)
            : Object.assign(window.Grafos.createEmptyGraph(), { projectTitle: c.title || 'Caso' });
          await this.saveCaseData(c.id, graphObj);
          casesImported++;
        }

        const restoredTpls = window.Grafos.deepClone(inTemplates.filter(t => t && typeof t === 'object'));
        try {
          localStorage.setItem(CUSTOM_TPL_KEY, JSON.stringify(restoredTpls));
        } catch { /* ignore */ }

        return {
          casesImported,
          foldersImported: this.meta.folders.length,
          templatesImported: restoredTpls.length
        };
      }

      // Merge mode
      this.meta.folders = Array.isArray(this.meta.folders) ? this.meta.folders : [];
      this.meta.cases = Array.isArray(this.meta.cases) ? this.meta.cases : [];

      const existingFolderIds = new Set(this.meta.folders.map(f => f.id));
      const folderIdMap = {};
      let foldersImported = 0;

      for (const inFld of inFolders) {
        if (!inFld || typeof inFld !== 'object') continue;
        const cleanName = String(inFld.name || '').trim();
        const existingMatch = cleanName
          ? this.meta.folders.find(f => String(f.name || '').trim().toLowerCase() === cleanName.toLowerCase())
          : null;
        if (existingMatch) {
          if (inFld.id) folderIdMap[inFld.id] = existingMatch.id;
        } else {
          let newFldId = window.Grafos.uid('fld');
          while (existingFolderIds.has(newFldId)) newFldId = window.Grafos.uid('fld');
          existingFolderIds.add(newFldId);
          this.meta.folders.push({
            id: newFldId,
            name: cleanName || 'Carpeta Importada',
            color: inFld.color || '#22d3ee',
            createdAt: inFld.createdAt || new Date().toISOString()
          });
          if (inFld.id) folderIdMap[inFld.id] = newFldId;
          foldersImported++;
        }
      }

      const existingCaseIds = new Set(this.meta.cases.map(c => c.id));
      const now = new Date().toISOString();
      let casesImported = 0;

      for (const inCase of inCases) {
        if (!inCase || typeof inCase !== 'object') continue;
        let newCaseId = window.Grafos.uid('case');
        while (existingCaseIds.has(newCaseId)) newCaseId = window.Grafos.uid('case');
        existingCaseIds.add(newCaseId);

        const clonedEntry = window.Grafos.deepClone(inCase);
        const mappedFolderId = (clonedEntry.folderId && folderIdMap[clonedEntry.folderId])
          ? folderIdMap[clonedEntry.folderId]
          : null;

        const newEntry = {
          pinned: false,
          trashedAt: null,
          stats: { nodes: 0, edges: 0, evidences: 0, highRisk: 0, tlpRed: 0 },
          createdAt: now,
          updatedAt: now,
          title: 'Caso Importado',
          ...clonedEntry,
          id: newCaseId,
          folderId: mappedFolderId
        };
        this.meta.cases.push(newEntry);

        const rawPayload = payloads[inCase.id];
        const graphObj = rawPayload
          ? window.Grafos.deepClone(rawPayload)
          : Object.assign(window.Grafos.createEmptyGraph(), { projectTitle: newEntry.title });
        await this.saveCaseData(newCaseId, graphObj);
        casesImported++;
      }
      this.saveMeta();

      const existingTpls = this.getCustomTemplates();
      const existingTplIds = new Set(existingTpls.map(t => t.id).filter(Boolean));
      const existingTplNames = new Set(existingTpls.map(t => String(t.name || '').trim().toLowerCase()).filter(Boolean));
      const mergedTpls = [...existingTpls];
      let templatesImported = 0;

      for (const tpl of inTemplates) {
        if (!tpl || typeof tpl !== 'object') continue;
        const normName = String(tpl.name || '').trim().toLowerCase();
        if ((tpl.id && existingTplIds.has(tpl.id)) || (normName && existingTplNames.has(normName))) {
          continue;
        }
        const copy = window.Grafos.deepClone(tpl);
        if (!copy.id || existingTplIds.has(copy.id)) copy.id = window.Grafos.uid('tpl');
        existingTplIds.add(copy.id);
        if (normName) existingTplNames.add(normName);
        mergedTpls.push(copy);
        templatesImported++;
      }
      try {
        localStorage.setItem(CUSTOM_TPL_KEY, JSON.stringify(mergedTpls));
      } catch { /* ignore */ }

      return { casesImported, foldersImported, templatesImported };
    }

    /**
     * Case-insensitive search across all non-trashed cases and their node metadata.
     */
    async searchAcrossAllCases(query) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return [];

      const store = window.Grafos.Store;
      const activeCases = this.getActiveCases();
      const MAX_MATCHES_PER_CASE = 10;
      const results = [];

      for (const c of activeCases) {
        const graph = (store && store.loadedCaseId === c.id)
          ? store.graph
          : await this.loadCaseData(c.id);

        const titleStr = `${c.title || ''} ${graph?.projectTitle || ''}`.toLowerCase();
        const titleMatched = titleStr.includes(q);
        const matches = [];

        const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (nodeMatchesQuery(n, q)) {
            matches.push({
              nodeId: n.id,
              label: n.label || '',
              subtitle: n.subtitle || '',
              type: n.type || 'custom_node',
              tlp: n.tlp || 'CLEAR'
            });
            if (matches.length >= MAX_MATCHES_PER_CASE) break;
          }
        }

        if (titleMatched || matches.length > 0) {
          results.push({
            caseEntry: c,
            titleMatched,
            matches
          });
        }
      }

      return results;
    }
  }

  window.Grafos.Cases = new CaseManager();
  window.Grafos.BUILTIN_TEMPLATES = BUILTIN_TEMPLATES;
})();
