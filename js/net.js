window.Grafos = window.Grafos || {};

(function () {
  const SETTINGS_KEY = 'grafos_osint_settings_v1';
  const LEGACY_CRYPTO_KEY = 'grafos_crypto_settings_v1';

  const DEFAULT_SETTINGS = {
    onlineMode: false,
    passiveOnly: true,
    // Crypto API keys
    etherscanKey: '',
    bscscanKey: '',
    moralisKey: '',
    noderealKey: '',
    alchemyKey: '',
    preferredProvider: 'auto',
    // General OSINT & Threat Intel API keys
    virustotalKey: '',
    abuseipdbKey: '',
    urlscanKey: '',
    shodanKey: '',
    ipinfoKey: '',
    hibpKey: '',
    abusechKey: ''
  };

  // Minimum interval (ms) per provider to avoid hitting free-tier rate limits
  const PROVIDER_MIN_INTERVAL_MS = {
    nominatim: 1100,
    virustotal: 15500,
    crtsh: 1500,
    hibp: 1600,
    github: 350,
    default: 120
  };

  const providerQueues = new Map();
  let proxyCache = null;

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY) || localStorage.getItem(LEGACY_CRYPTO_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_SETTINGS,
          onlineMode: Boolean(parsed.onlineMode),
          passiveOnly: parsed.passiveOnly === undefined ? true : Boolean(parsed.passiveOnly),
          etherscanKey: String(parsed.etherscanKey || '').trim(),
          bscscanKey: String(parsed.bscscanKey || '').trim(),
          moralisKey: String(parsed.moralisKey || '').trim(),
          noderealKey: String(parsed.noderealKey || '').trim(),
          alchemyKey: String(parsed.alchemyKey || '').trim(),
          preferredProvider: String(parsed.preferredProvider || 'auto'),
          virustotalKey: String(parsed.virustotalKey || '').trim(),
          abuseipdbKey: String(parsed.abuseipdbKey || '').trim(),
          urlscanKey: String(parsed.urlscanKey || '').trim(),
          shodanKey: String(parsed.shodanKey || '').trim(),
          ipinfoKey: String(parsed.ipinfoKey || '').trim(),
          hibpKey: String(parsed.hibpKey || '').trim(),
          abusechKey: String(parsed.abusechKey || '').trim()
        };
      }
    } catch { /* ignore */ }
    return { ...DEFAULT_SETTINGS };
  }

  function saveSettings(next) {
    const cur = loadSettings();
    const merged = { ...cur, ...(next || {}) };
    const clean = {
      onlineMode: Boolean(merged.onlineMode),
      passiveOnly: merged.passiveOnly === undefined ? true : Boolean(merged.passiveOnly),
      etherscanKey: String(merged.etherscanKey || '').trim(),
      bscscanKey: String(merged.bscscanKey || '').trim(),
      moralisKey: String(merged.moralisKey || '').trim(),
      noderealKey: String(merged.noderealKey || '').trim(),
      alchemyKey: String(merged.alchemyKey || '').trim(),
      preferredProvider: String(merged.preferredProvider || 'auto'),
      virustotalKey: String(merged.virustotalKey || '').trim(),
      abuseipdbKey: String(merged.abuseipdbKey || '').trim(),
      urlscanKey: String(merged.urlscanKey || '').trim(),
      shodanKey: String(merged.shodanKey || '').trim(),
      ipinfoKey: String(merged.ipinfoKey || '').trim(),
      hibpKey: String(merged.hibpKey || '').trim(),
      abusechKey: String(merged.abusechKey || '').trim()
    };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
    } catch { /* ignore */ }
    return clean;
  }

  async function detectProxy(force = false) {
    if (!force && proxyCache !== null) return proxyCache;
    if (!window.location?.protocol?.startsWith('http')) {
      proxyCache = false;
      return false;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1200);
      const res = await fetch('/api/health', { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) {
        proxyCache = false;
        return false;
      }
      const data = await res.json();
      proxyCache = Boolean(data && data.proxy);
    } catch {
      proxyCache = false;
    }
    return proxyCache;
  }

  function scheduleRateLimit(providerKey) {
    const k = providerKey || 'default';
    const minInterval = PROVIDER_MIN_INTERVAL_MS[k] || PROVIDER_MIN_INTERVAL_MS.default;
    const state = providerQueues.get(k) || { chain: Promise.resolve(), lastAt: 0 };
    const next = state.chain.then(async () => {
      const wait = Math.max(0, state.lastAt + minInterval - Date.now());
      if (wait > 0) await new Promise(r => setTimeout(r, wait));
      state.lastAt = Date.now();
    });
    state.chain = next.catch(() => {});
    providerQueues.set(k, state);
    return next;
  }

  function assertOnline() {
    const settings = loadSettings();
    if (!settings.onlineMode) {
      const err = new Error('Modo Offline activo. Activa el Modo Online para realizar consultas externas.');
      err.code = 'OFFLINE_MODE';
      throw err;
    }
    return settings;
  }

  function checkNodeOpsec(node, { isDirectTarget = false, providerLabel = 'API externa' } = {}) {
    const settings = assertOnline();
    if (isDirectTarget && settings.passiveOnly) {
      const err = new Error('El modo "Solo fuentes pasivas" está activo. Desactívalo en Configuración Online si deseas conectar directamente con el servidor objetivo.');
      err.code = 'PASSIVE_ONLY';
      throw err;
    }
    if (node && (node.tlp === 'RED' || node.sensitive)) {
      const ok = typeof window.confirm === 'function'
        ? window.confirm(`OPSEC: El nodo "${node.label}" está marcado como ${node.tlp === 'RED' ? 'TLP:RED' : 'Dato Sensible'}.\n\n¿Confirmas enviar este indicador a ${providerLabel}?`)
        : true;
      if (!ok) {
        const err = new Error('Consulta cancelada por política OPSEC (TLP:RED / Sensible).');
        err.code = 'OPSEC_CANCELLED';
        throw err;
      }
    }
  }

  async function executeFetch(url, opts = {}) {
    const settings = assertOnline();
    const method = (opts.method || 'GET').toUpperCase();
    const headers = opts.headers || {};
    const body = opts.body ?? null;
    const allowDynamicHost = Boolean(opts.allowDynamicHost);
    const responseMode = opts.responseMode || 'raw'; // 'raw' | 'text' | 'base64'
    const timeoutMs = Number(opts.timeoutMs) || 20000;

    if (allowDynamicHost && settings.passiveOnly) {
      const err = new Error('Modo "Solo fuentes pasivas" activo: bloqueada la conexión directa al host objetivo.');
      err.code = 'PASSIVE_ONLY';
      throw err;
    }

    if (opts.rateLimitKey) {
      await scheduleRateLimit(opts.rateLimitKey);
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    if (opts.signal) {
      opts.signal.addEventListener('abort', () => ctrl.abort(), { once: true });
    }

    try {
      const hasProxy = await detectProxy();
      if (hasProxy) {
        const resp = await fetch('/api/proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            url,
            method,
            headers,
            body,
            allowDynamicHost,
            responseMode
          })
        });
        const text = await resp.text();
        let parsed = null;
        try { parsed = JSON.parse(text); } catch { /* raw text */ }

        if (!resp.ok) {
          const msg = parsed?.error || parsed?.message || `HTTP ${resp.status} desde ${new URL(url).hostname}`;
          const err = new Error(msg);
          err.status = resp.status;
          throw err;
        }
        if (responseMode === 'text' || responseMode === 'base64') {
          return parsed;
        }
        if (opts.rawText) return text;
        if (parsed !== null) return parsed;
        throw new Error(`Respuesta no JSON (${resp.status}) desde ${new URL(url).hostname}`);
      }

      // Direct browser fetch (when running without launch.py)
      const fetchOpts = {
        method,
        headers: { Accept: 'application/json, text/plain, */*', ...headers },
        signal: ctrl.signal
      };
      if (method === 'POST' && body !== null) {
        fetchOpts.body = typeof body === 'string' ? body : JSON.stringify(body);
        if (!fetchOpts.headers['Content-Type']) fetchOpts.headers['Content-Type'] = 'application/json';
      }
      const resp = await fetch(url, fetchOpts);
      if (responseMode === 'base64') {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        const dataUrl = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ''));
          r.onerror = reject;
          r.readAsDataURL(blob);
        });
        return { status: resp.status, contentType: blob.type || 'image/png', dataUrl };
      }

      const text = await resp.text();
      if (responseMode === 'text') {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return { status: resp.status, contentType: resp.headers.get('content-type') || 'text/plain', finalUrl: resp.url || url, headers: {}, text };
      }
      let parsed = null;
      try { parsed = JSON.parse(text); } catch { /* ignore */ }
      if (!resp.ok) {
        throw new Error(parsed?.message || parsed?.error || `HTTP ${resp.status}`);
      }
      if (opts.rawText) return text;
      if (parsed !== null) return parsed;
      throw new Error(`Respuesta no JSON (${resp.status})`);
    } catch (e) {
      if (e.name === 'AbortError') {
        throw new Error(`Tiempo de espera agotado consultando ${new URL(url).hostname}`);
      }
      if (e.name === 'TypeError') {
        throw new Error(`La petición directa a ${new URL(url).hostname} fue bloqueada por CORS o red. Ejecuta "python3 launch.py" para usar el proxy local anti-CORS.`);
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  async function requestJson(url, opts = {}) {
    return executeFetch(url, { ...opts, responseMode: 'raw', rawText: false });
  }

  async function requestText(url, opts = {}) {
    return executeFetch(url, { ...opts, responseMode: 'text' });
  }

  async function requestDataUrl(url, opts = {}) {
    return executeFetch(url, { ...opts, responseMode: 'base64' });
  }

  async function cachedFetch(cacheKey, fetcherFn, { ttlMs = 1800000, forceRefresh = false } = {}) {
    const store = window.Grafos.Store;
    if (!forceRefresh && store && typeof store.getOsintCache === 'function') {
      const hit = await store.getOsintCache(cacheKey);
      if (hit && hit.fetchedAt && Date.now() - hit.fetchedAt < ttlMs) {
        return { data: hit.data, fromCache: true, fetchedAt: hit.fetchedAt };
      }
    }
    const data = await fetcherFn();
    const fetchedAt = Date.now();
    if (store && typeof store.setOsintCache === 'function') {
      await store.setOsintCache(cacheKey, { data, fetchedAt, ttlMs });
    }
    return { data, fromCache: false, fetchedAt };
  }

  window.Grafos.Net = {
    loadSettings,
    saveSettings,
    detectProxy,
    assertOnline,
    checkNodeOpsec,
    requestJson,
    requestText,
    requestDataUrl,
    cachedFetch
  };
})();
