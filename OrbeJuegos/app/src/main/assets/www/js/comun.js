/*
 * Orbe Juegos — motor común: render 3D (three.js), texturas hechas por código, sonido sintetizado,
 * partículas, entrada táctil y utilidades de interfaz. Todo funciona sin internet.
 */
(function () {
  'use strict';
  const OJ = window.OJ = {};
  const Q = OJ.Q = new URLSearchParams(location.search);
  OJ.N = window.AndroidJuegos || null;

  /* ---------- guardado en el teléfono ---------- */
  OJ.store = {
    get(k, d) { try { const v = localStorage.getItem('juegos.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('juegos.' + k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } }
  };
  OJ.cfg = Object.assign({ sonido: true, vibrar: true }, OJ.store.get('cfg', {}));
  OJ.guardarCfg = () => OJ.store.set('cfg', OJ.cfg);

  /* ---------- azar con semilla (las texturas salen siempre iguales) ---------- */
  let seed = 11;
  const rnd = OJ.rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  OJ.semilla = s => { seed = s; };
  OJ.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  OJ.gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v); };

  /* ---------- ayudas de three.js ---------- */
  OJ.V = (x, y, z) => new THREE.Vector3(x, y, z);
  OJ.std = o => new THREE.MeshStandardMaterial(o);
  /* Calidad alta: en celulares con memoria suficiente cada textura se pinta al doble de resolución (mismo dibujo, más nítido).
     Las texturas que trabajan píxel por píxel (ImageData) se dejan iguales. */
  OJ.tex = function (w, h, draw, rx, ry) {
    let k = OJ.TEXMAX ? Math.min(2, OJ.TEXMAX / Math.max(w, h)) : 1;
    if (k <= 1 || /ImageData/.test(draw.toString())) k = 1;
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d'); if (k !== 1) g.scale(k, k); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = OJ.aniso || 4;
    if (rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
    return t;
  };
  OJ.planks = (a, b, line, n) => (g, w, h) => {
    const ph = h / n;
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(0, i * ph, w, ph); g.fillStyle = line; g.fillRect(0, i * ph + ph - 2, w, 2); }
    for (let k = 0; k < 700; k++) { g.fillStyle = 'rgba(30,15,5,' + (rnd() * .16).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, rnd() * 90 + 10, 1 + rnd()); }
  };
  OJ.noise = (base, spots, n, rmax) => (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let k = 0; k < n; k++) { g.fillStyle = spots[k % spots.length]; g.beginPath(); g.arc(rnd() * w, rnd() * h, rnd() * rmax + .4, 0, 6.3); g.fill(); }
  };
  OJ.signTex = (text, bg, border, fg, font) => OJ.tex(1024, 240, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = border; g.lineWidth = 12; g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = fg; let px = parseInt(font.match(/(\d+)px/)[1], 10); g.font = font;
    while (g.measureText(text).width > w - 110 && px > 40) { px -= 4; g.font = font.replace(/\d+px/, px + 'px'); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 6);
  });
  OJ.dotTex = OJ.tex(128, 128, g => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  OJ.dotTex._fija = true;
  OJ.mesh = function (parent, geo, mat, pos, shadow) {
    const m = new THREE.Mesh(geo, mat); if (pos) m.position.copy(pos);
    if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; }
    parent.add(m); return m;
  };
  OJ.sprite = function (parent, color, pos, scale, opacity, additive) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: OJ.dotTex, color, transparent: true, opacity, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.copy(pos); s.scale.setScalar(scale); parent.add(s); return s;
  };
  /* Guirnalda de bombillos y banderines con los colores de Colombia */
  OJ.guirnalda = function (scene, y, x0, x1, z, sag) {
    const cols = [0xffd34d, 0xff5a5a, 0x5ad1ff, 0x7dff7a, 0xff9a3c], flagCols = [0xfcd116, 0xfcd116, 0x003893, 0xce1126], wire = [];
    const tri = new THREE.Shape(); tri.moveTo(-0.11, 0); tri.lineTo(0.11, 0); tri.lineTo(0, -0.24); tri.lineTo(-0.11, 0);
    const triG = new THREE.ShapeGeometry(tri), bG = new THREE.SphereGeometry(0.06, 10, 10), n = 22;
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = x0 + (x1 - x0) * u, yy = y - sag * 4 * u * (1 - u);
      wire.push(OJ.V(x, yy, z));
      if (i % 2 === 0) {
        const c = cols[(i / 2) % 5];
        const b = OJ.mesh(scene, bG, new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), OJ.V(x, yy - 0.09, z), false);
        OJ.sprite(scene, c, b.position, 0.42, 0.45, true);
      } else {
        const f = OJ.mesh(scene, triG, OJ.std({ color: flagCols[i % 4], side: THREE.DoubleSide, roughness: .8 }), OJ.V(x, yy, z + 0.01), false);
        f.rotation.z = (rnd() - .5) * .15;
      }
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicMaterial({ color: 0x1a1a1a })));
  };

  /*
   * Reflejos realistas: arma un "estudio" (cielo en degradado + paneles de luz) y lo convierte en mapa de entorno.
   * Todos los materiales estándar de la escena lo reflejan (bolas, fichas, metal, barniz).
   *   OJ.entorno(scene, '#arriba', '#abajo', [{ p: [x, y, z], w, h, c: 0xffffff, f: 4 }, ...])   f = fuerza de la luz
   */
  OJ.entorno = function (scene, arriba, abajo, luces) {
    const s = new THREE.Scene();
    const fondo = OJ.tex(16, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, arriba); gr.addColorStop(1, abajo); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, map: fondo })));
    (luces || []).forEach(l => {
      const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.set(l.c || 0xffffff).multiplyScalar(l.f || 3);
      const q = new THREE.Mesh(new THREE.PlaneGeometry(l.w, l.h), m); q.position.set(l.p[0], l.p[1], l.p[2]); q.lookAt(0, 0, 0); s.add(q);
    });
    const pm = new THREE.PMREMGenerator(OJ.R), rt = pm.fromScene(s, 0.03);
    scene.environment = rt.texture; scene.userData.envRT = rt; pm.dispose(); OJ.liberar(s);
  };
  /* Caja con bordes redondeados (fichas de dominó, dados). Conserva las 6 caras para usar un material por cara. */
  OJ.cajaRedonda = function (w, h, d, radio, seg) {
    const g = new THREE.BoxGeometry(w, h, d, seg || 5, seg || 5, seg || 5), pos = g.attributes.position, nor = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3();
    const hx = w / 2 - radio, hy = h / 2 - radio, hz = d / 2 - radio;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
      v.sub(c); if (v.lengthSq() < 1e-12) v.fromBufferAttribute(nor, i); v.normalize();
      nor.setXYZ(i, v.x, v.y, v.z); pos.setXYZ(i, c.x + v.x * radio, c.y + v.y * radio, c.z + v.z * radio);
    }
    return g;
  };

  /* ---------- partículas (chispas) ---------- */
  OJ.Chispas = function (scene, n, color, size) {
    this.n = n; this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.vida = 0; this.dur = 1;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({ color, size, map: OJ.dotTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.visible = false; scene.add(this.pts);      // quietas no se dibujan
  };
  OJ.Chispas.prototype.explotar = function (p, bias, vmin, vmax, dur) {
    for (let i = 0; i < this.n; i++) {
      let x = Math.random() - .5, y = Math.random() - .5, z = Math.random() - .5; const l = Math.hypot(x, y, z) || 1, s = (vmin + Math.random() * (vmax - vmin)) / l;
      this.vel[i * 3] = x * s + bias.x; this.vel[i * 3 + 1] = y * s + bias.y; this.vel[i * 3 + 2] = z * s + bias.z;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    }
    this.vida = 1; this.dur = dur || 1.1; this.pts.visible = true;
  };
  OJ.Chispas.prototype.update = function (dt) {
    if (this.vida <= 0) return;
    this.vida -= dt / this.dur;
    if (this.vida <= 0) { this.pts.visible = false; return; }
    for (let i = 0; i < this.n; i++) {
      this.vel[i * 3 + 1] -= 5.5 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.mat.opacity = Math.max(0, this.vida);
  };

  /*
   * Texturas fotográficas (Poly Haven, CC0) en img/tex/<nombre>_diff|nor|rough|ao.jpg.
   * OJ.foto('brown_mud', 4) → { map, normalMap, roughnessMap, aoMap } listas para MeshStandardMaterial, repetidas 4 veces.
   * Los mapas que no existan quedan en null. OJ.TEX_FOTO dice cuáles hay (img/tex/lista.js no hace falta: se intenta cargar).
   * Ojo: aoMap necesita uv2 en la geometría (geo.setAttribute('uv2', geo.attributes.uv)).
   */
  const texLoader = new THREE.TextureLoader();
  OJ.foto = function (nombre, rx, ry, opc) {
    opc = opc || {}; ry = ry == null ? rx : ry;
    const una = (k, color) => {
      if (opc['sin_' + k]) return null;
      const t = texLoader.load('img/tex/' + nombre + '_' + k + '.jpg', undefined, undefined, () => { t.image = null; });
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1);
      t.anisotropy = OJ.aniso || 4; if (color) t.encoding = THREE.sRGBEncoding;
      return t;
    };
    return { map: una('diff', true), normalMap: una('nor'), roughnessMap: una('rough'), aoMap: opc.ao ? una('ao') : null };
  };
  /* material listo con la foto: OJ.matFoto('brown_mud', 4, { roughness: 1, normalScale: 1.2, color: 0xffffff }) */
  OJ.matFoto = function (nombre, rep, o) {
    o = o || {}; const f = OJ.foto(nombre, rep, o.repY, o);
    const m = new (o.fisico ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ map: f.map, normalMap: f.normalMap, roughnessMap: f.roughnessMap, aoMap: f.aoMap,
      roughness: o.roughness == null ? 1 : o.roughness, metalness: o.metalness || 0, color: o.color == null ? 0xffffff : o.color });
    if (f.normalMap) m.normalScale.set(o.normalScale || 1, o.normalScale || 1);      // Poly Haven nor_gl = convención OpenGL, la de three.js
    if (o.fisico) { m.clearcoat = o.clearcoat == null ? 1 : o.clearcoat; m.clearcoatRoughness = o.clearcoatRoughness == null ? .12 : o.clearcoatRoughness; }
    return m;
  };

  /* ---------- render y bucle ---------- */
  const cv = document.getElementById('c');
  const R = OJ.R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('captura') });
  /* Calidad: los celulares con 4 GB de memoria o más (y GPU con texturas de 8K) van en alta: el doble de píxeles,
     texturas al doble de resolución y sombras más finas. Si el celular se pone lento, medir() baja la calidad sola. */
  const mem = navigator.deviceMemory || 4;
  OJ.HD = !Q.has('sd') && mem >= 4 && R.capabilities.maxTextureSize >= 8192;
  OJ.TEXMAX = OJ.HD ? (mem >= 8 ? 4096 : 2048) : 0;      // texturas de 4K solo en celulares con 8 GB
  /* Nitidez: se dibuja a la resolución real de la pantalla (hasta 3x), como máximo ~6,5 millones de píxeles por cuadro en
     alta y ~3,2 millones en los demás. «techo» es lo que este celular ha demostrado que aguanta (se guarda). */
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const maxPr = Math.max(1, Math.min(dpr, OJ.HD ? 2.75 : 2, Math.sqrt((OJ.HD ? 4.6e6 : 2.6e6) / Math.max(1, window.innerWidth * window.innerHeight))));
  // arranca en 2x (o menos) y solo sube si el celular demuestra que va fluido; lo que aguanta cada celular se guarda
  let techo = Math.max(1, Math.min(maxPr, OJ.store.get('pr8', Math.min(maxPr, 1.75))));
  let pr = Q.get('dpr') ? Math.max(1, Math.min(window.devicePixelRatio || 1, +Q.get('dpr'))) : techo;
  OJ.aniso = Math.min(OJ.HD ? 8 : 4, R.capabilities.getMaxAnisotropy());      // filtrado de texturas: nítido sin pasarse
  R.setPixelRatio(pr);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping;
  let cur = null, last = 0;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight; OJ.W = w; OJ.H = h; R.setSize(w, h, false);
    if (cur) { cur.cam.aspect = w / h; if (cur.resize) cur.resize(w, h); cur.cam.updateProjectionMatrix(); }
  }
  window.addEventListener('resize', resize);
  OJ.liberar = function (scene) {
    scene.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach(m => { ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'bumpMap', 'emissiveMap', 'alphaMap'].forEach(k => { if (m[k] && !m[k]._fija) m[k].dispose(); }); m.dispose(); });
    });
    if (scene.background && scene.background.isTexture) scene.background.dispose();
    if (scene.userData.envRT) { scene.userData.envRT.dispose(); scene.userData.envRT = null; scene.environment = null; }
  };
  OJ.setGame = function (g) {
    if (cur && cur.dispose) cur.dispose();
    cur = g; OJ.juego = g;
    if (g && OJ.fondo) {
      const f = g.demo ? ['musica_menu', .3] : (g.fondo || FONDO_JUEGO[g.nombre] || [null]);
      OJ.fondo(f[0], f[1]);
    }
    if (g) {
      R.toneMappingExposure = g.exposure || 1;
      g.scene.traverse(o => {
        if (!o.isLight || !o.castShadow) return;
        if (o.shadow.radius < 1.8) o.shadow.radius = 1.8;
        if (OJ.HD) { const s = Math.min(OJ.TEXMAX, o.shadow.mapSize.x * 2); o.shadow.mapSize.set(s, s); }     // sombras el doble de finas
      });
      resize();
      try { R.compile(g.scene, g.cam); } catch (e) { /* se compilan al dibujar */ }      // prepara los efectos antes de jugar: sin tirones al empezar
      calentando = 2;
    }
  };
  /*
   * Calidad automática para que nunca se ponga lento: si hay cuadros lentos seguidos (menos de ~38 por segundo) baja la
   * resolución un poquito (y al final las sombras); si después anda fluido 20 s seguidos, la vuelve a subir, hasta que
   * encuentra el punto justo de ese celular. Los primeros 2 s de cada juego no cuentan (se están preparando texturas).
   */
  let lento = 0, bien = 0, calentando = 2, ultimo = '', noSube = false, prom = 0.016;
  function poner(nuevo) { pr = nuevo; techo = nuevo; OJ.store.set('pr8', nuevo); R.setPixelRatio(pr); resize(); }
  function medir(real) {
    if (Q.has('dpr')) return;
    if (calentando > 0) { calentando -= Math.min(real, 0.1); return; }
    if (real > 0.5) return;
    prom += (real - prom) * 0.1;
    if (real > 0.026) { lento += real; bien = 0; } else { lento = Math.max(0, lento - real * 0.5); bien += real; }
    if (lento >= 0.9) {                              // reacciona rápido; si va muy lento (menos de ~22 cuadros por segundo) baja el doble
      lento = 0; bien = 0;
      if (ultimo === 'sube') noSube = true;          // al subir se volvió lento: ese era el límite
      ultimo = 'baja';
      if (pr > 1) poner(Math.max(1, pr - (prom > 0.045 ? 0.5 : 0.25)));
      else if (R.shadowMap.enabled) { R.shadowMap.enabled = false; if (cur) cur.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
    } else if (bien > 20 && !noSube && pr < maxPr) { bien = 0; ultimo = 'sube'; poner(Math.min(maxPr, pr + 0.25)); }
  }
  /* Las sombras se recalculan un cuadro sí y otro no: casi no se nota y ahorra mucho en el celular */
  R.shadowMap.autoUpdate = false; let cuadro = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const real = (t - last) / 1000, dt = Math.min(real, 0.05); last = t;
    if (cur && !OJ.pausado) { cur.update(dt); R.shadowMap.needsUpdate = (cuadro++ & 1) === 0; R.render(cur.scene, cur.cam); medir(real); }
  }
  /* Para pruebas: adelanta el juego sin esperar al reloj */
  OJ.avanzar = function (seg) { const n = Math.round(seg * 60); for (let i = 0; i < n && cur; i++) cur.update(1 / 60); if (cur) { R.shadowMap.needsUpdate = true; R.render(cur.scene, cur.cam); } };
  OJ.iniciar = function () { resize(); requestAnimationFrame(frame); };

  /* ---------- entrada táctil sobre el lienzo ---------- */
  OJ.input = null;
  let ptr = null;
  cv.addEventListener('pointerdown', e => { if (ptr != null || !OJ.input) return; ptr = e.pointerId; try { cv.setPointerCapture(ptr); } catch (x) { /* */ } OJ.audio(); if (OJ.input.down) OJ.input.down(e.clientX, e.clientY); });
  cv.addEventListener('pointermove', e => { if (e.pointerId === ptr && OJ.input && OJ.input.move) OJ.input.move(e.clientX, e.clientY); });
  const fin = e => { if (e.pointerId !== ptr) return; ptr = null; if (OJ.input && OJ.input.up) OJ.input.up(e.clientX, e.clientY); };
  cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);

  /* ---------- sonido sintetizado (Web Audio) ---------- */
  let ac = null, master = null, ruidoBuf = null;
  OJ.audio = function () {
    if (!OJ.cfg.sonido || OJ.mudo) return null;
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
        ruidoBuf = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
        const d = ruidoBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        setTimeout(() => OJ.precargarSonidos && OJ.precargarSonidos(), 0);      // las grabaciones cargan apenas hay sonido
      } catch (e) { ac = null; return null; }
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  function tono(f0, f1, dur, vol, type, t0) {
    const a = OJ.audio(); if (!a) return;
    const t = a.currentTime + (t0 || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function ruido(dur, vol, fq, q, type, f1, t0) {
    const a = OJ.audio(); if (!a) return;
    const t = a.currentTime + (t0 || 0), s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = ruidoBuf; s.loop = true; f.type = type || 'lowpass'; f.frequency.setValueAtTime(fq, t); f.Q.value = q || 1;
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  OJ.snd = {
    toque() { tono(620, 900, .07, .12, 'sine'); },
    bola(v) { const k = OJ.clamp(v / 3, .08, 1); tono(2600, 1700, .03, .3 * k, 'triangle'); ruido(.035, .3 * k, 3800, 1.5, 'bandpass'); },
    banda(v) { const k = OJ.clamp(v / 3, .1, 1); tono(170, 80, .1, .32 * k, 'sine'); ruido(.06, .14 * k, 600, 1, 'lowpass'); },
    taco(v) { const k = OJ.clamp(v, .25, 1); tono(1000, 380, .05, .32 * k, 'triangle'); ruido(.04, .3 * k, 2000, 1, 'bandpass'); },
    silbido() { ruido(.75, .07, 500, 2.5, 'bandpass', 2200); },
    greda() { ruido(.2, .55, 420, .8, 'lowpass', 120); tono(130, 48, .2, .55, 'sine'); },
    tabla() { tono(330, 150, .12, .4, 'square'); ruido(.08, .3, 1200, 1, 'bandpass'); },
    metal() { tono(2100, 2050, .5, .16, 'sine'); tono(3150, 3100, .35, .1, 'sine'); tono(1380, 1350, .4, .1, 'sine'); },
    mecha() {
      ruido(.55, 1, 2400, .7, 'lowpass', 160); tono(170, 32, .55, .9, 'sine'); tono(90, 30, .4, .6, 'square');
      for (let i = 0; i < 9; i++) ruido(.03, .25, 3000 + Math.random() * 3000, 2, 'bandpass', 0, .12 + Math.random() * .5);
    },
    punto() { [523, 659, 784, 1047].forEach((f, i) => tono(f, f, .16, .2, 'triangle', i * .08)); },
    gana() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tono(f, f, .2, .22, 'triangle', i * .11)); ruido(1.6, .12, 2500, .5, 'bandpass', 3500, .2); },
    pierde() { [392, 349, 311, 262].forEach((f, i) => tono(f, f * .97, .26, .18, 'sine', i * .16)); },
    falla() { tono(260, 180, .2, .14, 'sine'); },
    tronera() { tono(150, 60, .22, .5, 'sine'); ruido(.12, .25, 700, 1, 'lowpass'); },
    dado() { for (let i = 0; i < 5; i++) ruido(.03, .22, 2500 + Math.random() * 1500, 2, 'bandpass', 0, i * .07 + Math.random() * .02); },
    ficha() { tono(520, 300, .07, .25, 'triangle'); ruido(.03, .2, 1800, 1, 'bandpass'); },
    gallina(k) { k = k == null ? 1 : k; [0, .09, .18].forEach((d, i) => tono(820 + i * 70, 560, .07, .09 * k, 'square', d)); tono(1150, 520, .38, .1 * k, 'sawtooth', .3); ruido(.45, .12 * k, 1600, 1.2, 'bandpass', 900, .25); },
    publico(k) { k = k == null ? 1 : k; ruido(1.4, .2 * k, 900, .5, 'bandpass', 1500); ruido(1.1, .12 * k, 2600, .7, 'bandpass', 1900, .12); },
    uy() { ruido(.7, .22, 520, 1.6, 'bandpass', 300); tono(320, 230, .55, .05, 'sine'); },
    come() { tono(300, 90, .25, .4, 'sawtooth'); ruido(.2, .3, 900, 1, 'lowpass'); }
  };
  /*
   * Sonidos grabados: si existe una grabación para el sonido (lista en OJ.SONIDOS, js/sonidos.js, archivos en audio/),
   * se toca una al azar con un poquito de variación de tono; si no ha cargado o no existe, suena el sintetizado de arriba.
   * Los argumentos de cada sonido (fuerza del golpe, k) suben o bajan el volumen.
   */
  const bufs = {}, cargando = {};
  function cargarAudio(arch) {
    if (bufs[arch] || cargando[arch]) return;
    const a = OJ.audio(); if (!a) return;
    cargando[arch] = true;
    const x = new XMLHttpRequest(); x.open('GET', 'audio/' + arch); x.responseType = 'arraybuffer';
    x.onload = () => { if (x.response && (x.status === 200 || x.status === 0)) a.decodeAudioData(x.response, b => { bufs[arch] = b; }, () => {}); };
    x.send();
  }
  OJ.precargarSonidos = function () { const L = OJ.SONIDOS || {}; for (const k in L) L[k].a.forEach(cargarAudio); };
  function grabado(nombre, fuerza) {
    const s = OJ.SONIDOS && OJ.SONIDOS[nombre]; if (!s) return false;
    const a = OJ.audio(); if (!a) return true;          // sin sonido: no hace falta el sintetizado
    const listos = s.a.filter(f => bufs[f]);
    if (!listos.length) { s.a.forEach(cargarAudio); return false; }
    const src = a.createBufferSource(), g = a.createGain();
    src.buffer = bufs[listos[Math.floor(Math.random() * listos.length)]];
    src.playbackRate.value = 1 + (Math.random() - .5) * (s.var == null ? .08 : s.var);
    g.gain.value = (s.vol || 1) * (fuerza == null ? 1 : fuerza);
    src.connect(g); g.connect(master); src.start(); return true;
  }
  const FUERZA = { bola: v => OJ.clamp(v / 3, .08, 1), banda: v => OJ.clamp(v / 3, .1, 1), taco: v => OJ.clamp(v, .25, 1), gallina: k => k == null ? 1 : k, publico: k => k == null ? 1 : k };
  for (const k in OJ.snd) {
    const sinte = OJ.snd[k];
    OJ.snd[k] = function (x) { if (!grabado(k, FUERZA[k] && x != null ? FUERZA[k](x) : null)) sinte.apply(this, arguments); };
  }
  /* sonidos que solo existen grabados (si no hay grabación, no suenan) */
  ['ambiente', 'aplauso', 'camuro', 'moneda', 'argolla', 'carta', 'baraja', 'swoosh', 'canica', 'palo', 'pasos'].forEach(k => { if (!OJ.snd[k]) OJ.snd[k] = x => { grabado(k, x); }; });

  /*
   * Música y ambiente de fondo (CC0): un solo sonido largo en bucle, que cambia con suavidad.
   * OJ.fondo('musica_menu' | 'musica_mesa' | 'ambiente_campo' | null, volumen). Se apaga con el sonido de la app y en pausa baja.
   * Al cambiar de juego, setGame elige el fondo según el juego (o g.fondo si el juego lo trae).
   */
  const FONDO_JUEGO = { tejo: ['ambiente_campo', .55], bolo: ['ambiente_campo', .55], coca: ['ambiente_campo', .5], canicas: ['ambiente_campo', .5],
    rana: ['musica_menu', .18], bolirana: ['musica_menu', .18], billar: ['musica_mesa', .2], parques: ['musica_mesa', .22], domino: ['musica_mesa', .22],
    cartas: ['musica_mesa', .22], loteria: ['musica_mesa', .22] };
  let fondoEl = null, fondoQuiere = null, fondoVol = .3;
  function fondoAplicar() {
    if (!fondoEl) return;
    const activo = OJ.cfg.sonido && !OJ.mudo && !document.hidden;
    fondoEl.volume = Math.max(0, Math.min(1, fondoVol * (OJ.pausado ? .35 : 1)));
    if (activo && fondoEl.paused) fondoEl.play().catch(() => {}); else if (!activo && !fondoEl.paused) fondoEl.pause();
  }
  OJ.fondo = function (nombre, vol) {
    fondoVol = vol == null ? .3 : vol;
    if (nombre === fondoQuiere) { fondoAplicar(); return; }
    fondoQuiere = nombre;
    if (fondoEl) { const viejo = fondoEl; fondoEl = null; let v = viejo.volume; const t = setInterval(() => { v -= .05; if (v <= 0) { clearInterval(t); viejo.pause(); viejo.src = ''; } else viejo.volume = v; }, 40); }
    if (!nombre) return;
    fondoEl = new Audio('audio/' + nombre + '.ogg'); fondoEl.loop = true; fondoEl.volume = 0; fondoEl.preload = 'auto';
    fondoAplicar();
  };
  // el navegador solo deja sonar después del primer toque; también se ajusta al pausar, ocultar la app o cambiar el sonido
  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, fondoAplicar, { passive: true }));
  document.addEventListener('visibilitychange', fondoAplicar);
  setInterval(fondoAplicar, 700);
  OJ.vib = function (ms) {
    if (!OJ.cfg.vibrar) return;
    try { if (OJ.N && OJ.N.vibrate) OJ.N.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* */ }
  };

  /* ---------- interfaz ---------- */
  OJ.ui = document.getElementById('ui');
  OJ.el = function (tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const toastEl = document.getElementById('toast'); let toastT = 0;
  OJ.toast = function (msg) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2600); };
  window.orbeToast = OJ.toast;
  const granEl = document.getElementById('gran'); let granT = 0;
  OJ.gran = function (titulo, sub, color, ms) {
    granEl.innerHTML = '<div class="gran-t" style="color:' + (color || '#ffd34d') + '">' + titulo + '</div>' + (sub ? '<div class="gran-s">' + sub + '</div>' : '');
    granEl.classList.remove('on'); void granEl.offsetWidth; granEl.classList.add('on');
    clearTimeout(granT); granT = setTimeout(() => granEl.classList.remove('on'), ms || 1700);
  };
  OJ.granFuera = function () { clearTimeout(granT); granEl.classList.remove('on'); };
  const destEl = document.getElementById('destello');
  OJ.destello = function (color, fuerza) {
    destEl.style.transition = 'none'; destEl.style.background = color; destEl.style.opacity = fuerza;
    void destEl.offsetWidth; destEl.style.transition = 'opacity .5s ease-out'; destEl.style.opacity = 0;
  };
})();
