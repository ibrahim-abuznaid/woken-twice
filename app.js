/* Runs the night and writes the morning. Every outcome comes from logic.js, the picture from scene.js. */
(function () {
  'use strict';
  var L = window.Night, S = window.Scene;
  var ARTICLE = 'https://aaif.io/blog/exit-0-is-not-success-monitoring-a-fleet-of-long-running-agents';
  var body = document.body;
  var $ = function (id) { return document.getElementById(id); };
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
  var low = function (n) { return words[n].toLowerCase(); };
  var plural = function (n, one, many) { return n === 1 ? one : many; };
  var SPRING = window.CSS && CSS.supports('transition-timing-function', 'linear(0, 1)')
    ? 'linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, .991, .977 51%, .974 53.8%, .975 57.1%, .997 69.8%, 1.003 76.9%, 1)'
    : 'cubic-bezier(.2, 1.3, .35, 1)';

  var state, theirs;
  var run = 0;        // changes when a new night starts, so old timers do nothing
  var readyAt = 0;    // no answer counts before this moment
  var latest = 0;     // early taps cannot push readyAt later than this
  var hurried = false; // the player tapped to bring this message early
  var waiting = null; // the next step of the night, while the phone is dark

  // ---------- time and motion ----------
  function later(ms, fn) {
    var mine = run;
    return setTimeout(function () { if (mine === run) fn(); }, ms);
  }
  // The next step comes by itself, or at once when the player taps.
  function then(ms, fn) {
    var step = { since: Date.now() };
    step.go = function () { if (waiting !== step) return; waiting = null; clearTimeout(step.timer); fn(); };
    step.timer = later(motion.matches ? Math.min(ms, 500) : ms, step.go);
    waiting = step;
  }
  function hurry() { if (waiting && Date.now() - waiting.since > 300) { hurried = true; waiting.go(); hurried = false; } }

  // A new message ignores taps for a moment, and its buttons are pale until they count.
  // A tap that comes too early makes the moment longer, but never longer than 2.6 seconds in all.
  function lock(ms) { readyAt = Date.now() + ms; latest = Date.now() + 2600; showLock(); }
  function tooSoon() {
    var early = Date.now() < readyAt;
    if (early) readyAt = Math.min(latest, Math.max(readyAt, Date.now() + 650));
    return early;
  }
  function showLock() {
    var row = $('content').querySelector('.choices'), rest = readyAt - Date.now();
    if (!row) return;
    row.classList.toggle('locked', rest > 0);
    if (rest > 0) later(rest + 5, function () { if (row.isConnected) showLock(); });
  }
  function animate(el, frames, ms, easing, delay) {
    if (motion.matches || !el || !el.animate) return null;
    return el.animate(frames, { duration: ms, easing: easing || 'cubic-bezier(.2,.8,.2,1)', delay: delay || 0, fill: 'backwards' });
  }
  // Eyelids. Each step is [part of the time, how far closed from 0 to 1].
  function lids(steps, ms) {
    [['lid-top', -1], ['lid-low', 1]].forEach(function (l) {
      animate($(l[0]), steps.map(function (s) {
        return { offset: s[0], visibility: 'visible', transform: 'translateY(' + l[1] * (1 - s[1]) * 125 + '%)', easing: 'cubic-bezier(.45,0,.25,1)' };
      }), ms, 'linear');
    });
  }
  function phase(name) { body.dataset.phase = name; }

  // ---------- the phone ----------
  function bell(spent, now) {
    var shape = 'M10 1.600a1.300 1.300 0 0 0-1.300 1.400C6 3.600 4.600 5.800 4.600 8.500c0 3.500-1 4.500-2 5.600v.9h14.800v-.9c-1-1.100-2-2.100-2-5.600 0-2.700-1.400-4.900-4.100-5.500A1.300 1.300 0 0 0 10 1.600zM8 16.600a2 2 0 0 0 4 0z';
    return '<svg viewBox="0 0 20 20" class="' + (spent ? 'spent' : '') + (now ? ' now' : '') + '"><path class="empty" d="' + shape + '"/><path class="full" d="' + shape + '"/></svg>';
  }
  function showBar(spentNow) {
    var left = L.wakesLeft(state);
    $('bells').innerHTML = bell(left < 2, spentNow && left === 1) + bell(left < 1, spentNow && left === 0);
    $('left').textContent = left + plural(left, ' wake-up', ' wake-ups') + ' left';
  }
  // Four wheels with the digits 0 to 9, twice, so that they always roll forward. CSS rolls them.
  function setClock(time) {
    var box = $('digits');
    if (!box.firstChild) box.innerHTML = '0,0,:,0,0'.split(',').map(function (c) {
      return c === ':' ? '<b>:</b>' : '<span><i>' + '01234567890123456789'.split('').join('<br>') + '</i></span>';
    }).join('');
    box.querySelectorAll('i').forEach(function (wheel, k) {
      var at = +wheel.dataset.at || 0, to = +time.replace(':', '')[k];
      if (at > 9) { // go back to the first set of digits, unseen
        at -= 10; wheel.style.transition = 'none'; wheel.style.transform = 'translateY(' + -5 * at + '%)';
        wheel.getBoundingClientRect(); wheel.style.transition = '';
      }
      if (to < at) to += 10;
      wheel.dataset.at = to; wheel.style.transform = 'translateY(' + -5 * to + '%)';
    });
    $('time').textContent = time;
  }
  function content(html) { $('content').innerHTML = html; }
  // Where the window sill is, as a part of the picture's height. On a phone it is just above the
  // drawn phone, so the lamp and the street stay in view.
  function base() {
    var tall = $('scene').clientHeight, p = body.dataset.phase;
    if (p === 'morning') return Math.min(0.96, $('hero').offsetHeight / tall);
    if (p === 'opening') return S.narrow() ? 0.9 : tall < 500 ? 1.24 : 0.95; // on a low screen the city sinks below the text
    return S.narrow() ? ($('night').offsetHeight - $('hold').offsetHeight - 12) / tall : 0.8;
  }

  function before() { return S.narrow() ? -1.3 : -0.3; } // the moon is still outside the text

  // ---------- the night ----------
  function newNight(other, broken) {
    run++; waiting = null;
    theirs = other || null;
    state = L.start(other ? other.night : Math.floor(Math.random() * L.NIGHTS.length));
    body.className = 'night'; phase('opening');
    $('morning').hidden = true; $('morning').innerHTML = ''; $('night').hidden = false; $('log').innerHTML = '';
    S.rest(false); S.clear();
    S.jump({ hour: before(), lamp: 0, phone: 0, room: 1, sun: 0, base: base() });
    $('intro').innerHTML =
      (broken || other
        ? '<p>' + (broken ? '<strong>This link is damaged, so we cannot show the other answers.</strong> Ask for a new one, or play your own night.'
          : 'Someone you work with already had this night. You get the same eight messages, and see their answers after yours.') + '</p>' +
          '<p>AI agents run your company while you sleep. Three of the eight have something wrong. Get up, and you catch it. Sleep on, and the agent just does it.</p>'
        : '<p>AI agents run your company while you sleep. Eight of them will message you. Three have something wrong, and you cannot tell which.</p>' +
          '<p>Get up, and you catch the mistake. Sleep on, and the agent just does it.</p>') +
      '<p class="small">An invented company and a simplified model.</p><button type="button" id="go">Go to sleep</button>';
    showBar(); setClock('23:30'); $('count').textContent = ''; content('');
    $('go').onclick = function () {
      window.scrollTo(0, 0);
      phase('asleep');
      S.to({ hour: 0, base: base() });
      setClock(L.REQUESTS[0].time);
      $('content').focus({ preventScroll: true });
      then(1000, arrive);
    };
  }

  function arrive() {
    var i = state.choices.length, r = L.REQUESTS[i], left = L.wakesLeft(state);
    phase('message');
    S.to({ hour: i, phone: 1, lamp: 0 });
    showBar(); setClock(r.time);
    $('count').textContent = (i + 1) + ' of 8';
    content('<div class="track"><b class="aim to-wake" aria-hidden="true">Wake me</b><b class="aim to-let" aria-hidden="true">Let it run</b><div class="message" id="message"><p class="from">' + r.from + '</p><h2 class="ask" id="ask" tabindex="-1" aria-describedby="detail">' + r.ask + '</h2><p class="detail" id="detail">' + r.detail + '</p></div></div>' +
      (left ? '' : '<p class="hint">The rest runs without you.</p>') +
      '<div class="choices">' + (left
        ? '<button type="button" class="wake" id="wake">Wake me</button><button type="button" class="let" id="let">Let it run</button>'
        : '<button type="button" class="plainly" id="skip">Sleep until morning</button><button type="button" class="let" id="let">Let it run</button>') +
      '</div>' + (i === 0 ? '<p class="hint">Or swipe: left to wake, right to let it run.</p>' : ''));
    lock(hurried ? 1250 : 1000);
    $('ask').focus({ preventScroll: true });
    if (navigator.vibrate && !motion.matches) { try { navigator.vibrate([28, 50, 28]); } catch (e) { /* not allowed: fine */ } }
    animate($('phone'), [0, -3, 3, -3, 2, -1, 0].map(function (x) { return { transform: 'translateX(' + x + 'px)' }; }), 300, 'linear');
    animate($('message'), [{ transform: 'translateY(46px) scale(.9)' }, { transform: 'none' }], 720, SPRING, 40);
    animate($('message'), [{ opacity: 0 }, { opacity: 1 }], 160, 'linear', 40);
    if (left) $('wake').onclick = function () { answer('wake'); };
    else $('skip').onclick = function () { if (!tooSoon()) sleepThrough(); };
    $('let').onclick = function () { answer('run'); };
    swipe($('message'), left > 0);
  }

  function record(choice) {
    var i = state.choices.length, r = L.REQUESTS[i];
    state = L.choose(state, choice);
    $('log').insertAdjacentHTML('beforeend', '<li>' + r.time + ' ' + r.title + (choice === 'wake' ? ': you got up' : ': runs without you') + '</li>');
    return r;
  }

  function answer(choice, swiped) {
    if (tooSoon() || waiting) return;
    if (choice === 'wake') getUp(); else letRun(swiped);
  }

  function letRun(swiped) {
    var i = state.choices.length, r = record('run'), card = $('message');
    var from = $('phone').getBoundingClientRect(), box = card.getBoundingClientRect(), middle = from.left + from.width / 2;
    // a tap sends it off at the middle of the phone, a swipe further along the way it was going
    var x = swiped ? Math.min(window.innerWidth - 28, middle + 165) : middle;
    phase('asleep');
    $('content').focus({ preventScroll: true });
    S.to({ phone: 0, lamp: 0 });
    // the message shrinks towards the top of the phone and leaves as a light
    var go = animate(card, [
      { transform: getComputedStyle(card).transform, opacity: 1 },
      { opacity: 1, offset: 0.55 },
      { transform: 'translate(' + (x - middle) + 'px,' + (from.top - box.top - box.height / 2) + 'px) scale(.05)', opacity: 0 }
    ], 300, swiped ? 'cubic-bezier(.3,.2,.7,.7)' : 'cubic-bezier(.5,0,.8,.4)');
    var line = '<p class="line">' + r.title + ': runs without you</p>';
    if (go) { $('content').classList.add('leaving'); go.onfinish = function () { $('content').classList.remove('leaving'); if (waiting) content(line); }; }
    else content(line);
    later(go ? 230 : 0, function () { S.send(i, x, from.top); });
    rollOn(1150);
  }

  function getUp() {
    var i = state.choices.length, r = record('wake'), res = L.result(state.night, i, 'wake');
    S.mark(i, 'wake');
    // the eyes open halfway on the dark, blue room. Then the lamp clicks on.
    var half = S.narrow() ? 0.34 : 0.5;
    lids([[0, 0], [0.14, 1], [0.2, 1], [0.35, half], [0.48, half], [1, 0]], 1050);
    function lamp() {
      phase('awake');
      showBar(true);
      if (motion.matches) return S.to({ lamp: 1, phone: 0.35 });
      S.to({ lamp: 1, phone: 0.35 });
      S.flick(1); later(60, function () { S.flick(0.1); });
    }
    function open() {
      content('<div class="message awake"><p class="from">You got up. ' + r.title + '?</p><h2 class="ask" id="ask" tabindex="-1">' + res.text + '</h2><p class="detail">' +
        (res.wrong ? 'This agent had something wrong. You caught it.' : 'This agent had it right.') + '</p></div>' +
        '<div class="choices one"><button type="button" class="plainly" id="back">Go back to sleep</button></div>');
      lock(motion.matches ? 600 : 1000);
      $('ask').focus({ preventScroll: true });
      $('back').onclick = function () {
        if (tooSoon() || waiting) return;
        $('content').focus({ preventScroll: true });
        S.to({ lamp: 0, phone: 0 });
        lids([[0, 0], [0.45, 1], [0.6, 1], [1, 0]], 760);
        phase('asleep'); content('<p class="line">Asleep</p>');
        rollOn(1150);
      };
    }
    if (motion.matches) { open(); lamp(); } else { $('wake').disabled = $('let').disabled = true; later(170, open); later(430, lamp); }
  }

  // The phone is dark. The clock rolls to the next message, or the night is over.
  function rollOn(ms) {
    var i = state.choices.length;
    if (L.isOver(state)) return then(ms, finish);
    later(motion.matches ? 0 : 330, function () { if (waiting) { setClock(L.REQUESTS[i].time); S.to({ hour: i }); } });
    then(ms, arrive);
  }

  function sleepThrough() {
    if (L.isOver(state)) return then(700, finish);
    var i = state.choices.length, r = record('run'), box = $('phone').getBoundingClientRect();
    phase('asleep'); S.to({ hour: i, phone: 0 }); setClock(r.time);
    $('content').focus({ preventScroll: true });
    content('<p class="line">' + r.title + ': runs without you</p>');
    S.send(i, box.left + box.width / 2, box.top);
    then(520, sleepThrough);
  }

  function finish() {
    setClock('07:00'); $('count').textContent = '';
    lids([[0, 0], [0.27, 1], [0.42, 1], [0.62, 0.5], [0.71, 0.66], [1, 0]], 1250);
    then(motion.matches ? 300 : 400, function () { showMorning(state.night, state.choices, theirs && theirs.first, true); });
  }

  // Dragging the message does the same as the buttons. Left is "Wake me", right is "Let it run".
  function swipe(card, mayWake) {
    var from = null, dx = 0, seen = 0, speed = 0, FAR = 105;
    function show() {
      var pull = Math.max(-1, Math.min(1, dx / FAR));
      card.style.transform = dx ? 'translateX(' + dx + 'px) rotate(' + dx * 0.028 + 'deg)' : '';
      if ($('wake')) $('wake').style.setProperty('--pull', Math.max(0, -pull));
      $('let').style.setProperty('--pull', Math.max(0, pull));
      [['.to-wake', mayWake ? -pull : 0], ['.to-let', pull]].forEach(function (a) {
        var label = card.parentNode.querySelector(a[0]);
        label.style.setProperty('--pull', Math.max(0, a[1]));
        label.classList.toggle('sure', a[1] === 1);
      });
      if (!motion.matches) S.to({ lamp: mayWake ? Math.max(0, -pull) * 0.3 : 0, phone: 1 - Math.max(0, pull) * 0.45 });
    }
    card.onpointerdown = function (e) {
      if (e.button || Date.now() < readyAt || waiting) return;
      from = e.clientX; dx = speed = 0; seen = e.timeStamp;
      card.getAnimations && card.getAnimations().forEach(function (a) { a.finish(); });
      card.setPointerCapture(e.pointerId); card.classList.add('held');
    };
    card.onpointermove = function (e) {
      if (from === null) return;
      var to = e.clientX - from;
      if (to < 0 && !mayWake) to = -Math.sqrt(-to) * 2; // no wake-ups left: it does not give
      speed = (to - dx) / Math.max(1, e.timeStamp - seen); seen = e.timeStamp; dx = to; show();
    };
    card.onpointerup = card.onpointercancel = function (e) {
      if (from === null) return;
      from = null; card.classList.remove('held');
      var sure = Math.abs(dx) > FAR || (Math.abs(dx) > 45 && Math.abs(speed) > 0.6 && speed * dx > 0);
      if (e.type === 'pointerup' && sure && (dx > 0 || mayWake)) return answer(dx > 0 ? 'run' : 'wake', true);
      var start = card.style.transform;
      dx = 0; show();
      if (start) animate(card, [{ transform: start }, { transform: 'none' }], 600, SPRING);
    };
  }

  // ---------- the morning: words ----------
  function headline(m) {
    if (m.permanent) return 'Good morning. <span>' + words[m.permanent] + ' ' + plural(m.permanent, 'mistake', 'mistakes') + ' cannot be undone.</span>';
    return 'Good morning. <span>Nothing is broken for good.</span>';
  }
  function summary(m) {
    var parts = [];
    if (m.caught) parts.push('you caught ' + low(m.caught) + ' because you were awake');
    if (m.repaired) parts.push('you can repair ' + low(m.repaired) + ' this morning');
    if (m.permanent) parts.push((m.permanent === 3 ? 'all three' : low(m.permanent)) + plural(m.permanent, ' stays', ' stay') + ' as ' + plural(m.permanent, 'it is', 'they are'));
    var t = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
    return 'Three agents had something wrong. ' + t.charAt(0).toUpperCase() + t.slice(1) + '. Nobody could have told which three from a message at night.';
  }
  function names(list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; }
  function out(url, text) { return '<a href="' + url + '">' + text + '</a>'; }

  var STATUS = { permanent: 'Wrong, and it stays', repaired: 'Wrong, but repaired', caught: 'You caught a mistake', approved: 'You got up, all fine', fine: 'Ran without you' };
  var SHORT = { permanent: 'Stays wrong', repaired: 'Repaired', caught: 'Caught', approved: 'Got up', fine: 'Ran' };

  // Eight lines. On a phone the story opens under its line, on a wide screen beside the list.
  function eightHtml(m, first) {
    return '<ol class="eight" id="eight">' + m.rows.map(function (r, i) {
      var open = i === first;
      return '<li class="is-' + r.outcome + (open ? ' open' : '') + '"><button type="button" aria-expanded="' + open + '" aria-controls="story-' + i + '"><time>' + r.request.time + '</time><i class="dot" aria-hidden="true"></i><strong>' +
        r.request.title + '</strong><span class="status"><span class="long">' + STATUS[r.outcome] + '</span><span class="short">' + SHORT[r.outcome] + '</span></span>' +
        '<svg class="chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg></button>' +
        '<div class="story" id="story-' + i + '"><p class="told">' + r.text + '</p><p>' + (r.request.undoable ? 'Can be undone. ' : 'Cannot be undone. ') + r.request.why + '</p><p class="asked">' + r.request.from + ' asked: ' + r.request.ask + '</p></div></li>';
    }).join('') + '</ol>';
  }
  function wireEight() {
    var items = [].slice.call($('eight').children);
    items.forEach(function (li) {
      li.firstChild.onclick = function () {
        // beside the list there is always one story, so there the open line stays open
        var open = !li.classList.contains('open') || window.matchMedia('(min-width: 900px)').matches;
        items.forEach(function (x) {
          var on = x === li && open;
          x.classList.toggle('open', on); x.firstChild.setAttribute('aria-expanded', on);
        });
        if (open) animate(li.lastChild, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], 320);
      };
    });
  }

  // One window for each of the 56 nights, in the same place in both houses.
  function houseHtml(actions, night, label) {
    var s = '<svg viewBox="4 0 182 262" role="img" aria-label="' + label + '"><path class="facade" d="M4 14h50V4h82v10h50v248H4z"/>';
    L.allNights(actions).forEach(function (bad, n) {
      var c = n % 7, r = Math.floor(n / 7), x = 15 + c * 23.700, y = 28 + r * 28;
      s += '<g class="' + (bad ? 'bad' : 'good') + '" style="--d:' + ((7 - r) * 85 + c * 45) + 'ms"><rect class="hole" x="' + x + '" y="' + y + '" width="17.500" height="20"/>' +
        '<rect class="light" x="' + x + '" y="' + y + '" width="17.500" height="20"/>' +
        (bad ? '<path class="crack" d="M' + (x + 4) + ' ' + (y + 1) + 'l5.500 7-3 3.500 7.500 7.500"/>' : '') + '</g>';
      if (n === night) s += '<rect class="pick" x="' + (x - 3) + '" y="' + (y - 3) + '" width="23.500" height="26"/>';
    });
    return s + '</svg>';
  }
  function drawHouses(choices, night) {
    $('house-a').innerHTML = houseHtml(choices, night, 'Your choices: ' + L.badNights(choices) + ' of 56 windows are dark.');
    $('house-b').innerHTML = houseHtml(L.ruleActions(), night, 'The rule: no window is dark.');
  }
  function housesHtml(choices) {
    var bad = L.badNights(choices), best = L.fewestBadNights();
    return '<section class="page luck" aria-labelledby="luck-h"><div class="say"><h2 id="luck-h">Was it just luck?</h2>' +
      '<p>Any three of the eight agents could have been wrong. That makes 56 possible nights, one window for each. A dark, cracked window is a night with a mistake nobody can undo.</p></div>' +
      '<div class="street" id="street"><figure><div id="house-a"></div><figcaption><b>Your choices</b><span class="big">' + bad + ' of 56</span> nights go wrong for good. ' +
      (bad === best ? 'No other two wake-ups do better.' : 'The best two wake-ups can do is ' + best + '.') + '</figcaption></figure>' +
      '<figure><div id="house-b"></div><figcaption><b>The published rule</b><span class="big">' + L.badNights(L.ruleActions()) + ' of 56</span> nights go wrong for good.</figcaption></figure>' +
      '<p class="price">The price of the rule: five things wait until morning, every night. A customer you lose by waiting may not come back.</p></div>' +
      '<div class="other"><button type="button" class="plainly" id="another">Show another night</button><p id="another-text" role="status">The white frame is the night you just had.</p></div></section>';
  }

  function ruleHtml(choices) {
    var runs = '', waits = '', costs = '', alone = [];
    L.REQUESTS.forEach(function (r, i) {
      var line = '<li>' + r.title + (choices[i] === 'wake' ? ' <span class="up">you got up</span>' : '') + '</li>';
      if (L.ruleAction(r) === 'run') { runs += line; alone.push(r.title.toLowerCase()); }
      else { waits += line; costs += '<li><strong>' + r.title + '.</strong> ' + r.why + ' If it waits: ' + r.waiting + '</li>'; }
    });
    return '<section class="page rule" aria-label="The published rule"><blockquote cite="' + ARTICLE + '"><p>“Agents propose, people merge. It is the same split we use for every agent action, sorted into low and high risk tiers: anything public or hard to undo waits for a person.”</p>' +
      '<cite>Thomas Prommer, about his own agents, in ' + out(ARTICLE, 'Exit 0 is not success') + ', 24 November 2026</cite></blockquote>' +
      '<div class="sorted"><p>“Merge” means that a person accepts the work. Here is his rule on our eight examples. The sorting is ours, not his opinion.</p>' +
      '<div class="two"><div><h3>Five wait for a person</h3><ul>' + waits + '</ul></div><div><h3>Three run while you sleep</h3><ul>' + runs + '</ul></div></div>' +
      '<details><summary>How we sorted, and what waiting costs</summary><p>These run while you sleep, because they are not public and easy to undo: ' + names(alone) + '.</p><p>These five wait for a person:</p><ul>' + costs + '</ul>' +
      '<p>In this model, a person who is awake always sees the mistake. And whatever waits is checked by such a person in the morning. Real people miss some.</p></details>' +
      '<p>The rule does not say when to wake you. That part is yours: which of the five costs too much to leave until 07:00?</p></div></section>';
  }

  // ---------- two people, one night ----------
  function agendaItems(c) {
    return c.differ.map(function (d) {
      return { title: d.request.title, time: d.request.time, q: d.request.question, mine: d.mine, theirs: d.theirs };
    });
  }
  function side(who, choice) { return '<span class="side ' + choice + '"><i class="dot" aria-hidden="true"></i>' + who + ' ' + (choice === 'wake' ? 'got up' : 'let it run') + '</span>'; }
  function agendaHead(mine, other) {
    var c = L.compare(mine, other), n = c.differ.length, shared = L.sharedRisks(c);
    return n ? '<h1 id="title2" tabindex="-1">You two disagree on <span>' + low(n) + ' of eight</span></h1><p class="lead">That is a short agenda for a real conversation.</p>'
      : '<h1 id="title2" tabindex="-1">You two agree <span>on all eight</span></h1><p class="lead">There is still one thing to talk about. You both slept through ' + low(shared.length) +
        ' that cannot be undone: ' + names(shared.map(function (x) { return x.request.title.toLowerCase(); })) + '. Is that what you both want?</p>';
  }
  function agendaHtml(mine, other, playedNow) {
    var items = agendaItems(L.compare(mine, other));
    return '<section class="page agenda-part" aria-label="The agenda">' + (items.length ? '<ol class="agenda">' + items.map(function (d) {
      return '<li><h2>' + d.q + '</h2><p>' + d.time + ', ' + d.title + '</p><p class="sides">' + side('You', d.mine) + ' ' + side('They', d.theirs) + '</p></li>';
    }).join('') + '</ol>' : '') +
      (playedNow ? '<div class="back"><h2>' + (items.length ? 'Show them where you disagree' : 'Show them that you agree') + '</h2><p>They have not seen this yet. Send this link back.</p><div id="back-link"></div></div>' : '') +
      '<div class="take"><button type="button"' + (playedNow ? ' class="plainly"' : '') + ' id="copy-agenda">Copy the agenda as text</button><p class="done" id="agenda-done" role="status"></p></div></section>';
  }
  function agendaText(mine, other) {
    var c = L.compare(mine, other), items = agendaItems(c);
    if (!items.length) return 'We agree on all eight.\nWe both slept through things that cannot be undone: ' +
      names(L.sharedRisks(c).map(function (x) { return x.request.title.toLowerCase(); })) + '.\nIs that what we both want?';
    return 'What may our agents do while we sleep? We disagree on ' + low(items.length) + ' of eight.\n\n' + items.map(function (d, i) {
      return (i + 1) + '. ' + d.title + '\n   One of us got up. The other let it run.\n   ' + d.q;
    }).join('\n\n');
  }

  // ---------- links and copying ----------
  function link(kind, code) { return location.href.split('#')[0] + '#' + kind + '=' + code; }

  function copy(text, field, done, message) {
    function ok() { done.textContent = message; }
    function byHand() {
      var t = field || document.createElement('textarea');
      if (!field) { t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; body.appendChild(t); }
      t.focus(); t.select();
      var worked = false;
      try { worked = document.execCommand('copy'); } catch (e) { /* handled below */ }
      if (!field) t.remove();
      if (worked) ok(); else done.textContent = field ? 'The text is selected. Copy it with your keyboard or phone menu.' : 'Your browser did not allow copying.';
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, byHand); else byHand();
  }
  function linkBox(where, url, label, title) {
    where.innerHTML = '<label for="' + where.id + '-i">' + label + '</label><input id="' + where.id + '-i" readonly>' +
      '<div class="row"><button type="button" data-copy>Copy the link</button>' + (navigator.share ? '<button type="button" class="plainly" data-share>Share</button>' : '') + '</div><p class="done" role="status"></p>' +
      (location.protocol === 'file:' ? '<p class="fine">This page is open from a file on your computer. The link will only work for others when the page is online.</p>' : '');
    var input = where.querySelector('input'), done = where.querySelector('.done');
    input.value = url;
    input.onfocus = function () { input.select(); };
    where.querySelector('[data-copy]').onclick = function () { copy(url, input, done, 'Link copied.'); };
    var share = where.querySelector('[data-share]');
    if (share) share.onclick = function () { navigator.share({ title: title, url: url }).catch(function () { /* closed by the visitor */ }); };
  }

  // ---------- the morning: page ----------
  // other: the second set of answers, if there is one. playedNow: false when opened from a returned link.
  function showMorning(night, choices, other, playedNow) {
    run++; waiting = null;
    var m = L.morning(night, choices), first = 0;
    ['caught', 'repaired', 'permanent'].forEach(function (o) { // open the story that matters most
      for (var i = 7; i >= 0; i--) if (m.rows[i].outcome === o) first = i;
    });
    body.className = 'day'; phase('morning');
    $('night').hidden = true;
    var el = $('morning');
    el.hidden = false;
    el.innerHTML = '<header class="hero' + (other ? ' brief' : '') + '" id="hero"><div class="page">' +
      (other ? agendaHead(choices, other) : '<h1 id="title2" tabindex="-1">' + headline(m) + '</h1><p class="lead">' + summary(m) + '</p>') + '</div></header>' +
      '<div class="paper">' + (other ? agendaHtml(choices, other, playedNow) : '') +
      '<section class="page nights" aria-label="Your night">' + (other ? '<details><summary>Your own night: ' + (m.permanent ? low(m.permanent) + plural(m.permanent, ' mistake', ' mistakes') + ' cannot be undone' : 'nothing is broken for good') + '</summary><p class="lead">' + summary(m) + '</p>' + eightHtml(m, first) + '</details>' : eightHtml(m, first)) + '</section></div>' +
      '<div class="deep">' + housesHtml(choices) + ruleHtml(choices) + '</div>' +
      '<div class="paper"><div class="page pair"><section id="your-rule"><h2>Your own rule, in one sentence</h2><p>It starts from the published rule. The end is what you got up for. Change any word, then keep it.</p>' +
      '<label class="sr" for="policy">Your rule</label><textarea id="policy" spellcheck="false" rows="5"></textarea>' +
      '<div class="row"><button type="button" id="copy-policy">Copy my rule</button></div><p class="done" id="policy-done" role="status"></p></section>' +
      (other ? '' : '<section id="your-link"><h2>Send this same night to your co-founder</h2><p>They get the same eight messages and do not see your answers until they have finished. Then they see where you disagree, and can send that back to you.</p><div id="send"></div>' +
        '<p class="fine">Your answers are inside the link. They are scrambled, not encrypted, so a curious person could read them. Nothing is sent to us or stored.</p></section>') + '</div>' +
      '<footer class="page"><div class="again"><button type="button" class="plainly" id="again">Play another night</button><p>Next time, three other agents may be wrong.</p></div>' +
      '<p class="more">More from Thomas Prommer: ' + out(ARTICLE, 'the article') + ', ' + out('https://prommer.net/en/tech/press/', 'press') + ' and ' + out('https://prommer.net/en/tech/', 'technology') + '.</p>' +
      '<p class="fine">The company, the messages and the amounts are invented examples. This is a simplified model, not advice. The quoted rule is about how Thomas Prommer runs his own agents. Everything else on this page is ours, and he has not endorsed it.</p></footer></div>';

    var note = $('policy');
    note.value = L.policy(choices);
    function fit() { if (!note.isConnected) return; note.style.height = 'auto'; note.style.height = note.scrollHeight + 4 + 'px'; }
    note.oninput = fit; window.onresize = fit; fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    wireEight();
    drawHouses(choices, night);
    whenSeen($('street'), function () { $('street').classList.add('on'); });
    if (!other) linkBox($('send'), link('night', L.encode(night, choices)), 'Your link', 'You can be woken twice tonight');
    if (other && playedNow) linkBox($('back-link'), link('both', L.encode(night, other, choices)), 'Link to send back', 'Where we disagree');
    if (other) $('copy-agenda').onclick = function () { copy(agendaText(choices, other), null, $('agenda-done'), 'Agenda copied.'); };
    $('copy-policy').onclick = function () { copy(note.value, note, $('policy-done'), 'Copied.'); };
    $('again').onclick = function () {
      if (location.hash) history.replaceState(null, '', location.href.split('#')[0]);
      newNight(); window.scrollTo(0, 0); $('title').focus({ preventScroll: true });
    };
    var shown = night;
    $('another').onclick = function () {
      var next = Math.floor(Math.random() * (L.NIGHTS.length - 1));
      shown = next >= shown ? next + 1 : next;
      drawHouses(choices, shown);
      $('street').classList.add('still'); // the windows do not light up again, only the frame moves
      var stay = L.morning(shown, choices).permanent;
      $('another-text').textContent = 'On this night, these were wrong: ' + names(L.NIGHTS[shown].map(function (i) { return L.REQUESTS[i].title.toLowerCase(); })) + '. ' +
        (stay ? 'With your choices, you could not undo ' + low(stay) + ' of them.' : 'With your choices, nothing breaks for good.');
    };

    window.scrollTo(0, 0);
    $('title2').focus({ preventScroll: true });
    m.rows.forEach(function (r, i) { S.mark(i, r.action === 'wake' ? 'wake' : r.outcome === 'permanent' ? 'stays' : 'run'); });
    S.landAll(); S.rest(false);
    keepSunClear();
    S.jump({ hour: 6.7, lamp: 0, phone: 0, sun: 0, base: base() });
    S.to({ hour: 8, sun: 1, room: 0 });
  }

  function keepSunClear() {
    var lead = $('hero').querySelector('.lead'), page = lead.parentNode.parentNode.offsetTop;
    S.keepClear({ top: page + $('title2').offsetTop + $('title2').offsetHeight, right: lead.offsetLeft + lead.offsetWidth, bottom: page + lead.offsetTop + lead.offsetHeight });
  }
  function whenSeen(el, fn) {
    if (!window.IntersectionObserver) return fn();
    var o = new IntersectionObserver(function (list) { if (list[0].isIntersecting) { o.disconnect(); fn(); } }, { threshold: 0.3 });
    o.observe(el);
  }

  // ---------- opening the page ----------
  function open() {
    var part = /^#(night|both)=(.*)$/.exec(location.hash), data = part && L.decode(part[2]);
    if (data && data.second) return showMorning(data.night, data.first, data.second, false);
    newNight(data, part && !data);
  }

  S.init($('scene'), motion.matches, $('grain'));
  // a new window size: put the sill, and in the morning the sun, back in the right place
  S.onResize(function () {
    if (!$('morning').hidden) keepSunClear();
    S.jump({ base: base() });
    if (body.dataset.phase === 'opening') S.jump({ hour: before() });
  });
  if (motion.addEventListener) motion.addEventListener('change', function () { S.setCalm(motion.matches); });
  // a tap or a key while the phone is dark brings the next message at once
  $('night').addEventListener('pointerdown', hurry);
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) hurry(); });
  // the picture rests while the page covers it
  window.addEventListener('scroll', function () {
    var hero = $('hero');
    S.rest(!!hero && !$('morning').hidden && window.scrollY > hero.offsetHeight + 40);
  }, { passive: true });
  window.addEventListener('hashchange', open);
  open();
})();
