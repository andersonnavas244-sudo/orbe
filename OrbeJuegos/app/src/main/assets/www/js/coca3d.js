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
 *   v.celebrar(tipo)        'ensarta' (chispas y aro de luz en la punta) · 'maroma' (más chispas) · 'gana' (lluvia de papelitos)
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

  /* Diseños de la coca: dibujo de la textura (arriba del lienzo = el lado de la pita; abajo = la boca) y material */
  const DIS = {
    madera: { metal: 0, rough: 0.34, env: 0.9, dib(g, w, h) { veta(g, w, h, '#c8935a', 160); banda(g, w, h, .22, .3, '#b3261e'); banda(g, w, h, .3, .335, '#f2b705'); banda(g, w, h, .56, .59, '#f2b705'); banda(g, w, h, .59, .67, '#1f6b47'); banda(g, w, h, .9, 1, '#7a4a22'); } },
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
    const rnd = OJ.rnd, lam = o => new THREE.MeshLambertMaterial(o);
    OJ.semilla(41);

    /* ---------------- la plaza (telón pintado, dibujo propio) ---------------- */
    scene.background = new THREE.Color(0x8fc6ee);
    OJ.entorno(scene, '#9fd0f5', '#b08a5a', [{ p: [4, 8, 4], w: 6, h: 6, c: 0xfff2d0, f: 5 }, { p: [-7, 3, 3], w: 4, h: 5, c: 0xcfe6ff, f: 2 }, { p: [0, 2, 9], w: 8, h: 3, c: 0xffe6c0, f: 1.4 }]);
    const telonT = tex(2048, 1536, (g, w, h) => {
      const cielo = g.createLinearGradient(0, 0, 0, h * .62); cielo.addColorStop(0, '#4fa3e6'); cielo.addColorStop(.7, '#bfe3f7'); cielo.addColorStop(1, '#f7efd2'); g.fillStyle = cielo; g.fillRect(0, 0, w, h);
      const sol = g.createRadialGradient(w * .78, h * .16, 0, w * .78, h * .16, h * .4); sol.addColorStop(0, 'rgba(255,250,215,.95)'); sol.addColorStop(.12, 'rgba(255,244,190,.5)'); sol.addColorStop(1, 'rgba(255,240,180,0)'); g.fillStyle = sol; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 9; k++) { const x = rnd() * w, y = h * (.06 + rnd() * .26), s = 60 + rnd() * 90; g.fillStyle = 'rgba(255,255,255,.8)'; for (let j = 0; j < 6; j++) { g.beginPath(); g.ellipse(x + (j - 2.5) * s * .45, y + Math.sin(j * 1.9) * s * .12, s * (.42 + rnd() * .25), s * (.22 + rnd() * .12), 0, 0, TAU); g.fill(); } }
      [['#7fa6b8', .5, 130], ['#5f8f84', .55, 100], ['#4a7d5a', .6, 70]].forEach((m, q) => { g.fillStyle = m[0]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * m[1] - Math.sin(x * .0031 + q * 2.1) * m[2] - Math.sin(x * .0093 + q) * m[2] * .35 - Math.sin(x * .021 + q * 4) * 10); g.lineTo(w, h); g.fill(); });
      /* casas de pueblo */
      const base = h * .76, cols = ['#fbf6ea', '#f6e3b0', '#f3c9c0', '#fbf6ea', '#cfe6e0', '#fbf6ea', '#f8d98a'], zoc = ['#1f6b47', '#b3261e', '#1e56c9', '#d98a12', '#7a2a6a', '#1f6b47', '#b3261e'];
      let x = -40, k = 0;
      while (x < w) {
        const cw = 230 + rnd() * 150, ch = 250 + rnd() * 130, y = base - ch, c = zoc[k % zoc.length];
        g.fillStyle = cols[k % cols.length]; g.fillRect(x, y, cw, ch); g.fillStyle = c; g.fillRect(x, base - 58, cw, 58);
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
      [[.07, 1], [.44, .8], [.63, 1.1], [.93, .9]].forEach(a => { const ax = w * a[0], s = a[1]; g.fillStyle = '#5a3a1c'; g.fillRect(ax - 12 * s, base - 170 * s, 24 * s, 180 * s); for (let j = 0; j < 14; j++) { g.fillStyle = j % 3 ? '#2f7d3f' : '#3f9a4c'; g.beginPath(); g.arc(ax + (rnd() - .5) * 170 * s, base - 200 * s - rnd() * 150 * s, (50 + rnd() * 40) * s, 0, TAU); g.fill(); } });
      const piso = g.createLinearGradient(0, base, 0, h); piso.addColorStop(0, '#c9ab7c'); piso.addColorStop(1, '#a8855a'); g.fillStyle = piso; g.fillRect(0, base, w, h - base);
      g.strokeStyle = 'rgba(80,50,20,.3)'; g.lineWidth = 2; for (let j = 0; j < 14; j++) { const yy = base + (j / 14) ** 1.6 * (h - base); g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke(); } for (let j = -30; j <= 30; j++) { g.beginPath(); g.moveTo(w / 2 + j * 40, base); g.lineTo(w / 2 + j * 190, h); g.stroke(); }
      g.fillStyle = 'rgba(255,248,225,.16)'; g.fillRect(0, 0, w, h);      // bruma: el fondo queda suave para que resalte la coca
    });
    const telon = mesh(scene, new THREE.PlaneGeometry(10, 7.5), new THREE.MeshBasicMaterial({ map: telonT, toneMapped: false }), V(0, 1.75, -5.2), false);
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
    scene.add(new THREE.HemisphereLight(0xdcefff, 0x9a7a4a, 0.5));
    const solL = new THREE.DirectionalLight(0xfff0d0, 1.05); solL.position.set(2.2, 3.4, 2.6); scene.add(solL);
    const rell = new THREE.DirectionalLight(0xbcd8ff, 0.4); rell.position.set(-2.5, 1.2, 2); scene.add(rell);

    /* ---------------- el palo y la mano ---------------- */
    const palo = new THREE.Group(); palo.position.set(0, TY, 0); scene.add(palo);
    OJ.semilla(7);
    const maderaT = tex(256, 512, (g, w, h) => { veta(g, w, h, '#b9814a', 90); banda(g, w, h, .04, .1, '#b3261e'); banda(g, w, h, .1, .125, '#f2b705'); }), maderaM = std({ map: maderaT, roughness: 0.38, metalness: 0, envMapIntensity: 0.8 });
    mesh(palo, lat([[0, -0.275], [0.013, -0.275], [0.017, -0.265], [0.0175, -0.2], [0.016, -0.15], [0.019, -0.128], [0.019, -0.116], [0.0125, -0.108], [0.0125, -0.094], [0.019, -0.086], [0.0205, -0.074], [0.013, -0.068], [0.0115, -0.035], [0.0085, -0.006], [0.004, 0], [0, 0.0008]], 28), maderaM, null, false);
    const pitaM = lam({ color: 0xf1e6c8 });
    mesh(palo, new THREE.TorusGeometry(0.0135, 0.0028, 6, 20).rotateX(Math.PI / 2), pitaM, V(0, -0.101, 0), false);
    const pielM = std({ color: 0xa5673f, roughness: 0.65, metalness: 0, envMapIntensity: 0.2 });
    const hp = [[esf(0.036, 0.058, 0.04, 20), M([0.014, -0.2, -0.012])]];
    for (let k = 0; k < 4; k++) hp.push([esf(0.037, 0.0135, 0.024, 14), M([0.004, -0.158 - k * 0.0265, 0.02 + (k === 3 ? -0.004 : 0)], [0, 0, 0.06])], [esf(0.013, 0.0125, 0.012, 10), M([0.036, -0.157 - k * 0.0265, 0.012])]);
    hp.push([esf(0.0135, 0.034, 0.0155, 12), M([-0.022, -0.148, 0.016], [0.1, 0, 0.42])], [esf(0.012, 0.016, 0.013, 10), M([-0.01, -0.124, 0.024], [0.2, 0, 0.9])]);
    hp.push([new THREE.CylinderGeometry(0.036, 0.05, 1, 16), Mdir([0.03, -0.235, -0.02], [0.4, -0.86, 0.16])]);
    mesh(palo, unir(hp), pielM, null, false);
    mesh(palo, unir([[new THREE.CylinderGeometry(0.044, 0.056, 1, 18), Mdir([0.17, -0.44, 0.05], [0.42, -0.9, 0.17])]]), std({ color: 0x2f6fb8, roughness: 0.85, metalness: 0, envMapIntensity: 0.2 }), null, false);

    /* ---------------- la coca ---------------- */
    let sk = null; try { sk = OJ.prog && OJ.prog.estilo('coca.coca'); } catch (e) { sk = null; }
    if (opt.estilo) sk = typeof opt.estilo === 'string' ? { id: opt.estilo } : opt.estilo;
    sk = sk || {};
    const dis = DIS[sk.id] || (sk.color ? { metal: sk.metal || 0.1, rough: 0.15, env: 1.4, dib(g, w, h) { g.fillStyle = sk.color; g.fillRect(0, 0, w, h); banda(g, w, h, .27, .3, 'rgba(255,255,255,.75)'); banda(g, w, h, .62, .65, 'rgba(255,255,255,.75)'); } } : DIS.madera);
    OJ.semilla(19);
    const cocaT = tex(1024, 512, (g, w, h) => { dis.dib(g, w, h); });
    cocaT.wrapS = THREE.RepeatWrapping; cocaT.needsUpdate = true;
    const cocaM = std({ map: cocaT, roughness: dis.rough, metalness: dis.metal, envMapIntensity: dis.env, emissive: dis.luz ? 0xffffff : 0x000000, emissiveMap: dis.luz ? cocaT : null, emissiveIntensity: dis.luz || 0 });
    const coca = new THREE.Group(); scene.add(coca);
    const perfil = [[0.0185, -0.055], [0.027, -0.0545], [0.036, -0.049], [0.043, -0.039], [0.0475, -0.026], [0.0495, -0.012], [0.05, 0], [0.0495, 0.012], [0.047, 0.026], [0.042, 0.038], [0.034, 0.047], [0.024, 0.0525], [0.012, 0.0548], [0, 0.055]];
    mesh(coca, lat(perfil, 48), cocaM, null, false);
    mesh(coca, lat([[0.0185, -0.055], [0.017, -0.05], [0.0155, -0.02], [0.012, 0.012], [0.006, 0.02], [0, 0.021]], 24), new THREE.MeshBasicMaterial({ color: 0x1a0d06, side: THREE.DoubleSide }), null, false);
    mesh(coca, unir([[new THREE.TorusGeometry(0.0205, 0.0028, 8, 32), M([0, -0.0545, 0], [Math.PI / 2, 0, 0])], [new THREE.TorusGeometry(0.0495, 0.0016, 6, 48), M([0, 0.012, 0], [Math.PI / 2, 0, 0])], [new THREE.TorusGeometry(0.0495, 0.0016, 6, 48), M([0, -0.012, 0], [Math.PI / 2, 0, 0])]]), std({ color: dis.metal > 0.5 ? 0xb8801a : 0x5a3418, roughness: 0.4, metalness: dis.metal > 0.5 ? 1 : 0, envMapIntensity: 1 }), null, false);
    mesh(coca, new THREE.SphereGeometry(0.0058, 10, 8), pitaM, V(0, 0.057, 0), false);
    const brillo = dis.luz ? sprite(scene, sk.id === 'fuego' ? 0xff8a2a : 0x8a6aff, V(0, Y0, 0), 0.32, 0.35, true) : null;
    /* la pita: una cinta que se recalcula en cada cuadro */
    const NS = 16, pitaP = new Float32Array((NS + 1) * 6), pitaG = new THREE.BufferGeometry(); pitaG.setAttribute('position', new THREE.BufferAttribute(pitaP, 3));
    { const ix = []; for (let k = 0; k < NS; k++) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } pitaG.setIndex(ix); }
    const pita = mesh(scene, pitaG, new THREE.MeshBasicMaterial({ color: 0xf4ead0, side: THREE.DoubleSide }), null, false); pita.frustumCulled = false;

    /* ---------------- guía y efectos ---------------- */
    const NG = 12, guiaM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), guiaG = new THREE.SphereGeometry(0.008, 8, 6);
    const puntos = []; for (let k = 0; k < NG; k++) { const m = mesh(scene, guiaG, guiaM, null, false); m.visible = false; puntos.push(m); }
    const aroT = tex(128, 128, (g, w) => { g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, w / 2, w * .38, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 24; g.stroke(); });
    const aroM = c => new THREE.MeshBasicMaterial({ map: aroT, color: c, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const aroG = new THREE.PlaneGeometry(1, 1), aroGuia = mesh(scene, aroG, aroM(0xffffff), null, false), aroHit = mesh(scene, aroG, aroM(0xffe14d), V(0, TY, 0.05), false);
    aroGuia.material.blending = THREE.NormalBlending; aroGuia.visible = aroHit.visible = false;
    const chOro = new OJ.Chispas(scene, 120, 0xffd34d, 0.04), chBlanca = new OJ.Chispas(scene, 80, 0xfff6dc, 0.03);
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
    let tt = 0, est = 'cuelga', anim = null, carga = 0, cargaObj = 0, flick = 0, mece = 0.4, guiaOn = false, hitV = 0, lluvia = 0;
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
      const fuerte = tipo === 'maroma' ? 1.6 : 1;
      tmp.set(0, TY + 0.05, 0.06); chOro.explotar(tmp, tmp2.set(0, 1.3 * fuerte, 0.2), 0.3, 1.5 * fuerte, 0.9); if (fuerte > 1) chBlanca.explotar(tmp, tmp2.set(0, 1.8, 0.2), 0.35, 2, 0.9);
      aroHit.visible = true; hitV = 1; OJ.snd.punto(); OJ.vib(fuerte > 1 ? 70 : 40);
    };
    const resultado = s => ({ tipo: s.tipo, ensarta: s.ensarta, causa: s.causa, vueltas: s.vueltas, altura: s.altura, err: s.err });

    function encuadrar(w, h) { const asp = w / h; cam.aspect = asp; cam.fov = clamp(2 * Math.atan(0.36 / asp / 1.62) * 180 / Math.PI, 46, 70); cam.updateProjectionMatrix(); }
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
          else { est = 'vuelve'; anim.t = 0; anim.de = { x: c.x, y: c.y, z: c.z, a: wrap(c.a) }; }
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
      if (dis.mueve) { cocaT.offset.x = (tt * 0.06) % 1; cocaM.emissiveIntensity = dis.luz * (0.8 + 0.25 * Math.sin(tt * 11) * Math.sin(tt * 4.3)); }
      else if (dis.luz) cocaM.emissiveIntensity = dis.luz * (0.85 + 0.15 * Math.sin(tt * 2.2));
      /* la pita, con su panza cuando está floja */
      { const ax = palo.position.x + Math.sin(palo.rotation.z) * 0.101, ay = palo.position.y - 0.101, az = 0.014, bx = c.x - (HT + 0.004) * Math.sin(c.a), by = c.y + (HT + 0.004) * Math.cos(c.a), bz = c.z;
        const dist = Math.hypot(bx - ax, by - ay, bz - az), flo = Math.max(0, L - dist), mx = (ax + bx) / 2 + (est === 'puesta' ? 0.07 : 0) + flo * 0.12, my = (ay + by) / 2 - flo * 0.75 - (est === 'puesta' ? 0.03 : 0), mz = (az + bz) / 2 + flo * 0.1;
        let lx = ax, ly = ay;
        for (let k = 0; k <= NS; k++) {
          const u = k / NS, q = 1 - u, x = q * q * ax + 2 * q * u * mx + u * u * bx, y = q * q * ay + 2 * q * u * my + u * u * by, z = q * q * az + 2 * q * u * mz + u * u * bz;
          const u2 = Math.min(1, u + 0.02), q2 = 1 - u2; let tx = (q2 * q2 * ax + 2 * q2 * u2 * mx + u2 * u2 * bx) - x, ty = (q2 * q2 * ay + 2 * q2 * u2 * my + u2 * u2 * by) - y; if (k === NS) { tx = x - lx; ty = y - ly; }
          const tl = Math.hypot(tx, ty) || 1, nx = -ty / tl * 0.0022, ny = tx / tl * 0.0022, o = k * 6;
          pitaP[o] = x + nx; pitaP[o + 1] = y + ny; pitaP[o + 2] = z; pitaP[o + 3] = x - nx; pitaP[o + 4] = y - ny; pitaP[o + 5] = z; lx = x; ly = y;
        }
        pitaG.attributes.position.needsUpdate = true; }
      if (guiaOn) { guiaM.opacity = 0.65 + 0.2 * Math.sin(tt * 6); aroGuia.scale.setScalar(0.15 + 0.012 * Math.sin(tt * 7)); }
      if (hitV > 0) { hitV -= dt / 0.55; aroHit.scale.setScalar(0.1 + (1 - hitV) * 0.4); aroHit.material.opacity = Math.max(0, hitV); if (hitV <= 0) aroHit.visible = false; }
      chOro.update(dt); chBlanca.update(dt);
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
