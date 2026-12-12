/*
 * Rana 3D — SOLO la parte visual y la física de la rana tradicional de tienda (la de argollas, no la bolirana).
 * Un cajón de madera pintado con la rana de bronce sentada encima con la boca abierta, huecos con número, dos
 * puentecitos y un molinillo que gira. El jugador lanza argollas desde unos 2,2 m; la mesa se ve desde atrás del
 * jugador y algo elevada. Las reglas, los turnos, la máquina y la interfaz HTML van en otro archivo.
 *
 * Uso:   const v = OJ.Rana3D({ });  OJ.setGame(v);
 *   opt.puntos = { boca: 500, molino: 200, ... }   cambia los puntos de las casillas (se repintan los números de la mesa)
 *   opt.rana = 'oro'  /  opt.argollas = 'acero'    fuerza un diseño (si no, se lee el de la tienda)
 *
 * Devuelve { scene, cam, exposure, nombre, update(dt), dispose(), resize(w, h) } y además:
 *   v.CASILLAS                 lista de casillas: { id, tipo, puntos, x, y, z }   (tipo: 'boca' | 'molino' | 'puente' | 'hueco')
 *                              ids: boca, molino, puenteI, puenteD, fondoI, fondoD, medioI, medioD, frenteI, frenteCI, frenteCD, frenteD
 *   v.tray(angulo, fuerza, efecto, t0)   o   v.tray({ angulo, fuerza, efecto, t0, aire })
 *                              FUNCIÓN PURA: simula el lanzamiento completo sin mover nada en pantalla. Devuelve
 *                              { casilla, puntos, tipo, por, pts, ev, toque, dur, golpe }
 *                                casilla  id de la casilla donde entró, o null
 *                                tipo     'boca' | 'molino' | 'puente' | 'hueco' | 'mesa' (quedó sobre la mesa, 0 puntos) | 'fuera' (al piso)
 *                                por      si salió: 'corto' | 'largo' | 'lado' | 'salio'
 *                                pts      recorrido [x, y, z, x, y, z, ...], un punto cada 1/120 s
 *                                ev       golpes para el sonido [{ k, tipo, f }]      toque  [x, z] del primer contacto con la mesa (o null)
 *                              angulo en radianes (0 = derecho a la rana, positivo = a la derecha, útil entre ±ANG_MAX),
 *                              fuerza 0..1, efecto −1..1 (curva la argolla en el aire), t0 = hora de la vista (v.hora()) al lanzar:
 *                              solo importa para el molinillo, que deja pasar o batea la argolla según cómo estén las aspas.
 *   v.apuntarA(id)             { angulo, fuerza, ok } para caer en esa casilla (sin efecto). Para la máquina y las pistas.
 *   v.lanzar(angulo, fuerza, efecto, cb)   anima el vuelo con la misma simulación y al terminar llama cb({ casilla, puntos, tipo, por })
 *   v.guia(angulo, fuerza, efecto)         línea de puntos del recorrido por el aire y marca donde cae;  v.guia(null) la quita
 *   v.guiaLargo(k)             qué parte del recorrido muestra la guía (0.15..1; con menos de 1 no marca donde cae)
 *   v.brazo(fuerza, angulo)    anticipación: la mano echa la argolla hacia atrás según la fuerza (0..1);  v.brazo(null) la relaja
 *   v.mano(ver)                muestra u oculta la mano (por ejemplo cuando lanza la máquina)
 *   v.celebrar(tipo, id)       'boca' = épica (la rana brilla, salta, croa, chispas, rayos y confeti) · 'molino' · 'puente' · 'hueco'
 *                              (chispas en esa casilla; id opcional, si no se da es la última donde entró una argolla) · 'gana' (confeti)
 *   v.resaltar(id)             aro de luz que late sobre una casilla (null lo quita)
 *   v.limpiar(cb)              recoge las argollas de la mesa y del piso para el siguiente turno
 *   v.ocupado()                true mientras hay un vuelo o una recogida en curso
 *   v.hora()                   reloj de la vista (segundos); pásalo como t0 a tray si quieres predecir el molinillo
 * También sin crear la vista:  OJ.Rana3D.tray, OJ.Rana3D.apuntarA, OJ.Rana3D.CASILLAS, OJ.Rana3D.ANG_MAX
 *
 * Diseños de la tienda (lo que devuelve OJ.prog.estilo es { id, color, ... }):
 *   'rana.rana'      ids: bronce (por defecto), oro, esmeralda, lava, neon, cristal, diamante
 *   'rana.argollas'  ids: hierro (por defecto), cobre, roja, azul, oro, neon, cristal, arcoiris (cada argolla de un color)
 *   Campos opcionales en los dos: color (cambia el color base; con un id desconocido sale metal de ese color),
 *   metal (0..1), rough (0..1), brilla (color de luz propia).
 * Sonido: el croar usa OJ.snd.croar() si existe; si no, uno sintetizado aquí (respeta el silencio de OJ.audio).
 * Todas las animaciones avanzan solo con update(dt).
 */
