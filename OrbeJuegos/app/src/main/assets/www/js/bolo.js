/*
 * Bolo criollo 3D — la cancha de bolo del pueblo: techo de zinc, pistas de arena con bordillos amarillos y rojos,
 * matacheros al fondo, tres palos de madera en fila india, bolas de aluminio con la concavidad para el dedo,
 * el tablero de clavijas para llevar la cuenta y el garitero, que valida el tiro y devuelve la bola.
 *
 * Reglas:
 *  · La fuerza decide: con poca la bola va rodando por la arena; con mucha (más de la mitad de la barra), por el aire.
 *  · Por el aire (como el tejo): cuentan todos los palos que caigan, sin importar el orden.
 *  · Rodando (como el bowling): solo cuentan los palos tumbados de adelante hacia atrás en la ida.
 *    Si la bola pega en el matachero y rebota contra los palos, eso no vale.
 *  · Cada palo vale 1 punto. El chico va a 15 (o 9 / 21). No hay empate: gana quien llegue primero y se gana el camuro
 *    (el carnero que espera amarrado a un poste junto a la pista y, al final, se va con el ganador).
 *  · En cada ronda cada jugador lanza 2 bolas, alternando: el que abre es el postor y el que cierra, el matador.
 * Para que nunca sea igual:
 *  · Efecto: si el dedo hace una curva, la bola se curva (en el aire y rodando).
 *  · Viento: cambia en cada tiro y empuja la bola que va por el aire (el banderín lo muestra).
 *  · Palo dorado: en cada ronda uno de los palos es dorado y, si cuenta, vale 1 más.
 *  · Rondas especiales: aire doble, rodada doble, arena pesada, vendaval y palos de oro.
 *  · ¡Chuza! (los tres palos): repetición en cámara lenta; dos chuzas seguidas son racha y dan 2 más.
 *  · Reto del garitero en cada ronda (el del medio, chuza por el aire, solo el primero…): si lo cumples, suma aparte.
 *  · La gallina del garitero a veces se atraviesa por la pista: rodando le puedes pegar (y la bola se desvía).
 *  · Pulso: la guía tiembla y solo muestra el comienzo del tiro; los golpes duros hacen volar los palos.
 * La física es propia (la bola, los palos que caen y se tumban entre sí); la misma simulación sirve para el tiro real,
 * la guía y la puntería de la máquina.
 */
