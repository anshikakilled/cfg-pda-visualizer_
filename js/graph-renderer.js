

/**
 * graph-renderer.js
 * Renders PDA graphs in SVG with:
 * - Curved bidirectional edges (no label overlap)
 * - Self-loops above nodes
 * - Edge labels ALWAYS VISIBLE with solid background boxes
 * - Labels come forward (z-order) and highlight on hover
 * - Arrow markers (per-SVG so both tabs work)
 * - Full pan/zoom: mouse wheel, drag, 8-direction buttons
 * - Node dragging
 */

window.GraphRenderer = (function () {

  const NODE_R = 30;

  function render(svgId, rootId, states, transitions, viewportId) {
    const svg  = document.getElementById(svgId);
    const root = document.getElementById(rootId);
    const vp   = document.getElementById(viewportId);
    if (!svg || !root || !vp) return;

    root.innerHTML = '';

    const W = vp.clientWidth  || 800;
    const H = vp.clientHeight || 600;

    const isMain        = svgId === 'pda-svg';
    const markerId      = isMain ? 'arrow'       : 'arrow2';
    const markerSelfId  = isMain ? 'arrow-self'  : 'arrow2-self';
    const markerStartId = isMain ? 'arrow-start' : 'arrow2-start';
    const markerHlId    = isMain ? 'arrow-hl'    : 'arrow2-hl';

    ensureHighlightMarker(svg, isMain);

    const positions  = computeLayout(states, W, H);
    const edgeGroups = groupEdges(transitions);

    // Layer 1: edges (drawn first, under nodes)
    const edgeLayer = svgEl('g');
    edgeLayer.setAttribute('class', 'edge-layer');
    root.appendChild(edgeLayer);

    // Layer 2: labels (drawn on top of edges, under nodes)
    const labelLayer = svgEl('g');
    labelLayer.setAttribute('class', 'label-layer');
    root.appendChild(labelLayer);

    // Layer 3: nodes (top)
    const nodeLayer = svgEl('g');
    nodeLayer.setAttribute('class', 'node-layer');
    root.appendChild(nodeLayer);

    // Draw edges
    for (const [key, group] of edgeGroups) {
      const [fromId, toId] = key.split('||');
      if (!positions[fromId] || !positions[toId]) continue;

      if (fromId === toId) {
        drawSelfLoop(edgeLayer, labelLayer, positions[fromId], group, markerSelfId, markerHlId, key);
      } else {
        const reverseKey = toId + '||' + fromId;
        const isBidir    = edgeGroups.has(reverseKey);
        drawEdge(edgeLayer, labelLayer, positions[fromId], positions[toId], group, isBidir, markerId, markerHlId, key);
      }
    }

    // Start arrow
    const startState = states.find(s => s.isStart);
    if (startState && positions[startState.id]) {
      const pos = positions[startState.id];
      const g   = svgEl('g');
      g.appendChild(svgEl('line', {
        x1: pos.x - NODE_R - 42, y1: pos.y,
        x2: pos.x - NODE_R - 3,  y2: pos.y,
        stroke: 'var(--accent3)',
        'stroke-width': 2.2,
        'marker-end': `url(#${markerStartId})`
      }));
      edgeLayer.appendChild(g);
    }

    // Draw nodes on top layer
    for (const state of states) {
      if (positions[state.id]) drawNode(nodeLayer, positions[state.id], state);
    }

    setupPanZoom(vp, root, svgId);
    setTimeout(() => fitToView(root, W, H), 60);
  }

  // ──────────────────────────────────────────────
  //  ENSURE HIGHLIGHT MARKER EXISTS IN SVG DEFS
  // ──────────────────────────────────────────────

  function ensureHighlightMarker(svg, isMain) {
    const markerId = isMain ? 'arrow-hl' : 'arrow2-hl';
    if (svg.querySelector(`#${markerId}`)) return;

    let defs = svg.querySelector('defs');
    if (!defs) {
      defs = svgEl('defs');
      svg.insertBefore(defs, svg.firstChild);
    }

    const marker = svgEl('marker', {
      id: markerId,
      markerWidth: 10, markerHeight: 7,
      refX: 9, refY: 3.5,
      orient: 'auto'
    });
    const poly = svgEl('polygon', {
      points: '0 0, 10 3.5, 0 7',
      fill: '#ffffff'
    });
    marker.appendChild(poly);
    defs.appendChild(marker);
  }

  // ──────────────────────────────────────────────
  //  LAYOUT
  // ──────────────────────────────────────────────

  function computeLayout(states, W, H) {
    const pos = {};
    const n   = states.length;
    if (n === 0) return pos;

    if (n === 1) {
      pos[states[0].id] = { x: W / 2, y: H / 2 };
    } else if (n === 3) {
      const cx = W / 2, cy = H / 2;
      const spread = Math.min(W, H) * 0.28;
      pos[states[0].id] = { x: cx,                y: cy - spread };
      pos[states[1].id] = { x: cx + spread * 1.1,  y: cy + spread * 0.6 };
      pos[states[2].id] = { x: cx - spread * 1.1,  y: cy + spread * 0.6 };
    } else if (n <= 7) {
      const cx = W / 2, cy = H / 2;
      const r  = Math.min(W, H) * 0.33;
      states.forEach((s, i) => {
        const a = (2 * Math.PI * i / n) - Math.PI / 2;
        pos[s.id] = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
      });
    } else {
      const cols = Math.ceil(Math.sqrt(n));
      const xg   = W / (cols + 1);
      const yg   = H / (Math.ceil(n / cols) + 1);
      states.forEach((s, i) => {
        pos[s.id] = {
          x: xg * (i % cols + 1),
          y: yg * (Math.floor(i / cols) + 1)
        };
      });
    }
    return pos;
  }

  // ──────────────────────────────────────────────
  //  GROUP EDGES
  // ──────────────────────────────────────────────

  function groupEdges(transitions) {
    const map = new Map();
    for (const t of transitions) {
      const key = t.from + '||' + t.to;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    }
    return map;
  }

  // ──────────────────────────────────────────────
  //  DRAW EDGE
  // ──────────────────────────────────────────────

  function drawEdge(edgeLayer, labelLayer, p1, p2, transitions, bidirectional, markerId, markerHlId, key) {
    const labelStr = buildLabel(transitions);
    const dx  = p2.x - p1.x, dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;

    const ux = dx / len, uy = dy / len;
    const nx = -uy,      ny = ux;

    const bend  = bidirectional ? 58 : 0;
    const midX  = (p1.x + p2.x) / 2 + nx * bend;
    const midY  = (p1.y + p2.y) / 2 + ny * bend;
    const sx    = p1.x + ux * NODE_R;
    const sy    = p1.y + uy * NODE_R;
    const ex    = p2.x - ux * (NODE_R + 2);
    const ey    = p2.y - uy * (NODE_R + 2);

    const d = bend === 0
      ? `M ${sx} ${sy} L ${ex} ${ey}`
      : `M ${sx} ${sy} Q ${midX} ${midY} ${ex} ${ey}`;

    const lx = bend === 0 ? (sx + ex) / 2 : midX;
    const ly = bend === 0 ? (sy + ey) / 2 : midY;

    // Edge path group (in edge layer)
    const edgeG = svgEl('g');
    edgeG.setAttribute('class', 'edge-path-group');

    const hitbox = svgEl('path', {
      d,
      fill: 'none',
      stroke: 'transparent',
      'stroke-width': 18,
      class: 'edge-hitbox'
    });
    edgeG.appendChild(hitbox);

    const path = svgEl('path', {
      d,
      fill: 'none',
      stroke: 'var(--accent)',
      'stroke-width': 1.8,
      'marker-end': `url(#${markerId})`,
      class: 'edge-line'
    });
    edgeG.appendChild(path);
    edgeLayer.appendChild(edgeG);

    // Label group (in label layer — always on top of edges)
    const labelGroup = buildLabelGroup(lx, ly, labelStr, false);
    labelGroup.setAttribute('class', 'edge-label-group');
    labelLayer.appendChild(labelGroup);

    // Hover on edge path → highlight both edge and label
    const highlight = () => {
      path.setAttribute('stroke', '#ffffff');
      path.setAttribute('stroke-width', '2.5');
      path.setAttribute('marker-end', `url(#${markerHlId})`);
      labelGroup.classList.add('label-hovered');
      // Bring label to front within label layer
      labelLayer.appendChild(labelGroup);
    };
    const unhighlight = () => {
      path.setAttribute('stroke', 'var(--accent)');
      path.setAttribute('stroke-width', '1.8');
      path.setAttribute('marker-end', `url(#${markerId})`);
      labelGroup.classList.remove('label-hovered');
    };

    edgeG.addEventListener('mouseenter', highlight);
    edgeG.addEventListener('mouseleave', unhighlight);
    labelGroup.addEventListener('mouseenter', highlight);
    labelGroup.addEventListener('mouseleave', unhighlight);
  }

  // ──────────────────────────────────────────────
  //  DRAW SELF LOOP
  // ──────────────────────────────────────────────

  function drawSelfLoop(edgeLayer, labelLayer, pos, transitions, markerSelfId, markerHlId, key) {
    const labelStr = buildLabel(transitions);
    const lx = pos.x, ly = pos.y - NODE_R;
    const loopH = 58, loopW = 38;

    const d = `M ${lx - 10} ${ly}
               C ${lx - loopW} ${ly - loopH},
                 ${lx + loopW} ${ly - loopH},
                 ${lx + 10} ${ly}`;

    const edgeG = svgEl('g');
    edgeG.setAttribute('class', 'edge-path-group edge-self');

    const hitbox = svgEl('path', {
      d,
      fill: 'none',
      stroke: 'transparent',
      'stroke-width': 18,
      class: 'edge-hitbox'
    });
    edgeG.appendChild(hitbox);

    const path = svgEl('path', {
      d,
      fill: 'none',
      stroke: 'var(--accent-alt)',
      'stroke-width': 1.8,
      'marker-end': `url(#${markerSelfId})`,
      class: 'edge-line'
    });
    edgeG.appendChild(path);
    edgeLayer.appendChild(edgeG);

    // Label above loop — always visible
    const labelGroup = buildLabelGroup(lx, ly - loopH - 14, labelStr, true);
    labelGroup.setAttribute('class', 'edge-label-group');
    labelLayer.appendChild(labelGroup);

    const highlight = () => {
      path.setAttribute('stroke', '#ffffff');
      path.setAttribute('stroke-width', '2.5');
      path.setAttribute('marker-end', `url(#${markerHlId})`);
      labelGroup.classList.add('label-hovered');
      labelLayer.appendChild(labelGroup);
    };
    const unhighlight = () => {
      path.setAttribute('stroke', 'var(--accent-alt)');
      path.setAttribute('stroke-width', '1.8');
      path.setAttribute('marker-end', `url(#${markerSelfId})`);
      labelGroup.classList.remove('label-hovered');
    };

    edgeG.addEventListener('mouseenter', highlight);
    edgeG.addEventListener('mouseleave', unhighlight);
    labelGroup.addEventListener('mouseenter', highlight);
    labelGroup.addEventListener('mouseleave', unhighlight);
  }

  // ──────────────────────────────────────────────
  //  BUILD LABEL TEXT
  // ──────────────────────────────────────────────

  function buildLabel(transitions) {
    return transitions.map(t =>
      `${t.input || 'ε'}, ${t.stackTop || 'ε'} / ${t.push || 'ε'}`
    ).join('\n');
  }

  // ──────────────────────────────────────────────
  //  BUILD LABEL SVG GROUP
  //  Always visible; highlights on hover via CSS class
  // ──────────────────────────────────────────────

  function buildLabelGroup(cx, cy, text, isSelf) {
    const g = svgEl('g');
    g.style.cursor = 'default';

    const lines  = text.split('\n');
    const lineH  = 16;
    const padX   = 10;
    const padY   = 6;
    const maxLen = Math.max(...lines.map(l => l.length));
    const boxW   = maxLen * 7 + padX * 2;
    const boxH   = lines.length * lineH + padY * 2;

    // Shadow
    const shadow = svgEl('rect', {
      x: cx - boxW / 2 - 2,
      y: cy - boxH / 2 - 2,
      width:  boxW + 4,
      height: boxH + 4,
      rx: 7, ry: 7,
      fill: 'rgba(0,0,0,0.45)',
      class: 'label-shadow'
    });
    g.appendChild(shadow);

    // Background box
    const bg = svgEl('rect', {
      x: cx - boxW / 2,
      y: cy - boxH / 2,
      width:  boxW,
      height: boxH,
      rx: 5, ry: 5,
      fill: '#0f1520',
      stroke: 'var(--accent)',
      'stroke-width': 1.2,
      class: 'label-bg'
    });
    g.appendChild(bg);

    // Text lines
    lines.forEach((line, i) => {
      const txt = svgEl('text', {
        x: cx,
        y: cy - boxH / 2 + padY + (i + 0.82) * lineH,
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
        'font-family': "'JetBrains Mono', monospace",
        'font-size': '11',
        fill: 'var(--accent)',
        'font-weight': '500',
        class: 'label-text'
      });
      txt.textContent = line;
      g.appendChild(txt);
    });

    return g;
  }

  // ──────────────────────────────────────────────
  //  DRAW NODE
  // ──────────────────────────────────────────────

  function drawNode(nodeLayer, pos, state) {
    const g = svgEl('g');
    g.setAttribute('class', 'state-node');
    g.style.cursor = 'default';

    if (state.isAccept) {
      g.appendChild(svgEl('circle', {
        cx: pos.x, cy: pos.y, r: NODE_R + 6,
        fill: 'none',
        stroke: 'var(--node-accept)',
        'stroke-width': 1.5,
        'stroke-dasharray': '4 3',
        opacity: 0.55
      }));
    }

    const cls = [
      'state-circle',
      state.isAccept ? 'accept'      : '',
      state.isStart  ? 'start-state' : ''
    ].filter(Boolean).join(' ');

    g.appendChild(svgEl('circle', {
      cx: pos.x, cy: pos.y, r: NODE_R, class: cls
    }));

    const label = svgEl('text', {
      x: pos.x, y: pos.y,
      class: 'state-label',
      'text-anchor': 'middle',
      'dominant-baseline': 'central'
    });
    label.textContent = state.id;
    g.appendChild(label);

    nodeLayer.appendChild(g);
  }

  // ──────────────────────────────────────────────
  //  PAN + ZOOM
  // ──────────────────────────────────────────────

  function setupPanZoom(vp, root, svgId) {
    let scale = 1, tx = 0, ty = 0;
    let panning = false, panStart = { x: 0, y: 0 };

    function apply() {
      root.setAttribute('transform',
        `translate(${tx},${ty}) scale(${scale})`);
    }

    vp.addEventListener('wheel', e => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const mx   = e.clientX - rect.left;
      const my   = e.clientY - rect.top;
      const f    = e.deltaY > 0 ? 0.9 : 1.1;
      const ns   = Math.max(0.15, Math.min(5, scale * f));
      tx    = mx - (mx - tx) * (ns / scale);
      ty    = my - (my - ty) * (ns / scale);
      scale = ns;
      apply();
    }, { passive: false });

    vp.addEventListener('mousedown', e => {
      if (e.target.closest('.state-node') ||
          e.target.closest('.edge-path-group') ||
          e.target.closest('.edge-label-group')) return;
      panning = true;
      panStart = { x: e.clientX - tx, y: e.clientY - ty };
      vp.style.cursor = 'grabbing';
    });
    document.addEventListener('mousemove', e => {
      if (!panning) return;
      tx = e.clientX - panStart.x;
      ty = e.clientY - panStart.y;
      apply();
    });
    document.addEventListener('mouseup', () => {
      if (panning) { panning = false; vp.style.cursor = ''; }
    });

    const p = svgId === 'pda-svg' ? '' : 'p2c-';
    const step = 50;

    bind(p + 'zoom-in',    () => { scale = Math.min(5, scale * 1.25); apply(); });
    bind(p + 'zoom-out',   () => { scale = Math.max(0.15, scale / 1.25); apply(); });
    bind(p + 'zoom-fit',   () => fitToView(root, vp.clientWidth, vp.clientHeight));
    bind(p + 'zoom-up',    () => { ty -= step; apply(); });
    bind(p + 'zoom-down',  () => { ty += step; apply(); });
    bind(p + 'zoom-left',  () => { tx -= step; apply(); });
    bind(p + 'zoom-right', () => { tx += step; apply(); });

    root._pz = {
      get scale() { return scale; }, set scale(v) { scale = v; },
      get tx()    { return tx;    }, set tx(v)    { tx = v;    },
      get ty()    { return ty;    }, set ty(v)    { ty = v;    },
      apply
    };
  }

  function bind(id, fn) {
    const el = document.getElementById(id);
    if (el) el.onclick = fn;
  }

  function fitToView(root, W, H) {
    const pz = root._pz;
    if (!pz) return;
    let bbox;
    try { bbox = root.getBBox(); } catch(e) { return; }
    if (!bbox || bbox.width === 0) return;
    const pad = 80;
    pz.scale = Math.min(
      (W - pad * 2) / bbox.width,
      (H - pad * 2) / bbox.height,
      1.8
    );
    pz.tx = pad - bbox.x * pz.scale +
            ((W - pad * 2) - bbox.width  * pz.scale) / 2;
    pz.ty = pad - bbox.y * pz.scale +
            ((H - pad * 2) - bbox.height * pz.scale) / 2;
    pz.apply();
  }

  // ──────────────────────────────────────────────
  //  SVG HELPER
  // ──────────────────────────────────────────────

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs))
      el.setAttribute(k, String(v));
    return el;
  }

  return { render };

})();