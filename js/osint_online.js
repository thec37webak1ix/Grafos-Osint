window.Grafos = window.Grafos || {};

(function () {
  // Compact RFC-1321 MD5 in pure JS (used for Gravatar email lookup without network leaks)
  function md5(str) {
    const bytes = new TextEncoder().encode(String(str || ''));
    const len = bytes.length;
    const totalWords = (((len + 8) >> 6) + 1) * 16;
    const words = new Int32Array(totalWords);
    for (let i = 0; i < len; i++) {
      words[i >> 2] |= bytes[i] << ((i % 4) * 8);
    }
    words[len >> 2] |= 0x80 << ((len % 4) * 8);
    words[totalWords - 2] = (len * 8) | 0;
    words[totalWords - 1] = Math.floor((len * 8) / 0x100000000) | 0;

    const S = [
      7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
    ];
    const K = new Int32Array(64);
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) | 0;

    let a0 = 0x67452301 | 0, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476 | 0;
    for (let offset = 0; offset < totalWords; offset += 16) {
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | ((~B) & D); g = i; }
        else if (i < 32) { F = (D & B) | ((~D) & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | (~D)); g = (7 * i) % 16; }
        const tmp = (F + A + K[i] + words[offset + g]) | 0;
        A = D;
        D = C;
        C = B;
        B = (B + ((tmp << S[i]) | (tmp >>> (32 - S[i])))) | 0;
      }
      a0 = (a0 + A) | 0;
      b0 = (b0 + B) | 0;
      c0 = (c0 + C) | 0;
      d0 = (d0 + D) | 0;
    }
    return [a0, b0, c0, d0].map(x => {
      let s = '';
      for (let j = 0; j < 4; j++) s += ((x >>> (j * 8)) & 0xff).toString(16).padStart(2, '0');
      return s;
    }).join('');
  }

  function cleanDomain(raw) {
    let s = String(raw || '').trim().toLowerCase();
    s = s.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].replace(/^\*\./, '');
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : '';
  }

  function cleanIp(raw) {
    const s = String(raw || '').trim();
    return /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/.test(s) ? s : '';
  }

  function isoDate(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? '' : new Date(ms).toISOString().slice(0, 10);
  }

  function getActionsForNode(node) {
    if (!node) return [];
    const actions = [];
    const t = node.type;

    if (t === 'domain' || t === 'subdomain') {
      actions.push({ id: 'infra_dns_rdap', label: 'Expandir DNS + RDAP', badge: 'Sin Key' });
      actions.push({ id: 'infra_subdomains', label: 'Subdominios (crt.sh)', badge: 'Sin Key' });
      actions.push({ id: 'web_wayback', label: 'Historial Wayback', badge: 'Sin Key' });
      actions.push({ id: 'threat_domain', label: 'Reputación / VT', badge: 'Key opc.' });
    } else if (t === 'ipv4' || t === 'vpn_tor' || t === 'server') {
      actions.push({ id: 'infra_ip_profile', label: 'Perfilar IP (Geo + Puertos + CVEs + Tor)', badge: 'Sin Key' });
      actions.push({ id: 'threat_ip', label: 'Amenazas IP (AbuseIPDB / VT / ThreatFox)', badge: 'Key opc.' });
    } else if (t === 'asn') {
      actions.push({ id: 'infra_asn_prefixes', label: 'Prefijos BGP / CIDR (RIPEstat)', badge: 'Sin Key' });
    } else if (t === 'url' || t === 'website' || t === 'phishing') {
      actions.push({ id: 'web_wayback', label: 'Snapshots Wayback Machine', badge: 'Sin Key' });
      actions.push({ id: 'web_urlscan', label: 'URLScan.io (Captura + Infra)', badge: 'Key opc.' });
      actions.push({ id: 'web_inspect_direct', label: 'Inspeccionar HTTP / IoCs (Directo)', badge: 'Activo' });
      actions.push({ id: 'threat_url', label: 'Reputación URL (URLhaus / VT)', badge: 'Key opc.' });
    } else if (t === 'ioc' || t === 'file_node' || t === 'malware') {
      actions.push({ id: 'threat_hash', label: 'Reputación Hash / IoC (Abuse.ch / VT)', badge: 'Key opc.' });
    } else if (t === 'vulnerability') {
      actions.push({ id: 'threat_cve', label: 'Consultar CVE (CIRCL)', badge: 'Sin Key' });
    } else if (t === 'email') {
      actions.push({ id: 'email_enrich', label: 'Investigar Email (Gravatar / PGP / MX / HIBP)', badge: 'Sin/Con Key' });
    } else if (t === 'social_github' || t === 'social_bluesky' || t === 'social_mastodon' || t === 'social_reddit' || t === 'alias') {
      actions.push({ id: 'social_enrich', label: 'Enriquecer Perfil Online', badge: 'Sin Key' });
    } else if (t === 'address' || t === 'location' || t === 'screenshot_node' || t === 'image_file') {
      actions.push({ id: 'geo_nominatim', label: 'Geocodificar / Mapa (Nominatim)', badge: 'Sin Key' });
    } else if (t === 'plane') {
      actions.push({ id: 'transport_opensky', label: 'Rastrear Vuelo ICAO24 (OpenSky)', badge: 'Sin Key' });
    }

    return actions;
  }

  function buildItemId(type, label, edgeLabel) {
    return `${type}::${String(label || '').toLowerCase()}::${String(edgeLabel || '').toLowerCase()}`;
  }

  async function queryDnsDoh(name, rrtype) {
    const Net = window.Grafos.Net;
    const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${encodeURIComponent(rrtype)}`;
    try {
      return await Net.requestJson(url, { headers: { Accept: 'application/dns-json' }, rateLimitKey: 'doh' });
    } catch {
      const gUrl = `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${encodeURIComponent(rrtype)}`;
      return await Net.requestJson(gUrl, { rateLimitKey: 'doh' });
    }
  }

  // 1. Domain: DNS + RDAP
  async function runInfraDnsRdap(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const domain = cleanDomain(node.label) || cleanDomain(node.subtitle);
    if (!domain) throw new Error('La etiqueta del nodo debe contener un dominio válido (ej: ejemplo.com).');

    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `infra_dns_rdap:${domain}`,
      async () => {
        const [aRec, aaaaRec, mxRec, txtRec, nsRec, rdap] = await Promise.all([
          queryDnsDoh(domain, 'A').catch(() => null),
          queryDnsDoh(domain, 'AAAA').catch(() => null),
          queryDnsDoh(domain, 'MX').catch(() => null),
          queryDnsDoh(domain, 'TXT').catch(() => null),
          queryDnsDoh(domain, 'NS').catch(() => null),
          Net.requestJson(`https://rdap.org/domain/${encodeURIComponent(domain)}`, { rateLimitKey: 'rdap' }).catch(() => null)
        ]);
        return { domain, aRec, aaaaRec, mxRec, txtRec, nsRec, rdap };
      },
      { ttlMs: 3600000, forceRefresh }
    );

    const items = [];
    const seen = new Set();
    const pushItem = (it) => {
      const id = buildItemId(it.type, it.label, it.edgeLabel);
      if (!it.label || seen.has(id)) return;
      seen.add(id);
      items.push({ id, selected: true, ...it });
    };

    const summaryLines = [{ k: 'Dominio', v: domain }];
    const nodePatch = { properties: [] };

    (data.aRec?.Answer || []).filter(a => a.type === 1).forEach(a => {
      pushItem({ type: 'ipv4', label: a.data, subtitle: `DNS A (${domain})`, edgeLabel: 'Resuelve a (A)', edgeColor: '#10b981' });
    });
    (data.aaaaRec?.Answer || []).filter(a => a.type === 28).forEach(a => {
      pushItem({ type: 'ipv4', label: a.data, subtitle: `DNS AAAA (${domain})`, edgeLabel: 'Resuelve a (AAAA)', edgeColor: '#10b981' });
    });
    (data.mxRec?.Answer || []).filter(a => a.type === 15).forEach(a => {
      const host = String(a.data || '').split(/\s+/).pop().replace(/\.$/, '');
      if (host) pushItem({ type: 'dns_record', label: host, subtitle: `MX (${domain})`, edgeLabel: 'Servidor Correo (MX)', edgeColor: '#818cf8' });
    });
    (data.nsRec?.Answer || []).filter(a => a.type === 2).forEach(a => {
      const ns = String(a.data || '').replace(/\.$/, '');
      if (ns) pushItem({ type: 'dns_record', label: ns, subtitle: `NS (${domain})`, edgeLabel: 'Nameserver (NS)', edgeColor: '#38bdf8' });
    });
    (data.txtRec?.Answer || []).filter(a => a.type === 16).slice(0, 8).forEach(a => {
      const txtVal = String(a.data || '').replace(/^"|"$/g, '');
      if (txtVal) nodePatch.properties.push({ key: 'DNS TXT', value: txtVal.slice(0, 180) });
    });

    if (data.rdap) {
      const events = data.rdap.events || [];
      const regEv = events.find(e => e.eventAction === 'registration');
      const expEv = events.find(e => e.eventAction === 'expiration');
      const regDate = isoDate(regEv?.eventDate);
      const expDate = isoDate(expEv?.eventDate);
      if (regDate) {
        summaryLines.push({ k: 'Creación RDAP', v: regDate });
        nodePatch.eventDate = regDate;
      }
      if (expDate) {
        summaryLines.push({ k: 'Expiración RDAP', v: expDate });
        nodePatch.properties.push({ key: 'RDAP Expiración', value: expDate });
      }
      const registrarEnt = (data.rdap.entities || []).find(en => (en.roles || []).includes('registrar'));
      const fn = registrarEnt?.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3] || registrarEnt?.handle;
      if (fn) {
        summaryLines.push({ k: 'Registrador', v: fn });
        pushItem({ type: 'organization', label: String(fn), subtitle: 'Registrador RDAP', edgeLabel: 'Registrado en', edgeColor: '#f59e0b', eventDate: regDate });
      }
      if (Array.isArray(data.rdap.status) && data.rdap.status.length) {
        summaryLines.push({ k: 'Estado RDAP', v: data.rdap.status.slice(0, 3).join(', ') });
      }
    }

    return {
      actionId: 'infra_dns_rdap',
      title: `DNS + RDAP · ${domain}`,
      providerSummary: 'Cloudflare/Google DoH + RDAP.org',
      fromCache,
      fetchedAt,
      summaryLines,
      warnings: [],
      items,
      nodePatch
    };
  }

  // 2. Domain: Certificate Transparency crt.sh
  async function runInfraSubdomains(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const domain = cleanDomain(node.label) || cleanDomain(node.subtitle);
    if (!domain) throw new Error('Introduce un dominio raíz válido (ej: ejemplo.com).');

    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `infra_crtsh:${domain}`,
      async () => Net.requestJson(`https://crt.sh/?q=${encodeURIComponent(`%.${domain}`)}&output=json`, { rateLimitKey: 'crtsh', timeoutMs: 25000 }),
      { ttlMs: 3600000, forceRefresh }
    );

    const subMap = new Map();
    const issuers = new Map();
    (Array.isArray(data) ? data : []).forEach(row => {
      const names = String(row.name_value || '').split('\n');
      const notBefore = isoDate(row.not_before);
      names.forEach(n => {
        const clean = n.trim().toLowerCase().replace(/^\*\./, '');
        if (!clean || clean === domain || !clean.endsWith(`.${domain}`)) return;
        if (!subMap.has(clean)) subMap.set(clean, notBefore);
      });
      const iss = String(row.issuer_name || '').match(/O=([^,]+)/)?.[1] || '';
      if (iss && !issuers.has(iss)) issuers.set(iss, notBefore);
    });

    const items = [];
    [...subMap.entries()].slice(0, 80).forEach(([sub, dt]) => {
      items.push({
        id: buildItemId('subdomain', sub, 'Subdominio (crt.sh)'),
        type: 'subdomain',
        label: sub,
        subtitle: dt ? `Certificado ${dt}` : 'Certificate Transparency',
        edgeLabel: 'Subdominio',
        edgeColor: '#10b981',
        eventDate: dt,
        selected: items.length < 15
      });
    });

    [...issuers.entries()].slice(0, 5).forEach(([iss, dt]) => {
      items.push({
        id: buildItemId('ssl_cert', `${iss} (${domain})`, 'Emisor TLS'),
        type: 'ssl_cert',
        label: `${iss} (${domain})`,
        subtitle: 'Emisor Certificado SSL/TLS',
        edgeLabel: 'Certificado por',
        edgeColor: '#818cf8',
        eventDate: dt,
        selected: true
      });
    });

    return {
      actionId: 'infra_subdomains',
      title: `Subdominios CT · ${domain}`,
      providerSummary: 'crt.sh (Certificate Transparency)',
      fromCache,
      fetchedAt,
      summaryLines: [
        { k: 'Dominio', v: domain },
        { k: 'Subdominios únicos', v: String(subMap.size) },
        { k: 'Mostrados (top)', v: String(Math.min(80, subMap.size)) }
      ],
      warnings: subMap.size > 15 ? [`Se pre-marcaron los primeros 15 de ${subMap.size} subdominios para no saturar el grafo. Marca más si los necesitas.`] : [],
      items,
      nodePatch: {}
    };
  }

  // 3. IPv4: Geo (ipwho.is) + InternetDB (Shodan keyless) + Onionoo Tor + Optional APIs
  async function runInfraIpProfile(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const ip = cleanIp(node.label);
    if (!ip) throw new Error('La etiqueta del nodo debe ser una dirección IPv4 válida.');
    const settings = Net.loadSettings();

    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `infra_ip:${ip}`,
      async () => {
        const [geo, idb, tor, ipinfo] = await Promise.all([
          Net.requestJson(`https://ipwho.is/${encodeURIComponent(ip)}`, { rateLimitKey: 'ipwho' }).catch(() => null),
          Net.requestJson(`https://internetdb.shodan.io/${encodeURIComponent(ip)}`, { rateLimitKey: 'internetdb' }).catch(() => null),
          Net.requestJson(`https://onionoo.torproject.org/details?search=${encodeURIComponent(ip)}`, { rateLimitKey: 'onionoo' }).catch(() => null),
          settings.ipinfoKey
            ? Net.requestJson(`https://ipinfo.io/${encodeURIComponent(ip)}?token=${encodeURIComponent(settings.ipinfoKey)}`).catch(() => null)
            : Promise.resolve(null)
        ]);
        return { geo, idb, tor, ipinfo };
      },
      { ttlMs: 3600000, forceRefresh }
    );

    const items = [];
    const seen = new Set();
    const pushItem = (it) => {
      const id = buildItemId(it.type, it.label, it.edgeLabel);
      if (!it.label || seen.has(id)) return;
      seen.add(id);
      items.push({ id, selected: true, ...it });
    };

    const summaryLines = [{ k: 'IPv4', v: ip }];
    const nodePatch = { properties: [] };

    if (data.geo && data.geo.success !== false) {
      const g = data.geo;
      const locLabel = (g.latitude !== undefined && g.longitude !== undefined)
        ? `${Number(g.latitude).toFixed(5)}, ${Number(g.longitude).toFixed(5)}`
        : '';
      const place = [g.city, g.region, g.country].filter(Boolean).join(', ');
      if (place) summaryLines.push({ k: 'Ubicación', v: place });
      if (locLabel) {
        pushItem({ type: 'location', label: locLabel, subtitle: place || 'GeoIP', edgeLabel: 'Ubicado en', edgeColor: '#f59e0b' });
      }
      const asnNum = g.connection?.asn ? `AS${g.connection.asn}` : '';
      const isp = g.connection?.isp || g.connection?.org || '';
      if (asnNum) {
        summaryLines.push({ k: 'ASN / ISP', v: `${asnNum} · ${isp}` });
        pushItem({ type: 'asn', label: asnNum, subtitle: isp, edgeLabel: 'Anunciado por', edgeColor: '#10b981' });
      }
      if (isp) {
        pushItem({ type: 'organization', label: isp, subtitle: 'ISP / Hosting', edgeLabel: 'Operado por', edgeColor: '#f59e0b' });
      }
    }

    if (data.idb && !data.idb.detail) {
      const ports = data.idb.ports || [];
      const vulns = data.idb.vulns || [];
      const hosts = data.idb.hostnames || [];
      if (ports.length) summaryLines.push({ k: 'Puertos abiertos', v: ports.join(', ') });
      if (vulns.length) summaryLines.push({ k: 'CVEs detectados', v: `${vulns.length} (${vulns.slice(0, 4).join(', ')})` });

      ports.slice(0, 12).forEach(p => {
        pushItem({ type: 'port', label: `Puerto ${p}`, subtitle: `InternetDB (${ip})`, edgeLabel: 'Expone puerto', edgeColor: '#38bdf8', selected: ports.length <= 6 });
      });
      hosts.slice(0, 8).forEach(h => {
        pushItem({ type: 'subdomain', label: h, subtitle: 'PTR / Hostname', edgeLabel: 'Hostname inverso', edgeColor: '#10b981' });
      });
      vulns.slice(0, 10).forEach(cve => {
        pushItem({ type: 'vulnerability', label: cve, subtitle: `Detectado en ${ip}`, edgeLabel: 'Posible CVE', edgeColor: '#ef4444', risk: 80 });
      });
      if (vulns.length >= 3) nodePatch.risk = Math.max(node.risk || 0, 75);
    }

    const torRelays = data.tor?.relays || [];
    if (torRelays.length > 0) {
      const rel = torRelays[0];
      summaryLines.push({ k: 'Nodo Tor', v: `${rel.nickname || 'Relay'} (${(rel.flags || []).join(', ')})` });
      nodePatch.risk = Math.max(node.risk || 0, 85);
      nodePatch.properties.push({ key: 'Tor Relay', value: `${rel.nickname || ''} [${(rel.flags || []).join(', ')}]` });
      pushItem({ type: 'vpn_tor', label: `Tor: ${rel.nickname || ip}`, subtitle: (rel.flags || []).join(', '), edgeLabel: 'Es nodo Tor', edgeColor: '#c084fc', risk: 85 });
    }

    if (data.ipinfo?.privacy) {
      const flags = Object.entries(data.ipinfo.privacy).filter(([, v]) => v === true).map(([k]) => k).join(', ');
      if (flags) summaryLines.push({ k: 'IPinfo Privacy', v: flags });
    }

    return {
      actionId: 'infra_ip_profile',
      title: `Perfil Host IP · ${ip}`,
      providerSummary: 'ipwho.is + Shodan InternetDB + Tor Onionoo',
      fromCache,
      fetchedAt,
      summaryLines,
      warnings: [],
      items,
      nodePatch
    };
  }

  // 4. ASN Prefixes (RIPEstat + RDAP)
  async function runInfraAsnPrefixes(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const m = String(node.label || '').match(/(?:AS)?(\d{1,10})/i);
    if (!m) throw new Error('Indica un número ASN válido (ej: AS13335 o 13335).');
    const asnNum = m[1];

    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `infra_asn:${asnNum}`,
      async () => {
        const [ripe, rdap] = await Promise.all([
          Net.requestJson(`https://stat.ripe.net/data/announced-prefixes/data.json?resource=AS${asnNum}`, { rateLimitKey: 'ripestat' }),
          Net.requestJson(`https://rdap.org/autnum/${asnNum}`, { rateLimitKey: 'rdap' }).catch(() => null)
        ]);
        return { ripe, rdap };
      },
      { ttlMs: 3600000, forceRefresh }
    );

    const prefixes = (data.ripe?.data?.prefixes || []).map(p => p.prefix).filter(Boolean);
    const items = prefixes.slice(0, 40).map((pfx, idx) => ({
      id: buildItemId('cidr', pfx, 'Anuncia prefijo'),
      type: 'cidr',
      label: pfx,
      subtitle: `AS${asnNum}`,
      edgeLabel: 'Anuncia CIDR',
      edgeColor: '#10b981',
      selected: idx < 12
    }));

    const orgName = data.rdap?.name || '';
    if (orgName) {
      items.unshift({
        id: buildItemId('organization', orgName, 'Titular ASN'),
        type: 'organization',
        label: orgName,
        subtitle: `AS${asnNum} (${data.rdap?.country || ''})`,
        edgeLabel: 'Pertenece a',
        edgeColor: '#f59e0b',
        selected: true
      });
    }

    return {
      actionId: 'infra_asn_prefixes',
      title: `Prefijos BGP · AS${asnNum}`,
      providerSummary: 'RIPEstat + RDAP',
      fromCache,
      fetchedAt,
      summaryLines: [
        { k: 'ASN', v: `AS${asnNum}` },
        { k: 'Organización', v: orgName || '—' },
        { k: 'Prefijos anunciados', v: String(prefixes.length) }
      ],
      warnings: prefixes.length > 12 ? [`Pre-marcados 12 de ${prefixes.length} prefijos CIDR.`] : [],
      items,
      nodePatch: orgName ? { subtitle: orgName } : {}
    };
  }

  // 5. Wayback Machine CDX
  async function runWebWayback(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const target = String(node.label || '').trim();
    const dom = cleanDomain(target);
    if (!dom && !/^https?:\/\//i.test(target)) {
      throw new Error('Introduce una URL o dominio válido para consultar Wayback Machine.');
    }

    const url = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(target)}&output=json&collapse=timestamp:6&limit=25`;
    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `web_wayback:${target.toLowerCase()}`,
      async () => Net.requestJson(url, { rateLimitKey: 'wayback', timeoutMs: 25000 }),
      { ttlMs: 3600000, forceRefresh }
    );

    const rows = Array.isArray(data) && data.length > 1 ? data.slice(1) : [];
    const items = rows.slice(0, 15).map(r => {
      const ts = String(r[1] || '');
      const dateStr = ts.length >= 8 ? `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}` : '';
      const origUrl = r[2] || target;
      const status = r[4] || '';
      const wbUrl = `https://web.archive.org/web/${ts}/${origUrl}`;
      return {
        id: buildItemId('url', wbUrl, 'Snapshot Wayback'),
        type: 'url',
        label: wbUrl,
        subtitle: `HTTP ${status} · ${dateStr}`,
        edgeLabel: `Snapshot ${dateStr}`,
        edgeColor: '#818cf8',
        eventDate: dateStr,
        selected: false
      };
    });

    const firstSnap = rows[0]?.[1];
    const lastSnap = rows[rows.length - 1]?.[1];
    const firstDate = firstSnap && firstSnap.length >= 8 ? `${firstSnap.slice(0, 4)}-${firstSnap.slice(4, 6)}-${firstSnap.slice(6, 8)}` : '';
    const lastDate = lastSnap && lastSnap.length >= 8 ? `${lastSnap.slice(0, 4)}-${lastSnap.slice(4, 6)}-${lastSnap.slice(6, 8)}` : '';
    if (items.length > 0) items[0].selected = true;
    if (items.length > 1) items[items.length - 1].selected = true;

    return {
      actionId: 'web_wayback',
      title: `Wayback Machine · ${target}`,
      providerSummary: 'Internet Archive CDX API',
      fromCache,
      fetchedAt,
      summaryLines: [
        { k: 'Capturas encontradas', v: String(rows.length) },
        { k: 'Primera captura', v: firstDate || '—' },
        { k: 'Última captura', v: lastDate || '—' }
      ],
      warnings: [],
      items,
      nodePatch: firstDate ? { eventDate: node.eventDate || firstDate, properties: [{ key: 'Wayback Rango', value: `${firstDate} → ${lastDate}` }] } : {}
    };
  }

  // 6. URLScan.io (Search + Optional Screenshot DataURL)
  async function runWebUrlscan(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const raw = String(node.label || '').trim();
    const dom = cleanDomain(raw);
    if (!dom && !/^https?:\/\//i.test(raw)) throw new Error('Introduce una URL o dominio válido.');
    const settings = Net.loadSettings();

    const q = dom ? `domain:${dom}` : `page.url:"${raw}"`;
    const headers = settings.urlscanKey ? { 'API-Key': settings.urlscanKey } : {};
    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `web_urlscan:${raw.toLowerCase()}`,
      async () => {
        const search = await Net.requestJson(`https://urlscan.io/api/v1/search/?q=${encodeURIComponent(q)}&size=5`, { headers, rateLimitKey: 'urlscan' });
        const first = search?.results?.[0];
        let detail = null;
        let screenshotDataUrl = '';
        if (first?._id) {
          detail = await Net.requestJson(`https://urlscan.io/api/v1/result/${first._id}/`, { headers }).catch(() => null);
          if (first.screenshot) {
            const shot = await Net.requestDataUrl(first.screenshot).catch(() => null);
            screenshotDataUrl = shot?.dataUrl || '';
          }
        }
        return { search, first, detail, screenshotDataUrl };
      },
      { ttlMs: 3600000, forceRefresh }
    );

    const items = [];
    const seen = new Set();
    const pushItem = (it) => {
      const id = buildItemId(it.type, it.label, it.edgeLabel);
      if (!it.label || seen.has(id)) return;
      seen.add(id);
      items.push({ id, selected: true, ...it });
    };

    const page = data.first?.page || data.detail?.page || {};
    const stats = data.detail?.lists || {};
    if (page.ip) pushItem({ type: 'ipv4', label: page.ip, subtitle: `${page.asn || ''} ${page.asnname || ''}`, edgeLabel: 'Alojado en (URLScan)', edgeColor: '#10b981' });
    (stats.ips || []).slice(0, 8).forEach(ip => {
      if (ip !== page.ip) pushItem({ type: 'ipv4', label: ip, subtitle: 'Recurso contactado', edgeLabel: 'Contacta IP', edgeColor: '#38bdf8', selected: false });
    });
    (stats.domains || []).slice(0, 8).forEach(d => {
      if (d !== dom) pushItem({ type: 'domain', label: d, subtitle: 'Dominio en página', edgeLabel: 'Carga recurso de', edgeColor: '#818cf8', selected: false });
    });

    const verdict = data.detail?.verdicts?.overall;
    const nodePatch = { evidences: [], properties: [] };
    if (data.screenshotDataUrl) {
      nodePatch.evidences.push({ dataUrl: data.screenshotDataUrl, caption: `URLScan · ${page.url || raw} (${isoDate(data.first?.task?.time)})` });
    }
    if (verdict?.malicious) {
      nodePatch.risk = Math.max(node.risk || 0, 90);
      nodePatch.properties.push({ key: 'URLScan Veredicto', value: `MALICIOSO (Score: ${verdict.score})` });
    }

    return {
      actionId: 'web_urlscan',
      title: `URLScan.io · ${dom || raw}`,
      providerSummary: 'URLScan.io API',
      fromCache,
      fetchedAt,
      summaryLines: [
        { k: 'Escaneos recientes', v: String(data.search?.results?.length || 0) },
        { k: 'Título página', v: page.title || '—' },
        { k: 'IP principal', v: page.ip || '—' },
        { k: 'Captura descargada', v: data.screenshotDataUrl ? 'Sí (se adjuntará en Evidencias)' : 'No disponible' }
      ],
      warnings: !data.first ? ['No hay escaneos previos públicos en URLScan para este objetivo.'] : [],
      items,
      nodePatch
    };
  }

  // 7. Direct HTTP Metadata & IoC Inspection (guarded by passiveOnly!)
  async function runWebInspectDirect(node) {
    const Net = window.Grafos.Net;
    const Tools = window.Grafos.OsintTools;
    let targetUrl = String(node.label || '').trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      const dom = cleanDomain(targetUrl);
      if (!dom) throw new Error('Introduce una URL https://... o dominio válido.');
      targetUrl = `https://${dom}`;
    }
    const base = new URL(targetUrl).origin;
    const [pageRes, robotsRes, secRes] = await Promise.all([
      Net.requestText(targetUrl, { allowDynamicHost: true }),
      Net.requestText(`${base}/robots.txt`, { allowDynamicHost: true }).catch(() => null),
      Net.requestText(`${base}/.well-known/security.txt`, { allowDynamicHost: true }).catch(() => null)
    ]);

    const combinedText = [pageRes?.text || '', robotsRes?.text || '', secRes?.text || ''].join('\n');
    const titleMatch = (pageRes?.text || '').match(/<title[^>]*>([^<]{1,120})<\/title>/i);
    const iocs = Tools ? Tools.extractIoCs(combinedText) : [];

    const items = iocs.slice(0, 25).map((ioc, idx) => ({
      id: buildItemId(ioc.type, ioc.value, `Extraído (${ioc.labelType})`),
      type: ioc.type,
      label: ioc.value,
      subtitle: `Extraído de ${base}`,
      edgeLabel: `Enlazado en web (${ioc.labelType})`,
      edgeColor: '#818cf8',
      selected: idx < 10
    }));

    const hdrs = pageRes?.headers || {};
    const nodePatch = { properties: [] };
    if (titleMatch?.[1]) nodePatch.properties.push({ key: 'HTML Title', value: titleMatch[1].trim() });
    if (hdrs.server) nodePatch.properties.push({ key: 'HTTP Server', value: hdrs.server });

    return {
      actionId: 'web_inspect_direct',
      title: `Inspección Web Directa · ${base}`,
      providerSummary: 'Conexión directa vía proxy anti-SSRF',
      fromCache: false,
      fetchedAt: Date.now(),
      summaryLines: [
        { k: 'URL Final', v: pageRes?.finalUrl || targetUrl },
        { k: 'Título', v: titleMatch?.[1]?.trim() || '—' },
        { k: 'Server Header', v: hdrs.server || '—' },
        { k: 'IoCs detectados', v: String(iocs.length) }
      ],
      warnings: ['Conexión directa realizada al servidor objetivo.'],
      items,
      nodePatch
    };
  }

  // 8. Threat Intel: Hash / IP / Domain / URL / CVE
  async function runThreatAction(node, actionId, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const settings = Net.loadSettings();

    if (actionId === 'threat_cve') {
      const m = String(node.label || '').toUpperCase().match(/CVE-\d{4}-\d{4,7}/);
      if (!m) throw new Error('Introduce un identificador CVE válido (ej: CVE-2024-3094).');
      const cveId = m[0];
      const { data, fromCache, fetchedAt } = await Net.cachedFetch(
        `threat_cve:${cveId}`,
        async () => Net.requestJson(`https://cve.circl.lu/api/cve/${encodeURIComponent(cveId)}`, { rateLimitKey: 'circl' }),
        { ttlMs: 86400000, forceRefresh }
      );
      const cvss = Number(data?.cvss || data?.cvss3 || 0);
      const risk = cvss ? Math.min(100, Math.round(cvss * 10)) : 0;
      const pubDate = isoDate(data?.Published || data?.published);
      const summary = data?.summary || data?.descriptions?.[0]?.value || '';
      return {
        actionId,
        title: `CVE · ${cveId}`,
        providerSummary: 'CIRCL CVE Search',
        fromCache,
        fetchedAt,
        summaryLines: [
          { k: 'CVE', v: cveId },
          { k: 'CVSS', v: cvss ? String(cvss) : '—' },
          { k: 'Publicado', v: pubDate || '—' }
        ],
        warnings: [],
        items: [],
        nodePatch: {
          subtitle: cvss ? `CVSS ${cvss}` : node.subtitle,
          risk: risk || node.risk,
          eventDate: pubDate || node.eventDate,
          notesAppend: summary ? `[CIRCL ${cveId}]: ${summary}` : ''
        }
      };
    }

    if (actionId === 'threat_ip') {
      const ip = cleanIp(node.label);
      if (!ip) throw new Error('IPv4 inválida.');
      const { data, fromCache, fetchedAt } = await Net.cachedFetch(
        `threat_ip:${ip}`,
        async () => {
          const [abuse, vt] = await Promise.all([
            settings.abuseipdbKey
              ? Net.requestJson(`https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}&maxAgeInDays=90`, { headers: { Key: settings.abuseipdbKey } }).catch(() => null)
              : Promise.resolve(null),
            settings.virustotalKey
              ? Net.requestJson(`https://www.virustotal.com/api/v3/ip_addresses/${encodeURIComponent(ip)}`, { headers: { 'x-apikey': settings.virustotalKey }, rateLimitKey: 'virustotal' }).catch(() => null)
              : Promise.resolve(null)
          ]);
          return { abuse, vt };
        },
        { ttlMs: 1800000, forceRefresh }
      );
      if (!data.abuse && !data.vt) {
        throw new Error('Configura una API key gratuita de AbuseIPDB o VirusTotal en Configuración Online para consultar reputación avanzada de IPs.');
      }
      const summaryLines = [{ k: 'IP', v: ip }];
      const nodePatch = { properties: [] };
      const ab = data.abuse?.data;
      if (ab) {
        summaryLines.push({ k: 'AbuseIPDB Score', v: `${ab.abuseConfidenceScore}% (${ab.totalReports} reportes)` });
        nodePatch.risk = Math.max(node.risk || 0, Number(ab.abuseConfidenceScore) || 0);
        if (ab.usageType) nodePatch.properties.push({ key: 'AbuseIPDB Uso', value: ab.usageType });
      }
      const vtStats = data.vt?.data?.attributes?.last_analysis_stats;
      if (vtStats) {
        const mal = Number(vtStats.malicious || 0) + Number(vtStats.suspicious || 0);
        const tot = mal + Number(vtStats.harmless || 0) + Number(vtStats.undetected || 0);
        summaryLines.push({ k: 'VirusTotal', v: `${mal}/${tot} motores` });
        if (mal > 0) nodePatch.risk = Math.max(nodePatch.risk || 0, Math.min(100, mal * 10));
      }
      return { actionId, title: `Threat Intel · ${ip}`, providerSummary: 'AbuseIPDB / VirusTotal', fromCache, fetchedAt, summaryLines, warnings: [], items: [], nodePatch };
    }

    if (actionId === 'threat_domain') {
      const dom = cleanDomain(node.label);
      if (!dom) throw new Error('Dominio inválido.');
      if (!settings.virustotalKey) throw new Error('Añade tu API key gratuita de VirusTotal en Configuración Online para consultar reputación de dominios.');
      const { data, fromCache, fetchedAt } = await Net.cachedFetch(
        `threat_dom:${dom}`,
        async () => Net.requestJson(`https://www.virustotal.com/api/v3/domains/${encodeURIComponent(dom)}`, { headers: { 'x-apikey': settings.virustotalKey }, rateLimitKey: 'virustotal' }),
        { ttlMs: 1800000, forceRefresh }
      );
      const attr = data?.data?.attributes || {};
      const st = attr.last_analysis_stats || {};
      const mal = Number(st.malicious || 0) + Number(st.suspicious || 0);
      const tot = mal + Number(st.harmless || 0) + Number(st.undetected || 0);
      return {
        actionId,
        title: `VirusTotal · ${dom}`,
        providerSummary: 'VirusTotal API v3',
        fromCache,
        fetchedAt,
        summaryLines: [
          { k: 'Dominio', v: dom },
          { k: 'Detecciones VT', v: `${mal}/${tot}` },
          { k: 'Reputación', v: String(attr.reputation ?? '—') }
        ],
        warnings: [],
        items: [],
        nodePatch: { risk: mal > 0 ? Math.max(node.risk || 0, Math.min(100, mal * 10)) : node.risk }
      };
    }

    // Hash / Malware / URL ThreatFox + VirusTotal
    const indicator = (node.fileData?.sha256 || node.sha256 || node.label || '').trim();
    if (!indicator) throw new Error('No hay hash o indicador en el nodo.');
    const isHash = /^[a-f0-9]{32,64}$/i.test(indicator);

    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `threat_ind:${indicator.toLowerCase()}`,
      async () => {
        const tfHeaders = settings.abusechKey ? { 'Auth-Key': settings.abusechKey } : {};
        const [tf, vt] = await Promise.all([
          Net.requestJson('https://threatfox-api.abuse.ch/api/v1/', {
            method: 'POST',
            headers: tfHeaders,
            body: { query: isHash ? 'search_hash' : 'search_ioc', [isHash ? 'hash' : 'search_term']: indicator }
          }).catch(() => null),
          (isHash && settings.virustotalKey)
            ? Net.requestJson(`https://www.virustotal.com/api/v3/files/${encodeURIComponent(indicator)}`, { headers: { 'x-apikey': settings.virustotalKey }, rateLimitKey: 'virustotal' }).catch(() => null)
            : Promise.resolve(null)
        ]);
        return { tf, vt };
      },
      { ttlMs: 1800000, forceRefresh }
    );

    const items = [];
    const summaryLines = [{ k: 'Indicador', v: indicator.slice(0, 32) }];
    const nodePatch = { properties: [] };

    const tfRows = Array.isArray(data.tf?.data) ? data.tf.data : [];
    if (tfRows.length > 0) {
      const r0 = tfRows[0];
      summaryLines.push({ k: 'ThreatFox Malware', v: r0.malware_printable || r0.malware || 'Detectado' });
      nodePatch.risk = Math.max(node.risk || 0, 90);
      if (r0.malware_printable) {
        items.push({
          id: buildItemId('malware', r0.malware_printable, 'Familia Malware'),
          type: 'malware',
          label: r0.malware_printable,
          subtitle: r0.threat_type || 'ThreatFox',
          edgeLabel: 'Asociado a malware',
          edgeColor: '#ef4444',
          eventDate: isoDate(r0.first_seen),
          risk: 90,
          selected: true
        });
      }
    }

    const vtAttr = data.vt?.data?.attributes;
    if (vtAttr) {
      const st = vtAttr.last_analysis_stats || {};
      const mal = Number(st.malicious || 0);
      const tot = mal + Number(st.undetected || 0) + Number(st.harmless || 0);
      summaryLines.push({ k: 'VirusTotal', v: `${mal}/${tot} motores` });
      if (mal > 0) nodePatch.risk = Math.max(nodePatch.risk || 0, Math.min(100, mal * 5));
      if (vtAttr.popular_threat_classification?.suggested_threat_label) {
        nodePatch.properties.push({ key: 'VT Threat Label', value: vtAttr.popular_threat_classification.suggested_threat_label });
      }
    }

    if (!tfRows.length && !vtAttr) {
      summaryLines.push({ k: 'Resultado', v: 'Sin registros maliciosos (o configura VT / Abuse.ch key)' });
    }

    return {
      actionId,
      title: `Threat Intel · ${indicator.slice(0, 18)}`,
      providerSummary: 'ThreatFox + VirusTotal',
      fromCache,
      fetchedAt,
      summaryLines,
      warnings: [],
      items,
      nodePatch
    };
  }

  // 9. Email Enrichment (Gravatar + OpenPGP + MX + Optional HIBP)
  async function runEmailEnrich(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const email = String(node.label || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Introduce un correo electrónico válido.');
    const settings = Net.loadSettings();
    const hash = md5(email);
    const domain = email.split('@')[1];

    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `email_enrich:${email}`,
      async () => {
        const [grav, pgp, mx, hibp] = await Promise.all([
          Net.requestJson(`https://www.gravatar.com/${hash}.json`, { rateLimitKey: 'gravatar' }).catch(() => null),
          Net.requestText(`https://keys.openpgp.org/vks/v1/by-email/${encodeURIComponent(email)}`, { rateLimitKey: 'openpgp' }).catch(() => null),
          queryDnsDoh(domain, 'MX').catch(() => null),
          settings.hibpKey
            ? Net.requestJson(`https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`, { headers: { 'hibp-api-key': settings.hibpKey }, rateLimitKey: 'hibp' }).catch(() => null)
            : Promise.resolve(null)
        ]);
        return { grav, pgp, mx, hibp };
      },
      { ttlMs: 3600000, forceRefresh }
    );

    const items = [];
    const summaryLines = [{ k: 'Email', v: email }, { k: 'MD5', v: hash }];
    const nodePatch = { properties: [] };

    items.push({ id: buildItemId('domain', domain, 'Dominio del email'), type: 'domain', label: domain, subtitle: 'Dominio Email', edgeLabel: 'Pertenece a dominio', edgeColor: '#38bdf8', selected: true });
    (data.mx?.Answer || []).filter(a => a.type === 15).slice(0, 3).forEach(a => {
      const mxHost = String(a.data || '').split(/\s+/).pop().replace(/\.$/, '');
      if (mxHost) items.push({ id: buildItemId('dns_record', mxHost, 'MX'), type: 'dns_record', label: mxHost, subtitle: `MX de ${domain}`, edgeLabel: 'Proveedor Correo (MX)', edgeColor: '#818cf8', selected: true });
    });

    const gEntry = data.grav?.entry?.[0];
    if (gEntry) {
      summaryLines.push({ k: 'Gravatar', v: gEntry.displayName || gEntry.preferredUsername || 'Encontrado' });
      if (gEntry.preferredUsername) {
        items.push({ id: buildItemId('alias', `@${gEntry.preferredUsername}`, 'Gravatar'), type: 'alias', label: `@${gEntry.preferredUsername}`, subtitle: gEntry.displayName || 'Gravatar', edgeLabel: 'Alias Gravatar', edgeColor: '#ec4899', selected: true });
      }
      (gEntry.accounts || []).forEach(acc => {
        if (acc.url) items.push({ id: buildItemId('url', acc.url, 'Gravatar'), type: 'url', label: acc.url, subtitle: acc.shortname || 'Cuenta vinculada', edgeLabel: `Cuenta ${acc.shortname || 'Gravatar'}`, edgeColor: '#ec4899', selected: true });
      });
    }

    if (data.pgp?.text && data.pgp.text.includes('BEGIN PGP PUBLIC KEY BLOCK')) {
      summaryLines.push({ k: 'OpenPGP', v: 'Clave pública encontrada' });
      items.push({ id: buildItemId('pgp_key', `PGP (${email})`, 'Clave PGP'), type: 'pgp_key', label: `PGP (${email})`, subtitle: 'keys.openpgp.org', edgeLabel: 'Tiene clave PGP', edgeColor: '#10b981', notes: data.pgp.text.slice(0, 1000), selected: true });
    }

    if (Array.isArray(data.hibp)) {
      summaryLines.push({ k: 'Brechas HIBP', v: String(data.hibp.length) });
      data.hibp.slice(0, 12).forEach(b => {
        items.push({ id: buildItemId('leak', b.Title || b.Name, 'Brecha HIBP'), type: 'leak', label: b.Title || b.Name, subtitle: `${b.BreachDate || ''} · ${(b.DataClasses || []).slice(0, 3).join(', ')}`, edgeLabel: 'Expuesto en brecha', edgeColor: '#ef4444', eventDate: isoDate(b.BreachDate), risk: 75, selected: true });
      });
    }

    return {
      actionId: 'email_enrich',
      title: `Investigación Email · ${email}`,
      providerSummary: 'Gravatar + OpenPGP + DoH MX' + (settings.hibpKey ? ' + HIBP' : ''),
      fromCache,
      fetchedAt,
      summaryLines,
      warnings: [],
      items,
      nodePatch
    };
  }

  // 10. Social Enrichment (GitHub, Bluesky, Mastodon, Reddit)
  async function runSocialEnrich(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const rawUser = String(node.socialData?.fields?.username || node.label || '').trim().replace(/^@/, '');
    if (!rawUser) throw new Error('Indica un nombre de usuario / handle en el nodo.');

    const t = node.type;
    const items = [];
    const summaryLines = [{ k: 'Usuario', v: rawUser }];
    const nodePatch = { socialFields: {}, socialLists: {}, properties: [] };
    let providerSummary = '';
    let fromCache = false;
    let fetchedAt = Date.now();

    if (t === 'social_github' || t === 'alias') {
      const res = await Net.cachedFetch(
        `social_github:${rawUser.toLowerCase()}`,
        async () => {
          const profile = await Net.requestJson(`https://api.github.com/users/${encodeURIComponent(rawUser)}`, { rateLimitKey: 'github' });
          const [events, keys] = await Promise.all([
            Net.requestJson(`https://api.github.com/users/${encodeURIComponent(rawUser)}/events/public?per_page=15`, { rateLimitKey: 'github' }).catch(() => []),
            Net.requestJson(`https://api.github.com/users/${encodeURIComponent(rawUser)}/keys`, { rateLimitKey: 'github' }).catch(() => [])
          ]);
          return { profile, events, keys };
        },
        { ttlMs: 3600000, forceRefresh }
      ).catch(() => null);

      if (res?.data?.profile?.login) {
        fromCache = res.fromCache;
        fetchedAt = res.fetchedAt;
        providerSummary = 'GitHub Public API';
        const p = res.data.profile;
        summaryLines.push({ k: 'GitHub ID', v: String(p.id) });
        if (p.created_at) nodePatch.eventDate = isoDate(p.created_at);
        if (t === 'social_github') {
          nodePatch.socialFields = {
            gh_id: String(p.id),
            username: `@${p.login}`,
            full_name: p.name || '',
            email: p.email || '',
            company: p.company || '',
            location: p.location || '',
            external_url: p.blog || '',
            bio: p.bio || ''
          };
        } else {
          items.push({ id: buildItemId('social_github', `@${p.login}`, 'GitHub'), type: 'social_github', label: `@${p.login}`, subtitle: `GitHub · ${p.id}`, edgeLabel: 'Cuenta GitHub', edgeColor: '#a78bfa', eventDate: isoDate(p.created_at), selected: true });
        }
        if (p.company) items.push({ id: buildItemId('organization', p.company, 'GitHub Org'), type: 'organization', label: p.company.replace(/^@/, ''), subtitle: 'GitHub', edgeLabel: 'Trabaja en', edgeColor: '#f59e0b', selected: true });
        if (p.location) items.push({ id: buildItemId('location', p.location, 'GitHub Loc'), type: 'location', label: p.location, subtitle: 'GitHub', edgeLabel: 'Ubicado en', edgeColor: '#f59e0b', selected: true });
        if (p.blog) {
          const blogUrl = /^https?:\/\//i.test(p.blog) ? p.blog : `https://${p.blog}`;
          items.push({ id: buildItemId('url', blogUrl, 'Blog GitHub'), type: 'url', label: blogUrl, subtitle: 'Web en perfil', edgeLabel: 'Web GitHub', edgeColor: '#818cf8', selected: true });
        }

        // Extract commit emails from PushEvents
        const commitEmails = new Set();
        if (p.email) commitEmails.add(p.email);
        (Array.isArray(res.data.events) ? res.data.events : []).forEach(ev => {
          (ev.payload?.commits || []).forEach(c => {
            if (c.author?.email && !c.author.email.includes('users.noreply.github.com')) {
              commitEmails.add(c.author.email);
            }
          });
        });
        commitEmails.forEach(em => {
          items.push({ id: buildItemId('email', em, 'Commit GitHub'), type: 'email', label: em, subtitle: 'Email en GitHub/Commits', edgeLabel: 'Email Git', edgeColor: '#ef4444', selected: true });
        });
        if (Array.isArray(res.data.keys) && res.data.keys.length) {
          nodePatch.properties.push({ key: 'GitHub SSH Keys', value: `${res.data.keys.length} clave(s) pública(s)` });
        }
      }
    }

    if (t === 'social_bluesky' || t === 'alias') {
      const handle = rawUser.includes('.') ? rawUser : `${rawUser}.bsky.social`;
      const res = await Net.cachedFetch(
        `social_bsky:${handle.toLowerCase()}`,
        async () => Net.requestJson(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(handle)}`, { rateLimitKey: 'bsky' }),
        { ttlMs: 3600000, forceRefresh }
      ).catch(() => null);

      if (res?.data?.did) {
        providerSummary = [providerSummary, 'Bluesky ATProto'].filter(Boolean).join(' + ');
        const b = res.data;
        summaryLines.push({ k: 'Bluesky DID', v: b.did });
        if (t === 'social_bluesky') {
          nodePatch.socialFields = {
            did: b.did,
            username: `@${b.handle}`,
            pds: b.handle.split('.').slice(-2).join('.'),
            display_name: b.displayName || '',
            bio: b.description || ''
          };
          if (b.createdAt) nodePatch.eventDate = isoDate(b.createdAt);
        } else {
          items.push({ id: buildItemId('social_bluesky', `@${b.handle}`, 'Bluesky'), type: 'social_bluesky', label: `@${b.handle}`, subtitle: `Bluesky · ${b.did}`, edgeLabel: 'Perfil Bluesky', edgeColor: '#0085FF', eventDate: isoDate(b.createdAt), selected: true });
        }
      }
    }

    if (t === 'social_mastodon') {
      const parts = rawUser.split('@');
      const acctUser = parts[0];
      const inst = cleanDomain(node.socialData?.fields?.instance || parts[1] || 'mastodon.social');
      if (!inst) throw new Error('Indica la instancia de Mastodon (ej: mastodon.social o usuario@instancia).');
      const res = await Net.cachedFetch(
        `social_mastodon:${acctUser}@${inst}`,
        async () => Net.requestJson(`https://${inst}/api/v1/accounts/lookup?acct=${encodeURIComponent(acctUser)}`, { allowDynamicHost: inst !== 'mastodon.social' }),
        { ttlMs: 3600000, forceRefresh }
      );
      const m = res.data;
      providerSummary = `Mastodon (${inst})`;
      summaryLines.push({ k: 'Mastodon ID', v: String(m.id || '') });
      nodePatch.socialFields = {
        username: `@${m.username}@${inst}`,
        instance: inst,
        display_name: m.display_name || '',
        bio: String(m.note || '').replace(/<[^>]+>/g, ' ').trim()
      };
      if (m.created_at) nodePatch.eventDate = isoDate(m.created_at);
      (m.fields || []).forEach(f => {
        const href = String(f.value || '').match(/https?:\/\/[^\s"'<>]+/i)?.[0];
        if (href) items.push({ id: buildItemId('url', href, f.name), type: 'url', label: href, subtitle: `Campo ${f.name}`, edgeLabel: f.verified_at ? 'Enlace verificado (rel=me)' : 'Enlace perfil', edgeColor: '#6364FF', selected: true });
      });
    }

    if (t === 'social_reddit' || t === 'alias') {
      const rUser = rawUser.replace(/^u\//i, '');
      const res = await Net.cachedFetch(
        `social_reddit:${rUser.toLowerCase()}`,
        async () => Net.requestJson(`https://www.reddit.com/user/${encodeURIComponent(rUser)}/about.json`, { rateLimitKey: 'reddit' }),
        { ttlMs: 3600000, forceRefresh }
      ).catch(() => null);
      const rd = res?.data?.data;
      if (rd?.name) {
        providerSummary = [providerSummary, 'Reddit Public JSON'].filter(Boolean).join(' + ');
        const cake = rd.created_utc ? new Date(rd.created_utc * 1000).toISOString().slice(0, 10) : '';
        summaryLines.push({ k: 'Reddit Karma', v: `${rd.link_karma || 0} / ${rd.comment_karma || 0}` });
        if (t === 'social_reddit') {
          nodePatch.socialFields = {
            reddit_id: `t2_${rd.id}`,
            username: `u/${rd.name}`,
            cake_day: cake,
            karma: `${rd.link_karma || 0} / ${rd.comment_karma || 0}`,
            bio: rd.subreddit?.public_description || ''
          };
          if (cake) nodePatch.eventDate = cake;
        } else {
          items.push({ id: buildItemId('social_reddit', `u/${rd.name}`, 'Reddit'), type: 'social_reddit', label: `u/${rd.name}`, subtitle: `Reddit · Cake ${cake}`, edgeLabel: 'Perfil Reddit', edgeColor: '#FF4500', eventDate: cake, selected: true });
        }
      }
    }

    if (!providerSummary) {
      throw new Error(`No se encontró información pública para "${rawUser}" en las plataformas soportadas.`);
    }

    return {
      actionId: 'social_enrich',
      title: `Enriquecimiento Perfil · ${rawUser}`,
      providerSummary,
      fromCache,
      fetchedAt,
      summaryLines,
      warnings: [],
      items,
      nodePatch
    };
  }

  // 11. Geo (OpenStreetMap Nominatim) & Transport (OpenSky)
  async function runGeoNominatim(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const Tools = window.Grafos.OsintTools;
    const coords = (node.exif?.lat !== undefined && node.exif?.lon !== undefined)
      ? { lat: node.exif.lat, lon: node.exif.lon }
      : (Tools ? Tools.parseCoordsPair(node.label) : null);

    if (coords) {
      const { data, fromCache, fetchedAt } = await Net.cachedFetch(
        `geo_rev:${coords.lat},${coords.lon}`,
        async () => Net.requestJson(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lon}`, { rateLimitKey: 'nominatim' }),
        { ttlMs: 86400000, forceRefresh }
      );
      const addrName = data?.display_name || '';
      return {
        actionId: 'geo_nominatim',
        title: `Geocodificación Inversa · ${coords.lat}, ${coords.lon}`,
        providerSummary: 'OpenStreetMap Nominatim',
        fromCache,
        fetchedAt,
        summaryLines: [
          { k: 'Coordenadas', v: `${coords.lat}, ${coords.lon}` },
          { k: 'Dirección resuelta', v: addrName || '—' }
        ],
        warnings: [],
        items: addrName ? [{ id: buildItemId('address', addrName, 'Dirección física'), type: 'address', label: addrName, subtitle: `${coords.lat}, ${coords.lon}`, edgeLabel: 'Corresponde a dirección', edgeColor: '#f59e0b', selected: true }] : [],
        nodePatch: addrName ? { subtitle: data.address?.city || data.address?.country || node.subtitle } : {}
      };
    }

    const q = String(node.label || '').trim();
    if (q.length < 3) throw new Error('Indica una dirección, ciudad o coordenadas para geocodificar.');
    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `geo_fwd:${q.toLowerCase()}`,
      async () => Net.requestJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&q=${encodeURIComponent(q)}`, { rateLimitKey: 'nominatim' }),
      { ttlMs: 86400000, forceRefresh }
    );
    const hits = Array.isArray(data) ? data : [];
    const items = hits.map((h, idx) => ({
      id: buildItemId('location', `${Number(h.lat).toFixed(6)}, ${Number(h.lon).toFixed(6)}`, 'GPS'),
      type: 'location',
      label: `${Number(h.lat).toFixed(6)}, ${Number(h.lon).toFixed(6)}`,
      subtitle: h.display_name,
      edgeLabel: 'Ubicación GPS',
      edgeColor: '#f59e0b',
      selected: idx === 0
    }));
    return {
      actionId: 'geo_nominatim',
      title: `Geocodificación · ${q}`,
      providerSummary: 'OpenStreetMap Nominatim',
      fromCache,
      fetchedAt,
      summaryLines: [{ k: 'Resultados', v: String(hits.length) }],
      warnings: [],
      items,
      nodePatch: {}
    };
  }

  async function runTransportOpensky(node, forceRefresh = false) {
    const Net = window.Grafos.Net;
    const icao = String(node.label || '').trim().toLowerCase().replace(/[^a-f0-9]/g, '');
    if (icao.length !== 6) throw new Error('Introduce un código ICAO24 hexadecimal de 6 caracteres (ej: 3c6444).');
    const { data, fromCache, fetchedAt } = await Net.cachedFetch(
      `opensky:${icao}`,
      async () => Net.requestJson(`https://opensky-network.org/api/states/all?icao24=${encodeURIComponent(icao)}`, { rateLimitKey: 'opensky' }),
      { ttlMs: 300000, forceRefresh }
    );
    const st = data?.states?.[0];
    if (!st) throw new Error(`Aeronave ${icao} no detectada actualmente en vuelo por OpenSky.`);
    const callsign = String(st[1] || '').trim();
    const country = st[2] || '';
    const lon = st[5], lat = st[6];
    const alt = st[7] ? `${Math.round(st[7])} m` : '—';
    const dt = data.time ? new Date(data.time * 1000).toISOString().slice(0, 10) : '';
    const items = (lat !== null && lon !== null) ? [{
      id: buildItemId('location', `${lat.toFixed(5)}, ${lon.toFixed(5)}`, 'Posición OpenSky'),
      type: 'location',
      label: `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
      subtitle: `${callsign || icao} · Alt ${alt}`,
      edgeLabel: 'Última posición',
      edgeColor: '#2dd4bf',
      eventDate: dt,
      selected: true
    }] : [];
    return {
      actionId: 'transport_opensky',
      title: `Vuelo ICAO24 · ${icao}`,
      providerSummary: 'OpenSky Network API',
      fromCache,
      fetchedAt,
      summaryLines: [
        { k: 'Callsign', v: callsign || '—' },
        { k: 'País registro', v: country || '—' },
        { k: 'Altitud', v: alt }
      ],
      warnings: [],
      items,
      nodePatch: { subtitle: [callsign, country].filter(Boolean).join(' · ') }
    };
  }

  async function runAction(node, actionId, { forceRefresh = false } = {}) {
    const Net = window.Grafos.Net;
    if (!Net) throw new Error('Módulo de red no inicializado.');
    const isDirectTarget = actionId === 'web_inspect_direct';
    Net.checkNodeOpsec(node, { isDirectTarget, providerLabel: actionId });

    if (actionId === 'infra_dns_rdap') return await runInfraDnsRdap(node, forceRefresh);
    if (actionId === 'infra_subdomains') return await runInfraSubdomains(node, forceRefresh);
    if (actionId === 'infra_ip_profile') return await runInfraIpProfile(node, forceRefresh);
    if (actionId === 'infra_asn_prefixes') return await runInfraAsnPrefixes(node, forceRefresh);
    if (actionId === 'web_wayback') return await runWebWayback(node, forceRefresh);
    if (actionId === 'web_urlscan') return await runWebUrlscan(node, forceRefresh);
    if (actionId === 'web_inspect_direct') return await runWebInspectDirect(node);
    if (actionId === 'threat_cve' || actionId === 'threat_ip' || actionId === 'threat_domain' || actionId === 'threat_hash' || actionId === 'threat_url') {
      return await runThreatAction(node, actionId, forceRefresh);
    }
    if (actionId === 'email_enrich') return await runEmailEnrich(node, forceRefresh);
    if (actionId === 'social_enrich') return await runSocialEnrich(node, forceRefresh);
    if (actionId === 'geo_nominatim') return await runGeoNominatim(node, forceRefresh);
    if (actionId === 'transport_opensky') return await runTransportOpensky(node, forceRefresh);
    throw new Error(`Acción OSINT desconocida: ${actionId}`);
  }

  function materializeResults(store, sourceNode, result, selectedItemIds) {
    if (!store || !sourceNode || !result) return { nodesCreated: 0, edgesCreated: 0 };
    store.pushHistory();

    const patch = result.nodePatch || {};
    if (patch.subtitle && (!sourceNode.subtitle || sourceNode.subtitle === sourceNode.type)) {
      sourceNode.subtitle = patch.subtitle;
    }
    if (patch.eventDate && !sourceNode.eventDate) sourceNode.eventDate = patch.eventDate;
    if (patch.risk) sourceNode.risk = Math.max(sourceNode.risk || 0, patch.risk);
    if (patch.notesAppend) {
      sourceNode.notes = sourceNode.notes ? `${sourceNode.notes}\n\n${patch.notesAppend}` : patch.notesAppend;
    }
    if (Array.isArray(patch.properties) && patch.properties.length) {
      sourceNode.properties = sourceNode.properties || [];
      patch.properties.forEach(p => {
        if (!sourceNode.properties.some(ex => ex.key === p.key && ex.value === p.value)) {
          sourceNode.properties.push({ key: p.key, value: p.value });
        }
      });
    }
    if (Array.isArray(patch.evidences) && patch.evidences.length) {
      sourceNode.evidences = sourceNode.evidences || [];
      patch.evidences.forEach(ev => {
        if (!sourceNode.evidences.some(ex => ex.caption === ev.caption)) {
          sourceNode.evidences.push(ev);
        }
      });
    }
    if (patch.socialFields && Object.keys(patch.socialFields).length && window.Grafos.Social?.isSocialType(sourceNode.type)) {
      const sd = window.Grafos.Social.ensureSocialData(sourceNode);
      Object.entries(patch.socialFields).forEach(([k, v]) => {
        if (v && !sd.fields[k]) sd.fields[k] = v;
      });
    }

    sourceNode.osintMeta = {
      lastAction: result.actionId,
      providerSummary: result.providerSummary,
      lastFetchedAt: new Date(result.fetchedAt || Date.now()).toISOString()
    };

    const chosen = (result.items || []).filter(it => selectedItemIds.has(it.id));
    let nodesCreated = 0;
    let edgesCreated = 0;

    chosen.forEach((it, idx) => {
      const norm = String(it.label || '').trim().toLowerCase();
      let target = store.graph.nodes.find(n => n.id !== sourceNode.id && String(n.label || '').trim().toLowerCase() === norm);
      if (!target) {
        const angle = (idx / Math.max(1, chosen.length)) * Math.PI * 2;
        const ring = 220 + Math.floor(idx / 12) * 110;
        target = store.addNode({
          type: it.type || 'custom_node',
          label: it.label,
          subtitle: it.subtitle || '',
          eventDate: it.eventDate || '',
          risk: it.risk || 0,
          notes: it.notes || '',
          x: sourceNode.x + Math.cos(angle) * ring,
          y: sourceNode.y + Math.sin(angle) * ring
        });
        nodesCreated++;
      } else {
        if (it.eventDate && !target.eventDate) target.eventDate = it.eventDate;
        if (it.risk) target.risk = Math.max(target.risk || 0, it.risk);
      }

      const dupEdge = store.graph.edges.some(e =>
        e.source === sourceNode.id && e.target === target.id && (e.label || '') === (it.edgeLabel || '')
      );
      if (!dupEdge) {
        store.addEdge(sourceNode.id, target.id, {
          label: it.edgeLabel || 'Relacionado con',
          color: it.edgeColor || target.color || '#38bdf8',
          eventDate: it.eventDate || ''
        });
        edgesCreated++;
      }
    });

    store.selectSingle('nodes', sourceNode.id);
    store.scheduleSave();
    return { nodesCreated, edgesCreated };
  }

  window.Grafos.OsintOnline = {
    md5,
    getActionsForNode,
    runAction,
    materializeResults
  };
})();