(function () {
  const GENTE_TIENDA = true;      // personas de ambiente con los modelos realistas de alta calidad (josh, joe, david, pete)
  'use strict';
  const { V, std, tex, mesh, sprite, clamp } = OJ;
  const TAU = Math.PI * 2, G = 9.8, DT = 1 / 240;
  const TOP = 0.78, MX = 0.4, MZ = 0.5;                 // altura de la tapa y medio ancho / medio largo
  const AR = 0.027, AT = 0.0065;                        // argolla: radio y grosor
  const P0 = [0, 1.42, 2.0], ELEV = 30 * Math.PI / 180, S_MIN = 2.9, S_MAX = 4.7, EFECTO = 1.5, ROCE = 4, HR = 0.052;
  const ANG_MAX = 0.24, PARED_Z = -1.5;
  const RANA = { x: 0, z: -0.2 }, NY = 0.743, NZ = 0.669;        // la boca mira hacia arriba y hacia el jugador
  const BOCA = { x: 0, y: TOP + 0.2, z: RANA.z + 0.07, ax: 0.062, ay: 0.05 };
  const MOL = { x: 0, z: 0.14, r: 0.075, w: 2.2 }, PUENTE_W = 0.058;
  const CASILLAS = [
    { id: 'boca', tipo: 'boca', puntos: 500, x: BOCA.x, y: BOCA.y, z: BOCA.z },
    { id: 'molino', tipo: 'molino', puntos: 200, x: MOL.x, y: TOP, z: MOL.z },
    { id: 'puenteI', tipo: 'puente', puntos: 150, x: -0.25, y: TOP, z: -0.1 },
    { id: 'puenteD', tipo: 'puente', puntos: 150, x: 0.25, y: TOP, z: -0.1 },
    { id: 'fondoI', tipo: 'hueco', puntos: 100, x: -0.27, y: TOP, z: -0.38 },
    { id: 'fondoD', tipo: 'hueco', puntos: 100, x: 0.27, y: TOP, z: -0.38 },
    { id: 'medioI', tipo: 'hueco', puntos: 50, x: -0.27, y: TOP, z: 0.13 },
    { id: 'medioD', tipo: 'hueco', puntos: 50, x: 0.27, y: TOP, z: 0.13 },
    { id: 'frenteI', tipo: 'hueco', puntos: 10, x: -0.28, y: TOP, z: 0.35 },
    { id: 'frenteCI', tipo: 'hueco', puntos: 20, x: -0.095, y: TOP, z: 0.37 },
    { id: 'frenteCD', tipo: 'hueco', puntos: 20, x: 0.095, y: TOP, z: 0.37 },
    { id: 'frenteD', tipo: 'hueco', puntos: 10, x: 0.28, y: TOP, z: 0.35 }
  ];
  const SUELO = CASILLAS.slice(1);
  /* la rana para la física: esferas [x, y, z, radio] */
  const RS = [[0, TOP + 0.09, RANA.z - 0.04, 0.105], [0, TOP + 0.105, RANA.z + 0.03, 0.058], [0, TOP + 0.165, RANA.z + 0.005, 0.066]];
  const libre = (x, z, t) => {       // ¿las aspas del molinillo dejan pasar?
    const m = (((Math.atan2(z - MOL.z, x - MOL.x) - MOL.w * t) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    return m > 0.24 && m < Math.PI / 2 - 0.24;
  };
  function cerca(x, z) { let c = SUELO[0], d = 9; for (const q of SUELO) { const dd = Math.hypot(x - q.x, z - q.z); if (dd < d) { d = dd; c = q; } } return { c, d }; }

  /* ---------------- la simulación (pura y determinista) ---------------- */
  function tray(a, f, e, t0, aire) {
    if (a && typeof a === 'object') { f = a.fuerza; e = a.efecto; t0 = a.t0; aire = a.aire; a = a.angulo; }
    a = +a || 0; f = clamp(f == null ? 0.5 : +f, 0, 1); e = clamp(+e || 0, -1, 1); t0 = +t0 || 0;
    const s = S_MIN + (S_MAX - S_MIN) * f, ch = Math.cos(ELEV) * s;
    const p = [P0[0], P0[1], P0[2]], v = [Math.sin(a) * ch, Math.sin(ELEV) * s, -Math.cos(a) * ch];
    const pts = [p[0], p[1], p[2]], ev = [];
    let modo = 0, res = null, toque = null, por = null, golpe = false, ult = null, i = 0, dAnt = 1;
    const evento = (tipo, fz) => ev.push({ k: pts.length / 3, tipo, f: fz });
    const entra = c => { res = { casilla: c.id, puntos: c.puntos, tipo: c.tipo }; };
    const batea = () => {              // un aspa del molinillo le pega a la argolla
      const dx = p[0] - MOL.x, dz = p[2] - MOL.z, d = Math.hypot(dx, dz) || 1e-4;
      v[0] = -dz / d * 0.9 + dx / d * 0.7; v[2] = dx / d * 0.9 + dz / d * 0.7; v[1] = 1.25; p[1] = TOP + AT + 0.002; modo = 0; golpe = true; evento('molino', 2);
    };
    for (; i < 2880 && !res; i++) {
      const t = t0 + i * DT;
      if (modo === 0) {
        if (!toque && !golpe) v[0] += e * EFECTO * DT;
        v[1] -= G * DT; p[0] += v[0] * DT; p[1] += v[1] * DT; p[2] += v[2] * DT;
        /* la boca: un óvalo inclinado; si la argolla lo cruza por dentro, entró; si le pega al labio, rebota */
        const bx = p[0] - BOCA.x, by = p[1] - BOCA.y, bz = p[2] - BOCA.z, d = by * NY + bz * NZ;
        if (dAnt > 0 && d <= 0 && Math.abs(bx) < 0.13) {
          const ly = by * NZ - bz * NY, q = (bx / BOCA.ax) ** 2 + (ly / BOCA.ay) ** 2;
          if (q <= 1) { entra(CASILLAS[0]); break; }
          if (q <= 2.3) {
            const vn = v[1] * NY + v[2] * NZ; if (vn < 0) { v[1] -= 1.42 * vn * NY; v[2] -= 1.42 * vn * NZ; }
            v[0] += bx / BOCA.ax * 0.55; p[1] += NY * 0.004; p[2] += NZ * 0.004; golpe = true; evento('rana', Math.abs(vn)); dAnt = 1e-3;
          } else dAnt = d;
        } else dAnt = d;
        for (const sp of RS) {
          const dx = p[0] - sp[0], dy = p[1] - sp[1], dz = p[2] - sp[2], dd = Math.hypot(dx, dy, dz), r = sp[3] + AR * 0.5;
          if (dd < r && dd > 1e-6) {
            const nx = dx / dd, ny = dy / dd, nz = dz / dd, vn = v[0] * nx + v[1] * ny + v[2] * nz;
            if (vn < 0) { v[0] -= 1.4 * vn * nx; v[1] -= 1.4 * vn * ny; v[2] -= 1.4 * vn * nz; evento('rana', -vn); }
            p[0] = sp[0] + nx * r; p[1] = sp[1] + ny * r; p[2] = sp[2] + nz * r; golpe = true;
          }
        }
        /* espaldar y barandas */
        if (v[2] < 0 && p[2] <= -MZ + AR && p[2] > -MZ - 0.1 && p[1] < TOP + 0.42 && p[1] > TOP - 0.02 && Math.abs(p[0]) < MX + 0.04) {
          p[2] = -MZ + AR; v[2] = -v[2] * 0.35; v[0] *= 0.8; evento('tabla', Math.abs(v[2]) * 3);
        }
        if (Math.abs(p[0]) >= MX - AR && Math.abs(p[0]) < MX + 0.05 && p[1] < TOP + 0.06 && p[1] > TOP - 0.02 && Math.abs(p[2]) < MZ && v[0] * p[0] > 0) {
          p[0] = Math.sign(p[0]) * (MX - AR); v[0] = -v[0] * 0.5; evento('tabla', Math.abs(v[0]) * 3);
        }
        const dentro = Math.abs(p[0]) < MX && Math.abs(p[2]) < MZ;
        if (dentro && v[1] < 0 && p[1] <= TOP + AT && p[1] > TOP - 0.06) {
          p[1] = TOP + AT; if (!toque) toque = [p[0], p[2]];
          const n = cerca(p[0], p[2]), vy = -v[1];
          if (n.c.tipo === 'hueco' && n.d < HR - 0.014) { entra(n.c); break; }
          if (n.c.tipo === 'molino' && n.d < MOL.r - 0.012) { if (libre(p[0], p[2], t)) { entra(n.c); break; } batea(); }
          else if (n.c.tipo === 'puente' && n.d < 0.05) { v[1] = vy * 0.4 + 0.4; v[2] = Math.abs(v[2]) * 0.45; v[0] *= 0.6; golpe = true; evento('rana', vy); }
          else if (vy > 1.1) { v[1] = vy * 0.28; v[0] *= 0.5; v[2] *= 0.5; evento('cae', vy); }
          else { modo = 1; v[1] = 0; v[0] *= 0.8; v[2] *= 0.8; evento('cae', vy * 0.6); }
          if (aire) break;
        }
        if (p[1] < TOP - 0.02) {
          if (!por) por = p[2] > MZ ? 'corto' : p[2] < -MZ ? 'largo' : 'lado';
          if (aire) break;
          const ex = MX + 0.06 - Math.abs(p[0]), ez = MZ + 0.06 - Math.abs(p[2]);
          if (ex > 0 && ez > 0 && p[1] > 0.3) {            // choca con el cajón
            if (ez < ex) { const sg = p[2] > 0 ? 1 : -1; p[2] = sg * (MZ + 0.06); v[2] = sg * Math.abs(v[2]) * 0.3; }
            else { const sg = p[0] > 0 ? 1 : -1; p[0] = sg * (MX + 0.06); v[0] = sg * Math.abs(v[0]) * 0.3; }
            evento('tabla', 1.5);
          }
        }
        if (p[2] < PARED_Z + AR) { p[2] = PARED_Z + AR; v[2] = Math.abs(v[2]) * 0.3; evento('tabla', 2); }
        if (Math.abs(p[0]) > 1.25) { p[0] = Math.sign(p[0]) * 1.25; v[0] = -v[0] * 0.3; }
        if (p[1] <= AT) {
          p[1] = AT; const vy = -v[1];
          if (vy > 1.2) { v[1] = vy * 0.3; v[0] *= 0.55; v[2] *= 0.55; evento('piso', vy); } else { modo = 2; v[1] = 0; }
        }
      } else if (modo === 1) {
        let sp = Math.hypot(v[0], v[2]);
        if (sp > 0) { const dec = Math.min(sp, ROCE * DT); v[0] -= v[0] / sp * dec; v[2] -= v[2] / sp * dec; sp -= dec; }
        p[0] += v[0] * DT; p[2] += v[2] * DT;
        if (Math.abs(p[0]) > MX - AR) { p[0] = Math.sign(p[0]) * (MX - AR); v[0] = -v[0] * 0.5; evento('tabla', Math.abs(v[0]) * 3); }
        if (p[2] < -MZ + AR) { p[2] = -MZ + AR; v[2] = Math.abs(v[2]) * 0.45; evento('tabla', Math.abs(v[2]) * 3); }
        if (p[2] > MZ) { modo = 0; por = 'salio'; continue; }
        const fx = p[0] - RANA.x, fz = p[2] - RANA.z, fd = Math.hypot(fx, fz), fr = 0.135 + AR;      // la base de la rana
        if (fd < fr && fd > 1e-5) { const nx = fx / fd, nz = fz / fd, vn = v[0] * nx + v[2] * nz; if (vn < 0) { v[0] -= 1.4 * vn * nx; v[2] -= 1.4 * vn * nz; evento('rana', -vn); } p[0] = RANA.x + nx * fr; p[2] = RANA.z + nz * fr; golpe = true; }
        for (const c of SUELO) {
          const dx = p[0] - c.x, dz = p[2] - c.z, d = Math.hypot(dx, dz);
          if (c.tipo === 'puente') {
            for (let sx = -1; sx <= 1; sx += 2) {        // las dos patas del puente
              const qx = p[0] - (c.x + sx * PUENTE_W), qd = Math.hypot(qx, dz), qr = 0.022;
              if (qd < qr && qd > 1e-5) { const nx = qx / qd, nz = dz / qd, vn = v[0] * nx + v[2] * nz; if (vn < 0) { v[0] -= 1.5 * vn * nx; v[2] -= 1.5 * vn * nz; evento('rana', -vn); } p[0] = c.x + sx * PUENTE_W + nx * qr; p[2] = c.z + nz * qr; }
            }
            if (d < 0.034 && sp < 1.9) { entra(c); break; }
            continue;
          }
          const cap = c.tipo === 'molino' ? MOL.r - 0.012 : HR - 0.014;
          if (d < cap) {
            if (c.tipo === 'molino') { if (libre(p[0], p[2], t)) { entra(c); break; } batea(); break; }
            if (sp < 1.5) { entra(c); break; }
            if (ult !== c) { ult = c; v[0] *= 0.8; v[2] *= 0.8; evento('salto', sp); }
          } else if (ult === c && d > cap + 0.02) ult = null;
        }
        if (!res && modo === 1 && sp < 0.03) {
          const n = cerca(p[0], p[2]);
          if (n.c.tipo !== 'puente' && n.d < (n.c.tipo === 'molino' ? MOL.r : HR) + 0.004) entra(n.c); else res = { casilla: null, puntos: 0, tipo: 'mesa' };
        }
      } else {
        const sp = Math.hypot(v[0], v[2]);
        if (sp < 0.05) { res = { casilla: null, puntos: 0, tipo: 'fuera' }; break; }
        const dec = Math.min(sp, 5 * DT); v[0] -= v[0] / sp * dec; v[2] -= v[2] / sp * dec; p[0] += v[0] * DT; p[2] += v[2] * DT;
        if (p[2] < PARED_Z + AR) { p[2] = PARED_Z + AR; v[2] = Math.abs(v[2]) * 0.3; }
        if (Math.abs(p[0]) > 1.25) { p[0] = Math.sign(p[0]) * 1.25; v[0] = -v[0] * 0.3; }
      }
      if (i & 1) pts.push(p[0], p[1], p[2]);
    }
    pts.push(p[0], p[1], p[2]);
    if (!res) res = aire ? { casilla: null, puntos: 0, tipo: 'aire' } : modo === 1 ? { casilla: null, puntos: 0, tipo: 'mesa' } : { casilla: null, puntos: 0, tipo: 'fuera' };
    if (res.tipo === 'fuera') res.por = por || 'lado';
    res.pts = pts; res.ev = ev; res.toque = toque; res.golpe = golpe; res.dur = (pts.length / 3 - 1) / 120; res.fin = [p[0], p[1], p[2]];
    return res;
  }
  /* Ángulo y fuerza para caer en una casilla (sin efecto): prueba la fuerza de punta a punta y se queda con el centro del tramo que acierta */
  function apuntarA(id, t0) {
    const c = CASILLAS.find(q => q.id === id) || CASILLAS[0], ang = Math.atan2(c.x - P0[0], P0[2] - c.z), N = 100;
    let ini = -1, mejor = null, cercaF = 0.5, cercaD = 9;
    for (let k = 0; k <= N + 1; k++) {
      const r = k <= N ? tray(ang, k / N, 0, t0 || 0) : null, ok = !!r && r.casilla === c.id;
      if (ok && ini < 0) ini = k;
      if (!ok && ini >= 0) { if (!mejor || k - ini > mejor[1] - mejor[0]) mejor = [ini, k]; ini = -1; }
      if (r) { const d = Math.hypot(r.fin[0] - c.x, r.fin[2] - c.z); if (d < cercaD) { cercaD = d; cercaF = k / N; } }
    }
    return mejor ? { angulo: ang, fuerza: (mejor[0] + mejor[1] - 1) / 2 / N, ok: true } : { angulo: ang, fuerza: cercaF, ok: false };
  }

  /* ---------------- ayudas ---------------- */
  const FUENTE = "'Baloo 2', 'Arial Rounded MT Bold', Arial, sans-serif";
  const suave = u => u * u * (3 - 2 * u);
  const esf = (rx, ry, rz, seg) => new THREE.SphereGeometry(1, seg || 16, Math.max(6, Math.round((seg || 16) * 0.66))).scale(rx, ry, rz);
  const M = (p, r, s) => new THREE.Matrix4().compose(V(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0)), s ? V(s[0], s[1], s[2]) : V(1, 1, 1));
  const Mdir = (a, b) => { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); return new THREE.Matrix4().compose(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, l, 1)); };
  function unir(partes) {            // une piezas [geometría, matriz] en una sola malla (una llamada de dibujo)
    const gs = partes.map(q => { const g = q[0].index ? q[0].toNonIndexed() : q[0]; if (q[1]) g.applyMatrix4(q[1]); if (g !== q[0]) q[0].dispose(); return g; });
    let n = 0; gs.forEach(g => { n += g.attributes.position.count; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0;
    gs.forEach(g => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    return g;
  }
  function estilo(cat, forzado) {
    let s = null; try { s = OJ.prog && OJ.prog.estilo(cat); } catch (e) { s = null; }
    if (forzado) s = typeof forzado === 'string' ? { id: forzado } : forzado;
    return s || {};
  }
  /* Diseños: c color, metal, rough, vidrio (opacidad), brilla (luz propia) y bi (fuerza de la luz), dibujo de la textura */
  const D_RANA = {
    bronce: { c: '#e6b04c', metal: 0.8, rough: 0.3, patina: 'rgba(60,120,90,', env: 2.0 },
    oro: { c: '#ffc53a', metal: 1, rough: 0.16, env: 1.6 },
    esmeralda: { c: '#14b866', metal: 0.25, rough: 0.05, vidrio: 0.8, brilla: 0x0a7a40, bi: 0.35, env: 2.2 },
    lava: { c: '#1d0b07', metal: 0.2, rough: 0.7, grietas: '#ff6a1a', brilla: 0xff5a1a, bi: 1.4, env: 0.6 },
    neon: { c: '#0b0d14', metal: 0.7, rough: 0.28, lineas: '#39ffa0', brilla: 0x39ffa0, bi: 1.5, env: 1.2 },
    cristal: { c: '#d4f1ff', metal: 0.1, rough: 0.03, vidrio: 0.5, env: 2.6 },
    diamante: { c: '#f4fbff', metal: 1, rough: 0.03, facetas: true, brilla: 0x7fb4ff, bi: 0.22, env: 2.8 }
  };
  const D_ARG = {
    hierro: { c: '#aab0b8', metal: 1, rough: 0.3, env: 1.4 }, cobre: { c: '#e0915a', metal: 1, rough: 0.22, env: 1.5 }, roja: { c: '#d32f2f', metal: 0.3, rough: 0.2, env: 1.3 }, azul: { c: '#2a5ad0', metal: 0.3, rough: 0.2, env: 1.3 },
    arcoiris: { c: '#ffffff', metal: 0.15, rough: 0.25, env: 0.9 }, bronce: { c: '#e0a53c', metal: 1, rough: 0.24, env: 1.5 }, acero: { c: '#dfe4ea', metal: 1, rough: 0.18, env: 1.6 }, oro: { c: '#ffd04a', metal: 1, rough: 0.12, env: 1.8 },
    esmeralda: { c: '#1fd27a', metal: 0.4, rough: 0.06, vidrio: 0.85, brilla: 0x0a7a40, bi: 0.4, env: 2.2 }, lava: { c: '#2a0d06', metal: 0.3, rough: 0.5, brilla: 0xff5a1a, bi: 1.6, env: 0.8 },
    neon: { c: '#0c1018', metal: 0.5, rough: 0.3, brilla: 0x3ff3ff, bi: 1.8, env: 1 }, cristal: { c: '#d8f3ff', metal: 0.1, rough: 0.03, vidrio: 0.55, env: 2.6 },
    diamante: { c: '#ffffff', metal: 1, rough: 0.02, facetas: true, brilla: 0x8fc0ff, bi: 0.3, env: 3 }
  };
  function material(tabla, sk, mapa, brillaT) {
    const d = Object.assign({}, tabla[sk.id] || (sk.color ? { c: sk.color, metal: 1, rough: 0.28, env: 1.4 } : (tabla.hierro || tabla.bronce)));
    if (sk.color) d.c = sk.color; if (sk.metal != null) d.metal = sk.metal; if (sk.rough != null) d.rough = sk.rough; if (sk.brilla != null) { d.brilla = sk.brilla; d.bi = d.bi || 0.8; }
    const m = new THREE.MeshPhysicalMaterial({ color: mapa ? 0xffffff : d.c, map: mapa || null, metalness: d.metal, roughness: d.rough, envMapIntensity: d.env || 1.2, flatShading: !!d.facetas,
      clearcoat: d.laca != null ? d.laca : (d.metal >= 0.9 ? 0.55 : 0.35), clearcoatRoughness: 0.16,
      emissive: d.brilla || 0x000000, emissiveMap: d.brilla && brillaT ? brillaT : null, emissiveIntensity: d.brilla ? d.bi : 0 });
    if (d.vidrio) { m.transparent = true; m.opacity = d.vidrio; }
    m.userData.d = d; return m;
  }

  /* Fotos reales (img/tex, Poly Haven CC0) encima de un material que ya tiene su textura pintada: si el archivo no está, el material
     queda como estaba. nombres = lista por orden de preferencia · mats = un material o varios que comparten las mismas fotos.
     o: { rx, ry, rot, mapas: 'dnr' (color, relieve, aspereza), color (uno o uno por material), roughness, normalScale, listo(nombre) } */
  const cargador = new THREE.TextureLoader();
  function fotoReal(mats, nombres, o, vivas) {
    mats = [].concat(mats); nombres = [].concat(nombres); o = o || {};
    const rx = o.rx || 1, ry = o.ry == null ? rx : o.ry, ns = o.normalScale == null ? 1 : o.normalScale;
    const tipos = [['d', 'diff', 'map'], ['n', 'nor', 'normalMap'], ['r', 'rough', 'roughnessMap']].filter(q => (o.mapas || 'dnr').indexOf(q[0]) >= 0);
    const pon = (q, t, nombre) => {
      if (vivas.muerto) { t.dispose(); return; }
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (o.rot) t.rotation = o.rot; t.anisotropy = OJ.aniso || 4; if (q[0] === 'd') t.encoding = THREE.sRGBEncoding; vivas.push(t);
      mats.forEach((m, k) => {
        if (q[0] === 'd') { if (m.map) vivas.push(m.map); if (o.color != null) { const c = Array.isArray(o.color) ? o.color[k] : o.color; if (c != null) { if (c.isColor) m.color.copy(c); else m.color.set(c); } } }
        if (q[0] === 'n') m.normalScale.set(ns, ns);
        if (q[0] === 'r' && o.roughness != null) m.roughness = o.roughness;
        m[q[2]] = t; m.needsUpdate = true;
      });
      if (q === tipos[0] && o.listo) o.listo(nombre);
    };
    (function probar(i) {
      if (i >= nombres.length || !tipos.length) return;
      const base = 'img/tex/' + nombres[i] + '_';
      cargador.load(base + tipos[0][1] + '.jpg', t => { pon(tipos[0], t, nombres[i]); tipos.slice(1).forEach(q => cargador.load(base + q[1] + '.jpg', t2 => pon(q, t2, nombres[i]), undefined, () => { })); }, undefined, () => probar(i + 1));
    })(0);
  }


  /* ---------- pintura gastada sobre tablas de verdad ----------
     gastar(textura, material, { w, h, tile, rot, gasto, bordes, madera }, vivas): toma un lienzo ya pintado (colores, letreros) y, cuando
     llega la foto de tablas pintadas, lo vuelve esmalte sobre tablas: la veta y las juntas se marcan debajo de la pintura, la pintura se
     pela donde la foto tiene madera a la vista (y más en los cantos) y con lo mismo se arma el mapa de relieve (la pintura queda un pelo
     más alta que la madera pelada). w × h = lo que mide la cara en metros; tile = cuántos metros cubre la foto. Si la foto no llega,
     queda la pintura lisa de siempre. */
  const imgs = {};
  function foto(nombre, cb) {
    let e = imgs[nombre];
    if (!e) { e = imgs[nombre] = { im: new Image(), ok: false, cbs: [] }; e.im.onload = () => { e.ok = true; const l = e.cbs; e.cbs = []; l.forEach(f => f(e.im)); }; e.im.onerror = () => { e.cbs = []; }; e.im.src = 'img/tex/' + nombre + '_diff.jpg'; }
    if (e.ok) setTimeout(() => cb(e.im), 0); else e.cbs.push(cb);
  }
  function normalDe(alt, W, H, F) {      // mapa de relieve (normales) a partir de un mapa de alturas
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), id = g.createImageData(W, H), d = id.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const hx = alt[y * W + (x + 1) % W] - alt[y * W + (x - 1 + W) % W], hy = alt[((y + 1) % H) * W + x] - alt[((y - 1 + H) % H) * W + x];
      const nx = -hx * F, ny = hy * F, l = 1 / Math.hypot(nx, ny, 1), k = (y * W + x) * 4;
      d[k] = (nx * l * 0.5 + 0.5) * 255; d[k + 1] = (ny * l * 0.5 + 0.5) * 255; d[k + 2] = (l * 0.5 + 0.5) * 255; d[k + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(c); t.anisotropy = OJ.aniso || 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function gastar(t, mat, o, vivas) {
    const c = t.image, W = c.width, H = c.height, g = c.getContext('2d'), base = g.getImageData(0, 0, W, H);
    foto(o.foto || 'blue_painted_planks', im => {
      if (vivas.muerto) return;
      const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; const q = tmp.getContext('2d');
      const wM = o.w || 1, hM = o.h || 1, tile = o.tile || 0.9;
      if (o.rot) {      // tablas a lo largo (la foto tiene las tablas acostadas)
        q.setTransform(0, 1, -1, 0, W, 0); const a = H * tile / hM, b = W * tile / wM;
        for (let x = 0; x < H; x += a) for (let y = 0; y < W; y += b) q.drawImage(im, x, y, a + 1, b + 1);
      } else { const a = W * tile / wM, b = H * tile / hM; for (let x = 0; x < W; x += a) for (let y = 0; y < H; y += b) q.drawImage(im, x, y, a + 1, b + 1); }
      let F; try { F = q.getImageData(0, 0, W, H).data; } catch (e) { return; }      // lienzo bloqueado: queda la pintura lisa
      const P = base.data, out = g.createImageData(W, H), D = out.data, alt = new Float32Array(W * H);
      const ga = o.gasto == null ? 0.5 : o.gasto, bo = (o.bordes == null ? 0.05 : o.bordes) * Math.min(W, H), md = o.madera || [0.95, 0.8, 0.62];
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const k = i * 4, r = F[k] / 255, gg = F[k + 1] / 255, b = F[k + 2] / 255, lum = (r + gg + b) / 3;
        const borde = bo > 0 ? Math.max(0, 1 - Math.min(x, W - 1 - x, y, H - 1 - y) / bo) : 0;
        const a0 = -0.015 - 0.04 * ga - 0.06 * borde * borde, u = Math.min(1, Math.max(0, (r - b - a0) / 0.045)), m = u * u * (3 - 2 * u) * (o.max == null ? 1 : o.max);
        const sh = Math.min(1.12, Math.max(0.5, 0.78 + (lum - 0.39) * 1.15));
        D[k] = P[k] * sh * (1 - m) + F[k] * md[0] * m; D[k + 1] = P[k + 1] * sh * (1 - m) + F[k + 1] * md[1] * m; D[k + 2] = P[k + 2] * sh * (1 - m) + F[k + 2] * md[2] * m; D[k + 3] = 255;
        alt[i] = lum * 1.4 + (1 - m) * 0.35;
      }
      g.putImageData(out, 0, 0); t.needsUpdate = true;
      const nt = normalDe(alt, W, H, o.relieve || 2.2); vivas.push(nt);
      mat.normalMap = nt; mat.normalScale.set(1, 1); mat.needsUpdate = true;
    });
  }
  /* ---------- ladrillo tolete a la vista, a escala ----------
     Hilada de 7,5 cm (ladrillo de 6,5 cm + 1 cm de pega) y ladrillos de 24,5 cm en trabe. El lienzo cubre 1,02 × 0,975 m y se repite;
     cada ladrillo tiene su tono, sus poros y sus despiques, y la pega va hundida en el mapa de relieve. pintura = color si está pintado. */
  const LAD_W = 1.02, LAD_H = 0.975;
  function ladrillo(sem, pintura) {
    const W = OJ.HD ? 1024 : 512, H = W, FILAS = 13, POR = 4, fy = 1024 / FILAS, fx = 1024 / POR, pega = 9;      // se dibuja en 1024 y se escala (gama baja: 512)
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const a = document.createElement('canvas'); a.width = W; a.height = H; const ga = a.getContext('2d');
    g.fillStyle = pintura || '#8f877c'; g.fillRect(0, 0, W, H); ga.fillStyle = '#262626'; ga.fillRect(0, 0, W, H); g.scale(W / 1024, H / 1024); ga.scale(W / 1024, H / 1024);
    const caja = (q, x0, y0, w, h, rr) => { q.beginPath(); q.moveTo(x0 + rr, y0); q.arcTo(x0 + w, y0, x0 + w, y0 + h, rr); q.arcTo(x0 + w, y0 + h, x0, y0 + h, rr); q.arcTo(x0, y0 + h, x0, y0, rr); q.arcTo(x0, y0, x0 + w, y0, rr); q.fill(); };
    for (let f = 0; f < FILAS; f++) for (let k = -1; k <= POR; k++) {
      // cada ladrillo con su propio azar (el mismo en las dos puntas del lienzo: al repetirse no se nota la costura)
      let z = ((f * 31 + ((k + POR) % POR) * 7 + (sem || 7) * 13) % 2147483646) + 1; const rb = () => (z = z * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 3; i++) rb();
      const x0 = k * fx + (f % 2 ? fx / 2 : 0) + pega / 2 + (rb() - 0.5) * 3, y0 = f * fy + pega / 2 + (rb() - 0.5) * 2, w = fx - pega + (rb() - 0.5) * 4, h = fy - pega + (rb() - 0.5) * 2, rr = 3 + rb() * 3;
      if (!pintura) {      // cara del ladrillo: su tono, quemado disparejo y alguna mancha de cal
        g.fillStyle = 'hsl(' + (11 + rb() * 13).toFixed(1) + ',' + (48 + rb() * 18).toFixed(0) + '%,' + (30 + rb() * 13).toFixed(0) + '%)'; caja(g, x0, y0, w, h, rr);
        const gr = g.createLinearGradient(x0, y0, x0 + w, y0 + h); gr.addColorStop(0, 'rgba(60,15,5,' + (rb() * 0.35).toFixed(2) + ')'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(255,170,120,' + (rb() * 0.15).toFixed(2) + ')');
        g.fillStyle = gr; caja(g, x0, y0, w, h, rr);
        if (rb() < 0.25) { g.fillStyle = 'rgba(225,215,195,' + (0.1 + rb() * 0.2).toFixed(2) + ')'; g.beginPath(); g.ellipse(x0 + rb() * w, y0 + rb() * h, 10 + rb() * 30, 4 + rb() * 10, 0, 0, 6.3); g.fill(); }
      }
      ga.fillStyle = '#d0d0d0'; caja(ga, x0, y0, w, h, rr);
      for (let p = 0; p < 4; p++) if (rb() < 0.35) {      // despiques en las aristas: se ven hundidos
        const ex = x0 + (rb() < 0.5 ? 0 : w), ey = y0 + rb() * h, rp = 3 + rb() * 7;
        ga.fillStyle = '#5a5a5a'; ga.beginPath(); ga.arc(ex, ey, rp, 0, 6.3); ga.fill();
        if (!pintura) { g.fillStyle = 'rgba(70,40,30,.55)'; g.beginPath(); g.arc(ex, ey, rp, 0, 6.3); g.fill(); }
      }
    }
    // poros y granito, en el color y en el relieve
    g.setTransform(1, 0, 0, 1, 0, 0); ga.setTransform(1, 0, 0, 1, 0, 0);
    const id = g.getImageData(0, 0, W, H), d = id.data, ia = ga.getImageData(0, 0, W, H).data, alt = new Float32Array(W * H);
    for (let i = 0, k = 0; i < W * H; i++, k += 4) {
      const n = (Math.random() - 0.5), pr = Math.random() < 0.012 ? -0.35 : 0, lad = ia[k] / 255;
      const v = 1 + n * (lad > 0.5 ? 0.16 : 0.3) + pr;
      d[k] = Math.min(255, d[k] * v); d[k + 1] = Math.min(255, d[k + 1] * v); d[k + 2] = Math.min(255, d[k + 2] * v);
      alt[i] = lad * 1.2 + n * 0.12 + pr * 0.6;
    }
    g.putImageData(id, 0, 0);
    // la pega es arena con cemento: se suaviza el borde del relieve para que la junta se vea redondeada
    const blur = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let q = -2; q <= 2; q++) sum += alt[y * W + (x + q + W) % W]; blur[y * W + x] = sum / 5; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let q = -2; q <= 2; q++) sum += blur[((y + q + H) % H) * W + x]; alt[y * W + x] = sum / 5 + (alt[y * W + x] - blur[y * W + x]) * 0.5; }
    const map = new THREE.CanvasTexture(c); map.encoding = THREE.sRGBEncoding; map.anisotropy = OJ.aniso || 4; map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return { map, normalMap: normalDe(alt, W, H, 3.2) };
  }
  /* Plano de pared con coordenadas en metros para el ladrillo (u = x / LAD_W, v = y / LAD_H) */
  function paredLadrillo(ancho, y0, y1) {
    const g = new THREE.PlaneGeometry(ancho, y1 - y0), q = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < q.count; i++) u.setXY(i, (q.getX(i) + ancho / 2) / LAD_W, (q.getY(i) + (y0 + y1) / 2) / LAD_H);
    return g;
  }
  /* ---------- canasta de gaseosa de plástico, con sus botellas (sin marcas) ----------
     Paredes caladas (lienzo con huecos y alphaTest), bordes redondeados, rayones del uso y 12 botellas de vidrio con tapa. */
  function canastaGaseosa(color, sem) {
    const g = new THREE.Group(), W = 0.46, D = 0.32, H = 0.3;
    let s = sem || 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    const lado = (w, h) => OJ.tex(256, 192, (q, cw, ch) => {
      q.fillStyle = color; q.fillRect(0, 0, cw, ch);
      const gr = q.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(0.1, 'rgba(255,255,255,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); q.fillStyle = gr; q.fillRect(0, 0, cw, ch);
      for (let k = 0; k < 160; k++) { q.strokeStyle = 'rgba(255,255,255,' + (r() * 0.25).toFixed(2) + ')'; q.lineWidth = 0.6; const x = r() * cw, y = r() * ch; q.beginPath(); q.moveTo(x, y); q.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 8); q.stroke(); }
      for (let k = 0; k < 40; k++) { q.fillStyle = 'rgba(30,20,10,' + (r() * 0.2).toFixed(2) + ')'; q.fillRect(r() * cw, r() * ch, 2 + r() * 10, 1 + r() * 3); }
      q.globalCompositeOperation = 'destination-out';      // los calados
      const n = Math.max(2, Math.round(w / 0.075)), cw2 = (cw - 24) / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const x = 12 + i * cw2 + 4, y = 52 + j * 66, ww = cw2 - 8, hh = 54; q.beginPath(); q.moveTo(x + 6, y); q.arcTo(x + ww, y, x + ww, y + hh, 6); q.arcTo(x + ww, y + hh, x, y + hh, 6); q.arcTo(x, y + hh, x, y, 6); q.arcTo(x, y, x + ww, y, 6); q.fill(); }
      q.beginPath(); q.moveTo(cw / 2 - 40, 14); q.arcTo(cw / 2 + 40, 14, cw / 2 + 40, 38, 10); q.arcTo(cw / 2 + 40, 38, cw / 2 - 40, 38, 10); q.arcTo(cw / 2 - 40, 38, cw / 2 - 40, 14, 10); q.arcTo(cw / 2 - 40, 14, cw / 2 + 40, 14, 10); q.fill();      // la manija
      q.globalCompositeOperation = 'source-over';
    });
    const tl = lado(W, H), tc = lado(D, H);
    const mL = OJ.std({ map: tl, roughness: 0.48, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.5 }), mC = mL.clone(); mC.map = tc;
    [[W, 0, D / 2, 0, mL], [W, 0, -D / 2, Math.PI, mL], [D, W / 2, 0, Math.PI / 2, mC], [D, -W / 2, 0, -Math.PI / 2, mC]].forEach(p => { const m = OJ.mesh(g, new THREE.PlaneGeometry(p[0], H), p[4], OJ.V(p[1], H / 2, p[2])); m.rotation.y = p[3]; });
    const fondoM = OJ.std({ color: new THREE.Color(color).multiplyScalar(0.55), roughness: 0.6, metalness: 0 });
    OJ.mesh(g, new THREE.BoxGeometry(W, 0.012, D), fondoM, OJ.V(0, 0.006, 0));
    [[W + 0.012, 0.022, 0.012, 0, D / 2], [W + 0.012, 0.022, 0.012, 0, -D / 2], [0.012, 0.022, D, W / 2, 0], [0.012, 0.022, D, -W / 2, 0]].forEach(p => OJ.mesh(g, OJ.cajaRedonda(p[0], p[1], p[2], 0.005, 2), fondoM, OJ.V(p[3], H - 0.008, p[4])));      // el borde de arriba, reforzado
    // botellas: vidrio verde o ámbar, sin etiqueta de marca, con tapa metálica
    const bot = new THREE.LatheGeometry([[0, 0], [0.029, 0], [0.031, 0.012], [0.031, 0.15], [0.026, 0.18], [0.012, 0.225], [0.011, 0.27], [0.0135, 0.274], [0.0135, 0.282], [0, 0.284]].map(p => new THREE.Vector2(p[0], p[1])), 14);
    const vid = new THREE.MeshStandardMaterial({ color: r() < 0.5 ? 0x2c5a2a : 0x5a2c0c, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.86, envMapIntensity: 1.6 });
    const inst = new THREE.InstancedMesh(bot, vid, 12), dm = new THREE.Object3D(); let n = 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { dm.position.set(-W / 2 + W / 8 + i * W / 4, 0.012, -D / 2 + D / 6 + j * D / 3); dm.rotation.set((r() - 0.5) * 0.06, r() * 6, (r() - 0.5) * 0.06); dm.updateMatrix(); inst.setMatrixAt(n++, dm.matrix); }
    inst.castShadow = true; g.add(inst);
    return g;
  }


  OJ.Rana3D = function (opt) {
    opt = Object.assign({}, opt);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.08, 30);
    const view = { scene, cam, exposure: 1.08, nombre: 'rana' };
    const CAS = CASILLAS.map(c => Object.assign({}, c, opt.puntos && opt.puntos[c.id] != null ? { puntos: opt.puntos[c.id] } : null));
    const cas = id => CAS.find(c => c.id === id);
    const rnd = OJ.rnd, lam = o => new THREE.MeshLambertMaterial(o);
    const laca = o => std(Object.assign({ metalness: 0 }, o));      // madera pintada con esmalte (material estándar)
    const azar = q => () => (q = q * 16807 % 2147483647) / 2147483647;      // azar propio para los detalles nuevos (no cambia la semilla de lo demás)
    const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const vivas = [], sueltos = [];      // fotos cargadas y materiales que pueden no llegar a entrar a la escena
    OJ.semilla(77);

    /* ---------------- la tienda ---------------- */
    scene.background = new THREE.Color(0x20140c);
    scene.fog = new THREE.Fog(0x20140c, 7, 16);
    OJ.entorno(scene, '#6a4a2e', '#1a110a', [{ p: [2, 9, 3], w: 7, h: 4, c: 0xfff0d2, f: 4.5 }, { p: [-8, 3, 5], w: 4, h: 4, c: 0xffd9a0, f: 2.2 }, { p: [8, 3, -2], w: 3, h: 5, c: 0xa8ccff, f: 1.6 }, { p: [0, 2, 10], w: 8, h: 3, c: 0xffe2b8, f: 1.3 }]);
    const pisoT = tex(1024, 1024, (g, w) => {           // baldosa de cemento con flor, como las de las tiendas viejas
      const n = 4, s = w / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const cx = (x + .5) * s, cy = (y + .5) * s, osc = (x + y) % 2;
        g.fillStyle = osc ? '#b4563a' : '#e6d6b4'; g.fillRect(x * s, y * s, s, s);
        g.fillStyle = osc ? '#e6d6b4' : '#b4563a'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? s * .14 : s * .36; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.fill();
        g.fillStyle = osc ? '#2f6a56' : '#d9a23a'; g.beginPath(); g.arc(cx, cy, s * .085, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(50,30,15,.5)'; g.lineWidth = 4; g.strokeRect(x * s, y * s, s, s);
      }
      for (let k = 0; k < 5000; k++) { g.fillStyle = 'rgba(40,22,8,' + (rnd() * .1).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * w, 2 + rnd() * 10, 1 + rnd() * 3); }
      for (let k = 0; k < 60; k++) { const x = rnd() * w, y = rnd() * w, r = 20 + rnd() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(30,18,8,.12)'); gr.addColorStop(1, 'rgba(30,18,8,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    }, 5, 5);
    const piso = mesh(scene, new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), std({ map: pisoT, roughness: 0.55, metalness: 0, envMapIntensity: 0.55 }), V(0, 0, 1.5), false); piso.receiveShadow = true;
    /* piso de verdad: baldosa de barro cocido (foto), con su relieve, sus juntas y el brillo gastado de tanto trapear */
    fotoReal(piso.material, ['terracotta_floor_tiles', 'worn_tile_floor'], { rx: 4.4, color: new THREE.Color(1.12, 1.02, 0.94), roughness: 0.82, normalScale: 1.2, listo() { piso.material.envMapIntensity = 0.4; } }, vivas);
    const paredT = tex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#efe0bc'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d6a52'; g.fillRect(0, h * .6, w, h * .4);
      g.fillStyle = '#f2c230'; g.fillRect(0, h * .58, w, h * .02); g.fillStyle = '#123f31'; g.fillRect(0, h * .955, w, h * .045);
      for (let k = 0; k < 9000; k++) { g.fillStyle = 'rgba(70,45,20,' + (rnd() * .07).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 5); }
      for (let k = 0; k < 14; k++) { const x = rnd() * w, y = rnd() * h * .55, r = 40 + rnd() * 90, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(120,90,50,.13)'); gr.addColorStop(1, 'rgba(120,90,50,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      { const r = azar(7), y0 = h * .655;
        g.fillStyle = '#f2c230'; for (let x = 0; x < w; x += 44) { g.beginPath(); g.moveTo(x + 22, y0 - 15); g.lineTo(x + 37, y0); g.lineTo(x + 22, y0 + 15); g.lineTo(x + 7, y0); g.closePath(); g.fill(); }
        g.fillStyle = '#b3261e'; for (let x = 0; x < w; x += 44) { g.beginPath(); g.arc(x + 22, y0, 5, 0, TAU); g.fill(); g.beginPath(); g.arc(x, y0, 3.5, 0, TAU); g.fill(); }
        g.fillStyle = 'rgba(242,194,48,.8)'; g.fillRect(0, y0 - 27, w, 4); g.fillRect(0, y0 + 23, w, 4);
        for (let k = 0; k < 40; k++) { const x = r() * w, y = h * (.62 + r() * .33), q = 30 + r() * 90, gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, k % 2 ? 'rgba(8,40,28,.22)' : 'rgba(120,190,150,.1)'); gr.addColorStop(1, 'rgba(8,40,28,0)'); g.fillStyle = gr; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
        for (let k = 0; k < 26; k++) { const x = r() * w, y = h * (.9 + r() * .05); g.fillStyle = 'rgba(210,190,150,' + (.1 + r() * .2).toFixed(2) + ')'; g.fillRect(x, y, 6 + r() * 30, 2 + r() * 4); }
        const luz = g.createRadialGradient(w * .53, h * .5, 40, w * .53, h * .5, w * .62); luz.addColorStop(0, 'rgba(255,236,190,.2)'); luz.addColorStop(.35, 'rgba(255,236,190,.05)'); luz.addColorStop(.6, 'rgba(20,10,4,.12)'); luz.addColorStop(1, 'rgba(20,10,4,.5)'); g.fillStyle = luz; g.fillRect(0, 0, w, h);
        const ab = g.createLinearGradient(0, h * .8, 0, h); ab.addColorStop(0, 'rgba(10,6,2,0)'); ab.addColorStop(1, 'rgba(10,6,2,.42)'); g.fillStyle = ab; g.fillRect(0, h * .8, w, h * .2); }
      g.strokeStyle = 'rgba(60,40,20,.35)'; g.lineWidth = 2; for (let k = 0; k < 5; k++) { let x = rnd() * w, y = rnd() * h * .5; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 7; j++) { x += (rnd() - .5) * 50; y += rnd() * 36; g.lineTo(x, y); } g.stroke(); }
    });
    const paredPint = mesh(scene, new THREE.PlaneGeometry(6, 3.2), lam({ map: paredT }), V(0, 1.6, PARED_Z), false); paredPint.receiveShadow = true;
    /* pared de verdad: ladrillo a la vista arriba y zócalo verde de esmalte, con la cinta amarilla y la greca pintadas encima */
    {
      const ZOC = 1.28, CINTA = 0.064, PW = 6, PH = 3.2;
      /* ladrillo tolete a la vista y a escala (hiladas de 7,5 cm) arriba, y el zócalo de ladrillo pintado de verde esmalte abajo */
      const LAD = ladrillo(7), LADP = ladrillo(9, '#1d7356'); vivas.push(LAD.map, LAD.normalMap, LADP.map, LADP.normalMap);
      const arribaM = std({ map: LAD.map, normalMap: LAD.normalMap, roughness: 0.93, metalness: 0, envMapIntensity: 0.15 }), zocM = std({ map: LADP.map, normalMap: LADP.normalMap, roughness: 0.5, metalness: 0, envMapIntensity: 0.35 });
      arribaM.normalScale.set(1.3, 1.3);
      {
        scene.remove(paredPint); paredPint.geometry.dispose(); paredPint.material.dispose(); paredT.dispose();
        mesh(scene, paredLadrillo(PW, ZOC + CINTA, PH), arribaM, V(0, (ZOC + CINTA + PH) / 2, PARED_Z), false).receiveShadow = true;
        mesh(scene, paredLadrillo(PW, 0, ZOC + CINTA), zocM, V(0, (ZOC + CINTA) / 2, PARED_Z), false).receiveShadow = true;
        const encimaT = tex(1024, 544, (g, w, h) => {
          const yy = m => (1 - m / PH) * h, r = azar(7), y0 = yy(1.1);
          g.fillStyle = '#f2c230'; g.fillRect(0, yy(ZOC + CINTA), w, yy(ZOC) - yy(ZOC + CINTA));
          g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, yy(ZOC), w, 2);
          g.fillStyle = '#f2c230'; for (let x = 0; x < w; x += 44) { g.beginPath(); g.moveTo(x + 22, y0 - 8); g.lineTo(x + 37, y0); g.lineTo(x + 22, y0 + 8); g.lineTo(x + 7, y0); g.closePath(); g.fill(); }
          g.fillStyle = '#b3261e'; for (let x = 0; x < w; x += 44) { g.beginPath(); g.arc(x + 22, y0, 3, 0, TAU); g.fill(); g.beginPath(); g.arc(x, y0, 2.2, 0, TAU); g.fill(); }
          g.fillStyle = 'rgba(242,194,48,.8)'; g.fillRect(0, y0 - 15, w, 2.5); g.fillRect(0, y0 + 12.5, w, 2.5);
          g.fillStyle = 'rgba(12,44,34,.82)'; g.fillRect(0, yy(0.144), w, h - yy(0.144));      // guardaescoba
          for (let k = 0; k < 26; k++) { const x = r() * w, y = yy(0.05 + r() * 0.2); g.fillStyle = 'rgba(210,190,150,' + (.08 + r() * .16).toFixed(2) + ')'; g.fillRect(x, y, 6 + r() * 30, 1.5 + r() * 3); }      // salpicaduras del trapero
          for (let k = 0; k < 16; k++) { const x = r() * w, y = r() * yy(ZOC + 0.2), q = 40 + r() * 90, gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, 'rgba(110,80,40,.12)'); gr.addColorStop(1, 'rgba(110,80,40,0)'); g.fillStyle = gr; g.fillRect(x - q, y - q, 2 * q, 2 * q); }      // humedad
          const luz = g.createRadialGradient(w * .53, h * .45, w * .2, w * .53, h * .45, w * .62); luz.addColorStop(0, 'rgba(20,10,4,0)'); luz.addColorStop(.6, 'rgba(20,10,4,.18)'); luz.addColorStop(1, 'rgba(20,10,4,.58)'); g.fillStyle = luz; g.fillRect(0, 0, w, h);
          const ab = g.createLinearGradient(0, h * .8, 0, h); ab.addColorStop(0, 'rgba(10,6,2,0)'); ab.addColorStop(1, 'rgba(10,6,2,.45)'); g.fillStyle = ab; g.fillRect(0, h * .8, w, h * .2);
        });
        mesh(scene, new THREE.PlaneGeometry(PW, PH), lam({ map: encimaT, transparent: true, depthWrite: false }), V(0, PH / 2, PARED_Z + 0.002), false);
      }
    }
    /* afiche del torneo (dibujo propio) */
    const aficheT = tex(768, 1024, (g, w, h) => {
      g.fillStyle = '#f6e7b8'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8342a'; g.fillRect(0, 0, w, h * .2); g.fillStyle = '#1d6a52'; g.fillRect(0, h * .84, w, h * .16);
      g.strokeStyle = '#3a2412'; g.lineWidth = 14; g.strokeRect(14, 14, w - 28, h - 28);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff3c4'; g.font = '800 104px ' + FUENTE; g.fillText('GRAN TORNEO', w / 2, h * .105);
      g.fillStyle = '#3a2412'; g.font = '800 170px ' + FUENTE; g.fillText('DE RANA', w / 2, h * .31);
      const cx = w / 2, cy = h * .58;                    // la rana del afiche
      g.fillStyle = '#2f9a4a'; g.beginPath(); g.ellipse(cx, cy + 40, 190, 130, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(cx - 170, cy + 110, 90, 50, -.3, 0, TAU); g.fill(); g.beginPath(); g.ellipse(cx + 170, cy + 110, 90, 50, .3, 0, TAU); g.fill();
      g.fillStyle = '#5a1512'; g.beginPath(); g.ellipse(cx, cy + 30, 120, 70, 0, 0, TAU); g.fill(); g.fillStyle = '#e6566a'; g.beginPath(); g.ellipse(cx, cy + 62, 70, 30, 0, 0, TAU); g.fill();
      [-1, 1].forEach(s => { g.fillStyle = '#2f9a4a'; g.beginPath(); g.arc(cx + s * 105, cy - 80, 58, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + s * 105, cy - 86, 38, 0, TAU); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(cx + s * 105, cy - 82, 18, 0, TAU); g.fill(); });
      g.strokeStyle = '#e0a53c'; g.lineWidth = 16; g.beginPath(); g.ellipse(cx, cy - 190, 60, 22, 0, 0, TAU); g.stroke();
      g.fillStyle = '#fff3c4'; g.font = '800 62px ' + FUENTE; g.fillText('TODOS LOS SÁBADOS', w / 2, h * .895); g.font = '700 44px ' + FUENTE; g.fillText('¡Premio para el campeón!', w / 2, h * .955);
      for (let k = 0; k < 2500; k++) { g.fillStyle = 'rgba(90,60,20,' + (rnd() * .07).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
    });
    const afiche = mesh(scene, new THREE.PlaneGeometry(0.6, 0.8), lam({ map: aficheT }), V(-0.6, 1.72, PARED_Z + 0.006), false); afiche.rotation.z = 0.025;
    /* repisa con botellas y canastas */
    const repisa = std({ color: 0x6a4024, roughness: 0.75, metalness: 0, envMapIntensity: 0.3 });
    mesh(scene, new THREE.BoxGeometry(0.8, 0.035, 0.16), repisa, V(0.62, 1.42, PARED_Z + 0.08));
    const botG = new THREE.LatheGeometry([[0, 0], [0.034, 0], [0.036, 0.02], [0.036, 0.13], [0.03, 0.16], [0.014, 0.2], [0.013, 0.25], [0.016, 0.255], [0, 0.257]].map(a => new THREE.Vector2(a[0], a[1])), 14);
    /* en la repisa: botellas de vidrio sin etiqueta, dos frascos de dulces y un radiecito viejo (todo genérico, sin marcas) */
    [[0.8, 0x2c5a2a], [0.88, 0x5a2c0c], [0.96, 0x2c5a2a]].forEach(b => mesh(scene, botG, std({ color: b[1], roughness: 0.08, metalness: 0, transparent: true, opacity: 0.86, envMapIntensity: 1.6 }), V(b[0], 1.4375, PARED_Z + 0.08), false));
    {
      const dulcesT = c => tex(256, 128, (g, w, h) => { g.fillStyle = '#3a2412'; g.fillRect(0, 0, w, h); const r = azar(c.length * 13); for (let k = 0; k < 260; k++) { g.fillStyle = c[k % c.length]; g.beginPath(); g.arc(r() * w, r() * h, 6 + r() * 5, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(r() * w, r() * h, 2, 0, TAU); g.fill(); } });
      const vidrioM = std({ color: 0xeaf4f0, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.28, envMapIntensity: 2.2, depthWrite: false });
      const tapaF = std({ color: 0xc8202a, roughness: 0.4, metalness: 0.5 });
      [[0.3, ['#e53935', '#fcd116', '#ff8a1a', '#ffffff']], [0.46, ['#7b3f1d', '#5a2c0c', '#e6c07a']]].forEach(f => {
        mesh(scene, new THREE.CylinderGeometry(0.052, 0.052, 0.12, 20), std({ map: dulcesT(f[1]), roughness: 0.5 }), V(f[0], 1.4375 + 0.062, PARED_Z + 0.08), false);
        mesh(scene, new THREE.CylinderGeometry(0.058, 0.058, 0.17, 24, 1, true), vidrioM, V(f[0], 1.4375 + 0.085, PARED_Z + 0.08), false);
        mesh(scene, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20), tapaF, V(f[0], 1.4375 + 0.18, PARED_Z + 0.08), false);
      });
      const radio = new THREE.Group(); radio.position.set(0.63, 1.4375, PARED_Z + 0.075); scene.add(radio);
      mesh(radio, OJ.cajaRedonda(0.2, 0.12, 0.08, 0.012, 3), std({ color: 0x3a2a1c, roughness: 0.45, metalness: 0.1 }), V(0, 0.06, 0));
      mesh(radio, new THREE.CircleGeometry(0.038, 20), std({ map: tex(64, 64, (g, w) => { g.fillStyle = '#c9b48a'; g.fillRect(0, 0, w, w); g.fillStyle = '#4a3a22'; for (let y = 4; y < w; y += 6) for (let x = 4; x < w; x += 6) g.fillRect(x, y, 2.4, 2.4); }), roughness: 0.8 }), V(-0.045, 0.06, 0.041), false);
      mesh(radio, new THREE.PlaneGeometry(0.07, 0.03), std({ color: 0xf2e6c0, emissive: 0x6a4a10, roughness: 0.3 }), V(0.05, 0.075, 0.041), false);
      mesh(radio, new THREE.CylinderGeometry(0.003, 0.003, 0.22, 6), std({ color: 0xcfd3d8, metalness: 1, roughness: 0.3 }), V(0.07, 0.2, 0), false).rotation.z = -0.5;
    }
    /* canastas de gaseosa de plástico apiladas, con sus botellas */
    [[-0.95, 0, -1.15, '#b3201b', 0.08, 3], [-0.95, 0.3, -1.15, '#e0a000', -0.06, 5], [0.98, 0, -1.1, '#1746a8', -0.1, 8], [1.02, 0.3, -1.12, '#b3201b', 0.15, 11]].forEach(c => {
      const k = canastaGaseosa(c[3], c[5]); k.position.set(c[0], c[1], c[2]); k.rotation.y = c[4]; scene.add(k);
    });
    /* bombillo colgante */
    const bombX = 0.2, bombY = 2.02, bombZ = -0.75;
    mesh(scene, new THREE.CylinderGeometry(0.004, 0.004, 1.2, 5), lam({ color: 0x151515 }), V(bombX, bombY + 0.66, bombZ), false);
    mesh(scene, new THREE.CylinderGeometry(0.018, 0.02, 0.05, 10), lam({ color: 0x2a2a2a }), V(bombX, bombY + 0.05, bombZ), false);
    mesh(scene, new THREE.SphereGeometry(0.04, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe0a0, toneMapped: false }), V(bombX, bombY, bombZ), false);
    const halo = sprite(scene, 0xffc870, V(bombX, bombY, bombZ), 0.85, 0.6, true); sprite(scene, 0xfff2d0, V(bombX, bombY, bombZ), 0.16, 0.95, true);
    /* luz de bombillo: una sola luz cálida que cae en cono sobre el cajón y deja el resto de la tienda en penumbra, con sombras suaves */
    scene.add(new THREE.HemisphereLight(0xffdcb0, 0x2a180a, 0.24));
    const foco = new THREE.SpotLight(0xffc488, 3.6, 9, 0.62, 0.8, 1.2); foco.position.set(0.5, 2.9, 1.0); foco.target.position.set(0, TOP - 0.15, -0.3);
    foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); foco.shadow.camera.near = 1; foco.shadow.camera.far = 6; foco.shadow.bias = -0.0008; foco.shadow.normalBias = 0.004; foco.shadow.radius = 4;
    scene.add(foco, foco.target);
    const relleno = new THREE.DirectionalLight(0xffdcb0, 0.14); relleno.position.set(-2, 2.5, 4); scene.add(relleno);

    /* ---------------- el cajón ---------------- */
    const ROJO = '#b3261e', AMA = '#f2b705', VERDE = '#1f6b47';
    const pintura = (base, extra) => tex(1024, 512, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 260; k++) { g.strokeStyle = (k % 3 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + (rnd() * .07).toFixed(3) + ')'; g.lineWidth = 1 + rnd() * 2; const y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (rnd() - .5) * 14, w * .7, y + (rnd() - .5) * 14, w, y + (rnd() - .5) * 8); g.stroke(); }
      for (let k = 0; k < 50; k++) { g.fillStyle = 'rgba(70,40,15,' + (.1 + rnd() * .25).toFixed(3) + ')'; g.beginPath(); g.ellipse(rnd() * w, rnd() < .5 ? rnd() * 14 : h - rnd() * 14, 6 + rnd() * 26, 2 + rnd() * 5, 0, 0, TAU); g.fill(); }
      if (extra) extra(g, w, h);
    });
    const marco = (g, w, h) => { g.strokeStyle = AMA; g.lineWidth = 16; g.strokeRect(26, 26, w - 52, h - 52); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; g.strokeRect(40, 40, w - 80, h - 80); };
    const rojoM = laca({ map: pintura(ROJO, marco), roughness: 0.55, envMapIntensity: 0.55 });
    const amaM = laca({ map: pintura(AMA), roughness: 0.52, envMapIntensity: 0.55 });
    { const st = tex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(8,4,2,.75)'); gr.addColorStop(.6, 'rgba(8,4,2,.4)'); gr.addColorStop(1, 'rgba(8,4,2,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      mesh(scene, new THREE.PlaneGeometry(2 * MX + 0.75, 2 * MZ + 0.75).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), V(0, 0.004, 0), false); }
    const maderaM = std({ map: pintura('#5a3418'), roughness: 0.55, metalness: 0, envMapIntensity: 0.5 });
    /* madera de verdad: las patas, los cantos y la repisa son tabla gastada (foto); lo pintado conserva su dibujo y recibe el relieve y la
       aspereza de unas tablas pintadas de verdad, así la veta y las grietas se marcan debajo de la pintura */
    fotoReal([maderaM, repisa], ['wood_table_worn', 'wood_table_001', 'dark_wooden_planks', 'weathered_planks'], { rx: 1.4, color: [new THREE.Color(0.85, 0.66, 0.5), new THREE.Color(0.95, 0.74, 0.56)], roughness: 0.9, normalScale: 1.1 }, vivas);
    const pintados = [rojoM, amaM];
    const BW = 2 * MX + 0.06, BD = 2 * MZ + 0.06, BY0 = 0.34, BY1 = TOP - 0.14;
    const frenteT = tex(1024, 560, (g, w, h) => {       // el frente: casillas con su número, por donde se recogen las argollas
      g.fillStyle = ROJO; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 200; k++) { g.strokeStyle = 'rgba(0,0,0,' + (rnd() * .07).toFixed(3) + ')'; g.lineWidth = 1 + rnd() * 2; const y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (rnd() - .5) * 10); g.stroke(); }
      g.strokeStyle = AMA; g.lineWidth = 14; g.strokeRect(20, 20, w - 40, h - 40);
      const vals = [cas('frenteI').puntos, cas('medioI').puntos, cas('fondoI').puntos, cas('puenteI').puntos, cas('molino').puntos], n = vals.length, cw = (w - 100) / n;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      vals.forEach((val, k) => {
        const x = 50 + k * cw + cw / 2, y0 = h * .47;
        g.fillStyle = '#160a06'; g.beginPath(); g.moveTo(x - cw * .36, h - 62); g.lineTo(x - cw * .36, y0); g.arc(x, y0, cw * .36, Math.PI, 0); g.lineTo(x + cw * .36, h - 62); g.closePath(); g.fill();
        g.strokeStyle = AMA; g.lineWidth = 8; g.stroke();
        const gr = g.createLinearGradient(0, y0 - cw * .3, 0, h - 62); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(120,70,30,.5)'); g.fillStyle = gr; g.fillRect(x - cw * .3, y0, cw * .6, h - 62 - y0);
        g.fillStyle = '#fff3c4'; g.font = '800 ' + (String(val).length > 2 ? 76 : 88) + 'px ' + FUENTE; g.fillText(String(val), x, h * .19);
      });
    });
    const frenteM = laca({ map: frenteT, roughness: 0.55, envMapIntensity: 0.55 }); pintados.push(frenteM);
    mesh(scene, new THREE.BoxGeometry(BW, BY1 - BY0, BD), [rojoM, rojoM, maderaM, maderaM, rojoM, rojoM], V(0, (BY0 + BY1) / 2, 0));
    mesh(scene, new THREE.PlaneGeometry(BW, TOP + 0.012 - BY0), frenteM, V(0, (BY0 + TOP + 0.012) / 2, BD / 2 + 0.032), false).receiveShadow = true;
    mesh(scene, new THREE.BoxGeometry(BW, TOP + 0.012 - BY1, 0.03), rojoM, V(0, (BY1 + TOP + 0.012) / 2, MZ + 0.015));
    [-1, 1].forEach(s => mesh(scene, OJ.cajaRedonda(0.03, TOP + 0.06 - BY1, BD, 0.009, 3), amaM, V(s * (MX + 0.015), (BY1 + TOP + 0.06) / 2, 0)));
    const espT = tex(1024, 640, (g, w, h) => {
      g.fillStyle = '#f3e3b6'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 220; k++) { g.strokeStyle = 'rgba(90,55,20,' + (rnd() * .08).toFixed(3) + ')'; g.lineWidth = 1 + rnd() * 2; const y = rnd() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (rnd() - .5) * 12); g.stroke(); }
      g.strokeStyle = ROJO; g.lineWidth = 22; g.strokeRect(22, 22, w - 44, h - 44); g.strokeStyle = AMA; g.lineWidth = 8; g.strokeRect(44, 44, w - 88, h - 88);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.font = '800 190px ' + FUENTE; g.lineWidth = 26; g.strokeStyle = '#3a1608'; g.strokeText('LA RANA', w / 2, h * .3); g.lineWidth = 10; g.strokeStyle = AMA; g.strokeText('LA RANA', w / 2, h * .3); g.fillStyle = ROJO; g.fillText('LA RANA', w / 2, h * .3);
      [[.13, .3], [.87, .3]].forEach(e => { g.fillStyle = VERDE; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 20 : 46; g.lineTo(w * e[0] + Math.cos(a) * r, h * e[1] + Math.sin(a) * r); } g.fill(); });
    });
    const ESP_H = TOP + 0.42 - BY1, espM = std({ map: espT, roughness: 0.45, metalness: 0, envMapIntensity: 0.6 }); pintados.push(espM);
    mesh(scene, new THREE.BoxGeometry(BW, ESP_H, 0.03), [rojoM, rojoM, amaM, rojoM, espM, rojoM], V(0, BY1 + ESP_H / 2, -MZ - 0.015));
    const pataG = new THREE.CylinderGeometry(0.03, 0.022, BY0, 12);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(q => mesh(scene, pataG, maderaM, V(q[0] * (MX - 0.03), BY0 / 2, q[1] * (MZ - 0.03))));
    /* la tapa: tabla pintada con huecos de verdad */
    const px = (x, w) => (x + MX) / (2 * MX) * w, pz = (z, h) => (z + MZ) / (2 * MZ) * h;
    const tapaT = tex(1024, 1280, (g, w, h) => {
      const k = w / (2 * MX);
      g.fillStyle = VERDE; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) { g.strokeStyle = (i % 3 ? 'rgba(0,25,10,' : 'rgba(190,255,200,') + (rnd() * .1).toFixed(3) + ')'; g.lineWidth = 1 + rnd() * 2.5; const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (rnd() - .5) * 20, h * .3, x + (rnd() - .5) * 20, h * .7, x + (rnd() - .5) * 14, h); g.stroke(); }
      g.strokeStyle = AMA; g.lineWidth = 12; g.strokeRect(22, 22, w - 44, h - 44);
      g.strokeStyle = 'rgba(242,183,5,.55)'; g.lineWidth = 5; g.beginPath(); g.moveTo(40, pz(0.24, h)); g.lineTo(w - 40, pz(0.24, h)); g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const numero = (txt, x, y, tam, col) => { g.font = '800 ' + tam + 'px ' + FUENTE; g.lineWidth = tam * .2; g.strokeStyle = 'rgba(10,30,18,.85)'; g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y); };
      CAS.forEach(c => {
        if (c.tipo === 'boca') return;
        const x = px(c.x, w), y = pz(c.z, h), r = (c.tipo === 'molino' ? MOL.r : c.tipo === 'puente' ? 0.04 : HR) * k;
        const col = c.tipo === 'hueco' ? (c.puntos >= 100 ? '#ff7a62' : c.puntos >= 50 ? '#ffd23a' : '#fff3c4') : '#ffd23a';
        g.strokeStyle = col; g.lineWidth = 9; g.beginPath(); g.arc(x, y, r + 16, 0, TAU); g.stroke();
        const gr = g.createRadialGradient(x, y, r * .8, x, y, r + 34); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r + 34, 0, TAU); g.fill();
        const tam = c.tipo === 'hueco' ? 76 : 80, ty = y + r + 62, tw = (String(c.puntos).length * .58 + .55) * tam;
        g.fillStyle = 'rgba(6,26,15,.78)'; rr(g, x - tw / 2, ty - tam * .56, tw, tam * 1.04, 20); g.fill(); g.strokeStyle = col; g.lineWidth = 4; g.stroke();
        numero(String(c.puntos), x, ty + 3, tam, col);
      });
      const fx = px(RANA.x, w), fy = pz(RANA.z, h);       // la sombra pintada bajo la rana y su premio
      const gr = g.createRadialGradient(fx, fy, 60, fx, fy, 0.2 * k); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, 0.2 * k, 0, TAU); g.fill();
      { const ty = pz(RANA.z - 0.222, h), tw = 250; g.fillStyle = 'rgba(6,26,15,.78)'; rr(g, fx - tw / 2, ty - 52, tw, 98, 22); g.fill(); g.strokeStyle = '#ffd34d'; g.lineWidth = 5; g.stroke(); numero(String(cas('boca').puntos), fx, ty + 3, 92, '#ffd34d'); }
      for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(230,220,180,' + (rnd() * .1).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 5, 1 + rnd() * 2); }
    });
    const forma = new THREE.Shape(); forma.moveTo(-MX, -MZ); forma.lineTo(MX, -MZ); forma.lineTo(MX, MZ); forma.lineTo(-MX, MZ); forma.closePath();
    SUELO.forEach(c => { const h = new THREE.Path(); h.absarc(c.x, -c.z, c.tipo === 'molino' ? MOL.r : c.tipo === 'puente' ? 0.04 : HR, 0, TAU, true); forma.holes.push(h); });
    const tapaG = new THREE.ExtrudeGeometry(forma, { depth: 0.02, bevelEnabled: false, curveSegments: 28 });
    { const P = tapaG.attributes.position, U = tapaG.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, (P.getX(i) + MX) / (2 * MX), (P.getY(i) + MZ) / (2 * MZ)); }
    tapaG.rotateX(-Math.PI / 2);
    const tapaM = laca({ map: tapaT, roughness: 0.5, envMapIntensity: 0.6 }); pintados.push(tapaM);
    mesh(scene, tapaG, tapaM, V(0, TOP - 0.02, 0), false).receiveShadow = true;
    /* la pintura de verdad: esmalte sobre tablas (foto), pelado en los cantos y donde más pegan las argollas, con el relieve de las tablas */
    const MAD = [0.72, 0.52, 0.36];      // la madera pelada: tabla vieja, café grisácea
    gastar(rojoM.map, rojoM, { w: 0.92, h: 0.44, tile: 0.8, gasto: 0.4, bordes: 0.06, madera: MAD }, vivas);
    gastar(amaM.map, amaM, { w: 1.06, h: 0.25, tile: 0.8, gasto: 0.5, bordes: 0.12, madera: MAD }, vivas);
    gastar(frenteT, frenteM, { w: 0.86, h: 0.45, tile: 0.8, gasto: 0.25, bordes: 0.05, madera: MAD }, vivas);
    gastar(espT, espM, { w: 0.86, h: 0.56, tile: 0.8, gasto: 0.2, bordes: 0.05, madera: MAD }, vivas);
    gastar(tapaT, tapaM, { w: 0.8, h: 1.0, tile: 0.8, rot: true, gasto: 0.25, bordes: 0.03, relieve: 1.6, madera: MAD, max: 0.45 }, vivas);      // en la tapa se pela poquito: los números se tienen que leer
    const tuboT = tex(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5a3418'); gr.addColorStop(.5, '#170c06'); gr.addColorStop(1, '#040201'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    mesh(scene, unir(SUELO.map(c => { const r = c.tipo === 'molino' ? MOL.r : c.tipo === 'puente' ? 0.04 : HR; return [new THREE.CylinderGeometry(r, r, 0.12, 24, 1, true), M([c.x, TOP - 0.08, c.z])]; })), new THREE.MeshBasicMaterial({ map: tuboT, side: THREE.BackSide }), null, false);
    mesh(scene, new THREE.PlaneGeometry(2 * MX, 2 * MZ).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x030201 }), V(0, TOP - 0.139, 0), false);
    /* herrajes de bronce: aros de los huecos y puentes en una sola malla; el molinillo aparte porque gira */
    /* metal de verdad: el brillo no es parejo. Mapa de aspereza con zonas pulidas por el roce, zonas opacas, rayones finos y picaduras */
    const metalT = tex(512, 512, (g, w, h) => {
      const r = azar(41); g.fillStyle = 'rgb(0,118,255)'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 90; k++) { const x = r() * w, y = r() * h, q = 20 + r() * 80, v = r() < .5 ? 60 + r() * 40 : 150 + r() * 70, gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, 'rgba(0,' + (v | 0) + ',255,.5)'); gr.addColorStop(1, 'rgba(0,' + (v | 0) + ',255,0)'); g.fillStyle = gr; [-w, 0, w].forEach(ox => [-h, 0, h].forEach(oy => g.fillRect(x - q + ox, y - q + oy, 2 * q, 2 * q))); }
      for (let k = 0; k < 500; k++) { const x = r() * w, y = r() * h, a = r() * TAU, l = 8 + r() * 60; g.strokeStyle = 'rgba(0,' + (r() < .6 ? 215 : 45) + ',255,' + (.15 + r() * .35).toFixed(2) + ')'; g.lineWidth = .6 + r() * .9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      for (let k = 0; k < 900; k++) { g.fillStyle = 'rgba(0,' + (190 + r() * 60 | 0) + ',' + (160 + r() * 60 | 0) + ',' + (.2 + r() * .4).toFixed(2) + ')'; g.beginPath(); g.arc(r() * w, r() * h, .6 + r() * 1.8, 0, TAU); g.fill(); }
    }, 2, 2);
    metalT.encoding = THREE.LinearEncoding; vivas.push(metalT);
    const metalReal = (m, k) => { if (m.flatShading || m.transparent || m.metalness < 0.75) return m; m.roughnessMap = metalT; m.metalnessMap = metalT; m.roughness = Math.min(1, m.roughness * (k || 2.1)); m.metalness = 1; return m; };
    const laton = metalReal(std({ color: 0xd9a441, metalness: 1, roughness: 0.28, envMapIntensity: 1.4 }));
    const herr = [];
    SUELO.forEach(c => {
      if (c.tipo === 'puente') {
        herr.push([new THREE.TorusGeometry(PUENTE_W, 0.009, 10, 28, Math.PI), M([c.x, TOP, c.z])], [new THREE.TorusGeometry(0.042, 0.004, 6, 28), M([c.x, TOP + 0.001, c.z], [Math.PI / 2, 0, 0])]);
        [-1, 1].forEach(s => herr.push([new THREE.CylinderGeometry(0.014, 0.016, 0.008, 12), M([c.x + s * PUENTE_W, TOP + 0.004, c.z])]));
      } else herr.push([new THREE.TorusGeometry((c.tipo === 'molino' ? MOL.r : HR) + 0.003, 0.0055, 8, 40), M([c.x, TOP + 0.001, c.z], [Math.PI / 2, 0, 0])]);
    });
    mesh(scene, unir(herr), laton);
    const molino = new THREE.Group(); molino.position.set(MOL.x, TOP, MOL.z); scene.add(molino);
    const mp = [[new THREE.CylinderGeometry(0.009, 0.009, 0.07, 12), M([0, 0.02, 0])], [new THREE.SphereGeometry(0.014, 14, 10), M([0, 0.058, 0])]];
    for (let k = 0; k < 4; k++) mp.push([OJ.cajaRedonda(MOL.r - 0.012, 0.03, 0.006, 0.0028, 2), M([Math.cos(k * Math.PI / 2) * (MOL.r - 0.012) / 2, 0.022, -Math.sin(k * Math.PI / 2) * (MOL.r - 0.012) / 2], [0, k * Math.PI / 2, 0])]);
    mesh(molino, unir(mp), laton);

    /* ---------------- la rana ---------------- */
    const skR = estilo('rana.rana', opt.rana), dR = D_RANA[skR.id] || {};
    OJ.semilla(91);
    const dibujoRana = (g, w, h, solo) => {
      if (dR.grietas) { g.strokeStyle = solo ? '#fff' : dR.grietas; g.shadowColor = dR.grietas; g.shadowBlur = solo ? 0 : 12; g.lineCap = 'round'; for (let k = 0; k < 70; k++) { let x = rnd() * w, y = rnd() * h; g.lineWidth = 2 + rnd() * 5; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (rnd() - .5) * 110; y += (rnd() - .5) * 80; g.lineTo(x, y); } g.stroke(); } g.shadowBlur = 0; }
      if (dR.lineas) { g.strokeStyle = solo ? '#fff' : dR.lineas; g.lineWidth = 7; for (let k = 0; k < 9; k++) { const y = (k + .5) * h / 9; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / w * TAU * 3 + k) * 16); g.stroke(); } for (let k = 0; k < 40; k++) { g.fillStyle = solo ? '#fff' : dR.lineas; g.beginPath(); g.arc(rnd() * w, rnd() * h, 4 + rnd() * 8, 0, TAU); g.fill(); } }
    };
    const colR = skR.id === 'bronce' ? null : skR.color;      // el bronce de siempre usa el latón pulido de aquí
    const baseR = colR || dR.c || '#c08a3c';
    const pielT = tex(1024, 1024, (g, w, h) => {
      g.fillStyle = baseR; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 2600; k++) { const x = rnd() * w, y = rnd() * h, r = 2 + rnd() * 9; g.fillStyle = k % 2 ? 'rgba(255,255,255,' + (rnd() * .1).toFixed(3) + ')' : 'rgba(0,0,0,' + (rnd() * .08).toFixed(3) + ')'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
      if (dR.patina && !colR) for (let k = 0; k < 150; k++) { const x = rnd() * w, y = rnd() * h, r = 14 + rnd() * 50, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, dR.patina + (.06 + rnd() * .14).toFixed(3) + ')'); gr.addColorStop(1, dR.patina + '0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      if (!dR.grietas && !dR.lineas) for (let k = 0; k < 60; k++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(40,18,4,.12)'); gr.addColorStop(1, 'rgba(40,18,4,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      OJ.semilla(123); dibujoRana(g, w, h, false);
    });
    const brillaRT = (dR.grietas || dR.lineas) ? tex(1024, 1024, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); OJ.semilla(123); dibujoRana(g, w, h, true); }) : null;
    const relieveT = tex(512, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let k = 0; k < 1500; k++) { const x = rnd() * w, y = rnd() * h, r = 2 + rnd() * 5, c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, '#d0d0d0'); c.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } }); relieveT.encoding = THREE.LinearEncoding;
    const pielM = material(D_RANA, skR, pielT, brillaRT); if (!pielM.flatShading) { pielM.bumpMap = relieveT; pielM.bumpScale = 0.0016; }
    if ((skR.id || 'bronce') === 'bronce' || skR.id === 'oro') { metalReal(pielM, 2.2); pielM.clearcoat = 0.12; }      // bronce fundido y sobado: sin laca, con el brillo disparejo del metal de verdad
    const pielD = pielM.userData.d, emBase = pielM.emissive.clone(), emInt = pielM.emissiveIntensity, ORO_C = new THREE.Color(0xffb52e);
    const ranaG = new THREE.Group(); ranaG.position.set(RANA.x, TOP, RANA.z); scene.add(ranaG);
    const rp = [], e = (rx, ry, rz, p, r, seg) => rp.push([esf(rx, ry, rz, seg || 18), M(p, r)]);
    rp.push([new THREE.CylinderGeometry(0.128, 0.138, 0.014, 44), M([0, 0.007, 0])]);
    e(0.098, 0.084, 0.118, [0, 0.094, -0.04], [-0.42, 0, 0], 40); e(0.08, 0.07, 0.066, [0, 0.105, 0.03], null, 30); e(0.074, 0.062, 0.07, [0, 0.165, 0.005], [-0.5, 0, 0], 30);
    [-1, 1].forEach(s => {
      e(0.05, 0.05, 0.088, [s * 0.098, 0.062, -0.045], [0.1, s * 0.45, 0], 24); e(0.027, 0.023, 0.07, [s * 0.126, 0.034, 0.02], [0, -s * 0.2, 0], 16); e(0.03, 0.011, 0.044, [s * 0.116, 0.022, 0.078], [0, s * 0.25, 0], 14);
      for (let k = 0; k < 3; k++) e(0.0075, 0.0065, 0.024, [s * 0.116 + (k - 1) * 0.019 + s * 0.006, 0.02, 0.108 - Math.abs(k - 1) * 0.006], [0, (k - 1) * 0.35 + s * 0.2, 0], 8);
      e(0.023, 0.05, 0.025, [s * 0.062, 0.072, 0.078], [0.35, 0, s * 0.2], 16); e(0.022, 0.009, 0.028, [s * 0.066, 0.022, 0.104], [0, s * 0.3, 0], 12);
      for (let k = 0; k < 3; k++) e(0.006, 0.0055, 0.018, [s * 0.066 + (k - 1) * 0.014, 0.02, 0.124 - Math.abs(k - 1) * 0.004], [0, (k - 1) * 0.4, 0], 8);
      e(0.03, 0.028, 0.03, [s * 0.048, 0.23, -0.012], null, 20); e(0.014, 0.011, 0.085, [s * 0.062, 0.168, -0.07], [-0.42, s * 0.15, 0], 10);
    });
    const Mq = (p, dir) => new THREE.Matrix4().compose(V(p[0], p[1], p[2]), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(dir[0], dir[1], dir[2]).normalize()), V(1, 1, 1));
    [-1, 1].forEach(s => {
      rp.push([new THREE.SphereGeometry(0.0212, 22, 9, 0, TAU, 0, 1.12), Mq([s * 0.051, 0.238, 0.004], [-s * 0.2, 0.75, -0.62])]);          // párpado
    });
    for (let k = 0; k < 16; k++) { const q = azar(k * 7 + 3), a = -2.4 + q() * 4.8, b = 0.25 + q() * 0.9, rw = 0.004 + q() * 0.005;      // verrugas del lomo
      const ly = Math.cos(b) * 0.083, lz = -Math.cos(a) * Math.sin(b) * 0.116;
      rp.push([esf(rw, rw * 0.7, rw, 8), M([Math.sin(a) * Math.sin(b) * 0.097, 0.094 + ly * 0.913 + lz * 0.408, -0.04 - ly * 0.408 + lz * 0.913])]); }
    const BL = [0, 0.2, 0.07], BROT = [Math.atan2(NZ, NY), 0, 0], BESC = [1, 1, BOCA.ay / BOCA.ax], lat = a => new THREE.LatheGeometry(a.map(q => new THREE.Vector2(q[0], q[1])), 44);
    rp.push([lat([[0.03, -0.11], [0.048, -0.07], [0.062, -0.03], [0.069, -0.004], [0.071, 0.004], [0.067, 0.009], [0.061, 0.006]]), M(BL, BROT, BESC)], [new THREE.TorusGeometry(0.067, 0.0075, 10, 48), M(BL, [BROT[0] + Math.PI / 2, 0, 0], [1, BESC[2], 1])]);
    const ranaM = mesh(ranaG, unir(rp), pielM);
    const bocaM = std({ color: 0x4a0f0c, roughness: 0.55, metalness: 0.25, emissive: 0xff7a1e, emissiveIntensity: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
    mesh(ranaG, unir([[lat([[0.062, 0.005], [0.052, -0.018], [0.034, -0.052], [0.014, -0.078], [0, -0.084]]), M(BL, BROT, BESC)]]), bocaM, null, false);
    const ojoM = std({ color: 0x080808, roughness: 0.04, metalness: 0.3, envMapIntensity: 2.2, emissive: pielD.brilla || 0x000000, emissiveIntensity: pielD.brilla ? 0.9 : 0 });
    const ojoDir = s => [s * 0.36, 0.44, 0.82];
    mesh(ranaG, unir([-1, 1].map(s => [new THREE.SphereGeometry(0.0185, 24, 16), M([s * 0.051, 0.238, 0.004])]).concat([-1, 1].map(s => [new THREE.SphereGeometry(0.0195, 16, 4, 0, TAU, 0, 0.3), Mq([s * 0.051, 0.238, 0.004], ojoDir(s))]))), ojoM);
    const irisM = std({ color: 0xffc23a, metalness: 1, roughness: 0.2, envMapIntensity: 1.9, emissive: pielD.brilla || 0x4a2c00, emissiveIntensity: pielD.brilla ? 0.9 : 0.55 });
    mesh(ranaG, unir([-1, 1].map(s => [new THREE.SphereGeometry(0.019, 24, 6, 0, TAU, 0, 0.66), Mq([s * 0.051, 0.238, 0.004], ojoDir(s))])), irisM, null, false);
    const ranaLuz = sprite(scene, 0xffc24a, V(RANA.x, TOP + 0.17, RANA.z + 0.02), 0.9, 0, true);
    const rayosT = tex(512, 512, (g, w) => { g.translate(w / 2, w / 2); for (let k = 0; k < 14; k++) { g.rotate(TAU / 14); const gr = g.createLinearGradient(0, 0, w / 2, 0); gr.addColorStop(0, 'rgba(255,240,190,.9)'); gr.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(w / 2, -(k % 2 ? 10 : 22)); g.lineTo(w / 2, k % 2 ? 10 : 22); g.fill(); } });
    const rayos = mesh(scene, new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: rayosT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), V(RANA.x, TOP + 0.2, RANA.z - 0.12), false);
    rayos.visible = false;

    /* ---------------- argollas, mano y guía ---------------- */
    const skA = estilo('rana.argollas', opt.argollas), argM = metalReal(material(D_ARG, skA), 2), argG = new THREE.TorusGeometry(AR, AT, argM.flatShading ? 8 : 18, argM.flatShading ? 14 : 56).rotateX(Math.PI / 2);
    const argollas = []; for (let k = 0; k < 10; k++) { const m = mesh(scene, argG, argM, V(0, -5, 0)); m.visible = false; argollas.push({ m, est: 'libre', t: 0, de: V(0, 0, 0), n: 0 }); }
    if (skA.id === 'arcoiris') argollas.forEach((a, k) => { a.m.material = argM.clone(); a.m.material.color.setHSL(k / 6 % 1, 1, 0.45); });
    let orden = 0;
    const mano = new THREE.Group(); mano.scale.setScalar(0.82); scene.add(mano);
    const manoPiel = std({ color: 0x9a5c38, roughness: 0.7, metalness: 0, envMapIntensity: 0.15 });
    const hp = [[esf(0.046, 0.021, 0.056, 20), M([0.034, 0.014, 0.118])], [esf(0.034, 0.024, 0.04, 16), M([0.04, 0.012, 0.17])]];
    [[0.006, 0.05, 0.022, 0.3], [0.03, 0.046, 0.016, 0.55], [0.052, 0.05, 0.02, 0.75], [0.07, 0.062, 0.03, 0.9]].forEach((d, k) => {
      hp.push([esf(0.0108, 0.0108, 0.03, 10), M([d[0], 0.016, d[1] + 0.012], [0.12, 0, 0])], [esf(0.0098, 0.0098, 0.022, 10), M([d[0] - 0.001, 0.012 - d[3] * 0.012, d[2] + 0.004], [d[3], 0, 0])]);
      if (k) hp.push([esf(0.009, 0.009, 0.016, 8), M([d[0], -0.006 - d[3] * 0.006, d[2] + 0.018], [1.6, 0, 0])]);
    });
    hp.push([esf(0.0125, 0.0115, 0.03, 10), M([-0.012, 0.004, 0.072], [0, 0.65, 0])], [esf(0.011, 0.0095, 0.022, 10), M([-0.012, -0.008, 0.034], [0.2, 0.15, 0])]);
    hp.push([new THREE.CylinderGeometry(0.034, 0.046, 1, 16), Mdir([0.045, 0.01, 0.18], [0.2, -0.26, 0.74])]);
    // la mano de caricatura se ve mal: solo se ve la argolla en el aire (la mano queda oculta)
    mesh(mano, unir(hp), manoPiel, null, false).visible = false;
    { const pul = mesh(mano, new THREE.TorusGeometry(0.037, 0.006, 8, 22), std({ color: 0xd8342a, roughness: 0.7 }), V(0.066, -0.018, 0.255), false); pul.quaternion.setFromUnitVectors(V(0, 0, 1), V(0.155, -0.27, 0.56).normalize()); pul.visible = false; }
    const argMano = mesh(mano, argG, argM, V(0, 0, 0), false);
    let manoVer = true, carga = 0, cargaObj = 0, angObj = 0, angMano = 0, flick = 0;
    const NG = 22, guiaG = new THREE.SphereGeometry(0.011, 8, 6), guiaM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
    const puntos = []; for (let k = 0; k < NG; k++) { const m = mesh(scene, guiaG, guiaM, null, false); m.visible = false; puntos.push(m); }
    const aroT = tex(128, 128, (g, w) => { g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.arc(w / 2, w / 2, w * .36, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 26; g.stroke(); });
    const aroG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const aroM = c => new THREE.MeshBasicMaterial({ map: aroT, color: c, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const aroCae = mesh(scene, aroG, aroM(0xffffff), V(0, TOP + 0.004, 0), false), aroHit = mesh(scene, aroG, aroM(0xffe14d), V(0, TOP + 0.006, 0), false), aroRes = mesh(scene, aroG, aroM(0xfff0a0), V(0, TOP + 0.005, 0), false);
    aroCae.visible = aroHit.visible = aroRes.visible = false;
    let guiaOn = false, hitV = 0, resId = null;

    /* ---------------- efectos ---------------- */
    const chOro = new OJ.Chispas(scene, 140, 0xffd34d, 0.045), chBlanca = new OJ.Chispas(scene, 90, 0xfff6dc, 0.035), chVerde = new OJ.Chispas(scene, 110, 0x8dff5a, 0.05);
    const NC = 150, confG = new THREE.PlaneGeometry(0.03, 0.017), conf = new THREE.InstancedMesh(confG, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), NC);
    conf.frustumCulled = false; conf.visible = false; scene.add(conf);
    const cP = [], dummy = new THREE.Object3D(), CCOL = [0xfcd116, 0x1e6fe0, 0xe53935, 0xffffff, 0x2ecc71, 0xff8a1a].map(c => new THREE.Color(c));
    for (let i = 0; i < NC; i++) { cP.push({ on: 0, p: V(0, 0, 0), v: V(0, 0, 0), e: new THREE.Euler(), w: V(0, 0, 0), t: 0 }); conf.setColorAt(i, CCOL[i % CCOL.length]); dummy.scale.setScalar(0); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix); }
    function confeti(p, n, fuerza) {
      let k = 0;
      for (let i = 0; i < NC && k < n; i++) { const c = cP[i]; if (c.on) continue; k++; c.on = 1; c.t = 2.6 + Math.random() * 1.6; c.p.copy(p); const a = Math.random() * TAU, s = Math.random() * fuerza; c.v.set(Math.cos(a) * s, 1.6 + Math.random() * fuerza * 1.5, Math.sin(a) * s * 0.7); c.w.set((Math.random() - .5) * 16, (Math.random() - .5) * 16, (Math.random() - .5) * 16); }
      conf.visible = true;
    }
    function croar() {
      if (OJ.snd.croar) { OJ.snd.croar(); return; }
      const a = OJ.audio(); if (!a) return;
      for (let k = 0; k < 3; k++) {
        const t = a.currentTime + k * 0.19, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(92, t + 0.15);
        lfo.frequency.value = 36; lg.gain.value = 0.5; lfo.connect(lg); lg.connect(g.gain); f.type = 'bandpass'; f.frequency.value = 680; f.Q.value = 2.2;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(f); f.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.18); lfo.start(t); lfo.stop(t + 0.18);
      }
    }
    let tt = 0, vuelo = null, recoge = null, fiesta = 0, salto = 0, zoom = 0, zoomObj = 0, tiembla = 0, ultima = null, fiestaN = 0;
    const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0), cero = V(0, 0, 0);
    const CP = V(0, 1.95, 2.7), LK = V(0, 0.95, -0.12), FR = V(RANA.x, TOP + 0.2, RANA.z);

    /* ---------------- gente de la tienda (OJ.Gente) ----------------
       Dos o tres vecinos mirando el juego junto a la pared; aplauden (saludan) cuando la argolla entra en la boca y bailan cuando
       alguien gana. En celulares de gama baja van menos y sin sombra; si los modelos no cargan, la tienda queda igual. */
    const DEF_G = [
      { m: 'david', x: -0.74, z: -1.28, ry: 0.35, alto: 1.76 },
      { m: 'pete', x: 0.66, z: -1.34, ry: -0.35, alto: 1.76, vel: 0.92 },
      { m: 'josh', x: 1.08, z: -0.78, ry: -0.9, alto: 1.7 }
    ];
    const gente = GENTE_TIENDA && OJ.Tejo && OJ.Tejo.foto && OJ.Tejo.foto.multitud && OJ.Gente
      ? OJ.Tejo.foto.multitud(scene, OJ.HD ? DEF_G : DEF_G.slice(0, 2).map(d => Object.assign({}, d, { sombra: false })), ['quieto', 'saludar', 'samba', 'hiphop', 'dance']) : null;
    let genteT = 0;      // cuánto falta para que vuelvan a quedarse quietos después de aplaudir
    view.gente = gente;

    /* ---------------- API ---------------- */
    view.CASILLAS = CAS; view.ANG_MAX = ANG_MAX;
    view.hora = () => tt;
    view.tray = function (a, f, e2, t0, aire) { const r = tray(a, f, e2, t0, aire); if (r.casilla) r.puntos = cas(r.casilla).puntos; return r; };
    view.apuntarA = id => apuntarA(id, tt);
    view.ocupado = () => !!vuelo || !!recoge || argollas.some(a => a.est === 'hunde');
    view.mano = function (ver) { manoVer = ver !== false; };
    view.brazo = function (f, ang) { cargaObj = f == null ? 0 : clamp(+f, 0, 1); if (ang != null) angObj = clamp(+ang, -0.5, 0.5); else if (f == null) angObj = 0; };
    let guiaK = 1;      // qué parte del recorrido muestra la guía (1 = completo con la marca donde cae)
    view.guiaLargo = function (k) { guiaK = clamp(k == null ? 1 : +k || 1, 0.15, 1); };
    view.guia = function (a, f, e2) {
      if (a == null) { guiaOn = false; puntos.forEach(m => { m.visible = false; }); aroCae.visible = false; return; }
      const r = tray({ angulo: a, fuerza: f, efecto: e2 || 0, aire: true }), n = r.pts.length / 3; guiaOn = true; angObj = clamp(a, -0.5, 0.5);
      for (let k = 0; k < NG; k++) {
        const i = Math.min(n - 1, Math.round((k + 1) / NG * (n - 1) * guiaK)), m = puntos[k];
        m.position.set(r.pts[i * 3], r.pts[i * 3 + 1], r.pts[i * 3 + 2]); m.visible = true; m.scale.setScalar(0.65 + 0.6 * k / NG);
      }
      if (r.toque && guiaK >= 1) { aroCae.position.set(r.toque[0], TOP + 0.004, r.toque[1]); aroCae.scale.setScalar(0.13); aroCae.material.opacity = 0.9; aroCae.visible = true; } else aroCae.visible = false;
    };
    view.lanzar = function (a, f, e2, cb) {
      if (vuelo) return false;
      const sim = view.tray(a, f, e2, tt);
      let ar = argollas.find(q => q.est === 'libre'); if (!ar) { ar = argollas.slice().sort((x, y) => x.n - y.n)[0]; }
      ar.est = 'vuelo'; ar.n = ++orden; ar.m.visible = true; ar.m.scale.setScalar(1);
      argMano.getWorldPosition(ar.de);
      vuelo = { sim, t: 0, ar, cb, evi: 0, giro: Math.random() * TAU, yaw: 0, spin: 12 + Math.random() * 5, tilt: 0, ph: Math.random() * TAU };
      ar.wob = null;
      view.guia(null); flick = 1; cargaObj = 0; zoomObj = 0.35; OJ.snd.silbido();
      return true;
    };
    view.limpiar = function (cb) {
      const l = argollas.filter(a => a.est === 'mesa' || a.est === 'piso');
      if (!l.length) { if (cb) cb(); return; }
      l.forEach((a, k) => { a.est = 'recoge'; a.t = -k * 0.07; a.de.copy(a.m.position); });
      recoge = { cb }; OJ.snd.ficha();
    };
    view.resaltar = function (id) { resId = id && cas(id) ? id : null; if (!resId) aroRes.visible = false; };
    view.celebrar = function (tipo, id) {
      const c = cas(id) || ultima || CAS[0];
      if (tipo === 'boca') {
        fiesta = 1; fiestaN = 0; salto = 1; zoomObj = 1; tiembla = 1; rayos.visible = true;
        tmp.set(RANA.x, TOP + 0.24, RANA.z + 0.08); chOro.explotar(tmp, tmp2.set(0, 2.4, 0.6), 0.6, 3, 1.5); chBlanca.explotar(tmp, tmp2.set(0, 1.6, 0.4), 0.4, 2.2, 1.1); chVerde.explotar(tmp, tmp2.set(0, 2.8, 0.2), 0.8, 3.6, 1.7);
        croar(); OJ.snd.gana(); OJ.vib(180); if (OJ.destello) OJ.destello('#ffe9a0', 0.4);
        if (gente) { gente.lista.forEach(p => p.hacer('saludar', { vueltas: 1, mezcla: 0.25 })); genteT = 2.6; }      // ¡en la boca!: los vecinos levantan la mano
      } else if (tipo === 'gana') {
        fiesta = Math.max(fiesta, 0.6); fiestaN = 0; confeti(tmp.set(0, TOP + 0.5, 0), 90, 2.4); OJ.snd.gana();
        if (gente) { gente.bailar(); genteT = 10; }      // la tienda celebra: los vecinos se ponen a bailar un buen rato
      } else {
        tmp.set(c.x, TOP + 0.03, c.z); const fuerte = tipo === 'molino' ? 1.5 : tipo === 'puente' ? 1.25 : 1;
        chOro.explotar(tmp, tmp2.set(0, 1.5 * fuerte, 0), 0.3, 1.5 * fuerte, 0.9); if (fuerte > 1) chBlanca.explotar(tmp, tmp2.set(0, 2, 0), 0.3, 1.8, 0.8);
        aroHit.position.set(c.x, TOP + 0.006, c.z); aroHit.visible = true; hitV = 1; OJ.snd.punto(); OJ.vib(40);
      }
    };

    function sonar(ev) {
      if (ev.tipo === 'cae' || ev.tipo === 'salto') OJ.snd.argolla(Math.min(1, (ev.f || 1) / 3)); else if (ev.tipo === 'tabla') OJ.snd.tabla(); else if (ev.tipo === 'rana') OJ.snd.metal(); else if (ev.tipo === 'molino') { OJ.snd.bola(3); OJ.snd.metal(); } else OJ.snd.ficha();
      if (ev.tipo === 'rana' || ev.tipo === 'molino') { chBlanca.explotar(vuelo.ar.m.position, cero, 0.2, 1, 0.45); OJ.vib(15); }
    }
    function encuadrar(w, h) {
      const asp = w / h; cam.aspect = asp; cam.userData.fov = clamp(2 * Math.atan(0.215 / asp) * 180 / Math.PI, 30, 62);
    }
    view.resize = function (w, h) { encuadrar(w, h); cam.fov = cam.userData.fov; };
    encuadrar(OJ.W || 360, OJ.H || 640); cam.fov = cam.userData.fov;

    view.update = function (dt) {
      tt += dt;
      molino.rotation.y = -MOL.w * tt;
      if (gente) { gente.update(dt); if (genteT > 0 && (genteT -= dt) <= 0) gente.reposo(); }
      halo.material.opacity = 0.55 + 0.05 * Math.sin(tt * 9) * Math.sin(tt * 2.3);
      /* el vuelo: la misma simulación, reproducida punto por punto */
      if (vuelo) {
        const s = vuelo.sim, n = s.pts.length / 3, a = vuelo.ar; vuelo.t += dt;
        const fi = Math.min(vuelo.t * 120, n - 1), i = Math.floor(fi), j = Math.min(i + 1, n - 1), u = fi - i, P = s.pts;
        a.m.position.set(P[i * 3] + (P[j * 3] - P[i * 3]) * u, P[i * 3 + 1] + (P[j * 3 + 1] - P[i * 3 + 1]) * u, P[i * 3 + 2] + (P[j * 3 + 2] - P[i * 3 + 2]) * u);
        if (vuelo.t < 0.1) a.m.position.lerp(a.de, 1 - vuelo.t / 0.1);
        const alto = a.m.position.y < TOP - 0.03 ? clamp((a.m.position.y - AT) / 0.1, 0, 1) : clamp((a.m.position.y - TOP - AT) / 0.1, 0, 1);
        /* en el aire da vueltas; cuando pega en la mesa o en el piso rebota ladeada y se asienta bamboleándose cada vez más rápido,
           como una moneda (el borde bajo siempre tocando la tabla). Es solo la imagen: la jugada es la misma simulación. */
        while (vuelo.evi < s.ev.length && s.ev[vuelo.evi].k <= fi) { const ev = s.ev[vuelo.evi++]; sonar(ev); if (ev.tipo === 'cae' || ev.tipo === 'salto' || ev.tipo === 'piso') { vuelo.tilt = Math.min(0.55, 0.14 + (ev.f || 1) * 0.11); vuelo.spin *= 0.6; } }
        if (alto < 0.6) { vuelo.spin *= Math.exp(-dt * 2.4); vuelo.tilt *= Math.exp(-dt * 2.6); }
        vuelo.yaw += vuelo.spin * dt; vuelo.ph += dt * (10 + 30 * (1 - vuelo.tilt / 0.55));
        const suelo = 1 - alto, w = vuelo.tilt * suelo;
        a.m.rotation.set((0.35 + 0.3 * Math.sin(vuelo.t * 17 + vuelo.giro)) * alto + w * Math.cos(vuelo.ph), vuelo.giro + vuelo.yaw, 0.3 * Math.cos(vuelo.t * 13) * alto + w * Math.sin(vuelo.ph));
        a.m.position.y += Math.sin(w) * AR * 0.95;
        if (fi >= n - 1) {
          const cb = vuelo.cb, r = { casilla: s.casilla, puntos: s.puntos, tipo: s.tipo, por: s.por };
          zoomObj = 0;
          if (s.casilla) { ultima = cas(s.casilla); a.est = 'hunde'; a.t = 0; a.de.copy(a.m.position); a.cb = cb; a.r = r; OJ.snd.tronera(); }
          else { a.est = s.tipo === 'mesa' ? 'mesa' : 'piso'; a.wob = { tilt: Math.max(vuelo.tilt, 0.12), ph: vuelo.ph, yaw: vuelo.giro + vuelo.yaw, spin: vuelo.spin, y: a.m.position.y - Math.sin(vuelo.tilt) * AR * 0.95 }; vuelo = null; if (cb) cb(r); }
          if (s.casilla) vuelo = null;
        }
      }
      let recogiendo = false;
      argollas.forEach(a => {
        if (a.est === 'hunde') {
          a.t += dt / 0.24; const u = Math.min(a.t, 1), boca = a.r.tipo === 'boca';
          if (boca) { a.m.position.set(a.de.x + (BOCA.x - a.de.x) * u, a.de.y - NY * 0.07 * u, a.de.z - NZ * 0.07 * u); a.m.rotation.x = Math.atan2(NZ, NY); }
          else { const c = cas(a.r.casilla); a.m.position.set(a.de.x + (c.x - a.de.x) * Math.min(1, u * 2), a.de.y - 0.1 * u * u, a.de.z + (c.z - a.de.z) * Math.min(1, u * 2)); a.m.rotation.x = u * 1.1; }
          a.m.scale.setScalar(1 - 0.35 * u);
          if (u >= 1) { a.est = 'libre'; a.m.visible = false; const cb = a.cb, r = a.r; a.cb = a.r = null; if (cb) cb(r); }
        } else if ((a.est === 'mesa' || a.est === 'piso') && a.wob) {      // se termina de asentar
          const q = a.wob; q.tilt *= Math.exp(-dt * 3.2); q.spin *= Math.exp(-dt * 3); q.yaw += q.spin * dt; q.ph += dt * (12 + 34 * (1 - Math.min(1, q.tilt / 0.55)));
          a.m.rotation.set(q.tilt * Math.cos(q.ph), q.yaw, q.tilt * Math.sin(q.ph)); a.m.position.y = q.y + Math.sin(q.tilt) * AR * 0.95;
          if (q.tilt < 0.003) { a.m.rotation.set(0, q.yaw, 0); a.m.position.y = q.y; a.wob = null; if (OJ.snd.argolla && q.ph) OJ.snd.argolla(0.15); }
        } else if (a.est === 'recoge') {
          recogiendo = true; a.t += dt / 0.45;
          if (a.t > 0) { const u = Math.min(a.t, 1); a.m.position.lerpVectors(a.de, tmp.set(0.3, 1.1, 2.3), suave(u)); a.m.position.y += Math.sin(u * Math.PI) * 0.35; a.m.rotation.x = u * 5; a.m.scale.setScalar(1 - 0.5 * u); if (u >= 1) { a.est = 'libre'; a.m.visible = false; } }
        }
      });
      if (recoge && !recogiendo) { const cb = recoge.cb; recoge = null; if (cb) cb(); }
      /* la mano: echa la argolla atrás según la fuerza y da el latigazo al soltar */
      carga += (cargaObj - carga) * (1 - Math.exp(-dt * 14)); angMano += (angObj - angMano) * (1 - Math.exp(-dt * 10));
      if (flick > 0) flick = Math.max(0, flick - dt / 0.42);
      const fl = Math.sin(Math.PI * (1 - flick)) * (flick > 0 ? 1 : 0), resp = Math.sin(tt * 1.7) * 0.004;
      mano.visible = manoVer;
      mano.position.set(P0[0] + Math.sin(angMano) * 0.1, P0[1] + 0.03 - 0.06 * carga + resp + 0.1 * fl, P0[2] - 0.06 + 0.13 * carga - 0.24 * fl);
      mano.rotation.set(0.3 * carga - 0.55 * fl + Math.sin(tt * 30) * 0.004 * carga, -angMano * 0.8, 0);
      argMano.visible = !view.ocupado() && flick <= 0;
      /* guía y aros de luz */
      if (guiaOn) { guiaM.opacity = 0.7 + 0.2 * Math.sin(tt * 6); aroCae.scale.setScalar(0.13 + 0.015 * Math.sin(tt * 7)); }
      if (hitV > 0) { hitV -= dt / 0.6; aroHit.scale.setScalar(0.12 + (1 - hitV) * 0.3); aroHit.material.opacity = Math.max(0, hitV); if (hitV <= 0) aroHit.visible = false; }
      if (resId) { const c = cas(resId); aroRes.visible = true; aroRes.position.set(c.x, (c.tipo === 'boca' ? TOP + 0.012 : TOP + 0.005), c.tipo === 'boca' ? RANA.z : c.z); aroRes.scale.setScalar((c.tipo === 'boca' ? 0.4 : c.tipo === 'molino' ? 0.25 : 0.19) * (1 + 0.08 * Math.sin(tt * 5))); aroRes.material.opacity = 0.65 + 0.3 * Math.sin(tt * 5); }
      /* fiesta de la rana */
      if (fiesta > 0) {
        fiesta -= dt / 2.6; const f = Math.max(0, fiesta), pulso = 0.6 + 0.4 * Math.sin(tt * 18);
        while (fiestaN < 4 && (1 - f) * 2.6 >= fiestaN * 0.32) { confeti(tmp.set(fiestaN % 2 ? 0.25 : -0.25, TOP + 0.35 + fiestaN * 0.05, RANA.z + 0.1), 36, 2.2); if (fiestaN) { chOro.explotar(tmp.set(RANA.x, TOP + 0.24, RANA.z + 0.08), tmp2.set(0, 2.2, 0.4), 0.5, 2.6, 1.2); OJ.snd.punto(); } fiestaN++; }
        if (rayos.visible) {
          pielM.emissive.copy(emBase).lerp(ORO_C, Math.min(1, f * 1.6)); pielM.emissiveIntensity = emInt + (pielM.emissiveMap ? 0.4 : 0.85) * f * pulso; bocaM.emissiveIntensity = 2.2 * f * pulso;
          ranaLuz.material.opacity = 0.75 * f * (0.7 + 0.3 * pulso); ranaLuz.scale.setScalar(0.8 + 0.5 * f);
          rayos.material.opacity = 0.55 * Math.min(1, f * 2); rayos.rotation.z += dt * 1.4; rayos.scale.setScalar(1 + 0.2 * Math.sin(tt * 6));
          if (fiesta <= 0) { rayos.visible = false; pielM.emissive.copy(emBase); pielM.emissiveIntensity = emInt; bocaM.emissiveIntensity = 0; ranaLuz.material.opacity = 0; zoomObj = 0; }
        }
        if (f < 0.45 && zoomObj === 1) zoomObj = 0;
      }
      if (salto > 0) {
        salto -= dt / 1.5; const u = 1 - Math.max(0, salto), b = Math.abs(Math.sin(u * Math.PI * 3)) * (1 - u), ap = 1 + 0.16 * Math.sin(u * Math.PI * 6) * (1 - u);
        ranaG.position.y = TOP + b * 0.09; ranaG.scale.set(2 - ap, ap, 2 - ap); ranaG.rotation.y = Math.sin(u * Math.PI * 4) * 0.22 * (1 - u);
        if (salto <= 0) { ranaG.position.y = TOP; ranaG.scale.setScalar(1); ranaG.rotation.y = 0; }
      }
      chOro.update(dt); chBlanca.update(dt); chVerde.update(dt);
      if (conf.visible) {
        let vivos = 0;
        for (let i = 0; i < NC; i++) {
          const c = cP[i]; if (!c.on) continue; vivos++; c.t -= dt;
          if (c.on === 1) {
            c.v.y = Math.max(c.v.y - 6 * dt, -0.9); const fr = Math.exp(-dt * 2); c.v.x *= fr; c.v.z *= fr; c.p.addScaledVector(c.v, dt); c.e.x += c.w.x * dt; c.e.y += c.w.y * dt; c.e.z += c.w.z * dt;
            const suelo = Math.abs(c.p.x) < MX && Math.abs(c.p.z) < MZ ? TOP + 0.003 : 0.004;
            if (c.v.y < 0 && c.p.y <= suelo) { c.p.y = suelo + i * 0.00003; c.on = 2; c.e.set(-Math.PI / 2, 0, c.e.z); }
          }
          let s = c.t < 0.5 ? Math.max(0, c.t / 0.5) : 1; if (c.t <= 0) { c.on = 0; s = 0; }
          dummy.position.copy(c.p); dummy.rotation.copy(c.e); dummy.scale.setScalar(s); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix);
        }
        conf.instanceMatrix.needsUpdate = true; if (!vivos) conf.visible = false;
      }
      /* cámara: detrás del jugador y algo elevada; se acerca un poco con cada lanzamiento y mucho con la boca */
      zoom += (zoomObj - zoom) * (1 - Math.exp(-dt * (zoomObj > zoom ? 5 : 2.4)));
      if (tiembla > 0) tiembla = Math.max(0, tiembla - dt / 0.6);
      const k = zoom * 0.42, sh = tiembla * tiembla * 0.012;
      cam.position.set(CP.x + (FR.x - CP.x) * k + Math.sin(tt * 0.5) * 0.012 + Math.sin(tt * 47) * sh, CP.y + (FR.y + 0.35 - CP.y) * k + Math.sin(tt * 53) * sh, CP.z + (FR.z - CP.z) * k);
      tmp.copy(LK).lerp(FR, zoom * 0.75); cam.lookAt(tmp);
      if (cam.fov !== cam.userData.fov) { cam.fov = cam.userData.fov; cam.updateProjectionMatrix(); }
    };
    view.dispose = function () { if (gente) gente.dispose(); vivas.muerto = true; vivas.forEach(t => t.dispose()); sueltos.forEach(m => m.dispose()); [relieveT, brillaRT, tuboT].forEach(t => { if (t) t.dispose(); }); if (foco.shadow.map) foco.shadow.map.dispose(); conf.dispose(); OJ.liberar(scene); };
    view.update(0);
    return view;
  };
  OJ.Rana3D.tray = tray; OJ.Rana3D.apuntarA = apuntarA; OJ.Rana3D.CASILLAS = CASILLAS; OJ.Rana3D.ANG_MAX = ANG_MAX;
})();
