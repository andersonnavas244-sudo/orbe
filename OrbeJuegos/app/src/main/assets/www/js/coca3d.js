/*
 * Coca 3D — SOLO la parte visual y la física de la coca (el balero): un palito de madera en la mano y la coca
 * amarrada con una pita. El jugador le da el tirón hacia arriba y la coca tiene que caer ensartada en la punta
 * del palo. Las reglas, los turnos, los puntos y la interfaz HTML van en otro archivo.
 *
 * Uso:   const v = OJ.Coca3D({ });  OJ.setGame(v);
 *   opt.estilo = 'oro'      fuerza un diseño (si no, se lee el de la tienda: 'coca.coca')
 *
 * Devuelve { scene, cam, exposure, nombre, update(dt), dispose(), resize(w, h) } y además:
 *   v.tray(fuerza, desvio, vueltas)   o   v.tray({ fuerza, desvio, vueltas })
 *        FUNCIÓN PURA Y DETERMINISTA: simula el tirón completo sin mover nada en pantalla. Devuelve
 *        { tipo, ensarta, causa, vueltas, altura, err: { x, ang }, pts, ev, dur }
 *          tipo     'ensarta' (quedó clavada en el palo) | 'rebote' (le pegó a la punta y saltó) | 'corta' (no alcanzó a subir) | 'lado' (pasó por un lado)
 *          causa    en un rebote: 'torcida' (llegó con el hueco de lado) | 'borde' (pegó en el borde del hueco) | 'tiron' (subió tanto que la pita la jaló)
 *          altura   cuánto subió (metros);  err = qué tan lejos de la punta (x) y qué tan torcida (ang, radianes) llegó
 *          pts      recorrido [x, y, z, ángulo, ...] un punto cada 1/120 s;  ev = golpes para el sonido [{ k, tipo }]
 *        fuerza  0..1   qué tan duro es el tirón. Muy suave no alcanza la punta; muy duro, la pita la jala y se descontrola.
 *        desvio −1..1   qué tan torcido salió el tirón (0 = derecho). La manda hacia un lado y la deja inclinada.
 *        vueltas 0..3   maroma: vueltas completas que da la coca en el aire antes de caer (0 = sencilla). Más vueltas = menos margen.
 *   v.ideal(vueltas)        { fuerza, min, max, ok }: la fuerza que ensarta (con desvío 0) y entre qué valores acierta. Para la máquina y las pistas.
 *   v.lanzar(fuerza, desvio, vueltas, cb)   anima el tirón con la misma simulación; al terminar llama cb({ tipo, ensarta, causa, vueltas, altura, err })
 *                           Si ensarta, la coca se queda puesta en el palo hasta que se llame v.soltar().
 *   v.soltar(cb)            la coca se sale del palo y vuelve a quedar colgando, lista para otro tirón
 *   v.brazo(fuerza)         anticipación: la mano baja según la fuerza (0..1) antes del tirón;  v.brazo(null) la relaja
 *   v.guia(fuerza, vueltas) línea de puntos hasta donde va a subir la coca y aro en ese punto (verde si ensartaría);  v.guia(null) la quita
 *   v.celebrar(tipo)        'ensarta' (chispas, rayos y aro de luz en la punta) · 'maroma' (más chispas) · 'gana' (lluvia de papelitos)
 *                           La vista cuenta sola las ensartadas seguidas (se reinicia al fallar) y celebra cada una un poco más: es el combo.
 *   v.ocupado()             true mientras hay un tirón o una animación en curso
 *   v.puesta()              true si la coca está ensartada en el palo
 *   v.CONST                 medidas: { L (pita), R (radio de la coca), F0 (fuerza de referencia), TOL_X, TOL_ANG }
 * También sin crear la vista:  OJ.Coca3D.tray, OJ.Coca3D.ideal
 *
 * Diseños de la tienda ('coca.coca'; lo que devuelve OJ.prog.estilo es { id, color, ... }):
 *   madera (por defecto), roja, tricolor, oro, galaxia, fuego.  Con un id desconocido sale laca del «color» que venga.
 * Todas las animaciones avanzan solo con update(dt).
 */
