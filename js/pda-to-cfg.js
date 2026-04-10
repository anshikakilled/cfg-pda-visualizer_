/**
 * pda-to-cfg.js
 * Standard construction: PDA (accepting by empty stack) → CFG
 * Output includes formal 4-tuple: G = (V, T, P, S)
 */

/**
 * pda-to-cfg.js
 * Theorem 7.4 — Mishra & Chandrasekaran
 * PDA (accepting by empty stack) → CFG
 *
 * Key points:
 * 1. Variables are triples [q, Z, q']
 * 2. ε-stackTop transitions are expanded for every stack symbol
 * 3. Auto-converts PDA to standard form before applying theorem
 * 4. Filters unproductive and unreachable rules after generation
 */

window.PDAtoCFG = (function () {

  const EPSILON = 'ε';

  // ─────────────────────────────────────────
  //  PARSE TRANSITIONS
  // ─────────────────────────────────────────

  function parseTransitions(text) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const result = [];

    for (const line of lines) {
      const sep = line.includes('→') ? '→' : '->';
      const halves = line.split(sep);
      if (halves.length !== 2) {
        return { error: `Bad transition: "${line}". Use format: p,a,A → q,BC` };
      }

      const left  = halves[0].trim().split(',').map(s => s.trim());
      const right = halves[1].trim().split(',').map(s => s.trim());

      if (left.length !== 3) {
        return { error: `Left side of "${line}" needs exactly 3 parts: state,input,stackTop` };
      }

      const fromState = left[0];
      const inputSym  = normalise(left[1]);
      const stackTop  = normalise(left[2]);
      const toState   = right[0].trim();

      let pushSyms = [];
      if (right.length >= 2) {
        const ps = normalise(right[1]);
        if (ps !== EPSILON) {
          pushSyms = ps.split('').filter(c => c !== ' ');
        }
      }

      result.push({
        from:     fromState,
        input:    inputSym,
        stackTop: stackTop,
        to:       toState,
        push:     pushSyms
      });
    }

    return { transitions: result, error: null };
  }

  function normalise(s) {
    const t = (s || '').trim();
    if (t === 'epsilon' || t === 'eps' || t === 'lambda' || t === '') return EPSILON;
    return t;
  }

  // ─────────────────────────────────────────
  //  COLLECT STACK ALPHABET Γ
  //  from all stackTop and push symbols used
  // ─────────────────────────────────────────

  function collectStackAlphabet(transitions) {
    const gamma = new Set();
    for (const t of transitions) {
      if (t.stackTop !== EPSILON) gamma.add(t.stackTop);
      for (const s of t.push) gamma.add(s);
    }
    return [...gamma];
  }

  // ─────────────────────────────────────────
  //  FIND Z0 — initial stack symbol
  //  It is what gets pushed first from the
  //  start state (bottom of initial push)
  // ─────────────────────────────────────────

  function findZ0(transitions, startState) {
    for (const t of transitions) {
      if (t.from === startState && t.push.length > 0) {
        return t.push[t.push.length - 1];
      }
    }
    for (const t of transitions) {
      if (t.stackTop !== EPSILON) return t.stackTop;
    }
    return 'Z';
  }

  // ─────────────────────────────────────────
  //  AUTO-CONVERT TO STANDARD FORM
  //
  //  Transitions with ε stackTop are expanded
  //  into one transition per stack symbol in Γ.
  //  e.g. q1,a,ε → q1,A with Γ={A,Z} becomes:
  //    q1,a,A → q1,AA   (pop A, push AA — net push A on top)
  //    q1,a,Z → q1,AZ   (pop Z, push AZ — net push A on top)
  // ─────────────────────────────────────────

  function expandEpsilonStackTops(transitions, gamma) {
    const expanded = [];

    for (const t of transitions) {
      if (t.stackTop !== EPSILON) {
        // Already has a real stack symbol — keep as is
        expanded.push(t);
      } else {
        // ε stackTop — expand for every symbol in Γ
        if (gamma.length === 0) {
          // No stack symbols known yet — keep original
          expanded.push(t);
        } else {
          for (const sym of gamma) {
            // The push becomes: original push symbols + sym (to preserve stack)
            // e.g. push=[A], sym=Z → pushNew=[A,Z]
            // e.g. push=[], sym=Z  → pushNew=[Z]   (just restore)
            // e.g. push=[], sym=A  → pushNew=[A]
            const pushNew = t.push.length === 0
              ? [sym]           // was popping ε — now restore sym
              : [...t.push, sym]; // push original symbols then restore sym below

            expanded.push({
              from:     t.from,
              input:    t.input,
              stackTop: sym,
              to:       t.to,
              push:     pushNew
            });
          }
        }
      }
    }

    return expanded;
  }

  // ─────────────────────────────────────────
  //  STATE SEQUENCE GENERATOR
  // ─────────────────────────────────────────

  function generateStateSeqs(states, n, callback) {
    if (n === 0) { callback([]); return; }
    function recurse(current) {
      if (current.length === n) { callback([...current]); return; }
      for (const s of states) { current.push(s); recurse(current); current.pop(); }
    }
    recurse([]);
  }

  // ─────────────────────────────────────────
  //  REACHABILITY FILTER
  // ─────────────────────────────────────────

  function filterReachable(rules) {
    const rhsMap = new Map();
    for (const r of rules) {
      if (!rhsMap.has(r.lhs)) rhsMap.set(r.lhs, []);
      rhsMap.get(r.lhs).push(r.rhs);
    }

    const reachable = new Set(['S']);
    const queue = ['S'];

    while (queue.length > 0) {
      const current = queue.shift();
      const rhsList = rhsMap.get(current) || [];
      for (const rhs of rhsList) {
        const matches = rhs.match(/\[[^\]]+\]/g) || [];
        for (const m of matches) {
          if (!reachable.has(m)) {
            reachable.add(m);
            queue.push(m);
          }
        }
      }
    }

    return rules.filter(r => reachable.has(r.lhs));
  }

  // ─────────────────────────────────────────
  //  PRODUCTIVITY FILTER
  // ─────────────────────────────────────────

  function filterProductive(rules) {
    const productive = new Set();

    // First pass — directly productive (RHS has no variables)
    for (const r of rules) {
      const vars = r.rhs.match(/\[[^\]]+\]/g) || [];
      if (vars.length === 0) productive.add(r.lhs);
    }

    // Iterative expansion
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of rules) {
        if (productive.has(r.lhs)) continue;
        const vars = r.rhs.match(/\[[^\]]+\]/g) || [];
        if (vars.every(v => productive.has(v))) {
          productive.add(r.lhs);
          changed = true;
        }
      }
    }

    return rules.filter(r => {
      if (!productive.has(r.lhs)) return false;
      const vars = r.rhs.match(/\[[^\]]+\]/g) || [];
      return vars.every(v => productive.has(v));
    });
  }

  // ─────────────────────────────────────────
  //  MAIN CONVERSION  — Theorem 7.4
  // ─────────────────────────────────────────

  function convert(statesStr, startState, acceptStatesStr, transText) {
    const states = statesStr.split(',').map(s => s.trim()).filter(Boolean);

    if (states.length === 0) return { error: 'No states defined.' };
    if (!states.includes(startState)) {
      return { error: `Start state "${startState}" not found in states list.` };
    }

    const parsed = parseTransitions(transText);
    if (parsed.error) return { error: parsed.error };

    // Step 1 — collect stack alphabet from raw transitions
    const gamma = collectStackAlphabet(parsed.transitions);

    // Step 2 — find Z0 before expansion
    const Z0 = findZ0(parsed.transitions, startState);

    // Step 3 — auto-convert: expand ε-stackTop transitions
    const transitions = expandEpsilonStackTops(parsed.transitions, gamma);

    const Var = (p, A, q) => `[${p},${A},${q}]`;
    const rules = [];

    // ── R1: Start productions ──
    // S → [q0, Z0, q]  for every state q ∈ Q
    for (const q of states) {
      rules.push({
        lhs: 'S',
        rhs: Var(startState, Z0, q),
        reason: `R1: S → [${startState},${Z0},${q}]`
      });
    }

    // ── R2 and R3 ──
    for (const t of transitions) {
      const { from: p, input: a, stackTop: Z, to: q1, push: Zlist } = t;

      // Skip if stackTop is still ε after expansion (edge case)
      if (Z === EPSILON) continue;

      const m = Zlist.length;
      const aStr = a === EPSILON ? EPSILON : a;

      if (m === 0) {
        // ── R2: Move ERASES a symbol ──
        // (q', Λ) ∈ δ(q, a, Z)
        // Rule: [q, Z, q'] → a
        rules.push({
          lhs: Var(p, Z, q1),
          rhs: aStr,
          reason: `R2: δ(${p},${aStr},${Z}) erases → [${p},${Z},${q1}] → ${aStr}`
        });

      } else {
        // ── R3: Move does NOT erase ──
        // (q1, Z1Z2...Zm) ∈ δ(q, a, Z)
        // Rule: [q,Z,q'] → a[q1,Z1,q2][q2,Z2,q3]...[qm,Zm,q']
        // for all combinations of intermediate states q2...qm and final state q'

        if (m === 1) {
          // Simple case — one symbol pushed
          for (const qFinal of states) {
            const rhs = (a === EPSILON ? '' : a) + Var(q1, Zlist[0], qFinal);
            rules.push({
              lhs: Var(p, Z, qFinal),
              rhs,
              reason: `R3: δ(${p},${aStr},${Z})→(${q1},${Zlist[0]}) → [${p},${Z},${qFinal}] → ${aStr}[${q1},${Zlist[0]},${qFinal}]`
            });
          }

        } else {
          // Multiple symbols pushed — generate all state combinations
          generateStateSeqs(states, m - 1, (intermediates) => {
            for (const qFinal of states) {
              // Full state sequence: q1, r1, r2, ..., rm-1, qFinal
              const stateSeq = [q1, ...intermediates, qFinal];
              let rhs = a === EPSILON ? '' : a;
              for (let i = 0; i < m; i++) {
                rhs += Var(stateSeq[i], Zlist[i], stateSeq[i + 1]);
              }
              rules.push({
                lhs: Var(p, Z, qFinal),
                rhs: rhs || EPSILON,
                reason: `R3: δ(${p},${aStr},${Z})→(${q1},${Zlist.join('')})`
              });
            }
          });
        }
      }
    }

    // ── Deduplicate ──
    const seen = new Set();
    const unique = rules.filter(r => {
      const k = r.lhs + '→' + r.rhs;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    // ── Remove self-references ──
    const noSelf = unique.filter(r => r.lhs !== r.rhs);

    // ── Remove unproductive ──
    const productive = filterProductive(noSelf);

    // ── Remove unreachable ──
    const reachable = filterReachable(productive);

    // ── Collect variables ──
    const variables = [...new Set(reachable.map(r => r.lhs))];

    // ── Collect terminals from actual input symbols ──
    const terminals = new Set();
    for (const t of transitions) {
      if (t.input !== EPSILON && t.input !== '') {
        terminals.add(t.input);
      }
    }

    return {
      rules:       reachable,
      variables,
      terminals:   [...terminals],
      startSymbol: 'S',
      Z0,
      gamma,
      error:       null
    };
  }

  // ─────────────────────────────────────────
  //  PARSE PDA FOR GRAPH
  // ─────────────────────────────────────────

  function parsePDAForGraph(statesStr, startState, acceptStatesStr, transText) {
    const states       = statesStr.split(',').map(s => s.trim()).filter(Boolean);
    const acceptStates = acceptStatesStr.split(',').map(s => s.trim()).filter(Boolean);

    const parsed = parseTransitions(transText);
    if (parsed.error) return { error: parsed.error };

    const stateObjs = states.map(id => ({
      id,
      isStart:  id === startState,
      isAccept: acceptStates.includes(id)
    }));

    const transObjs = parsed.transitions.map(t => ({
      from:     t.from,
      to:       t.to,
      input:    t.input,
      stackTop: t.stackTop,
      push:     t.push.length === 0 ? EPSILON : t.push.join('')
    }));

    return { states: stateObjs, transitions: transObjs };
  }

  return { convert, parsePDAForGraph, EPSILON };

})();




