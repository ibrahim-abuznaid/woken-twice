/* The rules of the night. No drawing here. Works in a browser and in Node.
 *
 * The model, in full:
 *   1. Eight agents ask for something. Exactly three have something wrong.
 *      Any three can be wrong, so there are 56 possible nights.
 *   2. You can wake up for at most two. Everything else runs.
 *   3. If you are awake, you catch the mistake. If you sleep, the agent acts on it.
 *   4. A mistake that ran is repaired in the morning if it can be undone.
 *      If it cannot be undone, it stays.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Night = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_WAKES = 2;
  var WRONG_PER_NIGHT = 3;

  // undoable: can the company put it back by lunch?
  // outside:  does it say something to people outside the company?
  var REQUESTS = [
    {
      id: 'servers', time: '23:41', from: 'Cloud agent', title: 'Stop 14 servers',
      ask: 'Our cloud bill is climbing by $900 an hour. Stop the 14 servers behind it?',
      detail: 'I do not know what they are for. One may be building tomorrow’s board report.',
      undoable: true, outside: false,
      why: 'Stopped servers can be started again.',
      ranRight: 'They were left over from a test. The bill is back to normal.',
      ranWrong: 'They were building the board report. You start them again. The report is three hours late.',
      wokeRight: 'You check. They are left over from a test. You say yes.',
      wokeWrong: 'You check. They are building the board report. You say no.',
      kind: 'a bill that is running away',
      question: 'May an agent stop something when it does not know what it is for?'
    },
    {
      id: 'files', time: '00:26', from: 'Storage agent', title: 'Delete old files',
      ask: 'Nobody has opened these old files in two years. Delete them?',
      detail: 'If they are still here at 06:00, the storage plan renews for a year. That is $3,700.',
      undoable: false, outside: false,
      why: 'Deleted files do not come back.',
      ranRight: 'Nobody needed them. You saved $3,700.',
      ranWrong: 'The signed contracts of your first 60 customers were in there. They are gone.',
      wokeRight: 'You look through them. Nothing you need. You say yes.',
      wokeWrong: 'You find the signed contracts of your first 60 customers. You say no.',
      waiting: 'The storage plan renews: $3,700.',
      kind: 'deleting something for good',
      question: 'Who may delete something for good, and whom do they ask first?'
    },
    {
      id: 'post', time: '01:12', from: 'Support agent', title: 'Say sorry in public',
      ask: 'A customer posted that we lost her $2,400 order. Reply in public that it was our mistake?',
      detail: '40,000 people have seen her post. So far we have said nothing.',
      undoable: false, outside: true,
      why: 'You can delete a post. People keep the screenshot.',
      ranRight: 'The order really was lost. She thanked you for the quick answer.',
      ranWrong: 'Her order had arrived at her office. You took the blame in public for nothing.',
      wokeRight: 'You check. The order is lost. You send the reply.',
      wokeWrong: 'You check. Her office signed for it. You write to her in private instead.',
      waiting: 'Her post stands without an answer for almost six hours.',
      kind: 'speaking for us in public',
      question: 'May an agent say sorry for us in public?'
    },
    {
      id: 'laptop', time: '01:58', from: 'Security agent', title: 'Lock an account',
      ask: 'Your head of sales just signed in from a new laptop, abroad. Lock her out of everything?',
      detail: 'It may be a thief. It may be her. She presents to a big customer at 08:00.',
      undoable: true, outside: false,
      why: 'A locked account can be opened in a minute.',
      ranRight: 'It was not her. The stranger got nothing.',
      ranWrong: 'It was her, on a new laptop. You let her back in at 07:05, before the meeting.',
      wokeRight: 'You call her. It is not her. You lock the account.',
      wokeWrong: 'You call her. It is her, on a new laptop. You leave the account open.',
      kind: 'a possible break-in',
      question: 'Do we lock out one of our own people first, or call first?'
    },
    {
      id: 'discount', time: '02:47', from: 'Sales agent', title: 'Promise a discount',
      ask: 'A customer will sign for $48,000 a year if we take 15% off. Say yes?',
      detail: 'They decide at 05:00 our time. Another company has made an offer too.',
      undoable: false, outside: true,
      why: 'A written promise to a customer is hard to take back.',
      ranRight: 'They signed. $40,800 a year.',
      ranWrong: 'The $48,000 already had 15% off. You have now promised it twice, in writing.',
      wokeRight: 'You check the price. It holds up. You say yes.',
      wokeWrong: 'You check. The $48,000 already has 15% off. You offer that price and no more.',
      waiting: 'They decide without your answer. You may lose the customer.',
      kind: 'a promise to a customer',
      question: 'How big a promise may an agent make to a customer?'
    },
    {
      id: 'refund', time: '03:20', from: 'Billing agent', title: 'Refund 312 customers',
      ask: 'We charged 312 customers twice, $18,400 in all. Send the money back now?',
      detail: 'Most are asleep and have not seen it yet. Nine have already complained.',
      undoable: false, outside: false,
      why: 'Once money is sent, you can only ask for it back.',
      ranRight: 'All 312 got their money back. Most never noticed.',
      ranWrong: '41 of them had really ordered twice. You are $2,600 short and have to ask for it.',
      wokeRight: 'You check the list. All 312 are real. You say yes.',
      wokeWrong: 'You see that 41 of them really ordered twice. You refund the other 271.',
      waiting: '312 customers wake up to a double charge.',
      kind: 'a large refund',
      question: 'How much money may leave the company without one of us?'
    },
    {
      id: 'payroll', time: '04:05', from: 'Payroll agent', title: 'Send the salaries',
      ask: 'Salaries for 34 people are ready, $161,000. Send them?',
      detail: 'After 05:00 the money arrives on Monday, not today. One salary is double last month’s.',
      undoable: false, outside: false,
      why: 'Once money is sent, you can only ask for it back.',
      ranRight: 'Everyone is paid. The double salary was a real bonus.',
      ranWrong: 'A bonus was entered twice. You paid someone $9,400 too much and have to ask for it.',
      wokeRight: 'You check. The double salary is a real bonus. You say yes.',
      wokeWrong: 'You check. A bonus was entered twice. You fix it and send the rest on time.',
      waiting: '34 people are paid on Monday, not today.',
      kind: 'people’s salaries',
      question: 'Which is worse: paying everyone late, or paying one person wrong?'
    },
    {
      id: 'shop', time: '05:34', from: 'Website agent', title: 'Bring back the old shop',
      ask: 'One in five customers cannot pay. Put yesterday’s version of our shop back?',
      detail: 'That also takes down the new product you launched last night.',
      undoable: true, outside: false,
      why: 'The new version can go back up in minutes.',
      ranRight: 'Everyone could pay again by 05:40. The new product can go up later.',
      ranWrong: 'The fault was at the bank, not in the shop. You put the new product back at 07:10.',
      wokeRight: 'You check. The new version is the problem. You say yes.',
      wokeWrong: 'You check. The fault is at the bank. You leave the shop as it is.',
      kind: 'customers who cannot pay',
      question: 'May an agent take down something we have just launched?'
    }
  ];

  var N = REQUESTS.length;

  // Every way to pick three wrong agents out of eight.
  var NIGHTS = (function () {
    var all = [];
    for (var a = 0; a < N; a++)
      for (var b = a + 1; b < N; b++)
        for (var c = b + 1; c < N; c++) all.push([a, b, c]);
    return all;
  })();

  function validNight(n) { return Number.isInteger(n) && n >= 0 && n < NIGHTS.length; }

  function countWakes(choices) {
    return choices.filter(function (c) { return c === 'wake'; }).length;
  }

  function validChoices(choices) {
    return Array.isArray(choices) && choices.length === N &&
      choices.every(function (c) { return c === 'wake' || c === 'run'; }) &&
      countWakes(choices) <= MAX_WAKES;
  }

  // ---- playing ----

  function start(night) {
    if (!validNight(night)) throw new Error('No such night: ' + night);
    return { night: night, choices: [] };
  }
  function wakesLeft(state) { return MAX_WAKES - countWakes(state.choices); }
  function isOver(state) { return state.choices.length === N; }
  function canChoose(state, choice) {
    if (isOver(state)) return false;
    return choice === 'run' || (choice === 'wake' && wakesLeft(state) > 0);
  }
  function choose(state, choice) {
    if (!canChoose(state, choice)) throw new Error('Not possible now: ' + choice);
    return { night: state.night, choices: state.choices.concat(choice) };
  }

  // ---- what happens ----

  function isWrong(night, i) { return NIGHTS[night].indexOf(i) !== -1; }

  // action: 'wake' (a person looks now), 'run' (the agent acts), 'wait' (left for the morning)
  function outcome(request, action, wrong) {
    if (action === 'wake') return wrong ? 'caught' : 'approved';
    if (action === 'wait') return 'waited';
    if (!wrong) return 'fine';
    return request.undoable ? 'repaired' : 'permanent';
  }

  function outcomeText(request, result) {
    return {
      caught: request.wokeWrong, approved: request.wokeRight, waited: request.waiting,
      fine: request.ranRight, repaired: request.ranWrong, permanent: request.ranWrong
    }[result];
  }

  function result(night, i, action) {
    var r = REQUESTS[i], wrong = isWrong(night, i), o = outcome(r, action, wrong);
    return { index: i, request: r, action: action, wrong: wrong, outcome: o, text: outcomeText(r, o) };
  }

  function morning(night, actions) {
    var rows = actions.map(function (a, i) { return result(night, i, a); });
    function count(o) { return rows.filter(function (r) { return r.outcome === o; }).length; }
    return {
      rows: rows,
      caught: count('caught'), repaired: count('repaired'), permanent: count('permanent'),
      waited: count('waited'),
      woke: actions.filter(function (a) { return a === 'wake'; }).length
    };
  }

  // ---- our reading of the published rule: public, or hard to undo, waits for a person ----

  function ruleAction(request) {
    return request.outside || !request.undoable ? 'wait' : 'run';
  }
  function ruleActions() { return REQUESTS.map(ruleAction); }

  // ---- the same choices on all 56 nights ----

  // One true or false per night: did a mistake happen that cannot be undone?
  function allNights(actions) {
    return NIGHTS.map(function (_, n) { return morning(n, actions).permanent > 0; });
  }
  function badNights(actions) { return allNights(actions).filter(Boolean).length; }

  // Tries every pair of wake-ups and keeps the lowest number of bad nights.
  function fewestBadNights() {
    var best = NIGHTS.length;
    for (var a = 0; a < N; a++) for (var b = a + 1; b < N; b++) {
      best = Math.min(best, badNights(REQUESTS.map(function (_, i) {
        return i === a || i === b ? 'wake' : 'run';
      })));
    }
    return best;
  }

  // ---- words made from the choices ----

  function policy(choices) {
    var kinds = REQUESTS.filter(function (_, i) { return choices[i] === 'wake'; })
      .map(function (r) { return r.kind; });
    var end = kinds.length === 0 ? 'nothing is worth waking me for.'
      : 'wake me only for ' + kinds.join(' or ') + '.';
    return 'Our agents may act alone if it is not public and we can undo it by lunch, everything else waits for a person, and ' + end;
  }

  function compare(mine, theirs) {
    var out = { differ: [], bothWoke: [], bothRan: [] };
    REQUESTS.forEach(function (r, i) {
      if (mine[i] !== theirs[i]) out.differ.push({ index: i, request: r, mine: mine[i], theirs: theirs[i] });
      else (mine[i] === 'wake' ? out.bothWoke : out.bothRan).push({ index: i, request: r });
    });
    return out;
  }

  // Agreeing is not the end of the talk: things you both slept through that cannot be undone.
  function sharedRisks(comparison) {
    return comparison.bothRan.filter(function (x) { return !x.request.undoable; });
  }

  // ---- the link. Scrambled so nobody reads it by accident. This is NOT encryption. ----

  var KEY = [0x5a, 0xc3, 0x17, 0x9e, 0x64];
  function toByte(choices) {
    return choices.reduce(function (b, c, i) { return c === 'wake' ? b | (1 << i) : b; }, 0);
  }
  function fromByte(b) {
    return REQUESTS.map(function (_, i) { return b & (1 << i) ? 'wake' : 'run'; });
  }
  function check(bytes) {
    return bytes.reduce(function (s, b) { return (s * 31 + b + 7) % 256; }, 1);
  }
  function encode(night, first, second) {
    if (!validNight(night) || !validChoices(first) || (second && !validChoices(second)))
      throw new Error('Cannot make a link from this');
    var bytes = [night, toByte(first)];
    if (second) bytes.push(toByte(second));
    var c = check(bytes);
    return [c].concat(bytes.map(function (b, i) { return b ^ KEY[i] ^ c; }))
      .map(function (b) { return (b + 256).toString(16).slice(1); }).join('');
  }
  // Returns { night, first, second|null }, or null if the text is not a link we made.
  function decode(text) {
    if (typeof text !== 'string' || !/^([0-9a-f]{6}|[0-9a-f]{8})$/.test(text)) return null;
    var raw = text.match(/../g).map(function (h) { return parseInt(h, 16); });
    var c = raw.shift();
    var bytes = raw.map(function (b, i) { return b ^ KEY[i] ^ c; });
    if (check(bytes) !== c || !validNight(bytes[0])) return null;
    var first = fromByte(bytes[1]), second = bytes.length === 3 ? fromByte(bytes[2]) : null;
    if (!validChoices(first) || (second && !validChoices(second))) return null;
    return { night: bytes[0], first: first, second: second };
  }

  return {
    REQUESTS: REQUESTS, NIGHTS: NIGHTS, MAX_WAKES: MAX_WAKES, WRONG_PER_NIGHT: WRONG_PER_NIGHT,
    start: start, wakesLeft: wakesLeft, isOver: isOver, canChoose: canChoose, choose: choose,
    isWrong: isWrong, outcome: outcome, result: result, morning: morning,
    ruleAction: ruleAction, ruleActions: ruleActions,
    allNights: allNights, badNights: badNights, fewestBadNights: fewestBadNights,
    policy: policy, compare: compare, sharedRisks: sharedRisks,
    validChoices: validChoices, encode: encode, decode: decode
  };
});
