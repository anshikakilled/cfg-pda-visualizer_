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
    'p2c-anbn': {
      states: 'q0, q1, q2',
      start:  'q0',
      accept: 'q2',
      text: [
        'q0,ε,ε → q1,Z',
        'q1,a,ε → q1,A',
        'q1,b,A → q1,ε',
        'q1,ε,Z → q2,ε'
      ].join('\n')
    },
    'p2c-balanced': {
      states: 'q0, q1, q2',
      start:  'q0',
      accept: 'q2',
      text: [
        'q0,ε,ε → q1,Z',
        'q1,(,ε → q1,P',
        'q1,),P → q1,ε',
        'q1,ε,Z → q2,ε'
      ].join('\n')
    }
  }

};
