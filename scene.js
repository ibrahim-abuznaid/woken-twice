/* The picture: sky, moon, city and the bedroom, on one canvas.
 *
 * app.js only says what should be true ("the lamp is on", "it is message 4").
 * This file moves the picture there. Nothing here knows the rules of the game.
 *
 * Light is painted once per lamp and mixed by opacity: the room exists three
 * times (dark, lit by the phone, lit by the lamp), so a frame is only a few
 * image copies plus some small rectangles.
 */
(function () {
  'use strict';

  var AMBER = ['#ffb648', '#ffc56b', '#f79f36'];
  var POSTS = [0.15, 0.85]; // the window posts, as parts of the width
  var BLUE = '#8fbcff', RED = '#ff4d55';

  // Sky colours: top, middle, horizon. The key is the message number; 8 is morning.
  var SKY = [
    [-1, [7, 15, 44], [14, 32, 82], [38, 66, 138]],
    [0, [5, 12, 36], [11, 26, 70], [30, 54, 118]],
    [3, [3, 7, 24], [7, 17, 48], [18, 35, 82]],
    [5.4, [5, 12, 38], [12, 29, 78], [32, 62, 132]],
    [7, [11, 31, 88], [32, 72, 158], [122, 160, 226]],
    [8, [17, 56, 146], [42, 98, 204], [196, 220, 255]]
  ];

  var canvas, ctx, calm = false;
  var W = 0, H = 0, R = 1, narrow = false;
  var now = { hour: -1, lamp: 0, spill: 0, phone: 0, base: 0.9, room: 1, sun: 0 }; // spill: lamp light that has reached the room
  var goal = { hour: -1, lamp: 0, spill: 0, phone: 0, base: 0.9, room: 1, sun: 0 };
  var SPEED = { hour: 420, lamp: 70, spill: 190, phone: 110, base: 330, room: 520, sun: 900 };
  var pointer = { x: 0, y: 0, gx: 0, gy: 0 };
  var stars = [], clouds = [], layers = [], spots = [], marks = [], flights = [];
  var room = {}, sprites = {}, frame = 0, last = 0, asleep = false, slow = 0, resized = null;
  var words = { top: 0, right: 0, bottom: 0 }; // where the morning text is

  // ---------- small helpers ----------
  function randomFrom(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(v, a, b) { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }
  function sheet(w, h, scale) {
    var c = document.createElement('canvas'), s = scale || R;
    c.width = Math.max(1, Math.ceil(w * s)); c.height = Math.max(1, Math.ceil(h * s));
    var g = c.getContext('2d'); g.scale(s, s);
    c.w = w; c.h = h; c.g = g;
    return c;
  }
  function put(c, x, y) { ctx.drawImage(c, x, y, c.w, c.h); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function skyColour(hour, part) {
    var i = 1;
    while (i < SKY.length - 1 && SKY[i][0] < hour) i++;
    var a = SKY[i - 1], b = SKY[i], t = clamp((hour - a[0]) / (b[0] - a[0]));
    return a[part].map(function (v, k) { return Math.round(v + (b[part][k] - v) * t); });
  }

  // ---------- things that are painted once ----------
  // A soft round light. Many steps, so it does not show rings.
  function glow(size, colour, power) {
    var c = sheet(size, size, 1), r = size / 2, g = c.g.createRadialGradient(r, r, 0, r, r, r);
    for (var i = 0; i <= 12; i++) g.addColorStop(i / 12, rgba(colour, Math.pow(1 - i / 12, power)));
    c.g.fillStyle = g; c.g.fillRect(0, 0, size, size);
    return c;
  }

  function paintMoon(r) {
    var c = sheet(r * 2 + 4, r * 2 + 4, R * 1.5), g = c.g, m = r + 2;
    g.beginPath(); g.arc(m, m, r, 0, 7); g.clip();
    var light = g.createRadialGradient(m - r * 0.35, m - r * 0.35, r * 0.1, m, m, r * 1.15);
    light.addColorStop(0, '#ffffff'); light.addColorStop(0.6, '#dfe9fb'); light.addColorStop(1, '#a9bfe6');
    g.fillStyle = light; g.fillRect(0, 0, m * 2, m * 2);
    g.fillStyle = 'rgba(120,146,196,.30)';
    [[-0.3, -0.28, 0.3], [0.12, -0.4, 0.17], [0.32, -0.08, 0.24], [-0.42, 0.18, 0.2], [0.02, 0.12, 0.15], [0.28, 0.46, 0.13], [-0.12, 0.55, 0.1]]
      .forEach(function (s) { g.beginPath(); g.ellipse(m + s[0] * r, m + s[1] * r, s[2] * r, s[2] * r * 0.82, 0.5, 0, 7); g.fill(); });
    return c;
  }

  function paintCloud(random, w, h) {
    var c = sheet(w, h, 0.5), g = c.g;
    for (var i = 0; i < 26; i++) {
      var t = random(), rx = w * (0.08 + random() * 0.13), x = rx + t * (w - rx * 2);
      var y = h * (0.5 + (random() - 0.5) * 0.34), k = 0.16 + random() * 0.12;
      g.save(); g.translate(x, y); g.scale(1, k);
      var s = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      s.addColorStop(0, 'rgba(150,182,240,.16)'); s.addColorStop(0.5, 'rgba(150,182,240,.07)'); s.addColorStop(1, 'rgba(150,182,240,0)');
      g.fillStyle = s; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
    }
    return c;
  }

  function waterTower(g, x, y, p) {
    g.fillRect(x - p * 1.7, y - p * 5.4, p * 3.4, p * 3);
    g.beginPath(); g.moveTo(x - p * 2, y - p * 5.4); g.lineTo(x, y - p * 7); g.lineTo(x + p * 2, y - p * 5.4); g.fill();
    [-1.4, -0.15, 1.1].forEach(function (k) { g.fillRect(x + k * p, y - p * 2.6, p * 0.3, p * 2.7); });
  }
  function crane(g, x, y, p) {
    var up = y - p * 11, w = Math.max(1, p * 0.36);
    g.fillRect(x - w, y - p * 13, w * 2, p * 13.1);
    g.fillRect(x - p * 5, up, p * 17, w);
    g.fillRect(x - p * 5, up, p * 2, p * 1.5);
    g.fillRect(x + p * 9, up, w * 0.6, p * 4);
    g.save(); g.strokeStyle = g.fillStyle; g.lineWidth = w * 0.6;
    g.beginPath(); g.moveTo(x - p * 4, up); g.lineTo(x, y - p * 13); g.lineTo(x + p * 11, up); g.stroke(); g.restore();
  }

  // One row of buildings. Painted twice, for night and for day.
  function paintCity(random, o) {
    var pad = 60, w = W + pad * 2, night = sheet(w, o.height + 6), day = sheet(w, o.height + 6);
    var panes = [], towers = [], x = -random() * 40;
    var nightFill = night.g.createLinearGradient(0, 0, 0, o.height), dayFill = day.g.createLinearGradient(0, 0, 0, o.height);
    nightFill.addColorStop(0, o.night[0]); nightFill.addColorStop(1, o.night[1]);
    dayFill.addColorStop(0, o.day[0]); dayFill.addColorStop(1, o.day[1]);
    night.g.fillStyle = nightFill; day.g.fillStyle = dayFill;
    while (x < w) {
      var bw = o.wide[0] + random() * (o.wide[1] - o.wide[0]);
      var bh = o.height * (o.low + Math.pow(random(), 1.5) * (0.96 - o.low)), top = o.height - bh;
      var kind = random(), tower = { x: x, w: bw, top: top };
      [night.g, day.g].forEach(function (g) {
        g.fillRect(x, top, bw + 0.7, bh + 6);
        if (kind < 0.22) g.fillRect(x + bw * 0.2, top - o.pane * 2.4, bw * 0.6, o.pane * 2.6);
        else if (kind < 0.36) { g.beginPath(); g.moveTo(x, top + 0.5); g.lineTo(x + bw, top - bw * 0.26); g.lineTo(x + bw, top + 1); g.fill(); }
        else if (kind < 0.48) g.fillRect(x + bw * 0.5 - 0.8, top - o.pane * 6, 1.6, o.pane * 6);
        else if (kind < 0.62 && o.front) waterTower(g, x + bw * 0.62, top, o.pane);
        else if (kind < 0.665 && o.front) crane(g, x + bw * 0.4, top, o.pane);
      });
      // the edge that faces the moon
      night.g.fillStyle = o.edge; night.g.fillRect(x, top, bw, 1); night.g.fillStyle = nightFill;
      var sx = o.pane * 2.05, sy = o.pane * 2.5, cols = Math.floor((bw - o.pane * 1.6) / sx), left = x + (bw - cols * sx + sx - o.pane) / 2;
      tower.cols = cols; tower.left = left; tower.sx = sx; tower.sy = sy;
      var home = random() < 0.75 ? o.lit : o.lit * 0.25;
      for (var r = 0; top + o.pane * 1.8 + r * sy < o.height; r++) for (var k = 0; k < cols; k++) {
        var px = left + k * sx, py = top + o.pane * 1.8 + r * sy;
        night.g.fillStyle = 'rgba(120,160,240,.045)'; night.g.fillRect(px, py, o.pane, o.pane * 1.4);
        day.g.fillStyle = 'rgba(255,255,255,.10)'; day.g.fillRect(px, py, o.pane, o.pane * 1.4);
        var luck = random();
        if (luck < home) panes.push({ x: px, y: py, c: AMBER[(k + r) % 3], on: -9, off: random() < 0.1 ? 99 : 0.2 + Math.pow(random(), 1.4) * 5 });
        else if (luck < home + 0.012) panes.push({ x: px, y: py, c: AMBER[0], on: 2.5 + random() * 4.5, off: 99 });
      }
      night.g.fillStyle = nightFill; day.g.fillStyle = dayFill;
      towers.push(tower);
      x += bw + (random() < 0.25 ? o.gap * random() : 0);
    }
    return { night: night, day: day, panes: panes, towers: towers, height: o.height, pane: o.pane, pad: pad, depth: o.depth };
  }

  // The eight windows where agents work. They sit high in the front row, beside the phone.
  function chooseSpots(front) {
    var at = narrow ? [0.1, 0.62, 0.24, 0.5, 0.38, 0.17, 0.56, 0.31] : [0.2, 0.74, 0.08, 0.83, 0.28, 0.69, 0.14, 0.78];
    spots = at.map(function (f, i) {
      var x = f * W + front.pad, near = front.towers[0];
      front.towers.forEach(function (t) {
        if (t.cols > 0 && Math.abs(t.x + t.w / 2 - x) < Math.abs(near.x + near.w / 2 - x)) near = t;
      });
      var col = i % Math.max(1, near.cols);
      return { x: near.left + col * near.sx, y: near.top + front.pane * 1.8 + near.sy * (i % 2), w: front.pane, h: front.pane * 1.4 };
    });
  }

  // The bedroom. `light` is null (dark) or { x, y, reach, colour, edge }.
  function paintRoom(light) {
    var pad = 50, w = W + pad * 2, h = H + 40, c = sheet(w, h + 500), g = c.g, sill = H; // the sill is at y = H of this sheet
    c.h = h + 500;
    g.fillStyle = '#040817';
    var bar = narrow ? 5 : 9, posts = narrow ? [] : POSTS;
    posts.forEach(function (f) { g.fillRect(pad + f * W - bar / 2, 0, bar, sill); });
    g.fillStyle = '#030612'; g.fillRect(0, sill, w, 600);

    var thick = narrow ? 9 : 16;
    g.fillStyle = '#0a1230'; g.fillRect(0, sill, w, thick);

    // the blanket: three big folds, one in front of the other
    var bed = sill + thick + (narrow ? 22 : 30), step = narrow ? 34 : 46;
    var folds = [[30, 8, 16, 9, 0, 20], [58, 30, 14, 26, 40, 26], [10, 44, 24, 15, 14, 48]];
    function fold(n) {
      var f = folds[n], y = bed + n * step;
      g.beginPath(); g.moveTo(-10, y + f[0]);
      g.bezierCurveTo(w * 0.14, y + f[1], w * 0.24, y + f[2], w * 0.4, y + f[3]);
      g.bezierCurveTo(w * 0.6, y + f[3] + (f[3] - f[2]) * 1.25, w * 0.78, y + f[4], w + 10, y + f[5]);
    }
    folds.forEach(function (f, n) {
      fold(n); g.lineTo(w + 10, h + 500); g.lineTo(-10, h + 500); g.closePath();
      g.fillStyle = ['#070d24', '#091029', '#060b1f'][n]; g.fill();
    });

    // the lamp stands on the sill
    var lamp = lampShape();
    var lx = lamp.x + pad, s = lamp.s;
    g.fillStyle = '#081029';
    g.fillRect(lx - 2.5 * s, sill - 80 * s, 5 * s, 76 * s);
    g.beginPath(); g.ellipse(lx, sill - 2 * s, 27 * s, 5 * s, 0, 0, 7); g.fill();
    g.fillStyle = '#101b40'; shadePath(g, lx, sill, s); g.fill();
    if (!light) return c;

    // light falls on everything that was painted so far, and on nothing else
    var X = light.x + pad, Y = sill + light.y;
    function fall(colour, strength, reach, power) {
      var f = g.createRadialGradient(X, Y, 0, X, Y, reach);
      for (var i = 0; i <= 10; i++) f.addColorStop(i / 10, rgba(colour, strength * Math.pow(1 - i / 10, power)));
      return f;
    }
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = fall(light.colour, light.power, light.reach, 1.7); g.fillRect(0, 0, w, h + 500);
    g.fillStyle = fall(light.edge, 0.85, light.reach * 0.8, 1.5); g.fillRect(0, sill, w, 1.6);
    posts.forEach(function (f) {
      var x = pad + f * W, side = X > x ? bar / 2 - 1.4 : -bar / 2;
      g.fillRect(x + side, 0, 1.4, sill);
    });
    // every fold is bright on top and casts a soft shadow on the one behind it
    folds.forEach(function (f, n) {
      if (n) for (var k = 0; k < 16; k++) { fold(n); g.lineWidth = 3 + k * 4; g.strokeStyle = 'rgba(2,5,16,.043)'; g.stroke(); }
      g.save(); fold(n); g.lineTo(w + 10, h + 500); g.lineTo(-10, h + 500); g.closePath(); g.clip();
      if (n) { g.fillStyle = ['', '#091029', '#060b1f'][n]; g.fillRect(0, sill, w, h); }
      g.fillStyle = fall(light.colour, light.power * (1 - n * 0.16), light.reach, 1.7); g.fillRect(0, sill, w, h);
      g.strokeStyle = fall(light.colour, 0.044, light.reach * 0.8, 1.3);
      for (k = 0; k < 13; k++) { fold(n); g.lineWidth = 2 + k * 3.7; g.stroke(); }
      fold(n); g.lineWidth = 2; g.strokeStyle = fall(light.edge, 0.55, light.reach * 0.62, 1.5); g.stroke();
      g.restore();
    });
    g.globalCompositeOperation = 'source-over';
    return c;
  }
  function shadePath(g, x, sill, s) {
    g.beginPath(); g.moveTo(x - 30 * s, sill - 150 * s); g.lineTo(x + 30 * s, sill - 150 * s);
    g.lineTo(x + 54 * s, sill - 78 * s); g.lineTo(x - 54 * s, sill - 78 * s); g.closePath();
  }
  // The glowing shade is its own picture: it is bright at once, the room follows.
  function paintShade() {
    var s = lampShape().s, c = sheet(112 * s, 152 * s), g = c.g, on = g.createLinearGradient(0, 0, 0, 74 * s);
    on.addColorStop(0, '#f39a2e'); on.addColorStop(0.55, '#ffc873'); on.addColorStop(1, '#fff0cf');
    g.fillStyle = on; shadePath(g, 56 * s, 152 * s, s); g.fill();
    return c;
  }
  function lampShape() { return narrow ? { x: W * 0.84, s: 0.86 } : { x: W * 0.915, s: Math.min(1.75, H / 520, W / 860) }; }

  function build() {
    W = canvas.clientWidth; H = canvas.clientHeight; narrow = W < 760;
    var most = slow > 1 ? 9e5 : 2.8e6;
    R = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(most / (W * H)));
    canvas.width = Math.round(W * R); canvas.height = Math.round(H * R);
    ctx = canvas.getContext('2d', { alpha: false });
    ctx.setTransform(R, 0, 0, R, 0, 0); // everything below counts in CSS pixels, also on sharp screens

    var random = randomFrom(56), tall = narrow ? 190 : Math.min(H * 0.45, 460), pane = narrow ? 3.2 : 4.6, i;
    stars = [];
    for (i = 0; i < (narrow ? 90 : 210); i++) stars.push({ x: random(), y: Math.pow(random(), 1.4) * 0.8, r: 0.5 + Math.pow(random(), 5) * 1.5, p: random() * 7, s: 0.4 + random() * 1.4 });
    clouds = [];
    for (i = 0; i < 4; i++) {
      var cw = (narrow ? 380 : 760) * (0.8 + random() * 0.6);
      clouds.push({ c: paintCloud(random, cw, cw * 0.36), x: random() * (W + cw), y: 0.04 + i * 0.11, v: 3 + random() * 5 });
    }
    layers = [
      paintCity(random, { height: tall, low: 0.42, wide: [pane * 6, pane * 15], gap: pane * 2, pane: pane * 0.62, lit: 0.13, depth: 5, night: ['#152a60', '#1c3472'], day: ['#3a70d0', '#a9c6f5'], edge: 'rgba(150,185,255,.10)' }),
      paintCity(random, { height: tall * 0.8, low: 0.32, wide: [pane * 9, pane * 21], gap: pane * 4, pane: pane * 0.82, lit: 0.15, depth: 11, night: ['#0c1a42', '#10214f'], day: ['#3465bd', '#6f9ae0'], edge: 'rgba(150,185,255,.13)' }),
      paintCity(random, { height: tall * 0.62, low: 0.2, wide: [pane * 11, pane * 27], gap: pane * 10, pane: pane * 1.12, lit: 0.13, depth: 20, front: true, night: ['#050b20', '#071029'], day: ['#1d458f', '#2c5cae'], edge: 'rgba(150,185,255,.17)' })
    ];
    chooseSpots(layers[2]);
    var lamp = lampShape();
    room = {
      shade: paintShade(),
      dark: paintRoom(null),
      phone: paintRoom({ x: W / 2, y: narrow ? 60 : -40, reach: narrow ? W * 1.3 : Math.max(W * 0.62, 620), colour: [70, 132, 255], edge: [176, 208, 255], power: 0.5 }),
      lamp: paintRoom({ x: lamp.x, y: -100 * lamp.s, reach: Math.max(W * 1.05, 620), colour: [255, 160, 56], edge: [255, 214, 150], power: 0.72 })
    };
    sprites = {
      moon: paintMoon(narrow ? 17 : 31), halo: glow(256, [150, 188, 255], 3), warm: glow(256, [255, 166, 66], 2.4),
      cool: glow(256, [84, 146, 255], 2.4), sun: glow(256, [255, 244, 220], 2.6), red: glow(64, [255, 77, 85], 2), agent: glow(64, [110, 168, 255], 2)
    };
  }

  // Fine noise over the picture. It hides the steps in the big dark gradients.
  function paintGrain() {
    var c = document.createElement('canvas'), random = randomFrom(9); c.width = c.height = 160;
    var g = c.getContext('2d'), d = g.createImageData(160, 160);
    for (var i = 0; i < d.data.length; i += 4) {
      d.data[i] = d.data[i + 1] = d.data[i + 2] = random() < 0.5 ? 0 : 255;
      d.data[i + 3] = random() * 9;
    }
    g.putImageData(d, 0, 0);
    return c.toDataURL();
  }

  // ---------- one frame ----------
  function moonAt(hour) {
    var t = hour / 7, high = narrow ? 44 : H * 0.085, deep = narrow ? 62 : H * 0.17;
    return { x: W * (0.09 + t * 0.82), y: high + deep * Math.pow(Math.abs(t - 0.5) * 2, 2) };
  }

  function draw(time) {
    var base = now.base * H, day = smooth(now.hour, 6.4, 8), dark = 1 - smooth(now.hour, 5.6, 7.6);
    var px = pointer.x, py = pointer.y, i;

    var low = skyColour(now.hour, 3), sky = ctx.createLinearGradient(0, 0, 0, base);
    sky.addColorStop(0, rgba(skyColour(now.hour, 1), 1)); sky.addColorStop(0.55 + day * (Math.max(0.55, Math.min(0.8, words.bottom / base)) - 0.55), // the morning sky stays deep behind the text
       rgba(skyColour(now.hour, 2), 1)); sky.addColorStop(1, rgba(low, 1));
    ctx.globalAlpha = 1; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    if (dark > 0.01) {
      ctx.fillStyle = '#dfeaff';
      for (i = 0; i < stars.length; i++) {
        var s = stars[i], drift = (s.x + time * 0.0000016) % 1;
        ctx.globalAlpha = dark * (s.r > 1.1 ? 0.95 : 0.6) * (calm ? 0.8 : 0.66 + 0.34 * Math.sin(time * 0.001 * s.s + s.p));
        ctx.fillRect(drift * W + px * 2, s.y * base + py * 2, s.r, s.r);
      }
    }

    // the moon, and eight marks on its way: passed messages take the colour of the answer
    var fade = 1 - smooth(now.hour, 7, 7.8);
    if (fade > 0.01) {
      var started = smooth(now.hour, -0.9, 0), end = moonAt(0);
      ctx.globalAlpha = 0.16 * started * fade; ctx.strokeStyle = '#c4d6fb'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(end.x + px * 3, end.y + py * 3);
      for (i = 1; i <= 42; i++) { end = moonAt(i / 6); ctx.lineTo(end.x + px * 3, end.y + py * 3); }
      ctx.stroke();
      for (i = 0; i < 8; i++) {
        var a = moonAt(i), kind = marks[i];
        ctx.globalAlpha = started * fade * (kind ? 1 : 0.6); ctx.fillStyle = kind === 'wake' ? AMBER[0] : kind ? BLUE : '#c4d6fb';
        ctx.beginPath(); ctx.arc(a.x + px * 3, a.y + py * 3, (kind ? 3.6 : 2.4) * (narrow ? 0.85 : 1), 0, 7); ctx.fill();
      }
      var m = moonAt(now.hour), big = sprites.moon.w * 7;
      ctx.globalAlpha = 0.5 * fade; ctx.drawImage(sprites.halo, m.x - big / 2 + px * 3, m.y - big / 2 + py * 3, big, big);
      ctx.globalAlpha = fade; put(sprites.moon, m.x - sprites.moon.w / 2 + px * 3, m.y - sprites.moon.h / 2 + py * 3);
    }

    if (now.sun > 0.004) {
      var sx = W * (narrow ? 0.74 : 0.73), sy = base - layers[0].height * (0.2 + now.sun * 0.92), sr = narrow ? 24 : 42;
      sy = Math.max(sy, (sx - sr * 1.6 < words.right ? words.bottom : words.top) + sr * (narrow ? 2 : 1.5)); // never behind the text
      ctx.globalCompositeOperation = 'lighter';
      var far = sr * (narrow ? 5.5 : 10);
      ctx.globalAlpha = 0.55 * now.sun; ctx.drawImage(sprites.sun, sx - far, sy - far, far * 2, far * 2);
      ctx.globalAlpha = 0.8 * now.sun; ctx.drawImage(sprites.sun, sx - sr * 2.6, sy - sr * 2.6, sr * 5.2, sr * 5.2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1; ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 7); ctx.fill();
    }

    clouds.forEach(function (c) {
      var span = W + c.c.w, x = (c.x + (calm ? 0 : time * 0.001 * c.v)) % span - c.c.w;
      ctx.globalAlpha = narrow ? 0.75 - 0.45 * day : 0.75 + 0.25 * day; ctx.drawImage(c.c, x + px * 5, c.y * base + py * 3, c.c.w, c.c.h);
    });

    layers.forEach(function (l, n) {
      var x = -l.pad + px * l.depth, y = base - l.height + py * l.depth * 0.4;
      ctx.globalAlpha = 1; put(l.night, x, y);
      if (day > 0.004) { ctx.globalAlpha = day; put(l.day, x, y); }
      var ph = l.pane * 1.4, strength = [0.5, 0.75, 1][n] * (1 - 0.88 * day);
      l.panes.forEach(function (p) {
        var on = smooth(now.hour, p.on, p.on + 0.25) * (1 - smooth(now.hour, p.off, p.off + 0.2));
        if (on < 0.02) return;
        ctx.globalAlpha = on * strength; ctx.fillStyle = p.c; ctx.fillRect(x + p.x, y + p.y, l.pane, ph);
      });
      // mist between the rows of houses gives the city its depth
      if (n < 2) {
        var mist = ctx.createLinearGradient(0, base - l.height * 0.75, 0, base);
        mist.addColorStop(0, rgba(low, 0)); mist.addColorStop(1, rgba(low, n ? 0.3 : 0.5));
        ctx.globalAlpha = 1; ctx.fillStyle = mist; ctx.fillRect(0, base - l.height * 0.75, W, l.height * 0.75 + 4);
      } else {
        spots.forEach(function (s, i) {
          var state = marks[i];
          if (!state || state === 'wake' || !s.lit) return;
          var bad = state === 'stays', beat = calm ? 1 : 0.82 + 0.18 * Math.sin(time * 0.004 + i * 2), g = s.w * (6 + 9 * s.flash);
          ctx.globalAlpha = Math.min(1, (0.6 + s.flash) * beat);
          ctx.drawImage(bad ? sprites.red : sprites.agent, x + s.x + s.w / 2 - g, y + s.y + s.h / 2 - g, g * 2, g * 2);
          ctx.globalAlpha = 1; ctx.fillStyle = bad ? RED : '#d3e5ff'; ctx.fillRect(x + s.x - 0.5, y + s.y - 0.5, s.w + 1, s.h + 1);
        });
      }
    });
    if (base < H) { ctx.globalAlpha = 1; ctx.fillStyle = day > 0.5 ? '#2c5cae' : '#040817'; ctx.fillRect(0, base, W, H - base); }

    flights.forEach(drawFlight);

    if (now.room > 0.004) {
      // in the morning you walk to the window, so the room slides away past you
      var zoom = 1 + (1 - now.room) * 0.35, rx = -50 * zoom - W * (zoom - 1) / 2 - px * 9, ry = base - H * zoom + (1 - now.room) * 260 - py * 5;
      var rw = room.dark.w * zoom, rh = room.dark.h * zoom;
      // first the light in the air and on the glass, then the things in the room
      ctx.globalCompositeOperation = 'lighter';
      if (now.phone > 0.01) {
        var pr = narrow ? W * 0.95 : 620;
        ctx.globalAlpha = 0.34 * now.phone * now.room; ctx.drawImage(sprites.cool, W / 2 - pr, base - pr * (narrow ? 0.72 : 1.15), pr * 2, pr * 2);
      }
      if (now.lamp > 0.01) {
        var lamp = lampShape(), lr = narrow ? W * 0.85 : W * 0.5, lx = lamp.x - px * 9, ly = base - 105 * lamp.s;
        ctx.globalAlpha = Math.min(1, 0.5 * now.spill) * now.room; ctx.drawImage(sprites.warm, lx - lr, ly - lr, lr * 2, lr * 2);
        ctx.globalAlpha = Math.min(1, 0.7 * now.lamp) * now.room; ctx.drawImage(sprites.warm, lx - lr * 0.32, ly - lr * 0.32, lr * 0.64, lr * 0.64);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = now.room; ctx.drawImage(room.dark, rx, ry, rw, rh);
      if (ry > 0 && !narrow) { // the sill is below the screen: the posts still reach the top
        ctx.fillStyle = '#040817';
        POSTS.forEach(function (f) { ctx.fillRect(rx + (50 + f * W - 4.5) * zoom, 0, 9 * zoom, ry + 1); });
      }
      if (now.phone > 0.01) { ctx.globalAlpha = now.phone * now.room; ctx.drawImage(room.phone, rx, ry, rw, rh); }
      if (now.spill > 0.01) { ctx.globalAlpha = Math.min(1, now.spill) * now.room; ctx.drawImage(room.lamp, rx, ry, rw, rh); }
      if (now.lamp > 0.01) {
        var sh = room.shade, at = lampShape();
        ctx.globalAlpha = Math.min(1, now.lamp) * now.room;
        ctx.drawImage(sh, rx + (at.x + 50 - 56 * at.s) * zoom, ry + (H - 152 * at.s) * zoom, sh.w * zoom, sh.h * zoom);
      }
    }
    ctx.globalAlpha = 1;
  }

  // The answer leaves the phone as a small light and lands in a window.
  function drawFlight(f) {
    var spot = spots[f.i], l = layers[2];
    var tx = spot.x - l.pad + pointer.x * l.depth + spot.w / 2, ty = now.base * H - l.height + spot.y + spot.h / 2;
    var cx = (f.x + tx) / 2 + (tx - f.x) * 0.1, cy = Math.min(f.y, ty) - (narrow ? 60 : 130);
    ctx.globalCompositeOperation = 'lighter';
    for (var k = 0; k < 44; k++) {
      var t = f.t - k * 0.008;
      if (t < 0 || t > 1) continue;
      t = 1 - Math.pow(1 - t, 1.9);
      var u = 1 - t, x = u * u * f.x + 2 * u * t * cx + t * t * tx, y = u * u * f.y + 2 * u * t * cy + t * t * ty;
      var size = (k ? 9 - k * 0.16 : 20) * (narrow ? 0.8 : 1.15);
      ctx.globalAlpha = k ? 0.32 * (1 - k / 44) : 1;
      ctx.drawImage(sprites.agent, x - size, y - size, size * 2, size * 2);
      if (!k) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- time ----------
  function tick(time) {
    frame = 0;
    if (asleep || document.hidden) return;
    var dt = Math.min(64, time - last || 16); last = time;
    Object.keys(now).forEach(function (k) {
      var gap = goal[k] - now[k];
      now[k] = Math.abs(gap) < 0.0005 ? goal[k] : now[k] + gap * (1 - Math.exp(-dt / SPEED[k]));
    });
    pointer.x += (pointer.gx - pointer.x) * (1 - Math.exp(-dt / 260));
    pointer.y += (pointer.gy - pointer.y) * (1 - Math.exp(-dt / 260));
    flights = flights.filter(function (f) {
      f.t += dt / 820;
      if (f.t >= 1) land(f.i);
      return f.t < 1.25;
    });
    spots.forEach(function (s) { if (s.flash) s.flash = Math.max(0, s.flash - dt / 700); });
    draw(time);
    watchSpeed(dt);
    next();
  }
  function land(i) { if (!spots[i].lit) { spots[i].lit = true; spots[i].flash = 1; } }
  function next() { if (!frame && !calm && !asleep) frame = requestAnimationFrame(tick); }

  // A slow computer gets a picture with fewer pixels instead of a stutter.
  var sum = 0, count = 0;
  function watchSpeed(dt) {
    if (slow > 1) return;
    sum += dt; count++;
    if (count < 90) return;
    if (sum / count > 27) { slow++; if (slow > 1) rebuild(); }
    sum = count = 0;
  }
  function rebuild() {
    var lit = spots.map(function (s) { return s.lit; });
    build();
    spots.forEach(function (s, i) { s.lit = lit[i]; s.flash = 0; });
    if (resized) resized();
    if (calm) still(); else next();
  }
  // Without motion: jump to the end and draw one picture.
  function still() {
    Object.keys(now).forEach(function (k) { now[k] = goal[k]; });
    spots.forEach(function (s, i) { if (marks[i]) { s.lit = true; } s.flash = 0; });
    flights = []; draw(0);
  }

  window.Scene = {
    init: function (el, noMotion, grain) {
      canvas = el; calm = noMotion; build();
      grain.style.backgroundImage = 'url(' + paintGrain() + ')';
      if (calm) still(); else next();
      var wait;
      window.addEventListener('resize', function () {
        // phone browsers change the height a little when their bars slide away: ignore that
        if (canvas.clientWidth === W && Math.abs(canvas.clientHeight - H) < 90) return;
        clearTimeout(wait); wait = setTimeout(rebuild, 120);
      });
      window.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse' || calm) return;
        pointer.gx = 1 - e.clientX / W * 2; pointer.gy = 1 - e.clientY / H * 2;
      }, { passive: true });
      document.addEventListener('visibilitychange', function () { last = 0; if (calm) still(); else next(); });
    },
    setCalm: function (on) { calm = on; if (calm) still(); else next(); },
    // to({ lamp: 1 }) moves there. jump({ hour: 7 }) is there at once.
    to: function (o) { if ('lamp' in o) o.spill = o.lamp; Object.keys(o).forEach(function (k) { goal[k] = o[k]; }); if (calm) still(); else next(); },
    jump: function (o) { if ('lamp' in o) o.spill = o.lamp; Object.keys(o).forEach(function (k) { goal[k] = now[k] = o[k]; }); if (calm) still(); else next(); },
    // the bulb flickers, the light in the room does not
    flick: function (v) { now.lamp = v; },
    // kind: 'wake', 'run' or 'stays'
    mark: function (i, kind) { marks[i] = kind; if (calm) still(); },
    send: function (i, x, y) { marks[i] = 'run'; if (calm) still(); else flights.push({ i: i, x: x, y: y, t: 0 }); },
    landAll: function () { flights = []; spots.forEach(function (s, i) { s.lit = !!marks[i]; }); if (calm) still(); },
    clear: function () { marks = []; flights = []; spots.forEach(function (s) { s.lit = false; s.flash = 0; }); if (calm) still(); },
    rest: function (on) { if (asleep === on) return; asleep = on; last = 0; next(); },
    onResize: function (fn) { resized = fn; }, // after the picture has its new size
    keepClear: function (o) { words = o; },
    narrow: function () { return W < 760; }
  };
})();