(function () {
  'use strict';
  const { V, std, tex, mesh, sprite, clamp } = OJ;
  const TAU = Math.PI * 2, G = 9.8, DT = 1 / 240;
  const TY = 1.3, AY = TY - 0.1, L = 0.36, R = 0.05, HT = 0.055;       // punta del palo, amarre de la pita, largo de la pita, radio y media altura de la coca
  const Y0 = AY - L - HT, YE = TY + HT;                                 // centro de la coca colgando y altura a la que la boca llega a la punta
  const SIENTA = TY - 0.01, F0 = 0.49, TOL_X = 0.018, TOL_ANG = 0.42;
  const altura = f => 0.3 + 0.7 * f;
  const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  function tCae(f) { const vy = Math.sqrt(2 * G * altura(f)), d = vy * vy - 2 * G * (YE - Y0); return d > 0 ? (vy + Math.sqrt(d)) / G : 2 * vy / G; }
  const T_REF = tCae(F0);

  /* ---------------- la simulación (pura y determinista) ---------------- */
  function tray(f, d, n) {
    if (f && typeof f === 'object') { d = f.desvio; n = f.vueltas; f = f.fuerza; }
    f = clamp(f == null ? 0.5 : +f, 0, 1); d = clamp(+d || 0, -1, 1); n = clamp(Math.round(+n || 0), 0, 3);
    const vy0 = Math.sqrt(2 * G * altura(f)), tE = tCae(f);
    let x = 0, y = Y0, z = 0, vx = d * 0.11, vy = vy0, a = 0, w = -n * TAU / T_REF + d * 2.2;
    let modo = 0, tm = 0, maxY = Y0, tiron = false, res = null, i = 0;
    const pts = [x, y, z, a], ev = [], evento = tipo => ev.push({ k: pts.length / 4, tipo });
    for (; i < 240 * 5; i++) {
      const t = i * DT;
      vy -= G * DT; x += vx * DT; y += vy * DT; a += w * DT; if (y > maxY) maxY = y;
      /* la pita: el amarre de la coca no puede alejarse más de L del palo */
      const px = x - HT * Math.sin(a), py = y + HT * Math.cos(a) - AY, dist = Math.hypot(px, py);
      if (dist > L) {
        const nx = px / dist, ny = py / dist, vn = vx * nx + vy * ny; x -= nx * (dist - L); y -= ny * (dist - L);
        if (vn > 0) {
          if (modo === 0 && vn > 0.6 && !tiron) { tiron = true; vx -= 1.25 * vn * nx; vy -= 1.25 * vn * ny; w += (d >= 0 ? 1 : -1) * 7; evento('tiron'); }
          else { vx -= vn * nx; vy -= vn * ny; if (vn > 0.8) evento('cuerda'); }
        }
        if (modo === 1) w += (wrap(Math.atan2(nx, -ny) - a) * 90 - w * 10) * DT;
      }
      if (modo === 1) { tm += DT; vx *= 1 - 0.9 * DT; vy *= 1 - 0.9 * DT; w *= 1 - 1.5 * DT; }
      if (modo === 0 && vy < 0 && y <= YE) {
        const mx = x + HT * Math.sin(a), ang = wrap(a), err = { x: mx, ang };
        if (maxY < YE) res = { tipo: 'corta', err };
        else if (Math.abs(x) > R + 0.014) res = { tipo: 'lado', err };
        else if (!tiron && Math.abs(mx) < TOL_X && Math.abs(ang) < TOL_ANG) { res = { tipo: 'ensarta', err }; pts.push(x, y, z, a); break; }
        else {
          res = { tipo: 'rebote', causa: tiron ? 'tiron' : Math.abs(ang) >= TOL_ANG ? 'torcida' : 'borde', err };
          const s = mx > 0.002 ? 1 : mx < -0.002 ? -1 : ang > 0 ? 1 : d < 0 ? -1 : 1; vy = Math.abs(vy) * 0.4 + 0.5; vx = s * 0.5; w += s * 8; evento('rebote');
        }
        modo = 1;
      }
      if (modo === 0) z = 0.15 * Math.sin(Math.PI * Math.pow(Math.min(1, t / tE), 0.6));
      else z += ((y > AY - 0.24 ? 0.13 : 0) - z) * (1 - Math.exp(-DT * 9));
      if (modo === 1 && (tm > 1.7 || (tm > 0.5 && Math.hypot(vx, vy) < 0.06 && Math.abs(y - Y0) < 0.012 && Math.abs(x) < 0.012))) break;
      if (i & 1) pts.push(x, y, z, a);
    }
    if (!res) res = { tipo: 'corta', err: { x: x, ang: wrap(a) } };
    res.ensarta = res.tipo === 'ensarta'; res.vueltas = n; res.altura = maxY - Y0; res.pts = pts; res.ev = ev; res.dur = (pts.length / 4 - 1) / 120;
    return res;
  }
  function ideal(n) {
    let ini = -1, mejor = null; const N = 200;
    for (let k = 0; k <= N + 1; k++) {
      const ok = k <= N && tray(k / N, 0, n).ensarta;
      if (ok && ini < 0) ini = k;
      if (!ok && ini >= 0) { if (!mejor || k - ini > mejor[1] - mejor[0]) mejor = [ini, k - 1]; ini = -1; }
    }
    return mejor ? { fuerza: (mejor[0] + mejor[1]) / 2 / N, min: mejor[0] / N, max: mejor[1] / N, ok: true } : { fuerza: F0, min: F0, max: F0, ok: false };
  }

  /* ---------------- ayudas ---------------- */
  const suave = u => u * u * (3 - 2 * u);
  const esf = (rx, ry, rz, seg) => new THREE.SphereGeometry(1, seg || 16, Math.max(6, Math.round((seg || 16) * 0.66))).scale(rx, ry, rz);
  const M = (p, r, s) => new THREE.Matrix4().compose(V(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0)), s ? V(s[0], s[1], s[2]) : V(1, 1, 1));
  const Mdir = (a, b) => { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); return new THREE.Matrix4().compose(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, l, 1)); };
  function unir(partes) {
    const gs = partes.map(q => { const g = q[0].index ? q[0].toNonIndexed() : q[0]; if (q[1]) g.applyMatrix4(q[1]); if (g !== q[0]) q[0].dispose(); return g; });
    let n = 0; gs.forEach(g => { n += g.attributes.position.count; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0;
    gs.forEach(g => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    return g;
  }
  const lat = (a, seg) => new THREE.LatheGeometry(a.map(q => new THREE.Vector2(q[0], q[1])), seg || 40);
  const veta = (g, w, h, base, n) => {
    const rnd = OJ.rnd; g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let k = 0; k < n; k++) { g.strokeStyle = (k % 3 ? 'rgba(70,35,8,' : 'rgba(255,225,170,') + (0.05 + rnd() * 0.14).toFixed(3) + ')'; g.lineWidth = 1 + rnd() * 3; const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (rnd() - .5) * 30, h * .3, x + (rnd() - .5) * 30, h * .7, x + (rnd() - .5) * 20, h); g.stroke(); }
  };
  const banda = (g, w, h, y0, y1, col) => { g.fillStyle = col; g.fillRect(0, h * y0, w, h * (y1 - y0)); };
  const surco = (g, w, h, y, a) => { g.fillStyle = 'rgba(52,24,6,' + (a || .6) + ')'; g.fillRect(0, h * y - 2, w, 4); g.fillStyle = 'rgba(255,232,190,.35)'; g.fillRect(0, h * y + 2, w, 1.5); };      // raya que deja la gubia en el torno
  const poros = (g, w, h, n) => { const rnd = OJ.rnd; for (let k = 0; k < n; k++) { g.fillStyle = 'rgba(60,28,6,' + (0.1 + rnd() * 0.2).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 1, 3 + rnd() * 9); } };

  /* Fotos reales (img/tex, CC0) pintadas dentro de una textura de lienzo: la veta de verdad debajo de la pintura y las rayas del torno. */
  function fotoEnLienzo(t, nombre, w, h, tile, despues, tono) {
    const img = new Image();
    img.onload = () => {
      const c = t.image; if (!c || !c.getContext) return; const g = c.getContext('2d');
      g.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
      for (let x = 0; x < w; x += tile) for (let y = 0; y < h; y += tile) g.drawImage(img, x, y, tile, tile);
      if (tono) { g.fillStyle = tono; g.fillRect(0, 0, w, h); }
      if (despues) despues(g, w, h); t.needsUpdate = true;
    };
    img.src = 'img/tex/' + nombre + '_diff.jpg';
  }
  /* geometría plana con las coordenadas de textura en metros / tile (así un solo material sirve para paredes de cualquier tamaño) */
  function planoM(w, h, tile, tileY) { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / (tileY || tile)); return g; }

  /* Diseños de la coca: dibujo de la textura (arriba del lienzo = el lado de la pita; abajo = la boca) y material */
  const DIS = {
    madera: { metal: 0, rough: 0.42, env: 0.8, foto: 'rosewood_veneer1', dib(g, w, h) { veta(g, w, h, '#c38a50', 220); poros(g, w, h, 1400); DIS.madera.adornos(g, w, h); }, adornos(g, w, h) {
      banda(g, w, h, .22, .3, '#b3261e'); banda(g, w, h, .3, .335, '#f2b705'); banda(g, w, h, .56, .59, '#f2b705'); banda(g, w, h, .59, .67, '#1f6b47'); banda(g, w, h, .9, 1, '#7a4a22');
      for (let k = 0; k < 16; k++) { g.fillStyle = '#f7e3a0'; g.beginPath(); g.arc((k + .5) * w / 16, h * .26, w * .0075, 0, TAU); g.fill(); g.fillStyle = '#f2d06a'; g.beginPath(); const x = (k + .5) * w / 16, y = h * .63, q = w * .011; g.moveTo(x, y - q * 1.5); g.lineTo(x + q, y); g.lineTo(x, y + q * 1.5); g.lineTo(x - q, y); g.fill(); }
      [.215, .338, .445, .555, .675, .79, .895].forEach(y => surco(g, w, h, y));
      const br = g.createLinearGradient(0, 0, 0, h); br.addColorStop(0, 'rgba(60,25,5,.22)'); br.addColorStop(.35, 'rgba(255,230,180,.08)'); br.addColorStop(1, 'rgba(60,25,5,.25)'); g.fillStyle = br; g.fillRect(0, 0, w, h);
    } },
    roja: { metal: 0.1, rough: 0.12, env: 1.5, dib(g, w, h) { g.fillStyle = '#c62828'; g.fillRect(0, 0, w, h); banda(g, w, h, .26, .3, '#fff3c4'); banda(g, w, h, .62, .66, '#fff3c4'); banda(g, w, h, .92, 1, '#7a1414'); for (let k = 0; k < 12; k++) { g.fillStyle = '#ffd34d'; g.beginPath(); g.arc((k + .5) * w / 12, h * .46, w * .016, 0, TAU); g.fill(); } } },
    tricolor: { metal: 0.05, rough: 0.16, env: 1.3, dib(g, w, h) { banda(g, w, h, 0, .5, '#f5cc10'); banda(g, w, h, .5, .75, '#0c3b93'); banda(g, w, h, .75, 1, '#cf142b'); } },
    oro: { metal: 1, rough: 0.14, env: 1.8, dib(g, w, h) { g.fillStyle = '#ffc93c'; g.fillRect(0, 0, w, h); banda(g, w, h, .27, .3, '#b8801a'); banda(g, w, h, .62, .65, '#b8801a'); for (let k = 0; k < 16; k++) { g.fillStyle = '#fff0a8'; g.beginPath(); const x = (k + .5) * w / 16, y = h * .46; g.moveTo(x, y - h * .05); g.lineTo(x + w * .014, y); g.lineTo(x, y + h * .05); g.lineTo(x - w * .014, y); g.fill(); } } },
    galaxia: { metal: 0.3, rough: 0.2, env: 1.3, luz: 0.65, dib(g, w, h) {
      const rnd = OJ.rnd; g.fillStyle = '#0b0a2a'; g.fillRect(0, 0, w, h);
      [['106,61,240', 9], ['255,90,210', 6], ['60,170,255', 6]].forEach(c => { for (let k = 0; k < c[1]; k++) { const x = rnd() * w, y = rnd() * h, r = 50 + rnd() * 110; for (let dx = -w; dx <= w; dx += w) { const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, r); gr.addColorStop(0, 'rgba(' + c[0] + ',.55)'); gr.addColorStop(1, 'rgba(' + c[0] + ',0)'); g.fillStyle = gr; g.fillRect(x + dx - r, y - r, 2 * r, 2 * r); } } });
      for (let k = 0; k < 260; k++) { g.fillStyle = 'rgba(255,255,255,' + (0.4 + rnd() * 0.6).toFixed(2) + ')'; const s = rnd() < .08 ? 3.2 : 1 + rnd() * 1.4; g.beginPath(); g.arc(rnd() * w, rnd() * h, s, 0, TAU); g.fill(); }
    } },
    fuego: { metal: 0.1, rough: 0.25, env: 1.1, luz: 0.8, mueve: true, dib(g, w, h) {
      const rnd = OJ.rnd; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1c0503'); gr.addColorStop(.45, '#5a0d04'); gr.addColorStop(1, '#c2260a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      [['#ff3a0a', .78, 1], ['#ff8a12', .58, .8], ['#ffd23a', .36, .6], ['#fff6c0', .16, .4]].forEach(c => {
        g.fillStyle = c[0]; const n = 8;
        for (let k = 0; k < n; k++) { const x = (k + .5) * w / n + (rnd() - .5) * 14, al = h * c[1] * (0.7 + rnd() * 0.45), an = w / n * 0.52 * c[2];
          for (let dx = -w; dx <= w; dx += w) { g.beginPath(); g.moveTo(x + dx - an, h); g.bezierCurveTo(x + dx - an * 1.2, h - al * .5, x + dx + an * .5, h - al * .6, x + dx + (rnd() - .5) * 8, h - al); g.bezierCurveTo(x + dx + an * .2, h - al * .55, x + dx + an * 1.3, h - al * .45, x + dx + an, h); g.fill(); } }
      });
    } }
  };

  OJ.Coca3D = function (opt) {
    opt = Object.assign({}, opt);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(46, 1, 0.1, 40);
    const view = { scene, cam, exposure: 1.05, nombre: 'coca' };
    const rnd = OJ.rnd, lam = o => new THREE.MeshLambertMaterial(o), CON_FOTO = !!OJ.matFoto && !opt.sinFotos;
    OJ.semilla(41);

    /* ---------------- la plaza (telón pintado, dibujo propio) ---------------- */
    scene.background = new THREE.Color(0x8fc6ee);
    OJ.entorno(scene, '#9fd0f5', '#b08a5a', [{ p: [4, 8, 4], w: 6, h: 6, c: 0xfff2d0, f: 5 }, { p: [-7, 3, 3], w: 4, h: 5, c: 0xcfe6ff, f: 2 }, { p: [0, 2, 9], w: 8, h: 3, c: 0xffe6c0, f: 1.4 }]);
    const telonT = tex(2048, 1536, (g, w, h) => {
      const cielo = g.createLinearGradient(0, 0, 0, h * .62); cielo.addColorStop(0, '#4fa3e6'); cielo.addColorStop(.7, '#bfe3f7'); cielo.addColorStop(1, '#f7efd2'); g.fillStyle = cielo; g.fillRect(0, 0, w, h);
      const sol = g.createRadialGradient(w * .78, h * .16, 0, w * .78, h * .16, h * .4); sol.addColorStop(0, 'rgba(255,250,215,.95)'); sol.addColorStop(.12, 'rgba(255,244,190,.5)'); sol.addColorStop(1, 'rgba(255,240,180,0)'); g.fillStyle = sol; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 9; k++) { const x = rnd() * w, y = h * (.06 + rnd() * .26), s = 60 + rnd() * 90; g.fillStyle = 'rgba(255,255,255,.8)'; for (let j = 0; j < 6; j++) { g.beginPath(); g.ellipse(x + (j - 2.5) * s * .45, y + Math.sin(j * 1.9) * s * .12, s * (.42 + rnd() * .25), s * (.22 + rnd() * .12), 0, 0, TAU); g.fill(); } }
      [['#7fa6b8', .5, 130], ['#5f8f84', .55, 100], ['#4a7d5a', .6, 70]].forEach((m, q) => { g.fillStyle = m[0]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * m[1] - Math.sin(x * .0031 + q * 2.1) * m[2] - Math.sin(x * .0093 + q) * m[2] * .35 - Math.sin(x * .021 + q * 4) * 10); g.lineTo(w, h); g.fill(); });
      if (CON_FOTO) { g.fillStyle = 'rgba(255,248,225,.1)'; g.fillRect(0, 0, w, h); return; }      // el pueblo de adelante es 3D (paredes y teja de foto)
      /* casas de pueblo */
      const base = h * .76, cols = ['#fbf6ea', '#f6e3b0', '#f3c9c0', '#fbf6ea', '#cfe6e0', '#fbf6ea', '#f8d98a'], zoc = ['#1f6b47', '#b3261e', '#1e56c9', '#d98a12', '#7a2a6a', '#1f6b47', '#b3261e'];
      let x = -40, k = 0;
      while (x < w) {
        const cw = 230 + rnd() * 150, ch = 250 + rnd() * 130, y = base - ch, c = zoc[k % zoc.length];
        g.fillStyle = cols[k % cols.length]; g.fillRect(x, y, cw, ch); g.fillStyle = c; g.fillRect(x, base - 58, cw, 58);
        { const sm = g.createLinearGradient(0, y, 0, base); sm.addColorStop(0, 'rgba(90,60,30,.16)'); sm.addColorStop(.25, 'rgba(255,255,255,.05)'); sm.addColorStop(1, 'rgba(90,60,30,.2)'); g.fillStyle = sm; g.fillRect(x, y, cw, ch); g.fillStyle = 'rgba(60,35,15,.16)'; g.fillRect(x + cw - 10, y, 10, ch); }      // la pared tiene volumen: sombra del alero, base más oscura y la esquina
        g.fillStyle = '#b5532c'; g.beginPath(); g.moveTo(x - 18, y + 8); g.lineTo(x + 14, y - 46); g.lineTo(x + cw - 14, y - 46); g.lineTo(x + cw + 18, y + 8); g.fill();
        g.strokeStyle = 'rgba(90,30,10,.45)'; g.lineWidth = 3; for (let j = 0; j < cw; j += 16) { g.beginPath(); g.moveTo(x + j, y + 8); g.lineTo(x + 14 + j * (cw - 28) / cw, y - 46); g.stroke(); }
        g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, y + 8, cw, 16);
        const nv = cw > 300 ? 3 : 2;
        for (let j = 0; j < nv; j++) { const vx = x + (j + .5) * cw / nv, puerta = j === 0; g.fillStyle = c; g.fillRect(vx - 34, puerta ? base - 150 : y + 70, 68, puerta ? 150 : 96); g.fillStyle = '#3a2412'; g.fillRect(vx - 26, puerta ? base - 142 : y + 78, 52, puerta ? 142 : 80); if (!puerta) { g.fillStyle = c; g.fillRect(vx - 44, y + 150, 88, 12); g.strokeStyle = c; g.lineWidth = 4; for (let b = -40; b <= 40; b += 10) { g.beginPath(); g.moveTo(vx + b, y + 120); g.lineTo(vx + b, y + 152); g.stroke(); } g.fillStyle = '#d8342a'; for (let b = -30; b <= 30; b += 20) { g.beginPath(); g.arc(vx + b, y + 116, 9, 0, TAU); g.fill(); } } }
        x += cw; k++;
      }
      /* torre con campana (genérica) */
      const tx = w * .2; g.fillStyle = '#fdf9ee'; g.fillRect(tx - 70, base - 620, 140, 620); g.fillStyle = '#b5532c'; g.beginPath(); g.moveTo(tx - 86, base - 620); g.lineTo(tx, base - 760); g.lineTo(tx + 86, base - 620); g.fill();
      g.fillStyle = '#3a2412'; g.beginPath(); g.moveTo(tx - 30, base - 500); g.lineTo(tx - 30, base - 560); g.arc(tx, base - 560, 30, Math.PI, 0); g.lineTo(tx + 30, base - 500); g.fill(); g.fillStyle = '#d9a23a'; g.beginPath(); g.arc(tx, base - 530, 18, Math.PI, 0); g.fillRect(tx - 18, base - 530, 36, 12); g.fill();
      /* árboles y piso de la plaza */
      /* árboles: la copa se pinta aparte para poderle dar luz y sombra solo a las hojas */
      const copa = document.createElement('canvas'); copa.width = copa.height = 1024; const cg = copa.getContext('2d'), CS = 1024 / 500;
      [[.07, 1], [.44, .8], [.63, 1.1], [.93, .9]].forEach(a => {
        const ax = w * a[0], s = a[1];
        g.fillStyle = 'rgba(70,45,20,.3)'; g.beginPath(); g.ellipse(ax - 30 * s, base + 14 * s, 150 * s, 20 * s, 0, 0, TAU); g.fill();
        const tr = g.createLinearGradient(ax - 12 * s, 0, ax + 12 * s, 0); tr.addColorStop(0, '#4a2e14'); tr.addColorStop(.7, '#6a4622'); tr.addColorStop(1, '#7a5630'); g.fillStyle = tr; g.fillRect(ax - 12 * s, base - 170 * s, 24 * s, 180 * s);
        cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalCompositeOperation = 'source-over'; cg.clearRect(0, 0, 1024, 1024); cg.setTransform(CS, 0, 0, CS, 250 * CS, 500 * CS);
        for (let j = 0; j < 16; j++) { cg.fillStyle = j % 3 ? '#2f7d3f' : '#3f9a4c'; cg.beginPath(); cg.arc((rnd() - .5) * 170 * s, -200 * s - rnd() * 150 * s, (50 + rnd() * 40) * s, 0, TAU); cg.fill(); }
        cg.globalCompositeOperation = 'source-atop';
        for (let j = 0; j < 9; j++) { cg.fillStyle = 'rgba(16,62,36,.3)'; cg.beginPath(); cg.arc(-40 * s + (rnd() - .5) * 190 * s, -150 * s - rnd() * 110 * s, (36 + rnd() * 34) * s, 0, TAU); cg.fill(); }      // sombra por debajo
        for (let j = 0; j < 12; j++) { cg.fillStyle = 'rgba(140,208,104,' + (.28 + rnd() * .3).toFixed(2) + ')'; cg.beginPath(); cg.arc(40 * s + (rnd() - .5) * 190 * s, -300 * s - rnd() * 130 * s, (16 + rnd() * 28) * s, 0, TAU); cg.fill(); }      // el sol les pega arriba a la derecha
        for (let j = 0; j < 90; j++) { cg.fillStyle = j % 2 ? 'rgba(190,235,140,.35)' : 'rgba(14,56,30,.3)'; cg.beginPath(); cg.ellipse((rnd() - .5) * 340 * s, -110 * s - rnd() * 330 * s, 7 * s, 3.5 * s, rnd() * 3, 0, TAU); cg.fill(); }      // hojitas
        const lz = cg.createLinearGradient(120 * s, -420 * s, -120 * s, -110 * s); lz.addColorStop(0, 'rgba(255,246,170,.26)'); lz.addColorStop(.5, 'rgba(255,246,170,0)'); lz.addColorStop(1, 'rgba(8,40,30,.3)'); cg.fillStyle = lz; cg.fillRect(-250, -500, 500, 500);
        g.drawImage(copa, ax - 250, base - 500, 500, 500);
      });
      const piso = g.createLinearGradient(0, base, 0, h); piso.addColorStop(0, '#c9ab7c'); piso.addColorStop(1, '#a8855a'); g.fillStyle = piso; g.fillRect(0, base, w, h - base);
      g.strokeStyle = 'rgba(80,50,20,.3)'; g.lineWidth = 2; for (let j = 0; j < 14; j++) { const yy = base + (j / 14) ** 1.6 * (h - base); g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke(); } for (let j = -30; j <= 30; j++) { g.beginPath(); g.moveTo(w / 2 + j * 40, base); g.lineTo(w / 2 + j * 190, h); g.stroke(); }
      { const sm = g.createLinearGradient(0, base, 0, base + 46); sm.addColorStop(0, 'rgba(70,42,16,.34)'); sm.addColorStop(1, 'rgba(70,42,16,0)'); g.fillStyle = sm; g.fillRect(0, base, w, 46); }      // sombra al pie de las casas
      { const lz = g.createRadialGradient(w * .62, h * .93, 0, w * .62, h * .93, w * .42); lz.addColorStop(0, 'rgba(255,240,200,.3)'); lz.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = lz; g.fillRect(0, base, w, h - base); }      // el sol en las baldosas
      g.fillStyle = 'rgba(255,248,225,.13)'; g.fillRect(0, 0, w, h);      // bruma: el fondo queda suave para que resalte la coca
    });
    const telon = CON_FOTO ? mesh(scene, new THREE.PlaneGeometry(30, 22.5), new THREE.MeshBasicMaterial({ map: telonT, toneMapped: false, fog: false }), V(0, 6.9, -16), false)
      : mesh(scene, new THREE.PlaneGeometry(10, 7.5), new THREE.MeshBasicMaterial({ map: telonT, toneMapped: false }), V(0, 1.75, -5.2), false);
    /* El pueblo: una cuadra de casas coloniales en 3D con pañete, zócalo pintado, puertas y balcones de madera y alero de teja de barro,
       sobre una plaza de baldosa. Todo con texturas fotográficas; la bruma lo aleja un poco para que resalte la coca. */
    function pueblo() {
      scene.fog = new THREE.Fog(0xd6e6ee, 6, 38);
      const ZP = -11;
      const piso = OJ.matFoto('terracotta_floor_tiles', 1, { roughness: 1, normalScale: 1, color: 0xe8d8c8 }); piso.envMapIntensity = .3;
      mesh(scene, planoM(44, 16, 1.4).rotateX(-Math.PI / 2), piso, V(0, 0, ZP + 8), false).receiveShadow = true;
      const pan = OJ.matFoto('plastered_wall_02', 1, { roughness: 1, normalScale: 1.2 }); pan.envMapIntensity = .25;
      const teja = OJ.matFoto('clay_roof_tiles', 1, { roughness: 1, normalScale: 1.3, color: 0xf0d8c8 }); teja.envMapIntensity = .25; teja.side = THREE.DoubleSide;
      const tabla = OJ.matFoto('blue_painted_planks', 1, { roughness: 1, normalScale: 1 }); tabla.envMapIntensity = .2;
      const oscuroM = std({ color: lin(0x2a1a10), roughness: 0.9, metalness: 0, envMapIntensity: 0.1 });
      const vidrioM = std({ color: lin(0x1d2a33), roughness: 0.15, metalness: 0, envMapIntensity: 1.2 });
      const sombraT = tex(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(40,24,10,.62)'); gr.addColorStop(.5, 'rgba(40,24,10,.22)'); gr.addColorStop(1, 'rgba(40,24,10,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      const sombraM = new THREE.MeshBasicMaterial({ map: sombraT, transparent: true, depthWrite: false });
      const PARED = [0xfbf4e6, 0xf4d98a, 0xf2c4b4, 0xfbf4e6, 0xcfe4dc, 0xf6e9c8, 0xfbf4e6], ZOC = [0x1f6b47, 0xb3261e, 0x1e56c9, 0xd98a12, 0x7a2a6a, 0x1f6b47, 0xb3261e], PUERTA = [0x2f7d5a, 0x9a2a1e, 0x2a5aa8, 0x6a4020, 0x2f7d5a, 0x3a3aa0, 0x9a2a1e];
      const pintura = {};      // materiales pintados: comparten la foto del pañete o de la tabla, cambian el color
      const pinta = (base, c) => pintura[base.uuid + c] || (pintura[base.uuid + c] = (() => { const m = base.clone(); m.color = lin(c); return m; })());
      let x = -12.5, k = 0;
      while (x < 12.5) {
        const W = 2.5 + rnd() * 1.1, H = 2.9 + rnd() * 0.7, cx = x + W / 2, c = k % PARED.length, dos = W > 3.1;
        const casa = new THREE.Group(); casa.position.set(cx, 0, ZP - (k % 2) * 0.25); scene.add(casa);
        mesh(casa, planoM(W, H, 2.2), pinta(pan, PARED[c]), V(0, H / 2, 0), false);
        mesh(casa, planoM(W, 0.85, 2.2), pinta(pan, ZOC[c]), V(0, 0.425, 0.012), false);      // zócalo
        mesh(casa, new THREE.PlaneGeometry(W, 1.1), sombraM, V(0, H - 0.55, 0.02), false);      // sombra del alero
        /* alero de teja: baja hacia la calle; debajo, los canecillos de madera */
        const aleroG = planoM(W + 0.4, 1.5, 0.9, 0.9).rotateX(-Math.PI / 2 + 0.5);
        mesh(casa, aleroG, teja, V(0, H + 0.33, 0.48), false);
        for (let j = 0; j <= Math.floor(W / 0.45); j++) mesh(casa, new THREE.BoxGeometry(0.07, 0.07, 0.55), oscuroM, V(-W / 2 + 0.15 + j * 0.45, H - 0.03, 0.27), false);
        /* puerta de tablas pintadas, con marco */
        const px = -W / 2 + 0.85, pc = PUERTA[k % PUERTA.length];
        mesh(casa, new THREE.BoxGeometry(1.12, 2.22, 0.06), pinta(pan, ZOC[c]), V(px, 1.11, 0.02), false);
        mesh(casa, planoM(0.96, 2.08, 1.2), pinta(tabla, pc), V(px, 1.05, 0.055), false);
        /* ventanas con balcón de barrotes */
        const nv = dos ? 2 : 1;
        for (let j = 0; j < nv; j++) {
          const vx = px + 1.05 + j * 0.95 + (dos ? 0 : 0.15);
          if (vx + 0.45 > W / 2 - 0.1) break;
          mesh(casa, new THREE.BoxGeometry(0.86, 1.22, 0.05), pinta(pan, ZOC[c]), V(vx, 1.7, 0.02), false);
          mesh(casa, new THREE.PlaneGeometry(0.72, 1.08), vidrioM, V(vx, 1.7, 0.035), false);
          mesh(casa, planoM(0.34, 1.08, 1.2), pinta(tabla, pc), V(vx - 0.19, 1.7, 0.06), false).rotation.y = 0.5;      // postigo abierto
          mesh(casa, new THREE.BoxGeometry(0.98, 0.05, 0.22), oscuroM, V(vx, 1.12, 0.11), false);
          mesh(casa, new THREE.BoxGeometry(0.98, 0.04, 0.04), oscuroM, V(vx, 1.56, 0.2), false);
          for (let b = 0; b < 9; b++) mesh(casa, new THREE.BoxGeometry(0.022, 0.44, 0.022), oscuroM, V(vx - 0.44 + b * 0.11, 1.34, 0.2), false);
          for (let b = 0; b < 3; b++) mesh(casa, new THREE.SphereGeometry(0.07, 10, 8), std({ color: lin([0xd8342a, 0xe85a9a, 0xf2b705][(b + k) % 3]), roughness: 0.8 }), V(vx - 0.28 + b * 0.28, 1.62, 0.2), false);      // matas florecidas
        }
        x += W; k++;
      }
    }
    /* banderines de fiesta */
    const BCOL = [0xf5cc10, 0x1e56c9, 0xcf142b, 0x2ecc71, 0xff8a1a, 0xffffff, 0xd83a8a].map(c => new THREE.Color(c));
    function cuerdaBanderines(x0, y0, x1, y1, z, n, caida) {
      const P = [], C = [], gr = new THREE.Group();
      for (let k = 0; k < n; k++) {
        const u0 = (k + .12) / n, u1 = (k + .88) / n, um = (u0 + u1) / 2, yy = u => y0 + (y1 - y0) * u - caida * (1 - (2 * u - 1) ** 2), xx = u => x0 + (x1 - x0) * u, c = BCOL[k % BCOL.length], al = (x1 - x0) / n * 1.15;
        P.push(xx(u0), yy(u0), 0, xx(u1), yy(u1), 0, xx(um), yy(um) - al, 0); for (let j = 0; j < 3; j++) C.push(c.r, c.g, c.b);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      mesh(gr, g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), null, false);
      const lp = []; for (let k = 0; k <= 24; k++) { const u = k / 24; lp.push(V(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - caida * (1 - (2 * u - 1) ** 2), 0)); }
      gr.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(lp), new THREE.LineBasicMaterial({ color: 0x3a2412 })));
      gr.position.z = z; scene.add(gr); return gr;
    }
    const band = [cuerdaBanderines(-1.7, 2.5, 1.7, 2.62, -1.6, 15, 0.22), cuerdaBanderines(-2.6, 3.0, 2.6, 2.8, -3.2, 17, 0.3)];
    scene.add(new THREE.HemisphereLight(0xdcefff, 0x9a7a4a, 0.42));
    const solL = new THREE.DirectionalLight(0xfff0d0, 1.0); solL.target.position.set(0, 1.3, 0); solL.position.set(1.9, 1.3 + 3.2, 2.5); scene.add(solL); scene.add(solL.target);
    solL.castShadow = true; solL.shadow.mapSize.set(1024, 1024); Object.assign(solL.shadow.camera, { left: -0.75, right: 0.75, top: 1.05, bottom: -0.85, near: 1, far: 8 }); solL.shadow.bias = -0.0004; solL.shadow.normalBias = 0.004; solL.shadow.radius = 2.2;
    const rell = new THREE.DirectionalLight(0xbcd8ff, 0.26); rell.position.set(-2.5, 1.2, 2); scene.add(rell);
    const lin = h => new THREE.Color(h).convertSRGBToLinear(), fisico = o => new THREE.MeshPhysicalMaterial(o);
    if (CON_FOTO) pueblo();

    /* ---------------- el palo y la mano ---------------- */
    const palo = new THREE.Group(); palo.position.set(0, TY, 0); scene.add(palo);
    OJ.semilla(7);
    /* el dibujo va de abajo (mango) hacia arriba (punta): cada tramo del perfil ocupa 1/15 del alto */
    const maderaT = tex(256, 512, (g, w, h) => {
      veta(g, w, h, '#b07a44', 110); poros(g, w, h, 500);
      banda(g, w, h, .04, .1, '#b3261e'); banda(g, w, h, .1, .125, '#f2b705');
      banda(g, w, h, 5 / 15, 6 / 15, '#1f6b47'); banda(g, w, h, 9 / 15, 10 / 15, '#b3261e'); banda(g, w, h, 9.35 / 15, 9.65 / 15, '#f2b705');
      [.13, 3.9 / 15, 5 / 15, 6 / 15, 7.1 / 15, 7.9 / 15, 9 / 15, 10 / 15].forEach(y => surco(g, w, h, y, .7));
    });
    if (CON_FOTO) fotoEnLienzo(maderaT, 'rosewood_veneer1', 256, 512, 256, (g, w, h) => {      // veta real de la foto + las bandas pintadas y los surcos del torno
      banda(g, w, h, .04, .1, '#b3261e'); banda(g, w, h, .1, .125, '#f2b705');
      banda(g, w, h, 5 / 15, 6 / 15, '#1f6b47'); banda(g, w, h, 9 / 15, 10 / 15, '#b3261e'); banda(g, w, h, 9.35 / 15, 9.65 / 15, '#f2b705');
      [.13, 3.9 / 15, 5 / 15, 6 / 15, 7.1 / 15, 7.9 / 15, 9 / 15, 10 / 15].forEach(y => surco(g, w, h, y, .7));
    }, 'rgba(225,160,90,.22)');
    const maderaM = fisico({ map: maderaT, roughness: 0.42, metalness: 0, envMapIntensity: 0.7, clearcoat: 0.9, clearcoatRoughness: 0.08 });
    mesh(palo, lat([[0, -0.275], [0.013, -0.275], [0.017, -0.265], [0.0175, -0.2], [0.016, -0.15], [0.019, -0.128], [0.019, -0.116], [0.0125, -0.108], [0.0125, -0.094], [0.019, -0.086], [0.0205, -0.074], [0.013, -0.068], [0.0115, -0.035], [0.0085, -0.006], [0.004, 0], [0, 0.0008]], 40), maderaM);
    /* la pita: cabuya torcida (la misma textura para el nudo, el amarre y la cuerda) */
    const pitaT = tex(64, 64, (g, w, h) => {
      g.fillStyle = '#eadcb6'; g.fillRect(0, 0, w, h);
      for (let x = -w; x < 2 * w; x += w / 2) { g.strokeStyle = '#a98f5e'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, h); g.stroke(); g.strokeStyle = '#fff8e2'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 9, 0); g.lineTo(x + w + 9, h); g.stroke(); }
    }, 1, 1);
    const pitaM = std({ map: pitaT, roughness: 0.9, metalness: 0, envMapIntensity: 0.15, side: THREE.DoubleSide });
    { const g = new THREE.TorusGeometry(0.0135, 0.0032, 8, 24).rotateX(Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * 5); mesh(palo, g, pitaM, V(0, -0.101, 0), false); }
    const pielM = std({ color: lin(0xb97a4e), roughness: 0.6, metalness: 0, envMapIntensity: 0.25 }), unaM = std({ color: lin(0xe9c3a6), roughness: 0.35, metalness: 0, envMapIntensity: 0.5 });
    const hp = [[esf(0.036, 0.058, 0.04, 20), M([0.014, -0.2, -0.012])]];
    for (let k = 0; k < 4; k++) hp.push([esf(0.037, 0.0135, 0.024, 14), M([0.004, -0.158 - k * 0.0265, 0.02 + (k === 3 ? -0.004 : 0)], [0, 0, 0.06])], [esf(0.013, 0.0125, 0.012, 10), M([0.036, -0.157 - k * 0.0265, 0.012])]);
    hp.push([esf(0.0135, 0.034, 0.0155, 12), M([-0.022, -0.148, 0.016], [0.1, 0, 0.42])], [esf(0.012, 0.016, 0.013, 10), M([-0.01, -0.124, 0.024], [0.2, 0, 0.9])]);
    hp.push([new THREE.CylinderGeometry(0.036, 0.05, 1, 16), Mdir([0.03, -0.235, -0.02], [0.4, -0.86, 0.16])]);
    mesh(palo, unir(hp), pielM);
    { const un = []; for (let k = 0; k < 4; k++) un.push([esf(0.0095, 0.0085, 0.0035, 10), M([0.03, -0.157 - k * 0.0265, 0.0225 + (k === 3 ? -0.003 : 0)], [0, 0.75, 0])]); un.push([esf(0.0085, 0.0105, 0.0035, 10), M([-0.0045, -0.117, 0.0345], [0.25, 0.1, 0.9])]); mesh(palo, unir(un), unaM, null, false); }      // uñas
    /* manga de la camisa con su puño y una manilla tejida en la muñeca */
    const brazoA = [0.03, -0.235, -0.02], brazoB = [0.4, -0.86, 0.16], enBrazo = t => [brazoA[0] + (brazoB[0] - brazoA[0]) * t, brazoA[1] + (brazoB[1] - brazoA[1]) * t, brazoA[2] + (brazoB[2] - brazoA[2]) * t];
    const aro = (t, R, r) => { const q = enBrazo(t), q2 = enBrazo(t + 0.012); return [new THREE.CylinderGeometry(R, R * 1.02, 1, 22, 1, false), Mdir(q, [q[0] + (q2[0] - q[0]) * r, q[1] + (q2[1] - q[1]) * r, q[2] + (q2[2] - q[2]) * r])]; };
    const telaT = tex(128, 128, (g, w, h) => { g.fillStyle = '#2c66ad'; g.fillRect(0, 0, w, h); for (let k = 0; k < 64; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,20,60,.1)'; g.fillRect(0, k * 2, w, 1); g.fillRect(k * 2, 0, 1, h); } for (let k = 0; k < 500; k++) { g.fillStyle = 'rgba(255,255,255,' + (rnd() * .08).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 2, 1); } }, 3, 6);
    mesh(palo, unir([[new THREE.CylinderGeometry(0.046, 0.058, 1, 22), Mdir(enBrazo(0.38), enBrazo(1.08))]]), std({ map: telaT, roughness: 0.9, metalness: 0, envMapIntensity: 0.15 }));
    mesh(palo, unir([aro(0.345, 0.049, 3.4)]), std({ color: lin(0xf4f1e8), roughness: 0.85, metalness: 0, envMapIntensity: 0.15 }));      // puño
    const manT = tex(128, 32, (g, w, h) => { ['#f5cc10', '#f5cc10', '#0c3b93', '#cf142b'].forEach((c, k) => { g.fillStyle = c; g.fillRect(0, k * h / 4, w, h / 4 + 1); }); g.fillStyle = 'rgba(0,0,0,.22)'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1.2, h); }, 6, 1);
    mesh(palo, unir([aro(0.13, 0.0492, 1.6)]), std({ map: manT, roughness: 0.8, metalness: 0, envMapIntensity: 0.2 }));      // manilla tricolor

    /* ---------------- la coca ---------------- */
    let sk = null; try { sk = OJ.prog && OJ.prog.estilo('coca.coca'); } catch (e) { sk = null; }
    if (opt.estilo) sk = typeof opt.estilo === 'string' ? { id: opt.estilo } : opt.estilo;
    sk = sk || {};
    const dis = DIS[sk.id] || (sk.color ? { metal: sk.metal || 0.1, rough: 0.15, env: 1.4, dib(g, w, h) { g.fillStyle = sk.color; g.fillRect(0, 0, w, h); banda(g, w, h, .27, .3, 'rgba(255,255,255,.75)'); banda(g, w, h, .62, .65, 'rgba(255,255,255,.75)'); } } : DIS.madera);
    OJ.semilla(19);
    const cocaT = tex(1024, 512, (g, w, h) => { dis.dib(g, w, h); });
    cocaT.wrapS = THREE.RepeatWrapping; cocaT.needsUpdate = true;
    if (CON_FOTO && dis.foto) fotoEnLienzo(cocaT, dis.foto, 1024, 512, 512, (g, w, h) => {
      dis.adornos(g, w, h);
      const br = g.createLinearGradient(0, 0, 0, h); br.addColorStop(0, 'rgba(60,25,5,.22)'); br.addColorStop(.35, 'rgba(255,230,180,.06)'); br.addColorStop(1, 'rgba(60,25,5,.25)'); g.fillStyle = br; g.fillRect(0, 0, w, h);
    }, 'rgba(225,160,90,.2)');
    const cocaM = fisico({ map: cocaT, roughness: dis.rough, metalness: dis.metal, envMapIntensity: dis.env, emissive: 0xffffff, emissiveMap: cocaT, emissiveIntensity: dis.luz || 0,
      clearcoat: dis.metal > 0.5 ? 0 : 0.9, clearcoatRoughness: 0.06 });      // laca: una capa de brillo nítido encima de la pintura
    const coca = new THREE.Group(); scene.add(coca);
    const perfil = [[0.0185, -0.055], [0.027, -0.0545], [0.036, -0.049], [0.043, -0.039], [0.0475, -0.026], [0.0495, -0.012], [0.05, 0], [0.0495, 0.012], [0.047, 0.026], [0.042, 0.038], [0.034, 0.047], [0.024, 0.0525], [0.012, 0.0548], [0, 0.055]];
    mesh(coca, lat(perfil, 64), cocaM);
    mesh(coca, lat([[0.0185, -0.055], [0.017, -0.05], [0.0155, -0.02], [0.012, 0.012], [0.006, 0.02], [0, 0.021]], 24), new THREE.MeshBasicMaterial({ color: 0x1a0d06, side: THREE.DoubleSide }), null, false);
    mesh(coca, unir([[new THREE.TorusGeometry(0.0205, 0.0028, 8, 32), M([0, -0.0545, 0], [Math.PI / 2, 0, 0])], [new THREE.TorusGeometry(0.0495, 0.0016, 6, 48), M([0, 0.012, 0], [Math.PI / 2, 0, 0])], [new THREE.TorusGeometry(0.0495, 0.0016, 6, 48), M([0, -0.012, 0], [Math.PI / 2, 0, 0])]]), std({ color: dis.metal > 0.5 ? 0xb8801a : lin(0x6a3c1a), roughness: 0.4, metalness: dis.metal > 0.5 ? 1 : 0, envMapIntensity: 1 }), null, false);
    mesh(coca, new THREE.SphereGeometry(0.0062, 12, 8), pitaM, V(0, 0.057, 0), false);
    const brillo = dis.luz ? sprite(scene, sk.id === 'fuego' ? 0xff8a2a : 0x8a6aff, V(0, Y0, 0), 0.32, 0.35, true) : null;
    /* la pita: una cinta que se recalcula en cada cuadro */
    const NS = 20, NR = 6, NV = NR + 1, GR = 0.0034, pitaP = new Float32Array((NS + 1) * NV * 3), pitaN = new Float32Array((NS + 1) * NV * 3), pitaG = new THREE.BufferGeometry();
    { const ix = [], uv = new Float32Array((NS + 1) * NV * 2);
      for (let k = 0; k <= NS; k++) for (let j = 0; j < NV; j++) { uv[(k * NV + j) * 2] = j / NR; uv[(k * NV + j) * 2 + 1] = k / NS * 14; }
      for (let k = 0; k < NS; k++) for (let j = 0; j < NR; j++) { const a = k * NV + j; ix.push(a, a + NV, a + 1, a + 1, a + NV, a + NV + 1); }
      pitaG.setAttribute('position', new THREE.BufferAttribute(pitaP, 3)); pitaG.setAttribute('normal', new THREE.BufferAttribute(pitaN, 3)); pitaG.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); pitaG.setIndex(ix); }
    const pita = mesh(scene, pitaG, pitaM, null, false); pita.frustumCulled = false; pita.castShadow = true;
    const cosR = [], sinR = []; for (let j = 0; j < NV; j++) { cosR.push(Math.cos(j / NR * TAU)); sinR.push(Math.sin(j / NR * TAU)); }

    /* ---------------- guía y efectos ---------------- */
    const NG = 12, guiaM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), guiaG = new THREE.SphereGeometry(0.008, 8, 6);
    const puntos = []; for (let k = 0; k < NG; k++) { const m = mesh(scene, guiaG, guiaM, null, false); m.visible = false; puntos.push(m); }
    const aroT = tex(128, 128, (g, w) => { g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, w / 2, w * .38, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 24; g.stroke(); });
    const aroM = c => new THREE.MeshBasicMaterial({ map: aroT, color: c, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const aroG = new THREE.PlaneGeometry(1, 1), aroGuia = mesh(scene, aroG, aroM(0xffffff), null, false), aroHit = mesh(scene, aroG, aroM(0xffe14d), V(0, TY, 0.05), false);
    aroGuia.material.blending = THREE.NormalBlending; aroGuia.visible = aroHit.visible = false;
    const chOro = new OJ.Chispas(scene, 120, 0xffd34d, 0.04), chBlanca = new OJ.Chispas(scene, 80, 0xfff6dc, 0.03), chColor = new OJ.Chispas(scene, 70, 0xff6ad0, 0.034);
    /* destello de rayos en la punta al ensartar */
    const rayosT = tex(256, 256, (g, w) => {
      const c = w / 2; g.translate(c, c);
      for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, l = c * (k % 2 ? 0.62 : 0.98), an = k % 2 ? 0.05 : 0.075, gr = g.createLinearGradient(0, 0, Math.cos(a) * l, Math.sin(a) * l); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - an) * l, Math.sin(a - an) * l); g.lineTo(Math.cos(a + an) * l, Math.sin(a + an) * l); g.fill(); }
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, c * 0.4); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-c, -c, w, w);
    });
    const rayos = mesh(scene, aroG, new THREE.MeshBasicMaterial({ map: rayosT, color: 0xffe9a0, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), V(0, TY + 0.02, 0.07), false); rayos.visible = false; rayos.renderOrder = 5;
    /* estela que deja la coca en el aire */
    const NT = 14, trP = new Float32Array(NT * 3), trC = new Float32Array(NT * 4), trG = new THREE.BufferGeometry(); trG.setAttribute('position', new THREE.BufferAttribute(trP, 3)); trG.setAttribute('color', new THREE.BufferAttribute(trC, 4));
    const trCol = lin(sk.id === 'fuego' ? 0xff8a2a : sk.id === 'galaxia' ? 0xa08aff : sk.id === 'oro' ? 0xffd34d : 0xfff0c8);
    for (let i = 0; i < NT; i++) { trC[i * 4] = trCol.r; trC[i * 4 + 1] = trCol.g; trC[i * 4 + 2] = trCol.b; trC[i * 4 + 3] = 0; trP[i * 3 + 1] = Y0; }
    const estela = new THREE.Points(trG, new THREE.PointsMaterial({ map: OJ.dotTex, size: 0.11, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); estela.frustumCulled = false; scene.add(estela);
    let trAcc = 0;
    /* motas de polvo doradas flotando en el sol de la plaza */
    const NM = 40, moP = new Float32Array(NM * 3), moV = [], moG = new THREE.BufferGeometry(); moG.setAttribute('position', new THREE.BufferAttribute(moP, 3));
    for (let i = 0; i < NM; i++) { moP[i * 3] = (rnd() - .5) * 2.6; moP[i * 3 + 1] = 0.5 + rnd() * 2.2; moP[i * 3 + 2] = -2.4 + rnd() * 2.9; moV.push(0.012 + rnd() * 0.03, rnd() * TAU); }
    const motas = new THREE.Points(moG, new THREE.PointsMaterial({ map: OJ.dotTex, size: 0.03, color: 0xfff1c4, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); motas.frustumCulled = false; scene.add(motas);
    /* viñeta suave: oscurece apenas las esquinas y centra la mirada en la coca */
    const vinT = tex(256, 256, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, w * 0.28, w / 2, w / 2, w * 0.72); gr.addColorStop(0, 'rgba(30,18,40,0)'); gr.addColorStop(1, 'rgba(30,18,40,.42)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const vin = mesh(cam, aroG, new THREE.MeshBasicMaterial({ map: vinT, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }), V(0, 0, -0.5), false); vin.renderOrder = 9; vin.frustumCulled = false; scene.add(cam);
    const NC = 140, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.026, 0.015), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), NC);
    conf.frustumCulled = false; conf.visible = false; scene.add(conf);
    const cP = [], dummy = new THREE.Object3D();
    for (let i = 0; i < NC; i++) { cP.push({ on: 0, p: V(0, 0, 0), v: V(0, 0, 0), e: new THREE.Euler(), w: V(0, 0, 0), t: 0 }); conf.setColorAt(i, BCOL[i % BCOL.length]); dummy.scale.setScalar(0); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix); }
    function confeti(n) {
      let k = 0;
      for (let i = 0; i < NC && k < n; i++) { const c = cP[i]; if (c.on) continue; k++; c.on = 1; c.t = 2.4 + Math.random() * 1.4; c.p.set((Math.random() - .5) * 1.1, 2.0 + Math.random() * 0.5, (Math.random() - .3) * 0.5); c.v.set((Math.random() - .5) * 0.5, -0.2 - Math.random() * 0.5, 0); c.w.set((Math.random() - .5) * 14, (Math.random() - .5) * 14, (Math.random() - .5) * 14); }
      conf.visible = true;
    }

    /* ---------------- estado ---------------- */
    let tt = 0, est = 'cuelga', anim = null, carga = 0, cargaObj = 0, flick = 0, mece = 0.4, guiaOn = false, hitV = 0, lluvia = 0, racha = 0, rayV = 0, rayK = 1, luzV = 0;
    const c = { x: 0, y: Y0, z: 0, a: 0 }, tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
    view.CONST = { L, R, F0, TOL_X, TOL_ANG };
    view.tray = tray; view.ideal = ideal;
    view.ocupado = () => est === 'vuelo' || est === 'sienta' || est === 'suelta' || est === 'vuelve';
    view.puesta = () => est === 'puesta';
    view.brazo = function (f) { cargaObj = f == null ? 0 : clamp(+f, 0, 1); };
    view.guia = function (f, n) {
      if (f == null) { guiaOn = false; puntos.forEach(m => { m.visible = false; }); aroGuia.visible = false; return; }
      const r = tray(f, 0, n || 0), P = r.pts, m = P.length / 4; let top = 0; for (let k = 1; k < m; k++) if (P[k * 4 + 1] > P[top * 4 + 1]) top = k;
      guiaOn = true;
      for (let k = 0; k < NG; k++) { const i = Math.round((k + 1) / NG * top), q = puntos[k]; q.position.set(P[i * 4], P[i * 4 + 1], P[i * 4 + 2]); q.visible = true; }
      aroGuia.position.set(P[top * 4], P[top * 4 + 1], P[top * 4 + 2]); aroGuia.material.color.set(r.ensarta ? 0x5dff8a : 0xffffff); aroGuia.material.opacity = 0.9; aroGuia.scale.setScalar(0.15); aroGuia.visible = true;
    };
    view.lanzar = function (f, d, n, cb) {
      if (est !== 'cuelga') return false;
      const sim = tray(f, d, n);
      anim = { sim, t: 0, cb, evi: 0, de: { x: c.x, y: c.y } };
      est = 'vuelo'; view.guia(null); cargaObj = 0; flick = 1; mece = 0; OJ.snd.silbido();
      return true;
    };
    view.soltar = function (cb) {
      if (est !== 'puesta') { if (cb) cb(); return false; }
      est = 'suelta'; anim = { t: 0, cb }; OJ.snd.ficha(); return true;
    };
    view.celebrar = function (tipo) {
      if (tipo === 'gana') { lluvia = 1.2; confeti(60); OJ.snd.gana(); return; }
      racha++;      // seguidas sin fallar: cada una celebra un poco más
      const combo = Math.min(racha, 6), fuerte = (tipo === 'maroma' ? 1.6 : 1) * (1 + 0.08 * (combo - 1));
      tmp.set(0, TY + 0.05, 0.06); chOro.explotar(tmp, tmp2.set(0, 1.3 * fuerte, 0.2), 0.3, 1.5 * fuerte, 0.9); if (tipo === 'maroma' || combo >= 2) chBlanca.explotar(tmp, tmp2.set(0, 1.8, 0.2), 0.35, 2, 0.9);
      if (combo >= 3) { chColor.mat.color.copy(BCOL[(racha * 2) % BCOL.length]); chColor.explotar(tmp, tmp2.set(0, 2.1, 0.2), 0.5, 2.3, 1.0); }
      if (combo >= 5) confeti(16);
      aroHit.visible = true; hitV = 1; rayos.visible = true; rayV = 1; rayK = 0.75 + 0.13 * combo + (tipo === 'maroma' ? 0.25 : 0); luzV = 1; OJ.snd.punto(); OJ.vib(fuerte > 1 ? 70 : 40);
    };
    const resultado = s => ({ tipo: s.tipo, ensarta: s.ensarta, causa: s.causa, vueltas: s.vueltas, altura: s.altura, err: s.err });

    function encuadrar(w, h) { const asp = w / h; cam.aspect = asp; cam.fov = clamp(2 * Math.atan(0.36 / asp / 1.62) * 180 / Math.PI, 46, 70); cam.updateProjectionMatrix(); const vh = Math.tan(cam.fov * Math.PI / 360); vin.scale.set(vh * asp * 1.02, vh * 1.02, 1); }
    view.resize = encuadrar; encuadrar(OJ.W || 360, OJ.H || 640);
    cam.position.set(0, 1.2, 1.62); cam.lookAt(0, 1.16, 0);

    view.update = function (dt) {
      tt += dt;
      band[0].rotation.x = Math.sin(tt * 1.3) * 0.12; band[1].rotation.x = Math.sin(tt * 1.1 + 1) * 0.1;
      /* la mano: baja al tomar impulso y da el tirón al soltar */
      carga += (cargaObj - carga) * (1 - Math.exp(-dt * 14));
      if (flick > 0) flick = Math.max(0, flick - dt / 0.3);
      const fl = flick > 0 ? Math.sin(Math.PI * (1 - flick)) : 0, oy = -0.05 * carga + 0.055 * fl + Math.sin(tt * 1.6) * 0.003;
      palo.position.set(0, TY + oy, 0); palo.rotation.z = -0.05 * carga + 0.04 * fl;
      if (est === 'cuelga') {
        mece = Math.max(0.06, mece * Math.exp(-dt * 0.9));
        const th = Math.sin(tt * 5.1) * 0.07 * mece; c.x = Math.sin(th) * (L + HT); c.y = AY + oy - Math.cos(th) * (L + HT); c.z = 0; c.a = th;
      } else if (est === 'vuelo') {
        const s = anim.sim, P = s.pts, n = P.length / 4; anim.t += dt;
        const fi = Math.min(anim.t * 120, n - 1), i = Math.floor(fi), j = Math.min(i + 1, n - 1), u = fi - i;
        c.x = P[i * 4] + (P[j * 4] - P[i * 4]) * u; c.y = P[i * 4 + 1] + (P[j * 4 + 1] - P[i * 4 + 1]) * u; c.z = P[i * 4 + 2] + (P[j * 4 + 2] - P[i * 4 + 2]) * u; c.a = P[i * 4 + 3] + (P[j * 4 + 3] - P[i * 4 + 3]) * u;
        if (anim.t < 0.06) { const k = 1 - anim.t / 0.06; c.x += (anim.de.x - c.x) * k; c.y += (anim.de.y - c.y) * k; }
        while (anim.evi < s.ev.length && s.ev[anim.evi].k <= fi) { const e = s.ev[anim.evi++]; if (e.tipo === 'rebote') { OJ.snd.tabla(); OJ.vib(25); chBlanca.explotar(tmp.set(0, TY, 0.03), tmp2.set(0, 0.6, 0), 0.2, 0.9, 0.4); } else if (e.tipo === 'tiron') { OJ.snd.banda(2.5); OJ.vib(20); } else OJ.snd.banda(1); }
        if (fi >= n - 1) {
          if (s.ensarta) { est = 'sienta'; anim.t = 0; anim.de = { x: c.x, y: c.y, z: c.z, a: c.a }; OJ.snd.taco(0.9); OJ.snd.ficha(); OJ.vib(30); }
          else { est = 'vuelve'; racha = 0; anim.t = 0; anim.de = { x: c.x, y: c.y, z: c.z, a: wrap(c.a) }; }
        }
      } else if (est === 'sienta') {
        anim.t += dt / 0.11; const u = Math.min(1, anim.t), d = anim.de, k = suave(u);
        c.x = d.x * (1 - k); c.y = d.y + (SIENTA + oy - d.y) * k; c.z = d.z * (1 - k); c.a = wrap(d.a) * (1 - k);
        if (u >= 1) { est = 'puesta'; const cb = anim.cb, r = resultado(anim.sim); anim = { t: 0 }; if (cb) cb(r); }
      } else if (est === 'puesta') {
        anim.t += dt; c.x = 0; c.y = SIENTA + oy; c.z = 0; c.a = Math.sin(anim.t * 26) * 0.09 * Math.exp(-anim.t * 7);
      } else if (est === 'vuelve') {
        anim.t += dt / 0.28; const u = Math.min(1, anim.t), d = anim.de, k = suave(u);
        c.x = d.x * (1 - k); c.y = d.y + (Y0 + oy - d.y) * k; c.z = d.z * (1 - k); c.a = d.a * (1 - k);
        if (u >= 1) { est = 'cuelga'; mece = 0.5; const cb = anim.cb, r = resultado(anim.sim); anim = null; if (cb) cb(r); }
      } else if (est === 'suelta') {
        anim.t += dt / 0.6; const u = Math.min(1, anim.t), sube = Math.sin(Math.min(1, u * 3) * Math.PI) * 0.03;
        c.x = 0; c.z = 0.13 * Math.sin(Math.PI * Math.pow(u, 0.6)); c.y = u < 0.22 ? SIENTA + oy + (u / 0.22) * 0.085 : SIENTA + 0.085 + (Y0 - SIENTA - 0.085) * Math.pow((u - 0.22) / 0.78, 2) + oy; c.a = Math.sin(u * Math.PI) * 0.5 + sube * 0;
        if (u >= 1) { est = 'cuelga'; mece = 1; OJ.snd.banda(1); const cb = anim.cb; anim = null; if (cb) cb(); }
      }
      coca.position.set(c.x, c.y, c.z); coca.rotation.z = c.a;
      if (brillo) { brillo.position.set(c.x, c.y, c.z + 0.02); brillo.material.opacity = 0.3 + 0.1 * Math.sin(tt * (dis.mueve ? 13 : 3)); }
      if (luzV > 0) luzV = Math.max(0, luzV - dt / 0.45);
      const fogonazo = 0.28 * luzV * luzV;      // la coca se enciende un instante al ensartar
      if (dis.mueve) { cocaT.offset.x = (tt * 0.06) % 1; cocaM.emissiveIntensity = dis.luz * (0.8 + 0.25 * Math.sin(tt * 11) * Math.sin(tt * 4.3)) + fogonazo; }
      else cocaM.emissiveIntensity = (dis.luz ? dis.luz * (0.85 + 0.15 * Math.sin(tt * 2.2)) : 0) + fogonazo;
      /* la pita, con su panza cuando está floja */
      { const ax = palo.position.x + Math.sin(palo.rotation.z) * 0.101, ay = palo.position.y - 0.101, az = 0.014, bx = c.x - (HT + 0.004) * Math.sin(c.a), by = c.y + (HT + 0.004) * Math.cos(c.a), bz = c.z;
        const dist = Math.hypot(bx - ax, by - ay, bz - az), flo = Math.max(0, L - dist), mx = (ax + bx) / 2 + (est === 'puesta' ? 0.07 : 0) + flo * 0.12, my = (ay + by) / 2 - flo * 0.75 - (est === 'puesta' ? 0.03 : 0), mz = (az + bz) / 2 + flo * 0.1;
        for (let k = 0; k <= NS; k++) {
          const u = k / NS, q = 1 - u, x = q * q * ax + 2 * q * u * mx + u * u * bx, y = q * q * ay + 2 * q * u * my + u * u * by, z = q * q * az + 2 * q * u * mz + u * u * bz;
          let tx = q * (mx - ax) + u * (bx - mx), ty = q * (my - ay) + u * (by - my), tz = q * (mz - az) + u * (bz - mz); const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
          let n1x = ty, n1y = -tx; const nl = Math.hypot(n1x, n1y); if (nl < 1e-4) { n1x = 1; n1y = 0; } else { n1x /= nl; n1y /= nl; }      // un lado del tubo (en el plano de la pantalla) y el otro, perpendicular
          const n2x = -tz * n1y, n2y = tz * n1x, n2z = tx * n1y - ty * n1x;
          for (let j = 0; j < NV; j++) { const o = (k * NV + j) * 3, nx = cosR[j] * n1x + sinR[j] * n2x, ny = cosR[j] * n1y + sinR[j] * n2y, nz = sinR[j] * n2z; pitaN[o] = nx; pitaN[o + 1] = ny; pitaN[o + 2] = nz; pitaP[o] = x + nx * GR; pitaP[o + 1] = y + ny * GR; pitaP[o + 2] = z + nz * GR; }
        }
        pitaG.attributes.position.needsUpdate = true; pitaG.attributes.normal.needsUpdate = true; }
      if (guiaOn) { guiaM.opacity = 0.65 + 0.2 * Math.sin(tt * 6); aroGuia.scale.setScalar(0.15 + 0.012 * Math.sin(tt * 7)); }
      if (hitV > 0) { hitV -= dt / 0.55; aroHit.scale.setScalar(0.1 + (1 - hitV) * 0.4); aroHit.material.opacity = Math.max(0, hitV); if (hitV <= 0) aroHit.visible = false; }
      if (rayV > 0) { rayV -= dt / 0.7; const u = 1 - Math.max(0, rayV); rayos.scale.setScalar((0.16 + 0.5 * (1 - Math.pow(1 - u, 3))) * rayK); rayos.rotation.z = tt * 0.9; rayos.material.opacity = Math.max(0, rayV) * 0.6; if (rayV <= 0) rayos.visible = false; }
      chOro.update(dt); chBlanca.update(dt); chColor.update(dt);
      /* estela: en el aire deja puntos que se apagan */
      { const vuela = est === 'vuelo'; trAcc += dt; let cambia = false;
        if (vuela && trAcc >= 1 / 90) { trAcc = 0; for (let i = NT - 1; i > 0; i--) { trP[i * 3] = trP[i * 3 - 3]; trP[i * 3 + 1] = trP[i * 3 - 2]; trP[i * 3 + 2] = trP[i * 3 - 1]; trC[i * 4 + 3] = trC[i * 4 - 1] * 0.86; } trP[0] = c.x; trP[1] = c.y; trP[2] = c.z; trC[3] = 0.22; cambia = true; }
        else if (!vuela) for (let i = 0; i < NT; i++) if (trC[i * 4 + 3] > 0.002) { trC[i * 4 + 3] *= Math.exp(-dt * 9); cambia = true; }
        if (cambia) { trG.attributes.position.needsUpdate = true; trG.attributes.color.needsUpdate = true; } }
      for (let i = 0; i < NM; i++) { const o = i * 3; moP[o + 1] += moV[i * 2] * dt; moP[o] += Math.sin(tt * 0.6 + moV[i * 2 + 1]) * 0.012 * dt; if (moP[o + 1] > 2.75) moP[o + 1] = 0.5; }
      moG.attributes.position.needsUpdate = true;
      if (lluvia > 0) { const antes = lluvia; lluvia -= dt; if (Math.floor(antes / 0.3) !== Math.floor(lluvia / 0.3)) confeti(22); }
      if (conf.visible) {
        let vivos = 0;
        for (let i = 0; i < NC; i++) {
          const p = cP[i]; if (!p.on) continue; vivos++; p.t -= dt;
          p.v.y = Math.max(p.v.y - 2.5 * dt, -0.75); p.p.addScaledVector(p.v, dt); p.p.x += Math.sin(tt * 3 + i) * 0.12 * dt; p.e.x += p.w.x * dt; p.e.y += p.w.y * dt; p.e.z += p.w.z * dt;
          let s = p.t < 0.4 ? Math.max(0, p.t / 0.4) : 1; if (p.t <= 0 || p.p.y < 0.2) { p.on = 0; s = 0; }
          dummy.position.copy(p.p); dummy.rotation.copy(p.e); dummy.scale.setScalar(s); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix);
        }
        conf.instanceMatrix.needsUpdate = true; if (!vivos) conf.visible = false;
      }
      cam.position.x = Math.sin(tt * 0.45) * 0.012;
    };
    view.dispose = function () { conf.dispose(); OJ.liberar(scene); };
    view.update(0);
    return view;
  };
  OJ.Coca3D.tray = tray; OJ.Coca3D.ideal = ideal;
})();
