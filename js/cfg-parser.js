/**
 * cfg-parser.js
 * Parses a Context-Free Grammar from text input.
 * Supports: S → aSb | ε   or   S -> aSb | epsilon
 */

window.CFGParser = (function () {

  const EPSILON = 'ε';

  /**
   * Parse raw text into a CFG object.
   * Returns { variables, terminals, productions, startSymbol, error }
   */
  function parse(text, startSymbol) {
    const lines = text
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0);

    if (lines.length === 0) return { error: 'No productions found.' };

    const productions = [];  // { lhs: string, rhs: string[] }
    const variables = new Set();
    const lhsOrder = [];

    for (const line of lines) {
      // Support → or ->
      const sep = line.includes('→') ? '→' : '->';
      const parts = line.split(sep);
      if (parts.length !== 2) {
        return { error: `Malformed production: "${line}". Use format A → body | body` };
      }
      const lhs = parts[0].trim();
      if (!lhs || lhs.length === 0) {
        return { error: `Empty left-hand side in: "${line}"` };
      }
      variables.add(lhs);
      if (!lhsOrder.includes(lhs)) lhsOrder.push(lhs);

      const rhsParts = parts[1].split('|').map(s => s.trim());
      for (const rhs of rhsParts) {
        const normalized = normalizeEpsilon(rhs);
        productions.push({ lhs, rhs: normalized });
      }
    }

    // Validate startSymbol
    if (!variables.has(startSymbol)) {
      return { error: `Start symbol "${startSymbol}" is not defined in productions.` };
    }

    // Infer terminals: symbols appearing in RHS that aren't variables
    const terminals = new Set();
    for (const p of productions) {
      const syms = splitSymbols(p.rhs, variables);
      for (const s of syms) {
        if (s !== EPSILON && !variables.has(s)) {
          terminals.add(s);
        }
      }
    }

    return {
      variables: [...variables],
      terminals: [...terminals],
      productions,
      startSymbol,
      lhsOrder,
      error: null
    };
  }

  /**
   * Normalise epsilon representations: 'epsilon', 'eps', 'λ', '' → 'ε'
   */
  function normalizeEpsilon(str) {
    const s = str.trim();
    if (s === '' || s === 'epsilon' || s === 'eps' || s === 'lambda' || s === 'λ') return EPSILON;
    return s;
  }

  /**
   * Split an RHS string into a list of symbols.
   * Variables are multi-char uppercase sequences or single uppercase letters.
   * Terminals are everything else.
   * Handles both 'aSb' style and space-separated 'a S b'.
   */
  function splitSymbols(rhs, variables) {
    if (rhs === EPSILON) return [EPSILON];
    const syms = [];
    let i = 0;
    while (i < rhs.length) {
      // Try to match a known variable (longest match first)
      let matched = false;
      const sortedVars = [...variables].sort((a, b) => b.length - a.length);
      for (const v of sortedVars) {
        if (rhs.startsWith(v, i)) {
          syms.push(v);
          i += v.length;
          matched = true;
          break;
        }
      }
      if (!matched) {
        if (rhs[i] !== ' ') syms.push(rhs[i]);
        i++;
      }
    }
    return syms.filter(s => s.length > 0);
  }

  /**
   * Get the list of symbols in an RHS string, given the variable set.
   */
  function getRHSSymbols(rhs, variables) {
    return splitSymbols(rhs, new Set(variables));
  }

  return { parse, getRHSSymbols, EPSILON };

})();
