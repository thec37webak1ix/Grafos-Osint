window.Grafos = window.Grafos || {};

(function () {
  const ADMIRALTY_WEIGHT = {
    A: 1.0, B: 0.85, C: 0.7, D: 0.5, E: 0.35, F: 0.25
  };
  const CREDIBILITY_WEIGHT = {
    '1': 1.0, '2': 0.85, '3': 0.7, '4': 0.5, '5': 0.35, '6': 0.25
  };

  function getAdmiraltyWeight(code) {
    const c = String(code || '').trim().toUpperCase();
    if (c.length < 2) return 0.65;
    const s = ADMIRALTY_WEIGHT[c[0]] ?? 0.65;
    const r = CREDIBILITY_WEIGHT[c[1]] ?? 0.65;
    return Number(((s + r) / 2).toFixed(3));
  }

  function recordAudit(graph, action, detail = '') {
    if (!graph) return;
    graph.auditLog = Array.isArray(graph.auditLog) ? graph.auditLog : [];
    graph.auditLog.unshift({
      id: window.Grafos.uid ? window.Grafos.uid('aud') : `aud_${Date.now()}`,
      ts: new Date().toISOString(),
      action: String(action || 'Evento'),
      detail: String(detail || '')
    });
    if (graph.auditLog.length > 350) graph.auditLog.length = 350;
  }

  // --------------------------------------------------------------------------
  // 1. GRAPH INTELLIGENCE (Betweenness Hubs, Clusters, Cycles, Pivot Duplicates)
  // --------------------------------------------------------------------------
  function extractNodePivots(node) {
    const pivots = [];
    const add = (kind, val) => {
      const clean = String(val || '').trim().toLowerCase();
      if (clean && clean.length >= 3) pivots.push({ kind, val: clean, raw: String(val).trim() });
    };
    add('label', node.label);
    if (node.subtitle && !node.subtitle.includes('·')) add('sub', node.subtitle);
    (node.properties || []).forEach(p => {
      if (p.value && p.value.length >= 4) add(p.key || 'prop', p.value);
    });
    if (node.socialData) {
      const f = node.socialData.fields || {};
      ['username', 'phone', 'email', 'tg_id', 'profile_url'].forEach(k => { if (f[k]) add(k, f[k]); });
      const lists = node.socialData.lists || {};
      ['previous_usernames', 'linked_accounts', 'groups'].forEach(lk => {
        (lists[lk] || []).forEach(it => { if (it.a) add(lk, it.a); });
      });
    }
    if (node.cryptoData?.address) add('wallet', node.cryptoData.address);
    if (node.fileData?.sha256) add('sha256', node.fileData.sha256);
    if (node.sha256) add('sha256', node.sha256);
    return pivots;
  }

  function analyzeGraphStructure(graph) {
    const nodes = graph.nodes || [];
    const edges = graph.edges || [];
    const nodeIds = nodes.map(n => n.id);
    const adj = new Map(nodeIds.map(id => [id, new Set()]));
    const dirAdj = new Map(nodeIds.map(id => [id, new Set()]));

    edges.forEach(e => {
      if (!adj.has(e.source) || !adj.has(e.target) || e.source === e.target) return;
      adj.get(e.source).add(e.target);
      adj.get(e.target).add(e.source);
      dirAdj.get(e.source).add(e.target);
      if (e.direction === 'bidirectional' || e.direction === 'undirected') {
        dirAdj.get(e.target).add(e.source);
      }
    });

    // Orphans
    const orphans = nodes.filter(n => (adj.get(n.id)?.size || 0) === 0);

    // Brandes Betweenness Centrality (undirected)
    const betweenness = new Map(nodeIds.map(id => [id, 0]));
    for (const s of nodeIds) {
      const stack = [];
      const pred = new Map(nodeIds.map(id => [id, []]));
      const sigma = new Map(nodeIds.map(id => [id, 0]));
      const dist = new Map(nodeIds.map(id => [id, -1]));
      sigma.set(s, 1);
      dist.set(s, 0);
      const queue = [s];
      let qi = 0;
      while (qi < queue.length) {
        const v = queue[qi++];
        stack.push(v);
        for (const w of adj.get(v) || []) {
          if (dist.get(w) < 0) {
            queue.push(w);
            dist.set(w, dist.get(v) + 1);
          }
          if (dist.get(w) === dist.get(v) + 1) {
            sigma.set(w, sigma.get(w) + sigma.get(v));
            pred.get(w).push(v);
          }
        }
      }
      const delta = new Map(nodeIds.map(id => [id, 0]));
      while (stack.length) {
        const w = stack.pop();
        for (const v of pred.get(w)) {
          const sigW = sigma.get(w) || 1;
          delta.set(v, delta.get(v) + (sigma.get(v) / sigW) * (1 + delta.get(w)));
        }
        if (w !== s) betweenness.set(w, betweenness.get(w) + delta.get(w));
      }
    }

    const nCount = Math.max(1, nodeIds.length);
    const hubs = nodes
      .map(n => {
        const rawScore = betweenness.get(n.id) || 0;
        const norm = nCount > 2 ? rawScore / ((nCount - 1) * (nCount - 2)) : 0;
        return {
          node: n,
          degree: adj.get(n.id)?.size || 0,
          betweenness: Number(norm.toFixed(3))
        };
      })
      .filter(h => h.degree > 0)
      .sort((a, b) => (b.betweenness - a.betweenness) || (b.degree - a.degree));

    // Community detection via synchronous Label Propagation
    const labels = new Map(nodeIds.map((id, i) => [id, i]));
    for (let iter = 0; iter < 12; iter++) {
      let changed = false;
      const nextLabels = new Map(labels);
      for (const id of nodeIds) {
        const nbrs = [...(adj.get(id) || [])];
        if (!nbrs.length) continue;
        const freq = new Map();
        nbrs.forEach(nb => {
          const lbl = labels.get(nb);
          freq.set(lbl, (freq.get(lbl) || 0) + 1);
        });
        let bestLbl = labels.get(id);
        let bestCnt = -1;
        for (const [lbl, cnt] of freq.entries()) {
          if (cnt > bestCnt || (cnt === bestCnt && lbl < bestLbl)) {
            bestCnt = cnt;
            bestLbl = lbl;
          }
        }
        if (bestLbl !== labels.get(id)) {
          nextLabels.set(id, bestLbl);
          changed = true;
        }
      }
      for (const [k, v] of nextLabels.entries()) labels.set(k, v);
      if (!changed) break;
    }

    const clusterBuckets = new Map();
    nodes.forEach(n => {
      if ((adj.get(n.id)?.size || 0) === 0) return;
      const cid = labels.get(n.id);
      if (!clusterBuckets.has(cid)) clusterBuckets.set(cid, []);
      clusterBuckets.get(cid).push(n);
    });
    const clusters = [...clusterBuckets.values()]
      .filter(arr => arr.length >= 2)
      .sort((a, b) => b.length - a.length);

    // Cycle detection (undirected simple cycles length 3..6)
    const cycles = [];
    const seenCycleKeys = new Set();
    const dfsCycle = (start, curr, path, visited) => {
      if (cycles.length >= 12 || path.length > 6) return;
      for (const nxt of adj.get(curr) || []) {
        if (nxt === start && path.length >= 3) {
          const sortedKey = [...path].sort().join('|');
          if (!seenCycleKeys.has(sortedKey)) {
            seenCycleKeys.add(sortedKey);
            cycles.push([...path]);
          }
          continue;
        }
        if (!visited.has(nxt) && nxt > start) {
          visited.add(nxt);
          path.push(nxt);
          dfsCycle(start, nxt, path, visited);
          path.pop();
          visited.delete(nxt);
        }
      }
    };
    nodeIds.forEach(id => dfsCycle(id, id, [id], new Set([id])));

    // Cross-node pivot & duplicate detection
    const pivotIndex = new Map();
    nodes.forEach(n => {
      extractNodePivots(n).forEach(p => {
        if (!pivotIndex.has(p.val)) pivotIndex.set(p.val, []);
        pivotIndex.get(p.val).push({ node: n, kind: p.kind, raw: p.raw });
      });
    });

    const correlations = [];
    const seenPairCorr = new Set();
    for (const [val, entries] of pivotIndex.entries()) {
      const uniqNodes = [];
      const seenNids = new Set();
      entries.forEach(e => {
        if (!seenNids.has(e.node.id)) {
          seenNids.add(e.node.id);
          uniqNodes.push(e);
        }
      });
      if (uniqNodes.length < 2) continue;
      for (let i = 0; i < uniqNodes.length; i++) {
        for (let j = i + 1; j < uniqNodes.length; j++) {
          const a = uniqNodes[i];
          const b = uniqNodes[j];
          const pairKey = [a.node.id, b.node.id].sort().join('::') + '::' + val;
          if (seenPairCorr.has(pairKey)) continue;
          seenPairCorr.add(pairKey);
          const alreadyConnected = adj.get(a.node.id)?.has(b.node.id) || false;
          const exactSameLabel = String(a.node.label || '').trim().toLowerCase() === String(b.node.label || '').trim().toLowerCase();
          correlations.push({
            nodeA: a.node,
            nodeB: b.node,
            pivotValue: a.raw,
            kindA: a.kind,
            kindB: b.kind,
            alreadyConnected,
            isDuplicateCandidate: exactSameLabel && a.node.type === b.node.type
          });
        }
      }
    }

    return { hubs, clusters, cycles, orphans, correlations };
  }

  // --------------------------------------------------------------------------
  // 2. CROSS-DOMAIN TEMPORAL FINGERPRINTING (UTC On-Chain + Off-Chain)
  // --------------------------------------------------------------------------
  function extractHourFromTimestampStr(str) {
    if (!str) return null;
    const m = String(str).match(/[T\s](\d{2}):(\d{2})/);
    if (m) {
      const h = Number(m[1]);
      return (h >= 0 && h <= 23) ? h : null;
    }
    return null;
  }

  function estimateSleepAndTimezone(hist) {
    const total = hist.reduce((s, v) => s + v, 0);
    if (total < 3) return null;
    let bestStart = 0;
    let bestSum = Infinity;
    for (let start = 0; start < 24; start++) {
      let sum = 0;
      for (let k = 0; k < 7; k++) sum += hist[(start + k) % 24];
      if (sum < bestSum) {
        bestSum = sum;
        bestStart = start;
      }
    }
    const sleepMidUtc = (bestStart + 3.5) % 24;
    // Assume typical human sleep midpoint ~ 03:30 local time -> offset = local - UTC
    let offset = Math.round(3.5 - sleepMidUtc);
    if (offset > 12) offset -= 24;
    if (offset < -12) offset += 24;
    const sign = offset >= 0 ? `+${offset}` : `${offset}`;
    return {
      sleepWindowUtc: `${String(bestStart).padStart(2, '0')}:00–${String((bestStart + 7) % 24).padStart(2, '0')}:00 UTC`,
      estimatedOffset: `UTC${sign}`,
      totalSamples: total
    };
  }

  function cosineSimilarity(a, b) {
    let dot = 0, ma = 0, mb = 0;
    for (let i = 0; i < 24; i++) {
      dot += a[i] * b[i];
      ma += a[i] * a[i];
      mb += b[i] * b[i];
    }
    if (ma === 0 || mb === 0) return 0;
    return dot / (Math.sqrt(ma) * Math.sqrt(mb));
  }

  function analyzeTemporalFingerprint(graph) {
    const profiles = [];
    const globalHist = new Array(24).fill(0);

    (graph.nodes || []).forEach(n => {
      const hist = new Array(24).fill(0);
      let sourceKind = [];

      if (n.cryptoData?.cachedTxs?.length) {
        n.cryptoData.cachedTxs.forEach(tx => {
          let h = null;
          if (tx.timestamp) h = new Date(tx.timestamp * 1000).getUTCHours();
          else h = extractHourFromTimestampStr(tx.datetime);
          if (h !== null && h >= 0 && h < 24) {
            hist[h]++;
            globalHist[h]++;
          }
        });
        if (hist.some(v => v > 0)) sourceKind.push('TXs Blockchain');
      }

      if (n.exif?.dateTimeOriginal || n.exif?.dateTime) {
        const h = extractHourFromTimestampStr(n.exif.dateTimeOriginal || n.exif.dateTime);
        if (h !== null) {
          hist[h]++;
          globalHist[h]++;
          sourceKind.push('EXIF');
        }
      }

      const evH = extractHourFromTimestampStr(n.eventDate);
      if (evH !== null) {
        hist[evH]++;
        globalHist[evH]++;
        sourceKind.push('Evento');
      }

      const count = hist.reduce((s, v) => s + v, 0);
      if (count > 0) {
        profiles.push({
          node: n,
          hist,
          count,
          sourceKind: sourceKind.join(' + ') || 'Fecha',
          estimate: estimateSleepAndTimezone(hist)
        });
      }
    });

    const pairs = [];
    for (let i = 0; i < profiles.length; i++) {
      for (let j = i + 1; j < profiles.length; j++) {
        if (profiles[i].count < 2 || profiles[j].count < 2) continue;
        const sim = cosineSimilarity(profiles[i].hist, profiles[j].hist);
        if (sim >= 0.45) {
          pairs.push({
            a: profiles[i],
            b: profiles[j],
            similarityPct: Math.round(sim * 100)
          });
        }
      }
    }
    pairs.sort((x, y) => y.similarityPct - x.similarityPct);

    return {
      globalHist,
      globalEstimate: estimateSleepAndTimezone(globalHist),
      profiles,
      pairs
    };
  }

  // --------------------------------------------------------------------------
  // 3. ACH — ANALYSIS OF COMPETING HYPOTHESES
  // --------------------------------------------------------------------------
  function ensureAch(graph) {
    if (!graph.ach || typeof graph.ach !== 'object') {
      graph.ach = { hypotheses: [], evidenceIds: [], matrix: {} };
    }
    graph.ach.hypotheses = Array.isArray(graph.ach.hypotheses) ? graph.ach.hypotheses : [];
    graph.ach.evidenceIds = Array.isArray(graph.ach.evidenceIds) ? graph.ach.evidenceIds : [];
    graph.ach.matrix = graph.ach.matrix && typeof graph.ach.matrix === 'object' ? graph.ach.matrix : {};
    return graph.ach;
  }

  function evaluateAchMatrix(graph) {
    const ach = ensureAch(graph);
    const nodeMap = new Map((graph.nodes || []).map(n => [n.id, n]));
    const scores = {};

    ach.hypotheses.forEach(h => {
      scores[h.id] = { hypothesis: h, refutationWeight: 0, confirmWeight: 0, refutes: 0, confirms: 0 };
    });

    const validEvidenceIds = ach.evidenceIds.filter(id => nodeMap.has(id));
    validEvidenceIds.forEach(eid => {
      const node = nodeMap.get(eid);
      const w = getAdmiraltyWeight(node?.admiralty);
      const row = ach.matrix[eid] || {};
      ach.hypotheses.forEach(h => {
        const cell = row[h.id] || 'neutral';
        if (cell === 'refute') {
          scores[h.id].refutationWeight += w;
          scores[h.id].refutes++;
        } else if (cell === 'confirm') {
          scores[h.id].confirmWeight += w;
          scores[h.id].confirms++;
        }
      });
    });

    // Standard ACH ranking: fewest weighted refutations first, then highest confirmations
    const ranked = Object.values(scores).sort((a, b) =>
      (a.refutationWeight - b.refutationWeight) || (b.confirmWeight - a.confirmWeight)
    );
    return { ach, validEvidenceIds, ranked };
  }

  // --------------------------------------------------------------------------
  // 4. GRAPH DIFF (Snapshot vs Snapshot or Current)
  // --------------------------------------------------------------------------
  function diffGraphs(snapA, snapB) {
    const nodesA = snapA?.nodes || [];
    const nodesB = snapB?.nodes || [];
    const edgesA = snapA?.edges || [];
    const edgesB = snapB?.edges || [];

    const mapA = new Map(nodesA.map(n => [n.id, n]));
    const mapB = new Map(nodesB.map(n => [n.id, n]));

    const addedNodes = [];
    const removedNodes = [];
    const modifiedNodes = [];

    nodesB.forEach(nb => {
      const na = mapA.get(nb.id);
      if (!na) {
        addedNodes.push(nb);
      } else {
        const changes = [];
        if (na.label !== nb.label) changes.push(`Etiqueta: "${na.label}" → "${nb.label}"`);
        if ((na.subtitle || '') !== (nb.subtitle || '')) changes.push(`Subtítulo cambiado`);
        if ((na.risk || 0) !== (nb.risk || 0)) changes.push(`Riesgo: ${na.risk || 0}% → ${nb.risk || 0}%`);
        if ((na.tlp || 'CLEAR') !== (nb.tlp || 'CLEAR')) changes.push(`TLP: ${na.tlp || 'CLEAR'} → ${nb.tlp || 'CLEAR'}`);
        if ((na.admiralty || '') !== (nb.admiralty || '')) changes.push(`OTAN: ${na.admiralty || '—'} → ${nb.admiralty || '—'}`);
        if ((na.notes || '') !== (nb.notes || '')) changes.push(`Notas actualizadas`);
        if ((na.cryptoData?.balance || '') !== (nb.cryptoData?.balance || '')) {
          changes.push(`Balance: ${na.cryptoData?.balance || '—'} → ${nb.cryptoData?.balance || '—'}`);
        }
        if (changes.length) modifiedNodes.push({ before: na, after: nb, changes });
      }
    });

    nodesA.forEach(na => {
      if (!mapB.has(na.id)) removedNodes.push(na);
    });

    const eMapA = new Map(edgesA.map(e => [e.id, e]));
    const eMapB = new Map(edgesB.map(e => [e.id, e]));
    const addedEdges = edgesB.filter(eb => !eMapA.has(eb.id));
    const removedEdges = edgesA.filter(ea => !eMapB.has(ea.id));

    return {
      addedNodes,
      removedNodes,
      modifiedNodes,
      addedEdges,
      removedEdges,
      addedNodeIds: new Set(addedNodes.map(n => n.id)),
      modifiedNodeIds: new Set(modifiedNodes.map(m => m.after.id)),
      addedEdgeIds: new Set(addedEdges.map(e => e.id))
    };
  }

  // --------------------------------------------------------------------------
  // 5. PLAYBOOKS & LOCAL TRIAGE RULES
  // --------------------------------------------------------------------------
  function ensurePlaybooks(graph) {
    if (!Array.isArray(graph.playbooks)) {
      graph.playbooks = [
        { id: 'pb_exif_red', name: 'EXIF GPS + TLP:RED → Riesgo mínimo 85%', enabled: true, builtin: 'exif_red' },
        { id: 'pb_hub_risk', name: 'Hub técnico (≥ 4 enlaces) → +15% riesgo', enabled: true, builtin: 'hub_risk' },
        { id: 'pb_crypto_sens', name: 'Wallet alto riesgo (≥ 80%) → Marcar dato sensible', enabled: true, builtin: 'crypto_sens' },
        { id: 'pb_auto_pivot', name: 'Conectar automáticamente nodos con pivotes idénticos', enabled: false, builtin: 'auto_pivot' }
      ];
    }
    return graph.playbooks;
  }

  function runLocalPlaybooks(store, dryRun = true) {
    const graph = store.graph;
    const rules = ensurePlaybooks(graph);
    const findings = [];
    const degree = new Map();
    (graph.edges || []).forEach(e => {
      degree.set(e.source, (degree.get(e.source) || 0) + 1);
      degree.set(e.target, (degree.get(e.target) || 0) + 1);
    });

    if (!dryRun) store.pushHistory();

    rules.filter(r => r.enabled).forEach(rule => {
      if (rule.builtin === 'exif_red') {
        graph.nodes.forEach(n => {
          if (n.exif?.lat !== undefined && n.tlp === 'RED' && (n.risk || 0) < 85) {
            findings.push({ rule: rule.name, nodeId: n.id, detail: `${n.label}: riesgo ${n.risk || 0}% → 85%` });
            if (!dryRun) n.risk = 85;
          }
        });
      } else if (rule.builtin === 'hub_risk') {
        graph.nodes.forEach(n => {
          const deg = degree.get(n.id) || 0;
          if (deg >= 4 && (n.risk || 0) < 70) {
            const nextRisk = Math.min(100, (n.risk || 0) + 15);
            findings.push({ rule: rule.name, nodeId: n.id, detail: `${n.label} (${deg} enlaces): riesgo → ${nextRisk}%` });
            if (!dryRun) n.risk = nextRisk;
          }
        });
      } else if (rule.builtin === 'crypto_sens') {
        graph.nodes.forEach(n => {
          if ((n.type === 'crypto_wallet' || n.cryptoData) && (n.risk || 0) >= 80 && !n.sensitive) {
            findings.push({ rule: rule.name, nodeId: n.id, detail: `${n.label}: marcado como dato sensible` });
            if (!dryRun) n.sensitive = true;
          }
        });
      } else if (rule.builtin === 'auto_pivot') {
        const intel = analyzeGraphStructure(graph);
        intel.correlations.filter(c => !c.alreadyConnected).forEach(c => {
          findings.push({
            rule: rule.name,
            nodeId: c.nodeA.id,
            detail: `Conectar "${c.nodeA.label}" ↔ "${c.nodeB.label}" (pivote: ${c.pivotValue})`
          });
          if (!dryRun) {
            store.addEdge(c.nodeA.id, c.nodeB.id, { label: `Pivote: ${c.pivotValue}`, style: 'dashed', color: '#22d3ee' });
          }
        });
      } else if (rule.matchField && rule.matchContains) {
        // Custom user-defined IF -> THEN rule
        const needle = String(rule.matchContains).toLowerCase();
        graph.nodes.forEach(n => {
          const hay = rule.matchField === 'type'
            ? String(n.type || '').toLowerCase()
            : (rule.matchField === 'tlp'
                ? String(n.tlp || 'CLEAR').toLowerCase()
                : `${n.label} ${n.subtitle || ''} ${n.notes || ''}`.toLowerCase());
          if (hay.includes(needle)) {
            if (rule.setRisk !== undefined && (n.risk || 0) < Number(rule.setRisk)) {
              findings.push({ rule: rule.name, nodeId: n.id, detail: `${n.label}: riesgo → ${rule.setRisk}%` });
              if (!dryRun) n.risk = Number(rule.setRisk);
            }
            if (rule.setTlp && n.tlp !== rule.setTlp) {
              findings.push({ rule: rule.name, nodeId: n.id, detail: `${n.label}: TLP → ${rule.setTlp}` });
              if (!dryRun) n.tlp = rule.setTlp;
            }
            if (rule.markSensitive && !n.sensitive) {
              findings.push({ rule: rule.name, nodeId: n.id, detail: `${n.label}: marcado sensible` });
              if (!dryRun) n.sensitive = true;
            }
          }
        });
      }
    });

    if (!dryRun && findings.length) {
      recordAudit(graph, 'Playbooks aplicados', `${findings.length} ajuste(s) ejecutado(s)`);
      store.scheduleSave();
      store.emit('graph');
    }
    return findings;
  }

  async function runOnlineChainForNode(store, node) {
    const OsintOnline = window.Grafos.OsintOnline;
    if (!OsintOnline || !node) throw new Error('Módulo OsintOnline no disponible.');
    const actions = OsintOnline.getActionsForNode(node);
    if (!actions.length) throw new Error('Este tipo de nodo no tiene acciones online encadenables.');

    // Run up to first 3 passive actions for the node
    const passiveActions = actions.filter(a => a.badge !== 'Activo').slice(0, 3);
    let totalNodes = 0;
    let totalEdges = 0;
    const executed = [];

    for (const act of passiveActions) {
      const res = await OsintOnline.runAction(node, act.id, { forceRefresh: false });
      const selectedIds = new Set((res.items || []).filter(i => i.selected).map(i => i.id));
      const stats = OsintOnline.materializeResults(store, node, res, selectedIds);
      totalNodes += stats.nodesCreated;
      totalEdges += stats.edgesCreated;
      executed.push(act.label);
    }
    recordAudit(store.graph, 'Playbook Online encadenado', `${node.label}: ${executed.join(', ')} (+${totalNodes} nodos)`);
    store.scheduleSave();
    store.emit('graph');
    return { executed, totalNodes, totalEdges };
  }

  // --------------------------------------------------------------------------
  // 6. REVERSIBLE PSEUDONYMIZATION & WEB CRYPTO AES-GCM ENCRYPTION
  // --------------------------------------------------------------------------
  function aliasPrefixForType(type) {
    if (type === 'person' || type === 'vip_admin' || type === 'suspect' || type === 'alias') return 'SUJETO';
    if (type === 'ipv4' || type === 'server' || type === 'vpn_tor') return 'IP';
    if (type === 'domain' || type === 'subdomain' || type === 'website' || type === 'phishing') return 'DOMINIO';
    if (type === 'email') return 'CORREO';
    if (type === 'phone_num') return 'TEL';
    if (type === 'crypto_wallet') return 'WALLET';
    if (String(type || '').startsWith('social_')) return 'CUENTA';
    return 'ENTIDAD';
  }

  function buildPseudonymizedGraph(graph) {
    const clone = window.Grafos.deepClone(graph);
    const counters = {};
    const keyMap = [];
    const replacements = [];

    (clone.nodes || []).forEach(n => {
      const shouldMask = n.sensitive || n.tlp === 'RED' || n.tlp === 'AMBER';
      if (!shouldMask) return;
      const prefix = aliasPrefixForType(n.type);
      counters[prefix] = (counters[prefix] || 0) + 1;
      const alias = `${prefix}_${String(counters[prefix]).padStart(2, '0')}`;
      const origLabel = n.label;
      if (origLabel) replacements.push([origLabel, alias]);
      if (n.subtitle && n.subtitle.length >= 4) replacements.push([n.subtitle, '[DATO_PSEUDONIMIZADO]']);
      keyMap.push({
        alias,
        nodeId: n.id,
        type: n.type,
        originalLabel: origLabel,
        originalSubtitle: n.subtitle || '',
        tlp: n.tlp || 'CLEAR'
      });
      n.label = alias;
      n.subtitle = n.tlp ? `TLP:${n.tlp} · Pseudonimizado` : 'Pseudonimizado';
      n.properties = (n.properties || []).map(p => ({ key: p.key, value: `[${alias}_PROP]` }));
      n.socialData = null;
      n.cryptoData = null;
      n.osintMeta = null;
      n.screenshotData = '';
      n.evidences = [];
      n.attachments = [];
      n.fileData = null;
      n.notes = n.notes ? `[Nota pseudonimizada perteneciente a ${alias}]` : '';
    });

    // Replace literal occurrences inside edge labels & sticky notes
    replacements.sort((a, b) => b[0].length - a[0].length);
    const scrub = (txt) => {
      let out = String(txt || '');
      replacements.forEach(([orig, al]) => {
        if (orig && orig.length >= 3) out = out.split(orig).join(al);
      });
      return out;
    };
    (clone.edges || []).forEach(e => {
      e.label = scrub(e.label);
      e.notes = scrub(e.notes);
    });
    (clone.notes || []).forEach(nt => {
      nt.title = scrub(nt.title);
      nt.text = scrub(nt.text);
    });

    clone.projectTitle = `${clone.projectTitle || 'Investigación'} [PSEUDONIMIZADO]`;
    return { cleanGraph: clone, keyMap };
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveAesKey(password, salt, usages) {
    const enc = new TextEncoder();
    const keyMat = await window.crypto.subtle.importKey(
      'raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
      keyMat,
      { name: 'AES-GCM', length: 256 },
      false,
      usages
    );
  }

  async function encryptJsonPayload(obj, password) {
    if (!window.crypto?.subtle) throw new Error('Web Crypto API no disponible en este contexto.');
    if (!password || password.length < 4) throw new Error('Usa una contraseña de al menos 4 caracteres.');
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt, ['encrypt']);
    const plaintext = new TextEncoder().encode(JSON.stringify(obj));
    const cipherBuf = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
    return JSON.stringify({
      format: 'grafos-encrypted-v1',
      kdf: 'PBKDF2-SHA256-150000',
      cipher: 'AES-256-GCM',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
      createdAt: new Date().toISOString()
    }, null, 2);
  }

  async function decryptJsonPayload(rawStr, password) {
    if (!window.crypto?.subtle) throw new Error('Web Crypto API no disponible en este contexto.');
    const env = typeof rawStr === 'string' ? JSON.parse(rawStr) : rawStr;
    if (env?.format !== 'grafos-encrypted-v1') throw new Error('El archivo no es un contenedor cifrado de Grafos.');
    const salt = base64ToBytes(env.salt);
    const iv = base64ToBytes(env.iv);
    const data = base64ToBytes(env.ciphertext);
    const key = await deriveAesKey(password, salt, ['decrypt']);
    try {
      const plainBuf = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
      return JSON.parse(new TextDecoder().decode(plainBuf));
    } catch {
      throw new Error('Contraseña incorrecta o archivo dañado.');
    }
  }

  window.Grafos.Intel = {
    getAdmiraltyWeight,
    recordAudit,
    analyzeGraphStructure,
    analyzeTemporalFingerprint,
    ensureAch,
    evaluateAchMatrix,
    diffGraphs,
    ensurePlaybooks,
    runLocalPlaybooks,
    runOnlineChainForNode,
    buildPseudonymizedGraph,
    encryptJsonPayload,
    decryptJsonPayload
  };
})();
