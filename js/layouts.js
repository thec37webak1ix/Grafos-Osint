window.Grafos = window.Grafos || {};

(function () {
  function applyLayout(type) {
    const store = window.Grafos.Store;
    const nodes = store.graph.nodes;
    const edges = store.graph.edges;
    if (nodes.length === 0) return;

    store.pushHistory();

    // If a subset of nodes (>= 2) is selected, lay out only selected nodes; otherwise all nodes
    const targetNodes = store.selection.nodes.size >= 2
      ? nodes.filter(n => store.selection.nodes.has(n.id))
      : nodes;

    const targetIds = new Set(targetNodes.map(n => n.id));
    const targetEdges = edges.filter(e => targetIds.has(e.source) && targetIds.has(e.target));

    // Compute current center of targetNodes so layout stays anchored
    let cx = 0, cy = 0;
    targetNodes.forEach(n => { cx += n.x; cy += n.y; });
    cx /= targetNodes.length;
    cy /= targetNodes.length;

    if (type === 'grid') {
      layoutGrid(targetNodes, cx, cy);
    } else if (type === 'circular') {
      layoutCircular(targetNodes, targetEdges, cx, cy);
    } else if (type === 'hierarchical-tb') {
      layoutHierarchical(targetNodes, targetEdges, cx, cy, 'TB');
    } else if (type === 'hierarchical-lr') {
      layoutHierarchical(targetNodes, targetEdges, cx, cy, 'LR');
    } else if (type === 'force') {
      layoutForce(targetNodes, targetEdges, cx, cy);
    }

    targetNodes.forEach(n => {
      n.x = store.snap(n.x);
      n.y = store.snap(n.y);
    });

    store.scheduleSave();
    store.emit('graph');
  }

  function layoutGrid(nodes, cx, cy) {
    const cols = Math.ceil(Math.sqrt(nodes.length));
    const rows = Math.ceil(nodes.length / cols);
    const gapX = 210;
    const gapY = 165;
    const startX = cx - ((cols - 1) * gapX) / 2;
    const startY = cy - ((rows - 1) * gapY) / 2;
    nodes.forEach((n, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      n.x = startX + col * gapX;
      n.y = startY + row * gapY;
    });
  }

  function layoutCircular(nodes, edges, cx, cy) {
    const deg = {};
    nodes.forEach(n => { deg[n.id] = 0; });
    edges.forEach(e => {
      if (deg[e.source] !== undefined) deg[e.source]++;
      if (deg[e.target] !== undefined) deg[e.target]++;
    });
    const sorted = [...nodes].sort((a, b) => deg[b.id] - deg[a.id] || a.type.localeCompare(b.type));
    const radius = Math.max(180, sorted.length * 38);
    sorted.forEach((n, i) => {
      const angle = (i / sorted.length) * Math.PI * 2 - Math.PI / 2;
      n.x = cx + Math.cos(angle) * radius;
      n.y = cy + Math.sin(angle) * radius;
    });
  }

  function layoutHierarchical(nodes, edges, cx, cy, dir) {
    const adjOut = {};
    const inDeg = {};
    nodes.forEach(n => { adjOut[n.id] = []; inDeg[n.id] = 0; });
    edges.forEach(e => {
      if (adjOut[e.source] && inDeg[e.target] !== undefined) {
        adjOut[e.source].push(e.target);
        inDeg[e.target]++;
      }
    });

    // Pick roots (inDeg == 0, or highest out degree)
    const level = {};
    const queue = [];
    nodes.forEach(n => {
      if (inDeg[n.id] === 0) {
        level[n.id] = 0;
        queue.push(n.id);
      }
    });
    if (queue.length === 0 && nodes.length > 0) {
      const first = [...nodes].sort((a, b) => adjOut[b.id].length - adjOut[a.id].length)[0];
      level[first.id] = 0;
      queue.push(first.id);
    }

    let head = 0;
    while (head < queue.length) {
      const u = queue[head++];
      for (const v of adjOut[u]) {
        if (level[v] === undefined) {
          level[v] = level[u] + 1;
          queue.push(v);
        }
      }
    }
    // Disconnected components
    nodes.forEach(n => {
      if (level[n.id] === undefined) level[n.id] = 0;
    });

    const layers = new Map();
    nodes.forEach(n => {
      const lv = level[n.id];
      if (!layers.has(lv)) layers.set(lv, []);
      layers.get(lv).push(n);
    });

    const sortedLevels = [...layers.keys()].sort((a, b) => a - b);
    const layerGap = dir === 'TB' ? 180 : 250;
    const itemGap = dir === 'TB' ? 200 : 145;
    const totalDepth = (sortedLevels.length - 1) * layerGap;

    sortedLevels.forEach((lv, li) => {
      const list = layers.get(lv);
      const totalSpan = (list.length - 1) * itemGap;
      list.forEach((n, idx) => {
        const primary = -totalDepth / 2 + li * layerGap;
        const secondary = -totalSpan / 2 + idx * itemGap;
        if (dir === 'TB') {
          n.x = cx + secondary;
          n.y = cy + primary;
        } else {
          n.x = cx + primary;
          n.y = cy + secondary;
        }
      });
    });
  }

  function layoutForce(nodes, edges, cx, cy) {
    const nCount = nodes.length;
    if (nCount === 1) return;

    const pos = {};
    const disp = {};
    nodes.forEach((n, i) => {
      // Slightly jitter coincident nodes so forces don't divide by zero
      const angle = (i / nCount) * Math.PI * 2;
      pos[n.id] = {
        x: n.x + Math.cos(angle) * 4,
        y: n.y + Math.sin(angle) * 4
      };
      disp[n.id] = { x: 0, y: 0 };
    });

    const area = Math.max(800 * 600, nCount * 52000);
    const k = Math.sqrt(area / nCount);
    const iterations = 140;
    let temp = Math.max(120, k * 0.9);

    for (let iter = 0; iter < iterations; iter++) {
      nodes.forEach(n => { disp[n.id].x = 0; disp[n.id].y = 0; });

      // Repulsion
      for (let i = 0; i < nCount; i++) {
        for (let j = i + 1; j < nCount; j++) {
          const u = nodes[i].id;
          const v = nodes[j].id;
          let dx = pos[u].x - pos[v].x;
          let dy = pos[u].y - pos[v].y;
          let dist = Math.hypot(dx, dy) || 0.01;
          const force = (k * k) / dist;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          disp[u].x += fx;
          disp[u].y += fy;
          disp[v].x -= fx;
          disp[v].y -= fy;
        }
      }

      // Attraction along edges
      edges.forEach(e => {
        const u = e.source;
        const v = e.target;
        if (!pos[u] || !pos[v]) return;
        const dx = pos[u].x - pos[v].x;
        const dy = pos[u].y - pos[v].y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const force = (dist * dist) / k;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        disp[u].x -= fx;
        disp[u].y -= fy;
        disp[v].x += fx;
        disp[v].y += fy;
      });

      // Gentle gravity toward center so disconnected nodes don't fly off
      nodes.forEach(n => {
        const dx = cx - pos[n.id].x;
        const dy = cy - pos[n.id].y;
        disp[n.id].x += dx * 0.06;
        disp[n.id].y += dy * 0.06;
      });

      // Apply capped displacement
      nodes.forEach(n => {
        const d = disp[n.id];
        const mag = Math.hypot(d.x, d.y) || 0.01;
        const step = Math.min(mag, temp);
        pos[n.id].x += (d.x / mag) * step;
        pos[n.id].y += (d.y / mag) * step;
      });

      temp *= 0.96;
    }

    // Re-center result onto (cx, cy)
    let nx = 0, ny = 0;
    nodes.forEach(n => { nx += pos[n.id].x; ny += pos[n.id].y; });
    nx /= nCount;
    ny /= nCount;
    nodes.forEach(n => {
      n.x = pos[n.id].x - nx + cx;
      n.y = pos[n.id].y - ny + cy;
    });
  }

  function findShortestPath(startId, endId) {
    const store = window.Grafos.Store;
    const adj = {};
    store.graph.nodes.forEach(n => { adj[n.id] = []; });
    store.graph.edges.forEach(e => {
      if (adj[e.source]) adj[e.source].push({ node: e.target, edge: e.id });
      if (adj[e.target]) adj[e.target].push({ node: e.source, edge: e.id });
    });

    const visited = new Set([startId]);
    const parent = {};
    const queue = [startId];

    while (queue.length > 0) {
      const curr = queue.shift();
      if (curr === endId) break;
      for (const next of (adj[curr] || [])) {
        if (!visited.has(next.node)) {
          visited.add(next.node);
          parent[next.node] = { node: curr, edge: next.edge };
          queue.push(next.node);
        }
      }
    }

    if (!visited.has(endId)) return null;
    const pathNodes = new Set([endId]);
    const pathEdges = new Set();
    let cur = endId;
    while (cur !== startId && parent[cur]) {
      pathEdges.add(parent[cur].edge);
      cur = parent[cur].node;
      pathNodes.add(cur);
    }
    return { nodes: pathNodes, edges: pathEdges };
  }

  function getNeighborhood(seedIds, hops = 1) {
    const store = window.Grafos.Store;
    const adj = {};
    store.graph.nodes.forEach(n => { adj[n.id] = []; });
    store.graph.edges.forEach(e => {
      if (adj[e.source]) adj[e.source].push(e.target);
      if (adj[e.target]) adj[e.target].push(e.source);
    });
    const result = new Set(seedIds);
    let frontier = [...seedIds];
    for (let h = 0; h < hops; h++) {
      const nextFrontier = [];
      for (const u of frontier) {
        for (const v of (adj[u] || [])) {
          if (!result.has(v)) {
            result.add(v);
            nextFrontier.push(v);
          }
        }
      }
      frontier = nextFrontier;
    }
    return result;
  }

  window.Grafos.Layouts = {
    applyLayout,
    findShortestPath,
    getNeighborhood
  };
})();
