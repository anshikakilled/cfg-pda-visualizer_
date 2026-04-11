window.PDAtoCFG = (function () {

  var EPSILON = 'ε';

  function parseTransitions(text) {
    var lines = text.split('\n').map(function(l){ return l.trim(); }).filter(Boolean);
    var result = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var sep = line.indexOf('→') !== -1 ? '→' : '->';
      var halves = line.split(sep);
      if (halves.length !== 2) {
        return { error: 'Bad transition: "' + line + '". Use format: p,a,A → q,BC' };
      }
      var left  = halves[0].trim().split(',').map(function(s){ return s.trim(); });
      var right = halves[1].trim().split(',').map(function(s){ return s.trim(); });
      if (left.length !== 3) {
        return { error: 'Left side of "' + line + '" needs exactly 3 parts: state,input,stackTop' };
      }
      
      // FIX 1: Normalize state names to lower case for consistency
      var fromState = left[0].toLowerCase();
      var inputSym  = normalise(left[1]);
      var stackTop  = normalise(left[2]);
      var toState   = right[0].toLowerCase();
      
      var pushSyms  = [];
      if (right.length >= 2) {
        var ps = normalise(right[1]);
        if (ps !== EPSILON) {
          pushSyms = ps.split('').filter(function(c){ return c !== ' '; });
        }
      }
      result.push({ from: fromState, input: inputSym, stackTop: stackTop, to: toState, push: pushSyms });
    }
    return { transitions: result, error: null };
  }

  function normalise(s) {
    var t = (s || '').trim();
    if (t === 'epsilon' || t === 'eps' || t === 'lambda' || t === '') return EPSILON;
    return t;
  }

  function collectStackAlphabet(transitions) {
    var gamma = {};
    for (var i = 0; i < transitions.length; i++) {
      var t = transitions[i];
      if (t.stackTop !== EPSILON) gamma[t.stackTop] = true;
      for (var j = 0; j < t.push.length; j++) gamma[t.push[j]] = true;
    }
    return Object.keys(gamma);
  }

  function findZ0(transitions, startState) {
    for (var i = 0; i < transitions.length; i++) {
      var t = transitions[i];
      if (t.from === startState && t.push.length > 0) {
        return t.push[t.push.length - 1];
      }
    }
    for (var i = 0; i < transitions.length; i++) {
      if (transitions[i].stackTop !== EPSILON) return transitions[i].stackTop;
    }
    return 'Z';
  }

  function expandEpsilonStackTops(transitions, gamma) {
    var expanded = [];
    for (var i = 0; i < transitions.length; i++) {
      var t = transitions[i];
      if (t.stackTop !== EPSILON) {
        expanded.push(t);
        continue;
      }
      if (gamma.length === 0) {
        expanded.push(t);
        continue;
      }
      for (var j = 0; j < gamma.length; j++) {
        var sym = gamma[j];
        var pushNew = t.push.length === 0 ? [] : t.push.concat([sym]);
        expanded.push({ from: t.from, input: t.input, stackTop: sym, to: t.to, push: pushNew });
      }
    }
    return expanded;
  }

  function extractVars(rhs) {
    return rhs.match(/\[[^\]]+\]/g) || [];
  }

  function generateStateSeqs(states, n, callback) {
    if (n === 0) { callback([]); return; }
    function recurse(current) {
      if (current.length === n) { callback(current.slice()); return; }
      for (var i = 0; i < states.length; i++) {
        current.push(states[i]);
        recurse(current);
        current.pop();
      }
    }
    recurse([]);
  }

  function filterReachable(rules) {
    var rhsMap = {};
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (!rhsMap[r.lhs]) rhsMap[r.lhs] = [];
      rhsMap[r.lhs].push(r.rhs);
    }
    var reachable = { 'S': true };
    var queue = ['S'];
    while (queue.length > 0) {
      var cur = queue.shift();
      var rhsList = rhsMap[cur] || [];
      for (var i = 0; i < rhsList.length; i++) {
        var vars = extractVars(rhsList[i]);
        for (var j = 0; j < vars.length; j++) {
          if (!reachable[vars[j]]) {
            reachable[vars[j]] = true;
            queue.push(vars[j]);
          }
        }
      }
    }
    return rules.filter(function(r){
      if (!reachable[r.lhs]) return false;
      var vars = extractVars(r.rhs);
      for (var j = 0; j < vars.length; j++) {
        if (!reachable[vars[j]]) return false;
      }
      return true;
    });
  }

  function filterProductive(rules) {
    var productive = {};
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (extractVars(r.rhs).length === 0) productive[r.lhs] = true;
    }
    var changed = true;
    while (changed) {
      changed = false;
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (productive[r.lhs]) continue;
        var vars = extractVars(r.rhs);
        var allProd = true;
        for (var j = 0; j < vars.length; j++) {
          if (!productive[vars[j]]) { allProd = false; break; }
        }
        if (allProd) { productive[r.lhs] = true; changed = true; }
      }
    }
    return rules.filter(function(r) {
      if (!productive[r.lhs]) return false;
      var vars = extractVars(r.rhs);
      for (var j = 0; j < vars.length; j++) {
        if (!productive[vars[j]]) return false;
      }
      return true;
    });
  }

  function convert(statesStr, startState, acceptStatesStr, transText) {
    // Normalize state inputs to lowercase for consistency
    var states = statesStr.split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);
    var startStateLower = startState.trim().toLowerCase();

    if (states.length === 0) return { error: 'No states defined.' };
    if (states.indexOf(startStateLower) === -1) {
      return { error: 'Start state "' + startStateLower + '" not found in states list.' };
    }

    var parsed = parseTransitions(transText);
    if (parsed.error) return { error: parsed.error };

    // Standard Triple Construction Variables: [p, A, q]
    var gamma = collectStackAlphabet(parsed.transitions);
    var Z0    = findZ0(parsed.transitions, startStateLower);
    var transitions = expandEpsilonStackTops(parsed.transitions, gamma);

    function Var(p, A, q) { return '[' + p + ',' + A + ',' + q + ']'; }
    var rules = [];

    // R1: Start Rule S -> [q0, Z0, q] for all possible final states q
    for (var i = 0; i < states.length; i++) {
      rules.push({ lhs: 'S', rhs: Var(startStateLower, Z0, states[i]) });
    }

    // Process Transitions
    for (var i = 0; i < transitions.length; i++) {
      var t = transitions[i];
      var p = t.from, a = t.input, Z = t.stackTop, q1 = t.to, Zlist = t.push;
      if (Z === EPSILON) continue;

      var aStr = a === EPSILON ? EPSILON : a;

      if (Zlist.length === 0) {
        // R2: Pop/Erase Rule [p, Z, q1] -> a
        rules.push({ lhs: Var(p, Z, q1), rhs: aStr });
      } else {
        // R3: Push Rules [p, Z, qFinal] -> a [q1, Z1, r1] [r1, Z2, r2] ... [rm-1, Zm, qFinal]
        var m = Zlist.length;
        if (m === 1) {
          for (var qi = 0; qi < states.length; qi++) {
            var qFinal = states[qi];
            var rhs = (a === EPSILON ? '' : a) + Var(q1, Zlist[0], qFinal);
            rules.push({ lhs: Var(p, Z, qFinal), rhs: rhs });
          }
        } else {
          // Handle multi-push (e.g., Z -> PZ)
          (function(p, Z, q1, Zlist, aStr, m) {
            generateStateSeqs(states, m - 1, function(intermediates) {
              for (var qi = 0; qi < states.length; qi++) {
                var qFinal = states[qi];
                var stateSeq = [q1].concat(intermediates).concat([qFinal]);
                var rhs = aStr === EPSILON ? '' : aStr;
                for (var k = 0; k < m; k++) {
                  rhs += Var(stateSeq[k], Zlist[k], stateSeq[k + 1]);
                }
                rules.push({ lhs: Var(p, Z, qFinal), rhs: rhs || EPSILON });
              }
            });
          }(p, Z, q1, Zlist, aStr, m));
        }
      }
    }

    // --- ENHANCED FILTERING ---
    var unique = rules.filter(function(r, idx, self) {
      return idx === self.findIndex(function(t) { return t.lhs === r.lhs && t.rhs === r.rhs; });
    });

    // Remove unproductive rules BEFORE unreachable rules to minimize noise
    var productive = filterProductive(unique);
    var reachable = filterReachable(productive);

    var varSet = {};
    for (var i = 0; i < reachable.length; i++) varSet[reachable[i].lhs] = true;
    
    var variables = Object.keys(varSet).sort(function(a, b) {
      if (a === 'S') return -1;
      return a.localeCompare(b);
    });

    return {
      rules: reachable,
      variables: variables,
      terminals: Object.keys(parsed.transitions.reduce((acc, t) => {
        if (t.input !== EPSILON) acc[t.input] = true; return acc;
      }, {})).sort(),
      startSymbol: 'S',
      Z0: Z0,
      error: null
    };
  }

 // FIX 3: Added missing closing brace for convert function

  function parsePDAForGraph(statesStr, startState, acceptStatesStr, transText) {
    var states       = statesStr.split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);
    var acceptStates = acceptStatesStr.split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean);

    var parsed = parseTransitions(transText);
    if (parsed.error) return { error: parsed.error };

    var stateObjs = states.map(function(id) {
      return { id: id, isStart: id === (startState.trim().toLowerCase()), isAccept: acceptStates.indexOf(id) !== -1 };
    });

    var transObjs = parsed.transitions.map(function(t) {
      return {
        from:     t.from,
        to:       t.to,
        input:    t.input,
        stackTop: t.stackTop,
        push:     t.push.length === 0 ? EPSILON : t.push.join('')
      };
    });

    return { states: stateObjs, transitions: transObjs };
  }

  return { convert: convert, parsePDAForGraph: parsePDAForGraph, EPSILON: EPSILON };

})(); // FIX 4: Corrected IIFE closure