/**
 * examples.js
 * 4 example cases: 2 CFG→PDA, 2 PDA→CFG
 */

window.Examples = {

  cfg: {
    anbn: {
      text:  'S → aSb | ε',
      start: 'S'
    },
    palindrome: {
      text:  'S → aSa | bSb | a | b | ε',
      start: 'S'
    }
  },

  pda: {
    'p2c-anbm': {
      states: 'q, p',
      start:  'q',
      accept: 'p',
      text: [
        'q,a,Z → q,AZ',
        'q,b,A → q,ε',
        'q,b,Z → p,Z',
        'P,b,Z → p,Z',
        'P,ε,Z → P,ε'
      ].join('\n')
    },
    'p2c-balanced': {
      states: 'q0, q1',
      start:  'q0',
      accept: 'q1',
      text: [
        'q0,(,Z → q0,PZ',
        'q0,),P → q0,ε',
        'q0,ε,Z → q1,ε'
      ].join('\n')
    }
  }

};
