/* Zeus hero storm, 30 Nov 2026.
   The logo itself is a plain <img> of the exact logo file and is never
   redrawn. This canvas only paints the sky around it: slow storm clouds
   and real jagged lightning with branches and flicker. No rings, no
   circles, no streaks. Respects prefers-reduced-motion (one still frame,
   no lightning) and pauses when the hero is off screen or the tab hides. */
(function () {
  'use strict';
  var canvas = document.getElementById('stormSky');
  if (!canvas || !canvas.getContext) return;
  var hero = canvas.parentNode;
  var ctx = canvas.getContext('2d');
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var W = 0, H = 0, clouds = [], running = false, raf = 0;
  var nextStrike = 0, strike = null;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function resize() {
    var r = hero.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.max(300, Math.round(r.width));
    H = Math.max(300, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildClouds();
    if (reduced) drawStill();
  }

  function buildClouds() {
    clouds = [];
    var n = Math.round(W / 90) + 10;
    for (var i = 0; i < n; i++) {
      var topBand = i % 3 !== 2; // most clouds ride in the top band, a few wisps lower
      clouds.push({
        x: rand(-0.1, 1.1) * W,
        y: topBand ? rand(-0.05, 0.34) * H : rand(0.35, 0.62) * H,
        r: rand(70, 210),
        v: rand(2, 7) * (Math.random() < 0.5 ? 1 : -1),
        shade: Math.random(),
        a: rand(0.35, 0.7)
      });
    }
  }

  function drawClouds(dt) {
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      c.x += c.v * dt;
      if (c.x - c.r > W) c.x = -c.r;
      if (c.x + c.r < 0) c.x = W + c.r;
      var dark = c.shade < 0.62;
      var col = dark ? '13,28,50' : (c.shade < 0.85 ? '33,60,96' : '52,84,124');
      var g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
      g.addColorStop(0, 'rgba(' + col + ',' + c.a + ')');
      g.addColorStop(0.65, 'rgba(' + col + ',' + (c.a * 0.45) + ')');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
    }
  }

  /* One jagged bolt path from (x, y) heading down, with midpoint
     displacement so it kinks like real lightning, never a straight line. */
  function boltPoints(x, y, len, angle, jag) {
    var pts = [{ x: x, y: y }];
    var steps = Math.max(6, Math.round(len / 22));
    var dx = Math.sin(angle), dy = Math.cos(angle);
    var px = -dy, py = dx; // perpendicular
    for (var i = 1; i <= steps; i++) {
      var t = i / steps;
      var off = (i === steps) ? 0 : rand(-jag, jag) * (1 - t * 0.4);
      pts.push({
        x: x + dx * len * t + px * off,
        y: y + dy * len * t + py * off
      });
    }
    return pts;
  }

  function makeStrike(now) {
    var x = rand(0.15, 0.95) * W;
    var y = rand(0.02, 0.14) * H;
    var len = rand(0.42, 0.66) * H;
    var main = boltPoints(x, y, len, rand(-0.06, 0.06), 16);
    var branches = [];
    var nb = 2 + Math.floor(Math.random() * 3);
    for (var i = 0; i < nb; i++) {
      var idx = 2 + Math.floor(Math.random() * (main.length - 4));
      var p = main[idx];
      var side = Math.random() < 0.5 ? -1 : 1;
      branches.push(boltPoints(p.x, p.y, len * rand(0.25, 0.45), side * rand(0.35, 0.6), 10));
    }
    strike = { start: now, dur: 460, x: x, y: y, main: main, branches: branches };
  }

  /* Flicker envelope: bright, dip, bright again, gone. Like a real strike. */
  function intensity(t) {
    if (t < 0.18) return 1;
    if (t < 0.34) return 0.25;
    if (t < 0.55) return 0.9;
    if (t < 0.75) return 0.45;
    return Math.max(0, 1 - (t - 0.75) / 0.25);
  }

  function strokePath(pts, width, style, blur) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowBlur = blur;
    ctx.stroke();
  }

  function drawStrike(now) {
    if (!strike) return;
    var t = (now - strike.start) / strike.dur;
    if (t >= 1) { strike = null; return; }
    var k = intensity(t);
    if (k <= 0.01) return;
    // soft flash in the cloud the bolt was born in
    var g = ctx.createRadialGradient(strike.x, strike.y, 0, strike.x, strike.y, W * 0.4);
    g.addColorStop(0, 'rgba(120,180,255,' + (0.20 * k) + ')');
    g.addColorStop(1, 'rgba(120,180,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.shadowColor = 'rgba(80,160,255,' + (0.9 * k) + ')';
    var paths = [strike.main].concat(strike.branches);
    for (var i = 0; i < paths.length; i++) {
      var w = i === 0 ? 1 : 0.55; // branches thinner than the main channel
      strokePath(paths[i], 8 * w, 'rgba(47,127,224,' + (0.22 * k) + ')', 26 * k);
      strokePath(paths[i], 3.4 * w, 'rgba(125,184,255,' + (0.65 * k) + ')', 18 * k);
      strokePath(paths[i], 1.6 * w, 'rgba(234,246,255,' + (0.95 * k) + ')', 10 * k);
    }
    ctx.shadowBlur = 0;
  }

  var last = 0;
  function frame(now) {
    if (!running) return;
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    ctx.clearRect(0, 0, W, H);
    drawClouds(dt);
    if (now >= nextStrike) { makeStrike(now); nextStrike = now + rand(3200, 8200); }
    drawStrike(now);
    raf = requestAnimationFrame(frame);
  }

  function drawStill() {
    ctx.clearRect(0, 0, W, H);
    drawClouds(0);
  }

  function start() {
    if (running || reduced) return;
    running = true;
    last = performance.now();
    nextStrike = last + 1100;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
  }

  resize();
  window.addEventListener('resize', resize);
  if (reduced) { drawStill(); return; }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      if (es[0].isIntersecting && !document.hidden) start(); else stop();
    }, { threshold: 0 }).observe(hero);
  } else { start(); }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else if ('IntersectionObserver' in window) { /* observer restarts it */ start(); }
  });
})();
