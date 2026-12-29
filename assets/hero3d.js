(function(){
  'use strict';
  var root = document.documentElement;
  var THEME = {"shadeA": "#0a4f9c", "shadeB": "#020b1a", "glow0": "rgba(3,149,252,.65)", "glow1": "rgba(2,110,230,.22)", "glow2": "rgba(0,60,160,0)", "ring": "#5ab4ff", "ring2": "#0395fc", "shard": "#4aa8ff", "arc": "#9fd2ff", "p0": "rgba(190,225,255,1)", "p1": "rgba(60,160,255,.7)", "p2": "rgba(0,80,200,0)"};
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* scroll reveal */
  var els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var rio = new IntersectionObserver(function(es){
      es.forEach(function(e){ if (e.isIntersecting){ e.target.classList.add('in'); rio.unobserve(e.target); } });
    }, {threshold:.15});
    els.forEach(function(el){ rio.observe(el); });
  } else { els.forEach(function(el){ el.classList.add('in'); }); }

  /* 3D hero */
  var host = document.getElementById('stage');
  if (!host) return;
  var hero = host.parentNode;
  if (!window.THREE) { root.classList.add('no3d'); return; }

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({antialias:true, alpha:true, powerPreference:'high-performance'});
  } catch (err) { root.classList.add('no3d'); return; }

  var mobile = Math.min(screen.width, screen.height) < 700 || /Mobi|Android/i.test(navigator.userAgent);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);

  var m = [null, 'assets/logo.webp'];

  function col(hex){ return new THREE.Color(hex).convertSRGBToLinear(); }

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0, 9);

  var rig = new THREE.Group();   // everything that tilts with the pointer
  scene.add(rig);

  var LOGO_H = 3.6, LOGO_W = LOGO_H * 651 / 1100;
  var shards = [], parts, partData, logoGroup, glow;
  var clouds = [], pulseStart = -10, lastT = 0, hoverCool = 0;
  var boltPlane, boltCtx, boltTex, boltT = -10, nextBolt = 3.2;

  function soft(size, stops){
    var c = document.createElement('canvas'); c.width = c.height = size;
    var g = c.getContext('2d'), r = size/2;
    var gr = g.createRadialGradient(r,r,0,r,r,r);
    stops.forEach(function(s){ gr.addColorStop(s[0], s[1]); });
    g.fillStyle = gr; g.fillRect(0,0,size,size);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  /* any failure in the 3D code drops back to the flat glowing logo, never a blank hero */
  function fail(err){
    try { stop(); } catch (e2) {}
    if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    root.classList.add('no3d');
    if (window.console) console.warn('3D hero disabled', err);
  }
  function showHero3d(){
    if (root.classList.contains('hero3d')) return;
    root.classList.add('hero3d');
    root.classList.remove('no3d');
  }
  function build(tex){
    try { buildScene(tex); } catch (err) { fail(err); }
  }
  function buildScene(tex){
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    /* extruded logo: a stack of the same cut-out plane, darkening toward the back */
    logoGroup = new THREE.Group();
    var N = 8, step = 0.04, geo = new THREE.PlaneGeometry(LOGO_W, LOGO_H);
    for (var i = N; i >= 0; i--){
      var t = i / N;
      var tint = i === 0 ? new THREE.Color(1,1,1) : col(THEME.shadeA).lerp(col(THEME.shadeB), t);
      var mat = new THREE.MeshBasicMaterial({map:tex, transparent:true, alphaTest:.5, color:tint});
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = -i * step;
      logoGroup.add(mesh);
    }
    logoGroup.position.z = N * step * 0.5;
    rig.add(logoGroup);

    /* glow behind the logo */
    glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: soft(256, [[0,THEME.glow0],[.4,THEME.glow1],[1,THEME.glow2]]),
      blending: THREE.AdditiveBlending, depthWrite:false, transparent:true }));
    glow.scale.set(9.5, 9.5, 1); glow.position.z = -1.2;
    rig.add(glow);

    /* storm clouds drifting behind the logo: big soft dark sprites, no rings anywhere */
    var cloudTex = soft(256, [[0,'rgba(26,52,88,.85)'],[.55,'rgba(16,34,60,.5)'],[1,'rgba(10,22,40,0)']]);
    var CN = mobile ? 5 : 6;
    for (var ci = 0; ci < CN; ci++){
      var cs = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, depthWrite:false, transparent:true, opacity:.5 + Math.random()*.35 }));
      var cw = 5 + Math.random()*6;
      cs.scale.set(cw, cw*.55, 1);
      cs.position.set((Math.random()-.5)*11, 1.2 + Math.random()*2.6, -2.5 - Math.random()*2);
      clouds.push({ o:cs, x0:cs.position.x, sp:.05 + Math.random()*.08, ph:Math.random()*6.28, b:cs.material.opacity });
      scene.add(cs);
    }

    /* floating wire shards */
    var SC = mobile ? 6 : 8;
    for (var s = 0; s < SC; s++){
      var sg = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.1 + Math.random()*0.16));
      var sm = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({color: col(THEME.shard), transparent:true, opacity:.35 + Math.random()*.4}));
      var ang = Math.random()*Math.PI*2, rad = 2.6 + Math.random()*2.6;
      sm.position.set(Math.cos(ang)*rad, Math.sin(ang)*rad*0.9, -1.2 + Math.random()*2.6);
      shards.push({o:sm, rx:(Math.random()-.5)*.02, ry:(Math.random()-.5)*.02, ph:Math.random()*6.28, sp:.4+Math.random()*.6, y0:sm.position.y});
      rig.add(sm);
    }

    /* realistic storm lightning: a canvas plane behind the logo. Each
       strike is drawn fresh with fractal branched bolts, a white hot core
       and a soft blue white glow, then flickered like a real strike. */
    var bc = document.createElement('canvas'); bc.width = 1024; bc.height = 512;
    boltCtx = bc.getContext('2d');
    boltTex = new THREE.CanvasTexture(bc); boltTex.encoding = THREE.sRGBEncoding;
    boltPlane = new THREE.Mesh(new THREE.PlaneGeometry(17, 8.5),
      new THREE.MeshBasicMaterial({ map: boltTex, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false }));
    boltPlane.position.set(0, .6, -1.8);
    boltPlane.frustumCulled = false;
    scene.add(boltPlane);

    /* drifting particles (outside the tilt rig so they parallax separately) */
    var PC = mobile ? 180 : 280;
    var pos = new Float32Array(PC*3); partData = [];
    for (var p = 0; p < PC; p++){
      pos[p*3] = (Math.random()-.5)*16; pos[p*3+1] = (Math.random()-.5)*9; pos[p*3+2] = -4 + Math.random()*7;
      partData.push(.15 + Math.random()*.45);
    }
    var pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    parts = new THREE.Points(pg, new THREE.PointsMaterial({
      size: mobile ? .09 : .075, map: soft(64, [[0,THEME.p0],[.35,THEME.p1],[1,THEME.p2]]),
      transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, opacity:.85 }));
    scene.add(parts);

    ready = true;               /* only now is it safe to draw */
    layout();
    start();
  }

  /* fractal bolt path: recursive midpoint displacement, so the channel
     kinks at every scale the way a real lightning channel does */
  function genBolt(x0, y0, x1, y1, disp, pts){
    var mx = (x0 + x1)/2 + (Math.random()-.5)*2*disp;
    var my = (y0 + y1)/2 + (Math.random()-.5)*disp*.6;
    if (disp < 4){ pts.push([x1, y1]); return pts; }
    genBolt(x0, y0, mx, my, disp*.55, pts);
    genBolt(mx, my, x1, y1, disp*.55, pts);
    return pts;
  }
  function strokeBolt(pts, w, style, blur){
    var g = boltCtx;
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.lineWidth = w; g.strokeStyle = style; g.lineJoin = 'round'; g.lineCap = 'round';
    g.shadowBlur = blur; g.stroke(); g.shadowBlur = 0;
  }
  /* branches taper as they leave the main channel, like real leaders */
  function strokeTapered(pts, w0, style, blur){
    var g = boltCtx;
    g.strokeStyle = style; g.lineJoin = 'round'; g.lineCap = 'round'; g.shadowBlur = blur;
    for (var i = 1; i < pts.length; i++){
      var u = i / (pts.length - 1);
      g.beginPath(); g.moveTo(pts[i-1][0], pts[i-1][1]); g.lineTo(pts[i][0], pts[i][1]);
      g.lineWidth = Math.max(.5, w0 * (1 - u * .78)); g.stroke();
    }
    g.shadowBlur = 0;
  }
  function boltGap(){ return Math.random() < .16 ? .4 + Math.random()*.9 : 3 + Math.random()*5.5; }
  function fireBolt(){
    if (!boltCtx) return;
    var g = boltCtx, W = bc.width, H = bc.height;
    g.clearRect(0, 0, W, H);
    var sheet = Math.random() < .22;               /* cloud to cloud sheet flash */
    var x = W * (.06 + Math.random()*.88);
    var yEnd = sheet ? H*(.18 + Math.random()*.22) : H*(.6 + Math.random()*.3);
    var main = genBolt(x, -40, x + (Math.random()-.5)*130, yEnd, 60, [[x, -40]]);
    /* a broad wash of light lifts the whole sky, the way a real strike
       caught on camera blows out the frame around the channel */
    var wash = g.createLinearGradient(0, 0, 0, H);
    wash.addColorStop(0, 'rgba(120,170,255,.16)'); wash.addColorStop(.55, 'rgba(90,140,255,.05)'); wash.addColorStop(1, 'rgba(90,140,255,0)');
    g.fillStyle = wash; g.fillRect(0, 0, W, H);
    /* localised light blooming inside the cloud around the strike */
    var fg = g.createRadialGradient(x, 40, 0, x, 40, sheet ? 490 : 390);
    fg.addColorStop(0, 'rgba(165,205,255,.55)'); fg.addColorStop(.5, 'rgba(130,175,255,.18)'); fg.addColorStop(1, 'rgba(130,175,255,0)');
    g.fillStyle = fg; g.fillRect(0, 0, W, H);
    var paths = [{ pts: main, w: 1 }];
    if (Math.random() < .35){                      /* restrike echo down a near identical channel */
      var ex = 5 + Math.random()*5;
      paths.push({ pts: main.map(function(p){ return [p[0] + ex, p[1]]; }), w: .38 });
    }
    var nb = 3 + Math.floor(Math.random()*4);
    for (var b = 0; b < nb; b++){
      var idx = Math.floor(main.length * (.22 + Math.random()*.5));
      var p = main[Math.min(idx, main.length-1)];
      var side = Math.random() < .5 ? -1 : 1;
      paths.push({ pts: genBolt(p[0], p[1], p[0] + side*(45 + Math.random()*150), p[1] + 85 + Math.random()*150, 28, [[p[0], p[1]]]), w: .5 });
    }
    /* the faint stepped leader that feels its way down before the return stroke */
    g.save(); g.setLineDash([8, 13]);
    strokeBolt(main, 1.5, 'rgba(170,160,255,.13)', 0);
    g.restore();
    for (var i = 0; i < paths.length; i++){
      var P = paths[i], w = P.w;
      strokeBolt(P.pts, 13*w, 'rgba(140,120,255,.07)', 20);   /* violet fringe */
      strokeBolt(P.pts, 10*w, 'rgba(70,130,255,.10)', 17);    /* outer glow */
      strokeBolt(P.pts, 4.5*w,  'rgba(120,180,255,.30)', 14);   /* blue white halo */
      if (w < 1){
        strokeTapered(P.pts, 2.3*w, 'rgba(190,220,255,.8)', 9);
        strokeTapered(P.pts, 1.2*w, 'rgba(255,255,255,.95)', 5);
      } else {
        strokeBolt(P.pts, 2*w,   'rgba(190,220,255,.8)', 9); /* inner channel */
        strokeBolt(P.pts, 1.1*w, 'rgba(255,255,255,.98)', 5);/* white hot core */
      }
    }
    boltTex.needsUpdate = true;
    boltT = lastT;
  }
  /* flicker envelope of a real strike: hard flash, dip, restrike, fade */
  var FLICK = [[0,1],[.08,.1],[.16,.95],[.3,.28],[.42,.8],[.55,.3],[.72,.12],[1,0]];
  function flickK(t){
    for (var i = 1; i < FLICK.length; i++){
      if (t <= FLICK[i][0]){
        var a = FLICK[i-1], b = FLICK[i];
        return a[1] + (b[1]-a[1]) * ((t - a[0]) / (b[0] - a[0]));
      }
    }
    return 0;
  }

  /* a strike: a real bolt in the sky and the logo pulses with energy */
  function strike(){
    if (!ready || reduce) return;
    fireBolt();
    nextBolt = lastT + boltGap();
    pulseStart = lastT;
  }

  /* sizing */
  function layout(){
    if (!logoGroup) return;
    var w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    var vh = 2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.position.z, vw = vh*camera.aspect;
    if (camera.aspect < 1.05){            /* portrait: fit the logo between the menu and the headline */
      var copy = hero.querySelector('.hero-copy .in');
      var topPx = 78;
      var botPx = copy ? copy.getBoundingClientRect().top - hero.getBoundingClientRect().top - 14 : h*.5;
      var availPx = Math.max(150, botPx - topPx);
      var wpp = vh / h;                   /* world units per screen pixel */
      var s = Math.max(.34, Math.min(.95, availPx*wpp/(LOGO_H*1.1), vw/3.4));
      rig.scale.setScalar(s);
      rig.position.set(0, (h/2 - (topPx + availPx/2)) * wpp, 0);
    } else {                              /* landscape: logo on the right */
      var s2 = Math.min(1.05, vh/6.2);
      rig.scale.setScalar(s2);
      rig.position.set(vw*.24, vh*.02, 0);
    }
    base.x = rig.position.x; base.y = rig.position.y;
    if (!running) { try { draw(0); } catch (err) { fail(err); } }
  }
  var base = {x:0, y:0};

  /* pointer tilt */
  var px = 0, py = 0;
  window.addEventListener('pointermove', function(e){
    px = (e.clientX / window.innerWidth - .5) * 2;
    py = (e.clientY / window.innerHeight - .5) * 2;
  }, {passive:true});

  /* render loop */
  var ready = false, running = false, raf = 0, inView = true, t0 = performance.now(), last = t0;
  function draw(t){
    lastT = t;
    var dy = Math.sin(t*.5)*.12, dx = Math.cos(t*.4)*.04;
    if (!reduce){
      rig.rotation.y += ((px*.5 + dy) - rig.rotation.y) * .06;
      rig.rotation.x += ((py*.28 + dx) - rig.rotation.x) * .06;
    }
    logoGroup.position.y = Math.sin(t*.9)*.07;
    var pe = (t - pulseStart) / .38, pk = (pe >= 0 && pe < 1) ? Math.sin(Math.PI * pe) : 0;
    logoGroup.scale.setScalar(1 + .07 * pk);
    glow.material.opacity = Math.min(1, .85 + Math.sin(t*1.3)*.15 + .3 * pk);
    glow.scale.set(9.5 + 2.4 * pk, 9.5 + 2.4 * pk, 1);
    clouds.forEach(function(c){ c.o.position.x = c.x0 + Math.sin(t * c.sp + c.ph) * .8; });

    shards.forEach(function(s){
      s.o.rotation.x += s.rx; s.o.rotation.y += s.ry;
      s.o.position.y = s.y0 + Math.sin(t*s.sp + s.ph)*.25;
    });

    if (!reduce && t > nextBolt){ fireBolt(); nextBolt = t + boltGap(); }
    var bk = (t - boltT) < .8 ? flickK(Math.max(0, (t - boltT) / .8)) : 0;
    if (boltPlane) boltPlane.material.opacity = bk;
    if (glow) glow.material.opacity = Math.min(1, glow.material.opacity + bk*.3);
    clouds.forEach(function(c){ c.o.material.opacity = Math.min(1, c.b + bk*.5); });

    var arr = parts.geometry.attributes.position.array;
    for (var i = 0; i < partData.length; i++){
      arr[i*3+1] += partData[i]*.006;
      if (arr[i*3+1] > 4.6) arr[i*3+1] = -4.6;
    }
    parts.geometry.attributes.position.needsUpdate = true;
    parts.rotation.y = rig.rotation.y*.35;

    /* ease the logo away as the page scrolls */
    var sc = Math.min(1, window.scrollY / Math.max(1, hero.offsetHeight));
    rig.position.y = base.y + sc*1.2;

    renderer.render(scene, camera);
  }
  var frameMs = 1000 / 30, lastFrame = 0;
  function loop(now){
    raf = requestAnimationFrame(loop);
    if (now - lastFrame < frameMs) return;
    lastFrame = now;
    try {
      draw((now - t0)/1000);
      showHero3d();
    } catch (err) { fail(err); }
  }
  function start(){
    if (!ready) return;
    if (reduce){ try { draw(0); showHero3d(); } catch (err) { fail(err); } return; }
    if (running || !inView || document.hidden) return;
    running = true; lastFrame = 0; raf = requestAnimationFrame(loop);
  }
  function stop(){ running = false; cancelAnimationFrame(raf); }

  if ('IntersectionObserver' in window){
    new IntersectionObserver(function(es){
      inView = es[0].isIntersecting;
      if (inView){ layout(); start(); } else { stop(); }
    }, {threshold:0}).observe(hero);
  }
  /* watchdog: if the GPU context dies or the loop stalls while the hero is
     on screen, drop to the flat fallback logo instead of a blank hero */
  setInterval(function(){
    if (!ready || root.classList.contains('no3d')) return;
    try {
      var gl = renderer.getContext();
      if (gl && gl.isContextLost()){ fail(new Error('webgl context lost')); return; }
    } catch (e) { fail(e); return; }
    if (inView && !document.hidden && !running && !reduce) start();
  }, 1200);
  document.addEventListener('visibilitychange', function(){ document.hidden ? stop() : start(); });
  var rt; window.addEventListener('resize', function(){ clearTimeout(rt); rt = setTimeout(layout, 80); });
  window.addEventListener('load', function(){ layout(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ layout(); });

  /* a lost GPU context should fall back to the flat logo instead of a blank hero */
  renderer.domElement.addEventListener('webglcontextlost', function(e){ e.preventDefault(); stop(); root.classList.add('no3d'); });

  host.addEventListener('pointerdown', function(){ strike(); });
  var hv = new THREE.Vector3();
  window.addEventListener('pointermove', function(e){
    if (!ready || reduce || !logoGroup) return;
    var r = host.getBoundingClientRect();
    if (!r.width || e.clientY < r.top || e.clientY > r.bottom) { host.style.cursor = ''; return; }
    hv.copy(rig.position).project(camera);
    var sx = (hv.x * .5 + .5) * r.width + r.left, sy = (-hv.y * .5 + .5) * r.height + r.top;
    var near = Math.hypot(e.clientX - sx, e.clientY - sy) < Math.min(r.width, r.height) * .34;
    host.style.cursor = near ? 'pointer' : '';
    if (near && performance.now() > hoverCool){ hoverCool = performance.now() + 1600; strike(); }
  }, {passive:true});

  new THREE.TextureLoader().load(m[1], build, undefined, function(){ root.classList.add('no3d'); });
})();