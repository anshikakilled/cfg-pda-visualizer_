/**
 * cfg-to-pda.js
 * Standard construction: CFG → PDA (accepts by empty stack).
 *
 * States: q0 (start), q1 (loop), q2 (accept)
 * Construction:
 *  1. (q0, ε, ε) → (q1, S Z0)      push start symbol + bottom marker
 *  2. (q1, ε, A) → (q1, α)          for each production A → α
 *  3. (q1, a, a) → (q1, ε)          for each terminal a (match & pop)
 *  4. (q1, ε, Z0) → (q2, ε)         accept when stack empty
 */

window.CFGtoPDA = (function () {

  const EPSILON = 'ε';
  const BOTTOM  = 'Z₀';

  function convert(cfg) {
    const { variables, terminals, productions, startSymbol } = cfg;
    const transitions = [];
    const steps = [];

    steps.push({
      n: 1,
      text: `Create three states: <code>q₀</code> (start), <code>q₁</code> (loop), <code>q₂</code> (accept).`
    });

    transitions.push({
      from: 'q₀', input: EPSILON, stackTop: EPSILON,
      to: 'q₁', push: startSymbol + ' ' + BOTTOM,
      rule: 'Initialize stack'
    });
    steps.push({
      n: 2,
      text: `Push start symbol and bottom marker: <code>(q₀, ε, ε) → (q₁, ${startSymbol} ${BOTTOM})</code>`
    });

    steps.push({
      n: 3,
      text: `For each production <code>A → α</code>, add <code>(q₁, ε, A) → (q₁, α)</code>:`
    });

    for (const { lhs, rhs } of productions) {
      let pushStr;
      if (rhs === EPSILON) {
        pushStr = EPSILON;
      } else {
        const syms = splitRHS(rhs, variables);
        pushStr = syms.join(' ');
      }
      transitions.push({
        from: 'q₁', input: EPSILON, stackTop: lhs,
        to: 'q₁', push: pushStr,
        rule: `${lhs} → ${rhs}`
      });
      steps.push({
        n: null,
        text: `&nbsp;&nbsp;&nbsp;Production <code>${lhs} → ${rhs}</code>: add <code>(q₁, ε, ${lhs}) → (q₁, ${pushStr})</code>`
      });
    }

    steps.push({
      n: 4,
      text: `For each terminal <code>a</code>, add <code>(q₁, a, a) → (q₁, ε)</code>:`
    });

    for (const t of terminals) {
      transitions.push({
        from: 'q₁', input: t, stackTop: t,
        to: 'q₁', push: EPSILON,
        rule: `match terminal '${t}'`
      });
      steps.push({
        n: null,
        text: `&nbsp;&nbsp;&nbsp;Terminal <code>${t}</code>: add <code>(q₁, ${t}, ${t}) → (q₁, ε)</code>`
      });
    }

    transitions.push({
      from: 'q₁', input: EPSILON, stackTop: BOTTOM,
      to: 'q₂', push: EPSILON,
      rule: 'accept (empty stack)'
    });
    steps.push({
      n: 5,
      text: `Accept when bottom marker reached: <code>(q₁, ε, ${BOTTOM}) → (q₂, ε)</code>`
    });

    const states = [
      { id: 'q₀', isStart: true,  isAccept: false },
      { id: 'q₁', isStart: false, isAccept: false },
      { id: 'q₂', isStart: false, isAccept: true  }
    ];

    return { states, transitions, steps };
  }

  function splitRHS(rhs, variables) {
    if (rhs === EPSILON) return [EPSILON];
    const varSet = new Set(variables);
    const syms = [];
    let i = 0;
    while (i < rhs.length) {
      if (rhs[i] === ' ') { i++; continue; }
      const sorted = [...varSet].sort((a, b) => b.length - a.length);
      let matched = false;
      for (const v of sorted) {
        if (rhs.startsWith(v, i)) {
          syms.push(v);
          i += v.length;
          matched = true;
          break;
        }
      }
      if (!matched) {
        syms.push(rhs[i]);
        i++;
      }
    }
    return syms;
  }

  return { convert, EPSILON, BOTTOM };

})();