(function () {
  'use strict';
  const { V, std, tex, noise, mesh, sprite, clamp } = OJ;
  const G = 9.8, DT = 1 / 240, BR = 0.065, PR = 0.042, PL = 0.6, LW = 0.8, ROCE = 0.9;
  const PINZ = [-9.0, -9.28, -9.56], ZM = -10.1, ZLIN = 9.0, ELEV = 22 * Math.PI / 180;
  const VEL = { aire: [11.5, 18.5], piso: [3.5, 10.5] }, POR_RONDA = 2, UMBRAL = 0.5;      // con menos de la mitad de la fuerza rueda; con más, vuela
  const EF_AIRE = 0.9, EF_PISO = 0.25, VIENTO = 0.9;
  const EQ = [{ c: '#1e56c9' }, { c: '#d0202f' }];
  const IA_ANG = [0.013, 0.0085, 0.0045], IA_VEL = [0.5, 0.32, 0.16], IA_TOP = [0.6, 0.3, 0.1];
  const PULSO = [0.0022, 0.0036, 0.0052];      // el pulso del que lanza (fácil, normal, difícil): la guía tiembla y hay que soltar a tiempo
  const GUIA = { aire: [0.6, 0.4, 0.26], piso: [0.55, 0.36, 0.22] };      // la guía solo muestra el comienzo del tiro
  const modoDe = pot => (pot < UMBRAL ? 'piso' : 'aire');
  const velDe = pot => (pot < UMBRAL ? VEL.piso[0] + pot / UMBRAL * (VEL.piso[1] - VEL.piso[0]) : VEL.aire[0] + (pot - UMBRAL) / (1 - UMBRAL) * (VEL.aire[1] - VEL.aire[0]));
  const potDe = (modo, v) => (modo === 'piso' ? (v - VEL.piso[0]) / (VEL.piso[1] - VEL.piso[0]) * UMBRAL : UMBRAL + (v - VEL.aire[0]) / (VEL.aire[1] - VEL.aire[0]) * (1 - UMBRAL));
  const LADO = 3 * G / (2 * PL);
  const ESPECIALES = {
    aire2: { nom: 'Ronda de aire', d: 'Por el aire vale doble', ico: '⤴', color: '#9fdcff' },
    piso2: { nom: 'Ronda rodada', d: 'Rodando vale doble', ico: '➝', color: '#ffc08a' },
    pesada: { nom: 'Arena pesada', d: 'Llovió: la bola rueda menos', ico: '🌧️', color: '#d8c8b0', roce: 1.5 },
    vendaval: { nom: 'Vendaval', d: 'El viento sopla duro', ico: '🌬️', color: '#cfeeff' },
    oro: { nom: 'Palos de oro', d: 'Cada palo vale doble', ico: '✨', color: '#ffd34d' },
  };
  /* Retos del garitero: uno por ronda para los dos jugadores; el tiro que lo cumpla suma aparte */
  const RETOS = {
    medio: { t: 'Tumba el palo del medio', b: 1, ok: r => r.cuentan[1] },
    atras: { t: 'Tumba el palo de atrás', b: 1, ok: r => r.cuentan[2] },
    solo1: { t: 'Tumba solo el primer palo', b: 2, ok: r => r.caidos === 1 && r.cuentan[0] },
    chuzaAire: { t: 'Chuza por el aire', b: 2, ok: r => r.modo === 'aire' && r.validos === 3 },
    rodando2: { t: 'Dos palos o más rodando', b: 2, ok: r => r.modo === 'piso' && r.validos >= 2 },
    efecto: { t: 'Tumba palos con efecto', b: 1, ok: (r, ef) => !!ef && r.validos > 0 },
  };
  const DICHOS = {
    chuza: ['¡Limpió la mesa!', '¡Qué bolazo!', 'El garitero aplaude', '¡Eso es jugar bolo!'],
    uno: ['Algo es algo', 'Le faltó tantico', 'Uno pa\' la cuenta'],
    nada: ['El garitero se ríe', 'Otra vez será', 'Pura arena'],
    uy: ['Pasó besando el palo', '¡Por un pelo!', 'El público se agarra la cabeza'],
    gallina: ['¡Cocoroco! Se atravesó la gallina', 'La gallina del garitero desvió la bola', '¡Pobre gallina!'],
  };
  const dicho = k => DICHOS[k][Math.floor(Math.random() * DICHOS[k].length)];

  /*
   * Simula un lanzamiento: la bola (por el aire o rodando por la arena), el efecto, el viento, los bordillos, el matachero,
   * la gallina que se atraviesa y los tres palos, que caen girando sobre su base, salen despedidos si el golpe es duro
   * (se deslizan por la arena y hasta saltan) y tumban al que encuentren. Devuelve el resultado, el recorrido de la bola y
   * el de los palos (un cuadro cada 1/120 s: inclinación, dirección de la caída y posición) y los eventos para el sonido.
   * gal: la gallina en el momento del tiro { x, z, v } (camina de lado a v m/s) o null.
   */
  function simular(modo, phi, s, rec, ef, viento, roce, gal) {
    ef = ef || 0; viento = viento || 0; roce = roce || ROCE;
    const aire = modo === 'aire';
    const p = aire ? [0, 0.95, 9.2] : [0, BR, ZLIN];
    const v = aire ? [Math.sin(phi) * Math.cos(ELEV) * s, Math.sin(ELEV) * s, -Math.cos(phi) * Math.cos(ELEV) * s] : [Math.sin(phi) * s, 0, -Math.cos(phi) * s];
    let suelo = !aire, ida = true, fuera = null, quieto = 0, cae = null, tabla = false, kImp = -1, galK = -1, galHit = false, cerca = 9;
    const pins = PINZ.map(z => ({ x: 0, z, y: 0, vx: 0, vz: 0, vy: 0, th: 0, w: 0, dx: 0, dz: -1, cae: false, fin: false, val: false }));
    const bp = rec ? [] : null, pf = rec ? [] : null, ev = rec ? [] : null;
    const evento = (tipo, f) => { if (ev) ev.push({ k: bp.length / 3, tipo, f }); if (tipo === 'palo' && kImp < 0 && bp) kImp = bp.length / 3; };
    const tumbar = (o, dx, dz, w, val, f) => { o.dx = dx; o.dz = dz; o.cae = true; o.w = w; o.val = val; evento('palo', f); };
    for (let i = 0; i < 10 / DT; i++) {
      if (!fuera) {
        if (!suelo) { v[1] -= G * DT; v[0] += (ef * EF_AIRE + viento * VIENTO) * DT; }
        else {
          const sp = Math.hypot(v[0], v[2]);
          if (sp > 0) { const d = Math.min(sp, roce * DT); v[0] -= v[0] / sp * d; v[2] -= v[2] / sp * d; }
          if (sp > 0.4) v[0] += ef * EF_PISO * DT;          // el efecto la va curvando en la arena
        }
        p[0] += v[0] * DT; p[1] += v[1] * DT; p[2] += v[2] * DT;
        if (!suelo && p[1] <= BR) {                       // cae en la arena: casi no rebota
          p[1] = BR; const vy = -v[1];
          if (!cae) cae = [p[0], p[2]];
          evento('arena', vy);
          if (vy > 2.2) { v[1] = vy * 0.15; v[0] *= 0.3; v[2] *= 0.3; } else { v[1] = 0; suelo = true; v[0] *= 0.55; v[2] *= 0.55; }      // la arena se traga el golpe
        }
        // la gallina: si la bola pasa bajita por donde va caminando, le pega, se desvía y pierde fuerza
        if (gal && !galHit && p[1] < 0.42 + BR) {
          const gx = p[0] - (gal.x + gal.v * i * DT), gz = p[2] - gal.z, gd = Math.hypot(gx, gz);
          if (gd < BR + 0.15) {
            const lado = gx >= 0 ? 1 : -1, sp = Math.hypot(v[0], v[2]);
            v[0] = v[0] * 0.5 + lado * (0.7 + sp * 0.12); v[2] *= 0.5; if (!suelo) v[1] = Math.abs(v[1]) * 0.25;
            galHit = true; galK = bp ? bp.length / 3 : 0; evento('gallina', Math.hypot(v[0], v[2]));
          }
        }
        if (p[2] < ZLIN + 0.3 && p[2] > ZM && p[1] < 0.16 && Math.abs(p[0]) > LW - BR && Math.abs(p[0]) < LW + 0.12) {      // bordillos
          p[0] = Math.sign(p[0]) * (LW - BR); v[0] = -v[0] * 0.4; evento('borde', Math.abs(v[0]) * 3);
        }
        if (Math.abs(p[0]) > LW + 0.2 && p[1] < 0.3) { fuera = 'carril'; evento('arena', 1); }
        if (p[2] <= ZM + BR && p[1] < 0.62 && v[2] < 0) {             // el matachero: la bola rebota y ya no es "ida"
          p[2] = ZM + BR; v[2] = -v[2] * 0.35; v[0] *= 0.7; ida = false; tabla = true; evento('tabla', Math.abs(v[2]) * 3);
        }
        if (p[2] < ZM - 0.4) fuera = 'largo';
        if (suelo && v[2] > 0.3) ida = false;
        if (p[2] > ZLIN + 0.5) fuera = fuera || 'vuelve';
        for (const q of pins) {                           // la bola contra los palos que siguen de pie
          if (q.th > 0.35) continue;
          const dx = q.x - p[0], dz = q.z - p[2], dh = Math.hypot(dx, dz);
          if (!q.cae && p[1] - BR < PL) cerca = Math.min(cerca, dh);
          if (dh < BR + PR && dh > 1e-6 && p[1] - BR < q.y + PL * Math.cos(q.th)) {
            const nx = dx / dh, nz = dz / dh, vn = v[0] * nx + v[2] * nz;
            if (vn > 0) {
              const vs = Math.hypot(v[0], v[2]) || 1;
              if (!q.cae) {
                let fx = nx * 0.45 + v[0] / vs * 0.55, fz = nz * 0.45 + v[2] / vs * 0.55; const l = Math.hypot(fx, fz) || 1;
                tumbar(q, fx / l, fz / l, clamp(vn * 1.6, 1.2, 9), aire || ida, vn);
                // golpe duro: el palo sale despedido hacia atrás por la arena; si la bola llega por el aire, salta
                const imp = Math.max(0, vn - 2.4) * 0.4;
                q.vx = q.dx * imp; q.vz = q.dz * imp;
                if (p[1] > BR + 0.04) q.vy = Math.min(2.2, 0.6 + (p[1] - BR) * 2 + vn * 0.06);
              } else q.w = Math.max(q.w, clamp(vn * 1.6, 1.2, 9));
              v[0] -= 1.3 * vn * nx; v[2] -= 1.3 * vn * nz; v[0] *= 0.9; v[2] *= 0.9;
              p[0] = q.x - nx * (BR + PR); p[2] = q.z - nz * (BR + PR);
            }
          }
        }
      }
      for (const q of pins) {                             // palos que caen (giran sobre la base) y tumban al de atrás
        if (!q.cae || q.fin) continue;
        q.w += LADO * Math.sin(Math.max(q.th, 0.03)) * DT; q.th += q.w * DT;
        if (q.th >= Math.PI / 2) { q.th = Math.PI / 2; q.fin = true; q.w = 0; evento('suelo', 1); }
        for (const o of pins) {
          if (o === q || o.cae) continue;
          const rx = o.x - q.x, rz = o.z - q.z, sAl = rx * q.dx + rz * q.dz, lat = rx * q.dz - rz * q.dx;
          if (sAl > 0 && Math.abs(lat) < 2 * PR + 0.02 && PL * Math.sin(q.th) >= sAl - PR) {
            // el palo empujado cae casi en la línea de la fila (hacia atrás), un poco de lado si no le pega de lleno
            let ex = q.dx * 0.5, ez = q.dz * 0.5 - 0.5; const el = Math.hypot(ex, ez) || 1; ex /= el; ez /= el;
            const a = lat * 1.5, c = Math.cos(a), sn = Math.sin(a);
            tumbar(o, ex * c - ez * sn, ex * sn + ez * c, Math.max(1.5, q.w * 0.8), q.val, q.w); q.w *= 0.6;
          }
        }
      }
      for (const q of pins) {                             // palos despedidos: vuelan, rebotan y se deslizan por la arena
        if (!q.vx && !q.vz && !q.vy && q.y <= 0) continue;
        q.x += q.vx * DT; q.z += q.vz * DT; q.y += q.vy * DT; q.vy -= G * DT;
        if (q.y <= 0) { q.y = 0; if (q.vy < -1) { q.vy = -q.vy * 0.25; evento('suelo', 0.6); } else q.vy = 0; }
        if (q.y === 0) { const sp = Math.hypot(q.vx, q.vz); if (sp < 0.03) q.vx = q.vz = 0; else { const d = Math.min(sp, 6.5 * DT); q.vx -= q.vx / sp * d; q.vz -= q.vz / sp * d; } }
        if (q.z < ZM + 0.06 && q.vz < 0) { q.z = ZM + 0.06; q.vz = -q.vz * 0.3; q.vx *= 0.6; evento('tabla', Math.abs(q.vz) * 2); }
        if (Math.abs(q.x) > LW - 0.04 && q.vx * q.x > 0) { q.x = Math.sign(q.x) * (LW - 0.04); q.vx = -q.vx * 0.3; }
        for (const o of pins) {                           // y tumba al que se encuentre
          if (o === q || o.cae) continue;
          const rx = o.x - q.x, rz = o.z - q.z;
          if (Math.hypot(rx, rz) < 2 * PR + 0.04 && q.vx * rx + q.vz * rz > 0) {
            const sp = Math.hypot(q.vx, q.vz) || 1;
            tumbar(o, q.vx / sp, q.vz / sp, Math.max(1.5, sp * 1.4), q.val, sp);
            o.vx = q.vx * 0.45; o.vz = q.vz * 0.45; q.vx *= 0.55; q.vz *= 0.55;
          }
        }
      }
      if (rec && (i & 1)) { bp.push(p[0], p[1], p[2]); pins.forEach(q => pf.push(q.th, q.dx, q.dz, q.x, q.y, q.z)); }
      // la jugada termina cuando los palos están quietos y la bola ya no puede tumbar más (se detuvo, salió, o ya pasó y se aleja)
      const bolaQuieta = !!fuera || (suelo && Math.hypot(v[0], v[2]) < 0.05), todos = pins.every(q => q.cae);
      const quietos = pins.every(q => (!q.cae || q.fin) && !q.vx && !q.vz && !q.vy && q.y <= 0);
      const seVa = v[2] > 0.2 && p[2] > PINZ[0] + 0.4 && pins.some(q => q.cae);
      if (quietos && (bolaQuieta || todos || seVa)) { if (++quieto > 60) break; } else quieto = 0;
    }
    if (rec) { bp.push(p[0], p[1], p[2]); pins.forEach(q => pf.push(q.th, q.dx, q.dz, q.x, q.y, q.z)); }
    const caidos = pins.filter(q => q.cae).length;
    let validos = 0;
    if (aire) validos = caidos;
    else for (const q of pins) { if (q.cae && q.val) validos++; else break; }      // rodando: de adelante hacia atrás, en la ida
    const cuentan = pins.map((q, i) => (aire ? q.cae : i < validos));
    return { res: { validos, caidos, cuentan, fuera, modo, tabla, gallina: galHit, cerca, corto: !caidos && !fuera && p[2] > PINZ[0] }, bp, pf, ev, cae, kImp, galK };
  }
  /* Velocidad que lleva la bola a los palos (para la marca de la barra de fuerza) */
  function velPalos(modo, roce) {
    if (modo === 'piso') return Math.sqrt(9 + 2 * (roce || ROCE) * (ZLIN - PINZ[0]));
    const D = 9.2 - PINZ[0], dy = 0.3 - 0.95, t = Math.tan(ELEV), c2 = Math.cos(ELEV) ** 2;
    return Math.sqrt(G * D * D / (2 * c2 * (D * t - dy)));
  }
  /* Diseños de la tienda para los palos */
  const PALOS = {
    madera: { base: '#d9a066', vetas: '#8a5a2c', banda: '#c62828', banda2: '#f2c21a' },
    rojiblanco: { base: '#f4f1ea', vetas: '#c9c2b4', banda: '#d0202f', rayas: true },
    tricolor: { base: '#f5cc10', vetas: '#c9a40c', banda: '#0c3b93', banda2: '#cf142b', tri: true },
    neon: { base: '#14161e', vetas: '#262a36', banda: '#3ff3ff', banda2: '#ff3ad0', brilla: true },
    oro: { base: '#e8b84a', vetas: '#a87a1c', banda: '#1a1208', metal: true },
  };

  OJ.Bolo = function (opt) {
    opt = Object.assign({ modo: 'ia', dif: 1, meta: 15, demo: false }, opt);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.05, 160);
    const game = { scene, cam, exposure: 1.05, nombre: 'bolo' };
    const nombres = opt.modo === 'ia' ? ['Tú', 'Máquina'] : ['Jugador 1', 'Jugador 2'];
    const esIA = t => opt.demo || (opt.modo === 'ia' && t === 1);
    const rnd = OJ.rnd, T = OJ.Tejo.piezas, M = T.M;
    OJ.semilla(31);
    const azar = q => () => (q = q * 16807 % 2147483647) / 2147483647;      // azar propio para los detalles (no cambia la semilla de lo demás)

    /* ---------------- texturas ---------------- */
    const concretoT = tex(256, 256, (g, w, h) => {
      g.fillStyle = '#e9e6e0'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 2600; k++) { g.fillStyle = k % 3 ? 'rgba(90,80,70,' + (rnd() * .12).toFixed(3) + ')' : 'rgba(255,255,255,' + (rnd() * .2).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
      for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(70,55,40,.18)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 20, 3 + rnd() * 8, rnd() * 3, 0, 6.3); g.fill(); }
    }, 2, 2);
    const colM = std({ vertexColors: true, roughness: .8 });
    // bordillos, matacheros y postes: concreto pintado (foto real de pañete: la pintura toma sus manchas y su relieve)
    const pintadoM = OJ.matFoto('1k/plastered_wall_02', 1, { roughness: .92, normalScale: 2.2 }); pintadoM.vertexColors = true; pintadoM.envMapIntensity = 0.5;
    /* la arena rastrillada de las pistas: foto real (CC0) con su relieve; se oscurece cuando la arena está pesada */
    const F = OJ.Tejo.foto;
    const arenaM = OJ.matFoto('raked_dirt', 1, { roughness: 1, normalScale: 1.6 }); arenaM.envMapIntensity = 0.35;

    /* ---------------- la cancha: cielo, nubes, montañas, árboles, paredes, techo de zinc ---------------- */
    // cielo de la tarde: azul arriba, dorado y brumoso en el horizonte
    scene.background = tex(8, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4f86c6'); gr.addColorStop(.3, '#9dbbe0'); gr.addColorStop(.5, '#f3d2a6'); gr.addColorStop(.62, '#f6c58e'); gr.addColorStop(1, '#e9b884'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    scene.fog = new THREE.Fog(0xeec9a0, 24, 95);
    OJ.entorno(scene, '#f2cfa0', '#8a6a44', [{ p: [-14, 7, 8], w: 14, h: 6, c: 0xffd7a0, f: 4 }, { p: [10, 6, -10], w: 8, h: 6, c: 0xfff0dc, f: 1.2 }]);
    const nubeT = tex(256, 128, (g, w, h) => {
      for (let k = 0; k < 12; k++) { const x = w * (.18 + rnd() * .64), y = h * (.55 + rnd() * .18) - Math.sin(x / w * Math.PI) * h * .14, r = h * (.16 + rnd() * .2), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.6, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
    });
    const nubes = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nubeT, transparent: true, depthWrite: false, fog: false, opacity: .95 })); s.position.set(-40 + i * 16 + rnd() * 6, 9 + rnd() * 8, -70 - rnd() * 10); s.scale.set(22, 11, 1); scene.add(s); nubes.push(s); }
    [[-60, 11, '#5f8fa0'], [-48, 7, '#4f8a5e']].forEach(m => {      // montañas a lo lejos
      const g = new THREE.PlaneGeometry(160, m[1], 80, 1), pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0) pa.setY(i, pa.getY(i) * (.55 + .3 * Math.sin(pa.getX(i) * .07 + m[1]) + .15 * Math.sin(pa.getX(i) * .21)));
      mesh(scene, g, new THREE.MeshBasicMaterial({ color: m[2] }), V(0, m[1] / 2 - 1, m[0]), false);
    });
    const sueloM = OJ.matFoto('1k/dirt', 1, { roughness: 1, normalScale: 1.3, color: 0xe6d6c0 }); sueloM.envMapIntensity = 0.35;
    const suelo = mesh(scene, F.uvM(new THREE.PlaneGeometry(40, 60), 40, 60, 2.4), sueloM, V(0, -0.005, -2), false);
    suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true;
    const CARRILES = [-4.2, -2.1, 0, 2.1, 4.2], LARGO = ZLIN + 0.3 - (ZM - 0.6), ZC = (ZLIN + 0.3 + ZM - 0.6) / 2;
    const partes = [];      // bordillos, matacheros, postes y vigas en una sola pieza (pocas llamadas de dibujo)
    CARRILES.forEach(cx => {
      const a = mesh(scene, F.uvM(new THREE.PlaneGeometry(1.62, LARGO), 1.62, LARGO, 1.7, cx * 0.37), arenaM, V(cx, 0.004, ZC), false); a.rotation.x = -Math.PI / 2; a.receiveShadow = true;
      [-1, 1].forEach(sx => {        // bordillos de concreto pintados por tramos amarillos y rojos
        for (let z = ZLIN + 0.2, k = 0; z > ZM - 0.4; z -= 0.5, k++) partes.push([OJ.cajaRedonda(0.17, 0.13, 0.47, 0.05, 2), k % 2 ? 0x9a2a3a : 0xf2c21a, M([cx + sx * (LW + 0.09), 0.06, z - 0.25])]);
      });
      partes.push([new THREE.BoxGeometry(1.6, 0.62, 0.5), 0x3d4b5c, M([cx, 0.31, ZM - 0.25])]);      // matachero
    });
    for (let x = -5.3, k = 0; x < 5.3; x += 0.8, k++) partes.push([OJ.cajaRedonda(0.78, 0.16, 0.3, 0.04, 2), k % 2 ? 0x9a2a3a : 0xf2c21a, M([x + 0.4, 0.08, ZLIN + 0.45])]);
    [-5.4, 5.4].forEach(x => [-9, -1, 7].forEach(z => partes.push([new THREE.CylinderGeometry(0.055, 0.06, 3.6, 12), 0x2e3238, M([x, 1.8, z])])));
    [-3.15, -1.05, 1.05, 3.15].forEach(x => partes.push([new THREE.CylinderGeometry(0.04, 0.045, 3.6, 12), 0x2e3238, M([x, 1.8, ZM - 0.9])]));      // postes del fondo, entre carriles
    [-9, -5, -1, 3, 7].forEach(z => partes.push([new THREE.BoxGeometry(11.2, 0.12, 0.08), 0x3a3f46, M([0, 3.45 + (z + 9) * 0.012, z])]));
    [-5.4, 5.4].forEach(x => partes.push([new THREE.BoxGeometry(0.1, 0.14, 21), 0x3a3f46, M([x, 3.45, -1])]));
    mesh(scene, T.unir(partes), pintadoM);
    // cara de los matacheros: pizarra gastada con el triángulo amarillo
    const mataT = tex(512, 256, (g, w, h) => {
      g.fillStyle = '#3d4b5c'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 3000; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,' + (rnd() * .06).toFixed(3) + ')' : 'rgba(0,0,0,' + (rnd() * .1).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2); }
      g.fillStyle = '#f2c21a'; g.beginPath(); g.moveTo(14, 10); g.lineTo(w - 14, 10); g.lineTo(w / 2, h * .62); g.closePath(); g.fill();
      g.strokeStyle = '#1a1f26'; g.lineWidth = 7; g.stroke();
      for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(61,75,92,' + (.4 + rnd() * .5).toFixed(2) + ')'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h * .6, 2 + rnd() * 8, 1 + rnd() * 4, rnd() * 3, 0, 6.3); g.fill(); }      // pintura saltada
      for (let k = 0; k < 140; k++) { g.fillStyle = 'rgba(205,185,150,' + (.05 + rnd() * .12).toFixed(2) + ')'; g.beginPath(); g.ellipse(w * (.15 + rnd() * .7), h * (.68 + rnd() * .32), 1 + rnd() * 5, 1 + rnd() * 2.5, rnd() * 3, 0, 6.3); g.fill(); }      // arena pegada por los golpes de las bolas
      const gr = g.createLinearGradient(0, h * .75, 0, h); gr.addColorStop(0, 'rgba(160,130,90,0)'); gr.addColorStop(1, 'rgba(160,130,90,.55)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const mataM = std({ map: mataT, bumpMap: concretoT, bumpScale: 0.01, roughness: .85 });
    CARRILES.forEach(cx => { const f = mesh(scene, new THREE.PlaneGeometry(1.6, 0.62), mataM, V(cx, 0.31, ZM + 0.002), false); f.receiveShadow = true; });
    // el cuadro de 1,20 m donde deben caer los palos (rayado con cal en la arena)
    mesh(scene, new THREE.RingGeometry(0.82, 0.85, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .4, depthWrite: false }), V(0, 0.008, PINZ[1]), false).rotation.x = -Math.PI / 2;
    // paredes de ladrillo encalado (foto real) con el zócalo pintado de azul y la franja amarilla
    const paredM = F.matPintado('1k/white_bricks', (g, w, h, foto) => {
      if (!foto) { g.fillStyle = '#e4dfd2'; g.fillRect(0, 0, w, h); }
      g.globalCompositeOperation = 'multiply'; g.fillStyle = '#f4efe2'; g.fillRect(0, 0, w, h * .56);
      g.fillStyle = 'rgba(34,100,150,.95)'; g.fillRect(0, h * .56, w, h * .44); g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(34,96,140,.42)'; g.fillRect(0, h * .56, w, h * .44);
      g.fillStyle = 'rgba(242,194,26,.92)'; g.fillRect(0, h * .53, w, h * .03);
      const r = azar(29); for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(228,223,210,' + (.15 + r() * .35).toFixed(2) + ')'; g.beginPath(); g.ellipse(r() * w, h * (.62 + r() * .38), 2 + r() * 9, 1 + r() * 3, r() * 3, 0, 6.3); g.fill(); }      // pintura saltada
      const gr = g.createLinearGradient(0, h * .78, 0, h); gr.addColorStop(0, 'rgba(150,115,70,0)'); gr.addColorStop(1, 'rgba(150,115,70,.55)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);      // polvo de la arena
    }, { normalScale: 1.2, roughness: 1 });
    paredM.map.wrapT = THREE.ClampToEdgeWrapping; paredM.envMapIntensity = 0.5;
    mesh(scene, F.uvM(new THREE.PlaneGeometry(13, 2.6), 13, 2.6, 2.6), paredM, V(0, 1.3, ZM - 1.6), false).receiveShadow = true;
    mesh(scene, new THREE.PlaneGeometry(1.9, 0.45), std({ map: OJ.signTex('BOLO CRIOLLO', '#16406a', '#f2c21a', '#fff3c4', '800 150px "Baloo 2", sans-serif'), roughness: .9 }), V(0, 2.2, ZM - 1.59), false);
    { const w2 = mesh(scene, F.uvM(new THREE.PlaneGeometry(22, 2.6), 22, 2.6, 2.6), paredM, V(5.9, 1.3, -1), false); w2.rotation.y = -Math.PI / 2; }
    // techo de lámina pintada de rojo, con óxido (foto real)
    const techoM = OJ.matFoto('1k/rusty_painted_metal', 1, { roughness: 1, metalness: .35, normalScale: 1.2, color: 0xd8cfc8 }); techoM.side = THREE.DoubleSide;
    const techo = mesh(scene, F.uvM(new THREE.PlaneGeometry(12, 22), 12, 22, 2.2), techoM, V(0, 3.55, -1), false);
    techo.rotation.x = Math.PI / 2 + 0.012;
    // árboles con dos tonos de verde: copas abultadas, oscuras abajo y claras arriba
    const copa = (r, x, y, z, c0, c1) => {
      const g = new THREE.SphereGeometry(r, 14, 10), pp = g.attributes.position, col = new Float32Array(pp.count * 3), a = T.lin(c0), b = T.lin(c1);
      for (let i = 0; i < pp.count; i++) {
        const vx = pp.getX(i) / r, vy = pp.getY(i) / r, vz = pp.getZ(i) / r, k = 1 + 0.16 * Math.sin(vx * 5.1 + x) * Math.sin(vy * 4.3 + z) + 0.09 * Math.sin(vz * 6.7 + vx * 3);
        pp.setXYZ(i, vx * k * r, vy * k * r * .9, vz * k * r); const t = clamp(.42 + vy * .5 + (k - 1) * 1.6, 0, 1);
        col[i * 3] = a.r + (b.r - a.r) * t; col[i * 3 + 1] = a.g + (b.g - a.g) * t; col[i * 3 + 2] = a.b + (b.b - a.b) * t;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return [g, null, M([x, y, z])];
    };
    { const p = []; for (let i = 0; i < 30; i++) { const izq = i < 12, x = izq ? -8 - rnd() * 6 : -8 + (i - 12) * 1.0 + rnd(), z = izq ? -10 + i * 1.8 : ZM - 4 - rnd() * 5, r = 1.2 + rnd() * 1.3;
      p.push(copa(r, x, 2.6 + rnd() * 2, z, ['#1f5220', '#27602a', '#1b4a1e', '#2c6a2c'][i % 4], ['#4f9a3c', '#5ca646', '#468f38', '#68b04e'][i % 4]));
      p.push(copa(r * .7, x + r * .4, 3.2 + rnd() * 2, z + r * .3, ['#2f6f2a', '#2a6427'][i % 2], ['#7cbc58', '#6aae4a'][i % 2])); }
      mesh(scene, T.unir(p), std({ vertexColors: true, roughness: 1, map: F.follaje(), bumpMap: F.follaje(), bumpScale: .04 }), null, false); }

    /* ---------------- luz: sol de la tarde que entra por el lado abierto ---------------- */
    // sol bajo y dorado que entra por el lado abierto: sombras largas y cálidas; el cielo rellena las sombras de azul
    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x7a5a36, 0.38));
    const sol = new THREE.DirectionalLight(0xffc98a, 2.35); sol.position.set(-7, 5, 6); scene.add(sol.target);
    sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 25 }); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.02;
    scene.add(sol);
    const relleno = new THREE.DirectionalLight(0xbcd2ff, 0.28); relleno.position.set(3, 3, 14); scene.add(relleno);

    /* ---------------- personas: el garitero y el público ---------------- */
    function persona(ropa, pos, rotY) {
      const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = rotY || 0; scene.add(g);
      const c = ropa.camisa, pn = ropa.pantalon;
      const p = [[T.pelvisL(), pn, M([0, 1.0, 0])], [T.torsoL(), c, M([0, 1.04, 0])], [T.cabezaL(ropa.gorra == null ? null : ropa.gorra, ropa.pelo || T.PELO), null, M([0, 1.64, 0])]];
      [-1, 1].forEach(s => {
        p.push([T.musloL(), pn, M([s * 0.092, 0.9, 0])], [T.piernaL(), pn, M([s * 0.095, 0.46, 0])], [T.zapatoL(), null, M([s * 0.1, 0.085, 0])]);
        p.push([T.brazoSupL([c, c, c]), null, M([s * 0.19, 1.41, 0.012], [0, 0, s * 0.1])], [T.anteL(), T.PIEL, M([s * 0.22, 1.12, 0.02], [0, 0, s * 0.06])], [T.manoL(-s), null, M([s * 0.235, 0.85, 0.03], [Math.PI / 2, 0, 0])]);
      });
      mesh(g, T.unir(p), colM);
      return g;
    }
    mesh(scene, new THREE.BoxGeometry(0.06, 1.25, 0.7), std({ color: 0x6a4a2a, roughness: .8, map: concretoT }), V(1.0, 0.62, PINZ[1] - 0.2));      // tablero protector
    const garitero = persona({ camisa: 0xf2b705, pantalon: 0x2c3a52, gorra: 0x1a3a7a }, V(1.38, 0, PINZ[1] - 0.45), 2.21);
    const publico = [persona({ camisa: 0xe9edf2, pantalon: 0x4a5a6a, gorra: null }, V(-2.25, 0, ZM - 0.95), Math.PI - 0.15),
      persona({ camisa: 0xc62828, pantalon: 0x2c4672, gorra: 0x111216 }, V(2.6, 0, ZM - 1.05), Math.PI + 0.2),
      persona({ camisa: 0x2a8a5a, pantalon: 0x3a3a3a, gorra: null }, V(-3.4, 0, ZM - 1.2), Math.PI)];

    /* ---------------- la gallina del garitero: a veces se mete a la pista y camina de lado a lado ---------------- */
    const galG = new THREE.Group(), galCuerpo = new THREE.Group(), galCabeza = new THREE.Group(); galG.visible = false; scene.add(galG); galG.add(galCuerpo);
    {
      const PLUMA = 0x9b4a22, PLUMA2 = 0xc0702e, COLA = 0x1f2a1c, CRESTA = 0xd8202a, PICO = 0xe8b020, e = T.esf;
      mesh(galCuerpo, T.unir([
        [e(0.1, 0.095, 0.14, 18, 12), PLUMA, M([0, 0.2, 0], [-0.15, 0, 0])], [e(0.08, 0.08, 0.07, 14, 10), PLUMA2, M([0, 0.19, 0.08])],
        [e(0.05, 0.075, 0.05, 12, 8), PLUMA2, M([0, 0.29, 0.1], [0.3, 0, 0])],
        [e(0.025, 0.1, 0.055, 10, 8), COLA, M([0, 0.31, -0.13], [-0.5, 0, 0])], [e(0.022, 0.085, 0.05, 10, 8), COLA, M([0.035, 0.29, -0.12], [-0.45, 0, 0.3])], [e(0.022, 0.085, 0.05, 10, 8), COLA, M([-0.035, 0.29, -0.12], [-0.45, 0, -0.3])],
      ]), colM, null, false);
      galCabeza.position.set(0, 0.34, 0.12); galCuerpo.add(galCabeza);
      mesh(galCabeza, T.unir([
        [e(0.045, 0.045, 0.05, 14, 10), PLUMA2, M([0, 0, 0])],
        [e(0.012, 0.022, 0.012, 8, 6), CRESTA, M([0, 0.045, -0.016])], [e(0.013, 0.026, 0.013, 8, 6), CRESTA, M([0, 0.05, 0.006])], [e(0.012, 0.022, 0.012, 8, 6), CRESTA, M([0, 0.044, 0.027])],
        [e(0.012, 0.022, 0.01, 8, 6), CRESTA, M([0, -0.045, 0.04])],
        [new THREE.ConeGeometry(0.014, 0.04, 8), PICO, M([0, -0.004, 0.062], [Math.PI / 2, 0, 0])],
        [e(0.009, 0.009, 0.009, 8, 6), 0x111111, M([0.034, 0.012, 0.026])], [e(0.009, 0.009, 0.009, 8, 6), 0x111111, M([-0.034, 0.012, 0.026])],
      ]), colM, null, false);
    }
    const alaG = T.esf(0.022, 0.07, 0.1, 12, 8); alaG.translate(0, -0.045, 0);
    const alas = [-1, 1].map(sx => { const a = mesh(galCuerpo, alaG, std({ color: 0x7a3418, roughness: .85 }), V(sx * 0.09, 0.25, 0), false); return a; });
    const pataG = T.unir([[new THREE.CylinderGeometry(0.008, 0.007, 0.11, 6), 0xe0a020, M([0, -0.055, 0])], [new THREE.BoxGeometry(0.04, 0.008, 0.055), 0xe0a020, M([0, -0.11, 0.015])]]);
    const patas = [-1, 1].map(sx => mesh(galG, pataG, colM, V(sx * 0.035, 0.12, 0), false));
    const plumas = new OJ.Chispas(scene, 60, 0xb5652a, 0.085); plumas.mat.blending = THREE.NormalBlending;
    const gal = { on: false, x: 0, z: 3, v: 0, dir: 1, vel: 0.4, pica: 0, t: 0, huye: 0, hx: 0, hz: 0, hdx: 0, hdz: 0 };
    const galSnap = () => (gal.on && !gal.huye ? { x: gal.x, z: gal.z, v: gal.v } : null);
    function soltarGallina() {
      const lado = Math.random() < 0.5 ? -1 : 1;
      Object.assign(gal, { on: true, huye: 0, x: lado * 1.9, z: 0.6 + Math.random() * 5.2, dir: -lado, vel: 0.3 + Math.random() * 0.22, pica: 0, t: 0 });
      gal.v = gal.dir * gal.vel; galG.visible = true;
      if (!opt.demo) { OJ.snd.gallina(0.45); if (!st.vioGallina) { st.vioGallina = true; OJ.toast('🐔 ¡Ojo con la gallina! Rodando le puedes pegar; por el aire pasas por encima'); } }
    }
    game.gallina = soltarGallina; game.gal = gal;

    /* ---------------- bola de aluminio cepillado (con la concavidad para el dedo) ---------------- */
    const alumT = tex(512, 256, (g, w, h) => {
      g.fillStyle = '#c9ced4'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 2200; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,' + (rnd() * .18).toFixed(3) + ')' : 'rgba(60,64,70,' + (rnd() * .14).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 10 + rnd() * 60, 1); }
      for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(70,70,70,.25)'; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 3, 0, 6.3); g.fill(); }      // golpes de tantos juegos
    });
    const bolaG = new THREE.SphereGeometry(BR, 40, 28);
    const bolaSk = OJ.prog && OJ.prog.estilo('bolo.bola');
    const bolaM = new THREE.MeshPhysicalMaterial({ color: (bolaSk && bolaSk.color) || 0xffffff, map: alumT, metalness: 1, roughness: .32, clearcoat: .25, envMapIntensity: 1.3 });
    const alum = std({ color: 0xb9bfc6, metalness: .85, roughness: .4, map: alumT });
    [[-2.3, 8.7], [-2.15, 8.55], [-1.95, 8.75], [2.0, 8.6], [2.2, 8.8], [4.1, 8.7]].forEach(b => mesh(scene, bolaG, alum, V(b[0], BR, b[1])));

    /* ---------------- tablero de clavijas (la cuenta del chico) ---------------- */
    const tablero = new THREE.Group(); tablero.position.set(-1.05, 1.55, 3.2); tablero.rotation.y = 0.18; scene.add(tablero);
    mesh(scene, new THREE.CylinderGeometry(0.05, 0.05, 2.0, 12), std({ color: 0x2e3238, metalness: .5, roughness: .5 }), V(-1.05, 1.0, 3.15));
    const HUECOS = Math.max(opt.meta, 9);
    mesh(tablero, new THREE.BoxGeometry(0.42, 0.62, 0.04), std({ roughness: .6, map: tex(128, 192, (g, w, h) => {
      g.fillStyle = '#1f4fb0'; g.fillRect(0, 0, w, h); g.fillStyle = '#163a86'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
      g.fillStyle = '#0a1830';
      for (let j = 0; j < HUECOS; j++) for (let c = 0; c < 2; c++) { g.beginPath(); g.arc(w * (c ? 0.7 : 0.3), 14 + j * (h - 28) / (HUECOS - 1), 3, 0, 6.3); g.fill(); }
      g.fillStyle = EQ[0].c; g.fillRect(w * .3 - 10, 2, 20, 4); g.fillStyle = EQ[1].c; g.fillRect(w * .7 - 10, 2, 20, 4);
    }) }), V(0, 0, 0));
    const clavija = [0, 1].map(k => mesh(tablero, new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), std({ color: k ? 0xff4a5a : 0x5aa0ff, roughness: .4 }), V(0, 0, 0.03)));
    clavija.forEach(c => { c.rotation.x = Math.PI / 2; });
    function moverClavijas() {
      [0, 1].forEach(k => { const n = Math.min(st.pts[k], HUECOS - 1); clavija[k].position.set((k ? 0.7 : 0.3) * 0.42 - 0.21, 0.31 - (14 + n * (192 - 28) / (HUECOS - 1)) / 192 * 0.62, 0.03); });
    }

    /* ---------------- los tres palos: torneados y barnizados ---------------- */
    const ps = PALOS[(OJ.prog && OJ.prog.estilo('bolo.palos').id) || 'madera'] || PALOS.madera;
    const vetaT = tex(128, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let k = 0; k < 60; k++) { g.strokeStyle = 'rgba(' + (rnd() < .5 ? '40,40,40' : '200,200,200') + ',.5)'; g.lineWidth = 1 + rnd() * 2; const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, h * .3, x - 6, h * .6, x + 3, h); g.stroke(); } });
    const paloT = tex(128, 512, (g, w, h) => {
      g.fillStyle = ps.base; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 46; k++) { g.strokeStyle = ps.vetas; g.globalAlpha = .2 + rnd() * .3; g.lineWidth = 1 + rnd() * 2; const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, h * .3, x - 6, h * .6, x + 3, h); g.stroke(); }
      g.globalAlpha = 1;
      if (ps.rayas) for (let y = 0; y < h; y += 64) { g.fillStyle = ps.banda; g.fillRect(0, y, w, 26); }
      else if (ps.tri) { g.fillStyle = ps.banda; g.fillRect(0, h * .5, w, h * .25); g.fillStyle = ps.banda2; g.fillRect(0, h * .75, w, h * .25); }
      else { g.fillStyle = ps.banda; g.fillRect(0, 0, w, h * .1); g.fillRect(0, h * .9, w, h * .1); if (ps.banda2) { g.fillStyle = ps.banda2; g.fillRect(0, h * .1, w, h * .03); g.fillRect(0, h * .87, w, h * .03); } }
      for (let k = 0; k < 30; k++) { g.fillStyle = 'rgba(60,40,20,' + (rnd() * .2).toFixed(2) + ')'; g.fillRect(rnd() * w, h * (.82 + rnd() * .18), 2 + rnd() * 6, 1 + rnd() * 3); }      // golpes contra la arena
    });
    const paloM = new THREE.MeshPhysicalMaterial({ map: paloT, bumpMap: vetaT, bumpScale: 0.004, roughness: ps.metal ? .25 : .45, metalness: ps.metal ? .85 : 0, clearcoat: .7, clearcoatRoughness: .25,
      emissive: ps.brilla ? 0xffffff : 0x000000, emissiveMap: ps.brilla ? paloT : null, emissiveIntensity: ps.brilla ? .5 : 1 });
    const doradoM = new THREE.MeshPhysicalMaterial({ color: 0xffd34d, metalness: 1, roughness: .2, clearcoat: 1, clearcoatRoughness: .1, emissive: 0x4a3000, envMapIntensity: 1.6 });
    // perfil del palo: base ancha, cuerpo apenas cónico y la punta redondeada
    const paloG = new THREE.LatheGeometry([[0.0001, 0], [PR, 0], [PR, 0.012], [PR * 0.97, 0.06], [PR * 0.93, PL * 0.5], [PR * 0.9, PL - 0.045], [PR * 0.8, PL - 0.014], [PR * 0.55, PL - 0.003], [0.0001, PL]].map(a => new THREE.Vector2(a[0], a[1])), 36);
    const palos = PINZ.map(z => { const g = new THREE.Group(); g.position.set(0, 0, z); scene.add(g); const m = mesh(g, paloG, paloM); m.castShadow = true; g.userData.m = m; return g; });
    const brilloOro = sprite(scene, 0xffd34d, V(0, 0.75, PINZ[0]), 0.5, 0, true);
    const ejeTmp = V();
    // sombras de contacto (manchas suaves) bajo los palos y la bola: los asientan en la arena
    const blobT = tex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(.6, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const blobM = new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const blobG = new THREE.PlaneGeometry(1, 1);
    const sombras = PINZ.map(z => { const b = mesh(scene, blobG, blobM, V(0, 0.01, z), false); b.rotation.set(-Math.PI / 2, 0, 0); b.scale.set(0.16, 0.16, 1); return b; });
    function ponerSombra(i, th, dx, dz, x, y, z) {
      const b = sombras[i], k = Math.sin(th), a = 1 + y * 1.5;
      b.position.set(x + dx * PL * 0.5 * k, 0.01, z + dz * PL * 0.5 * k); b.rotation.set(-Math.PI / 2, 0, Math.atan2(-dx, -dz)); b.scale.set(0.16 * a, (0.16 + PL * k) * a, 1);
    }
    /* el palo i: inclinado th hacia (dx, dz), con la base en (x, y, z) (por defecto, en su sitio) */
    function ponerPalo(i, th, dx, dz, x, y, z) {
      x = x || 0; y = y || 0; if (z == null) z = PINZ[i];
      palos[i].position.set(x, y, z);
      ejeTmp.set(dz, 0, -dx); if (ejeTmp.lengthSq() < 1e-6) ejeTmp.set(1, 0, 0); ejeTmp.normalize(); palos[i].quaternion.setFromAxisAngle(ejeTmp, th); ponerSombra(i, th, dx, dz, x, y, z);
    }

    /* ---------------- banderín del viento ---------------- */
    mesh(scene, new THREE.CylinderGeometry(0.018, 0.022, 2.2, 8), std({ color: 0xd9dde2, metalness: .8, roughness: .3 }), V(1.12, 1.1, -8.3));
    const banG = new THREE.PlaneGeometry(0.62, 0.36, 18, 6); banG.translate(0.31, 0, 0);
    const banBase = banG.attributes.position.array.slice();
    const bandera = mesh(scene, banG, std({ side: THREE.DoubleSide, roughness: .85, map: tex(128, 64, (g, w, h) => {
      g.fillStyle = '#ff6a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 16, h);
    }) }), V(1.12, 2.0, -8.3), false);

    /* ---------------- el camuro: amarrado a un poste con su letrero; al final se va con el ganador ---------------- */
    const CX = 1.42, CZ = 1.0, PX = 1.6, PZ = 0.28;
    const maderaM = OJ.matFoto('1k/weathered_planks', 1, { roughness: 1, normalScale: 1.3, color: 0xd9c9b4 });
    mesh(scene, F.uvM(new THREE.CylinderGeometry(0.05, 0.062, 1.42, 12), 0.4, 1.42, 0.9), maderaM, V(PX, 0.71, PZ));
    mesh(scene, new THREE.BoxGeometry(0.06, 0.05, 0.05), maderaM, V(PX, 0.18, PZ + 0.06));      // la estaca donde va amarrada la soga
    const letreroM = F.matPintado('1k/weathered_planks', (g, w, h, foto) => {
      if (!foto) { g.fillStyle = '#6a5038'; g.fillRect(0, 0, w, h); }
      g.globalCompositeOperation = 'multiply'; g.fillStyle = '#d9b98a'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const linea = (t, y, px, c) => { g.font = '800 ' + px + 'px "Baloo 2", "Arial Black", sans-serif'; g.strokeStyle = 'rgba(30,16,6,.85)'; g.lineWidth = px * .14; g.strokeText(t, w / 2, y); g.fillStyle = c; g.fillText(t, w / 2, y); };
      g.save(); g.scale(1, 2.2); linea('¡Se juega', h * .27 / 2.2, 150, '#fff4d6'); linea('el camuro!', h * .7 / 2.2, 165, '#ffd23a'); g.restore();
      g.fillStyle = 'rgba(30,18,8,.5)'; [[.05, .1], [.95, .1], [.05, .9], [.95, .9]].forEach(q => { g.beginPath(); g.arc(w * q[0], h * q[1], 12, 0, 6.3); g.fill(); });      // clavos
    }, { normalScale: 1.2, roughness: 1 });
    { const L = mesh(scene, new THREE.BoxGeometry(0.72, 0.33, 0.03), [maderaM, maderaM, maderaM, maderaM, letreroM, maderaM], V(PX - 0.05, 1.22, PZ + 0.07)); L.rotation.y = -0.18; }
    const camuro = OJ.Camuro3D ? OJ.Camuro3D({ escala: 0.82, mudo: !!opt.demo }) : null;
    const cam0 = { quieto: 4, fin: null };
    let soga = null;
    if (camuro) {
      camuro.g.position.set(CX, 0, CZ); camuro.g.rotation.y = -0.55; scene.add(camuro.g);
      // la soga: tramos que cuelgan entre la estaca y el collar
      const sogaM = std({ color: 0x9a7a4a, roughness: .95 }), sogaG = new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true);
      soga = []; for (let i = 0; i < 10; i++) soga.push(mesh(scene, sogaG, sogaM, V(), false));
      // sombra de contacto: el camuro queda lejos de la zona de sombras nítidas
      const sb = mesh(scene, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(30,18,8,.55)'); gr.addColorStop(.6, 'rgba(30,18,8,.25)'); gr.addColorStop(1, 'rgba(30,18,8,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), V(CX, 0.012, CZ), false);
      sb.rotation.x = -Math.PI / 2; sb.scale.set(0.5, 0.95, 1); camuro.sombra = sb;
    }
    const _a = V(), _b = V(), _c = V(), _up = V(0, 1, 0);
    function ponerSoga() {
      if (!soga) return;
      _a.set(PX + 0.02, 0.2, PZ + 0.09); camuro.collar.getWorldPosition(_b);
      const d = _a.distanceTo(_b), cae = Math.max(0.02, 0.9 - d) * 0.45;
      let px = _a.x, py = _a.y, pz = _a.z;
      soga.forEach((s, i) => {
        const u = (i + 1) / soga.length, x = _a.x + (_b.x - _a.x) * u, z = _a.z + (_b.z - _a.z) * u, y = Math.max(0.012, _a.y + (_b.y - _a.y) * u - cae * 4 * u * (1 - u));
        _c.set(x - px, y - py, z - pz); const l = _c.length() || 1e-4;
        s.position.set((x + px) / 2, (y + py) / 2, (z + pz) / 2); s.scale.set(1, l, 1); s.quaternion.setFromUnitVectors(_up, _c.multiplyScalar(1 / l));
        px = x; py = y; pz = z;
      });
    }

    /* ---------------- público realista (OJ.Gente): baila cuando alguien gana; el ganador recibe el camuro ---------------- */
    const ZP = ZM - 1.05;
    const gente = F.multitud(scene, [
      { m: 'campesina', x: -2.3, z: ZP, ry: 0.15, alto: 1.62 }, { m: 'abe_anciano', x: -3.35, z: ZP - 0.25, ry: 0.3, alto: 1.66 },
      { m: 'timmy_nino', x: 1.95, z: ZP + 0.1, ry: -0.2, alto: 1.18 }, { m: 'martha_anciana', x: 2.75, z: ZP - 0.15, ry: -0.25, alto: 1.6 },
      { m: 'megan', x: 3.7, z: ZP, ry: -0.35, alto: 1.68 }, { m: 'abe_anciano', x: -1.35, z: ZP - 0.35, ry: 0.1, alto: 1.74, vel: 0.9 },
      { m: 'campesina', x: 4.55, z: ZP - 0.3, ry: -0.5, alto: 1.7, vel: 1.1 }, { m: 'megan', x: -4.3, z: ZP - 0.2, ry: 0.45, alto: 1.6, vel: 0.95 },
      { m: 'remy', x: 0.8, z: ZLIN - 0.1, ry: 0.45, fijo: true, gana: 0 }, { m: 'claire', x: 0.8, z: ZLIN - 0.1, ry: 0.45, fijo: true, gana: 1 },
    ], ['quieto', 'saludar', 'llorar', 'samba', 'hiphop', 'dance', 'capoeira'], M2 => {
      publico.forEach(g => { g.visible = false; });
      M2.lista.forEach(p => { if (p.def.fijo) p.g.visible = false; });
    });
    game.gente = gente;
    let ovacion = 0;
    function saludan() { if (!gente.listo || st.fin) return; gente.lista.forEach(p => { if (!p.def.fijo && Math.random() < .8) p.hacer('saludar', { vueltas: 1, mezcla: .2 }); }); ovacion = 1.7; }

    /* ---------------- bola en juego, guía y efectos ---------------- */
    const bola = mesh(scene, bolaG, bolaM, V(0, 1, 9));
    mesh(bola, new THREE.CircleGeometry(0.021, 20), std({ color: 0x1c1d20, roughness: .95 }), V(0, 0, BR + 0.0008), false);      // la concavidad para el dedo
    mesh(bola, new THREE.TorusGeometry(0.021, 0.0035, 8, 24), std({ color: 0x8a9098, metalness: 1, roughness: .4 }), V(0, 0, BR - 0.0005), false);
    const sombraBola = mesh(scene, blobG, blobM, V(0, 0.011, 9), false); sombraBola.rotation.x = -Math.PI / 2;
    const huellaT = tex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(92,70,42,.95)'); gr.addColorStop(.45, 'rgba(110,86,54,.75)'); gr.addColorStop(.62, 'rgba(150,122,84,.3)'); gr.addColorStop(.78, 'rgba(246,232,200,.6)'); gr.addColorStop(1, 'rgba(246,232,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const huella = mesh(scene, new THREE.CircleGeometry(0.17, 28), new THREE.MeshBasicMaterial({ map: huellaT, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), V(0, 0.012, 0), false);
    huella.rotation.x = -Math.PI / 2;
    const estela = []; for (let i = 0; i < 8; i++) estela.push(sprite(scene, 0xffffff, V(0, -5, 0), 0.11 - i * 0.01, 0, true));
    const histo = [];
    const vuelta = mesh(scene, bolaG, bolaM, V(1.05, BR, ZM)); vuelta.visible = false;      // la bola que devuelve el garitero
    const NG = 30, guiaG = new THREE.SphereGeometry(0.03, 8, 8);
    const guia = []; for (let i = 0; i < NG; i++) { const m = mesh(scene, guiaG, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, toneMapped: false }), null, false); m.visible = false; guia.push(m); }
    const aroCae = mesh(scene, new THREE.RingGeometry(0.07, 0.1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), V(0, 0.01, 0), false);
    aroCae.rotation.x = -Math.PI / 2;
    const chispas = new OJ.Chispas(scene, 160, 0xffd34d, 0.07), rojas = new OJ.Chispas(scene, 90, 0xff4a5a, 0.06), arena = new OJ.Chispas(scene, 110, 0xb89a6a, 0.06);
    arena.mat.blending = THREE.NormalBlending;
    const astillas = new OJ.Chispas(scene, 36, 0xf2dcae, 0.045); astillas.mat.blending = THREE.NormalBlending;      // astillas de madera cuando la bola le pega a un palo
    const humo = []; for (let i = 0; i < 16; i++) { const s = sprite(scene, 0xd8c8a4, V(0, -5, 0), 0.3, 0, false); s.userData.v = V(); humo.push(s); }
    let humoV = 0, shake = 0, lentoT = 0, focoT = 0, salto = 0, levantar = 0;
    function polvo(x, z, f) {
      humo.forEach(s => { s.position.set(x + (Math.random() - .5) * .2, 0.05 + Math.random() * .05, z + (Math.random() - .5) * .2); s.userData.v.set((Math.random() - .5) * f, (.25 + Math.random() * .5) * f, (Math.random() - .5) * f); s.scale.setScalar(.12 * f + .08); });
      humoV = 1;
      arena.explotar(V(x, 0.05, z), V(0, 1.2 * f, 0), .2, 1.4 * f, .8);
    }
    function sonar(e, p) {
      if (e.tipo === 'gallina' && gal.on) {        // ¡le pegó a la gallina! sale volando entre plumas
        gal.huye = 0.001; gal.hx = gal.x; gal.hz = gal.z; gal.hdx = gal.x >= 0 ? 0.8 : -0.8; gal.hdz = -1;
        plumas.explotar(V(gal.x, 0.25, gal.z), V(0, 0.6, 0), 0.6, 2.2, 1.6);
        if (!opt.demo) { OJ.snd.gallina(1); OJ.vib(40); }
      }
      if (e.tipo === 'arena' && p) { polvo(p[0], p[2], clamp(e.f / 6, .5, 1.6)); huella.position.set(p[0], 0.012, p[2]); huella.material.opacity = .85; }
      if (e.tipo === 'palo' && p) astillas.explotar(V(p[0], Math.max(p[1], 0.1) + 0.1, p[2] - 0.08), V(0, 1.5, -1.1), .4, 2.2, .7);
      if (opt.demo) return;
      if (e.tipo === 'arena') { OJ.snd.greda(); OJ.vib(18); }
      else if (e.tipo === 'borde') OJ.snd.banda(e.f);
      else if (e.tipo === 'tabla') { OJ.snd.tabla(); OJ.vib(25); }
      else if (e.tipo === 'palo') { OJ.snd.tabla(); OJ.snd.ficha(); OJ.vib(30); }
      else if (e.tipo === 'suelo') OJ.snd.ficha();
    }

    /* ---------------- estado ---------------- */
    const st = { pts: [0, 0], ronda: 1, inicia: 0, turno: 0, tiros: [0, 0], fase: 'apunta', t: 0, fn: null, iaT: 1.0, modo: 'piso',
      arr: false, sx: 0, sy: 0, px: 0, py: 0, camino: [], pot: 0, aim: 0, ef: 0, tt: 0, sim: null, vi: 0, evi: 0, fin: false, golpe: false,
      viento: 0, especial: null, dorado: 1, chuza: [false, false], repe: null, reto: null, gal: null, vioGallina: false };
    game.st = st;
    let aprendido = OJ.store.get('bolo.tiros', 0);
    const roce = () => (st.especial && ESPECIALES[st.especial].roce) || ROCE;

    /* ---------------- marcador ---------------- */
    let hud = null; const R = {};
    if (!opt.demo) {
      hud = OJ.el('div', 'hud tejo-hud bolo-hud', `
        <div class="tj-top">
          <div class="marc"><div class="marc-l" data-r="l"><i class="band"></i><b data-r="s0">0</b></div><div class="marc-c"><span>🎳</span><b>${opt.meta}</b></div><div class="marc-r" data-r="r"><b data-r="s1">0</b><i class="band"></i></div></div>
          <div class="marc-n"><button class="ic" data-a="pausa" aria-label="Menú">☰</button><span data-r="n0">${nombres[0]}</span><span class="marc-ronda" data-r="ronda"></span><span data-r="n1">${nombres[1]}</span><span class="tejos-rest" data-r="rest"></span></div>
          <div class="turno tj-turno" data-r="turno"></div>
          <div class="bol-chips" data-r="chips"></div>
        </div>
        <div class="tuto oculto" data-r="tuto"><div class="tuto-mano">👆</div><div class="tuto-t"><b>1.</b> Desliza la bola hacia los palos y suelta<br><b>2.</b> Poquita fuerza: va <i>rodando</i><br><b>3.</b> Mucha fuerza: va <i>por el aire</i><br><b>✦</b> Haz una curva y sale con efecto</div></div>
        <div class="hud-bot">
          <div class="lbl"><span data-r="modoT">Fuerza</span><span data-r="regla"></span></div>
          <div class="bar bolo-bar" data-r="barra"><i data-r="bar"></i><s class="zp">➝ rodando</s><s class="za">⤴ por el aire</s><em data-r="marca">palos</em><em data-r="marca2">palos</em></div>
          <div class="ayuda" data-r="ayuda"></div>
        </div>`);
      OJ.ui.appendChild(hud);
      hud.querySelectorAll('[data-r]').forEach(e => { R[e.dataset.r] = e; });
      hud.querySelector('[data-a="pausa"]').onclick = () => OJ.app.pausa(game);
    }
    const humano = () => st.fase === 'apunta' && !esIA(st.turno) && !st.fin;
    const rol = t => (t === st.inicia ? 'postor' : 'matador');
    const textoViento = () => { const a = Math.abs(st.viento); return a < 0.08 ? 'en calma' : (st.viento < 0 ? '←' : '→') + ' ' + (a < 0.35 ? 'suave' : a < 0.7 ? 'medio' : 'fuerte'); };
    const textoRegla = ef => (ef ? 'Efecto ' + (ef > 0 ? 'a la derecha ↷' : 'a la izquierda ↶') : st.fase === 'apunta' && !st.arr ? 'Suave: rueda · fuerte: vuela' : st.modo === 'aire' ? 'Por el aire cuentan todos los palos' : 'Rodando: de adelante hacia atrás');
    function pintar() {
      moverClavijas();
      if (!hud) return;
      R.s0.textContent = st.pts[0]; R.s1.textContent = st.pts[1]; R.ronda.textContent = 'Ronda ' + st.ronda;
      R.l.classList.toggle('on', st.turno === 0 && !st.fin); R.r.classList.toggle('on', st.turno === 1 && !st.fin);
      const quedan = POR_RONDA - st.tiros[st.turno];
      R.turno.textContent = st.fin ? '' : (esIA(st.turno) ? 'Lanza la máquina' : opt.modo === 'ia' ? 'Te toca lanzar' : 'Lanza ' + nombres[st.turno]) + ' · ' + rol(st.turno);
      R.turno.style.background = EQ[st.turno].c;
      R.rest.style.color = st.turno ? '#ff8f98' : '#8fb8ff';
      R.rest.innerHTML = st.fin ? '' : Array.from({ length: POR_RONDA }, (_, i) => `<i class="${i < quedan ? 'q' : ''}"></i>`).join('');
      const chips = [];
      if (!st.fin) {
        if (st.especial) { const e = ESPECIALES[st.especial]; chips.push(`<span class="oro">${e.ico} ${e.nom}: ${e.d.toLowerCase()}</span>`); }
        chips.push(`<span>🌬️ Viento ${textoViento()}</span>`);
        if (st.reto) { const rt = RETOS[st.reto]; chips.push(`<span class="reto">🎯 ${rt.t} +${rt.b}</span>`); }
        if (st.especial !== 'oro') chips.push('<span class="oro">✨ Dorado +1</span>');
        if (gal.on && !gal.huye) chips.push('<span>🐔 Gallina en la pista</span>');
        if (st.chuza[st.turno]) chips.push('<span class="fuego">🔥 Otra chuza es racha: +2</span>');
      }
      R.chips.innerHTML = chips.join('');
      R.regla.textContent = textoRegla(st.fase === 'apunta' ? 0 : st.ef);
      // solo en fácil se marca en la barra la fuerza que llega a los palos (rodando y por el aire)
      const marcas = opt.modo === 'ia' && opt.dif === 0;
      R.marca.style.left = (potDe('piso', velPalos('piso', roce())) * 100).toFixed(1) + '%'; R.marca2.style.left = (potDe('aire', velPalos('aire', roce())) * 100).toFixed(1) + '%';
      R.marca.classList.toggle('oculto', !marcas); R.marca2.classList.toggle('oculto', !marcas);
      pintarModo();
      R.ayuda.textContent = humano() ? 'Desliza la bola hacia los palos' : '';
      R.ayuda.classList.toggle('late', humano());
      R.tuto.classList.toggle('oculto', !(humano() && aprendido < 3));
    }
    const pon = (el, t) => { if (el.textContent !== t) el.textContent = t; };      // solo toca el texto si cambia
    function pintarModo() {
      if (!hud) return;
      const enJuego = st.fase === 'vuelo' || (st.fase === 'apunta' && st.arr && st.pot > 0.02);
      R.barra.classList.toggle('aire', st.modo === 'aire' && enJuego);
      pon(R.modoT, enJuego ? (st.modo === 'aire' ? '⤴ Por el aire' : '➝ Rodando') : 'Fuerza');
    }
    function sumar(eq, n) {
      st.pts[eq] += n;
      if (hud) { const p = eq ? R.s1 : R.s0; p.classList.remove('sube'); void p.offsetWidth; p.classList.add('sube'); }
    }
    /* El palo dorado (o los tres, en la ronda de palos de oro) y la arena (más oscura cuando está pesada) */
    function pintarPalos() {
      palos.forEach((g, i) => { g.userData.m.material = st.especial === 'oro' || i === st.dorado ? doradoM : paloM; });
      arenaM.color.setHex(st.especial === 'pesada' ? 0xb3a58e : 0xffffff);
    }
    function nuevoViento() {
      const fuerte = st.especial === 'vendaval';
      st.viento = st.ronda === 1 && st.tiros[0] + st.tiros[1] === 0 ? 0 : (Math.random() < (fuerte ? 0 : 0.3) ? 0 : (Math.random() < .5 ? -1 : 1) * (fuerte ? 0.65 + Math.random() * 0.35 : 0.1 + Math.random() * 0.55));
    }
    function nuevaRonda() {
      const lista = Object.keys(ESPECIALES).filter(k => k !== st.especial);
      st.especial = st.ronda === 1 ? null : Math.random() < 0.7 ? lista[Math.floor(Math.random() * lista.length)] : null;
      st.dorado = Math.floor(Math.random() * 3);
      const retos = Object.keys(RETOS).filter(k => k !== st.reto && !(st.especial === 'piso2' && k === 'chuzaAire') && !(st.especial === 'aire2' && k === 'rodando2'));
      st.reto = retos[Math.floor(Math.random() * retos.length)];
      pintarPalos();
      const rt = RETOS[st.reto];
      if (!opt.demo && st.ronda > 1) {
        if (st.especial) { const e = ESPECIALES[st.especial]; OJ.gran(e.ico + ' ' + e.nom, e.d + ' · 🎯 ' + rt.t, e.color, 2300); }
        else OJ.gran('🎯 ' + rt.t, 'Reto del garitero: +' + rt.b, '#9dff6a', 1900);
      }
    }

    /* ---------------- flujo ---------------- */
    function espera(seg, fn) { st.fase = 'espera'; st.t = seg; st.fn = fn; }
    function tomarBola() {
      bola.visible = true; st.fase = 'apunta'; st.arr = false; st.pot = 0; st.aim = 0; st.ef = 0; st.golpe = false; st.modo = 'piso';
      st.iaT = opt.demo ? 0.9 : 1.0; if (hud) R.bar.style.width = '0%';
      huella.material.opacity = 0;
      nuevoViento();
      const hechos = (st.ronda - 1) * POR_RONDA * 2 + st.tiros[0] + st.tiros[1];
      if (!gal.on && hechos >= 2 && Math.random() < 0.28) soltarGallina();
      pintar();
    }
    const desde = V(), manoP = V(), rayo = V(), prev = V(), qTmp = new THREE.Quaternion();
    function lanzar(modo, phi, s, ef) {
      st.modo = modo; st.ef = ef || 0; desde.copy(bola.position); prev.copy(bola.position); histo.length = 0; st.gal = galSnap();
      st.sim = simular(modo, phi, s, true, st.ef, st.viento, roce(), st.gal); st.vi = 0; st.evi = 0; st.fase = 'vuelo'; st.golpe = false;
      guia.forEach(m => { m.visible = false; }); aroCae.material.opacity = 0;
      if (!opt.demo) { OJ.snd.silbido(); OJ.vib(15); }
      pintar();
      if (hud) { R.ayuda.textContent = ''; R.ayuda.classList.remove('late'); R.tuto.classList.add('oculto'); R.bar.style.width = Math.round(clamp(potDe(modo, s), 0, 1) * 100) + '%'; }      // la barra muestra la fuerza del tiro (también la de la máquina)
    }
    /* Lo que vale un tiro con las reglas del momento */
    function valorDe(res, eq, ef) {
      let n = res.validos; const x = [];
      const rt = st.reto && RETOS[st.reto], reto = !!(rt && rt.ok(res, ef || 0));
      if (!n) return { v: 0, x, reto: false };
      if (st.especial !== 'oro' && res.cuentan[st.dorado]) { n += 1; x.push('palo dorado +1'); }
      let mult = 1;
      if (st.especial === 'oro') { mult = 2; x.push('palos de oro x2'); }
      if (st.especial === 'aire2' && res.modo === 'aire') { mult = 2; x.push('aire x2'); }
      if (st.especial === 'piso2' && res.modo === 'piso') { mult = 2; x.push('rodada x2'); }
      let v = n * mult;
      if (res.validos === 3 && eq != null && st.chuza[eq]) { v += 2; x.push('racha +2'); }
      if (reto) { v += rt.b; x.push('🎯 reto +' + rt.b); }
      return { v, x, reto };
    }
    /* La máquina prueba muchos tiros con la misma física (con el viento y la arena del momento) y escoge según su nivel */
    function lanzarIA() {
      const d = opt.demo ? 1 : opt.dif, cand = [];
      for (let k = 0; k < 40; k++) {
        const modo = st.especial === 'aire2' ? (k % 4 ? 'aire' : 'piso') : st.especial === 'piso2' ? (k % 4 ? 'piso' : 'aire') : (k % 2 ? 'aire' : 'piso');
        const b = velPalos(modo, roce()), ef = Math.random() < 0.25 ? (Math.random() - .5) * 0.8 : 0;
        const phi = OJ.gauss() * 0.008 - (modo === 'aire' ? st.viento * 0.045 : 0) - ef * (modo === 'aire' ? 0.03 : 0.04);
        const s = b + (modo === 'aire' ? OJ.gauss() * 0.4 : 0.5 + Math.random() * 2.5);
        cand.push({ modo, phi, s, ef, val: valorDe(simular(modo, phi, s, false, ef, st.viento, roce(), galSnap()).res, null, ef).v });
      }
      cand.sort((a, b) => b.val - a.val);
      const c = cand[Math.floor(Math.random() * Math.max(1, cand.length * IA_TOP[d]))];
      lanzar(c.modo, c.phi + OJ.gauss() * IA_ANG[d], c.s + OJ.gauss() * IA_VEL[d] * (c.modo === 'aire' ? 1 : 1.6), c.ef);
    }
    function resolver() {
      const r = st.sim.res, eq = st.turno, n = r.validos, val = valorDe(r, eq, st.ef), extra = val.x.length ? ' · ' + val.x.join(' · ') : '';
      const uy = !r.caidos && !r.gallina && r.cerca < BR + PR + 0.1;
      if (val.v > 0) sumar(eq, val.v);
      if (!opt.demo && !esIA(eq) && OJ.prog) { if (n) OJ.prog.evento('bolo.palos', n); if (n === 3) OJ.prog.evento('bolo.tres'); }
      if (!opt.demo) {
        if (n === 3) { OJ.gran(st.chuza[eq] ? '¡Racha de chuzas!' : '¡Chuza!', '+' + val.v + ' · ' + dicho('chuza') + extra, '#ffe14d', 2300); OJ.snd.gana(); OJ.snd.publico(1); OJ.vib(140); OJ.destello('#fff2c0', .35); }
        else if (r.gallina && !n) OJ.gran('¡La gallina!', dicho('gallina'), '#ffffff', 1900);
        else if (uy) { OJ.gran('¡Uy!', dicho('uy'), '#ffffff', 1500); OJ.snd.uy(); }
        else if (n > 0) OJ.gran(n === 2 ? '¡Dos palos!' : '¡Un palo!', '+' + val.v + (r.caidos > n ? ' · los demás no valen' : ' · ' + dicho('uno')) + extra, '#ffffff', 1700);
        else if (r.caidos) OJ.gran('¡No vale!', r.tabla ? 'Rodando, el rebote del matachero no cuenta' : 'Rodando solo cuentan de adelante hacia atrás', '#ff9a9a', 1900);
        else OJ.gran(r.fuera === 'carril' ? 'Al carril de al lado' : r.fuera === 'largo' ? 'Se pasó' : r.corto ? 'Corta' : 'Nada', r.corto ? 'Le faltó fuerza: desliza más largo' : r.fuera === 'largo' ? 'Mucha fuerza: desliza más corto' : dicho('nada'), '#ffffff', 1500);
      }
      st.chuza[eq] = n === 3;
      if (val.reto && !opt.demo) { OJ.snd.punto(); if (n < 3) OJ.snd.publico(0.5); }
      if (uy) salto = Math.max(salto, 0.35);
      if (n === 3) { saludan(); if (camuro) camuro.balar(); }
      if (n === 3) { salto = 1; const pc = V(0, 0.4, PINZ[1]); chispas.explotar(pc, V(0, 2, 1), .8, 3, 1.2); rojas.explotar(pc, V(0, 1.6, 1), .5, 2.4, 1); shake = 0.04; }
      pintar();
      const seguir = () => espera(n === 3 ? 0.8 : 1.25, () => {
        levantar = 1;                              // el garitero levanta los palos y devuelve la bola
        vuelta.visible = true; vuelta.userData.t = 0;
        if (!opt.demo) OJ.snd.tabla();
        despues(eq);
      });
      // ¡chuza!: repetición en cámara lenta desde un lado
      if (n === 3 && st.sim.kImp >= 0 && !opt.demo && !esIA(eq)) { st.repe = { i: Math.max(0, st.sim.kImp - 36), fin: st.sim.bp.length / 3 - 1, fn: seguir }; st.fase = 'repe'; }
      else seguir();
    }
    function despues(eq) {
      st.tiros[eq]++;
      if (st.pts[eq] >= opt.meta) return espera(0.6, () => terminar(eq));
      if (st.tiros[0] + st.tiros[1] >= POR_RONDA * 2) { st.tiros = [0, 0]; st.inicia = 1 - st.inicia; st.ronda++; st.turno = st.inicia; nuevaRonda(); }
      else st.turno = 1 - eq;
      espera(0.45, tomarBola);
    }
    /* Fin del chico: el camuro se suelta del poste y va trotando hasta el ganador, que lo recibe; el público baila.
       Si ganas tú: «¡Te ganaste el camuro!». Después sale la pantalla final. */
    function terminar(eq) {
      st.fin = true; st.fase = 'fin'; bola.visible = false; pintar();
      if (opt.demo) return;
      const gano = opt.modo !== 'ia' || eq === 0;
      gano ? OJ.snd.gana() : OJ.snd.pierde();
      const tuyo = !esIA(eq);
      const titulo = opt.modo === 'ia' ? (eq === 0 ? '¡Te ganaste el camuro!' : 'La máquina se ganó el camuro') : '¡' + nombres[eq] + ' se ganó el camuro!';
      const final = () => OJ.app.final({ juego: 'bolo', gano: opt.modo === 'ia' ? eq === 0 : null, titulo, marcador: [[nombres[0], st.pts[0]], [nombres[1], st.pts[1]]], opt });
      cam0.fin = { eq, t: 0, llego: -1, final, hecho: false };
      if (tuyo && OJ.prog && OJ.prog.evento) OJ.prog.evento('bolo.camuro');
      if (gente.listo) {
        gente.lista.forEach(p => { if (p.def.fijo) { p.g.visible = p.def.gana === eq; if (p.g.visible) p.hacer('saludar', { vueltas: 1, mezcla: 0 }); } });
        gente.bailar();
      }
      salto = 1;
      if (soga) soga.forEach(s => { s.visible = false; });
      if (camuro) { camuro.mirar(null); camuro.balar(); camuro.irA(CX - 0.02, ZLIN - 0.25, () => { cam0.fin.llego = cam0.fin.t; camuro.girarA(-0.3); camuro.celebrar(true); }, true); }
      else cam0.fin.llego = 0;
      const yo = opt.modo === 'ia' && eq === 0;
      OJ.gran(titulo, yo ? 'El camuro es tuyo: ¡a celebrar!' : tuyo ? 'Se lo lleva para la finca' : 'Será en la revancha', tuyo ? '#ffe14d' : '#ffffff', 3200);
      if (tuyo) { OJ.snd.publico(1); OJ.destello('#fff2c0', .3); }
    }
    /* La secuencia del final (cámara que sigue al camuro y luego muestra al ganador con su premio) */
    function animarFin(dt) {
      const f = cam0.fin; f.t += dt;
      if (f.llego >= 0) {
        if (f.t - f.llego > 1.2 && !f.salta) { f.salta = true; if (gente.listo) gente.lista.forEach(p => { if (p.def.fijo && p.g.visible) p.bailar(); }); }
        if (!f.hecho && f.t - f.llego > 3.4) { f.hecho = true; f.final(); }
      } else if (!f.hecho && f.t > 9) { f.hecho = true; f.final(); }
      if (f.llego < 0 && camuro) { const c = camuro.g.position; camPD.set(1.75, 1.6, ZLIN + 4.4); camLD.set(c.x * 0.6 + 0.4, 0.6, c.z); }      // el camuro viene trotando hacia la cámara
      else { camPD.set(1.3, 1.5, ZLIN + 4.4); camLD.set(1.12, 0.78, ZLIN - 0.3); }
    }

    /* ---------------- entrada: deslizar la bola hacia los palos (una curva del dedo le da efecto) ---------------- */
    function gesto() {
      const dx = st.px - st.sx, dy = st.sy - st.py, L = Math.hypot(dx, dy);
      st.pot = clamp(dy / (OJ.H * 0.4), 0, 1);
      st.aim = dy > 8 ? clamp(Math.atan2(dx, dy) / 0.7, -1, 1) : 0;
      let dev = 0;
      if (L > 30) for (const q of st.camino) { const d = ((q[0] - st.sx) * (st.py - st.sy) - (q[1] - st.sy) * (st.px - st.sx)) / L; if (Math.abs(d) > Math.abs(dev)) dev = d; }
      const e = clamp(dev / (OJ.W * 0.08), -1, 1);
      st.ef = Math.abs(e) < 0.15 ? 0 : e;
    }
    /* El tiro que sale del dedo: la fuerza decide si va rodando o por el aire; el pulso hace temblar un poco la puntería
       y la fuerza (sin cambiar de modo: eso lo decide el dedo) */
    function valores() {
      const sw = PULSO[opt.modo === 'ia' ? opt.dif : 1], modo = modoDe(st.pot);
      const phi = st.aim * 0.06 + Math.sin(st.tt * 2.1) * sw + Math.sin(st.tt * 3.3 + 1) * sw * .5;
      let pot = clamp(st.pot + Math.sin(st.tt * 1.7 + 2) * sw * 3, 0, 1);
      pot = modo === 'piso' ? Math.min(pot, UMBRAL - 0.001) : Math.max(pot, UMBRAL);
      return { phi, s: velDe(pot), pot, ef: st.ef, modo };
    }
    game.input = {
      down(x, y) { if (!humano()) return; st.arr = true; st.sx = st.px = x; st.sy = st.py = y; st.camino = [[x, y]]; st.pot = 0; st.aim = 0; st.ef = 0; if (hud) R.tuto.classList.add('oculto'); },
      move(x, y) { if (!st.arr) return; st.px = x; st.py = y; st.camino.push([x, y]); if (st.camino.length > 80) st.camino.splice(1, 1); gesto(); },
      up() {
        if (!st.arr) return; st.arr = false;
        if (st.pot < 0.1) { st.pot = 0; st.ef = 0; guia.forEach(m => { m.visible = false; }); aroCae.material.opacity = 0; if (hud) { R.bar.style.width = '0%'; OJ.toast('Desliza la bola hacia arriba, hacia los palos'); } pintar(); return; }
        aprendido++; OJ.store.set('bolo.tiros', aprendido);
        const v = valores(); lanzar(v.modo, v.phi, v.s, v.ef);
      }
    };
    /* Para pruebas y para el video: lanzar con un modo, ángulo, velocidad y efecto; buscar un tiro que tumbe n palos válidos */
    game.probar = (modo, phi, s, ef) => lanzar(modo || 'aire', phi || 0, s == null ? velPalos(modo || 'aire', roce()) : s, ef || 0);
    game.buscar = (modo, n, ef) => {
      const b = velPalos(modo, roce());
      for (let k = 0; k < 4000; k++) {
        const phi = (Math.random() - .5) * 0.012 - (modo === 'aire' ? st.viento * 0.045 : 0) - (ef || 0) * (modo === 'aire' ? 0.03 : 0.04) + (Math.random() - .5) * 0.02 * Math.abs(ef || 0);
        const s = b + (modo === 'aire' ? (Math.random() - .5) * 1.2 : 0.5 + Math.random() * 3);
        if (simular(modo, phi, s, false, ef || 0, st.viento, roce(), galSnap()).res.validos === n) return { modo, phi, s, ef: ef || 0 };
      }
      return { modo, phi: 0, s: b, ef: 0 };
    };
    game.simular = simular;

    /* ---------------- bucle ---------------- */
    const CAM0 = V(0, 1.72, 11.9), LOOK0 = V(0, 0.2, -8.6), CAMP = V(0.85, 0.95, -6.8), LOOKP = V(0, 0.28, -9.3), CAMR = V(-1.25, 1.45, PINZ[1] + 2.3), LOOKR = V(0.1, 0.25, PINZ[1] - 0.35);
    const camP = CAM0.clone(), camL = LOOK0.clone(), camPD = V(), camLD = V(); let camT = 0;
    let fovBase = 40;
    game.resize = (w, h) => { fovBase = clamp(2 * Math.atan(0.1673 / (w / h)) * 180 / Math.PI, 24, 44); cam.fov = st.fase === 'repe' ? 50 : fovBase; };      // unos 19° a lo ancho: la pista y los carriles vecinos
    function bajoDedo(x, y, dist) {
      rayo.set(x / OJ.W * 2 - 1, -(y - 60) / OJ.H * 2 + 1, 0.5).unproject(cam).sub(cam.position).normalize();
      return manoP.copy(cam.position).addScaledVector(rayo, dist);
    }
    function mostrarCuadro(i) {
      const s = st.sim, p = s.bp;
      for (let j = 0; j < 3; j++) { const b = (i * 3 + j) * 6, f = s.pf; ponerPalo(j, f[b], f[b + 1], f[b + 2], f[b + 3], f[b + 4], f[b + 5]); }
      return [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    }
    game.update = function (dt) {
      const real = dt;
      if (lentoT > 0) { lentoT -= real; dt *= lentoT > .25 ? .3 : 1 - .7 * Math.max(lentoT, 0) / .25; }
      st.tt += dt; camT += real;
      cam.updateMatrixWorld();
      let foco = null;
      if (st.fase === 'apunta') {
        if (esIA(st.turno)) {
          st.iaT -= dt; const k = clamp(1 - st.iaT / 0.9, 0, 1);
          bola.position.copy(cam.localToWorld(manoP.set(0.1, -0.17 + k * k * 0.1, -0.95 - k * 0.1)));
          if (st.iaT <= 0) lanzarIA();
        } else if (st.arr) bola.position.copy(bajoDedo(st.px, st.py, 0.95));
        else bola.position.copy(cam.localToWorld(manoP.set(0.1, -0.17 + Math.sin(st.tt * 2) * 0.004, -0.95)));      // la bola en la mano, encima de los botones
        if (st.arr && st.pot > 0.02) {
          const v = valores();
          if (v.modo !== st.modo) { st.modo = v.modo; if (!opt.demo) { OJ.snd.toque(); OJ.vib(12); } }      // pasó la mitad de la barra: ahora va por el aire (o al revés)
          pintarModo();
          const tr = simular(v.modo, v.phi, v.s, true, v.ef, st.viento, roce(), galSnap()), n = tr.bp.length / 3;
          const frac = GUIA[v.modo][opt.modo === 'ia' ? opt.dif : 1];
          let fin = n - 1;
          if (st.modo === 'aire') { for (let i = 0; i < n; i++) if (tr.bp[i * 3 + 1] <= BR + 0.001) { fin = i; break; } }
          else { for (let i = 0; i < n; i++) if (tr.bp[i * 3 + 2] < PINZ[0] + 0.3) { fin = i; break; } }
          for (let i = 0; i < NG; i++) {
            const k = Math.floor((i + 1) / NG * fin * frac), m = guia[i];
            m.visible = true; m.position.set(tr.bp[k * 3], tr.bp[k * 3 + 1] + 0.02, tr.bp[k * 3 + 2]); m.material.opacity = 0.9 * (1 - i / NG * 0.5); m.scale.setScalar(0.7 + 1.3 * i / NG);
            m.material.color.setHex(v.ef ? 0xffd34d : 0xffffff);
          }
          if (frac >= 1 && st.modo === 'aire' && tr.cae) { aroCae.position.set(tr.cae[0], 0.012, tr.cae[1]); aroCae.material.opacity = 0.9; } else aroCae.material.opacity = 0;
          if (hud) {
            const w = Math.round(v.pot * 100) + '%'; if (R.bar.style.width !== w) R.bar.style.width = w;
            pon(R.regla, textoRegla(v.ef));
            pon(R.ayuda, st.pot < 0.1 ? 'Sigue deslizando hacia arriba' : v.modo === 'aire' ? 'Por el aire · suelta para lanzar' : 'Rodando · más largo y va por el aire');
          }
        } else { guia.forEach(m => { m.visible = false; }); aroCae.material.opacity = 0; if (hud && st.fase === 'apunta' && R.modoT.textContent !== 'Fuerza') pintarModo(); }
      } else if (st.fase === 'vuelo') {
        const s = st.sim, n = s.bp.length / 3;
        st.vi += dt * 120;
        const i = Math.min(Math.floor(st.vi), n - 1), k = Math.max(0, 1 - st.vi / 16), q = mostrarCuadro(i);
        bola.position.set(q[0] + (desde.x - s.bp[0]) * k, q[1] + (desde.y - s.bp[1]) * k, q[2] + (desde.z - s.bp[2]) * k);
        while (st.evi < s.ev.length && s.ev[st.evi].k <= i) {
          const e = s.ev[st.evi++];
          sonar(e, [s.bp[e.k * 3], s.bp[e.k * 3 + 1], s.bp[e.k * 3 + 2]]);
          if (e.tipo === 'palo' && !st.golpe) { st.golpe = true; lentoT = 0.9; focoT = 2.2; shake = 0.015; }
          if (e.tipo === 'suelo') polvo((Math.random() - .5) * 0.4, PINZ[1] - 0.2 + (Math.random() - .5) * 0.5, .7);
        }
        foco = bola.position;
        if (st.vi >= n - 1) resolver();
      } else if (st.fase === 'repe') {          // repetición de la chuza en cámara lenta, desde un lado
        const r = st.repe; r.i += dt * 120 * 0.32;
        const i = Math.min(Math.floor(r.i), r.fin), q = mostrarCuadro(i);
        bola.position.set(q[0], q[1], q[2]);
        if (r.i >= r.fin) { st.repe = null; r.fn(); }
      } else if (st.fase === 'espera') { st.t -= dt; if (st.t <= 0) { const f = st.fn; st.fn = null; f(); } }
      if (st.fase !== 'apunta') guia.forEach(m => { m.visible = false; });
      // la bola rueda (se ve la concavidad) y deja una estela cuando va por el aire
      if (st.fase === 'vuelo' || st.fase === 'repe') {
        const mx = bola.position.x - prev.x, mz = bola.position.z - prev.z, dist = Math.hypot(mx, mz);
        if (dist > 1e-5 && bola.position.y < BR + 0.01) { ejeTmp.set(-mz, 0, mx).normalize(); qTmp.setFromAxisAngle(ejeTmp, -dist / BR); bola.quaternion.premultiply(qTmp); }
        else if (dist > 1e-5) bola.rotation.x -= dt * 8;
      }
      prev.copy(bola.position);
      histo.unshift(bola.position.clone()); if (histo.length > 8) histo.pop();
      const vuela = (st.fase === 'vuelo' || st.fase === 'repe') && bola.position.y > BR + 0.15;
      estela.forEach((e, i) => { const h = histo[Math.min(i, histo.length - 1)]; e.position.copy(h); e.material.opacity = vuela ? 0.35 - i * 0.04 : 0; });
      const hb = Math.max(0, bola.position.y - BR);
      sombraBola.position.set(bola.position.x, 0.011, bola.position.z); sombraBola.scale.setScalar(0.2 + hb * 0.2);
      sombraBola.visible = bola.visible && st.fase !== 'apunta' && hb < 4;
      // el garitero levanta los palos
      if (levantar > 0) {          // los palos vuelven a su sitio, de pie
        levantar = Math.max(0, levantar - dt / 0.6);
        const s = st.sim, n = s ? s.bp.length / 3 : 0, L = levantar;
        for (let j = 0; j < 3; j++) {
          if (!s) { ponerPalo(j, 0, 0, -1); continue; }
          const b = ((n - 1) * 3 + j) * 6, f = s.pf;
          ponerPalo(j, f[b] * L, f[b + 1], f[b + 2], f[b + 3] * L, f[b + 4] * L, PINZ[j] + (f[b + 5] - PINZ[j]) * L);
        }
      }
      // la gallina: camina de lado, se detiene a picar; si la bola le pega, sale volando
      if (gal.on) {
        gal.t += dt;
        if (gal.huye > 0) {
          gal.huye += dt; const u = gal.huye;
          galG.position.set(gal.hx + gal.hdx * u * 1.5, Math.min(1.5, u * 2.4 - u * u * 0.6), gal.hz + gal.hdz * u * 1.5); galG.rotation.y = Math.atan2(gal.hdx, gal.hdz);
          alas.forEach((a, k) => { a.rotation.z = (k ? 1 : -1) * (0.4 + Math.abs(Math.sin(u * 36)) * 1.1); });
          patas.forEach(pt => { pt.rotation.x = 0.9; }); galCabeza.rotation.x = -0.3;
          if (u > 1.6) { gal.on = false; pintar(); }
        } else {
          if (st.fase === 'vuelo' && st.gal) gal.x = st.gal.x + st.gal.v * Math.min(st.vi, st.sim.bp.length / 3 - 1) / 120;
          else if (st.fase !== 'repe') {
            if (gal.pica > 0) { gal.pica -= dt; gal.v = 0; } else { gal.v = gal.dir * gal.vel; if (Math.random() < dt * 0.3) gal.pica = 0.5 + Math.random() * 1.1; }
            gal.x += gal.v * dt;
            if (Math.abs(gal.x) > 2.3 && gal.x * gal.dir > 0) { gal.on = false; pintar(); }
          }
          const anda = st.fase === 'vuelo' ? !!(st.gal && st.gal.v) : Math.abs(gal.v) > 0.01, w = gal.t * 11;
          galG.position.set(gal.x, 0, gal.z); galG.rotation.y = gal.dir * Math.PI / 2;
          galCuerpo.position.y = anda ? Math.abs(Math.sin(w)) * 0.012 : 0;
          patas[0].rotation.x = anda ? Math.sin(w) * 0.55 : 0; patas[1].rotation.x = -patas[0].rotation.x;
          galCabeza.rotation.x = gal.pica > 0 ? 0.7 + Math.sin(gal.t * 15) * 0.45 : Math.sin(gal.t * 5.5) * 0.08;
          alas.forEach(a => { a.rotation.z = 0; });
        }
        galG.visible = gal.on;
      }
      // la bola que vuelve rodando por fuera del carril
      if (vuelta.visible) {
        vuelta.userData.t += dt / 2.4; const u = Math.min(1, vuelta.userData.t);
        vuelta.position.set(1.05, BR, ZM + 0.2 + (ZLIN - ZM - 0.2) * u); vuelta.rotation.x += dt * 30;
        if (u >= 1) vuelta.visible = false;
      }
      // el palo dorado brilla mientras se apunta
      const pg = palos[st.especial === 'oro' ? 1 : st.dorado];
      brilloOro.position.set(pg.position.x, 0.62, pg.position.z); brilloOro.material.opacity = st.fase === 'apunta' && pg.quaternion.w > 0.99 ? 0.28 + 0.18 * Math.sin(st.tt * 4) : 0;
      // el banderín: se estira hacia donde sopla el viento y ondea
      const vv = st.viento, av = Math.abs(vv), pa = banG.attributes.position.array;
      for (let i = 0; i < pa.length; i += 3) { const x = banBase[i], u = x / 0.62; pa[i + 2] = (Math.sin(x * 9 - st.tt * (4 + av * 8)) * (0.02 + av * 0.05)) * u; pa[i + 1] = banBase[i + 1] - u * u * (0.28 * (1 - av)); }
      banG.attributes.position.needsUpdate = true; banG.computeVertexNormals();
      bandera.scale.x = vv < 0 ? -1 : 1;
      if (salto > 0) {          // el garitero y el público saltan con la chuza (y se paran con el ¡uy!)
        salto = Math.max(0, salto - dt / 1.2); garitero.position.y = Math.abs(Math.sin(salto * Math.PI * 4)) * 0.15 * salto;
        publico.forEach((g, k) => { g.position.y = Math.abs(Math.sin(salto * Math.PI * 4 + k * 0.9)) * 0.13 * salto; });
      }
      nubes.forEach(s => { s.position.x += real * 0.3; if (s.position.x > 60) s.position.x = -60; });
      // el camuro: mira la bola y la gallina, da vueltas alrededor del poste (sin pasarse de la soga)
      if (camuro) {
        if (!st.fin) {
          camuro.mirar(st.fase === 'vuelo' ? bola.position : gal.on && !gal.huye ? galG.position : null);
          cam0.quieto -= real;
          if (cam0.quieto <= 0 && camuro.quieto()) { cam0.quieto = 5 + Math.random() * 7; const a = Math.random() * 6.283, r = 0.08 + Math.random() * 0.22; camuro.irA(CX + Math.cos(a) * r, CZ + Math.sin(a) * r * 0.8, () => camuro.girarA(-0.4 - Math.random() * 0.5)); }
        }
        camuro.update(dt); ponerSoga();
        camuro.sombra.position.set(camuro.g.position.x, 0.012, camuro.g.position.z); camuro.sombra.rotation.z = -camuro.g.rotation.y;
      }
      gente.update(dt);
      if (ovacion > 0) { ovacion -= dt; if (ovacion <= 0 && !st.fin) gente.reposo(); }
      chispas.update(dt); rojas.update(dt); arena.update(dt); astillas.update(dt); plumas.update(dt * 0.6);
      if (humoV > 0) { humoV -= dt / 1.6; humo.forEach(s => { s.position.addScaledVector(s.userData.v, dt); s.userData.v.y -= dt * 0.4; s.scale.multiplyScalar(1 + dt * 1.4); s.material.opacity = 0.55 * Math.max(humoV, 0); }); }
      if (huella.material.opacity > 0 && st.fase === 'apunta') huella.material.opacity = Math.max(0, huella.material.opacity - real);
      shake *= Math.pow(0.01, dt);
      // sombras nítidas donde está la acción: la luz sigue a la bola o a los palos
      const fz = foco ? clamp(foco.z, PINZ[2], ZLIN) : (st.fase === 'apunta' ? ZLIN - 1 : PINZ[1]);
      sol.target.position.set(0, 0, fz); sol.position.set(-7, 5, fz + 6); sol.target.updateMatrixWorld();
      // cámara: detrás del lanzador, sigue la bola, se acerca a los palos en la jugada y muestra la repetición de lado
      let kc = 3;
      if (st.fase === 'repe') { camPD.copy(CAMR); camLD.copy(LOOKR); kc = 6; }
      else if (focoT > 0) { focoT -= real; camPD.copy(CAMP); camLD.copy(LOOKP); kc = 4.5; }
      else if (st.fase === 'vuelo' && foco) {      // detrás de la bola, un poco más alta, mirando adelante (y arriba si la bola va alta)
        const z = clamp(foco.z, PINZ[0] + 3, ZLIN + 2.5); camPD.set(foco.x * 0.5, 1.6 + Math.max(0, foco.y - 1) * 0.5, z + 4.6); camLD.set(foco.x * 0.3, 0.2 + Math.max(0, foco.y - 0.5) * 0.7, Math.max(foco.z - 7, PINZ[1])); kc = 3.4; }
      else if (st.fase === 'fin' && cam0.fin) { animarFin(real); kc = 2.2; }
      else if (st.fase === 'espera' || st.fase === 'fin') { camPD.copy(CAMP); camLD.copy(LOOKP); kc = 2.5; }
      else { camPD.copy(CAM0); camLD.copy(LOOK0); if (opt.demo) camPD.x += Math.sin(camT * 0.25) * 0.3; }
      const kk = 1 - Math.exp(-real * kc); camP.lerp(camPD, kk); camL.lerp(camLD, kk);
      const fovQ = st.fase === 'repe' ? 50 : st.fase === 'fin' && cam0.fin ? 60 : fovBase;      // en la repetición y en el final el lente se abre      // en la repetición el lente se abre para ver toda la fila
      if (Math.abs(cam.fov - fovQ) > 0.05) { cam.fov += (fovQ - cam.fov) * Math.min(1, real * 7); cam.updateProjectionMatrix(); }
      cam.position.set(camP.x + (Math.random() - .5) * shake, camP.y + (Math.random() - .5) * shake, camP.z); cam.lookAt(camL);
    };
    game.dispose = function () { if (hud) hud.remove(); if (OJ.input === game.input) OJ.input = null; gente.dispose(); if (camuro) camuro.dispose(); OJ.liberar(scene); };
    game.reiniciar = () => OJ.app.jugar('bolo', opt);

    /* Sombras solo de lo que está en la pista */
    scene.updateMatrixWorld(true);
    const esfera = new THREE.Sphere();
    scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      esfera.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      if (o.castShadow && esfera.radius > 3) o.castShadow = false;
    });
    if (!opt.demo) OJ.input = game.input;
    nuevaRonda();
    moverClavijas();
    tomarBola();
    return game;
  };
  OJ.Bolo.simular = simular; OJ.Bolo.velPalos = velPalos;
})();
