window.Grafos = window.Grafos || {};

(function () {
  const STORAGE_KEY = 'grafos_osint_current_v1';
  const DB_NAME = 'GrafosOfflineDB';
  const STORE_NAME = 'projects';
  const CACHE_STORE = 'osint_cache';
  const PROJECT_KEY = 'autosave_main';

  function uid(prefix = 'id') {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}_${window.crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function formatFileSize(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getFileExt(name) {
    const parts = String(name || '').split('.');
    if (parts.length < 2) return 'FILE';
    return parts.pop().slice(0, 6).toUpperCase() || 'FILE';
  }

  function getFileAccentColor(ext) {
    const e = String(ext || '').toUpperCase();
    if (e === 'JSON' || e === 'YAML' || e === 'YML' || e === 'TOML') return '#f59e0b';
    if (e === 'PY' || e === 'IPYNB') return '#38bdf8';
    if (e === 'HTML' || e === 'HTM' || e === 'XML' || e === 'SVG') return '#fb7185';
    if (e === 'JS' || e === 'TS' || e === 'JSX' || e === 'TSX') return '#eab308';
    if (e === 'CSV' || e === 'TSV' || e === 'SQL' || e === 'DB') return '#10b981';
    if (e === 'PDF' || e === 'DOC' || e === 'DOCX') return '#ef4444';
    if (e === 'SH' || e === 'BAT' || e === 'PS1') return '#2dd4bf';
    return '#818cf8';
  }

  const TEXT_EXTS = new Set([
    'JSON', 'HTML', 'HTM', 'PY', 'JS', 'TS', 'CSS', 'TXT', 'MD', 'CSV', 'TSV',
    'LOG', 'XML', 'YAML', 'YML', 'INI', 'CONF', 'CFG', 'ENV', 'SH', 'BAT', 'PS1',
    'SQL', 'C', 'CPP', 'H', 'JAVA', 'GO', 'RS', 'RB', 'PHP', 'PL', 'R', 'TOML'
  ]);

  function isTextFile(name, mimeType) {
    const ext = getFileExt(name);
    if (TEXT_EXTS.has(ext)) return true;
    if (!mimeType) return false;
    return mimeType.startsWith('text/') ||
      mimeType === 'application/json' ||
      mimeType === 'application/xml' ||
      mimeType === 'application/javascript' ||
      mimeType === 'application/x-python-code';
  }

  function readFilePayload(file) {
    return new Promise((resolve, reject) => {
      const bufReader = new FileReader();
      bufReader.onload = async () => {
        const buffer = bufReader.result;
        const sha256 = window.Grafos.OsintTools
          ? await window.Grafos.OsintTools.computeSha256FromBuffer(buffer)
          : '';
        const dataReader = new FileReader();
        dataReader.onload = () => {
          const dataUrl = String(dataReader.result || '');
          const ext = getFileExt(file.name);
          const textReadable = isTextFile(file.name, file.type) && file.size <= 2 * 1024 * 1024;
          if (!textReadable) {
            resolve({
              id: uid('att'),
              name: file.name || 'archivo',
              ext,
              size: file.size || 0,
              mimeType: file.type || 'application/octet-stream',
              sha256,
              textContent: null,
              dataUrl,
              addedAt: new Date().toISOString()
            });
            return;
          }
          const textReader = new FileReader();
          textReader.onload = () => {
            resolve({
              id: uid('att'),
              name: file.name || 'archivo',
              ext,
              size: file.size || 0,
              mimeType: file.type || 'text/plain',
              sha256,
              textContent: String(textReader.result ?? ''),
              dataUrl,
              addedAt: new Date().toISOString()
            });
          };
          textReader.onerror = () => resolve({
            id: uid('att'),
            name: file.name || 'archivo',
            ext,
            size: file.size || 0,
            mimeType: file.type || 'application/octet-stream',
            sha256,
            textContent: null,
            dataUrl,
            addedAt: new Date().toISOString()
          });
          textReader.readAsText(file);
        };
        dataReader.onerror = reject;
        dataReader.readAsDataURL(file);
      };
      bufReader.onerror = reject;
      bufReader.readAsArrayBuffer(file);
    });
  }

  function createEmptyGraph() {
    return {
      version: 1,
      projectTitle: 'Investigación Sin Título',
      nodes: [],
      edges: [],
      notes: [],
      groups: [],
      tasks: [],
      snapshots: [],
      ach: { hypotheses: [], evidenceIds: [], matrix: {} },
      storyboards: [],
      playbooks: null,
      auditLog: [],
      narrativeMd: '',
      viewport: { x: 0, y: 0, zoom: 1 }
    };
  }

  // Generate an offline demo PNG data URL using an HTML5 Canvas so the demo includes a sample screenshot without network requests
  function makeDemoScreenshotDataUrl() {
    try {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 270;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 480, 270);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(14, 14, 452, 28);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(28, 28, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(44, 28, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.beginPath(); ctx.arc(60, 28, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.fillText('captura_whois_panel_ejemplo.png', 82, 32);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 14px monospace';
      ctx.fillText('> REGISTRO MANUAL DE EVIDENCIA', 24, 72);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '12px monospace';
      ctx.fillText('Dominio:    acme-phantom-ops.example', 24, 102);
      ctx.fillText('IP Resol.:  198.51.100.42 (ASN 64512)', 24, 126);
      ctx.fillText('Cert SSL:   CN=*.acme-phantom-ops.example', 24, 150);
      ctx.fillText('Alias Adm:  @shadow_admin_07', 24, 174);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('Nota: Captura de ejemplo incrustada 100% offline', 24, 218);
      ctx.strokeStyle = '#334155';
      ctx.strokeRect(14, 50, 452, 200);
      return c.toDataURL('image/png');
    } catch (e) {
      return '';
    }
  }

  function createDemoGraph() {
    const demoShot = makeDemoScreenshotDataUrl();
    const g = createEmptyGraph();
    g.projectTitle = 'Caso Demo — Red de Infraestructura';
    g.tasks = [
      { id: 'tk1', text: 'Verificar coincidencia de certificado TLS en otros dominios', done: true },
      { id: 'tk2', text: 'Correlacionar teléfono de Telegram con wallet BTC', done: false }
    ];

    g.groups = [
      {
        id: 'grp_infra',
        x: -380,
        y: -230,
        width: 500,
        height: 410,
        label: 'Infraestructura Técnica',
        color: '#10b981',
        notes: 'Activos de red vinculados manualmente durante el análisis.'
      },
      {
        id: 'grp_actors',
        x: 165,
        y: -230,
        width: 410,
        height: 410,
        label: 'Identidades y Actores',
        color: '#38bdf8',
        notes: 'Personas, alias y canales de comunicación.'
      }
    ];

    g.nodes = [
      {
        id: 'n_domain',
        type: 'domain',
        label: 'acme-phantom.example',
        subtitle: 'Dominio Principal',
        x: -135,
        y: -120,
        color: '#10b981',
        shape: 'circle',
        size: 'lg',
        tlp: 'AMBER',
        bookmark: 'amber',
        risk: 75,
        eventDate: '2026-04-12',
        admiralty: 'B2',
        properties: [
          { key: 'Registrador', value: 'Example Registrar Ltd' },
          { key: 'Creación', value: '2026-04-12' }
        ],
        notes: 'Dominio detectado en el reporte inicial.',
        evidences: demoShot ? [{
          id: 'ev_1',
          dataUrl: demoShot,
          caption: 'Captura de panel de registro',
          createdAt: new Date().toISOString()
        }] : []
      },
      {
        id: 'n_ip',
        type: 'ipv4',
        label: '198.51.100.42',
        subtitle: 'Servidor VPS',
        x: -285,
        y: 85,
        color: '#10b981',
        shape: 'circle',
        size: 'md',
        tlp: 'AMBER',
        bookmark: 'none',
        risk: 60,
        eventDate: '2026-04-14',
        admiralty: 'B2',
        properties: [
          { key: 'Puertos', value: '22, 80, 443' },
          { key: 'ASN', value: 'AS64512' }
        ],
        notes: 'Resolución A del dominio principal.',
        evidences: []
      },
      {
        id: 'n_ssl',
        type: 'ssl_cert',
        label: 'Cert TLS #88F2',
        subtitle: 'SHA256: 9a4f...c12',
        x: 10,
        y: 85,
        color: '#10b981',
        shape: 'circle',
        size: 'md',
        tlp: 'GREEN',
        bookmark: 'none',
        risk: 30,
        properties: [{ key: 'Emisor', value: 'ZeroCA' }],
        notes: '',
        evidences: []
      },
      {
        id: 'n_alias',
        type: 'social_telegram',
        label: '@shadow_admin_07',
        subtitle: 'Telegram · ID 519204811',
        x: 270,
        y: -120,
        color: '#26A5E4',
        shape: 'circle',
        size: 'lg',
        tlp: 'RED',
        bookmark: 'red',
        risk: 90,
        eventDate: '2026-05-03',
        admiralty: 'A1',
        properties: [{ key: 'Plataforma', value: 'Telegram' }],
        socialData: {
          fields: {
            tg_id: '519204811',
            username: '@shadow_admin_07',
            display_name: 'S. Admin',
            phone: '+34 600 555 019',
            country: 'España (+34)',
            entity_kind: 'Usuario',
            profile_url: 'https://t.me/shadow_admin_07',
            last_seen: 'Recientemente',
            bio: 'Contacto operativo en canales privados.'
          },
          lists: {
            previous_usernames: [
              { a: '@phantom_ops_old', b: 'Usado en 2024-2025' },
              { a: '@s_adm_backup', b: 'Cuenta secundaria' }
            ],
            groups: [
              { a: 'Grupo InfraOps Privado', b: 'Actual · Admin' },
              { a: 'Canal Mercado Leaks', b: 'Anterior · Miembro (2025)' }
            ],
            linked_accounts: [
              { a: 'ops.contact@mail.example', b: 'Correo de recuperación' }
            ]
          }
        },
        notes: 'Mismo patrón de alias encontrado en metadatos.',
        evidences: [],
        attachments: []
      },
      {
        id: 'n_email',
        type: 'email',
        label: 'ops.contact@mail.example',
        subtitle: 'Correo de Recuperación',
        x: 270,
        y: 85,
        color: '#818cf8',
        shape: 'circle',
        size: 'md',
        tlp: 'AMBER',
        bookmark: 'blue',
        risk: 65,
        eventDate: '2026-04-18',
        admiralty: 'B2',
        properties: [],
        notes: 'Vinculado al registro del dominio y al alias.',
        evidences: []
      },
      {
        id: 'n_wallet',
        type: 'crypto_wallet',
        label: 'bc1q9x...7m2k',
        subtitle: 'BTC Wallet',
        x: 470,
        y: -15,
        color: '#eab308',
        shape: 'circle',
        size: 'md',
        tlp: 'RED',
        bookmark: 'amber',
        risk: 85,
        eventDate: '2026-05-09',
        admiralty: 'A2',
        properties: [{ key: 'Red', value: 'Bitcoin' }],
        cryptoData: {
          network: 'btc',
          address: 'bc1q9x0demo7m2k',
          cachedTxs: [
            { id: 'd1', timestamp: 1778338800, datetime: '2026-05-09 15:00:00', direction: 'in', from: '1DemoSrc', to: 'bc1q9x0demo7m2k', value: 0.42, valueText: '0.42 BTC' },
            { id: 'd2', timestamp: 1778346000, datetime: '2026-05-09 17:00:00', direction: 'out', from: 'bc1q9x0demo7m2k', to: 'bc1qCashout', value: 0.41, valueText: '0.41 BTC' },
            { id: 'd3', timestamp: 1778428800, datetime: '2026-05-10 16:00:00', direction: 'in', from: '1DemoSrc2', to: 'bc1q9x0demo7m2k', value: 0.15, valueText: '0.15 BTC' }
          ],
          cachedHoldings: []
        },
        notes: '',
        evidences: []
      }
    ];

    if (demoShot) {
      g.nodes.push({
        id: 'n_shot',
        type: 'screenshot_node',
        label: 'Captura: Registro Dominio',
        subtitle: 'Evidencia visual en lienzo',
        x: -135,
        y: 285,
        width: 245,
        height: 150,
        color: '#c084fc',
        shape: 'screenshot',
        size: 'md',
        tlp: 'AMBER',
        bookmark: 'purple',
        risk: 0,
        screenshotData: demoShot,
        properties: [],
        notes: 'Doble clic en la captura para ampliarla en pantalla completa.',
        evidences: []
      });
    }

    const demoFileText = JSON.stringify({
      dominio: 'acme-phantom.example',
      registros_a: ['198.51.100.42'],
      nameservers: ['ns1.example-dns.test', 'ns2.example-dns.test'],
      nota: 'Archivo JSON de ejemplo anexado offline (doble clic para inspeccionar)'
    }, null, 2);
    const demoFileDataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(demoFileText);

    g.nodes.push({
      id: 'n_file_demo',
      type: 'file_node',
      label: 'analisis_dns.json',
      subtitle: 'JSON · ' + formatFileSize(demoFileText.length),
      x: -395,
      y: 265,
      color: getFileAccentColor('JSON'),
      shape: 'file',
      size: 'md',
      tlp: 'AMBER',
      bookmark: 'blue',
      risk: 0,
      fileData: {
        name: 'analisis_dns.json',
        ext: 'JSON',
        size: demoFileText.length,
        mimeType: 'application/json',
        textContent: demoFileText,
        dataUrl: demoFileDataUrl,
        addedAt: new Date().toISOString()
      },
      properties: [],
      notes: 'Doble clic para ver el contenido del archivo o descargarlo.',
      evidences: [],
      attachments: []
    });

    g.edges = [
      { id: 'e_1', source: 'n_domain', target: 'n_ip', label: 'Resuelve a (A)', direction: 'directed', style: 'solid', curve: 'curved', color: '#10b981', width: 2, weight: 90, notes: '' },
      { id: 'e_2', source: 'n_domain', target: 'n_ssl', label: 'Usa Certificado', direction: 'directed', style: 'dashed', curve: 'curved', color: '#34d399', width: 1.8, weight: 80, notes: '' },
      { id: 'e_3', source: 'n_domain', target: 'n_email', label: 'Registrado con', direction: 'directed', style: 'solid', curve: 'curved', color: '#818cf8', width: 2, weight: 75, notes: '' },
      { id: 'e_4', source: 'n_alias', target: 'n_email', label: 'Controla buzón', direction: 'bidirectional', style: 'solid', curve: 'curved', color: '#f43f5e', width: 2.2, weight: 95, notes: '' },
      { id: 'e_5', source: 'n_alias', target: 'n_wallet', label: 'Recibe pagos', direction: 'directed', style: 'solid', curve: 'curved', color: '#eab308', width: 2, weight: 70, notes: '' },
      { id: 'e_6', source: 'n_alias', target: 'n_domain', label: 'Administra', direction: 'directed', style: 'dotted', curve: 'curved', color: '#f97316', width: 2, weight: 85, notes: '' },
      { id: 'e_8', source: 'n_file_demo', target: 'n_ip', label: 'Datos de', direction: 'directed', style: 'dashed', curve: 'curved', color: '#f59e0b', width: 1.6, weight: 80, notes: '' }
    ];

    if (demoShot) {
      g.edges.push({
        id: 'e_7', source: 'n_shot', target: 'n_domain', label: 'Evidencia de', direction: 'directed', style: 'dashed', curve: 'curved', color: '#c084fc', width: 1.6, weight: 100, notes: ''
      });
    }

    g.notes = [
      {
        id: 'note_1',
        x: 200,
        y: 215,
        width: 265,
        height: 155,
        title: 'Hipótesis de Trabajo',
        text: '• Confirmar si la IP 198.51.100.42 comparte certificado con otros subdominios.\n• Puedes pegar más capturas con Ctrl+V directamente en el lienzo.',
        color: '#fef08a'
      }
    ];

    g.ach = {
      hypotheses: [
        { id: 'h_op', title: 'H1: @shadow_admin_07 opera la infraestructura y cobra pagos' },
        { id: 'h_resell', title: 'H2: @shadow_admin_07 solo revende hosting de terceros' }
      ],
      evidenceIds: ['n_domain', 'n_alias', 'n_wallet'],
      matrix: {
        n_domain: { h_op: 'confirm', h_resell: 'neutral' },
        n_alias: { h_op: 'confirm', h_resell: 'refute' },
        n_wallet: { h_op: 'confirm', h_resell: 'refute' }
      }
    };

    g.storyboards = [
      {
        id: 'sb_1',
        title: '1. Infraestructura Técnica Inicial',
        description: 'Dominio acme-phantom.example resolviendo a VPS 198.51.100.42 con certificado TLS compartido.',
        nodeIds: ['n_domain', 'n_ip', 'n_ssl'],
        focusCenter: { x: -135, y: -15, zoom: 1.0 }
      },
      {
        id: 'sb_2',
        title: '2. Atribución y Flujo Financiero',
        description: 'El alias @shadow_admin_07 controla el buzón de registro y recibe pagos en la wallet BTC bc1q9x...7m2k.',
        nodeIds: ['n_alias', 'n_email', 'n_wallet'],
        focusCenter: { x: 335, y: -15, zoom: 1.0 }
      }
    ];

    g.snapshots = [
      {
        id: 'snap_demo_base',
        name: 'Día 1 — Reconocimiento Inicial',
        createdAt: '2026-04-14T10:00:00.000Z',
        data: {
          projectTitle: g.projectTitle,
          nodes: deepClone(g.nodes.slice(0, 3)),
          edges: deepClone(g.edges.slice(0, 2)),
          notes: [],
          groups: deepClone(g.groups.slice(0, 1)),
          tasks: []
        }
      }
    ];

    g.auditLog = [
      { id: 'aud_1', ts: new Date().toISOString(), action: 'Caso Demo inicializado', detail: '8 entidades y 8 conexiones cargadas' }
    ];

    return g;
  }

  class Store {
    constructor() {
      this.graph = createEmptyGraph();
      this.loadedCaseId = null;
      this.undoStack = [];
      this.redoStack = [];
      this.maxHistory = 60;

      this.selection = {
        nodes: new Set(),
        edges: new Set(),
        notes: new Set(),
        groups: new Set()
      };

      this.tool = 'select'; // 'select' | 'connect' | 'note' | 'group'
      this.showGrid = true;
      this.snapToGrid = false;
      this.gridSize = 24;
      this.searchQuery = '';
      this.focusNodeIds = null; // null or Set of visible node ids
      this.redactMode = false;
      this.timelineFilter = { enabled: false, from: '', to: '' };
      this.timeLapse = { active: false, cutoff: '' };
      this.diffOverlay = null;
      this.highlightOverlay = null;
      this.presentationMode = false;
      this.layers = {
        groups: true,
        notes: true,
        screenshots: true,
        files: true,
        social: true,
        infra: true,
        people: true,
        other: true,
        highlightHighRisk: true,
        showDatesAndAdmiralty: true
      };
      this.favoriteTypes = this.loadFavorites();

      this.listeners = new Set();
      this.saveTimer = null;
      this.db = null;
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit(reason = 'change') {
      this.listeners.forEach(fn => {
        try { fn(reason, this); } catch (e) { console.error(e); }
      });
    }

    pushHistory() {
      const snap = deepClone({
        projectTitle: this.graph.projectTitle,
        nodes: this.graph.nodes,
        edges: this.graph.edges,
        notes: this.graph.notes,
        groups: this.graph.groups,
        tasks: this.graph.tasks || []
      });
      this.undoStack.push(snap);
      if (this.undoStack.length > this.maxHistory) {
        this.undoStack.shift();
      }
      this.redoStack = [];
      this.scheduleSave();
    }

    undo() {
      if (this.undoStack.length === 0) return false;
      const current = deepClone({
        projectTitle: this.graph.projectTitle,
        nodes: this.graph.nodes,
        edges: this.graph.edges,
        notes: this.graph.notes,
        groups: this.graph.groups,
        tasks: this.graph.tasks || []
      });
      this.redoStack.push(current);
      const prev = this.undoStack.pop();
      this.graph.projectTitle = prev.projectTitle;
      this.graph.nodes = prev.nodes;
      this.graph.edges = prev.edges;
      this.graph.notes = prev.notes;
      this.graph.groups = prev.groups;
      this.graph.tasks = Array.isArray(prev.tasks) ? prev.tasks : [];
      this.pruneSelection();
      this.scheduleSave();
      this.emit('history');
      return true;
    }

    redo() {
      if (this.redoStack.length === 0) return false;
      const current = deepClone({
        projectTitle: this.graph.projectTitle,
        nodes: this.graph.nodes,
        edges: this.graph.edges,
        notes: this.graph.notes,
        groups: this.graph.groups,
        tasks: this.graph.tasks || []
      });
      this.undoStack.push(current);
      const next = this.redoStack.pop();
      this.graph.projectTitle = next.projectTitle;
      this.graph.nodes = next.nodes;
      this.graph.edges = next.edges;
      this.graph.notes = next.notes;
      this.graph.groups = next.groups;
      this.graph.tasks = Array.isArray(next.tasks) ? next.tasks : [];
      this.pruneSelection();
      this.scheduleSave();
      this.emit('history');
      return true;
    }

    pruneSelection() {
      const nodeIds = new Set(this.graph.nodes.map(n => n.id));
      const edgeIds = new Set(this.graph.edges.map(e => e.id));
      const noteIds = new Set(this.graph.notes.map(n => n.id));
      const groupIds = new Set(this.graph.groups.map(g => g.id));
      this.selection.nodes.forEach(id => { if (!nodeIds.has(id)) this.selection.nodes.delete(id); });
      this.selection.edges.forEach(id => { if (!edgeIds.has(id)) this.selection.edges.delete(id); });
      this.selection.notes.forEach(id => { if (!noteIds.has(id)) this.selection.notes.delete(id); });
      this.selection.groups.forEach(id => { if (!groupIds.has(id)) this.selection.groups.delete(id); });
    }

    clearSelection() {
      this.selection.nodes.clear();
      this.selection.edges.clear();
      this.selection.notes.clear();
      this.selection.groups.clear();
    }

    selectSingle(kind, id) {
      this.clearSelection();
      if (id && this.selection[kind]) {
        this.selection[kind].add(id);
      }
      this.emit('selection');
    }

    toggleSelect(kind, id) {
      if (!id || !this.selection[kind]) return;
      if (this.selection[kind].has(id)) {
        this.selection[kind].delete(id);
      } else {
        this.selection[kind].add(id);
      }
      this.emit('selection');
    }

    getSelectionCount() {
      return this.selection.nodes.size + this.selection.edges.size +
        this.selection.notes.size + this.selection.groups.size;
    }

    getNode(id) {
      return this.graph.nodes.find(n => n.id === id);
    }

    getEdge(id) {
      return this.graph.edges.find(e => e.id === id);
    }

    getNote(id) {
      return this.graph.notes.find(n => n.id === id);
    }

    getGroup(id) {
      return this.graph.groups.find(g => g.id === id);
    }

    snap(val) {
      if (!this.snapToGrid) return Math.round(val);
      return Math.round(val / this.gridSize) * this.gridSize;
    }

    addNode(opts = {}) {
      this.pushHistory();
      const typeInfo = window.Grafos.Icons.TYPE_MAP[opts.type] || window.Grafos.Icons.TYPE_MAP.custom_node;
      const isShot = opts.type === 'screenshot_node' || Boolean(opts.screenshotData);
      const isFile = opts.type === 'file_node' || Boolean(opts.fileData);
      const fileExt = opts.fileData?.ext || 'FILE';
      const node = {
        id: opts.id || uid('n'),
        type: isShot ? 'screenshot_node' : (isFile ? 'file_node' : (opts.type || 'custom_node')),
        label: opts.label || (isShot ? 'Captura de Pantalla' : (isFile ? (opts.fileData?.name || 'Archivo') : typeInfo.label)),
        subtitle: opts.subtitle || (isFile ? `${fileExt} · ${formatFileSize(opts.fileData?.size || 0)}` : ''),
        x: this.snap(opts.x ?? 0),
        y: this.snap(opts.y ?? 0),
        width: opts.width || (isShot ? 240 : undefined),
        height: opts.height || (isShot ? 150 : undefined),
        color: opts.color || (isShot ? '#c084fc' : (isFile ? getFileAccentColor(fileExt) : typeInfo.color)),
        shape: opts.shape || (isShot ? 'screenshot' : (isFile ? 'file' : 'circle')),
        size: opts.size || 'md',
        customIcon: opts.customIcon || '',
        screenshotData: opts.screenshotData || '',
        fileData: opts.fileData ? deepClone(opts.fileData) : null,
        tlp: opts.tlp || 'CLEAR',
        bookmark: opts.bookmark || 'none',
        risk: opts.risk ?? 0,
        eventDate: opts.eventDate || '',
        admiralty: opts.admiralty || '',
        sensitive: Boolean(opts.sensitive),
        exif: opts.exif ? deepClone(opts.exif) : null,
        sha256: opts.sha256 || '',
        tasks: Array.isArray(opts.tasks) ? deepClone(opts.tasks) : [],
        properties: Array.isArray(opts.properties) ? deepClone(opts.properties) : [],
        notes: opts.notes || '',
        evidences: Array.isArray(opts.evidences) ? deepClone(opts.evidences) : [],
        attachments: Array.isArray(opts.attachments) ? deepClone(opts.attachments) : [],
        socialData: opts.socialData ? deepClone(opts.socialData) : null,
        cryptoData: opts.cryptoData ? deepClone(opts.cryptoData) : null,
        osintMeta: opts.osintMeta ? deepClone(opts.osintMeta) : null
      };
      this.graph.nodes.push(node);
      window.Grafos.Intel?.recordAudit(this.graph, 'Entidad añadida', `${node.label} (${node.type})`);
      this.selectSingle('nodes', node.id);
      this.scheduleSave();
      this.emit('graph');
      return node;
    }

    addEdge(sourceId, targetId, opts = {}) {
      if (!sourceId || !targetId || sourceId === targetId) return null;
      if (!this.getNode(sourceId) || !this.getNode(targetId)) return null;
      this.pushHistory();
      const edge = {
        id: opts.id || uid('e'),
        source: sourceId,
        target: targetId,
        label: opts.label ?? 'Conectado a',
        direction: opts.direction || 'directed',
        style: opts.style || 'solid',
        curve: opts.curve || 'curved',
        color: opts.color || '#64748b',
        width: opts.width || 2,
        weight: opts.weight ?? 50,
        eventDate: opts.eventDate || '',
        admiralty: opts.admiralty || '',
        notes: opts.notes || ''
      };
      this.graph.edges.push(edge);
      this.selectSingle('edges', edge.id);
      this.scheduleSave();
      this.emit('graph');
      return edge;
    }

    addNote(opts = {}) {
      this.pushHistory();
      const note = {
        id: opts.id || uid('note'),
        x: this.snap(opts.x ?? 0),
        y: this.snap(opts.y ?? 0),
        width: opts.width || 220,
        height: opts.height || 130,
        title: opts.title || 'Anotación',
        text: opts.text || 'Escribe aquí tus observaciones...',
        color: opts.color || '#fef08a'
      };
      this.graph.notes.push(note);
      this.selectSingle('notes', note.id);
      this.scheduleSave();
      this.emit('graph');
      return note;
    }

    addGroup(opts = {}) {
      this.pushHistory();
      const group = {
        id: opts.id || uid('grp'),
        x: this.snap(opts.x ?? -150),
        y: this.snap(opts.y ?? -110),
        width: opts.width || 320,
        height: opts.height || 230,
        label: opts.label || 'Grupo / Clúster',
        color: opts.color || '#38bdf8',
        notes: opts.notes || ''
      };
      this.graph.groups.push(group);
      this.selectSingle('groups', group.id);
      this.scheduleSave();
      this.emit('graph');
      return group;
    }

    deleteSelection() {
      if (this.getSelectionCount() === 0) return;
      this.pushHistory();
      const delNodes = this.selection.nodes;
      const delEdges = this.selection.edges;
      const delNotes = this.selection.notes;
      const delGroups = this.selection.groups;

      this.graph.nodes = this.graph.nodes.filter(n => !delNodes.has(n.id));
      this.graph.edges = this.graph.edges.filter(
        e => !delEdges.has(e.id) && !delNodes.has(e.source) && !delNodes.has(e.target)
      );
      this.graph.notes = this.graph.notes.filter(n => !delNotes.has(n.id));
      this.graph.groups = this.graph.groups.filter(g => !delGroups.has(g.id));

      this.clearSelection();
      window.Grafos.Intel?.recordAudit(this.graph, 'Grafo fusionado', `+${(data.nodes || []).length} nodos, +${(data.edges || []).length} conexiones`);
      this.scheduleSave();
      this.emit('graph');
    }

    duplicateSelection() {
      if (this.getSelectionCount() === 0) return;
      this.pushHistory();
      const idMap = {};
      const newNodes = [];
      const newNotes = [];
      const newGroups = [];

      this.selection.nodes.forEach(nid => {
        const orig = this.getNode(nid);
        if (!orig) return;
        const copy = deepClone(orig);
        copy.id = uid('n');
        copy.x += 40;
        copy.y += 40;
        idMap[orig.id] = copy.id;
        this.graph.nodes.push(copy);
        newNodes.push(copy.id);
      });

      const newEdges = [];
      this.graph.edges.forEach(e => {
        if (idMap[e.source] && idMap[e.target]) {
          const ce = deepClone(e);
          ce.id = uid('e');
          ce.source = idMap[e.source];
          ce.target = idMap[e.target];
          newEdges.push(ce);
        }
      });
      newEdges.forEach(ce => this.graph.edges.push(ce));

      this.selection.notes.forEach(nid => {
        const orig = this.getNote(nid);
        if (!orig) return;
        const copy = deepClone(orig);
        copy.id = uid('note');
        copy.x += 40;
        copy.y += 40;
        this.graph.notes.push(copy);
        newNotes.push(copy.id);
      });

      this.selection.groups.forEach(gid => {
        const orig = this.getGroup(gid);
        if (!orig) return;
        const copy = deepClone(orig);
        copy.id = uid('grp');
        copy.x += 40;
        copy.y += 40;
        this.graph.groups.push(copy);
        newGroups.push(copy.id);
      });

      this.clearSelection();
      newNodes.forEach(id => this.selection.nodes.add(id));
      newNotes.forEach(id => this.selection.notes.add(id));
      newGroups.forEach(id => this.selection.groups.add(id));
      window.Grafos.Intel?.recordAudit(this.graph, 'Grafo fusionado', `+${(data.nodes || []).length} nodos, +${(data.edges || []).length} conexiones`);
      this.scheduleSave();
      this.emit('graph');
    }

    loadGraph(data, recordHistory = true) {
      if (recordHistory) this.pushHistory();
      const base = createEmptyGraph();
      this.graph = {
        version: 1,
        projectTitle: data.projectTitle || 'Investigación Importada',
        nodes: Array.isArray(data.nodes) ? data.nodes : [],
        edges: Array.isArray(data.edges) ? data.edges : [],
        notes: Array.isArray(data.notes) ? data.notes : [],
        groups: Array.isArray(data.groups) ? data.groups : [],
        tasks: Array.isArray(data.tasks) ? data.tasks : [],
        snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
        ach: data.ach && typeof data.ach === 'object' ? data.ach : { hypotheses: [], evidenceIds: [], matrix: {} },
        storyboards: Array.isArray(data.storyboards) ? data.storyboards : [],
        playbooks: Array.isArray(data.playbooks) ? data.playbooks : null,
        auditLog: Array.isArray(data.auditLog) ? data.auditLog : [],
        narrativeMd: typeof data.narrativeMd === 'string' ? data.narrativeMd : '',
        viewport: data.viewport || base.viewport
      };
      this.clearSelection();
      this.focusNodeIds = null;
      this.diffOverlay = null;
      this.highlightOverlay = null;
      this.timeLapse = { active: false, cutoff: '' };
      this.scheduleSave();
      this.emit('loaded');
    }

    mergeGraph(data) {
      this.pushHistory();
      const idMap = {};
      const offsetX = 60;
      const offsetY = 60;
      (data.nodes || []).forEach(n => {
        const copy = deepClone(n);
        const oldId = copy.id;
        copy.id = uid('n');
        copy.x = (copy.x || 0) + offsetX;
        copy.y = (copy.y || 0) + offsetY;
        idMap[oldId] = copy.id;
        this.graph.nodes.push(copy);
      });
      (data.edges || []).forEach(e => {
        if (idMap[e.source] && idMap[e.target]) {
          const copy = deepClone(e);
          copy.id = uid('e');
          copy.source = idMap[e.source];
          copy.target = idMap[e.target];
          this.graph.edges.push(copy);
        }
      });
      (data.notes || []).forEach(nt => {
        const copy = deepClone(nt);
        copy.id = uid('note');
        copy.x = (copy.x || 0) + offsetX;
        copy.y = (copy.y || 0) + offsetY;
        this.graph.notes.push(copy);
      });
      (data.groups || []).forEach(g => {
        const copy = deepClone(g);
        copy.id = uid('grp');
        copy.x = (copy.x || 0) + offsetX;
        copy.y = (copy.y || 0) + offsetY;
        this.graph.groups.push(copy);
      });
      window.Grafos.Intel?.recordAudit(this.graph, 'Grafo fusionado', `+${(data.nodes || []).length} nodos, +${(data.edges || []).length} conexiones`);
      this.scheduleSave();
      this.emit('graph');
    }

    // Open IndexedDB cleanly (read legacy autosave only for one-time migration)
    initStorage() {
      return new Promise(resolve => {
        let done = false;
        const finish = (legacyGraph = null) => {
          if (done) return;
          done = true;
          resolve(legacyGraph);
        };
        const timer = setTimeout(() => finish(null), 800);

        if (!window.indexedDB) {
          clearTimeout(timer);
          finish(this.readLegacyLocalStorage());
          return;
        }
        try {
          const req = window.indexedDB.open(DB_NAME, 2);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              db.createObjectStore(STORE_NAME);
            }
            if (!db.objectStoreNames.contains(CACHE_STORE)) {
              db.createObjectStore(CACHE_STORE);
            }
          };
          req.onsuccess = (e) => {
            clearTimeout(timer);
            this.db = e.target.result;
            if (done) return;
            try {
              const tx = this.db.transaction(STORE_NAME, 'readonly');
              const getReq = tx.objectStore(STORE_NAME).get(PROJECT_KEY);
              getReq.onsuccess = () => {
                const res = (getReq.result && typeof getReq.result === 'object') ? getReq.result : this.readLegacyLocalStorage();
                finish(res);
              };
              getReq.onerror = () => finish(this.readLegacyLocalStorage());
            } catch {
              finish(this.readLegacyLocalStorage());
            }
          };
          req.onerror = () => { clearTimeout(timer); finish(this.readLegacyLocalStorage()); };
          req.onblocked = () => { clearTimeout(timer); finish(this.readLegacyLocalStorage()); };
        } catch {
          clearTimeout(timer);
          finish(this.readLegacyLocalStorage());
        }
      });
    }

    readLegacyLocalStorage() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }

    loadFromLocalStorage() {
      const legacy = this.readLegacyLocalStorage();
      if (legacy) this.loadGraph(legacy, false);
    }

    scheduleSave() {
      const statusEl = document.getElementById('autosave-status');
      if (statusEl) statusEl.textContent = 'Guardando...';
      if (this.saveTimer) clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.persistNow(), 350);
    }

    loadFavorites() {
      try {
        const raw = localStorage.getItem('grafos_fav_types_v1');
        if (raw) return new Set(JSON.parse(raw));
      } catch { /* ignore */ }
      return new Set(['person', 'domain', 'ipv4', 'phone_num', 'email', 'social_telegram', 'social_whatsapp', 'social_instagram']);
    }

    toggleFavorite(typeId) {
      if (this.favoriteTypes.has(typeId)) this.favoriteTypes.delete(typeId);
      else this.favoriteTypes.add(typeId);
      try {
        localStorage.setItem('grafos_fav_types_v1', JSON.stringify([...this.favoriteTypes]));
      } catch { /* ignore */ }
    }

    mergeNodes(nodeIds) {
      const ids = [...nodeIds].filter(id => this.getNode(id));
      if (ids.length < 2) return null;
      this.pushHistory();

      const primary = this.getNode(ids[0]);
      const dropSet = new Set(ids.slice(1));

      ids.slice(1).forEach(oid => {
        const other = this.getNode(oid);
        if (!other) return;
        if (!primary.subtitle && other.subtitle) primary.subtitle = other.subtitle;
        if (other.notes) {
          primary.notes = primary.notes
            ? `${primary.notes}\n\n[Fusionado de ${other.label}]:\n${other.notes}`
            : other.notes;
        }
        primary.risk = Math.max(primary.risk || 0, other.risk || 0);
        primary.properties = [...(primary.properties || []), ...(other.properties || []), { key: 'Alias fusionado', value: other.label }];
        primary.evidences = [...(primary.evidences || []), ...(other.evidences || [])];
        primary.attachments = [...(primary.attachments || []), ...(other.attachments || [])];
        primary.tasks = [...(primary.tasks || []), ...(other.tasks || [])];
        if (!primary.eventDate && other.eventDate) primary.eventDate = other.eventDate;
        if (!primary.admiralty && other.admiralty) primary.admiralty = other.admiralty;

        if (other.socialData) {
          if (!primary.socialData) {
            primary.socialData = deepClone(other.socialData);
          } else {
            primary.socialData.fields = primary.socialData.fields || {};
            Object.entries(other.socialData.fields || {}).forEach(([fk, fv]) => {
              if (!primary.socialData.fields[fk] && fv) {
                primary.socialData.fields[fk] = fv;
              }
            });
            primary.socialData.lists = primary.socialData.lists || {};
            Object.entries(other.socialData.lists || {}).forEach(([lk, arr]) => {
              const cur = Array.isArray(primary.socialData.lists[lk]) ? primary.socialData.lists[lk] : [];
              primary.socialData.lists[lk] = [...cur, ...(Array.isArray(arr) ? arr : [])];
            });
          }
        }

        if (other.cryptoData) {
          if (!primary.cryptoData) {
            primary.cryptoData = deepClone(other.cryptoData);
          } else {
            ['address', 'network', 'entityTag', 'balance', 'contractName', 'firstSeen', 'lastSeen'].forEach(k => {
              if (!primary.cryptoData[k] && other.cryptoData[k]) primary.cryptoData[k] = other.cryptoData[k];
            });
          }
        }
        if (other.osintMeta && !primary.osintMeta) {
          primary.osintMeta = deepClone(other.osintMeta);
        }
      });

      // Rewire edges & remove self-loops/duplicates
      const seenPairs = new Set();
      const nextEdges = [];
      this.graph.edges.forEach(e => {
        if (dropSet.has(e.source)) e.source = primary.id;
        if (dropSet.has(e.target)) e.target = primary.id;
        if (e.source === e.target) return;
        const sig = `${e.source}->${e.target}::${e.label || ''}`;
        if (seenPairs.has(sig)) return;
        seenPairs.add(sig);
        nextEdges.push(e);
      });
      this.graph.edges = nextEdges;
      this.graph.nodes = this.graph.nodes.filter(n => !dropSet.has(n.id));

      window.Grafos.Intel?.recordAudit(this.graph, 'Nodos fusionados', `${ids.length} nodos combinados en "${primary.label}"`);
      this.selectSingle('nodes', primary.id);
      this.scheduleSave();
      this.emit('graph');
      return primary;
    }

    getOsintCache(key) {
      this._memOsintCache = this._memOsintCache || new Map();
      if (!this.db || !this.db.objectStoreNames.contains(CACHE_STORE)) {
        return Promise.resolve(this._memOsintCache.get(key) || null);
      }
      return new Promise(resolve => {
        try {
          const tx = this.db.transaction(CACHE_STORE, 'readonly');
          const req = tx.objectStore(CACHE_STORE).get(key);
          req.onsuccess = () => resolve(req.result || this._memOsintCache.get(key) || null);
          req.onerror = () => resolve(this._memOsintCache.get(key) || null);
        } catch {
          resolve(this._memOsintCache.get(key) || null);
        }
      });
    }

    setOsintCache(key, entry) {
      this._memOsintCache = this._memOsintCache || new Map();
      this._memOsintCache.set(key, entry);
      if (!this.db || !this.db.objectStoreNames.contains(CACHE_STORE)) {
        return Promise.resolve();
      }
      return new Promise(resolve => {
        try {
          const tx = this.db.transaction(CACHE_STORE, 'readwrite');
          tx.objectStore(CACHE_STORE).put(entry, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    clearOsintCache() {
      if (this._memOsintCache) this._memOsintCache.clear();
      if (!this.db || !this.db.objectStoreNames.contains(CACHE_STORE)) {
        return Promise.resolve();
      }
      return new Promise(resolve => {
        try {
          const tx = this.db.transaction(CACHE_STORE, 'readwrite');
          tx.objectStore(CACHE_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    getOsintCacheStats() {
      const memCount = this._memOsintCache ? this._memOsintCache.size : 0;
      if (!this.db || !this.db.objectStoreNames.contains(CACHE_STORE)) {
        return Promise.resolve({ count: memCount });
      }
      return new Promise(resolve => {
        try {
          const tx = this.db.transaction(CACHE_STORE, 'readonly');
          const req = tx.objectStore(CACHE_STORE).count();
          req.onsuccess = () => resolve({ count: req.result || 0 });
          req.onerror = () => resolve({ count: memCount });
        } catch {
          resolve({ count: memCount });
        }
      });
    }

    persistNow() {
      const statusEl = document.getElementById('autosave-status');
      if (!this.loadedCaseId) {
        const hasUnsavedContent = (this.graph.nodes?.length || 0) > 0 || (this.graph.notes?.length || 0) > 0 || (this.graph.groups?.length || 0) > 0;
        if (hasUnsavedContent && window.Grafos.Cases) {
          void window.Grafos.Cases.createCase(this.graph.projectTitle || 'Investigación Rápida', this.graph, { open: true }).then(() => {
            window.Grafos.UI?.updateAll();
          });
          return;
        }
        if (statusEl) statusEl.textContent = 'Hub de Proyectos';
        return;
      }
      const data = deepClone(this.graph);
      if (window.Grafos.Cases) {
        window.Grafos.Cases.syncCurrentCaseTitle(this.graph.projectTitle, data);
        window.Grafos.Cases.saveCaseData(this.loadedCaseId, data);
      }
      if (this.db) {
        try {
          const tx = this.db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(data, PROJECT_KEY);
          tx.oncomplete = () => {
            if (statusEl) statusEl.textContent = 'Guardado local (IndexedDB)';
          };
          return;
        } catch (e) { /* fallback */ }
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        if (statusEl) statusEl.textContent = 'Guardado local';
      } catch (e) {
        if (statusEl) statusEl.textContent = 'Memoria llena — exporta .grafos.json';
      }
    }
  }

  window.Grafos.uid = uid;
  window.Grafos.deepClone = deepClone;
  window.Grafos.createEmptyGraph = createEmptyGraph;
  window.Grafos.createDemoGraph = createDemoGraph;
  window.Grafos.Files = {
    formatFileSize,
    getFileExt,
    getFileAccentColor,
    isTextFile,
    readFilePayload
  };
  window.Grafos.Store = new Store();
})();
