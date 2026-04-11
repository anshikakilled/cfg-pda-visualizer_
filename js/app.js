/**
 * app.js
 * Main controller: tabs, CFG→PDA, PDA→CFG, symbol buttons, examples.
 */

(function () {

  // ══════════════════════════════════════════════
  //  TABS
  // ══════════════════════════════════════════════

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b =>
        b.classList.toggle('active', b.dataset.tab === t));
      document.querySelectorAll('.tab-panel').forEach(p =>
        p.classList.toggle('active', p.id === 'tab-' + t));
    });
  });

  // ══════════════════════════════════════════════
  //  SYMBOL INSERT BUTTONS
  // ══════════════════════════════════════════════

  document.querySelectorAll('.sym-btn').forEach(btn => {
    btn.addEventListener('mousedown', e => e.preventDefault());
    btn.addEventListener('click', () => {
      const sym    = btn.dataset.sym;
      const target = document.getElementById(btn.dataset.target);
      if (!target) return;
      target.focus();
      const start = target.selectionStart;
      const end   = target.selectionEnd;
      target.value = target.value.slice(0, start) + sym + target.value.slice(end);
      const newPos = start + sym.length;
      target.setSelectionRange(newPos, newPos);
    });
  });

  // ══════════════════════════════════════════════
  //  CFG → PDA
  // ══════════════════════════════════════════════

  const cfgInput     = document.getElementById('cfg-input');
  const startSym     = document.getElementById('start-symbol');
  const convertBtn   = document.getElementById('convert-btn');
  const clearBtn     = document.getElementById('clear-btn');
  const cfgError     = document.getElementById('cfg-error');
  const stepsPanel   = document.getElementById('steps-panel');
  const stepsContent = document.getElementById('steps-content');
  const tablePanel   = document.getElementById('pda-table-panel');
  const transTbody   = document.getElementById('trans-tbody');
  const graphEmpty   = document.getElementById('graph-empty');

  convertBtn.addEventListener('click', () => {
    const text  = cfgInput.value.trim();
    const start = startSym.value.trim() || 'S';
    if (!text) { showErr(cfgError, 'Please enter at least one production.'); return; }

    const cfg = CFGParser.parse(text, start);
    if (cfg.error) { showErr(cfgError, cfg.error); return; }
    hideErr(cfgError);

    const pda = CFGtoPDA.convert(cfg);

    // Render steps
    stepsContent.innerHTML = '';
    pda.steps.forEach(s => {
      const d = document.createElement('div');
      d.className = 'step-item';
      if (s.n !== null) {
        d.innerHTML = `<div class="step-num">${s.n}</div><div>${s.text}</div>`;
      } else {
        d.innerHTML = `<div style="width:22px;flex-shrink:0"></div><div>${s.text}</div>`;
        d.style.borderLeftColor = 'var(--accent-alt)';
      }
      stepsContent.appendChild(d);
    });
    stepsPanel.style.display = 'block';

    // Transition table
    transTbody.innerHTML = '';
    pda.transitions.forEach(t => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${t.from}</td><td>${t.input}</td><td>${t.stackTop}</td>
                      <td>${t.to}</td><td>${t.push}</td><td>${t.rule}</td>`;
      transTbody.appendChild(tr);
    });
    tablePanel.style.display = 'block';

    // Flip to results page FIRST, then render graph
    graphEmpty.classList.add('hidden');
    document.getElementById('cfg-page-input').classList.remove('active');
    document.getElementById('cfg-page-results').classList.add('active');
    GraphRenderer.render('pda-svg', 'svg-root', pda.states, pda.transitions, 'graph-viewport');
  });

  clearBtn.addEventListener('click', () => {
    cfgInput.value = '';
    startSym.value = 'S';
    hideErr(cfgError);
    stepsPanel.style.display = 'none';
    tablePanel.style.display = 'none';
    document.getElementById('svg-root').innerHTML = '';
    graphEmpty.classList.remove('hidden');
    document.getElementById('cfg-page-results').classList.remove('active');
    document.getElementById('cfg-page-input').classList.add('active');
  });

  document.getElementById('cfg-back-btn').addEventListener('click', () => {
    document.getElementById('cfg-page-results').classList.remove('active');
    document.getElementById('cfg-page-input').classList.add('active');
  });

  // ══════════════════════════════════════════════
  //  PDA → CFG
  // ══════════════════════════════════════════════

  const pdaStates     = document.getElementById('pda-states');
  const pdaStart      = document.getElementById('pda-start');
  const pdaAccept     = document.getElementById('pda-accept');
  const pdaTransInput = document.getElementById('pda-trans-input');
  const pdaConvertBtn = document.getElementById('pda-convert-btn');
  const pdaClearBtn   = document.getElementById('pda-clear-btn');
  const pdaError      = document.getElementById('pda-error');
  const cfgOutPanel   = document.getElementById('cfg-output-panel');
  const cfgOutput     = document.getElementById('cfg-output');
  const p2cEmpty      = document.getElementById('p2c-graph-empty');

  pdaConvertBtn.addEventListener('click', () => {
    const statesStr  = pdaStates.value.trim();
    const startState = pdaStart.value.trim();
    const acceptStr  = pdaAccept.value.trim();
    const transText  = pdaTransInput.value.trim();

    if (!statesStr || !startState || !transText) {
      showErr(pdaError, 'Please fill in states, start state, and transitions.');
      return;
    }

    const graphData = PDAtoCFG.parsePDAForGraph(statesStr, startState, acceptStr, transText);
    if (graphData.error) { showErr(pdaError, graphData.error); return; }
    hideErr(pdaError);

    const result = PDAtoCFG.convert(statesStr, startState, acceptStr, transText);
    if (result.error) { showErr(pdaError, result.error); return; }

    // Flip to results page FIRST, then render graph
    p2cEmpty.classList.add('hidden');
    document.getElementById('pda-page-input').classList.remove('active');
    document.getElementById('pda-page-results').classList.add('active');
    GraphRenderer.render(
      'p2c-svg', 'p2c-svg-root',
      graphData.states, graphData.transitions,
      'p2c-graph-viewport'
    );

    // Build CFG output
    cfgOutput.innerHTML = '';

    const tupleDiv = document.createElement('div');
    tupleDiv.className = 'cfg-tuple';
    tupleDiv.innerHTML = `
  <div class="tuple-title">G = (V, T, P, S)</div>
  <div class="tuple-row">
    <span class="tuple-label">V (Variables):</span>
    <span class="tuple-val">${esc(['S', ...result.variables.filter(v => v !== 'S')].join(', '))}</span>
  </div>
  <div class="tuple-row">
    <span class="tuple-label">T (Terminals):</span>
    <span class="tuple-val">${result.terminals.length > 0 ? esc(result.terminals.join(', ')) : 'none'}</span>
  </div>
  <div class="tuple-row">
    <span class="tuple-label">S (Start):</span>
    <span class="tuple-val">S</span>
  </div>`;
    cfgOutput.appendChild(tupleDiv);

    const divider = document.createElement('div');
    divider.className = 'cfg-divider';
    divider.textContent = 'P (Productions)';
    cfgOutput.appendChild(divider);

    // Group rules by LHS
    const grouped = new Map();
    for (const rule of result.rules) {
      if (!grouped.has(rule.lhs)) grouped.set(rule.lhs, []);
      grouped.get(rule.lhs).push(rule.rhs);
    }

    // Define the display order: Start symbol 'S' first, then others alphabetically
    const order = Array.from(grouped.keys()).sort((a, b) => {
      if (a === 'S') return -1;
      if (b === 'S') return 1;
      return a.localeCompare(b);
    });

    for (const lhs of order) {
      const div = document.createElement('div');
      div.className = 'cfg-rule';
      // Join RHS alternatives with ' | ' for cleaner display
      div.innerHTML = `<span class="cfg-lhs">${esc(lhs)}</span>
                       <span class="cfg-arrow">→</span>
                       <span class="cfg-rhs">${esc(grouped.get(lhs).join(' | '))}</span>`;
      cfgOutput.appendChild(div);
    }


    cfgOutPanel.style.display = 'block';
  });

  pdaClearBtn.addEventListener('click', () => {
    pdaStates.value = pdaStart.value = pdaAccept.value = pdaTransInput.value = '';
    hideErr(pdaError);
    cfgOutPanel.style.display = 'none';
    document.getElementById('p2c-svg-root').innerHTML = '';
    p2cEmpty.classList.remove('hidden');
    document.getElementById('pda-page-results').classList.remove('active');
    document.getElementById('pda-page-input').classList.add('active');
  });

  document.getElementById('pda-back-btn').addEventListener('click', () => {
    document.getElementById('pda-page-results').classList.remove('active');
    document.getElementById('pda-page-input').classList.add('active');
  });

  // ══════════════════════════════════════════════
  //  EXAMPLES
  // ══════════════════════════════════════════════

  document.querySelectorAll('.btn-example').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.example;
      if (Examples.pda[key]) {
        const ex = Examples.pda[key];
        pdaStates.value     = ex.states;
        pdaStart.value      = ex.start;
        pdaAccept.value     = ex.accept;
        pdaTransInput.value = ex.text;
      } else if (Examples.cfg[key]) {
        const ex = Examples.cfg[key];
        cfgInput.value = ex.text;
        startSym.value = ex.start;
      }
    });
  });

  document.querySelectorAll('.example-card').forEach(card => {
    const btn = card.querySelector('.ex-load-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const key = card.dataset.example;
      
      if (Examples.pda[key]) {
        const ex = Examples.pda[key];
        // Fill inputs
        pdaStates.value     = ex.states;
        pdaStart.value      = ex.start;
        pdaAccept.value     = ex.accept;
        pdaTransInput.value = ex.text;
        
        // Switch Tab
        document.querySelector('[data-tab="pda2cfg"]').click();
        
        // TRIGGER CONVERSION UI - This makes the rules visible
        pdaConvertBtn.click(); 
        
      } else if (Examples.cfg[key]) {
        const ex = Examples.cfg[key];
        cfgInput.value = ex.text;
        startSym.value = ex.start;
        
        document.querySelector('[data-tab="cfg2pda"]').click();
        
        // TRIGGER CONVERSION UI
        convertBtn.click();
      }
    });
  });


  // ══════════════════════════════════════════════
  //  HELPERS
  // ══════════════════════════════════════════════

  function showErr(el, msg) { el.textContent = msg; el.classList.remove('hidden'); }
  function hideErr(el)      { el.classList.add('hidden'); }
  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }


})();

