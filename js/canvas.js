window.Grafos = window.Grafos || {};

(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const SIZE_RADIUS = { sm: 22, md: 28, lg: 35 };
  const BOOKMARK_COLORS = {
    none: null,
    red: '#ef4444',
    amber: '#f59e0b',
    green: '#10b981',
    blue: '#38bdf8',
    purple: '#c084fc'
  };
  const TLP_COLORS = {
    CLEAR: null,
    GREEN: '#22c55e',
    AMBER: '#f59e0b',
    RED: '#ef4444'
  };

  function el(tag, attrs = {}, children = []) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    children.forEach(c => { if (c) node.appendChild(c); });
    return node;
  }

  function wrapSvgText(text, maxCharsPerLine, maxLines = 6) {
    const rawLines = String(text || '').split('\n');
    const out = [];
    for (const raw of rawLines) {
      if (!raw.trim()) {
        out.push('');
        continue;
      }
      const words = raw.split(/\s+/);
      let line = '';
      for (const w of words) {
        if ((line + ' ' + w).trim().length <= maxCharsPerLine) {
          line = (line + ' ' + w).trim();
        } else {
          if (line) out.push(line);
          line = w.length > maxCharsPerLine ? w.slice(0, maxCharsPerLine - 1) + '…' : w;
        }
        if (out.length >= maxLines) break;
      }
      if (line && out.length < maxLines) out.push(line);
      if (out.length >= maxLines) break;
    }
    return out.slice(0, maxLines);
  }

  class GraphCanvas {
    constructor() {
      this.svg = document.getElementById('graph-svg');
      this.viewportEl = document.getElementById('viewport-transform');
      this.gridRect = document.getElementById('grid-rect');
      this.arrowDefs = document.getElementById('arrow-defs');
      this.layerGroups = document.getElementById('layer-groups');
      this.layerEdges = document.getElementById('layer-edges');
      this.layerPreview = document.getElementById('layer-edge-preview');
      this.layerNodes = document.getElementById('layer-nodes');
      this.layerNotes = document.getElementById('layer-notes');
      this.layerMarquee = document.getElementById('layer-marquee');
      this.minimapSvg = document.getElementById('minimap-svg');

      this.store = window.Grafos.Store;
      this.spacePressed = false;
      this.dragState = null; // pan | node | note | group | resize-note | resize-group | resize-shot | connect | marquee
      this.connectSourceId = null;
      this.lastMouseWorld = { x: 0, y: 0 };

      this.bindEvents();
    }

    getViewport() {
      return this.store.graph.viewport || { x: 0, y: 0, zoom: 1 };
    }

    setViewport(x, y, zoom) {
      const clampedZoom = Math.min(3.5, Math.max(0.18, zoom));
      this.store.graph.viewport = { x, y, zoom: clampedZoom };
      this.applyViewportTransform();
      this.renderMinimap();
      const readout = document.getElementById('zoom-readout');
      if (readout) readout.textContent = `${Math.round(clampedZoom * 100)}%`;
    }

    applyViewportTransform() {
      const vp = this.getViewport();
      this.viewportEl.setAttribute('transform', `translate(${vp.x}, ${vp.y}) scale(${vp.zoom})`);
      this.gridRect.style.display = this.store.showGrid ? 'block' : 'none';
    }

    screenToWorld(clientX, clientY) {
      const rect = this.svg.getBoundingClientRect();
      const vp = this.getViewport();
      return {
        x: (clientX - rect.left - vp.x) / vp.zoom,
        y: (clientY - rect.top - vp.y) / vp.zoom
      };
    }

    getStageCenterWorld() {
      const rect = this.svg.getBoundingClientRect();
      return this.screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }

    zoomBy(factor, clientX, clientY) {
      const rect = this.svg.getBoundingClientRect();
      const cx = clientX ?? (rect.left + rect.width / 2);
      const cy = clientY ?? (rect.top + rect.height / 2);
      const vp = this.getViewport();
      const newZoom = Math.min(3.5, Math.max(0.18, vp.zoom * factor));
      const ratio = newZoom / vp.zoom;
      const sx = cx - rect.left;
      const sy = cy - rect.top;
      const nx = sx - (sx - vp.x) * ratio;
      const ny = sy - (sy - vp.y) * ratio;
      this.setViewport(nx, ny, newZoom);
    }

    fitToView() {
      const rect = this.svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const box = window.Grafos.Export.computeWorldBounds(this.store.graph);
      const pad = 70;
      const bw = Math.max(200, box.maxX - box.minX + pad * 2);
      const bh = Math.max(150, box.maxY - box.minY + pad * 2);
      const zoom = Math.min(1.4, Math.max(0.2, Math.min(rect.width / bw, rect.height / bh)));
      const cx = (box.minX + box.maxX) / 2;
      const cy = (box.minY + box.maxY) / 2;
      this.setViewport(rect.width / 2 - cx * zoom, rect.height / 2 - cy * zoom, zoom);
    }

    centerOnNode(nodeId) {
      const node = this.store.getNode(nodeId);
      if (!node) return;
      const rect = this.svg.getBoundingClientRect();
      const vp = this.getViewport();
      const zoom = Math.max(vp.zoom, 0.9);
      this.setViewport(rect.width / 2 - node.x * zoom, rect.height / 2 - node.y * zoom, zoom);
    }

    getNodeRadius(node) {
      if (node.shape === 'screenshot') {
        return Math.max((node.width || 240) / 2, (node.height || 150) / 2);
      }
      if (node.shape === 'file') return 88;
      if (node.shape === 'card') return 72;
      return SIZE_RADIUS[node.size] || 28;
    }

    // Compute intersection point on node perimeter from center toward target (tx, ty)
    getEdgeAnchor(node, tx, ty) {
      const dx = tx - node.x;
      const dy = ty - node.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (node.shape === 'screenshot') {
        const hw = (node.width || 240) / 2 + 4;
        const hh = (node.height || 150) / 2 + 12;
        const scale = Math.min(hw / (Math.abs(dx) || 0.001), hh / (Math.abs(dy) || 0.001));
        return { x: node.x + dx * scale, y: node.y + dy * scale };
      }
      if (node.shape === 'file') {
        const hw = 92;
        const hh = 31;
        const scale = Math.min(hw / (Math.abs(dx) || 0.001), hh / (Math.abs(dy) || 0.001));
        return { x: node.x + dx * scale, y: node.y + dy * scale };
      }
      if (node.shape === 'card') {
        const hw = 78;
        const hh = 26;
        const scale = Math.min(hw / (Math.abs(dx) || 0.001), hh / (Math.abs(dy) || 0.001));
        return { x: node.x + dx * scale, y: node.y + dy * scale };
      }
      const r = (SIZE_RADIUS[node.size] || 28) + 5;
      return { x: node.x + (dx / dist) * r, y: node.y + (dy / dist) * r };
    }

    isNodeLayerVisible(node) {
      const L = this.store.layers || {};
      if (node.shape === 'screenshot') return L.screenshots !== false;
      if (node.shape === 'file') return L.files !== false;
      const t = window.Grafos.Icons.TYPE_MAP[node.type];
      const cat = t ? t.category : 'other';
      if (cat === 'social') return L.social !== false;
      if (cat === 'infra') return L.infra !== false;
      if (cat === 'people') return L.people !== false;
      return L.other !== false;
    }

    isInTimeline(item) {
      const tl = this.store.timeLapse;
      if (tl && tl.active && tl.cutoff) {
        const dt = (item.eventDate || '').slice(0, 10);
        if (dt && dt > tl.cutoff) return false;
      }
      const tf = this.store.timelineFilter;
      if (!tf || !tf.enabled) return true;
      const dt = (item.eventDate || '').slice(0, 10);
      if (!dt) return true; // Keep undated items visible unless user specifically filters, or keep context clear
      if (tf.from && dt < tf.from) return false;
      if (tf.to && dt > tf.to) return false;
      return true;
    }

    isNodeRedacted(node) {
      return Boolean(this.store.redactMode && (node.sensitive || node.tlp === 'RED'));
    }

    displayText(node, text, fallback = '') {
      const raw = text || fallback;
      if (!raw) return '';
      if (this.isNodeRedacted(node)) return '████████';
      return raw;
    }

    isNodeHighlighted(node) {
      const q = this.store.searchQuery.trim().toLowerCase();
      const focus = this.store.focusNodeIds;
      let matchSearch = true;
      if (q) {
        const propText = (node.properties || []).map(p => `${p.key} ${p.value}`).join(' ');
        const attText = (node.attachments || []).map(a => `${a.name} ${a.ext}`).join(' ');
        const fileText = node.fileData ? `${node.fileData.name} ${node.fileData.ext} ${(node.fileData.textContent || '').slice(0, 4000)}` : '';
        const socialText = window.Grafos.Social ? window.Grafos.Social.getSearchableSocialText(node) : '';
        const cryptoText = window.Grafos.Crypto ? window.Grafos.Crypto.getSearchableCryptoText(node) : '';
        const hay = `${node.label} ${node.subtitle} ${node.type} ${node.notes} ${propText} ${attText} ${fileText} ${socialText} ${cryptoText}`.toLowerCase();
        matchSearch = hay.includes(q);
      }
      const matchFocus = !focus || focus.has(node.id);
      const matchTime = this.isInTimeline(node);
      const ho = this.store.highlightOverlay;
      const matchOverlay = !ho || !ho.nodeIds || ho.nodeIds.has(node.id);
      return matchSearch && matchFocus && matchTime && matchOverlay;
    }

    render() {
      const g = this.store.graph;
      this.applyViewportTransform();

      // Empty hint toggle
      const emptyHint = document.getElementById('empty-hint');
      if (emptyHint) {
        const isEmpty = g.nodes.length === 0 && g.notes.length === 0 && g.groups.length === 0;
        emptyHint.classList.toggle('hidden', !isEmpty);
      }

      // Connect mode class
      this.svg.classList.toggle('connect-mode', this.store.tool === 'connect');
      this.svg.classList.toggle('crosshair', this.store.tool === 'note' || this.store.tool === 'group' || this.store.tool === 'connect');

      this.renderGroups();
      this.renderEdges();
      this.renderNodes();
      this.renderNotes();
      this.renderMinimap();
    }

    renderGroups() {
      this.layerGroups.innerHTML = '';
      if (this.store.layers && this.store.layers.groups === false) return;
      this.store.graph.groups.forEach(grp => {
        const isSel = this.store.selection.groups.has(grp.id);
        const w = grp.width || 320;
        const h = grp.height || 230;
        const color = grp.color || '#38bdf8';

        const gEl = el('g', {
          class: `group-frame ${isSel ? 'selected' : ''}`,
          'data-kind': 'group',
          'data-id': grp.id,
          transform: `translate(${grp.x}, ${grp.y})`
        });

        gEl.appendChild(el('rect', {
          x: 0, y: 0, width: w, height: h, rx: 12,
          fill: color,
          'fill-opacity': 0.06,
          stroke: isSel ? '#ffffff' : color,
          'stroke-width': isSel ? 2.2 : 1.5,
          'stroke-dasharray': '7 5'
        }));

        // Header label pill
        const labelText = grp.label || 'Grupo';
        const pillW = Math.min(w - 16, Math.max(90, labelText.length * 7.6 + 24));
        gEl.appendChild(el('rect', {
          x: 10, y: -13, width: pillW, height: 24, rx: 6,
          fill: '#0f172a',
          stroke: color,
          'stroke-width': 1.4
        }));

        const txt = el('text', {
          x: 20, y: 3,
          fill: '#f1f5f9',
          'font-size': 12,
          'font-weight': 600
        });
        txt.textContent = labelText;
        gEl.appendChild(txt);

        // Resize handle
        gEl.appendChild(el('rect', {
          class: 'resize-handle',
          'data-resize': 'group',
          'data-id': grp.id,
          x: w - 14, y: h - 14, width: 12, height: 12, rx: 3,
          fill: color
        }));

        this.layerGroups.appendChild(gEl);
      });
    }

    renderEdges() {
      this.layerEdges.innerHTML = '';
      this.arrowDefs.innerHTML = '';

      const edges = this.store.graph.edges;
      // Group parallel edges between same pair (unordered)
      const pairBuckets = new Map();
      edges.forEach(e => {
        const key = [e.source, e.target].sort().join('::');
        if (!pairBuckets.has(key)) pairBuckets.set(key, []);
        pairBuckets.get(key).push(e);
      });

      const markerCache = new Set();
      const ensureMarker = (color) => {
        const safeId = 'arr_' + color.replace(/[^a-z0-9]/gi, '');
        if (!markerCache.has(safeId)) {
          markerCache.add(safeId);
          const marker = el('marker', {
            id: safeId,
            viewBox: '0 0 10 10',
            refX: 8.5,
            refY: 5,
            markerWidth: 6.5,
            markerHeight: 6.5,
            orient: 'auto-start-reverse'
          });
          marker.appendChild(el('path', {
            d: 'M 1 1.5 L 9 5 L 1 8.5 z',
            fill: color
          }));
          this.arrowDefs.appendChild(marker);
        }
        return safeId;
      };

      edges.forEach(edge => {
        const src = this.store.getNode(edge.source);
        const tgt = this.store.getNode(edge.target);
        if (!src || !tgt) return;
        if (!this.isNodeLayerVisible(src) || !this.isNodeLayerVisible(tgt)) return;

        const isSel = this.store.selection.edges.has(edge.id);
        const ho = this.store.highlightOverlay;
        const overlayDim = ho
          ? (ho.edgeIds ? !ho.edgeIds.has(edge.id) : (ho.nodeIds && (!ho.nodeIds.has(edge.source) || !ho.nodeIds.has(edge.target))))
          : false;
        const dimmed = (!this.isNodeHighlighted(src) && !this.isNodeHighlighted(tgt)) || !this.isInTimeline(edge) || overlayDim;
        const diffAdded = this.store.diffOverlay?.addedEdgeIds?.has(edge.id);
        const color = isSel ? '#38bdf8' : (diffAdded ? '#4ade80' : (edge.color || '#64748b'));
        const markerId = ensureMarker(color);

        const key = [edge.source, edge.target].sort().join('::');
        const bucket = pairBuckets.get(key);
        const idx = bucket.indexOf(edge);
        let curveOffset = 0;
        if (edge.curve !== 'straight') {
          if (bucket.length === 1) {
            curveOffset = 0;
          } else {
            const centered = idx - (bucket.length - 1) / 2;
            curveOffset = centered * 48;
            // Ensure reverse direction curves symmetrically
            if (edge.source > edge.target) curveOffset = -curveOffset;
          }
        }

        const p1 = this.getEdgeAnchor(src, tgt.x, tgt.y);
        const p2 = this.getEdgeAnchor(tgt, src.x, src.y);
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const cx = mx + nx * curveOffset;
        const cy = my + ny * curveOffset;

        const d = curveOffset === 0
          ? `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`
          : `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`;

        const gEl = el('g', {
          class: `edge-group ${isSel ? 'selected' : ''} ${dimmed ? 'dimmed' : ''}`,
          'data-kind': 'edge',
          'data-id': edge.id
        });

        gEl.appendChild(el('path', { class: 'edge-hit-area', d }));

        const dash = edge.style === 'dashed' ? '7 5' : (edge.style === 'dotted' ? '2 5' : null);
        const pathAttrs = {
          class: 'edge-line',
          d,
          fill: 'none',
          stroke: color,
          'stroke-width': isSel ? (edge.width || 2) + 1.4 : (edge.width || 2),
          'stroke-dasharray': dash
        };
        if (edge.direction === 'directed' || edge.direction === 'bidirectional') {
          pathAttrs['marker-end'] = `url(#${markerId})`;
        }
        if (edge.direction === 'reverse' || edge.direction === 'bidirectional') {
          pathAttrs['marker-start'] = `url(#${markerId})`;
        }
        gEl.appendChild(el('path', pathAttrs));

        // Midpoint on quadratic bezier t=0.5: 0.25*P1 + 0.5*C + 0.25*P2
        const lx = curveOffset === 0 ? mx : 0.25 * p1.x + 0.5 * cx + 0.25 * p2.x;
        const ly = curveOffset === 0 ? my : 0.25 * p1.y + 0.5 * cy + 0.25 * p2.y;

        if (edge.label) {
          const lbl = edge.label;
          const pw = Math.max(46, lbl.length * 6.5 + 16);
          gEl.appendChild(el('rect', {
            x: lx - pw / 2,
            y: ly - 10,
            width: pw,
            height: 20,
            rx: 10,
            fill: '#0f172a',
            stroke: isSel ? '#38bdf8' : '#334155',
            'stroke-width': 1
          }));
          const tEl = el('text', {
            x: lx,
            y: ly + 3.5,
            'text-anchor': 'middle',
            fill: isSel ? '#e0f2fe' : '#cbd5e1',
            'font-size': 10.5,
            'font-weight': 500
          });
          tEl.textContent = lbl;
          gEl.appendChild(tEl);
        }

        this.layerEdges.appendChild(gEl);
      });
    }

    renderNodes() {
      this.layerNodes.innerHTML = '';
      const Icons = window.Grafos.Icons;

      this.store.graph.nodes.forEach(node => {
        if (!this.isNodeLayerVisible(node)) return;
        const isSel = this.store.selection.nodes.has(node.id);
        const highlighted = this.isNodeHighlighted(node);
        const typeInfo = Icons.TYPE_MAP[node.type] || Icons.TYPE_MAP.custom_node;
        const color = node.color || typeInfo.color || '#38bdf8';

        const gEl = el('g', {
          class: `node-group ${isSel ? 'selected' : ''} ${highlighted ? '' : 'dimmed'}`,
          'data-kind': 'node',
          'data-id': node.id,
          transform: `translate(${node.x}, ${node.y})`
        });

        if (node.shape === 'screenshot') {
          this.renderScreenshotNode(gEl, node, color, isSel);
        } else if (node.shape === 'file') {
          this.renderFileNode(gEl, node, color, isSel);
        } else if (node.shape === 'card') {
          this.renderCardNode(gEl, node, typeInfo, color, isSel);
        } else {
          this.renderBadgeNode(gEl, node, typeInfo, color, isSel);
        }

        // Connection Ports (N, E, S, W)
        const portDist = node.shape === 'screenshot'
          ? { x: (node.width || 240) / 2, y: (node.height || 150) / 2 + 10 }
          : (node.shape === 'file'
              ? { x: 88, y: 28 }
              : (node.shape === 'card' ? { x: 76, y: 24 } : { x: (SIZE_RADIUS[node.size] || 28) + 4, y: (SIZE_RADIUS[node.size] || 28) + 4 }));

        [
          { px: 0, py: -portDist.y },
          { px: portDist.x, py: 0 },
          { px: 0, py: portDist.y },
          { px: -portDist.x, py: 0 }
        ].forEach(pt => {
          gEl.appendChild(el('circle', {
            class: 'node-port',
            'data-port-node': node.id,
            cx: pt.px, cy: pt.py, r: 5.5,
            fill: '#38bdf8',
            stroke: '#0b111b',
            'stroke-width': 1.8
          }));
        });

        const diff = this.store.diffOverlay;
        if (diff) {
          const isAdded = diff.addedNodeIds?.has(node.id);
          const isMod = !isAdded && diff.modifiedNodeIds?.has(node.id);
          if (isAdded || isMod) {
            const tag = isAdded ? '+NUEVO' : '~MOD';
            const bg = isAdded ? '#4ade80' : '#facc15';
            const topY = -portDist.y - 22;
            gEl.appendChild(el('rect', {
              x: -26, y: topY, width: 52, height: 15, rx: 2,
              fill: bg, stroke: '#000000', 'stroke-width': 1.5
            }));
            const dTxt = el('text', {
              x: 0, y: topY + 10.5,
              'text-anchor': 'middle', fill: '#09090b',
              'font-size': 8.5, 'font-weight': 900
            });
            dTxt.textContent = tag;
            gEl.appendChild(dTxt);
          }
        }

        this.layerNodes.appendChild(gEl);
      });
    }

    renderBadgeNode(gEl, node, typeInfo, color, isSel) {
      const r = SIZE_RADIUS[node.size] || 28;
      const shape = node.shape || 'circle';

      const shapePath = (radius) => {
        if (shape === 'hex') {
          const pts = [];
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i - Math.PI / 6;
            pts.push(`${(Math.cos(a) * radius).toFixed(1)},${(Math.sin(a) * radius).toFixed(1)}`);
          }
          return el('polygon', { points: pts.join(' ') });
        }
        if (shape === 'diamond') {
          const d = radius * 1.15;
          return el('polygon', { points: `0,${-d} ${d},0 0,${d} ${-d},0` });
        }
        return el('circle', { cx: 0, cy: 0, r: radius });
      };

      // Hover & Selection ring
      const hoverRing = shapePath(r + 6);
      hoverRing.setAttribute('class', 'node-hover-ring');
      hoverRing.setAttribute('fill', 'none');
      hoverRing.setAttribute('stroke', color);
      hoverRing.setAttribute('stroke-width', '2');
      hoverRing.setAttribute('opacity', '0');
      gEl.appendChild(hoverRing);

      const selRing = shapePath(r + 7);
      selRing.setAttribute('class', 'node-select-ring');
      selRing.setAttribute('fill', 'none');
      selRing.setAttribute('stroke', '#38bdf8');
      selRing.setAttribute('stroke-width', '2.5');
      selRing.setAttribute('stroke-dasharray', '4 3');
      selRing.setAttribute('opacity', isSel ? '1' : '0');
      gEl.appendChild(selRing);

      // Main Node Body
      const body = shapePath(r);
      body.setAttribute('fill', '#131d2e');
      body.setAttribute('stroke', color);
      body.setAttribute('stroke-width', '2.6');
      body.setAttribute('filter', isSel ? 'url(#glow-select)' : 'url(#node-shadow)');
      gEl.appendChild(body);

      if (this.store.layers?.highlightHighRisk && (node.risk || 0) >= 80 && !isSel) {
        const riskRing = shapePath(r + 4);
        riskRing.setAttribute('fill', 'none');
        riskRing.setAttribute('stroke', '#ef4444');
        riskRing.setAttribute('stroke-width', '1.8');
        riskRing.setAttribute('stroke-dasharray', '3 2');
        gEl.appendChild(riskRing);
      }

      // Inner soft glow disc
      const inner = shapePath(r - 4);
      inner.setAttribute('fill', color);
      inner.setAttribute('fill-opacity', '0.12');
      gEl.appendChild(inner);

      // Icon (custom image or crisp vector SVG)
      if (node.customIcon) {
        const imgR = r * 1.2;
        const clipId = `clip_${node.id}`;
        const cp = el('clipPath', { id: clipId }, [el('circle', { cx: 0, cy: 0, r: r - 4 })]);
        gEl.appendChild(cp);
        gEl.appendChild(el('image', {
          href: node.customIcon,
          x: -imgR / 2, y: -imgR / 2,
          width: imgR, height: imgR,
          'clip-path': `url(#${clipId})`,
          preserveAspectRatio: 'xMidYMid slice'
        }));
      } else {
        const iconSize = r * 1.05;
        const iconSvg = el('svg', {
          x: -iconSize / 2,
          y: -iconSize / 2,
          width: iconSize,
          height: iconSize,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: '#f8fafc',
          'stroke-width': 1.85,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round'
        });
        iconSvg.innerHTML = typeInfo.svg;
        gEl.appendChild(iconSvg);
      }

      // Bookmark flag badge (top-left)
      const bmColor = BOOKMARK_COLORS[node.bookmark];
      if (bmColor) {
        gEl.appendChild(el('circle', {
          cx: -r * 0.72, cy: -r * 0.72, r: 6.5,
          fill: bmColor, stroke: '#0b111b', 'stroke-width': 1.8
        }));
      }

      // TLP pill (top-right)
      const tlpColor = TLP_COLORS[node.tlp];
      if (tlpColor) {
        const tlpPill = el('rect', {
          x: r * 0.35, y: -r - 4, width: 32, height: 14, rx: 4,
          fill: '#0b111b', stroke: tlpColor, 'stroke-width': 1.2
        });
        gEl.appendChild(tlpPill);
        const tlpTxt = el('text', {
          x: r * 0.35 + 16, y: -r + 6,
          'text-anchor': 'middle', fill: tlpColor, 'font-size': 8.5, 'font-weight': 700
        });
        tlpTxt.textContent = node.tlp;
        gEl.appendChild(tlpTxt);
      }

      // Evidence & Attachment badges (right side)
      const evCount = (node.evidences || []).length;
      const attCount = (node.attachments || []).length;
      if (evCount > 0) {
        gEl.appendChild(el('rect', {
          x: r * 0.58, y: -4, width: 28, height: 16, rx: 8,
          fill: '#7e22ce', stroke: '#0b111b', 'stroke-width': 1.5
        }));
        const evTxt = el('text', {
          x: r * 0.58 + 14, y: 7.5,
          'text-anchor': 'middle', fill: '#f3e8ff', 'font-size': 9.5, 'font-weight': 700
        });
        evTxt.textContent = `📷${evCount}`;
        gEl.appendChild(evTxt);
      }
      if (attCount > 0) {
        gEl.appendChild(el('rect', {
          x: r * 0.58, y: evCount > 0 ? -23 : -4, width: 28, height: 16, rx: 8,
          fill: '#0369a1', stroke: '#0b111b', 'stroke-width': 1.5
        }));
        const attTxt = el('text', {
          x: r * 0.58 + 14, y: (evCount > 0 ? -23 : -4) + 11.5,
          'text-anchor': 'middle', fill: '#e0f2fe', 'font-size': 9.5, 'font-weight': 700
        });
        attTxt.textContent = `📎${attCount}`;
        gEl.appendChild(attTxt);
      }

      // Admiralty badge (bottom-left)
      if (this.store.layers?.showDatesAndAdmiralty !== false && node.admiralty) {
        gEl.appendChild(el('rect', {
          x: -r - 12, y: r * 0.35, width: 24, height: 15, rx: 4,
          fill: '#0f172a', stroke: '#38bdf8', 'stroke-width': 1.2
        }));
        const admTxt = el('text', {
          x: -r, y: r * 0.35 + 10.5,
          'text-anchor': 'middle', fill: '#38bdf8', 'font-size': 8.5, 'font-weight': 700
        });
        admTxt.textContent = node.admiralty;
        gEl.appendChild(admTxt);
      }

      // Label & Subtitle below badge
      const label = this.displayText(node, node.label, typeInfo.label);
      const lblW = Math.min(200, Math.max(66, label.length * 7 + 16));
      gEl.appendChild(el('rect', {
        x: -lblW / 2, y: r + 8, width: lblW, height: 20, rx: 5,
        fill: 'rgba(11, 17, 27, 0.88)',
        stroke: isSel ? '#38bdf8' : 'rgba(51, 65, 85, 0.8)',
        'stroke-width': 1
      }));
      const lblEl = el('text', {
        x: 0, y: r + 21.5,
        'text-anchor': 'middle',
        fill: '#f1f5f9',
        'font-size': 11.5,
        'font-weight': 600
      });
      lblEl.textContent = label.length > 26 ? label.slice(0, 24) + '…' : label;
      gEl.appendChild(lblEl);

      const subText = this.displayText(node, node.subtitle, '');
      if (subText) {
        const subEl = el('text', {
          x: 0, y: r + 40,
          'text-anchor': 'middle',
          fill: '#94a3b8',
          'font-size': 10
        });
        subEl.textContent = subText.length > 28 ? subText.slice(0, 26) + '…' : subText;
        gEl.appendChild(subEl);
      }

      if (this.store.layers?.showDatesAndAdmiralty !== false && node.eventDate) {
        const dtEl = el('text', {
          x: 0, y: r + (subText ? 52 : 39),
          'text-anchor': 'middle',
          fill: '#38bdf8',
          'font-size': 9
        });
        dtEl.textContent = `📅 ${node.eventDate.slice(0, 10)}`;
        gEl.appendChild(dtEl);
      }
    }

    renderCardNode(gEl, node, typeInfo, color, isSel) {
      const w = 152, h = 48;
      gEl.appendChild(el('rect', {
        x: -w / 2, y: -h / 2, width: w, height: h, rx: 9,
        fill: '#131d2e',
        stroke: isSel ? '#38bdf8' : color,
        'stroke-width': isSel ? 2.6 : 1.8,
        filter: isSel ? 'url(#glow-select)' : 'url(#node-shadow)'
      }));

      // Left color bar
      gEl.appendChild(el('rect', {
        x: -w / 2, y: -h / 2, width: 6, height: h, rx: 3,
        fill: color
      }));

      const iconSvg = el('svg', {
        x: -w / 2 + 13, y: -11, width: 22, height: 22,
        viewBox: '0 0 24 24', fill: 'none', stroke: '#f8fafc', 'stroke-width': 1.8
      });
      iconSvg.innerHTML = typeInfo.svg;
      gEl.appendChild(iconSvg);

      const lblEl = el('text', {
        x: -w / 2 + 42, y: node.subtitle ? -3 : 4,
        fill: '#f1f5f9', 'font-size': 11.5, 'font-weight': 600
      });
      const label = this.displayText(node, node.label, typeInfo.label);
      lblEl.textContent = label.length > 16 ? label.slice(0, 14) + '…' : label;
      gEl.appendChild(lblEl);

      const subText = this.displayText(node, node.subtitle, '');
      if (subText) {
        const subEl = el('text', {
          x: -w / 2 + 42, y: 12,
          fill: '#94a3b8', 'font-size': 9.8
        });
        subEl.textContent = subText.length > 18 ? subText.slice(0, 16) + '…' : subText;
        gEl.appendChild(subEl);
      }

      const evCount = (node.evidences || []).length;
      if (evCount > 0) {
        gEl.appendChild(el('rect', {
          x: w / 2 - 26, y: -h / 2 - 7, width: 26, height: 15, rx: 7,
          fill: '#7e22ce', stroke: '#0b111b', 'stroke-width': 1.2
        }));
        const evTxt = el('text', {
          x: w / 2 - 13, y: -h / 2 + 3.5,
          'text-anchor': 'middle', fill: '#f3e8ff', 'font-size': 9, 'font-weight': 700
        });
        evTxt.textContent = `📷${evCount}`;
        gEl.appendChild(evTxt);
      }
    }

    renderScreenshotNode(gEl, node, color, isSel) {
      const w = node.width || 240;
      const h = node.height || 150;
      const topBar = 24;

      gEl.appendChild(el('rect', {
        x: -w / 2, y: -h / 2 - topBar / 2,
        width: w, height: h + topBar, rx: 8,
        fill: '#131d2e',
        stroke: isSel ? '#38bdf8' : color,
        'stroke-width': isSel ? 2.5 : 1.8,
        filter: isSel ? 'url(#glow-select)' : 'url(#node-shadow)'
      }));

      // Header bar
      gEl.appendChild(el('rect', {
        x: -w / 2, y: -h / 2 - topBar / 2,
        width: w, height: topBar, rx: 8,
        fill: '#1e293b'
      }));

      const titleTxt = el('text', {
        x: -w / 2 + 10, y: -h / 2 + 4,
        fill: '#f1f5f9', 'font-size': 11, 'font-weight': 600
      });
      const label = this.displayText(node, node.label, 'Captura');
      titleTxt.textContent = '📷 ' + (label.length > 26 ? label.slice(0, 24) + '…' : label);
      gEl.appendChild(titleTxt);

      if (this.isNodeRedacted(node)) {
        gEl.appendChild(el('rect', {
          x: -w / 2 + 4, y: -h / 2 + topBar / 2 + 2,
          width: w - 8, height: h - 6, rx: 4,
          fill: '#0f172a'
        }));
        const redTxt = el('text', {
          x: 0, y: 8, 'text-anchor': 'middle', fill: '#f43f5e', 'font-size': 12, 'font-weight': 700
        });
        redTxt.textContent = 'CENSURADO (TLP:RED)';
        gEl.appendChild(redTxt);
      } else if (node.screenshotData) {
        gEl.appendChild(el('image', {
          href: node.screenshotData,
          x: -w / 2 + 4,
          y: -h / 2 + topBar / 2 + 2,
          width: w - 8,
          height: h - 6,
          preserveAspectRatio: 'xMidYMid meet'
        }));
      }

      // Resize handle
      gEl.appendChild(el('rect', {
        class: 'resize-handle',
        'data-resize': 'shot',
        'data-id': node.id,
        x: w / 2 - 12, y: h / 2 + topBar / 2 - 12,
        width: 11, height: 11, rx: 2,
        fill: color
      }));
    }

    renderFileNode(gEl, node, color, isSel) {
      const w = 176, h = 56;
      const ext = (node.fileData?.ext || 'FILE').slice(0, 5);
      const sizeStr = window.Grafos.Files.formatFileSize(node.fileData?.size || 0);

      gEl.appendChild(el('rect', {
        x: -w / 2, y: -h / 2, width: w, height: h, rx: 9,
        fill: '#131d2e',
        stroke: isSel ? '#38bdf8' : color,
        'stroke-width': isSel ? 2.6 : 1.8,
        filter: isSel ? 'url(#glow-select)' : 'url(#node-shadow)'
      }));

      // Left accent bar
      gEl.appendChild(el('rect', {
        x: -w / 2, y: -h / 2, width: 6, height: h, rx: 3,
        fill: color
      }));

      // Extension badge box
      gEl.appendChild(el('rect', {
        x: -w / 2 + 13, y: -15, width: 38, height: 30, rx: 6,
        fill: color, 'fill-opacity': 0.18,
        stroke: color, 'stroke-width': 1.2
      }));
      const extTxt = el('text', {
        x: -w / 2 + 32, y: 4,
        'text-anchor': 'middle',
        fill: color,
        'font-size': ext.length > 4 ? 8.5 : 10,
        'font-weight': 700,
        'font-family': 'monospace'
      });
      extTxt.textContent = ext;
      gEl.appendChild(extTxt);

      // File name
      const label = this.displayText(node, node.label, node.fileData?.name || 'Archivo');
      const lblEl = el('text', {
        x: -w / 2 + 58, y: -4,
        fill: '#f1f5f9', 'font-size': 11.5, 'font-weight': 600
      });
      lblEl.textContent = label.length > 16 ? label.slice(0, 14) + '…' : label;
      gEl.appendChild(lblEl);

      // Size + subtitle
      const sub = this.displayText(node, node.subtitle, `${ext} · ${sizeStr}`);
      const subEl = el('text', {
        x: -w / 2 + 58, y: 13,
        fill: '#94a3b8', 'font-size': 9.8
      });
      subEl.textContent = sub.length > 20 ? sub.slice(0, 18) + '…' : sub;
      gEl.appendChild(subEl);
    }

    renderNotes() {
      this.layerNotes.innerHTML = '';
      if (this.store.layers && this.store.layers.notes === false) return;
      this.store.graph.notes.forEach(note => {
        const isSel = this.store.selection.notes.has(note.id);
        const w = note.width || 220;
        const h = note.height || 130;
        const bg = note.color || '#fef08a';

        const gEl = el('g', {
          class: `note-group ${isSel ? 'selected' : ''}`,
          'data-kind': 'note',
          'data-id': note.id,
          transform: `translate(${note.x}, ${note.y})`
        });

        gEl.appendChild(el('rect', {
          x: 0, y: 0, width: w, height: h, rx: 7,
          fill: bg,
          stroke: isSel ? '#38bdf8' : 'rgba(0,0,0,0.28)',
          'stroke-width': isSel ? 2.6 : 1.2,
          filter: 'url(#node-shadow)'
        }));

        // Header strip
        gEl.appendChild(el('rect', {
          x: 0, y: 0, width: w, height: 24, rx: 7,
          fill: 'rgba(0,0,0,0.1)'
        }));

        const titleEl = el('text', {
          x: 10, y: 16,
          fill: '#0f172a',
          'font-size': 11.5,
          'font-weight': 700
        });
        const t = note.title || 'Anotación';
        titleEl.textContent = t.length > 26 ? t.slice(0, 24) + '…' : t;
        gEl.appendChild(titleEl);

        // Wrapped body lines
        const maxChars = Math.max(16, Math.floor((w - 20) / 6.7));
        const maxLines = Math.max(2, Math.floor((h - 34) / 16));
        const lines = wrapSvgText(note.text, maxChars, maxLines);
        const bodyTxt = el('text', {
          x: 10, y: 40,
          fill: '#1e293b',
          'font-size': 11.5
        });
        lines.forEach((ln, idx) => {
          const tsp = el('tspan', { x: 10, dy: idx === 0 ? 0 : 16 });
          tsp.textContent = ln;
          bodyTxt.appendChild(tsp);
        });
        gEl.appendChild(bodyTxt);

        // Resize handle
        gEl.appendChild(el('rect', {
          class: 'resize-handle',
          'data-resize': 'note',
          'data-id': note.id,
          x: w - 12, y: h - 12, width: 10, height: 10, rx: 2,
          fill: '#0f172a',
          'fill-opacity': 0.5
        }));

        this.layerNotes.appendChild(gEl);
      });
    }

    renderMinimap() {
      if (!this.minimapSvg) return;
      this.minimapSvg.innerHTML = '';
      const g = this.store.graph;
      const box = window.Grafos.Export.computeWorldBounds(g);
      const pad = 120;
      const minX = box.minX - pad;
      const minY = box.minY - pad;
      const bw = Math.max(600, box.maxX - box.minX + pad * 2);
      const bh = Math.max(400, box.maxY - box.minY + pad * 2);

      this.minimapSvg.setAttribute('viewBox', `${minX} ${minY} ${bw} ${bh}`);
      this._minimapBounds = { minX, minY, bw, bh };

      g.groups.forEach(grp => {
        this.minimapSvg.appendChild(el('rect', {
          x: grp.x, y: grp.y, width: grp.width || 320, height: grp.height || 230,
          fill: grp.color || '#38bdf8', 'fill-opacity': 0.1,
          stroke: grp.color || '#38bdf8', 'stroke-width': 6
        }));
      });

      g.edges.forEach(e => {
        const s = this.store.getNode(e.source);
        const t = this.store.getNode(e.target);
        if (!s || !t) return;
        this.minimapSvg.appendChild(el('line', {
          x1: s.x, y1: s.y, x2: t.x, y2: t.y,
          stroke: '#475569', 'stroke-width': 5
        }));
      });

      g.nodes.forEach(n => {
        this.minimapSvg.appendChild(el('circle', {
          cx: n.x, cy: n.y, r: 16,
          fill: n.color || '#38bdf8'
        }));
      });

      // Viewport rect indicator
      const rect = this.svg.getBoundingClientRect();
      if (rect.width && rect.height) {
        const vp = this.getViewport();
        const vx = -vp.x / vp.zoom;
        const vy = -vp.y / vp.zoom;
        const vw = rect.width / vp.zoom;
        const vh = rect.height / vp.zoom;
        this.minimapSvg.appendChild(el('rect', {
          x: vx, y: vy, width: vw, height: vh,
          fill: 'rgba(56, 189, 248, 0.08)',
          stroke: '#38bdf8',
          'stroke-width': Math.max(4, bw / 110)
        }));
      }
    }

    bindEvents() {
      // Wheel zoom
      this.svg.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.zoomBy(factor, e.clientX, e.clientY);
      }, { passive: false });

      // Pointer Down
      this.svg.addEventListener('mousedown', (e) => {
        window.Grafos.UI && window.Grafos.UI.closeOverlays();

        const worldPt = this.screenToWorld(e.clientX, e.clientY);
        this.lastMouseWorld = worldPt;

        // Middle click or Space+Left click => Pan
        if (e.button === 1 || (e.button === 0 && this.spacePressed)) {
          e.preventDefault();
          const vp = this.getViewport();
          this.dragState = {
            kind: 'pan',
            startX: e.clientX,
            startY: e.clientY,
            origVpX: vp.x,
            origVpY: vp.y
          };
          this.svg.classList.add('panning');
          return;
        }

        if (e.button !== 0) return;

        // Tool: Add Note
        if (this.store.tool === 'note') {
          this.store.addNote({ x: worldPt.x - 110, y: worldPt.y - 65 });
          window.Grafos.UI.setTool('select');
          return;
        }

        // Tool: Add Group
        if (this.store.tool === 'group') {
          this.store.addGroup({ x: worldPt.x - 160, y: worldPt.y - 115 });
          window.Grafos.UI.setTool('select');
          return;
        }

        // Check resize handle
        const resizeEl = e.target.closest('[data-resize]');
        if (resizeEl) {
          e.stopPropagation();
          const kind = resizeEl.getAttribute('data-resize');
          const id = resizeEl.getAttribute('data-id');
          this.store.pushHistory();
          const item = kind === 'note' ? this.store.getNote(id)
            : (kind === 'group' ? this.store.getGroup(id) : this.store.getNode(id));
          if (!item) return;
          this.dragState = {
            kind: `resize-${kind}`,
            id,
            startWorld: worldPt,
            origW: item.width || (kind === 'note' ? 220 : (kind === 'group' ? 320 : 240)),
            origH: item.height || (kind === 'note' ? 130 : (kind === 'group' ? 230 : 150))
          };
          return;
        }

        // Check connection port drag
        const portEl = e.target.closest('[data-port-node]');
        if (portEl) {
          e.stopPropagation();
          const srcId = portEl.getAttribute('data-port-node');
          this.startConnectDrag(srcId, worldPt);
          return;
        }

        // Check node click
        const nodeEl = e.target.closest('.node-group');
        if (nodeEl) {
          const id = nodeEl.getAttribute('data-id');
          if (this.store.tool === 'connect') {
            this.handleConnectClick(id, worldPt);
            return;
          }
          if (e.shiftKey || e.ctrlKey || e.metaKey) {
            this.store.toggleSelect('nodes', id);
          } else if (!this.store.selection.nodes.has(id)) {
            this.store.selectSingle('nodes', id);
          }
          // Prepare drag for all selected nodes
          const origPositions = {};
          this.store.selection.nodes.forEach(nid => {
            const n = this.store.getNode(nid);
            if (n) origPositions[nid] = { x: n.x, y: n.y };
          });
          this.dragState = {
            kind: 'node',
            startWorld: worldPt,
            origPositions,
            moved: false
          };
          return;
        }

        // Check edge click
        const edgeEl = e.target.closest('.edge-group');
        if (edgeEl) {
          const id = edgeEl.getAttribute('data-id');
          if (e.shiftKey || e.ctrlKey || e.metaKey) {
            this.store.toggleSelect('edges', id);
          } else {
            this.store.selectSingle('edges', id);
          }
          return;
        }

        // Check sticky note click
        const noteEl = e.target.closest('.note-group');
        if (noteEl) {
          const id = noteEl.getAttribute('data-id');
          if (e.shiftKey || e.ctrlKey || e.metaKey) {
            this.store.toggleSelect('notes', id);
          } else if (!this.store.selection.notes.has(id)) {
            this.store.selectSingle('notes', id);
          }
          const origNotes = {};
          this.store.selection.notes.forEach(nid => {
            const nt = this.store.getNote(nid);
            if (nt) origNotes[nid] = { x: nt.x, y: nt.y };
          });
          this.dragState = {
            kind: 'note',
            startWorld: worldPt,
            origNotes,
            moved: false
          };
          return;
        }

        // Check group frame click
        const grpEl = e.target.closest('.group-frame');
        if (grpEl) {
          const id = grpEl.getAttribute('data-id');
          const grp = this.store.getGroup(id);
          if (!grp) return;
          this.store.selectSingle('groups', id);
          // Collect nodes & notes inside this group so dragging group moves contents together (unless Shift held)
          const containedNodes = {};
          const containedNotes = {};
          if (!e.shiftKey) {
            const gw = grp.width || 320;
            const gh = grp.height || 230;
            this.store.graph.nodes.forEach(n => {
              if (n.x >= grp.x && n.x <= grp.x + gw && n.y >= grp.y && n.y <= grp.y + gh) {
                containedNodes[n.id] = { x: n.x, y: n.y };
              }
            });
            this.store.graph.notes.forEach(nt => {
              if (nt.x >= grp.x && nt.x <= grp.x + gw && nt.y >= grp.y && nt.y <= grp.y + gh) {
                containedNotes[nt.id] = { x: nt.x, y: nt.y };
              }
            });
          }
          this.dragState = {
            kind: 'group',
            id,
            startWorld: worldPt,
            origX: grp.x,
            origY: grp.y,
            containedNodes,
            containedNotes,
            moved: false
          };
          return;
        }

        // Clicked on empty background => cancel connect or start marquee box select
        if (this.store.tool === 'connect' && this.connectSourceId) {
          this.connectSourceId = null;
          this.layerPreview.innerHTML = '';
          return;
        }
        if (!e.shiftKey) {
          this.store.clearSelection();
          this.store.emit('selection');
        }
        this.dragState = {
          kind: 'marquee',
          startWorld: worldPt,
          currWorld: worldPt
        };
      });

      window.addEventListener('mousemove', (e) => {
        const worldPt = this.screenToWorld(e.clientX, e.clientY);
        this.lastMouseWorld = worldPt;

        // Live preview when in connect click-mode
        if (this.store.tool === 'connect' && this.connectSourceId && !this.dragState) {
          const src = this.store.getNode(this.connectSourceId);
          if (src) this.drawConnectPreview(src, worldPt);
        }

        if (!this.dragState) return;
        const d = this.dragState;

        if (d.kind === 'pan') {
          const dx = e.clientX - d.startX;
          const dy = e.clientY - d.startY;
          this.setViewport(d.origVpX + dx, d.origVpY + dy, this.getViewport().zoom);
          return;
        }

        if (d.kind === 'node') {
          const dx = worldPt.x - d.startWorld.x;
          const dy = worldPt.y - d.startWorld.y;
          if (!d.moved && Math.hypot(dx, dy) > 2) {
            this.store.pushHistory();
            d.moved = true;
          }
          if (d.moved) {
            Object.entries(d.origPositions).forEach(([id, pos]) => {
              const n = this.store.getNode(id);
              if (n) {
                n.x = this.store.snap(pos.x + dx);
                n.y = this.store.snap(pos.y + dy);
              }
            });
            this.renderEdges();
            this.renderNodes();
            this.renderMinimap();
          }
          return;
        }

        if (d.kind === 'note') {
          const dx = worldPt.x - d.startWorld.x;
          const dy = worldPt.y - d.startWorld.y;
          if (!d.moved && Math.hypot(dx, dy) > 2) {
            this.store.pushHistory();
            d.moved = true;
          }
          if (d.moved) {
            Object.entries(d.origNotes).forEach(([id, pos]) => {
              const nt = this.store.getNote(id);
              if (nt) {
                nt.x = this.store.snap(pos.x + dx);
                nt.y = this.store.snap(pos.y + dy);
              }
            });
            this.renderNotes();
          }
          return;
        }

        if (d.kind === 'group') {
          const dx = worldPt.x - d.startWorld.x;
          const dy = worldPt.y - d.startWorld.y;
          if (!d.moved && Math.hypot(dx, dy) > 2) {
            this.store.pushHistory();
            d.moved = true;
          }
          if (d.moved) {
            const grp = this.store.getGroup(d.id);
            if (grp) {
              grp.x = this.store.snap(d.origX + dx);
              grp.y = this.store.snap(d.origY + dy);
              Object.entries(d.containedNodes).forEach(([nid, pos]) => {
                const n = this.store.getNode(nid);
                if (n) {
                  n.x = this.store.snap(pos.x + dx);
                  n.y = this.store.snap(pos.y + dy);
                }
              });
              Object.entries(d.containedNotes).forEach(([nid, pos]) => {
                const nt = this.store.getNote(nid);
                if (nt) {
                  nt.x = this.store.snap(pos.x + dx);
                  nt.y = this.store.snap(pos.y + dy);
                }
              });
              this.renderGroups();
              this.renderEdges();
              this.renderNodes();
              this.renderNotes();
              this.renderMinimap();
            }
          }
          return;
        }

        if (d.kind === 'resize-note') {
          const nt = this.store.getNote(d.id);
          if (nt) {
            nt.width = Math.max(140, Math.round(d.origW + (worldPt.x - d.startWorld.x)));
            nt.height = Math.max(85, Math.round(d.origH + (worldPt.y - d.startWorld.y)));
            this.renderNotes();
          }
          return;
        }

        if (d.kind === 'resize-group') {
          const grp = this.store.getGroup(d.id);
          if (grp) {
            grp.width = Math.max(180, Math.round(d.origW + (worldPt.x - d.startWorld.x)));
            grp.height = Math.max(120, Math.round(d.origH + (worldPt.y - d.startWorld.y)));
            this.renderGroups();
          }
          return;
        }

        if (d.kind === 'resize-shot') {
          const n = this.store.getNode(d.id);
          if (n) {
            n.width = Math.max(140, Math.round(d.origW + (worldPt.x - d.startWorld.x) * 2));
            n.height = Math.max(95, Math.round(d.origH + (worldPt.y - d.startWorld.y) * 2));
            this.renderEdges();
            this.renderNodes();
          }
          return;
        }

        if (d.kind === 'connect') {
          const src = this.store.getNode(d.sourceId);
          if (src) this.drawConnectPreview(src, worldPt);
          return;
        }

        if (d.kind === 'marquee') {
          d.currWorld = worldPt;
          const x = Math.min(d.startWorld.x, worldPt.x);
          const y = Math.min(d.startWorld.y, worldPt.y);
          const w = Math.abs(worldPt.x - d.startWorld.x);
          const h = Math.abs(worldPt.y - d.startWorld.y);
          this.layerMarquee.innerHTML = '';
          this.layerMarquee.appendChild(el('rect', {
            x, y, width: w, height: h,
            fill: 'rgba(56, 189, 248, 0.14)',
            stroke: '#38bdf8',
            'stroke-width': 1.5,
            'stroke-dasharray': '4 3'
          }));
        }
      });

      window.addEventListener('mouseup', (e) => {
        if (!this.dragState) return;
        const d = this.dragState;
        this.dragState = null;
        this.svg.classList.remove('panning');

        if (d.kind === 'node' || d.kind === 'note' || d.kind === 'group') {
          if (d.moved) {
            this.store.scheduleSave();
            this.store.emit('selection');
          }
          return;
        }

        if (d.kind.startsWith('resize-')) {
          this.store.scheduleSave();
          this.store.emit('selection');
          return;
        }

        if (d.kind === 'connect') {
          this.layerPreview.innerHTML = '';
          const targetEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.node-group');
          if (targetEl) {
            const targetId = targetEl.getAttribute('data-id');
            if (targetId && targetId !== d.sourceId) {
              this.store.addEdge(d.sourceId, targetId);
            }
          }
          return;
        }

        if (d.kind === 'marquee') {
          this.layerMarquee.innerHTML = '';
          const x1 = Math.min(d.startWorld.x, d.currWorld.x);
          const y1 = Math.min(d.startWorld.y, d.currWorld.y);
          const x2 = Math.max(d.startWorld.x, d.currWorld.x);
          const y2 = Math.max(d.startWorld.y, d.currWorld.y);
          if (x2 - x1 > 6 || y2 - y1 > 6) {
            this.store.graph.nodes.forEach(n => {
              if (!this.isNodeLayerVisible(n)) return;
              if (n.x >= x1 && n.x <= x2 && n.y >= y1 && n.y <= y2) {
                this.store.selection.nodes.add(n.id);
              }
            });
            if (this.store.layers?.notes !== false) {
              this.store.graph.notes.forEach(nt => {
                const cx = nt.x + (nt.width || 220) / 2;
                const cy = nt.y + (nt.height || 130) / 2;
                if (cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2) {
                  this.store.selection.notes.add(nt.id);
                }
              });
            }
            this.store.emit('selection');
          }
        }
      });

      // Double Click
      this.svg.addEventListener('dblclick', (e) => {
        const nodeEl = e.target.closest('.node-group');
        if (nodeEl) {
          const id = nodeEl.getAttribute('data-id');
          const node = this.store.getNode(id);
          if (node && node.shape === 'screenshot' && node.screenshotData) {
            window.Grafos.UI.openLightbox({
              dataUrl: node.screenshotData,
              title: node.label,
              caption: node.notes || '',
              nodeId: node.id
            });
          } else if (node && node.shape === 'file' && node.fileData) {
            window.Grafos.UI.openFileViewer({
              fileData: node.fileData,
              notes: node.notes || '',
              nodeId: node.id
            });
          } else {
            const lblInput = document.getElementById('insp-node-label');
            if (lblInput) { lblInput.focus(); lblInput.select(); }
          }
          return;
        }
        const edgeEl = e.target.closest('.edge-group');
        if (edgeEl) {
          const lblInput = document.getElementById('insp-edge-label');
          if (lblInput) { lblInput.focus(); lblInput.select(); }
          return;
        }
        const noteEl = e.target.closest('.note-group');
        if (noteEl) {
          const txtInput = document.getElementById('insp-note-text');
          if (txtInput) { txtInput.focus(); txtInput.select(); }
          return;
        }
        // Empty canvas double-click -> open quick create
        const pt = this.screenToWorld(e.clientX, e.clientY);
        window.Grafos.UI.openQuickCreate(pt.x, pt.y);
      });

      // Right-click Context Menu
      this.svg.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const pt = this.screenToWorld(e.clientX, e.clientY);
        const nodeEl = e.target.closest('.node-group');
        const edgeEl = e.target.closest('.edge-group');
        const noteEl = e.target.closest('.note-group');
        const grpEl = e.target.closest('.group-frame');

        if (nodeEl) {
          const id = nodeEl.getAttribute('data-id');
          if (!this.store.selection.nodes.has(id)) {
            this.store.selectSingle('nodes', id);
          }
          window.Grafos.UI.showContextMenu(e.clientX, e.clientY, { kind: 'node', id, world: pt });
        } else if (edgeEl) {
          const id = edgeEl.getAttribute('data-id');
          this.store.selectSingle('edges', id);
          window.Grafos.UI.showContextMenu(e.clientX, e.clientY, { kind: 'edge', id, world: pt });
        } else if (noteEl) {
          const id = noteEl.getAttribute('data-id');
          if (!this.store.selection.notes.has(id)) {
            this.store.selectSingle('notes', id);
          }
          window.Grafos.UI.showContextMenu(e.clientX, e.clientY, { kind: 'note', id, world: pt });
        } else if (grpEl) {
          const id = grpEl.getAttribute('data-id');
          if (!this.store.selection.groups.has(id)) {
            this.store.selectSingle('groups', id);
          }
          window.Grafos.UI.showContextMenu(e.clientX, e.clientY, { kind: 'group', id, world: pt });
        } else {
          window.Grafos.UI.showContextMenu(e.clientX, e.clientY, { kind: 'canvas', world: pt });
        }
      });

      // Minimap drag navigation
      if (this.minimapSvg) {
        let mmDragging = false;
        const panFromMinimap = (e) => {
          const b = this._minimapBounds;
          if (!b) return;
          const mmRect = this.minimapSvg.getBoundingClientRect();
          const rx = (e.clientX - mmRect.left) / mmRect.width;
          const ry = (e.clientY - mmRect.top) / mmRect.height;
          const wx = b.minX + rx * b.bw;
          const wy = b.minY + ry * b.bh;
          const svgRect = this.svg.getBoundingClientRect();
          const zoom = this.getViewport().zoom;
          this.setViewport(svgRect.width / 2 - wx * zoom, svgRect.height / 2 - wy * zoom, zoom);
        };
        this.minimapSvg.addEventListener('mousedown', (e) => { mmDragging = true; panFromMinimap(e); });
        window.addEventListener('mousemove', (e) => { if (mmDragging) panFromMinimap(e); });
        window.addEventListener('mouseup', () => { mmDragging = false; });
      }
    }

    startConnectDrag(sourceId, worldPt) {
      this.dragState = { kind: 'connect', sourceId };
      const src = this.store.getNode(sourceId);
      if (src) this.drawConnectPreview(src, worldPt);
    }

    handleConnectClick(nodeId) {
      if (!this.connectSourceId) {
        this.connectSourceId = nodeId;
        this.store.selectSingle('nodes', nodeId);
      } else if (this.connectSourceId !== nodeId) {
        this.store.addEdge(this.connectSourceId, nodeId);
        this.connectSourceId = null;
        this.layerPreview.innerHTML = '';
      }
    }

    drawConnectPreview(srcNode, pt) {
      this.layerPreview.innerHTML = '';
      this.layerPreview.appendChild(el('line', {
        x1: srcNode.x, y1: srcNode.y, x2: pt.x, y2: pt.y,
        stroke: '#38bdf8', 'stroke-width': 2.2, 'stroke-dasharray': '6 4'
      }));
    }
  }

  window.Grafos.Canvas = GraphCanvas;
})();
