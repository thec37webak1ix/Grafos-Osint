window.Grafos = window.Grafos || {};

(function () {
  function sanitizeFilename(name) {
    return (name || 'grafo-osint')
      .toLowerCase()
      .replace(/[^a-z0-9\-_]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'grafo-osint';
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function sanitizeSafeUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s) || /^tel:/i.test(s)) return s;
    return null;
  }

  function extractNodeLinks(node) {
    const links = [];
    const seen = new Set();
    const pushLink = (label, href) => {
      const safe = sanitizeSafeUrl(href);
      if (!safe || seen.has(safe)) return;
      seen.add(safe);
      links.push({ label, href: safe });
    };

    const lbl = String(node.label || '').trim();
    if (/^https?:\/\//i.test(lbl)) pushLink('URL Principal', lbl);
    else if (node.type === 'domain' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(lbl)) pushLink(`https://${lbl}`, `https://${lbl}`);
    else if (node.type === 'email' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lbl)) pushLink(`Enviar a ${lbl}`, `mailto:${lbl}`);
    else if (node.type === 'phone_num' && /^[+\d\s().-]{6,}$/.test(lbl)) pushLink(`Llamar ${lbl}`, `tel:${lbl.replace(/\s+/g, '')}`);

    // Scan properties
    (node.properties || []).forEach(p => {
      const v = String(p.value || '').trim();
      if (/^https?:\/\//i.test(v)) pushLink(p.key || 'Enlace', v);
    });

    // Scan socialData fields & lists
    if (node.socialData) {
      const f = node.socialData.fields || {};
      if (f.profile_url) pushLink('Perfil', f.profile_url);
      if (f.external_url) pushLink('Enlace Externo', f.external_url);
      if (f.slug && /^https?:\/\//i.test(f.slug)) pushLink('Perfil', f.slug);
      if (f.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) pushLink(f.email, `mailto:${f.email}`);
      if (f.phone && /^[+\d\s().-]{6,}$/.test(f.phone)) pushLink(f.phone, `tel:${f.phone.replace(/\s+/g, '')}`);
      if (node.type === 'social_telegram' && f.username) {
        if (/^https?:\/\//i.test(f.username)) pushLink('Telegram', f.username);
        else {
          const u = f.username.replace(/^@/, '');
          if (u) pushLink(`t.me/${u}`, `https://t.me/${u}`);
        }
      }
      if (node.type === 'social_x' && f.username) {
        if (/^https?:\/\//i.test(f.username)) pushLink('X / Twitter', f.username);
        else {
          const u = f.username.replace(/^@/, '');
          if (u) pushLink(`x.com/${u}`, `https://x.com/${u}`);
        }
      }
      if (node.type === 'social_instagram' && f.username) {
        if (/^https?:\/\//i.test(f.username)) pushLink('Instagram', f.username);
        else {
          const u = f.username.replace(/^@/, '');
          if (u) pushLink(`instagram.com/${u}`, `https://instagram.com/${u}`);
        }
      }
      if (node.type === 'social_tiktok' && f.username) {
        if (/^https?:\/\//i.test(f.username)) pushLink('TikTok', f.username);
        else {
          const u = f.username.replace(/^@/, '');
          if (u) pushLink(`tiktok.com/@${u}`, `https://www.tiktok.com/@${u}`);
        }
      }
      if (node.type === 'social_github' && f.username) {
        if (/^https?:\/\//i.test(f.username)) pushLink('GitHub', f.username);
        else {
          const u = f.username.replace(/^@/, '');
          if (u) pushLink(`github.com/${u}`, `https://github.com/${u}`);
        }
      }

      Object.values(node.socialData.lists || {}).flat().forEach(item => {
        if (!item) return;
        if (/^https?:\/\//i.test(item.a || '')) pushLink(item.b || item.a, item.a);
        if (/^https?:\/\//i.test(item.b || '')) pushLink(item.a || item.b, item.b);
      });
    }

    // Crypto wallet / TX explorer links
    if (window.Grafos.Crypto && (node.type === 'crypto_wallet' || node.type === 'transaction' || node.cryptoData)) {
      const addrOrHash = node.cryptoData?.txHash || node.cryptoData?.address || lbl;
      if (window.Grafos.Crypto.detectCryptoString(addrOrHash)) {
        window.Grafos.Crypto.getExternalLinks(addrOrHash, node.cryptoData?.network || 'eth')
          .forEach(l => pushLink(l.label, l.href));
      }
    }

    // Extract inline http(s) URLs from notes
    const urlMatches = String(node.notes || '').match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
    urlMatches.forEach(u => pushLink(u, u));

    return links;
  }

  function exportJSON() {
    const store = window.Grafos.Store;
    const payload = JSON.stringify(store.graph, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    downloadBlob(blob, `${sanitizeFilename(store.graph.projectTitle)}.grafos.json`);
  }

  function resolveSelectionSubset(store) {
    const nodeIds = new Set(store.selection?.nodes || []);
    const noteIds = new Set(store.selection?.notes || []);
    const groupIds = new Set(store.selection?.groups || []);
    const edgeIds = new Set(store.selection?.edges || []);

    // When only group frames are selected, include nodes and notes inside those frames
    if (groupIds.size > 0 && nodeIds.size === 0 && noteIds.size === 0) {
      store.graph.groups.forEach(g => {
        if (!groupIds.has(g.id)) return;
        const gw = g.width || 320;
        const gh = g.height || 230;
        store.graph.nodes.forEach(n => {
          if (n.x >= g.x && n.x <= g.x + gw && n.y >= g.y && n.y <= g.y + gh) {
            nodeIds.add(n.id);
          }
        });
        store.graph.notes.forEach(nt => {
          if (nt.x >= g.x && nt.x <= g.x + gw && nt.y >= g.y && nt.y <= g.y + gh) {
            noteIds.add(nt.id);
          }
        });
      });
    }

    if (nodeIds.size === 0 && noteIds.size === 0 && groupIds.size === 0) {
      return null;
    }

    store.graph.edges.forEach(e => {
      if (nodeIds.has(e.source) && nodeIds.has(e.target)) {
        edgeIds.add(e.id);
      }
    });

    return { nodeIds, noteIds, groupIds, edgeIds };
  }

  function filterSvgToSubset(clone, subset) {
    clone.querySelectorAll('#layer-nodes .node-group').forEach(el => {
      if (!subset.nodeIds.has(el.getAttribute('data-id'))) el.remove();
    });
    clone.querySelectorAll('#layer-notes .note-group').forEach(el => {
      if (!subset.noteIds.has(el.getAttribute('data-id'))) el.remove();
    });
    clone.querySelectorAll('#layer-groups .group-frame').forEach(el => {
      if (!subset.groupIds.has(el.getAttribute('data-id'))) el.remove();
    });
    clone.querySelectorAll('#layer-edges .edge-group').forEach(el => {
      if (!subset.edgeIds.has(el.getAttribute('data-id'))) el.remove();
    });
  }

  function buildCleanExportSvg({ withSvgLinks = false, keepFullCanvas = false, onlySelected = false } = {}) {
    const store = window.Grafos.Store;
    const svgOrig = document.getElementById('graph-svg');
    const viewport = document.getElementById('viewport-transform');
    if (!svgOrig || !viewport) return null;

    const subset = onlySelected ? resolveSelectionSubset(store) : null;
    if (onlySelected && !subset) return null;

    const box = computeWorldBounds(store.graph, subset);
    const pad = onlySelected ? 55 : 70;
    const minW = onlySelected ? 100 : 400;
    const minH = onlySelected ? 100 : 300;
    const minX = box.minX - pad;
    const minY = box.minY - pad;
    const width = Math.max(minW, box.maxX - box.minX + pad * 2);
    const height = Math.max(minH, box.maxY - box.minY + pad * 2);

    const clone = svgOrig.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    if (!keepFullCanvas) {
      clone.setAttribute('width', String(Math.round(width)));
      clone.setAttribute('height', String(Math.round(height)));
      clone.setAttribute('viewBox', `${minX} ${minY} ${width} ${height}`);
    }

    if (subset) {
      filterSvgToSubset(clone, subset);
    }

    // Remove interactive editing helpers and selection/dim states
    clone.querySelectorAll('.node-port, .resize-handle, .node-select-ring, .node-hover-ring').forEach(el => el.remove());
    clone.querySelectorAll('.selected, .dimmed').forEach(el => {
      el.classList.remove('selected', 'dimmed');
    });
    const marquee = clone.querySelector('#layer-marquee');
    if (marquee) marquee.innerHTML = '';
    const preview = clone.querySelector('#layer-edge-preview');
    if (preview) preview.innerHTML = '';

    const bg = clone.querySelector('#canvas-bg');
    if (bg) {
      bg.setAttribute('x', String(minX));
      bg.setAttribute('y', String(minY));
      bg.setAttribute('width', String(width));
      bg.setAttribute('height', String(height));
    }

    const vp = clone.querySelector('#viewport-transform');
    if (vp) vp.setAttribute('transform', 'translate(0, 0) scale(1)');

    const gridRect = clone.querySelector('#grid-rect');
    if (gridRect) {
      gridRect.setAttribute('x', String(minX));
      gridRect.setAttribute('y', String(minY));
      gridRect.setAttribute('width', String(width));
      gridRect.setAttribute('height', String(height));
    }

    if (withSvgLinks) {
      clone.querySelectorAll('#layer-nodes .node-group').forEach(nodeEl => {
        const nid = nodeEl.getAttribute('data-id');
        const node = store.getNode(nid);
        if (!node) return;
        const links = extractNodeLinks(node);
        if (links.length > 0) {
          const a = document.createElementNS('http://www.w3.org/2000/svg', 'a');
          a.setAttribute('href', links[0].href);
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          nodeEl.parentNode.insertBefore(a, nodeEl);
          a.appendChild(nodeEl);
        }
      });
    }

    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = `text { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }`;
    clone.querySelector('defs').appendChild(style);

    return { svgElement: clone, width, height, minX, minY };
  }

  function computeWorldBounds(graph, subset = null) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const expand = (x, y, w = 0, h = 0) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    };

    graph.nodes.forEach(n => {
      if (subset && !subset.nodeIds.has(n.id)) return;
      if (n.shape === 'screenshot') {
        const w = n.width || 240;
        const h = n.height || 150;
        expand(n.x - w / 2, n.y - h / 2 - 20, w, h + 55);
      } else if (n.shape === 'file') {
        expand(n.x - 95, n.y - 36, 190, 72);
      } else {
        expand(n.x - 85, n.y - 60, 170, 130);
      }
    });
    graph.notes.forEach(nt => {
      if (subset && !subset.noteIds.has(nt.id)) return;
      expand(nt.x, nt.y, nt.width || 220, nt.height || 130);
    });
    graph.groups.forEach(g => {
      if (subset && !subset.groupIds.has(g.id)) return;
      expand(g.x, g.y - 24, g.width || 320, (g.height || 230) + 24);
    });

    if (!isFinite(minX)) {
      return { minX: -400, minY: -300, maxX: 400, maxY: 300 };
    }
    return { minX, minY, maxX, maxY };
  }

  function exportSVG({ onlySelected = false } = {}) {
    const store = window.Grafos.Store;
    const built = buildCleanExportSvg({ withSvgLinks: true, onlySelected });
    if (!built) {
      if (onlySelected) window.Grafos.UI?.toast('Selecciona al menos una entidad para exportar esa zona.');
      return;
    }
    const serializer = new XMLSerializer();
    const source = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializer.serializeToString(built.svgElement);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const suffix = onlySelected ? '-seleccion' : '';
    downloadBlob(blob, `${sanitizeFilename(store.graph.projectTitle)}${suffix}.svg`);
    if (onlySelected) window.Grafos.UI?.toast('Zona seleccionada exportada en SVG');
  }

  function renderSvgToPng(built, { scale = 2, maxDim = 4096, filename, successMessage = '' } = {}) {
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(built.svgElement);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const fitScale = Math.min(scale, maxDim / built.width, maxDim / built.height);
      const targetW = Math.max(1, Math.round(built.width * fitScale));
      const targetH = Math.max(1, Math.round(built.height * fitScale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0b111b';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetW, targetH);
      URL.revokeObjectURL(url);
      canvas.toBlob(pngBlob => {
        if (pngBlob) {
          downloadBlob(pngBlob, filename);
          if (successMessage) window.Grafos.UI?.toast(successMessage);
        }
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      window.Grafos.UI && window.Grafos.UI.toast('No se pudo generar el PNG; prueba exportar en SVG o HTML.');
    };
    img.src = url;
  }

  function exportPNG() {
    const store = window.Grafos.Store;
    const built = buildCleanExportSvg();
    if (!built) return;
    renderSvgToPng(built, {
      scale: 2,
      maxDim: 4096,
      filename: `${sanitizeFilename(store.graph.projectTitle)}.png`
    });
  }

  function exportSelectionPNG() {
    const store = window.Grafos.Store;
    const built = buildCleanExportSvg({ onlySelected: true });
    if (!built) {
      window.Grafos.UI?.toast('Selecciona al menos una entidad para exportar esa zona.');
      return;
    }
    renderSvgToPng(built, {
      scale: 4,
      maxDim: 8192,
      filename: `${sanitizeFilename(store.graph.projectTitle)}-seleccion.png`,
      successMessage: 'Zona seleccionada exportada en PNG de alta calidad'
    });
  }

  function exportSelectionSVG() {
    exportSVG({ onlySelected: true });
  }

  function maybeDefang(text, defang) {
    const s = String(text ?? '');
    if (!defang || !s) return s;
    const Tools = window.Grafos.OsintTools;
    return Tools && typeof Tools.defangText === 'function' ? Tools.defangText(s) : s;
  }

  function defangSocialData(socialData) {
    if (!socialData || typeof socialData !== 'object') return socialData;
    const fields = {};
    Object.entries(socialData.fields || {}).forEach(([k, v]) => {
      fields[k] = typeof v === 'string' ? maybeDefang(v, true) : v;
    });
    const lists = {};
    Object.entries(socialData.lists || {}).forEach(([lk, arr]) => {
      lists[lk] = Array.isArray(arr)
        ? arr.map(it => it ? { ...it, a: maybeDefang(it.a || '', true), b: maybeDefang(it.b || '', true) } : it)
        : arr;
    });
    return { ...socialData, fields, lists };
  }

  function buildInteractiveHtmlString(overrideGraph = null, { defang = false } = {}) {
    const store = window.Grafos.Store;
    const graph = overrideGraph || store.graph;
    const built = buildCleanExportSvg({ withSvgLinks: false, keepFullCanvas: true });
    if (!built) return '';

    const svgEl = built.svgElement;
    svgEl.removeAttribute('width');
    svgEl.removeAttribute('height');
    svgEl.setAttribute('id', 'report-svg');
    svgEl.setAttribute('style', 'width:100%;height:100%;display:block;');
    if (defang) {
      svgEl.querySelectorAll('#layer-nodes text, #layer-edges text, #layer-notes text').forEach(t => {
        t.textContent = maybeDefang(t.textContent, true);
      });
    }

    const serializer = new XMLSerializer();
    const svgMarkup = serializer.serializeToString(svgEl);

    // Enrich export payload with precomputed links & human platform names so report is self-contained
    const Icons = window.Grafos.Icons;
    const Social = window.Grafos.Social;
    const redact = Boolean(store.redactMode) && !overrideGraph;
    const exportNodes = graph.nodes.map(n => {
      const tInfo = Icons.TYPE_MAP[n.type] || Icons.TYPE_MAP.custom_node;
      const isRed = redact && (n.sensitive || n.tlp === 'RED');
      if (isRed) {
        return {
          ...n,
          label: '████████ (CENSURADO)',
          subtitle: 'Dato protegido',
          notes: '[Contenido censurado en exportación]',
          properties: [],
          socialData: null,
          cryptoData: null,
          osintMeta: null,
          screenshotData: '',
          evidences: [],
          attachments: [],
          fileData: null,
          _typeLabel: tInfo.label,
          _links: [],
          _socialSchema: null
        };
      }
      const rawLinks = extractNodeLinks(n);
      const links = defang
        ? rawLinks.map(l => ({
            label: maybeDefang(l.label, true),
            displayHref: maybeDefang(l.href, true),
            href: '',
            defanged: true
          }))
        : rawLinks;
      return {
        ...n,
        label: maybeDefang(n.label, defang),
        subtitle: maybeDefang(n.subtitle, defang),
        notes: maybeDefang(n.notes, defang),
        properties: defang
          ? (n.properties || []).map(p => ({ ...p, value: maybeDefang(p.value, true) }))
          : n.properties,
        socialData: defang ? defangSocialData(n.socialData) : n.socialData,
        _typeLabel: n.shape === 'screenshot' ? 'Captura de Pantalla' : (n.shape === 'file' ? 'Archivo Anexado' : tInfo.label),
        _links: links,
        _socialSchema: (Social && Social.isSocialType(n.type)) ? Social.getPlatformSchema(n.type) : null
      };
    });

    const exportEdges = defang
      ? (graph.edges || []).map(e => ({ ...e, label: maybeDefang(e.label, true), notes: maybeDefang(e.notes, true) }))
      : graph.edges;
    const exportNotes = defang
      ? (graph.notes || []).map(nt => ({ ...nt, title: maybeDefang(nt.title, true), text: maybeDefang(nt.text, true) }))
      : graph.notes;
    const exportNarrative = typeof graph.narrativeMd === 'string'
      ? maybeDefang(graph.narrativeMd, defang)
      : '';

    const safeRawGraph = (redact || defang)
      ? {
          ...graph,
          nodes: exportNodes.map(({ _typeLabel, _links, _socialSchema, ...rest }) => rest),
          edges: exportEdges,
          notes: exportNotes,
          narrativeMd: exportNarrative
        }
      : graph;

    const payload = {
      projectTitle: graph.projectTitle || 'Informe de Investigación',
      exportedAt: new Date().toISOString(),
      defang: Boolean(defang),
      bounds: { minX: built.minX, minY: built.minY, width: built.width, height: built.height },
      nodes: exportNodes,
      edges: exportEdges,
      notes: exportNotes,
      groups: graph.groups,
      storyboards: Array.isArray(graph.storyboards) ? graph.storyboards : [],
      narrativeMd: exportNarrative,
      rawGraph: safeRawGraph
    };

    const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
    const safeTitle = String(payload.projectTitle)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob:; img-src 'self' data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none';">
  <title>${safeTitle} — Informe Interactivo Grafos OSINT</title>
  <style>
    :root { --bg:#0b111b; --panel:#111827; --card:#162032; --elev:#1e293b; --border:#263248; --text:#e2e8f0; --muted:#94a3b8; --accent:#38bdf8; }
    * { box-sizing: border-box; }
    html, body { margin:0; height:100%; overflow:hidden; background:var(--bg); color:var(--text); font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; font-size:13px; }
    .shell { display:flex; flex-direction:column; height:100vh; }
    .bar { height:48px; background:var(--panel); border-bottom:1px solid var(--border); display:flex; align-items:center; justify-content:space-between; padding:0 14px; gap:10px; }
    .bar-left { display:flex; align-items:center; gap:10px; min-width:0; }
    .badge { font-size:10px; font-weight:700; padding:2px 8px; border-radius:99px; background:rgba(16,185,129,0.14); color:#34d399; border:1px solid rgba(16,185,129,0.35); }
    .bar-actions { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
    .btn { height:30px; padding:0 10px; border-radius:6px; border:1px solid var(--border); background:var(--elev); color:var(--text); font-size:12px; cursor:pointer; text-decoration:none; display:inline-flex; align-items:center; gap:5px; }
    .btn:hover { border-color:var(--accent); }
    .btn-primary { background:#0284c7; border-color:#0284c7; color:#fff; }
    .search { height:30px; background:var(--bg); border:1px solid var(--border); border-radius:6px; color:var(--text); padding:0 10px; width:190px; outline:none; font-size:12px; }
    .search:focus { border-color:var(--accent); }
    .main { flex:1; display:flex; min-height:0; }
    .stage { flex:1; position:relative; overflow:hidden; cursor:grab; }
    .stage:active { cursor:grabbing; }
    .side { width:360px; background:var(--panel); border-left:1px solid var(--border); display:flex; flex-direction:column; min-height:0; }
    .side-head { padding:10px 14px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; font-weight:700; font-size:12px; text-transform:uppercase; color:var(--muted); }
    .side-body { flex:1; overflow-y:auto; padding:12px; display:flex; flex-direction:column; gap:10px; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:8px; padding:10px 12px; display:flex; flex-direction:column; gap:7px; }
    .card-t { font-size:11px; font-weight:700; text-transform:uppercase; color:var(--muted); letter-spacing:0.04em; }
    .kv { display:flex; justify-content:space-between; gap:8px; border-bottom:1px solid rgba(255,255,255,0.04); padding:3px 0; font-size:12px; }
    .kv span:first-child { color:var(--muted); }
    .link-pill { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 9px; background:rgba(56,189,248,0.1); border:1px solid rgba(56,189,248,0.35); border-radius:6px; color:#7dd3fc; text-decoration:none; font-size:12px; word-break:break-all; }
    .link-pill:hover { background:rgba(56,189,248,0.2); color:#fff; }
    .file-row { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:7px 9px; background:var(--bg); border:1px solid var(--border); border-radius:6px; }
    .ext { font-family:monospace; font-size:10px; font-weight:700; padding:2px 6px; border-radius:4px; background:rgba(56,189,248,0.16); color:var(--accent); }
    .thumb { border:1px solid var(--border); border-radius:6px; overflow:hidden; background:var(--bg); cursor:pointer; }
    .thumb img { width:100%; max-height:150px; object-fit:cover; display:block; }
    .zoom-bar { position:absolute; bottom:14px; left:14px; display:flex; background:rgba(17,24,39,0.92); border:1px solid var(--border); border-radius:8px; overflow:hidden; }
    .zoom-bar button { background:transparent; border:none; color:var(--text); width:32px; height:28px; cursor:pointer; font-size:15px; }
    .zoom-bar button:hover { background:var(--elev); }
    .zoom-bar span { line-height:28px; padding:0 8px; font-size:11.5px; color:var(--muted); border-left:1px solid var(--border); border-right:1px solid var(--border); }
    .node-group { cursor:pointer; }
    .node-group.active-node { filter: drop-shadow(0 0 8px #38bdf8); }
    .node-group.sb-dim { opacity: 0.18; transition: opacity 0.2s; }
    .sb-hud { position:absolute; left:14px; right:14px; bottom:52px; max-width:540px; background:var(--panel); border:2px solid #facc15; box-shadow:4px 4px 0 #000; padding:12px 14px; border-radius:4px; z-index:20; display:flex; flex-direction:column; gap:6px; }
    .sb-hud.hidden { display:none; }
    .sb-hud-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .sb-hud-title { font-weight:800; font-size:13px; color:#facc15; }
    .sb-hud-desc { font-size:12px; color:var(--text); line-height:1.45; }
    .sb-hud-nav { display:flex; align-items:center; gap:6px; margin-top:4px; }
    .modal { position:fixed; inset:0; background:rgba(0,0,0,0.78); display:flex; align-items:center; justify-content:center; padding:20px; z-index:50; }
    .modal.hidden { display:none; }
    .modal-box { background:var(--panel); border:1px solid var(--border); border-radius:10px; width:min(92vw,960px); max-height:90vh; display:flex; flex-direction:column; overflow:hidden; }
    .modal-h { padding:10px 14px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; }
    .modal-b { flex:1; overflow:auto; padding:14px; background:#070b14; }
    pre { margin:0; font-family:monospace; font-size:12.5px; line-height:1.5; white-space:pre-wrap; word-break:break-word; color:#e2e8f0; }
    @media (max-width: 900px) { .main { flex-direction:column; } .side { width:100%; height:44vh; border-left:none; border-top:1px solid var(--border); } }
  </style>
</head>
<body>
  <div class="shell">
    <header class="bar">
      <div class="bar-left">
        <strong style="font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${safeTitle}</strong>
        <span class="badge">INFORME OFFLINE</span>
        ${defang ? '<span class="badge" style="background:rgba(250,204,21,0.14);color:#facc15;border-color:rgba(250,204,21,0.35);">DEFANGED</span>' : ''}
      </div>
      <div class="bar-actions">
        <input id="q" class="search" type="search" placeholder="Buscar nodo, link o archivo...">
        ${payload.storyboards.length ? `<button id="btn-sb-play" class="btn" style="border-color:#facc15;color:#facc15;font-weight:700;">▶ Storyboard (${payload.storyboards.length})</button>` : ''}
        <button id="btn-index" class="btn">Índice de Archivos y Enlaces</button>
        <button id="btn-dl-project" class="btn btn-primary">Descargar .grafos.json</button>
      </div>
    </header>
    <div class="main">
      <div id="stage" class="stage">
        ${svgMarkup}
        <div id="sb-hud" class="sb-hud hidden">
          <div class="sb-hud-head">
            <span id="sb-title" class="sb-hud-title"></span>
            <button id="sb-close" class="btn" style="height:24px;padding:0 8px;">✕</button>
          </div>
          <div id="sb-desc" class="sb-hud-desc"></div>
          <div class="sb-hud-nav">
            <button id="sb-prev" class="btn" style="height:26px;">◀ Anterior</button>
            <span id="sb-step" style="font-family:monospace;font-size:11px;color:var(--muted);"></span>
            <button id="sb-next" class="btn btn-primary" style="height:26px;">Siguiente ▶</button>
          </div>
        </div>
        <div class="zoom-bar">
          <button id="z-in">+</button>
          <span id="z-lbl">100%</span>
          <button id="z-out">−</button>
          <button id="z-fit" title="Ajustar">⊡</button>
        </div>
      </div>
      <aside class="side">
        <div class="side-head">
          <span id="side-title">Índice del Informe</span>
          <span id="side-sub" style="font-weight:400"></span>
        </div>
        <div id="side-body" class="side-body"></div>
      </aside>
    </div>
  </div>

  <div id="modal" class="modal hidden">
    <div class="modal-box">
      <div class="modal-h">
        <strong id="m-title">Vista</strong>
        <div style="display:flex;gap:8px;">
          <a id="m-dl" class="btn btn-primary" download>Descargar</a>
          <button id="m-close" class="btn">Cerrar</button>
        </div>
      </div>
      <div id="m-body" class="modal-b"></div>
    </div>
  </div>

  <script id="grafos-data" type="application/json">${safeJson}</script>
  <script>
    (function () {
      const DATA = JSON.parse(document.getElementById('grafos-data').textContent);
      const svg = document.getElementById('report-svg');
      const vp = document.getElementById('viewport-transform');
      const stage = document.getElementById('stage');
      const sideTitle = document.getElementById('side-title');
      const sideBody = document.getElementById('side-body');
      let tx = 0, ty = 0, zoom = 1;

      function esc(s) {
        return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      }
      function fmtSize(b) {
        b = Number(b) || 0;
        if (b < 1024) return b + ' B';
        if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
        return (b / 1048576).toFixed(2) + ' MB';
      }
      function applyTransform() {
        vp.setAttribute('transform', 'translate(' + tx + ',' + ty + ') scale(' + zoom + ')');
        document.getElementById('z-lbl').textContent = Math.round(zoom * 100) + '%';
      }
      function fit() {
        const r = stage.getBoundingClientRect();
        const b = DATA.bounds;
        if (!r.width || !r.height) return;
        zoom = Math.min(1.35, Math.max(0.2, Math.min(r.width / b.width, r.height / b.height)));
        const cx = b.minX + b.width / 2, cy = b.minY + b.height / 2;
        tx = r.width / 2 - cx * zoom;
        ty = r.height / 2 - cy * zoom;
        applyTransform();
      }

      // Pan & zoom
      let drag = null, moved = false;
      stage.addEventListener('wheel', function (e) {
        e.preventDefault();
        const r = stage.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const nz = Math.min(3.5, Math.max(0.18, zoom * factor));
        const ratio = nz / zoom;
        const sx = e.clientX - r.left, sy = e.clientY - r.top;
        tx = sx - (sx - tx) * ratio;
        ty = sy - (sy - ty) * ratio;
        zoom = nz;
        applyTransform();
      }, { passive: false });
      stage.addEventListener('mousedown', function (e) {
        drag = { x: e.clientX, y: e.clientY, tx, ty };
        moved = false;
      });
      window.addEventListener('mousemove', function (e) {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) moved = true;
        tx = drag.tx + dx; ty = drag.ty + dy;
        applyTransform();
      });
      window.addEventListener('mouseup', function () { drag = null; });

      document.getElementById('z-in').onclick = function () { zoom = Math.min(3.5, zoom * 1.2); applyTransform(); };
      document.getElementById('z-out').onclick = function () { zoom = Math.max(0.18, zoom * 0.83); applyTransform(); };
      document.getElementById('z-fit').onclick = fit;

      function openPreviewFile(fileData) {
        document.getElementById('m-title').textContent = fileData.name + ' (' + fmtSize(fileData.size) + ')';
        const dl = document.getElementById('m-dl');
        dl.href = fileData.dataUrl || ('data:text/plain;charset=utf-8,' + encodeURIComponent(fileData.textContent || ''));
        dl.download = fileData.name || 'archivo';
        const body = document.getElementById('m-body');
        body.innerHTML = '';
        if (typeof fileData.textContent === 'string') {
          const pre = document.createElement('pre');
          pre.textContent = fileData.textContent;
          body.appendChild(pre);
        } else {
          body.innerHTML = '<p style="color:#94a3b8">Archivo binario incrustado (' + esc(fileData.ext) + '). Haz clic en <strong>Descargar</strong> arriba.</p>';
        }
        document.getElementById('modal').classList.remove('hidden');
      }
      function openPreviewImage(dataUrl, title) {
        document.getElementById('m-title').textContent = title || 'Captura';
        const dl = document.getElementById('m-dl');
        dl.href = dataUrl; dl.download = 'captura.png';
        document.getElementById('m-body').innerHTML = '<div style="text-align:center"><img src="' + dataUrl + '" style="max-width:100%;max-height:74vh;border-radius:6px;"></div>';
        document.getElementById('modal').classList.remove('hidden');
      }
      document.getElementById('m-close').onclick = function () { document.getElementById('modal').classList.add('hidden'); };
      document.getElementById('modal').onclick = function (e) { if (e.target.id === 'modal') e.target.classList.add('hidden'); };

      function downloadFileObj(fileData) {
        const a = document.createElement('a');
        a.href = fileData.dataUrl || ('data:text/plain;charset=utf-8,' + encodeURIComponent(fileData.textContent || ''));
        a.download = fileData.name || 'archivo';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      }

      function showIndex(filter) {
        const q = (filter || '').trim().toLowerCase();
        sideTitle.textContent = 'Índice del Informe';
        svg.querySelectorAll('.node-group').forEach(el => el.classList.remove('active-node'));

        const allFiles = [], allShots = [], allLinks = [];
        DATA.nodes.forEach(n => {
          if (n.shape === 'file' && n.fileData) allFiles.push({ node: n, file: n.fileData });
          (n.attachments || []).forEach(a => allFiles.push({ node: n, file: a }));
          if (n.shape === 'screenshot' && n.screenshotData) allShots.push({ node: n, dataUrl: n.screenshotData, title: n.label });
          (n.evidences || []).forEach(ev => allShots.push({ node: n, dataUrl: ev.dataUrl, title: ev.caption || n.label }));
          (n._links || []).forEach(l => allLinks.push({ node: n, link: l }));
        });

        let html = '<div class="card"><div class="card-t">Resumen</div>' +
          '<div class="kv"><span>Entidades</span><strong>' + DATA.nodes.length + '</strong></div>' +
          '<div class="kv"><span>Conexiones</span><strong>' + DATA.edges.length + '</strong></div>' +
          '<div class="kv"><span>Archivos descargables</span><strong>' + allFiles.length + '</strong></div>' +
          '<div class="kv"><span>Capturas</span><strong>' + allShots.length + '</strong></div>' +
          '<div class="kv"><span>Enlaces funcionales</span><strong>' + allLinks.length + '</strong></div></div>';

        if (DATA.narrativeMd && DATA.narrativeMd.trim()) {
          html += '<div class="card"><div class="card-t">Narrativa / Bitácora del Caso</div><div style="white-space:pre-wrap;font-size:12px;line-height:1.5;color:#cbd5e1">' + esc(DATA.narrativeMd) + '</div></div>';
        }

        const fFiles = allFiles.filter(x => !q || (x.file.name + ' ' + x.node.label).toLowerCase().includes(q));
        html += '<div class="card"><div class="card-t">Archivos Anexados (' + fFiles.length + ')</div>';
        if (!fFiles.length) html += '<span style="color:var(--muted)">Sin archivos.</span>';
        fFiles.forEach((x, i) => {
          html += '<div class="file-row"><div style="min-width:0;flex:1"><span class="ext">' + esc(x.file.ext) + '</span> <strong style="font-size:12px">' + esc(x.file.name) + '</strong><div style="font-size:10.5px;color:var(--muted)">' + esc(x.node.label) + ' · ' + fmtSize(x.file.size) + '</div></div><div style="display:flex;gap:4px;"><button class="btn" style="height:26px;padding:0 7px" data-idx-view="' + i + '">Ver</button><button class="btn btn-primary" style="height:26px;padding:0 7px" data-idx-dl="' + i + '">↓</button></div></div>';
        });
        html += '</div>';

        const fLinks = allLinks.filter(x => !q || (x.link.label + ' ' + (x.link.displayHref || x.link.href || '') + ' ' + x.node.label).toLowerCase().includes(q));
        html += '<div class="card"><div class="card-t">' + (DATA.defang ? 'Enlaces (Defanged)' : 'Enlaces Funcionales') + ' (' + fLinks.length + ')</div>';
        if (!fLinks.length) html += '<span style="color:var(--muted)">Sin enlaces.</span>';
        fLinks.forEach(x => {
          if (DATA.defang || x.link.defanged || !x.link.href) {
            const extra = x.link.displayHref && x.link.displayHref !== x.link.label ? ' (' + esc(x.link.displayHref) + ')' : '';
            html += '<div class="link-pill" style="cursor:default"><span><strong>' + esc(x.node.label) + '</strong> · ' + esc(x.link.label) + extra + '</span><span>🛡️</span></div>';
          } else {
            html += '<a class="link-pill" href="' + esc(x.link.href) + '" target="_blank" rel="noopener noreferrer"><span><strong>' + esc(x.node.label) + '</strong> · ' + esc(x.link.label) + '</span><span>↗</span></a>';
          }
        });
        html += '</div>';

        const fShots = allShots.filter(x => !q || (x.title + ' ' + x.node.label).toLowerCase().includes(q));
        if (fShots.length) {
          html += '<div class="card"><div class="card-t">Capturas (' + fShots.length + ')</div>';
          fShots.forEach((s, i) => {
            html += '<div class="thumb" data-idx-shot="' + i + '"><img src="' + s.dataUrl + '"><div style="padding:5px 8px;font-size:11px;color:var(--muted)">' + esc(s.title) + '</div></div>';
          });
          html += '</div>';
        }

        sideBody.innerHTML = html;
        sideBody.querySelectorAll('[data-idx-view]').forEach(b => b.onclick = () => openPreviewFile(fFiles[b.dataset.idxView].file));
        sideBody.querySelectorAll('[data-idx-dl]').forEach(b => b.onclick = () => downloadFileObj(fFiles[b.dataset.idxDl].file));
        sideBody.querySelectorAll('[data-idx-shot]').forEach(el => el.onclick = () => {
          const s = fShots[el.dataset.idxShot]; openPreviewImage(s.dataUrl, s.title);
        });
      }

      function showNode(nodeId) {
        const n = DATA.nodes.find(x => x.id === nodeId);
        if (!n) return;
        sideTitle.textContent = n._typeLabel || 'Entidad';
        svg.querySelectorAll('.node-group').forEach(el => {
          el.classList.toggle('active-node', el.getAttribute('data-id') === nodeId);
        });

        let html = '<div class="card"><div style="font-size:15px;font-weight:700">' + esc(n.label) + '</div>' +
          (n.subtitle ? '<div style="color:var(--muted)">' + esc(n.subtitle) + '</div>' : '') +
          '<div class="kv"><span>TLP</span><strong>' + esc(n.tlp || 'CLEAR') + '</strong></div>' +
          (n.admiralty ? '<div class="kv"><span>Escala OTAN</span><strong>' + esc(n.admiralty) + '</strong></div>' : '') +
          (n.eventDate ? '<div class="kv"><span>Fecha Evento</span><strong>' + esc(n.eventDate) + '</strong></div>' : '') +
          '<div class="kv"><span>Riesgo</span><strong>' + (n.risk || 0) + '%</strong></div>' +
          (n.notes ? '<div style="margin-top:4px;color:#cbd5e1;white-space:pre-wrap">' + esc(n.notes) + '</div>' : '') +
          '</div>';

        if (n._links && n._links.length) {
          html += '<div class="card"><div class="card-t">' + (DATA.defang ? 'Enlaces (Defanged)' : 'Enlaces Directos') + '</div>';
          n._links.forEach(l => {
            if (DATA.defang || l.defanged || !l.href) {
              const extra = l.displayHref && l.displayHref !== l.label ? ' (' + esc(l.displayHref) + ')' : '';
              html += '<div class="link-pill" style="cursor:default"><span>' + esc(l.label) + extra + '</span><span>🛡️</span></div>';
            } else {
              html += '<a class="link-pill" href="' + esc(l.href) + '" target="_blank" rel="noopener noreferrer"><span>' + esc(l.label) + '</span><span>↗</span></a>';
            }
          });
          html += '</div>';
        }

        if (n.shape === 'file' && n.fileData) {
          html += '<div class="card"><div class="card-t">Archivo Anexado</div>' +
            '<div class="file-row"><div><span class="ext">' + esc(n.fileData.ext) + '</span> <strong>' + esc(n.fileData.name) + '</strong><div style="font-size:11px;color:var(--muted)">' + fmtSize(n.fileData.size) + (n.fileData.sha256 ? ' · SHA256: ' + esc(n.fileData.sha256.slice(0, 16)) + '…' : '') + '</div></div></div>' +
            '<div style="display:flex;gap:6px;"><button id="n-file-view" class="btn">Ver Contenido</button><button id="n-file-dl" class="btn btn-primary">Descargar</button></div></div>';
        }

        if (n.attachments && n.attachments.length) {
          html += '<div class="card"><div class="card-t">Archivos Adjuntos (' + n.attachments.length + ')</div>';
          n.attachments.forEach((a, i) => {
            html += '<div class="file-row"><div style="min-width:0;flex:1"><span class="ext">' + esc(a.ext) + '</span> <strong>' + esc(a.name) + '</strong></div><div style="display:flex;gap:4px;"><button class="btn" style="height:26px;padding:0 7px" data-att-v="' + i + '">Ver</button><button class="btn btn-primary" style="height:26px;padding:0 7px" data-att-d="' + i + '">↓</button></div></div>';
          });
          html += '</div>';
        }

        if (n.shape === 'screenshot' && n.screenshotData) {
          html += '<div class="card"><div class="card-t">Captura en Lienzo</div><div class="thumb" id="n-shot-thumb"><img src="' + n.screenshotData + '"></div></div>';
        }
        if (n.evidences && n.evidences.length) {
          html += '<div class="card"><div class="card-t">Capturas Adjuntas (' + n.evidences.length + ')</div>';
          n.evidences.forEach((ev, i) => {
            html += '<div class="thumb" data-ev-v="' + i + '"><img src="' + ev.dataUrl + '"><div style="padding:4px 7px;font-size:11px;color:var(--muted)">' + esc(ev.caption || 'Captura') + '</div></div>';
          });
          html += '</div>';
        }

        if (n.socialData && n._socialSchema) {
          html += '<div class="card"><div class="card-t">Ficha OSINT · ' + esc(n._socialSchema.name) + '</div>';
          const f = n.socialData.fields || {};
          n._socialSchema.fields.forEach(def => {
            if (f[def.key]) html += '<div class="kv"><span>' + esc(def.label) + '</span><strong>' + esc(f[def.key]) + '</strong></div>';
          });
          const l = n.socialData.lists || {};
          [['previous_usernames','Alias anteriores'],['groups','Grupos / Canales'],['linked_accounts','Cuentas vinculadas']].forEach(([k, lbl]) => {
            if (l[k] && l[k].length) {
              html += '<div style="margin-top:5px;font-size:11px;color:var(--muted)"><strong>' + lbl + '</strong></div>';
              l[k].forEach(it => { html += '<div class="kv"><span>' + esc(it.a) + '</span><span>' + esc(it.b) + '</span></div>'; });
            }
          });
          html += '</div>';
        }

        if (n.cryptoData) {
          html += '<div class="card"><div class="card-t">Ficha Cripto</div>';
          if (n.cryptoData.network) html += '<div class="kv"><span>Red</span><strong>' + esc(n.cryptoData.network.toUpperCase()) + '</strong></div>';
          if (n.cryptoData.address) html += '<div class="kv"><span>Dirección</span><strong style="word-break:break-all">' + esc(n.cryptoData.address) + '</strong></div>';
          if (n.cryptoData.txHash) html += '<div class="kv"><span>TX Hash</span><strong style="word-break:break-all">' + esc(n.cryptoData.txHash) + '</strong></div>';
          if (n.cryptoData.balance) html += '<div class="kv"><span>Balance</span><strong>' + esc(n.cryptoData.balance) + '</strong></div>';
          if (n.cryptoData.totalPortfolioUsd > 0) html += '<div class="kv"><span>Portafolio USD</span><strong>$' + Number(n.cryptoData.totalPortfolioUsd).toFixed(2) + '</strong></div>';
          if (n.cryptoData.contractName) html += '<div class="kv"><span>Contrato</span><strong>' + esc(n.cryptoData.contractName) + '</strong></div>';
          if (n.cryptoData.entityTag) html += '<div class="kv"><span>Etiqueta</span><strong>' + esc(n.cryptoData.entityTag) + '</strong></div>';
          const hList = (n.cryptoData.cachedHoldings || []).filter(h => !h.possibleSpam).slice(0, 12);
          if (hList.length) {
            html += '<div style="margin-top:5px;font-size:11px;color:var(--muted)"><strong>Token Holdings</strong></div>';
            hList.forEach(h => {
              html += '<div class="kv"><span>' + esc(h.balanceFormatted || h.symbol) + '</span><strong>' + (h.usdValue > 0 ? '$' + Number(h.usdValue).toFixed(2) : '—') + '</strong></div>';
            });
          }
          html += '</div>';
        }

        if (n.properties && n.properties.length) {
          html += '<div class="card"><div class="card-t">Atributos</div>';
          n.properties.forEach(p => { html += '<div class="kv"><span>' + esc(p.key) + '</span><strong>' + esc(p.value) + '</strong></div>'; });
          html += '</div>';
        }

        const rel = DATA.edges.filter(e => e.source === n.id || e.target === n.id);
        if (rel.length) {
          html += '<div class="card"><div class="card-t">Conexiones (' + rel.length + ')</div>';
          rel.forEach(e => {
            const other = DATA.nodes.find(x => x.id === (e.source === n.id ? e.target : e.source));
            if (other) html += '<div class="file-row" style="cursor:pointer" data-jump="' + other.id + '"><span>' + (e.source === n.id ? '→ ' : '← ') + '<strong>' + esc(other.label) + '</strong></span><span style="color:var(--muted);font-size:11px">' + esc(e.label) + '</span></div>';
          });
          html += '</div>';
        }

        sideBody.innerHTML = html;
        document.getElementById('n-file-view')?.addEventListener('click', () => openPreviewFile(n.fileData));
        document.getElementById('n-file-dl')?.addEventListener('click', () => downloadFileObj(n.fileData));
        document.getElementById('n-shot-thumb')?.addEventListener('click', () => openPreviewImage(n.screenshotData, n.label));
        sideBody.querySelectorAll('[data-att-v]').forEach(b => b.onclick = () => openPreviewFile(n.attachments[b.dataset.attV]));
        sideBody.querySelectorAll('[data-att-d]').forEach(b => b.onclick = () => downloadFileObj(n.attachments[b.dataset.attD]));
        sideBody.querySelectorAll('[data-ev-v]').forEach(el => el.onclick = () => {
          const ev = n.evidences[el.dataset.evV]; openPreviewImage(ev.dataUrl, ev.caption || n.label);
        });
        sideBody.querySelectorAll('[data-jump]').forEach(el => el.onclick = () => showNode(el.dataset.jump));
      }

      svg.querySelectorAll('.node-group').forEach(el => {
        el.addEventListener('click', function () {
          if (moved) return;
          showNode(el.getAttribute('data-id'));
        });
      });
      document.getElementById('btn-index').onclick = () => showIndex(document.getElementById('q').value);
      document.getElementById('q').addEventListener('input', (e) => showIndex(e.target.value));
      document.getElementById('btn-dl-project').onclick = () => {
        const blob = new Blob([JSON.stringify(DATA.rawGraph, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'proyecto.grafos.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      };

      // Storyboard Guided Presentation Mode
      var sbIdx = 0;
      function applyScene(idx) {
        var scenes = DATA.storyboards || [];
        if (!scenes.length) return;
        sbIdx = (idx + scenes.length) % scenes.length;
        var sc = scenes[sbIdx];
        document.getElementById('sb-title').textContent = sc.title || ('Escena ' + (sbIdx + 1));
        document.getElementById('sb-desc').textContent = sc.description || '';
        document.getElementById('sb-step').textContent = (sbIdx + 1) + ' / ' + scenes.length;
        document.getElementById('sb-hud').classList.remove('hidden');
        var focusSet = new Set(sc.nodeIds || []);
        svg.querySelectorAll('.node-group').forEach(function (el) {
          var nid = el.getAttribute('data-id');
          el.classList.toggle('sb-dim', focusSet.size > 0 && !focusSet.has(nid));
          el.classList.toggle('active-node', focusSet.has(nid));
        });
        if (sc.focusCenter) {
          var r = stage.getBoundingClientRect();
          zoom = sc.focusCenter.zoom || 1;
          tx = r.width / 2 - (sc.focusCenter.x || 0) * zoom;
          ty = r.height / 2 - (sc.focusCenter.y || 0) * zoom;
          applyTransform();
        }
      }
      var sbPlayBtn = document.getElementById('btn-sb-play');
      if (sbPlayBtn) {
        sbPlayBtn.onclick = function () { applyScene(0); };
        document.getElementById('sb-prev').onclick = function () { applyScene(sbIdx - 1); };
        document.getElementById('sb-next').onclick = function () { applyScene(sbIdx + 1); };
        document.getElementById('sb-close').onclick = function () {
          document.getElementById('sb-hud').classList.add('hidden');
          svg.querySelectorAll('.node-group').forEach(function (el) { el.classList.remove('sb-dim', 'active-node'); });
        };
      }

      fit();
      showIndex('');
    })();
  </script>
</body>
</html>`;
  }

  function exportInteractiveHTML({ defang = false } = {}) {
    const store = window.Grafos.Store;
    const html = buildInteractiveHtmlString(null, { defang });
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFilename(store.graph.projectTitle)}-informe.html`);
  }

  function exportMarkdown({ defang = false } = {}) {
    const store = window.Grafos.Store;
    const g = store.graph;
    const redact = Boolean(store.redactMode);
    const Icons = window.Grafos.Icons;
    const Social = window.Grafos.Social;

    const lines = [];
    lines.push(`# ${g.projectTitle || 'Informe de Investigación'}`);
    lines.push(`_Exportado localmente el ${new Date().toLocaleString()}${redact ? ' · MODO CENSURA ACTIVO' : ''}${defang ? ' · IOCs DEFANGED' : ''}_\n`);
    lines.push(`## Resumen`);
    lines.push(`- **Entidades:** ${g.nodes.length}`);
    lines.push(`- **Conexiones:** ${g.edges.length}`);
    lines.push(`- **Notas adhesivas:** ${g.notes.length}`);
    lines.push(`- **Grupos:** ${g.groups.length}\n`);

    if (g.tasks && g.tasks.length) {
      lines.push(`## Checklist de Investigación`);
      g.tasks.forEach(t => lines.push(`- [${t.done ? 'x' : ' '}] ${maybeDefang(t.text, defang)}`));
      lines.push('');
    }

    if (g.narrativeMd && g.narrativeMd.trim()) {
      lines.push(`## Libreta de Investigación / Narrativa`);
      lines.push(maybeDefang(g.narrativeMd.trim(), defang) + '\n');
    }

    if (g.ach?.hypotheses?.length && window.Grafos.Intel) {
      const achRes = window.Grafos.Intel.evaluateAchMatrix(g);
      lines.push(`## Evaluación de Hipótesis (ACH)`);
      achRes.ranked.forEach((r, i) => {
        lines.push(`${i + 1}. **${r.hypothesis.title}** — Refutaciones ponderadas: ${r.refutationWeight.toFixed(2)} (${r.refutes}) · Confirmaciones: ${r.confirms}`);
      });
      lines.push('');
    }

    const timeline = [];
    g.nodes.forEach(n => {
      if (n.eventDate) {
        const lbl = (redact && (n.sensitive || n.tlp === 'RED')) ? '████████' : maybeDefang(n.label, defang);
        timeline.push({ date: n.eventDate, kind: 'Entidad', label: lbl });
      }
    });
    g.edges.forEach(e => {
      if (e.eventDate) {
        const s = store.getNode(e.source);
        const t = store.getNode(e.target);
        const sLbl = (redact && (s?.sensitive || s?.tlp === 'RED')) ? '████' : maybeDefang(s?.label || '?', defang);
        const tLbl = (redact && (t?.sensitive || t?.tlp === 'RED')) ? '████' : maybeDefang(t?.label || '?', defang);
        timeline.push({ date: e.eventDate, kind: 'Relación', label: `${sLbl} → ${tLbl} (${maybeDefang(e.label || '', defang)})` });
      }
    });
    if (timeline.length) {
      timeline.sort((a, b) => a.date.localeCompare(b.date));
      lines.push(`## Cronología / Línea de Tiempo`);
      timeline.forEach(ev => lines.push(`- **${ev.date}** [${ev.kind}]: ${ev.label}`));
      lines.push('');
    }

    lines.push(`## Entidades (${g.nodes.length})`);
    g.nodes.forEach(n => {
      const tInfo = Icons.TYPE_MAP[n.type] || Icons.TYPE_MAP.custom_node;
      const isRed = redact && (n.sensitive || n.tlp === 'RED');
      const lbl = isRed ? '████████ (CENSURADO)' : maybeDefang(n.label, defang);
      lines.push(`### ${lbl} (${tInfo.label})`);
      lines.push(`- **TLP:** ${n.tlp || 'CLEAR'} | **Riesgo:** ${n.risk || 0}%${n.admiralty ? ` | **Escala OTAN:** ${n.admiralty}` : ''}${n.eventDate ? ` | **Fecha:** ${n.eventDate}` : ''}`);
      if (!isRed) {
        if (n.subtitle) lines.push(`- **Subtítulo:** ${maybeDefang(n.subtitle, defang)}`);
        if (n.notes) lines.push(`- **Notas:** ${maybeDefang(n.notes.replace(/\n/g, ' '), defang)}`);
        const links = extractNodeLinks(n);
        if (links.length) {
          const linksMd = defang
            ? links.map(l => {
                const dLbl = maybeDefang(l.label, true);
                const dHref = maybeDefang(l.href, true);
                return dLbl === dHref ? `\`${dHref}\`` : `${dLbl}: \`${dHref}\``;
              }).join(' · ')
            : links.map(l => `[${l.label}](${l.href})`).join(' · ');
          lines.push(`- **Enlaces:** ${linksMd}`);
        }
        (n.properties || []).forEach(p => lines.push(`- **${p.key}:** ${maybeDefang(p.value, defang)}`));
        if (n.socialData && Social?.isSocialType(n.type)) {
          const schema = Social.getPlatformSchema(n.type);
          Object.entries(n.socialData.fields || {}).forEach(([k, v]) => {
            if (!v) return;
            const fd = schema.fields.find(f => f.key === k);
            lines.push(`  - ${fd ? fd.label : k}: ${maybeDefang(v, defang)}`);
          });
          (n.socialData.lists?.previous_usernames || []).forEach(u => lines.push(`  - Alias anterior: ${maybeDefang(u.a, defang)} (${maybeDefang(u.b || '', defang)})`));
          (n.socialData.lists?.groups || []).forEach(gr => lines.push(`  - Grupo/Canal: ${maybeDefang(gr.a, defang)} (${maybeDefang(gr.b || '', defang)})`));
          (n.socialData.lists?.linked_accounts || []).forEach(la => lines.push(`  - Cuenta vinculada: ${maybeDefang(la.a, defang)} (${maybeDefang(la.b || '', defang)})`));
        }
        if (n.cryptoData) {
          const cd = n.cryptoData;
          if (cd.network) lines.push(`- **Red Cripto:** ${cd.network.toUpperCase()}`);
          if (cd.address) lines.push(`- **Dirección:** \`${cd.address}\``);
          if (cd.txHash) lines.push(`- **TX Hash:** \`${cd.txHash}\``);
          if (cd.balance) lines.push(`- **Balance:** ${cd.balance}`);
          if (cd.contractName) lines.push(`- **Contrato:** ${cd.contractName}`);
          if (cd.entityTag) lines.push(`- **Etiqueta entidad:** ${maybeDefang(cd.entityTag, defang)}`);
        }
        if (n.fileData) {
          lines.push(`- **Archivo anexado:** \`${n.fileData.name}\` (${n.fileData.ext})${n.fileData.sha256 ? ` · SHA-256: \`${n.fileData.sha256}\`` : ''}`);
        }
        (n.attachments || []).forEach(a => {
          lines.push(`- **Adjunto:** \`${a.name}\` (${a.ext})${a.sha256 ? ` · SHA-256: \`${a.sha256}\`` : ''}`);
        });
      }
      lines.push('');
    });

    if (g.edges.length) {
      lines.push(`## Conexiones (${g.edges.length})`);
      lines.push(`| Origen | Relación | Destino | Fecha | OTAN |`);
      lines.push(`|---|---|---|---|---|`);
      g.edges.forEach(e => {
        const s = store.getNode(e.source);
        const t = store.getNode(e.target);
        const sl = (redact && (s?.sensitive || s?.tlp === 'RED')) ? '████' : maybeDefang(s?.label || '?', defang);
        const tl = (redact && (t?.sensitive || t?.tlp === 'RED')) ? '████' : maybeDefang(t?.label || '?', defang);
        lines.push(`| ${sl} | ${maybeDefang(e.label || '—', defang)} | ${tl} | ${e.eventDate || '—'} | ${e.admiralty || '—'} |`);
      });
      lines.push('');
    }

    if (g.notes.length) {
      lines.push(`## Anotaciones en Lienzo`);
      g.notes.forEach(nt => {
        lines.push(`### ${maybeDefang(nt.title || 'Nota', defang)}`);
        lines.push(`${maybeDefang(nt.text || '', defang)}\n`);
      });
    }

    const md = lines.join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFilename(g.projectTitle)}-informe.md`);
    return md;
  }

  function exportPrintablePDF() {
    const store = window.Grafos.Store;
    const g = store.graph;
    const redact = Boolean(store.redactMode);
    const built = buildCleanExportSvg({ withSvgLinks: true });
    if (!built) return;

    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const serializer = new XMLSerializer();
    const svgEl = built.svgElement;
    svgEl.removeAttribute('width');
    svgEl.removeAttribute('height');
    svgEl.setAttribute('style', 'width:100%;max-height:430px;border-radius:8px;border:1px solid #cbd5e1;');
    const svgMarkup = serializer.serializeToString(svgEl);

    const nodesHtml = g.nodes.map(n => {
      const isRed = redact && (n.sensitive || n.tlp === 'RED');
      const lbl = isRed ? '████████ (CENSURADO)' : n.label;
      const links = isRed ? [] : extractNodeLinks(n);
      const linksHtml = links.map(l => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join(', ');
      const sha = n.fileData?.sha256 ? `<div style="font-family:monospace;font-size:10px;color:#475569">SHA-256: ${esc(n.fileData.sha256)}</div>` : '';
      const shotImg = (!isRed && n.shape === 'screenshot' && n.screenshotData)
        ? `<div><img src="${n.screenshotData}" style="max-width:280px;max-height:170px;border:1px solid #cbd5e1;border-radius:4px;margin-top:6px;"></div>` : '';
      return `<div style="border:1px solid #e2e8f0;border-radius:6px;padding:10px;margin-bottom:8px;page-break-inside:avoid;">
        <div style="display:flex;justify-content:space-between;">
          <strong>${esc(lbl)}</strong>
          <span style="font-size:11px;color:#475569">TLP:${esc(n.tlp || 'CLEAR')} · Riesgo:${n.risk || 0}%${n.admiralty ? ` · OTAN:${esc(n.admiralty)}` : ''}${n.eventDate ? ` · ${esc(n.eventDate)}` : ''}</span>
        </div>
        ${!isRed && n.subtitle ? `<div style="font-size:12px;color:#475569">${esc(n.subtitle)}</div>` : ''}
        ${!isRed && n.notes ? `<div style="font-size:12px;margin-top:4px;white-space:pre-wrap">${esc(n.notes)}</div>` : ''}
        ${linksHtml ? `<div style="font-size:11px;margin-top:4px;">Enlaces: ${linksHtml}</div>` : ''}
        ${sha}${shotImg}
      </div>`;
    }).join('');

    const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>${esc(g.projectTitle)} — Informe PDF</title>
<style>
  body { font-family: system-ui, sans-serif; color: #0f172a; margin: 24px; line-height: 1.45; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  h2 { margin: 18px 0 8px; font-size: 14px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; text-transform: uppercase; color: #334155; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 14px; }
  @media print { body { margin: 12mm; } }
</style></head><body>
  <h1>${esc(g.projectTitle || 'Informe de Investigación')}</h1>
  <div class="meta">Generado localmente el ${esc(new Date().toLocaleString())} · ${g.nodes.length} entidades · ${g.edges.length} conexiones${redact ? ' · MODO CENSURA ACTIVO' : ''}</div>
  <h2>Mapa Visual del Grafo</h2>
  ${svgMarkup}
  <h2>Detalle de Entidades y Evidencia</h2>
  ${nodesHtml}
</body></html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (e) {
          window.Grafos.UI?.toast('No se pudo abrir el diálogo de impresión.');
        }
        setTimeout(() => iframe.remove(), 4000);
      }, 150);
    };
  }

  function exportGeoJSON() {
    const store = window.Grafos.Store;
    const res = window.Grafos.OsintTools.buildGeoJSON(store.graph);
    if (!res.count) {
      window.Grafos.UI?.toast('No se encontraron nodos con coordenadas GPS (ej. 40.4168, -3.7038).');
      return;
    }
    const blob = new Blob([res.json], { type: 'application/geo+json;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFilename(store.graph.projectTitle)}.geojson`);
    window.Grafos.UI?.toast(`Exportadas ${res.count} ubicaciones a GeoJSON`);
  }

  function exportKML() {
    const store = window.Grafos.Store;
    const res = window.Grafos.OsintTools.buildKML(store.graph);
    if (!res.count) {
      window.Grafos.UI?.toast('No se encontraron nodos con coordenadas GPS.');
      return;
    }
    const blob = new Blob([res.kml], { type: 'application/vnd.google-earth.kml+xml;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFilename(store.graph.projectTitle)}.kml`);
    window.Grafos.UI?.toast(`Exportadas ${res.count} ubicaciones a KML`);
  }

  function exportPseudonymizedBundle() {
    const store = window.Grafos.Store;
    const Intel = window.Grafos.Intel;
    const canvas = window.Grafos.UI?.canvas;
    if (!Intel || !canvas) return { count: 0 };

    const { cleanGraph, keyMap } = Intel.buildPseudonymizedGraph(store.graph);
    const originalGraph = store.graph;
    let htmlStr = '';
    try {
      store.graph = cleanGraph;
      canvas.render();
      htmlStr = buildInteractiveHtmlString(cleanGraph);
    } finally {
      store.graph = originalGraph;
      canvas.render();
    }

    const baseName = sanitizeFilename(originalGraph.projectTitle);
    if (htmlStr) {
      downloadBlob(new Blob([htmlStr], { type: 'text/html;charset=utf-8' }), `${baseName}-pseudonimizado.html`);
    }
    const keyBundle = {
      projectTitle: originalGraph.projectTitle,
      exportedAt: new Date().toISOString(),
      warning: 'ARCHIVO CONFIDENCIAL — Contiene la correspondencia real entre alias y entidades originales.',
      keyMap
    };
    downloadBlob(new Blob([JSON.stringify(keyBundle, null, 2)], { type: 'application/json;charset=utf-8' }), `${baseName}-mapa-claves.json`);
    Intel.recordAudit(originalGraph, 'Exportación Pseudonimizada', `${keyMap.length} entidad(es) aliasadas`);
    store.scheduleSave();
    return { count: keyMap.length };
  }

  async function exportEncryptedJSON(password) {
    const store = window.Grafos.Store;
    const Intel = window.Grafos.Intel;
    if (!Intel) throw new Error('Módulo Intel no disponible.');
    const payload = await Intel.encryptJsonPayload(store.graph, password);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFilename(store.graph.projectTitle)}.grafos.enc.json`);
    Intel.recordAudit(store.graph, 'Exportación cifrada AES-256-GCM', 'Archivo .grafos.enc.json generado');
    store.scheduleSave();
  }

  async function importEncryptedJSON(rawText, password) {
    const store = window.Grafos.Store;
    const Intel = window.Grafos.Intel;
    if (!Intel) throw new Error('Módulo Intel no disponible.');
    const graphObj = await Intel.decryptJsonPayload(rawText, password);
    store.loadGraph(graphObj);
    Intel.recordAudit(store.graph, 'Proyecto cifrado descifrado', graphObj.projectTitle || '');
    return graphObj;
  }

  function generateUuidV4() {
    if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  const STIX_TLP_MARKINGS = {
    CLEAR: {
      type: 'marking-definition',
      spec_version: '2.1',
      id: 'marking-definition--613f2e26-407d-48c7-9eca-b8e91df99dc9',
      created: '2017-01-20T00:00:00.000Z',
      definition_type: 'tlp',
      name: 'TLP:CLEAR',
      definition: { tlp: 'white' }
    },
    GREEN: {
      type: 'marking-definition',
      spec_version: '2.1',
      id: 'marking-definition--34098fce-860f-48ae-8e50-ebd3cc5e41da',
      created: '2017-01-20T00:00:00.000Z',
      definition_type: 'tlp',
      name: 'TLP:GREEN',
      definition: { tlp: 'green' }
    },
    AMBER: {
      type: 'marking-definition',
      spec_version: '2.1',
      id: 'marking-definition--f88d31f6-486f-44da-b317-01333bde0b82',
      created: '2017-01-20T00:00:00.000Z',
      definition_type: 'tlp',
      name: 'TLP:AMBER',
      definition: { tlp: 'amber' }
    },
    RED: {
      type: 'marking-definition',
      spec_version: '2.1',
      id: 'marking-definition--5e57c739-391a-4eb3-b6be-7d15ca92d5ed',
      created: '2017-01-20T00:00:00.000Z',
      definition_type: 'tlp',
      name: 'TLP:RED',
      definition: { tlp: 'red' }
    }
  };

  function toStixIso(dateStr, fallbackIso) {
    const m = String(dateStr || '').match(/^\d{4}-\d{2}-\d{2}/);
    return m ? `${m[0]}T00:00:00.000Z` : fallbackIso;
  }

  function escapeStixLiteral(val) {
    return String(val ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  }

  function buildStixPattern(node, label) {
    const escVal = escapeStixLiteral(label);
    if (/^[a-f0-9]{64}$/i.test(label)) return `[file:hashes.'SHA-256' = '${escVal}']`;
    if (/^[a-f0-9]{40}$/i.test(label)) return `[file:hashes.'SHA-1' = '${escVal}']`;
    if (/^[a-f0-9]{32}$/i.test(label)) return `[file:hashes.MD5 = '${escVal}']`;
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(label)) return `[ipv4-addr:value = '${escVal}']`;
    if (/^https?:\/\//i.test(label)) return `[url:value = '${escVal}']`;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(label)) return `[email-addr:value = '${escVal}']`;
    if (node.type === 'domain' || node.type === 'subdomain') return `[domain-name:value = '${escVal}']`;
    return `[x-grafos:value = '${escVal}']`;
  }

  function slugifyStixRelType(label) {
    const s = String(label || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return s || 'related-to';
  }

  function exportSTIX() {
    const store = window.Grafos.Store;
    const g = store.graph;
    const redact = Boolean(store.redactMode);
    const nowIso = new Date().toISOString();
    const Tools = window.Grafos.OsintTools;

    const usedTlps = new Set();
    const nodeStixIds = new Map();
    const redactedNodeIds = new Set();
    const sdObjects = [];

    (g.nodes || []).forEach(n => {
      const isRed = redact && (n.sensitive || n.tlp === 'RED');
      if (isRed) redactedNodeIds.add(n.id);
      const tlpKey = STIX_TLP_MARKINGS[n.tlp] ? n.tlp : 'CLEAR';
      usedTlps.add(tlpKey);
      const markingRef = STIX_TLP_MARKINGS[tlpKey].id;
      const created = toStixIso(n.eventDate, nowIso);

      if (isRed) {
        const sdo = {
          type: 'indicator',
          spec_version: '2.1',
          id: `indicator--${generateUuidV4()}`,
          created,
          modified: created,
          name: '████████ (CENSURADO)',
          description: '[Contenido censurado en exportación]',
          pattern: "[x-grafos:redacted = 'true']",
          pattern_type: 'stix',
          valid_from: created,
          object_marking_refs: [markingRef],
          x_grafos_redacted: true
        };
        nodeStixIds.set(n.id, sdo.id);
        sdObjects.push(sdo);
        return;
      }

      const lbl = String(n.label || n.id);
      const descParts = [n.subtitle, n.notes].filter(Boolean);
      (n.properties || []).forEach(p => {
        if (p?.key && p?.value) descParts.push(`${p.key}: ${p.value}`);
      });
      const description = descParts.join('\n');
      const risk = Math.max(0, Math.min(100, Math.round(Number(n.risk) || 0)));
      const t = String(n.type || 'custom_node');

      let sdo = null;
      if (t === 'apt') {
        sdo = {
          type: 'threat-actor',
          spec_version: '2.1',
          id: `threat-actor--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          threat_actor_types: ['unknown'],
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
      } else if (t === 'malware' || t === 'ransomware') {
        sdo = {
          type: 'malware',
          spec_version: '2.1',
          id: `malware--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          is_family: true,
          malware_types: [t === 'ransomware' ? 'ransomware' : 'unknown'],
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
      } else if (t === 'vulnerability') {
        sdo = {
          type: 'vulnerability',
          spec_version: '2.1',
          id: `vulnerability--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
        const cveMatch = lbl.match(/CVE-\d{4}-\d+/i);
        if (cveMatch) {
          sdo.external_references = [{ source_name: 'cve', external_id: cveMatch[0].toUpperCase() }];
        }
      } else if (t === 'phishing') {
        sdo = {
          type: 'attack-pattern',
          spec_version: '2.1',
          id: `attack-pattern--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
      } else if (t === 'flag') {
        sdo = {
          type: 'campaign',
          spec_version: '2.1',
          id: `campaign--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
      } else if (t === 'person' || t === 'suspect' || t === 'alias' || t === 'admin' || t === 'user_account' || t.startsWith('social_')) {
        sdo = {
          type: 'identity',
          spec_version: '2.1',
          id: `identity--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          identity_class: 'individual',
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
      } else if (t === 'organization' || t === 'government' || t === 'group_people') {
        sdo = {
          type: 'identity',
          spec_version: '2.1',
          id: `identity--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          identity_class: t === 'group_people' ? 'group' : 'organization',
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
      } else if (t === 'location' || t === 'address' || t === 'country') {
        sdo = {
          type: 'location',
          spec_version: '2.1',
          id: `location--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
        if (t === 'country') sdo.country = lbl;
        if (Tools && typeof Tools.parseCoordsPair === 'function') {
          const coords = Tools.parseCoordsPair([n.label, n.subtitle, n.notes].filter(Boolean).join(' '));
          if (coords) {
            sdo.latitude = coords.lat;
            sdo.longitude = coords.lon;
          }
        }
      } else if (t === 'server' || t === 'router' || t === 'firewall' || t === 'datacenter' || t === 'cloud' || t === 'vpn_tor') {
        sdo = {
          type: 'infrastructure',
          spec_version: '2.1',
          id: `infrastructure--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          infrastructure_types: [t === 'vpn_tor' ? 'anonymization' : 'hosting-target-lists'],
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
      } else if (t === 'ipv4') {
        const stType = lbl.includes(':') ? 'ipv6-addr' : 'ipv4-addr';
        sdo = {
          type: stType,
          spec_version: '2.1',
          id: `${stType}--${generateUuidV4()}`,
          value: lbl,
          object_marking_refs: [markingRef],
          x_grafos_type: t,
          x_risk: risk
        };
      } else if (t === 'domain' || t === 'subdomain') {
        sdo = {
          type: 'domain-name',
          spec_version: '2.1',
          id: `domain-name--${generateUuidV4()}`,
          value: lbl,
          object_marking_refs: [markingRef],
          x_grafos_type: t,
          x_risk: risk
        };
      } else if (t === 'url' || t === 'website') {
        sdo = {
          type: 'url',
          spec_version: '2.1',
          id: `url--${generateUuidV4()}`,
          value: lbl,
          object_marking_refs: [markingRef],
          x_grafos_type: t,
          x_risk: risk
        };
      } else if (t === 'email') {
        sdo = {
          type: 'email-addr',
          spec_version: '2.1',
          id: `email-addr--${generateUuidV4()}`,
          value: lbl,
          object_marking_refs: [markingRef],
          x_grafos_type: t,
          x_risk: risk
        };
        if (n.subtitle) sdo.display_name = n.subtitle;
      } else if (t === 'document' || t === 'archive' || t === 'file_node' || t === 'image_file') {
        const sha256 = n.fileData?.sha256 || n.sha256 || '';
        sdo = {
          type: 'file',
          spec_version: '2.1',
          id: `file--${generateUuidV4()}`,
          name: n.fileData?.name || lbl,
          object_marking_refs: [markingRef],
          x_grafos_type: t,
          x_risk: risk
        };
        if (sha256) sdo.hashes = { 'SHA-256': sha256 };
      } else {
        sdo = {
          type: 'indicator',
          spec_version: '2.1',
          id: `indicator--${generateUuidV4()}`,
          created,
          modified: created,
          name: lbl,
          pattern: buildStixPattern(n, lbl),
          pattern_type: 'stix',
          valid_from: created,
          confidence: risk,
          object_marking_refs: [markingRef],
          x_grafos_type: t
        };
      }

      if (description && !['ipv4-addr', 'ipv6-addr', 'domain-name', 'url', 'email-addr', 'file'].includes(sdo.type)) {
        sdo.description = description;
      } else if (description) {
        sdo.x_description = description;
      }
      if (n.eventDate) sdo.x_event_date = n.eventDate;

      nodeStixIds.set(n.id, sdo.id);
      sdObjects.push(sdo);
    });

    const sroObjects = [];
    (g.edges || []).forEach(e => {
      const sourceRef = nodeStixIds.get(e.source);
      const targetRef = nodeStixIds.get(e.target);
      if (!sourceRef || !targetRef) return;
      const edgeCreated = toStixIso(e.eventDate, nowIso);
      const endpointRed = redactedNodeIds.has(e.source) || redactedNodeIds.has(e.target);
      const desc = endpointRed
        ? (e.label || '')
        : [e.label, e.notes].filter(Boolean).join(' — ');
      const rel = {
        type: 'relationship',
        spec_version: '2.1',
        id: `relationship--${generateUuidV4()}`,
        created: edgeCreated,
        modified: edgeCreated,
        relationship_type: slugifyStixRelType(e.label),
        source_ref: sourceRef,
        target_ref: targetRef
      };
      if (desc) rel.description = desc;
      sroObjects.push(rel);
    });

    const markingDefs = [...usedTlps].map(k => STIX_TLP_MARKINGS[k]);
    const bundle = {
      type: 'bundle',
      id: `bundle--${generateUuidV4()}`,
      spec_version: '2.1',
      stix_version: '2.1',
      objects: [...markingDefs, ...sdObjects, ...sroObjects]
    };

    const payload = JSON.stringify(bundle, null, 2);
    const blob = new Blob([payload], { type: 'application/stix+json;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFilename(g.projectTitle)}.stix.json`);
    return bundle;
  }

  function sanitizeXmlText(val) {
    return String(val ?? '')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function exportGraphML() {
    const store = window.Grafos.Store;
    const g = store.graph;
    const redact = Boolean(store.redactMode);

    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<graphml xmlns="http://graphml.graphdrawing.org/xmlns"',
      '         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
      '         xsi:schemaLocation="http://graphml.graphdrawing.org/xmlns http://graphml.graphdrawing.org/xmlns/1.0/graphml.xsd">',
      '  <key id="label" for="node" attr.name="label" attr.type="string"/>',
      '  <key id="type" for="node" attr.name="type" attr.type="string"/>',
      '  <key id="tlp" for="node" attr.name="tlp" attr.type="string"/>',
      '  <key id="risk" for="node" attr.name="risk" attr.type="int"/>',
      '  <key id="subtitle" for="node" attr.name="subtitle" attr.type="string"/>',
      '  <key id="notes" for="node" attr.name="notes" attr.type="string"/>',
      '  <key id="eventDate" for="node" attr.name="eventDate" attr.type="string"/>',
      '  <key id="edge_label" for="edge" attr.name="label" attr.type="string"/>',
      '  <key id="edge_date" for="edge" attr.name="eventDate" attr.type="string"/>',
      '  <key id="edge_admiralty" for="edge" attr.name="admiralty" attr.type="string"/>',
      '  <graph id="grafos" edgedefault="directed">'
    ];

    (g.nodes || []).forEach(n => {
      const isRed = redact && (n.sensitive || n.tlp === 'RED');
      const lbl = isRed ? '████████ (CENSURADO)' : (n.label || '');
      const sub = isRed ? 'Dato protegido' : (n.subtitle || '');
      const notes = isRed ? '[Contenido censurado en exportación]' : (n.notes || '');
      const riskVal = Math.max(0, Math.min(100, Math.round(Number(n.risk) || 0)));

      lines.push(`    <node id="${sanitizeXmlText(n.id)}">`);
      lines.push(`      <data key="label">${sanitizeXmlText(lbl)}</data>`);
      lines.push(`      <data key="type">${sanitizeXmlText(n.type || 'custom_node')}</data>`);
      lines.push(`      <data key="tlp">${sanitizeXmlText(n.tlp || 'CLEAR')}</data>`);
      lines.push(`      <data key="risk">${riskVal}</data>`);
      if (sub) lines.push(`      <data key="subtitle">${sanitizeXmlText(sub)}</data>`);
      if (notes) lines.push(`      <data key="notes">${sanitizeXmlText(notes)}</data>`);
      if (n.eventDate) lines.push(`      <data key="eventDate">${sanitizeXmlText(n.eventDate)}</data>`);
      lines.push(`    </node>`);
    });

    (g.edges || []).forEach((e, idx) => {
      const directedAttr = e.direction === 'undirected' ? 'false' : 'true';
      const eid = e.id || `e_${idx}`;
      lines.push(`    <edge id="${sanitizeXmlText(eid)}" source="${sanitizeXmlText(e.source)}" target="${sanitizeXmlText(e.target)}" directed="${directedAttr}">`);
      lines.push(`      <data key="edge_label">${sanitizeXmlText(e.label || '')}</data>`);
      if (e.eventDate) lines.push(`      <data key="edge_date">${sanitizeXmlText(e.eventDate)}</data>`);
      if (e.admiralty) lines.push(`      <data key="edge_admiralty">${sanitizeXmlText(e.admiralty)}</data>`);
      lines.push(`    </edge>`);
    });

    lines.push('  </graph>');
    lines.push('</graphml>');

    const xml = lines.join('\n');
    const blob = new Blob([xml], { type: 'application/graphml+xml;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFilename(g.projectTitle)}.graphml`);
    return xml;
  }

  function csvEscape(val) {
    const s = String(val ?? '');
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function exportEdgesCSV() {
    const store = window.Grafos.Store;
    const g = store.graph;
    const redact = Boolean(store.redactMode);
    const rows = ['source,source_type,relationship,target,target_type,date,admiralty'];

    (g.edges || []).forEach(e => {
      const s = store.getNode(e.source);
      const t = store.getNode(e.target);
      const sRed = Boolean(redact && (s?.sensitive || s?.tlp === 'RED'));
      const tRed = Boolean(redact && (t?.sensitive || t?.tlp === 'RED'));
      const sLabel = sRed ? '████████ (CENSURADO)' : (s?.label || '?');
      const tLabel = tRed ? '████████ (CENSURADO)' : (t?.label || '?');
      rows.push([
        csvEscape(sLabel),
        csvEscape(s?.type || ''),
        csvEscape(e.label || ''),
        csvEscape(tLabel),
        csvEscape(t?.type || ''),
        csvEscape(e.eventDate || ''),
        csvEscape(e.admiralty || '')
      ].join(','));
    });

    const csv = rows.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, `${sanitizeFilename(g.projectTitle)}-relaciones.csv`);
    return csv;
  }

  window.Grafos.Export = {
    exportJSON,
    exportSVG,
    exportPNG,
    exportSelectionPNG,
    exportSelectionSVG,
    exportInteractiveHTML,
    exportMarkdown,
    exportPrintablePDF,
    exportGeoJSON,
    exportKML,
    exportSTIX,
    exportGraphML,
    exportEdgesCSV,
    exportPseudonymizedBundle,
    exportEncryptedJSON,
    importEncryptedJSON,
    buildInteractiveHtmlString,
    extractNodeLinks,
    computeWorldBounds
  };
})();
