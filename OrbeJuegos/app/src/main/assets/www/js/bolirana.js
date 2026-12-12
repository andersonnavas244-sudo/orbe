/*
 * Bolirana 3D — la bolirana de la tienda del barrio: mesa de lata con huecos, la rana, el molino y dos puentes.
 * Cada turno se lanzan 6 bolas. Boca de la rana 100 · molino 50 · puentes 30 · huecos de 5 a 40.
 * Para que nunca sea igual:
 *   - Lanzamiento deslizando el dedo hacia la rana; si el dedo hace una curva, la bola sale con efecto y se curva en el aire.
 *   - Hueco de la suerte: cada turno un hueco brilla y vale el triple.
 *   - Bola dorada: la sexta bola de cada turno vale el doble.
 *   - Racha de fuego: desde la 4.ª bola seguida que entra, cada bola vale el doble.
 *   - Rana bailarina: cada 3 rondas la rana baila de lado a lado y su boca vale 150.
 *   - Turno perfecto: si entran las 6 bolas, +50.
 * La física es propia: la misma simulación sirve para el tiro real, la guía y la puntería de la máquina.
 */
(function () {
  const GENTE_TIENDA = true;      // personas de ambiente con los modelos realistas de alta calidad (josh, joe, david, pete)
  'use strict';
  const { V, std, tex, mesh, sprite, clamp } = OJ;
  const G = 9.8, DT = 1 / 240, BR = 0.028;                    // gravedad, paso de la simulación, radio de la bola
  const MESA_Y = 0.8, MX = 0.5, MZ = 0.72;                     // altura de la lata y medio ancho / medio largo de la mesa
  const P0 = V(0, 1.05, 3.4), ELEV = 21 * Math.PI / 180, S_MIN = 5.0, S_MAX = 7.9;
  const ROCE = 2.2, HR = 0.042, POR_TURNO = 6, PREMIO = 50, EFECTO = 1.8, BAILE = 0.11;
  const BOCA = { y: MESA_Y + 0.18, z: -0.37, ax: 0.058, ay: 0.04 };
  const RANA_S = [[0, MESA_Y + 0.08, -0.53, 0.14], [0, MESA_Y + 0.2, -0.47, 0.1]];
  const MOL = { x: 0, z: -0.08, r: 0.11, w: 5 };
  const EQ = [{ c: '#1e56c9' }, { c: '#d0202f' }];
  /* Huecos: x, z, puntos. El molino y los puentes van aparte. */
  const HUECOS = [[-0.42, -0.6, 20], [-0.17, -0.66, 15], [0.17, -0.66, 15], [0.42, -0.6, 20],
    [-0.38, -0.24, 25], [-0.18, -0.26, 10], [0.18, -0.26, 10], [0.38, -0.24, 25],
    [-0.38, 0.0, 15], [-0.2, 0.04, 5], [0.2, 0.04, 5], [0.38, 0.0, 15],
    [-0.38, 0.26, 20], [-0.19, 0.26, 10], [0, 0.22, 40], [0.19, 0.26, 10], [0.38, 0.26, 20],
    [-0.3, 0.5, 5], [-0.1, 0.5, 15], [0.1, 0.5, 15], [0.3, 0.5, 5]];
  const PUENTES = [[-0.3, -0.48], [0.3, -0.48]];
  /* Todos los sitios donde puede terminar una bola sobre la mesa */
  const META = HUECOS.map(h => ({ tipo: 'hueco', x: h[0], z: h[1], val: h[2], cap: HR - 0.008, vmax: 1.4 }))
    .concat([{ tipo: 'molino', x: MOL.x, z: MOL.z, val: 50, cap: 0.04, vmax: 1.9 }])
    .concat(PUENTES.map(p => ({ tipo: 'puente', x: p[0], z: p[1] - 0.04, val: 30, cap: 0.036, vmax: 1.3 })));
  const SUERTE_OK = HUECOS.map((h, i) => i).filter(i => HUECOS[i][1] > -0.5);   // los de atrás quedan tapados por la rana
  /* Puntería de la máquina (fácil, normal, difícil) y pulso del jugador */
  const IA_ANG = [0.035, 0.022, 0.014], IA_VEL = [0.25, 0.16, 0.1], IA_TOP = [0.6, 0.3, 0.08], SWAY = [0.004, 0.007, 0.011], GUIA = [1, 0.75, 0.45];
  const baile = (t, baila) => (baila ? BAILE * Math.sin(t * 1.25) : 0);

  function choqueRana(p, v, fx) {
    for (const s of RANA_S) {
      const dx = p[0] - s[0] - fx, dy = p[1] - s[1], dz = p[2] - s[2], d = Math.hypot(dx, dy, dz), r = s[3] + BR;
      if (d < r && d > 1e-6) {
        const nx = dx / d, ny = dy / d, nz = dz / d, vn = v[0] * nx + v[1] * ny + v[2] * nz;
        if (vn < 0) { v[0] -= 1.4 * vn * nx; v[1] -= 1.4 * vn * ny; v[2] -= 1.4 * vn * nz; }
        p[0] = s[0] + fx + nx * r; p[1] = s[1] + ny * r; p[2] = s[2] + nz * r;
        return true;
      }
    }
    return false;
  }
  function masCerca(x, z, sinPuente) {       // una bola quieta se acomoda en el hueco más cercano (a un puente solo se entra rodando de frente)
    let mejor = META[0], md = 9;
    META.forEach(m => { if (sinPuente && m.tipo === 'puente') return; const d = Math.hypot(x - m.x, z - m.z); if (d < md) { md = d; mejor = m; } });
    return mejor;
  }

  /*
   * Simula un lanzamiento completo. Devuelve el resultado, el recorrido (un punto cada 1/120 s) y los eventos para el sonido.
   * ef = efecto (-1..1, curva la bola en el aire), t0 = hora del juego al lanzar y baila = la rana se mueve.
   * aire = true se detiene cuando la bola toca la mesa (para dibujar la guía).
   */
  function simular(phi, s, rec, aire, ef, t0, baila) {
    ef = ef || 0; t0 = t0 || 0;
    const ch = Math.cos(ELEV) * s, p = [P0.x, P0.y, P0.z], v = [Math.sin(phi) * ch, Math.sin(ELEV) * s, -Math.cos(phi) * ch];
    const pts = rec ? [p[0], p[1], p[2]] : null, ev = rec ? [] : null;
    let mesa = false, ult = null, res = null, cae = null, golpe = false, i = 0;
    const evento = (tipo, f) => { if (ev) ev.push({ k: pts.length / 3, tipo, f }); };
    for (; i < 2400 && !res; i++) {
      const fx = baile(t0 + i * DT, baila);
      if (!mesa) {
        v[0] += ef * EFECTO * DT;            // el efecto curva la bola mientras vuela
        v[1] -= G * DT; p[0] += v[0] * DT; p[1] += v[1] * DT; p[2] += v[2] * DT;
        const dentro = Math.abs(p[0]) < MX && Math.abs(p[2]) < MZ;
        if (v[2] < 0 && p[2] <= BOCA.z + 0.035 && p[2] >= BOCA.z - 0.05 && ((p[0] - fx) / BOCA.ax) ** 2 + ((p[1] - BOCA.y) / BOCA.ay) ** 2 <= 1) {
          res = { tipo: 'rana', val: 100 }; break;
        }
        if (choqueRana(p, v, fx)) { golpe = true; evento('rana-golpe', Math.hypot(v[0], v[1], v[2])); }
        if (p[2] <= -MZ + BR && p[2] > -MZ - 0.12 && p[1] < MESA_Y + 0.45 && Math.abs(p[0]) < MX + 0.05) {
          p[2] = -MZ + BR; v[2] = Math.abs(v[2]) * 0.35; v[0] *= 0.8; evento('tabla', Math.abs(v[2]) * 3);
        }
        if (Math.abs(p[0]) >= MX - BR && Math.abs(p[0]) < MX + 0.06 && p[1] < MESA_Y + 0.1 && p[1] > MESA_Y - 0.02 && Math.abs(p[2]) < MZ) {
          p[0] = Math.sign(p[0]) * (MX - BR); v[0] = -v[0] * 0.5; evento('tabla', Math.abs(v[0]) * 3);
        }
        if (p[1] <= MESA_Y + BR && dentro) {
          p[1] = MESA_Y + BR; mesa = true; cae = [p[0], p[2]];
          const vh = Math.hypot(v[0], v[2]), m = masCerca(p[0], p[2]), d = Math.hypot(p[0] - m.x, p[2] - m.z);
          evento('cae', vh);
          if (d < m.cap + 0.01 && vh < 4 && !(m.tipo === 'puente' && v[2] > 0)) { res = { tipo: m.tipo, val: m.val, m, directo: true }; break; }
          v[0] *= 0.4; v[2] *= 0.4; v[1] = 0;            // la lata se traga casi todo el golpe
          if (aire) break;
        } else if (!dentro && p[1] < MESA_Y - 0.03) {
          res = { tipo: 'fuera', val: 0, por: p[2] > MZ ? 'corto' : p[2] < -MZ ? 'largo' : 'lado' };
        } else if (p[2] < -MZ - 0.5) res = { tipo: 'fuera', val: 0, por: 'largo' };
      } else {
        // la bola rueda por la lata
        let sp = Math.hypot(v[0], v[2]);
        if (sp > 0) { const dec = Math.min(sp, ROCE * DT); v[0] -= v[0] / sp * dec; v[2] -= v[2] / sp * dec; }
        const mx = p[0] - MOL.x, mz = p[2] - MOL.z, md = Math.hypot(mx, mz);
        if (md < MOL.r && md > 1e-4) {            // el molino arrastra la bola y la va llevando al centro
          const tx = -mz / md, tz = mx / md, vt = v[0] * tx + v[2] * tz, dv = (MOL.w * md - vt) * Math.min(1, 7 * DT);
          v[0] += tx * dv - mx / md * 2.5 * DT; v[2] += tz * dv - mz / md * 2.5 * DT;
        }
        p[0] += v[0] * DT; p[2] += v[2] * DT;
        if (Math.abs(p[0]) > MX - BR) { p[0] = Math.sign(p[0]) * (MX - BR); v[0] = -v[0] * 0.5; evento('banda', Math.abs(v[0]) * 3); }
        if (p[2] < -MZ + BR) { p[2] = -MZ + BR; v[2] = Math.abs(v[2]) * 0.45; evento('banda', Math.abs(v[2]) * 3); }
        if (p[2] > MZ) { res = { tipo: 'fuera', val: 0, por: 'salio' }; break; }
        if (choqueRana(p, v, fx)) { p[1] = MESA_Y + BR; v[1] = 0; golpe = true; evento('rana-golpe', Math.hypot(v[0], v[2])); }
        sp = Math.hypot(v[0], v[2]);
        for (const m of META) {
          const d = Math.hypot(p[0] - m.x, p[2] - m.z);
          if (d < m.cap) {
            if (m.tipo === 'puente' && v[2] >= 0) {     // por detrás o de lado choca con el arco
              const nx = (p[0] - m.x) / (d || 1), nz = (p[2] - m.z) / (d || 1), vn = v[0] * nx + v[2] * nz;
              if (vn < 0) { v[0] -= 1.4 * vn * nx; v[2] -= 1.4 * vn * nz; }
              p[0] = m.x + nx * m.cap; p[2] = m.z + nz * m.cap;
            } else if (sp < m.vmax) { res = { tipo: m.tipo, val: m.val, m }; break; }
            else if (ult !== m) {                         // va muy rápido: salta el hueco y se desvía un poco
              ult = m; const a = (((m.x * 37 + m.z * 91 + sp * 13) % 1) + 1) % 1 - 0.5, c = Math.cos(a * 0.5), sn = Math.sin(a * 0.5);
              const nx = v[0] * c - v[2] * sn, nz = v[0] * sn + v[2] * c; v[0] = nx * 0.86; v[2] = nz * 0.86; evento('salto', sp);
            }
          } else if (ult === m && d > m.cap + 0.02) ult = null;
        }
        if (!res && sp < 0.04) { const m = masCerca(p[0], p[2], true); res = { tipo: m.tipo, val: m.val, m, rodo: true }; }
      }
      if (rec && (i & 1)) pts.push(p[0], p[1], p[2]);
    }
    if (rec) pts.push(p[0], p[1], p[2]);
    if (!res && !aire) { const m = masCerca(p[0], p[2], true); res = { tipo: m.tipo, val: m.val, m, rodo: true }; }
    if (res) { res.v = v.slice(); res.p = p.slice(); res.golpe = golpe; }
    return { res, pts, ev, cae, mesa };
  }
  /* Velocidad con la que la bola, tirada derecho y sin efecto, pasa por el centro de la boca de la rana */
  function velRana() {
    let a = S_MIN, b = S_MAX;
    for (let k = 0; k < 30; k++) {
      const s = (a + b) / 2, ch = Math.cos(ELEV) * s, t = (P0.z - BOCA.z) / ch, y = P0.y + Math.sin(ELEV) * s * t - G * t * t / 2;
      if (y < BOCA.y) a = s; else b = s;
    }
    return (a + b) / 2;
  }
  const S_RANA = velRana();

  /* ---------------- la rana: piel con manchas y laca, ojos con iris, párpados, papada, lengua y dedos ---------------- */
  /* Diseños de la rana (tienda de estilos): colores de la piel, manchas, brillo propio y ojos */
  const RANAS = {
    verde: { g: ['#24581a', '#3f8a24', '#5ba832', '#b9c25a', '#f0dc8a'], manchas: 'rgba(16,52,14,.42)', panza: 0xf2dc8c },
    dorada: { g: ['#7a5208', '#c9962a', '#f0c84a', '#f6d870', '#fff0b0'], panza: 0xffe9a0, metal: .85, rough: .22, iris: ['#2a1a02', '#000'] },
    dardo: { g: ['#06206a', '#1450d0', '#2a7af0', '#3a8af5', '#5aa0ff'], manchas: 'rgba(4,4,12,.92)', grandes: true, panza: 0x22346e, iris: ['#2a2a2a', '#000'] },
    neon: { g: ['#050608', '#0c0e12', '#14171d', '#1a1d24', '#22262e'], manchas: '#39ff6a', grandes: true, brilla: 0x39ff6a, panza: 0x1a1d24, labio: 0x39ff6a, iris: ['#b6ff9a', '#1a8a2a'] },
    arcoiris: { arcoiris: true, panza: 0xfff4f8, rough: .25 },
    lava: { g: ['#120404', '#1e0806', '#2a0c08', '#3a120a', '#4a1a10'], grietas: '#ff6a1a', brilla: 0xff5a1a, panza: 0x3a120a, labio: 0xff8a3a, iris: ['#ffe27a', '#ff3a0a'] },
    cristal: { g: ['#7fd8ff', '#9fe8ff', '#bff0ff', '#d8f8ff', '#eefcff'], cristal: true, panza: 0xe8fbff, rough: .05 },
    esmeralda: { g: ['#03401f', '#0a8a4a', '#1fbf6a', '#5af0a0', '#bfffd8'], cristal: true, panza: 0xbfffd8, rough: .04 },
    cromo: { g: ['#9aa0a8', '#c8cdd3', '#e2e6ea', '#cfd4da', '#f4f6f8'], metal: 1, rough: .1, panza: 0xdfe3e8, iris: ['#ff6a6a', '#c00000'] },
    cebra: { g: ['#f4f4f4', '#f4f4f4', '#f6f6f6', '#f8f8f8', '#ffffff'], rayas: '#111111', panza: 0xffffff },
    carnaval: { g: ['#e8a800', '#ffc81a', '#ffd23a', '#ffe066', '#fff0a8'], multi: ['#ff3a5a', '#3a7bff', '#2ecc71', '#a78bfa', '#ff8a1a'], panza: 0xfff0a8 },
  };
  /* Materiales de la rana: estándar en todos los celulares (la laca se imita con un poco menos de aspereza); la laca
     de verdad costaba mucho en el celular y casi no se notaba */
  const fis = o => { const q = Object.assign({}, o); if (q.clearcoat && q.roughness != null) q.roughness *= 0.8; delete q.clearcoat; delete q.clearcoatRoughness; return new THREE.MeshStandardMaterial(q); };
  function hacerRana(parent, id) {
    const R = OJ.rnd, sk = RANAS[id] || RANAS.verde;
    const pintaManchas = (g, w, h, col, grande) => {
      for (let k = 0; k < (grande ? 30 : 42); k++) {
        const x = R() * w, y = R() * h * .6, r = (grande ? 14 : 8) + R() * (grande ? 30 : 24);
        g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r * 1.3, r, R() * 3, 0, 6.3); g.fill();
        if (!grande) { g.strokeStyle = 'rgba(190,230,110,.35)'; g.lineWidth = 2.5; g.stroke(); }
      }
    };
    const pintaGrietas = (g, w, h, col) => {
      g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.lineCap = 'round';
      for (let k = 0; k < 46; k++) { let x = R() * w, y = R() * h; g.lineWidth = 2 + R() * 4; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (R() - .5) * 90; y += (R() - .5) * 60; g.lineTo(x, y); } g.stroke(); }
      g.shadowBlur = 0;
    };
    OJ.semilla(99);
    const pielT = tex(1024, 512, (g, w, h) => {
      if (sk.arcoiris) {
        const gr = g.createLinearGradient(0, 0, w, 0); ['#ff4a5a', '#ffb347', '#ffe14d', '#4ade80', '#38bdf8', '#a78bfa', '#ff4a5a'].forEach((c, i) => gr.addColorStop(i / 6, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,.25)'); v.addColorStop(.6, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(255,255,255,.65)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
      } else {
        const gr = g.createLinearGradient(0, 0, 0, h); [0, .35, .55, .7, 1].forEach((t, i) => gr.addColorStop(t, sk.g[i])); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }
      if (sk.manchas) pintaManchas(g, w, h, sk.manchas, sk.grandes);
      if (sk.grietas) pintaGrietas(g, w, h, sk.grietas);
      if (sk.rayas) { g.fillStyle = sk.rayas; for (let x = 0; x < w; x += 46) { g.beginPath(); for (let y = 0; y <= h * .72; y += 8) g.lineTo(x + Math.sin(y / 30 + x) * 9, y); for (let y = h * .72; y >= 0; y -= 8) g.lineTo(x + 18 + Math.sin(y / 26 + x) * 7, y); g.fill(); } }
      if (sk.multi) for (let k = 0; k < 60; k++) { g.fillStyle = sk.multi[k % sk.multi.length]; g.beginPath(); g.arc(R() * w, R() * h * .7, 7 + R() * 14, 0, 6.3); g.fill(); }
      for (let k = 0; k < 5000; k++) { g.fillStyle = k % 3 ? 'rgba(255,255,200,.10)' : 'rgba(0,30,0,.14)'; g.fillRect(R() * w, R() * h, 2, 2); }
    });
    // lo que brilla solo (manchas neón o grietas de lava): el mismo dibujo, con la misma semilla, sobre negro
    OJ.semilla(99);
    const brillaT = sk.brilla ? tex(1024, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); if (sk.manchas) pintaManchas(g, w, h, '#ffffff', sk.grandes); if (sk.grietas) pintaGrietas(g, w, h, '#ffffff'); }) : null;
    const relieveT = tex(512, 256, (g, w, h) => {
      g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 900; k++) { const x = R() * w, y = R() * h * .6, r = 1 + R() * 3.5, c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, '#d8d8d8'); c.addColorStop(1, 'rgba(122,122,122,0)'); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
    });
    const vidrio = sk.cristal ? { transparent: true, opacity: .58, depthWrite: false } : {};
    const piel = fis(Object.assign({ map: pielT, bumpMap: relieveT, bumpScale: 0.012, roughness: sk.rough == null ? .4 : sk.rough, metalness: sk.metal || .05, clearcoat: 1, clearcoatRoughness: .18,
      emissive: sk.brilla || 0x000000, emissiveMap: brillaT, emissiveIntensity: sk.brilla ? 1.3 : 1 }, vidrio));
    const panza = fis(Object.assign({ color: sk.panza, roughness: .45, metalness: sk.metal ? .7 : 0, clearcoat: .8, clearcoatRoughness: .25 }, vidrio));
    const labioM = sk.labio ? fis({ color: sk.labio, emissive: sk.labio, emissiveIntensity: .6, roughness: .3, clearcoat: 1 }) : panza;
    const oscuro = std({ color: 0x1a0606, roughness: 1 }), lenguaM = fis({ color: 0xe0566a, roughness: .35, clearcoat: 1 });
    const iris = sk.iris || ['#ffe27a', '#e0a21c'];
    const ojoT = tex(512, 256, (g, w, h) => {
      g.fillStyle = '#f6f1df'; g.fillRect(0, 0, w, h);
      const cx = w * .25, cy = h * .5, gr = g.createRadialGradient(cx, cy, 4, cx, cy, 48);
      gr.addColorStop(0, iris[0]); gr.addColorStop(.6, iris[1]); gr.addColorStop(.92, '#4a3008'); gr.addColorStop(1, '#1a1002');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 48, 0, 6.3); g.fill();
      for (let k = 0; k < 40; k++) { const a = k / 40 * 6.3; g.strokeStyle = 'rgba(80,50,0,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18); g.lineTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46); g.stroke(); }
      g.fillStyle = '#050505'; g.beginPath(); g.ellipse(cx, cy, 30, 15, 0, 0, 6.3); g.fill();
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(cx - 12, cy - 12, 7, 0, 6.3); g.fill();
    });
    const ojoM = fis({ map: ojoT, roughness: .08, clearcoat: 1, clearcoatRoughness: .02 });
    /* Esfera deformada: f(t) recibe el punto de la esfera unitaria y lo mueve */
    const forma = (seg, f) => {
      const g = new THREE.SphereGeometry(1, seg, Math.round(seg * .66)), p = g.attributes.position, t = V();
      for (let i = 0; i < p.count; i++) { t.fromBufferAttribute(p, i); f(t); p.setXYZ(i, t.x, t.y, t.z); }
      g.computeVertexNormals(); return g;
    };
    const elip = (rx, ry, rz, seg) => new THREE.SphereGeometry(1, seg || 24, Math.round((seg || 24) * .66)).scale(rx, ry, rz);
    const rana = new THREE.Group(); parent.add(rana);
    // Las piezas que no se mueven (patas, dedos, panza, pliegues) se unen en muy pocas mallas: la rana se ve igual
    // pero el celular la dibuja con 11 llamadas en vez de casi 60.
    const TP = OJ.Tejo.piezas, M = TP.M, pielFija = [], panzaFija = [], ojosFijos = [], oscuroFijo = [];
    // cuerpo de rana sentada: ancho atrás y abajo, con la panza aplanada sobre la mesa
    const cuerpo = mesh(rana, forma(64, t => {
      const ab = Math.max(0, -t.y);
      t.x *= 0.15 * (1 + .14 * ab); t.z *= 0.155 * (1 + .1 * ab) * (t.z < 0 ? 1.06 : 1);
      t.y = t.y < -0.5 ? -0.5 - (t.y + 0.5) * 0.25 : t.y; t.y *= 0.105; if (t.z < 0) t.y += 0.018 * Math.max(0, t.y / 0.105);
    }), piel, V(0, 0.085, -0.03));
    panzaFija.push([elip(0.105, 0.075, 0.075, 32), null, M([0, 0.07, 0.055])]);
    [-1, 1].forEach(sx => pielFija.push([elip(0.012, 0.01, 0.09, 12), null, M([sx * 0.072, 0.17, -0.06], [0, sx * 0.2, 0])]));   // pliegues del lomo
    // cabeza (la boca abierta mira al jugador)
    const cabeza = new THREE.Group(); cabeza.position.set(0, 0.2, 0.03); rana.add(cabeza);
    const cabezaPiel = [[forma(64, t => { t.x *= 0.125 * (t.y < 0 ? 1.07 : 1); t.y *= 0.088; t.z *= 0.105; }), null, M([0, 0, 0])]];
    const papada = mesh(cabeza, elip(0.07, 0.035, 0.05, 28), panza, V(0, -0.068, 0.055));
    oscuroFijo.push([elip(0.084, 0.06, 0.04, 32), null, M([0, -0.02, 0.074])]);
    const lengua = mesh(cabeza, elip(0.045, 0.013, 0.04, 20), lenguaM, V(0, -0.056, 0.078), false);
    const labio = mesh(cabeza, new THREE.TorusGeometry(1, 0.13, 12, 56), labioM, V(0, -0.02, 0.1)); labio.scale.set(0.077, 0.054, 0.06);
    [-1, 1].forEach(sx => oscuroFijo.push([elip(0.008, 0.005, 0.006, 10), null, M([sx * 0.022, 0.036, 0.1])]));       // fosas nasales
    const brillo = sprite(cabeza, 0x9dff6a, V(0, -0.02, 0.12), 0.4, 0, true);
    const parpados = [];
    [-1, 1].forEach(sx => {
      const mo = M([sx * 0.062, 0.07, 0], [0, sx * 0.35, 0]);
      cabezaPiel.push([elip(0.042, 0.036, 0.04, 24), null, mo.clone().multiply(M([0, -0.006, -0.004]))]);
      ojosFijos.push([new THREE.SphereGeometry(0.033, 32, 22), null, mo.clone().multiply(M([0, 0.004, 0.006], [-0.25, 0, 0]))]);
      const o = new THREE.Group(); o.position.set(sx * 0.062, 0.07, 0); o.rotation.y = sx * 0.35; cabeza.add(o);
      const p = mesh(o, new THREE.SphereGeometry(0.0355, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), piel, V(0, 0.004, 0.006));
      p.rotation.x = -0.35; parpados.push(p);
    });
    // patas delanteras con dedos
    [-1, 1].forEach(sx => {
      pielFija.push([elip(0.028, 0.06, 0.03, 16), null, M([sx * 0.105, 0.05, 0.075], [0.25, 0, sx * 0.25])], [elip(0.03, 0.009, 0.026, 16), null, M([sx * 0.12, 0.009, 0.115])]);
      for (let k = 0; k < 4; k++) {
        const a = (k - 1.5) * 0.42 + sx * 0.25, x = sx * 0.12 + Math.sin(a) * 0.038, z = 0.115 + Math.cos(a) * 0.038;
        pielFija.push([elip(0.006, 0.005, 0.02, 10), null, M([x, 0.007, z], [0, a, 0])]);
        panzaFija.push([new THREE.SphereGeometry(0.0075, 10, 8), null, M([sx * 0.12 + Math.sin(a) * 0.056, 0.007, 0.115 + Math.cos(a) * 0.056])]);
      }
    });
    // patas traseras dobladas con pies largos
    [-1, 1].forEach(sx => {
      pielFija.push([elip(0.065, 0.06, 0.1, 24), null, M([sx * 0.14, 0.06, -0.075], [0, sx * 0.35, 0])], [elip(0.035, 0.032, 0.085, 18), null, M([sx * 0.175, 0.028, 0.0], [-0.15, -sx * 0.25, 0])]);
      for (let k = 0; k < 5; k++) {
        const a = (k - 2) * 0.3 - sx * 0.35, x = sx * 0.19 + Math.sin(a) * 0.05, z = 0.05 + Math.cos(a) * 0.05;
        pielFija.push([elip(0.006, 0.005, 0.03, 10), null, M([x, 0.006, z], [0, a, 0])]);
        panzaFija.push([new THREE.SphereGeometry(0.007, 10, 8), null, M([sx * 0.19 + Math.sin(a) * 0.078, 0.007, 0.05 + Math.cos(a) * 0.078])]);
      }
    });
    mesh(rana, TP.unir(pielFija), piel); mesh(rana, TP.unir(panzaFija), panza);
    mesh(cabeza, TP.unir(cabezaPiel), piel); mesh(cabeza, TP.unir(ojosFijos), ojoM); mesh(cabeza, TP.unir(oscuroFijo), oscuro, null, false);
    return { rana, cuerpo, cabeza, papada, lengua, labio, brillo, parpados, piel, mats: [piel, panza, labioM, lenguaM, ojoM] };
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
        const a0 = -0.015 - 0.04 * ga - 0.06 * borde * borde, u = Math.min(1, Math.max(0, (r - b - a0) / 0.045)), m = u * u * (3 - 2 * u);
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


  OJ.Bolirana = function (opt) {
    opt = Object.assign({ modo: 'ia', dif: 1, meta: 1000, demo: false }, opt);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.05, 60);
    const game = { scene, cam, exposure: 1.05, nombre: 'bolirana' };
    const nombres = opt.modo === 'ia' ? ['Tú', 'Máquina'] : ['Jugador 1', 'Jugador 2'];
    const esIA = t => opt.demo || (opt.modo === 'ia' && t === 1);
    const rnd = OJ.rnd, extra = [];
    const lam = o => new THREE.MeshLambertMaterial(o);      // mate y muy liviano: para lo que no brilla
    const brillan = [];      // materiales que reciben los reflejos del entorno
    const esmalte = o => { const m = std(Object.assign({ roughness: 0.4, metalness: 0, envMapIntensity: 0.5 }, o)); brillan.push(m); return m; };      // pintura de esmalte sobre madera
    const azar = q => () => (q = q * 16807 % 2147483647) / 2147483647;      // azar propio para los detalles (no cambia la semilla de lo demás)
    /* Tabla pintada: vetas finas, brillo de brocha, sombra hacia abajo y pintura gastada en los bordes */
    const tablaPintada = (base, sem) => (g, w, h) => {
      const r = azar(sem); g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 420; k++) { const y = r() * h; g.strokeStyle = (k % 3 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + (.02 + r() * .07).toFixed(3) + ')'; g.lineWidth = .8 + r() * 2.2; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (r() - .5) * 16, w * .7, y + (r() - .5) * 16, w, y + (r() - .5) * 8); g.stroke(); }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.1)'); gr.addColorStop(.25, 'rgba(255,255,255,0)'); gr.addColorStop(.65, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 70; k++) { g.fillStyle = 'rgba(60,35,15,' + (.12 + r() * .25).toFixed(2) + ')'; g.beginPath(); g.ellipse(r() * w, r() < .5 ? r() * 10 : h - r() * 10, 5 + r() * 24, 1.5 + r() * 4, 0, 0, 6.3); g.fill(); }
    };
    OJ.semilla(23);

    /* ---------------- la tienda ---------------- */
    scene.background = new THREE.Color(0x1a1009);
    scene.fog = new THREE.Fog(0x1a1009, 9, 22);
    OJ.entorno(scene, '#4a3522', '#140d08', [{ p: [0, 7, 2], w: 6, h: 3, c: 0xfff0d0, f: 4 }, { p: [-6, 3, 5], w: 3, h: 3, c: 0xffd9a0, f: 2 }, { p: [6, 2, -3], w: 2, h: 4, c: 0xa0c8ff, f: 1.2 }]);
    const pisoG = new THREE.PlaneGeometry(14, 14, 28, 28);
    { const pp = pisoG.attributes.position, c = new Float32Array(pp.count * 3); for (let i = 0; i < pp.count; i++) { const k = OJ.clamp(1.12 - Math.hypot(pp.getX(i), pp.getY(i) - 1) * 0.13, 0.4, 1.08); c[i * 3] = k; c[i * 3 + 1] = k * .97; c[i * 3 + 2] = k * .92; } pisoG.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    const pisoM = std({ vertexColors: true, roughness: 0.6, metalness: 0, map: tex(512, 512, (g, w, h) => {
      const r = azar(3), s = w / 4;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const osc = (x + y) % 2; g.fillStyle = osc ? '#a8432c' : '#e9dcc0'; g.fillRect(x * s, y * s, s, s);
        for (let k = 0; k < 9; k++) { const cx = x * s + r() * s, cy = y * s + r() * s, q = 14 + r() * 40, gr = g.createRadialGradient(cx, cy, 0, cx, cy, q); gr.addColorStop(0, osc ? 'rgba(205,110,80,.22)' : 'rgba(255,250,235,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.beginPath(); g.rect(x * s, y * s, s, s); g.clip(); g.fillStyle = gr; g.fillRect(cx - q, cy - q, 2 * q, 2 * q); g.restore(); }
        g.strokeStyle = osc ? 'rgba(70,22,10,.3)' : 'rgba(150,125,90,.3)'; g.lineWidth = 2; g.strokeRect(x * s + 9, y * s + 9, s - 18, s - 18);
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x * s + 3, y * s + 3, s - 6, 2); g.fillRect(x * s + 3, y * s + 3, 2, s - 6);
      }
      g.strokeStyle = 'rgba(52,34,22,.75)'; g.lineWidth = 5; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, h); g.moveTo(0, k * s); g.lineTo(w, k * s); g.stroke(); }
      for (let k = 0; k < 2600; k++) { g.fillStyle = 'rgba(30,15,5,' + (r() * .09).toFixed(3) + ')'; g.fillRect(r() * w, r() * h, 2 + r() * 8, 1 + r() * 2); }
      for (let k = 0; k < 10; k++) { let x = r() * w, y = r() * h; g.strokeStyle = 'rgba(40,22,12,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (r() - .5) * 40; y += (r() - .5) * 40; g.lineTo(x, y); } g.stroke(); }
    }, 10, 10) });
    const piso = mesh(scene, pisoG, pisoM, V(0, 0, 1), false);
    piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true;
    /* piso de verdad: baldosa gastada (foto con relieve y juntas) */
    fotoReal(pisoM, ['worn_tile_floor', 'terracotta_floor_tiles'], { rx: 7, color: new THREE.Color(1.1, 1.0, 0.92), roughness: 0.85, normalScale: 1.2 }, extra);
    // pared pintada: verde abajo, crema arriba y la franja tricolor
    const paredT = tex(1024, 360, (g, w, h) => {
      g.fillStyle = '#efe2c2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f6e45'; g.fillRect(0, h * .55, w, h * .45);
      g.fillStyle = '#fcd116'; g.fillRect(0, h * .5, w, h * .025); g.fillStyle = '#003893'; g.fillRect(0, h * .525, w, h * .0125); g.fillStyle = '#ce1126'; g.fillRect(0, h * .5375, w, h * .0125);
      g.fillStyle = '#123f28'; g.fillRect(0, h * .95, w, h * .05);
      for (let k = 0; k < 3000; k++) { g.fillStyle = 'rgba(60,40,20,' + (rnd() * .06).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
      const r = azar(5);
      for (let x = 0; x < w; x += 17) { g.fillStyle = 'rgba(6,34,20,.38)'; g.fillRect(x, h * .555, 1.6, h * .395); g.fillStyle = 'rgba(150,215,170,.13)'; g.fillRect(x + 1.6, h * .555, 1.2, h * .395); }      // tablilla
      const y0 = h * .6; g.fillStyle = '#f2c230'; for (let x = 0; x < w; x += 22) { g.beginPath(); g.moveTo(x + 11, y0 - 7); g.lineTo(x + 19, y0); g.lineTo(x + 11, y0 + 7); g.lineTo(x + 3, y0); g.closePath(); g.fill(); }      // greca
      g.fillStyle = 'rgba(242,194,48,.75)'; g.fillRect(0, y0 - 13, w, 2); g.fillRect(0, y0 + 11, w, 2);
      for (let k = 0; k < 46; k++) { const x = r() * w, y = h * (.56 + r() * .4), q = 16 + r() * 50, gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, k % 2 ? 'rgba(6,32,20,.24)' : 'rgba(130,200,160,.1)'); gr.addColorStop(1, 'rgba(6,32,20,0)'); g.fillStyle = gr; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
      for (let k = 0; k < 18; k++) { const x = r() * w, y = r() * h * .46, q = 20 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, 'rgba(125,95,55,.13)'); gr.addColorStop(1, 'rgba(125,95,55,0)'); g.fillStyle = gr; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
      const ab = g.createLinearGradient(0, h * .8, 0, h); ab.addColorStop(0, 'rgba(10,6,2,0)'); ab.addColorStop(1, 'rgba(10,6,2,.45)'); g.fillStyle = ab; g.fillRect(0, h * .8, w, h * .2);
      const ar = g.createLinearGradient(0, 0, 0, h * .3); ar.addColorStop(0, 'rgba(30,18,8,.4)'); ar.addColorStop(1, 'rgba(30,18,8,0)'); g.fillStyle = ar; g.fillRect(0, 0, w, h * .3);
    });
    const paredPint = mesh(scene, new THREE.PlaneGeometry(12, 4.2, 12, 4), lam({ map: paredT }), V(0, 2.1, -2.2), false); paredPint.receiveShadow = true;
    const ladoM = std({ color: 0xd9caa6, roughness: 0.95, metalness: 0 }), zocM = std({ roughness: 0.95, metalness: 0 });
    [-6, 6].forEach(x => { const m = mesh(scene, paredLadrillo(8, 0, 4.2), ladoM, V(x * 0.62, 2.1, 1.5), false); m.rotation.y = -Math.sign(x) * Math.PI / 2; m.receiveShadow = true; });
    /* ladrillo tolete a la vista y a escala (hiladas de 7,5 cm) arriba y en los lados; el zócalo es el mismo ladrillo pintado de verde */
    const LAD = ladrillo(5), LADP = ladrillo(9, '#2a8a5e'); extra.push(LAD.map, LAD.normalMap, LADP.map, LADP.normalMap);
    Object.assign(ladoM, { map: LAD.map, normalMap: LAD.normalMap, roughness: 0.93 }); ladoM.color.set(0xffffff); ladoM.normalScale.set(1.3, 1.3);
    Object.assign(zocM, { map: LADP.map, normalMap: LADP.normalMap, roughness: 0.5 });
    [ladoM, zocM].forEach(m => { m.needsUpdate = true; });
    {
      const ZOC = 1.89, PH = 4.2, PW = 12;
      scene.remove(paredPint); paredPint.geometry.dispose(); paredPint.material.dispose(); paredT.dispose();
      mesh(scene, paredLadrillo(PW, ZOC, PH), ladoM, V(0, (ZOC + PH) / 2, -2.2), false).receiveShadow = true;
      mesh(scene, paredLadrillo(PW, 0, ZOC), zocM, V(0, ZOC / 2, -2.2), false).receiveShadow = true;
      const encimaT = tex(1024, 360, (g, w, h) => {
        const r = azar(5);
        g.fillStyle = '#fcd116'; g.fillRect(0, h * .5, w, h * .025); g.fillStyle = '#003893'; g.fillRect(0, h * .525, w, h * .0125); g.fillStyle = '#ce1126'; g.fillRect(0, h * .5375, w, h * .0125);
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, h * .55, w, 1.5);
        g.fillStyle = 'rgba(10,40,25,.85)'; g.fillRect(0, h * .95, w, h * .05);
        const y0 = h * .6; g.fillStyle = '#f2c230'; for (let x = 0; x < w; x += 22) { g.beginPath(); g.moveTo(x + 11, y0 - 7); g.lineTo(x + 19, y0); g.lineTo(x + 11, y0 + 7); g.lineTo(x + 3, y0); g.closePath(); g.fill(); }
        g.fillStyle = 'rgba(242,194,48,.75)'; g.fillRect(0, y0 - 13, w, 2); g.fillRect(0, y0 + 11, w, 2);
        for (let k = 0; k < 18; k++) { const x = r() * w, y = r() * h * .46, q = 20 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, 'rgba(110,80,40,.14)'); gr.addColorStop(1, 'rgba(110,80,40,0)'); g.fillStyle = gr; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
        const ab = g.createLinearGradient(0, h * .8, 0, h); ab.addColorStop(0, 'rgba(10,6,2,0)'); ab.addColorStop(1, 'rgba(10,6,2,.5)'); g.fillStyle = ab; g.fillRect(0, h * .8, w, h * .2);
        const ar = g.createLinearGradient(0, 0, 0, h * .35); ar.addColorStop(0, 'rgba(20,12,5,.6)'); ar.addColorStop(1, 'rgba(20,12,5,0)'); g.fillStyle = ar; g.fillRect(0, 0, w, h * .35);
        const la = g.createLinearGradient(0, 0, w, 0); la.addColorStop(0, 'rgba(15,9,4,.6)'); la.addColorStop(.3, 'rgba(15,9,4,0)'); la.addColorStop(.7, 'rgba(15,9,4,0)'); la.addColorStop(1, 'rgba(15,9,4,.6)'); g.fillStyle = la; g.fillRect(0, 0, w, h);
      });
      mesh(scene, new THREE.PlaneGeometry(PW, PH), lam({ map: encimaT, transparent: true, depthWrite: false }), V(0, PH / 2, -2.198), false);
    }
    // letrero luminoso y guirnalda
    const letrero = mesh(scene, new THREE.PlaneGeometry(2.6, 0.61), new THREE.MeshBasicMaterial({ toneMapped: false, map: OJ.signTex('BOLIRANA', '#1b1030', '#ffd34d', '#ffe27a', '800 160px "Baloo 2", sans-serif') }), V(0, 2.75, -2.18), false);
    sprite(scene, 0xffc84a, V(0, 2.75, -2.1), 2.4, 0.22, true);
    OJ.guirnalda(scene, 3.45, -3.6, 3.6, -2.0, 0.4);
    // canastas de gaseosa apiladas y una banca
    [[-1.55, 0, -1.75, '#b3201b', 0.1, 3], [-1.55, 0.3, -1.75, '#e0a000', -0.08, 5], [-1.02, 0, -1.8, '#e0a000', 0.2, 7], [1.5, 0, -1.7, '#1746a8', -0.12, 9], [1.48, 0.3, -1.72, '#b3201b', 0.06, 11]].forEach(c => {
      const k = canastaGaseosa(c[3], c[5]); k.position.set(c[0], c[1], c[2]); k.rotation.y = c[4]; scene.add(k);
    });
    const banca = std({ color: 0x7a4b2a, roughness: 0.8, metalness: 0 });
    mesh(scene, new THREE.BoxGeometry(1.6, 0.06, 0.36), banca, V(2.4, 0.45, -0.6));
    [-0.7, 0.7].forEach(x => mesh(scene, new THREE.BoxGeometry(0.06, 0.45, 0.3), banca, V(2.4 + x, 0.22, -0.6)));

    /* ---------------- luz: el bombillo colgado sobre la mesa ---------------- */
    // Sin sombras calculadas: en el celular eran lo más pesado (cada punto de la mesa se miraba 17 veces). La bola y la rana
    // llevan su propia sombra suave, que se ve igual de bien y no cuesta nada.
    // Bombillo de verdad: una sola luz cálida que cae en cono sobre la mesa, con sombras suaves; el resto de la tienda queda en penumbra.
    scene.add(new THREE.HemisphereLight(0xffe6c4, 0x2a1a0e, 0.42));
    const foco = new THREE.SpotLight(0xffc890, 3.0, 8, 0.86, 0.75, 1.3); foco.position.set(0, 2.45, 0.1); foco.target.position.set(0, MESA_Y, -0.05);
    foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); foco.shadow.camera.near = 0.6; foco.shadow.camera.far = 4; foco.shadow.bias = -0.0012; foco.shadow.normalBias = 0.004; foco.shadow.radius = 3.5;
    scene.add(foco, foco.target);
    const relleno = new THREE.DirectionalLight(0xffd8a8, 0.3); relleno.position.set(-2, 3, 5); scene.add(relleno);
    mesh(scene, new THREE.CylinderGeometry(0.06, 0.32, 0.24, 28, 1, true), lam({ color: 0x1f6e45, side: THREE.DoubleSide }), V(0, 2.55, 0.1), false);
    mesh(scene, new THREE.CylinderGeometry(0.008, 0.008, 1.0, 6), lam({ color: 0x222222 }), V(0, 3.15, 0.1), false);
    mesh(scene, new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff3d0, toneMapped: false }), V(0, 2.46, 0.1), false);
    sprite(scene, 0xffd890, V(0, 2.44, 0.1), 0.9, 0.55, true);

    /* ---------------- la mesa ---------------- */
    const MESA_C = (OJ.prog && OJ.prog.estilo('bolirana.mesa').color) || '#b8231f';      // color de la mesa (tienda)
    const rojo = esmalte({ map: tex(512, 512, (g, w, h) => {
      tablaPintada(MESA_C, 3)(g, w, h);
      for (let k = 0; k < 4000; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.05)'; g.fillRect(rnd() * w, rnd() * h, 3, 1); }
    }) });
    const amarillo = esmalte({ map: tex(256, 256, tablaPintada('#f2b705', 4)) }), madera = std({ color: 0x5a3820, roughness: 0.75, metalness: 0 });
    const pintados = [rojo, amarillo];
    /* madera de verdad: la base y la banca son tabla gastada (foto); lo pintado recibe el relieve y la aspereza de tablas pintadas de verdad */
    fotoReal([madera, banca], ['wood_table_worn', 'wood_table_001', 'dark_wooden_planks', 'weathered_planks'], { rx: 1.5, color: [new THREE.Color(0.7, 0.54, 0.42), new THREE.Color(0.95, 0.74, 0.56)], roughness: 0.9, normalScale: 1.1 }, extra);
    const ALTO = MESA_Y - 0.02;
    mesh(scene, new THREE.BoxGeometry(2 * MX + 0.12, ALTO - 0.08, 2 * MZ + 0.12), rojo, V(0, 0.08 + (ALTO - 0.08) / 2, 0));
    mesh(scene, new THREE.BoxGeometry(2 * MX + 0.16, 0.08, 2 * MZ + 0.16), madera, V(0, 0.04, 0));
    const frenteM = esmalte({ map: tex(640, 420, (g, w, h) => {
      tablaPintada(MESA_C, 6)(g, w, h); g.strokeStyle = '#f2b705'; g.lineWidth = 14; g.strokeRect(18, 18, w - 36, h - 36); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 3; g.strokeRect(33, 33, w - 66, h - 66);
      g.font = '800 92px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(40,8,4,.7)'; g.lineWidth = 14; g.strokeText('BOLIRANA', w / 2 + 3, h * .42 + 5);
      g.fillStyle = '#f2b705'; g.fillText('BOLIRANA', w / 2, h * .42);
      g.font = '800 40px "Baloo 2", sans-serif'; g.fillStyle = '#fff3c4'; g.fillText('★ LA RANA 100 ★', w / 2, h * .7);
    }) }); pintados.push(frenteM);
    mesh(scene, new THREE.PlaneGeometry(2 * MX + 0.12, ALTO - 0.16), frenteM, V(0, 0.08 + (ALTO - 0.08) / 2, MZ + 0.061), false);
    /* la pintura de verdad: esmalte sobre tablas (foto), pelado en los cantos, con la veta y las juntas en relieve */
    const MAD = [0.72, 0.52, 0.36];
    rojo.roughness = amarillo.roughness = frenteM.roughness = 0.55;
    gastar(rojo.map, rojo, { w: 1.12, h: 0.7, tile: 0.8, gasto: 0.35, bordes: 0.05, madera: MAD }, extra);
    gastar(amarillo.map, amarillo, { w: 1.5, h: 0.12, tile: 0.8, gasto: 0.55, bordes: 0.14, madera: MAD }, extra);
    gastar(frenteM.map, frenteM, { w: 1.12, h: 0.62, tile: 0.8, gasto: 0.3, bordes: 0.05, madera: MAD }, extra);
    [-1, 1].forEach(sx => mesh(scene, OJ.cajaRedonda(0.06, 0.1, 2 * MZ + 0.12, 0.018, 3), amarillo, V(sx * (MX + 0.03), MESA_Y + 0.04, 0)));
    mesh(scene, OJ.cajaRedonda(2 * MX + 0.12, 0.05, 0.06, 0.014, 3), amarillo, V(0, MESA_Y - 0.005, MZ + 0.03));
    mesh(scene, OJ.cajaRedonda(2 * MX + 0.12, 0.5, 0.05, 0.012, 3), rojo, V(0, MESA_Y + 0.23, -MZ - 0.025));
    mesh(scene, new THREE.PlaneGeometry(2 * MX - 0.04, 0.16), lam({ map: tex(640, 110, (g, w, h) => {
      g.fillStyle = '#f2b705'; g.fillRect(0, 0, w, h); g.fillStyle = MESA_C; let px = 70;
      do { g.font = '800 ' + px + 'px "Baloo 2", sans-serif'; px -= 4; } while (g.measureText('RANA 100 · MOLINO 50').width > w - 50);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RANA 100 · MOLINO 50', w / 2, h / 2 + 4);
    }) }), V(0, MESA_Y + 0.39, -MZ + 0.001), false);
    // la lata con los huecos y los puntos pintados
    const lataT = tex(700, 1008, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#9aa3ab'); gr.addColorStop(.5, '#c8cfd5'); gr.addColorStop(1, '#8c959d'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 2200; k++) { g.fillStyle = 'rgba(255,255,255,' + (rnd() * .08).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 1, 20 + rnd() * 60); }
      for (let k = 0; k < 500; k++) { g.fillStyle = 'rgba(60,40,20,' + (rnd() * .12).toFixed(3) + ')'; g.beginPath(); g.arc(rnd() * w, rnd() * h, rnd() * 3 + .5, 0, 6.3); g.fill(); }
      { const r = azar(11);
        for (let k = 0; k < 1700; k++) { g.fillStyle = 'rgba(' + (k % 2 ? '255,255,255,' : '40,50,60,') + (r() * .075).toFixed(3) + ')'; g.fillRect(r() * w, r() * h, 30 + r() * 150, 1); }
        for (let k = 0; k < 110; k++) { const x = r() * w, y = r() * h, a = r() * 6.3, l = 16 + r() * 80; g.strokeStyle = 'rgba(255,255,255,' + (.08 + r() * .16).toFixed(2) + ')'; g.lineWidth = .8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
        const ao = (x0, y0, x1, y1) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(18,22,28,.5)'); q.addColorStop(1, 'rgba(18,22,28,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); };
        ao(0, 0, 56, 0); ao(w, 0, w - 56, 0); ao(0, 0, 0, 80); ao(0, h, 0, h - 36); }
      g.strokeStyle = MESA_C; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20);
      const px = x => (x + MX) / (2 * MX) * w, pz = z => (z + MZ) / (2 * MZ) * h, k = w / (2 * MX);
      const hueco = (x, z, r) => { const c = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), r * k); c.addColorStop(0, '#050505'); c.addColorStop(.7, '#151515'); c.addColorStop(.86, '#3a3a3a'); c.addColorStop(1, 'rgba(60,60,60,0)'); g.fillStyle = c; g.beginPath(); g.arc(px(x), pz(z), r * k, 0, 6.3); g.fill(); };
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 45px "Baloo 2", sans-serif';
      HUECOS.forEach(hh => {
        hueco(hh[0], hh[1], HR + 0.004);
        const col = hh[2] >= 40 ? '#d0202f' : hh[2] >= 20 ? '#1e56c9' : '#2a2a2a';
        g.fillStyle = 'rgba(18,22,28,.35)'; g.beginPath(); g.ellipse(px(hh[0]), pz(hh[1]) + 70, 35, 25, 0, 0, 6.3); g.fill();
        g.fillStyle = '#fbfaf2'; g.beginPath(); g.ellipse(px(hh[0]), pz(hh[1]) + 67, 34, 24, 0, 0, 6.3); g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.stroke();
        g.fillStyle = col; g.fillText(String(hh[2]), px(hh[0]), pz(hh[1]) + 70);
      });
      PUENTES.forEach(pp => { hueco(pp[0], pp[1] - 0.04, 0.05); g.fillStyle = '#d0202f'; g.fillText('30', px(pp[0]), pz(pp[1]) + 50); });
      const mc = g.createRadialGradient(px(MOL.x), pz(MOL.z), 0, px(MOL.x), pz(MOL.z), MOL.r * k);
      mc.addColorStop(0, '#1a1a1a'); mc.addColorStop(.35, '#555'); mc.addColorStop(1, '#8a8f94'); g.fillStyle = mc; g.beginPath(); g.arc(px(MOL.x), pz(MOL.z), MOL.r * k, 0, 6.3); g.fill();
      g.fillStyle = '#d0202f'; g.fillText('50', px(MOL.x), pz(MOL.z) + MOL.r * k + 32);
    });
    /* metal de verdad: mapa de aspereza con zonas pulidas por el roce de las bolas, zonas opacas, rayones y picaduras (verde = aspereza, azul = metal) */
    const metalT = tex(512, 512, (g, w, h) => {
      const r = azar(41); g.fillStyle = 'rgb(0,118,255)'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 90; k++) { const x = r() * w, y = r() * h, q = 20 + r() * 80, v = r() < .5 ? 60 + r() * 40 : 150 + r() * 70, gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, 'rgba(0,' + (v | 0) + ',255,.5)'); gr.addColorStop(1, 'rgba(0,' + (v | 0) + ',255,0)'); g.fillStyle = gr; [-w, 0, w].forEach(ox => [-h, 0, h].forEach(oy => g.fillRect(x - q + ox, y - q + oy, 2 * q, 2 * q))); }
      for (let k = 0; k < 500; k++) { const x = r() * w, y = r() * h, a = r() * 6.283, l = 8 + r() * 60; g.strokeStyle = 'rgba(0,' + (r() < .6 ? 215 : 45) + ',255,' + (.15 + r() * .35).toFixed(2) + ')'; g.lineWidth = .6 + r() * .9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      for (let k = 0; k < 900; k++) { g.fillStyle = 'rgba(0,' + (190 + r() * 60 | 0) + ',' + (160 + r() * 60 | 0) + ',' + (.2 + r() * .4).toFixed(2) + ')'; g.beginPath(); g.arc(r() * w, r() * h, .6 + r() * 1.8, 0, 6.283); g.fill(); }
    }, 2, 2);
    metalT.encoding = THREE.LinearEncoding; extra.push(metalT);
    const metalReal = (m, k) => { m.roughnessMap = metalT; m.metalnessMap = metalT; m.roughness = Math.min(1, m.roughness * (k || 2.1)); m.metalness = 1; return m; };
    const lataM = std({ map: lataT, metalness: .62, roughness: .34, envMapIntensity: 1.15 }); lataM.roughnessMap = metalT; lataM.roughness = 0.8;
    /* la lámina de verdad: galvanizada y llena de golpecitos de tanta bola, con las rayas del uso; el relieve se arma aquí (abolladuras
       suaves, rayones y el borde de la pintura de los números) y el brillo se baja para que no se vea blanca bajo el bombillo */
    {
      const W = 512, H = 736, alt = new Float32Array(W * H), r = azar(29), lc = document.createElement('canvas'); lc.width = W; lc.height = H;
      const g = lc.getContext('2d'); g.drawImage(lataT.image, 0, 0, W, H); let P = null; try { P = g.getImageData(0, 0, W, H).data; } catch (e) { P = null; }
      for (let k = 0; k < 420; k++) {      // abolladuras: hoyitos redondos de distintos tamaños, más hacia la rana y el molino
        const cx = r() * W, cy = r() < 0.5 ? r() * H * 0.6 : r() * H, rad = 3 + r() * 14, prof = 0.25 + r() * 0.6;
        for (let y = Math.max(0, cy - rad | 0); y < Math.min(H, cy + rad); y++) for (let x = Math.max(0, cx - rad | 0); x < Math.min(W, cx + rad); x++) { const d = Math.hypot(x - cx, y - cy) / rad; if (d < 1) alt[y * W + x] -= prof * (1 + Math.cos(d * Math.PI)) / 2; }
      }
      for (let k = 0; k < 900; k++) { const x0 = r() * W, y0 = r() * H, a = r() * 6.28, l = 10 + r() * 70, dx = Math.cos(a), dy = Math.sin(a), p = 0.15 + r() * 0.3; for (let t = 0; t < l; t++) { const x = x0 + dx * t | 0, y = y0 + dy * t | 0; if (x >= 0 && y >= 0 && x < W && y < H) alt[y * W + x] -= p; } }      // rayones
      if (P) for (let i = 0, k = 0; i < W * H; i++, k += 4) { const sat = Math.max(P[k], P[k + 1], P[k + 2]) - Math.min(P[k], P[k + 1], P[k + 2]); if (sat > 60 || P[k] > 240) alt[i] += 0.5; }      // la pintura de los números queda un pelito más alta
      const nl = normalDe(alt, W, H, 0.9); nl.wrapS = nl.wrapT = THREE.ClampToEdgeWrapping; extra.push(nl);
      lataM.normalMap = nl; lataM.normalScale.set(1, 1); lataM.color.setRGB(0.66, 0.65, 0.62); lataM.envMapIntensity = 0.8; lataM.needsUpdate = true;
    }
    const lata = mesh(scene, new THREE.PlaneGeometry(2 * MX, 2 * MZ), lataM, V(0, MESA_Y, 0), false);
    lata.rotation.x = -Math.PI / 2; lata.receiveShadow = true;
    const bronce = metalReal(std({ color: 0xc9973c, metalness: 1, roughness: .3 }), 1.9);
    const aroG = new THREE.TorusGeometry(HR + 0.002, 0.005, 8, 32);
    mesh(scene, OJ.Tejo.piezas.unir(HUECOS.map(hh => [aroG.clone(), null, OJ.Tejo.piezas.M([hh[0], MESA_Y + 0.002, hh[1]], [-Math.PI / 2, 0, 0])])), bronce, null, false);      // los 21 aros en una sola malla
    const arcoG = new THREE.TorusGeometry(0.055, 0.009, 10, 26, Math.PI);
    PUENTES.forEach(pp => { mesh(scene, arcoG, bronce, V(pp[0], MESA_Y, pp[1])); mesh(scene, new THREE.CylinderGeometry(0.012, 0.012, 0.01, 12), bronce, V(pp[0], MESA_Y + 0.064, pp[1]), false); });
    const molino = new THREE.Group(); molino.position.set(MOL.x, MESA_Y + 0.004, MOL.z); scene.add(molino);
    mesh(molino, new THREE.TorusGeometry(MOL.r, 0.007, 8, 48), bronce, null, false).rotation.x = -Math.PI / 2;
    for (let k = 0; k < 4; k++) { const a = mesh(molino, new THREE.BoxGeometry(MOL.r - 0.045, 0.012, 0.01), bronce, V(Math.cos(k * Math.PI / 2) * (MOL.r + 0.045) / 2, 0.006, Math.sin(k * Math.PI / 2) * (MOL.r + 0.045) / 2)); a.rotation.y = -k * Math.PI / 2; }
    mesh(molino, new THREE.TorusGeometry(0.045, 0.006, 8, 28), bronce, null, false).rotation.x = -Math.PI / 2;

    /* ---------------- la rana ---------------- */
    const ranaG = new THREE.Group(); ranaG.position.set(0, MESA_Y, -0.5); scene.add(ranaG);
    const RN = hacerRana(ranaG, OJ.prog ? OJ.prog.estilo('bolirana.rana').id : 'verde');      // diseño de la tienda

    /* ---------------- hueco de la suerte (brilla y vale x3) ---------------- */
    const suerteAro = mesh(scene, new THREE.RingGeometry(HR + 0.004, HR + 0.02, 40), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: .9, depthWrite: false, toneMapped: false }), V(0, MESA_Y + 0.005, 0), false);
    suerteAro.rotation.x = -Math.PI / 2;
    const suerteLuz = sprite(scene, 0xffc93a, V(0, MESA_Y + 0.03, 0), 0.32, 0.7, true);
    const x3 = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: tex(256, 128, (g, w, h) => {
      g.font = '800 92px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 12; g.strokeStyle = '#3a2000'; g.strokeText('x3', w / 2, h / 2 + 6); g.fillStyle = '#ffd34d'; g.fillText('x3', w / 2, h / 2 + 6);
    }) }));
    x3.scale.set(0.14, 0.07, 1); scene.add(x3);

    /* ---------------- bolas, guía y efectos ---------------- */
    const bolaG = new THREE.SphereGeometry(BR, 32, 24);
    const bolaSk = OJ.prog && OJ.prog.estilo('bolirana.bola');
    const bolaM = std({ color: (bolaSk && bolaSk.color) || 0xf4f6f8, metalness: .92, roughness: .5, roughnessMap: metalT, envMapIntensity: 1.7 }), oroM = std({ color: 0xffc83a, metalness: 1, roughness: .2, emissive: 0x3a2400 });
    const bola = mesh(scene, bolaG, bolaM, P0.clone()), manoP = V(), rayo = V(), desde = V();
    const fuego = []; for (let i = 0; i < 10; i++) fuego.push(sprite(scene, i < 3 ? 0xffe080 : 0xff6a1e, V(0, -5, 0), 0.09 - i * 0.005, 0, true));
    const histo = [];
    const NG = 26, guiaG = new THREE.SphereGeometry(0.014, 8, 8);
    const guia = []; for (let i = 0; i < NG; i++) { const m = mesh(scene, guiaG, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, toneMapped: false }), null, false); m.visible = false; guia.push(m); }
    const aroCae = mesh(scene, new THREE.RingGeometry(0.03, 0.042, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), V(0, MESA_Y + 0.004, 0), false);
    aroCae.rotation.x = -Math.PI / 2;
    const aroHit = mesh(scene, new THREE.RingGeometry(0.05, 0.07, 36), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), V(0, MESA_Y + 0.006, 0), false);
    aroHit.rotation.x = -Math.PI / 2;
    const chispas = new OJ.Chispas(scene, 120, 0xffd34d, 0.05), verdes = new OJ.Chispas(scene, 120, 0x8dff5a, 0.06), rojas = new OJ.Chispas(scene, 60, 0xff4a5a, 0.05);
    let hitV = 0, flashV = 0, saltoRana = 0, sacude = 0, croaV = 0, shake = 0, lentoT = 0, focoT = 0, parpadeo = 3, pielFlash = false;
    const pielBase = RN.piel.emissiveIntensity;
    /* Sombras suaves de la bola y de la rana sobre la lata (en vez de sombras calculadas) */
    const blobT = tex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.55, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const blobG = new THREE.PlaneGeometry(1, 1); blobG.rotateX(-Math.PI / 2);
    const blobM = o => new THREE.MeshBasicMaterial(Object.assign({ map: blobT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, o));
    const sombraBola = mesh(scene, blobG, blobM({}), V(0, MESA_Y + 0.002, 0), false); sombraBola.visible = false;
    const sombraRana = mesh(scene, blobG, blobM({ opacity: 0.85 }), V(0, MESA_Y + 0.002, -0.53), false);
    mesh(scene, blobG, blobM({ opacity: 0.95 }), V(0, 0.004, 0.03), false).scale.set(2 * MX + 1.0, 1, 2 * MZ + 1.0);      // la mesa asentada en el piso
    { const conoT = tex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,232,180,.85)'); gr.addColorStop(.3, 'rgba(255,226,170,.28)'); gr.addColorStop(1, 'rgba(255,226,170,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      mesh(scene, new THREE.CylinderGeometry(0.07, 0.95, 1.7, 28, 1, true), new THREE.MeshBasicMaterial({ map: conoT, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), V(0, 2.45 - 0.85, 0.1), false); }
    const estrellaT = tex(128, 128, (g, w) => { g.translate(w / 2, w / 2); for (let k = 0; k < 8; k++) { g.rotate(6.283 / 8); const l = w / 2 * (k % 2 ? .55 : 1), gr = g.createLinearGradient(0, 0, l, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,236,160,.7)'); gr.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -6); g.lineTo(l, 0); g.lineTo(0, 6); g.fill(); } });
    const estrella = new THREE.Sprite(new THREE.SpriteMaterial({ map: estrellaT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); estrella.visible = false; scene.add(estrella);

    /* Croac sintetizado: pulsos graves con un filtro que le da la voz de rana */
    function croac(fuerte) {
      croaV = 1;
      const a = OJ.audio(); if (!a || opt.demo) return;
      for (let k = 0; k < (fuerte ? 3 : 2); k++) {
        const t = a.currentTime + k * 0.17, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(fuerte ? 150 : 175, t); o.frequency.exponentialRampToValueAtTime(fuerte ? 95 : 120, t + 0.14);
        lfo.frequency.value = 38; lg.gain.value = 0.5; lfo.connect(lg); lg.connect(g.gain);
        f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 2.2;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(fuerte ? 0.55 : 0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
        o.connect(f); f.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.17); lfo.start(t); lfo.stop(t + 0.17);
      }
    }

    /* ---------------- gente de la tienda (OJ.Gente) ----------------
       Vecinos mirando junto a la pared: levantan la mano cuando la bola entra en la rana y bailan cuando alguien gana. En celulares de
       gama baja van menos y sin sombra; si los modelos no cargan, la tienda queda igual. */
    const DEF_G = [
      { m: 'joe', x: -0.86, z: -1.3, ry: 0.45, alto: 1.76 },
      { m: 'leonard', x: 0.9, z: -1.38, ry: -0.45, alto: 1.76, vel: 0.92 },
      { m: 'david', x: -1.22, z: -0.55, ry: 1.0, alto: 1.6 }
    ];
    const gente = GENTE_TIENDA && !opt.demo && OJ.Tejo && OJ.Tejo.foto && OJ.Tejo.foto.multitud && OJ.Gente
      ? OJ.Tejo.foto.multitud(scene, OJ.HD ? DEF_G : DEF_G.slice(0, 2).map(d => Object.assign({}, d, { sombra: false })), ['quieto', 'saludar', 'samba', 'hiphop', 'dance']) : null;
    let genteT = 0;
    game.gente = gente;

    /* ---------------- estado ---------------- */
    const st = { pts: [0, 0], turno: 0, ronda: 1, bola: 0, parcial: 0, aciertos: 0, racha: 0, suerte: 14, baila: false, fase: 'apunta', t: 0, fn: null, iaT: 0.65, cand: [], rapido: false,
      arr: false, sx: 0, sy: 0, px: 0, py: 0, camino: [], pot: 0, aim: 0, ef: 0, tt: 0, t0: 0, sim: null, vi: 0, evi: 0, fin: false, anim: null };
    game.st = st;
    let aprendido = OJ.store.get('bolirana.tiros2', 0);

    /* ---------------- marcador ---------------- */
    let hud = null; const R = {};
    const potRana = (S_RANA - S_MIN) / (S_MAX - S_MIN);
    if (!opt.demo) {
      hud = OJ.el('div', 'hud tejo-hud bol-hud', `
        <div class="tj-top">
          <div class="marc"><div class="marc-l" data-r="l"><i class="band"></i><b data-r="s0">0</b></div><div class="marc-c"><span>🐸</span><b>${opt.meta}</b></div><div class="marc-r" data-r="r"><b data-r="s1">0</b><i class="band"></i></div></div>
          <div class="marc-n"><button class="ic" data-a="pausa" aria-label="Menú">☰</button><span data-r="n0">${nombres[0]}</span><span class="marc-ronda" data-r="ronda"></span><span data-r="n1">${nombres[1]}</span><span class="tejos-rest bol-rest" data-r="rest"></span></div>
          <div class="turno tj-turno" data-r="turno"></div>
          <div class="bol-chips" data-r="chips"></div>
        </div>
        <div class="tuto oculto" data-r="tuto"><div class="tuto-mano">👆</div><div class="tuto-t"><b>1.</b> Pon el dedo sobre la bola<br><b>2.</b> Deslízala hacia la rana<br><b>3.</b> Suelta para lanzar<br><b>✦</b> Haz una curva y sale con efecto</div></div>
        <div class="hud-bot">
          <div class="lbl"><span>Fuerza</span><span data-r="efecto">Rana 100 · Molino 50 · Puentes 30</span></div>
          <div class="bar"><i data-r="bar"></i><em style="left:${(potRana * 100).toFixed(1)}%">rana</em></div>
          <div class="ayuda" data-r="ayuda"></div>
        </div>`);
      OJ.ui.appendChild(hud);
      hud.querySelectorAll('[data-r]').forEach(e => { R[e.dataset.r] = e; });
      hud.querySelector('[data-a="pausa"]').onclick = () => OJ.app.pausa(game);
    }
    const humano = () => st.fase === 'apunta' && !esIA(st.turno) && !st.fin;
    const cuenta = eq => !opt.demo && !!OJ.prog && !esIA(eq);
    const dorada = () => st.bola === POR_TURNO - 1, enFuego = () => st.racha >= 3;
    function pintar() {
      if (!hud) return;
      R.s0.textContent = st.pts[0]; R.s1.textContent = st.pts[1]; R.ronda.textContent = 'Ronda ' + st.ronda;
      R.l.classList.toggle('on', st.turno === 0 && !st.fin); R.r.classList.toggle('on', st.turno === 1 && !st.fin);
      const quedan = POR_TURNO - st.bola, quien = esIA(st.turno) ? 'Lanza la máquina' : (opt.modo === 'ia' ? 'Te toca lanzar' : 'Lanza ' + nombres[st.turno]);
      R.turno.textContent = st.fin ? '' : quien + (st.parcial ? ' · este turno +' + st.parcial : '');
      R.turno.style.background = EQ[st.turno].c;
      R.rest.style.color = st.turno ? '#ff8f98' : '#8fb8ff';
      R.rest.innerHTML = st.fin ? '' : Array.from({ length: POR_TURNO }, (_, i) => `<i class="${i < quedan ? 'q' : ''}${i === POR_TURNO - 1 && i < quedan ? ' oro' : ''}"></i>`).join('');
      const chips = [];
      if (!st.fin) {
        chips.push('<span class="oro">🍀 Hueco de la suerte x3</span>');
        if (st.baila) chips.push('<span class="baila">💃 Rana bailarina 150</span>');
        if (enFuego()) chips.push('<span class="fuego">🔥 Racha x2</span>');
        if (dorada()) chips.push('<span class="oro">🟡 Bola dorada x2</span>');
      }
      R.chips.innerHTML = chips.join('');
      R.ayuda.textContent = humano() ? 'Desliza la bola hacia la rana' : (esIA(st.turno) && !st.fin && opt.modo === 'ia') ? (st.rapido ? '⏩ Adelantando…' : 'Toca la pantalla para adelantar ⏩') : '';
      R.ayuda.classList.toggle('late', humano());
      R.tuto.classList.toggle('oculto', !(humano() && aprendido < 3));
    }
    function sumar(eq, n) {
      st.pts[eq] += n;
      if (hud) { const p = eq ? R.s1 : R.s0; p.classList.remove('sube'); void p.offsetWidth; p.classList.add('sube'); }
    }
    function ponerSuerte() {
      st.suerte = SUERTE_OK[Math.floor(Math.random() * SUERTE_OK.length)];
      const h = HUECOS[st.suerte];
      suerteAro.position.set(h[0], MESA_Y + 0.005, h[1]); suerteLuz.position.set(h[0], MESA_Y + 0.03, h[1]); x3.position.set(h[0], MESA_Y + 0.1, h[1]);
    }

    /* ---------------- flujo ---------------- */
    function espera(seg, fn) { st.fase = 'espera'; st.t = seg; st.fn = fn; }
    function tomarBola() {
      bola.visible = true; bola.scale.setScalar(1); bola.material = dorada() ? oroM : bolaM;
      st.fase = 'apunta'; st.arr = false; st.pot = 0; st.aim = 0; st.ef = 0; st.iaT = opt.demo ? 0.7 : 0.65; st.cand = []; if (hud) R.bar.style.width = '0%';
      pintar();
    }
    /* Valor de un resultado con los premios del momento */
    function valorDe(r, conFuego) {
      let v = r.tipo === 'rana' ? (st.baila ? 150 : 100) : r.val; const x = [];
      if (r.m && META.indexOf(r.m) === st.suerte && v) { v *= 3; x.push('suerte x3'); }
      if (dorada() && v) { v *= 2; x.push('dorada x2'); }
      if (conFuego && enFuego() && v) { v *= 2; x.push('racha x2'); }
      const base = r.tipo === 'rana' ? (st.baila ? 150 : 100) : r.val;
      return { v: Math.min(v, base * 4), x };                 // los premios juntos valen como máximo x4
    }
    function lanzar(phi, s, ef) {
      st.t0 = st.tt; desde.copy(bola.position);
      st.sim = simular(phi, s, true, false, ef, st.t0, st.baila); st.vi = 0; st.evi = 0; st.fase = 'vuelo'; histo.length = 0;
      guia.forEach(m => { m.visible = false; }); aroCae.material.opacity = 0;
      if (!opt.demo) { OJ.snd.silbido(); OJ.vib(15); }
      if (hud) { R.ayuda.textContent = ''; R.ayuda.classList.remove('late'); R.tuto.classList.add('oculto'); R.efecto.textContent = 'Rana ' + (st.baila ? 150 : 100) + ' · Molino 50 · Puentes 30'; }
    }
    /* La máquina prueba muchos tiros con la misma física y escoge uno según su nivel; después le tiembla el pulso */
    function candidatoIA(k) {          // un tiro de prueba, calculado para el momento en que va a lanzar
      const ef = Math.random() < 0.3 ? (Math.random() - .5) * 1.2 : 0;
      const phi = k < 8 ? OJ.gauss() * 0.01 - ef * 0.03 : (Math.random() - .5) * 0.3, s = k < 8 ? S_RANA + OJ.gauss() * 0.05 : 5.4 + Math.random() * 2.2;
      return { phi, s, ef, val: valorDe(simular(phi, s, false, false, ef, st.tt + Math.max(0, st.iaT), st.baila).res, false).v };
    }
    function lanzarIA() {
      const d = opt.demo ? 1 : opt.dif, cand = st.cand;
      while (cand.length < 32) cand.push(candidatoIA(cand.length));
      cand.sort((a, b) => b.val - a.val);
      const c = cand[Math.floor(Math.random() * Math.max(1, cand.length * IA_TOP[d]))];
      lanzar(c.phi + OJ.gauss() * IA_ANG[d], c.s + OJ.gauss() * IA_VEL[d], c.ef);
    }
    function sonar(e) {
      if (e.tipo === 'rana-golpe') { sacude = 1; croac(false); }
      if (opt.demo) return;
      if (e.tipo === 'cae') { OJ.snd.bola(e.f); OJ.snd.banda(e.f * 0.6); OJ.vib(12); }
      else if (e.tipo === 'tabla' || e.tipo === 'banda') OJ.snd.banda(e.f);
      else if (e.tipo === 'salto') OJ.snd.bola(e.f * 0.6);
      else if (e.tipo === 'rana-golpe') { OJ.snd.metal(); OJ.vib(20); }
    }
    /* La bola terminó su recorrido: cae al hueco, entra a la rana o se sale */
    function resolver() {
      const r = st.sim.res, eq = st.turno, val = valorDe(r, true), fuegoAntes = enFuego();
      const extraTxt = val.x.length ? ' · ' + val.x.join(' · ') : '';
      const fin = () => {
        if (val.v > 0) { sumar(eq, val.v); st.parcial += val.v; st.aciertos++; st.racha++; } else st.racha = 0;
        if (cuenta(eq) && val.v > 0) {               // misiones y logros
          OJ.prog.evento('bolirana.puntos', val.v);
          if (r.tipo === 'rana') OJ.prog.evento('bolirana.rana'); else if (r.tipo === 'molino') OJ.prog.evento('bolirana.molino');
        }
        st.bola++;
        if (!opt.demo && !fuegoAntes && enFuego() && st.bola < POR_TURNO) OJ.gran('¡En racha! 🔥', 'Cada bola que entre vale el doble', '#ff9a4a', 1500);
        pintar();
        if (st.pts[eq] >= opt.meta) return espera(1.1, () => terminar(eq));
        const ia = esIA(eq);
        if (st.bola >= POR_TURNO) return espera(r.tipo === 'rana' ? 1.5 : 0.9, finTurno);
        espera(r.tipo === 'rana' ? (ia ? 1.15 : 1.5) : val.v ? (ia ? 0.55 : 0.8) : (ia ? 0.4 : 0.6), tomarBola);
      };
      if (r.tipo === 'fuera') {
        st.anim = { tipo: 'fuera', t: 0, dur: 0.65, v: V(r.v[0], r.v[1], r.v[2]) };
        if (!opt.demo) {
          const casi = r.golpe;
          OJ.gran(casi ? '¡Uy, casi!' : r.por === 'corto' ? 'Corta' : r.por === 'largo' ? 'Se pasó' : r.por === 'salio' ? 'Se salió' : 'Por fuera',
            casi ? 'Le pegaste a la rana' : r.por === 'corto' ? 'Le faltó fuerza: desliza más largo' : r.por === 'largo' ? 'Mucha fuerza: desliza más corto' : 'No cayó en ningún hueco', '#ffffff', 1400);
          OJ.snd.falla();
        }
      } else if (r.tipo === 'rana') {
        st.anim = { tipo: 'rana', t: 0, dur: 0.35 };
        const p = V(ranaG.position.x, BOCA.y, BOCA.z);
        verdes.explotar(p, V(0, 1.4, 1.2), 0.6, 2.4, 1.2); chispas.explotar(p, V(0, 1.2, 1), 0.5, 2.0, 1.0); rojas.explotar(p, V(0, 1.0, 1), 0.4, 1.8, 0.9);
        flashV = 1; saltoRana = 1; shake = 0.025; lentoT = esIA(eq) ? 0 : 0.6; focoT = esIA(eq) ? 0.9 : 1.5; croac(true);
        if (gente) { gente.lista.forEach(p => p.hacer('saludar', { vueltas: 1, mezcla: 0.25 })); genteT = 2.6; }      // ¡a la rana!: los vecinos levantan la mano
        if (!opt.demo) { OJ.snd.metal(); OJ.snd.punto(); OJ.vib(160); OJ.destello('#c8ffb0', 0.5); OJ.gran(st.baila ? '¡RANA BAILARINA!' : '¡RANA!', '+' + val.v + ' puntos' + extraTxt, '#8dff5a', 2100); }
      } else {
        const m = r.m;
        st.anim = { tipo: 'hueco', t: 0, dur: r.rodo ? 0.55 : 0.3, de: bola.position.clone(), a: V(m.x, MESA_Y + BR, m.z) };
        aroHit.position.set(m.x, MESA_Y + 0.006, m.z); hitV = 1; estrella.position.set(m.x, MESA_Y + 0.05, m.z); estrella.material.rotation = Math.random() * 6.3;
        const p = V(m.x, MESA_Y + 0.02, m.z), grande = val.v >= 30;
        chispas.explotar(p, V(0, 1.1, 0), 0.3, grande ? 1.9 : 1.1, 0.8);
        if (val.x.length) rojas.explotar(p, V(0, 1.3, 0), 0.4, 1.6, 0.9);
        if (grande) { shake = 0.012; focoT = 1.1; }
        if (!opt.demo) {
          setTimeout(() => { OJ.snd.tronera(); if (grande) OJ.snd.punto(); }, r.rodo ? 450 : 200);
          OJ.vib(grande ? 70 : 30);
          const nom = m.tipo === 'molino' ? '¡Molino!' : m.tipo === 'puente' ? '¡Puente!' : META.indexOf(m) === st.suerte ? '¡Hueco de la suerte!' : m.val >= 40 ? '¡Al centro!' : '+' + val.v;
          OJ.gran(nom, (nom.startsWith('+') && !extraTxt) ? '' : '+' + val.v + ' puntos' + extraTxt, grande ? '#ffe14d' : '#ffffff', 1300);
        }
      }
      st.fase = 'final'; st.fn = fin;
    }
    function finTurno() {
      const eq = st.turno, sigue = () => {
        st.turno = 1 - eq; st.bola = 0; st.parcial = 0; st.aciertos = 0; st.racha = 0;
        if (st.turno === 0) { st.ronda++; st.baila = st.ronda % 3 === 0; }
        ponerSuerte();
        if (st.baila && !opt.demo) OJ.gran('¡La rana está bailando! 💃', 'En esta ronda la boca vale 150', '#9dff6a', 1900);
        else if (!opt.demo && opt.modo !== 'ia') OJ.toast('Turno de ' + nombres[1 - eq]);
        tomarBola();
      };
      if (st.aciertos >= POR_TURNO) {
        sumar(eq, PREMIO); pintar(); if (cuenta(eq)) OJ.prog.evento('bolirana.perfecto');
        if (!opt.demo) { OJ.snd.gana(); OJ.gran('¡Turno perfecto!', '+' + PREMIO + ' de premio: las 6 bolas entraron', '#ffe14d', 2000); }
        if (st.pts[eq] >= opt.meta) return espera(1.8, () => terminar(eq));
        return espera(2.0, sigue);
      }
      sigue();
    }
    function terminar(eq) {
      st.fin = true; st.fase = 'fin'; bola.visible = false; pintar();
      if (gente) { gente.bailar(); genteT = 0; }      // la tienda celebra: los vecinos se ponen a bailar
      if (opt.demo) return;
      const gano = opt.modo !== 'ia' || eq === 0;
      gano ? OJ.snd.gana() : OJ.snd.pierde();
      OJ.app.final({ juego: 'bolirana', gano: opt.modo === 'ia' ? eq === 0 : null, titulo: opt.modo === 'ia' ? (eq === 0 ? '¡Ganaste!' : 'Ganó la máquina') : '¡Ganó ' + nombres[eq] + '!',
        marcador: [[nombres[0], st.pts[0]], [nombres[1], st.pts[1]]], opt });
    }

    /* ---------------- entrada: deslizar la bola hacia la rana ---------------- */
    function gesto() {
      const dx = st.px - st.sx, dy = st.sy - st.py, L = Math.hypot(dx, dy);
      st.pot = clamp(dy / (OJ.H * 0.4), 0, 1);
      st.aim = dy > 8 ? clamp(Math.atan2(dx, dy) / 0.7, -1, 1) : 0;
      // curva del dedo: cuánto se aleja el camino de la línea recta (si se abomba a la derecha, la bola se curva a la izquierda)
      let dev = 0;
      if (L > 30) for (const q of st.camino) { const d = ((q[0] - st.sx) * (st.py - st.sy) - (q[1] - st.sy) * (st.px - st.sx)) / L; if (Math.abs(d) > Math.abs(dev)) dev = d; }
      const e = clamp(dev / (OJ.W * 0.08), -1, 1);
      st.ef = Math.abs(e) < 0.15 ? 0 : e;
    }
    function valores() {
      const sw = opt.modo === 'ia' ? SWAY[opt.dif] : SWAY[1];
      const phi = st.aim * 0.28 + Math.sin(st.tt * 2.3) * sw + Math.sin(st.tt * 3.7 + 1) * sw * .5;
      const pot = clamp(st.pot + Math.sin(st.tt * 1.9 + 2) * sw * 1.5, 0, 1);
      return { phi, s: S_MIN + pot * (S_MAX - S_MIN), pot, ef: st.ef };
    }
    game.input = {
      down(x, y) {
        if (!humano()) { if (!st.rapido && !opt.demo && opt.modo === 'ia' && esIA(st.turno) && !st.fin) { st.rapido = true; pintar(); } return; }
        st.arr = true; st.sx = st.px = x; st.sy = st.py = y; st.camino = [[x, y]]; st.pot = 0; st.aim = 0; st.ef = 0; if (hud) R.tuto.classList.add('oculto'); },
      move(x, y) { if (!st.arr) return; st.px = x; st.py = y; st.camino.push([x, y]); if (st.camino.length > 80) st.camino.splice(1, 1); gesto(); },
      up() {
        if (!st.arr) return; st.arr = false;
        if (st.pot < 0.1) { st.pot = 0; st.ef = 0; guia.forEach(m => { m.visible = false; }); aroCae.material.opacity = 0; if (hud) { R.bar.style.width = '0%'; OJ.toast('Desliza la bola hacia arriba, hacia la rana'); } pintar(); return; }
        aprendido++; OJ.store.set('bolirana.tiros2', aprendido);
        const v = valores(), e = 0.002 * ((opt.modo === 'ia' ? opt.dif : 1) + 1); lanzar(v.phi + OJ.gauss() * e, v.s + OJ.gauss() * e * 6, v.ef);
      }
    };
    /* Para pruebas automáticas: lanza con ángulo, velocidad y efecto (sin velocidad = tiro a la rana) */
    game.probar = (phi, s, ef) => lanzar(phi, s == null ? S_RANA : s, ef || 0);
    game.simular = simular; game.S_RANA = S_RANA;

    /* ---------------- bucle ---------------- */
    const CAM0 = V(0, 2.15, 3.75), LOOK0 = V(0, 0.68, -0.05), CAM1 = V(0, 2.05, 1.45), LOOK1 = V(0, 0.76, -0.15), CAMR = V(0.25, 1.42, 1.0), LOOKR = V(0, 0.93, -0.42);
    const camP = CAM0.clone(), camL = LOOK0.clone(), camPD = V(), camLD = V(); let camT = 0;
    game.resize = (w, h) => { cam.fov = clamp(2 * Math.atan(1.0 / (4.4 * (w / h))) * 180 / Math.PI, 40, 62); };
    /* Punto del mundo bajo el dedo (la bola va un poco más arriba que el dedo para que se vea) */
    function bajoDedo(x, y, dist) {
      rayo.set(x / OJ.W * 2 - 1, -(y - 60) / OJ.H * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
      return manoP.copy(cam.position).addScaledVector(rayo, dist);
    }
    game.update = function (dt) {
      const real = dt;
      if (st.rapido) { if (!esIA(st.turno) || st.fin) { st.rapido = false; pintar(); } else dt *= 3; }      // adelantar el turno de la máquina
      if (lentoT > 0) { lentoT -= real; dt *= lentoT > .2 ? .3 : 1 - .7 * Math.max(lentoT, 0) / .2; }
      st.tt += dt; camT += real;
      if (gente) { gente.update(real); if (genteT > 0 && (genteT -= real) <= 0) gente.reposo(); }
      let vu = 0;
      cam.updateMatrixWorld();
      if (st.fase === 'apunta') {
        if (esIA(st.turno)) {
          st.iaT -= dt; const k = clamp(1 - st.iaT / 0.6, 0, 1);
          bola.position.copy(cam.localToWorld(manoP.set(0, -0.3 + k * k * 0.12, -0.95 - k * 0.1)));
          for (let n = 0; n < 6 && st.cand.length < 32; n++) st.cand.push(candidatoIA(st.cand.length));      // piensa de a 6 tiros por cuadro
          if (st.iaT <= 0) lanzarIA();
        } else if (st.arr) bola.position.copy(bajoDedo(st.px, st.py, 0.95));
        else bola.position.copy(cam.localToWorld(manoP.set(0, -0.3 + Math.sin(st.tt * 2) * 0.004, -0.95)));
        if (st.arr && st.pot > 0.02) {
          const v = valores(), tr = simular(v.phi, v.s, true, true, v.ef, st.tt, st.baila), n = tr.pts.length / 3, frac = opt.modo === 'ia' ? GUIA[opt.dif] : GUIA[1];
          for (let i = 0; i < NG; i++) {
            const k = Math.floor((i + 1) / NG * (n - 1) * frac), m = guia[i];
            m.visible = true; m.position.set(tr.pts[k * 3], tr.pts[k * 3 + 1], tr.pts[k * 3 + 2]); m.material.opacity = 0.9 * (1 - i / NG * 0.5); m.scale.setScalar(0.6 + 0.7 * i / NG);
            m.material.color.setHex(v.ef ? 0xffd34d : 0xffffff);
          }
          if (frac >= 1 && tr.mesa && tr.cae) { aroCae.position.set(tr.cae[0], MESA_Y + 0.004, tr.cae[1]); aroCae.material.opacity = 0.9; } else aroCae.material.opacity = 0;
          if (hud) {
            R.bar.style.width = Math.round(v.pot * 100) + '%';
            R.efecto.textContent = v.ef ? 'Efecto ' + (v.ef > 0 ? 'a la derecha ↷' : 'a la izquierda ↶') : 'Rana ' + (st.baila ? 150 : 100) + ' · Molino 50 · Puentes 30';
            R.ayuda.textContent = st.pot < 0.1 ? 'Sigue deslizando hacia arriba' : 'Suelta para lanzar · curva el dedo para darle efecto';
          }
        } else guia.forEach(m => { m.visible = false; });
        aroCae.visible = aroCae.material.opacity > 0.01;
      } else if (st.fase === 'vuelo') {
        const s = st.sim, n = s.pts.length / 3;
        st.vi += dt * 120 * (esIA(st.turno) && !opt.demo ? 1.35 : 1);      // la bola de la máquina va un poco más rápido
        const i = Math.min(Math.floor(st.vi), n - 1), p = s.pts, k = Math.max(0, 1 - st.vi / 16);     // sale de la mano y se une al recorrido
        bola.position.set(p[i * 3] + (desde.x - p[0]) * k, p[i * 3 + 1] + (desde.y - p[1]) * k, p[i * 3 + 2] + (desde.z - p[2]) * k);
        while (st.evi < s.ev.length && s.ev[st.evi].k <= i) sonar(s.ev[st.evi++]);
        vu = clamp(st.vi / Math.max(1, n - 1), 0, 1);
        if (st.vi >= n - 1) resolver();
      } else if (st.fase === 'final') {
        const a = st.anim; a.t += dt; const u = clamp(a.t / a.dur, 0, 1);
        if (a.tipo === 'hueco') {
          const e = u * u * (3 - 2 * u), baja = clamp((u - .55) / .45, 0, 1);
          bola.position.lerpVectors(a.de, a.a, Math.min(1, e / .7)); bola.position.y -= baja * 0.06; bola.scale.setScalar(1 - baja * .5);
        } else if (a.tipo === 'rana') { bola.position.z -= dt * 0.6; bola.scale.setScalar(Math.max(0.01, 1 - u)); }
        else { a.v.y -= G * dt; bola.position.addScaledVector(a.v, dt); if (bola.position.y < BR) { bola.position.y = BR; a.v.multiplyScalar(0.3); a.v.y = Math.abs(a.v.y); } }
        if (u >= 1) { bola.visible = false; const f = st.fn; st.fn = null; st.fase = 'espera'; st.t = 0; f(); }
      } else if (st.fase === 'espera') { st.t -= dt; if (st.t <= 0) { const f = st.fn; st.fn = null; f(); } }
      if (st.fase !== 'apunta') guia.forEach(m => { m.visible = false; });
      // racha de fuego: la bola deja una estela de llamas
      const arde = enFuego() && bola.visible && !st.fin;
      const hv = histo.length >= 10 ? histo.pop() : V(); hv.copy(bola.position); histo.unshift(hv);
      fuego.forEach((f, i) => { f.visible = arde; if (!arde) return; const q = histo[Math.min(i, histo.length - 1)]; f.position.copy(q); f.position.y += Math.sin(st.tt * 30 + i) * 0.004; f.material.opacity = (0.85 - i * 0.07) * (0.8 + Math.random() * 0.2); });
      // la rana: baila, parpadea, respira, se sacude, croa y salta
      molino.rotation.y -= MOL.w * dt;
      const fx = baile(st.tt, st.baila);
      ranaG.position.x += (fx - ranaG.position.x) * Math.min(1, dt * 30);
      ranaG.rotation.y = st.baila ? Math.cos(st.tt * 1.25) * 0.28 : ranaG.rotation.y * 0.9;
      parpadeo -= dt; const cierra = parpadeo < 0.13; if (parpadeo < 0) parpadeo = 2.2 + Math.random() * 3;
      RN.parpados.forEach(p => { p.rotation.x += ((cierra ? 1.45 : -0.35) - p.rotation.x) * Math.min(1, dt * 30); });
      if (saltoRana > 0) saltoRana = Math.max(0, saltoRana - dt / 1.1);
      if (sacude > 0) sacude = Math.max(0, sacude - dt / 0.6);
      if (croaV > 0) croaV = Math.max(0, croaV - dt / 0.55);
      ranaG.position.y = MESA_Y + Math.abs(Math.sin(saltoRana * Math.PI * 3)) * 0.05 * saltoRana + (st.baila ? Math.abs(Math.sin(st.tt * 5)) * 0.008 : 0);
      RN.rana.rotation.z = Math.sin(st.tt * 40) * 0.06 * sacude;
      RN.cabeza.rotation.x = -0.25 * saltoRana; RN.cuerpo.scale.y = 1 + Math.sin(st.tt * 2.2) * 0.02;
      RN.papada.scale.setScalar(1 + Math.abs(Math.sin(croaV * Math.PI * 3)) * 0.6 * croaV + Math.sin(st.tt * 3.1) * 0.04);
      RN.lengua.position.z = 0.078 + saltoRana * 0.05; RN.lengua.scale.z = 1 + saltoRana * 1.4;
      // la rana se ilumina de verde cuando le entra la bola (con su propio brillo, sin luces extra)
      if (flashV > 0) { flashV = Math.max(0, flashV - dt / 1.2); RN.brillo.material.opacity = flashV; } else RN.brillo.material.opacity = 0.12 + Math.sin(st.tt * 3) * 0.05;
      if (flashV > 0 || pielFlash) { pielFlash = flashV > 0; if (RN.piel.emissiveMap) RN.piel.emissiveIntensity = pielBase + 2.2 * flashV; else RN.piel.emissive.setRGB(0.1 * flashV, 0.42 * flashV, 0.06 * flashV); }
      if (hitV > 0) { hitV = Math.max(0, hitV - dt / 0.8); aroHit.material.opacity = hitV; aroHit.scale.setScalar(1 + (1 - hitV) * 1.8); } else aroHit.material.opacity = 0;
      aroHit.visible = hitV > 0;
      estrella.visible = hitV > 0.35; if (estrella.visible) { const k = (hitV - 0.35) / 0.65; estrella.material.opacity = k * k; estrella.scale.setScalar(0.12 + (1 - k) * 0.34); estrella.material.rotation += dt * 2; }
      // sombras suaves: la de la bola se agranda y se aclara cuando la bola va alta; la de la rana la sigue cuando baila o salta
      const bp = bola.position, hb = bp.y - MESA_Y - BR;
      sombraBola.visible = bola.visible && st.fase !== 'apunta' && Math.abs(bp.x) < MX + 0.02 && Math.abs(bp.z) < MZ + 0.02 && hb > -0.02 && hb < 0.6;
      if (sombraBola.visible) { const sb = BR * 3.4 * (1 + Math.max(0, hb) * 2.5) * bola.scale.x; sombraBola.position.set(bp.x, MESA_Y + 0.002, bp.z); sombraBola.scale.set(sb, 1, sb); sombraBola.material.opacity = Math.max(0, 0.9 - Math.max(0, hb) * 1.4); }
      const sr = 1 - (ranaG.position.y - MESA_Y) * 4; sombraRana.position.x = ranaG.position.x; sombraRana.scale.set(0.5 * sr, 1, 0.44 * sr);
      // hueco de la suerte: late y brilla
      const lat = 0.5 + 0.5 * Math.sin(st.tt * 5);
      suerteAro.material.opacity = st.fin ? 0 : 0.55 + 0.4 * lat; suerteLuz.material.opacity = st.fin ? 0 : 0.35 + 0.35 * lat; x3.material.opacity = st.fin ? 0 : 1;
      x3.position.y = MESA_Y + 0.1 + Math.sin(st.tt * 3) * 0.012;
      chispas.update(dt); verdes.update(dt); rojas.update(dt);
      shake *= Math.pow(0.01, dt);
      letrero.material.color.setScalar(0.9 + 0.1 * Math.sin(st.tt * 7) * Math.sin(st.tt * 2.3));
      // cámara: detrás del jugador al apuntar, encima de la mesa mientras rueda la bola y cerca de la rana en la jugada
      let kc = 3;
      if (focoT > 0) { focoT -= real; camPD.copy(CAMR); camPD.x += ranaG.position.x; camLD.copy(LOOKR); camLD.x += ranaG.position.x; kc = 5; }
      else if (st.fase === 'vuelo' || st.fase === 'final') { const e = Math.min(1, vu * 1.6 + (st.fase === 'final' ? 1 : 0)); camPD.lerpVectors(CAM0, CAM1, e * e * (3 - 2 * e)); camLD.lerpVectors(LOOK0, LOOK1, e); kc = 5; }
      else if (st.fase === 'espera') { camPD.copy(CAM1); camLD.copy(LOOK1); kc = 3; }
      else { camPD.copy(CAM0); camLD.copy(LOOK0); if (opt.demo) camPD.x += Math.sin(camT * 0.25) * 0.4; }
      const kk = 1 - Math.exp(-real * kc); camP.lerp(camPD, kk); camL.lerp(camLD, kk);
      cam.position.set(camP.x + (Math.random() - .5) * shake, camP.y + (Math.random() - .5) * shake, camP.z); cam.lookAt(camL);
    };
    game.dispose = function () { if (hud) hud.remove(); if (OJ.input === game.input) OJ.input = null; if (gente) gente.dispose(); extra.muerto = true; OJ.liberar(scene); extra.forEach(o => o.dispose()); zocM.dispose(); if (foco.shadow.map) foco.shadow.map.dispose(); };
    game.reiniciar = () => OJ.app.jugar('bolirana', opt);

    /* Reflejos del entorno solo en lo que brilla (la lata, la bola, el bronce y la rana): lo demás no los calcula */
    const env = scene.environment; scene.environment = null;
    [lata.material, bolaM, oroM, bronce].concat(RN.mats, brillan).forEach(m => { m.envMap = env; });
    /* Sombras solo de lo que está sobre la mesa (ahorra mucho en celulares de gama baja) */
    scene.updateMatrixWorld(true);
    const esfera = new THREE.Sphere();
    scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      esfera.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      const c = esfera.center, cerca = Math.abs(c.x) < 1.2 && Math.abs(c.z) < 1.4 && c.y > 0.5;
      if (o.castShadow && (!cerca || esfera.radius < 0.012)) o.castShadow = false;
    });
    if (!opt.demo) OJ.input = game.input;
    ponerSuerte();
    tomarBola();
    return game;
  };
  OJ.Bolirana.simular = simular;
})();
