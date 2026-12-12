/*
 * Canicas 3D («piquis») — SOLO la parte visual y la física. Las reglas, los turnos y la máquina van en otro archivo.
 *
 * Juego del círculo: en la tierra del patio hay un círculo de tiza (radio RC = 1, centro en 0,0) con canicas adentro.
 * Cada jugador impulsa con el dedo su canica «tirito» desde afuera para sacar canicas del círculo.
 * Coordenadas del suelo: x hacia la derecha, z hacia el jugador (abajo en la pantalla). La raya de tiro está en z = RAYA.
 * Ángulo de tiro: 0 = hacia el fondo (−z), positivo hacia la derecha  →  dirección = (sin a, −cos a).  Fuerza: 0..1.
 *
 * ---------- Física pura (determinista, sin azar): OJ.CanicasFis ----------
 *   const f = new OJ.CanicasFis();
 *   f.poner([{ id, x, z, on }, ...])   coloca las canicas (on = false: fuera de juego)          → f
 *   f.copiar(otra)                      copia el estado de otra física                             → f
 *   f.tirar(id, angulo, fuerza)         le da el impulso a esa canica y reinicia los eventos       → true / false
 *   f.paso(cb)                          avanza 1/240 s; cb('bola' | 'borde', golpe, i, j) opcional → true si algo se mueve
 *   f.simular(maxPasos)                 avanza hasta que todo se detiene (por defecto 4000 pasos)  → resultado
 *   f.resultado()                       → { fuera: [ids], tocadas: [ids], primera: id | null, final: { x, z }, dentro: bool }
 *        fuera   = canicas (sin contar la que se tiró) que estaban dentro del círculo antes del tiro y quedaron con el centro afuera
 *        tocadas = canicas que tocó la canica tirada, en orden;  primera = la primera que tocó
 *        final   = dónde quedó la canica tirada;  dentro = true si quedó dentro del círculo
 *   f.b[i] = { id, x, z, vx, vz, on }   estado de cada canica;  f.indice(id) → i
 *   Constantes: OJ.CanicasFis.RC, .BR (radio de la canica), .RAYA, .HX, .HZ (medio ancho y medio largo del patio), .vel(fuerza) → m/s
 *   Para que la máquina pruebe un tiro:  sim.copiar(v.fis); sim.tirar(id, a, f); const r = sim.simular();
 *
 * ---------- Vista: const v = OJ.Canicas3D(opt);  OJ.setGame(v); ----------
 *   opt = { colores: ['#hex', ...] (color de cada dueño), estilo: 'id' (fuerza un diseño, para pruebas) }
 *   v.armar(lista)                      pone las canicas: { id, dueño (0..3; también vale «dueno»), x, z, tirito: bool, estilo: 'id' opcional }
 *   v.tirar(id, angulo, fuerza, cb)     anima el tiro y al detenerse todo llama cb(resultado) (el mismo objeto de f.resultado()) → true / false
 *   v.guia(id, angulo, fuerza)          línea de puntos por donde irá la canica, hasta el primer choque;  v.guia(null) la quita
 *   v.dedo(id, angulo, fuerza)          mano detrás de la canica, que se echa atrás según la fuerza;  v.dedo(null) la quita
 *                                       (tirar() hace solo el «tingazo» y retira la mano)
 *   v.mover(id, x, z)                   coloca una canica en otro sitio (por ejemplo el tirito antes de tirar)
 *   v.quitar(id, cb)                    la canica ganada salta, brilla y sale del juego; luego cb()
 *   v.celebrar(id)                      papelitos y chispas sobre esa canica (sin id: en el centro)
 *   v.posiciones()                      → [{ id, dueño, x, z, dentro, tirito }] de las canicas en juego
 *   v.ocupado()                         true mientras hay un tiro o una animación en curso
 *   v.sueloEn(x, y)                     punto del suelo bajo el dedo (pantalla) → { x, z } o null
 *   v.canicaEn(x, y)                    id de la canica bajo el dedo, o null
 *   v.aPantalla(x, z)                   del suelo a la pantalla → { x, y }
 *   v.dentro(x, z)                      true si ese punto está dentro del círculo
 *   v.fis                               la física real (para copiarla);  v.RC, v.BR, v.RAYA, v.HX, v.HZ
 *
 * Diseños de canica — OJ.prog.estilo('canicas.canica').id (por defecto 'clasica'):
 *   'clasica' (vidrio con cintas de color) · 'ojo_de_gato' · 'galaxia' · 'fuego' · 'oro' · 'perla' · 'diamante'
 * El color de las cintas es el del dueño; el tirito lleva además un aro blanco.
 * 'clasica' y 'ojo_de_gato' son de vidrio de verdad, en tres capas: el fondo refractado, las cintas adentro y la cáscara pulida que refleja.
 *
 * Todas las animaciones avanzan solo con update(dt).
 */
(function () {
  'use strict';
  const { V, std, tex, mesh, clamp } = OJ;
  const TAU = Math.PI * 2;
  const RC = 1, BR = 0.07, RAYA = 1.75, HX = 2.4, HZ = 3.0, DT = 1 / 240, D2 = 4 * BR * BR;
  const V_MIN = 0.7, V_MAX = 5.2, vel = f => V_MIN + Math.pow(clamp(+f || 0, 0, 1), 1.15) * (V_MAX - V_MIN);
  const COL = ['#1f7ae0', '#e5352b', '#17a34f', '#f2a90c'];

  /* ============================ física ============================ */
  function ev0() { return { tocadas: [], primera: -1 }; }
  function Fis() { this.b = []; this.n = 0; this.cue = -1; this.ev = ev0(); }
  Fis.prototype.poner = function (lista) {
    this.b = (lista || []).map(c => ({ id: c.id, x: +c.x || 0, z: +c.z || 0, vx: 0, vz: 0, on: c.on !== false, d0: false }));
    this.n = this.b.length; this.cue = -1; this.ev = ev0(); return this;
  };
  Fis.prototype.copiar = function (o) {
    if (this.b.length !== o.b.length) { this.b = o.b.map(() => ({ id: 0, x: 0, z: 0, vx: 0, vz: 0, on: true, d0: false })); }
    for (let i = 0; i < o.b.length; i++) { const a = this.b[i], c = o.b[i]; a.id = c.id; a.x = c.x; a.z = c.z; a.vx = c.vx; a.vz = c.vz; a.on = c.on; a.d0 = c.d0; }
    this.n = o.n; this.cue = o.cue; return this;
  };
  Fis.prototype.indice = function (id) { for (let i = 0; i < this.n; i++) if (this.b[i].id === id) return i; return -1; };
  Fis.prototype.tirar = function (id, ang, fuerza) {
    const i = this.indice(id); if (i < 0 || !this.b[i].on || !isFinite(ang) || !isFinite(fuerza)) return false;
    const v = vel(fuerza), b = this.b[i];
    this.b.forEach(c => { c.vx = c.vz = 0; c.d0 = c.x * c.x + c.z * c.z < RC * RC; });
    b.vx = Math.sin(ang) * v; b.vz = -Math.cos(ang) * v; this.cue = i; this.ev = ev0(); return true;
  };
  Fis.prototype.paso = function (cb) {
    const bs = this.b, n = this.n, e = this.ev; let mov = false;
    for (let i = 0; i < n; i++) {
      const b = bs[i]; if (!b.on) continue;
      const v = Math.hypot(b.vx, b.vz);
      if (!(v >= 1e-5)) { b.vx = b.vz = 0; continue; }           // también corta valores inválidos
      mov = true;
      const nv = v - (1.5 + 0.4 * v) * DT;                       // roce de la tierra
      if (nv < 0.02) { b.vx = b.vz = 0; continue; }
      const k = nv / v; b.vx *= k; b.vz *= k; b.x += b.vx * DT; b.z += b.vz * DT;
      if (b.x > HX && b.vx > 0) { b.x = HX; b.vx *= -0.35; if (cb) cb('borde', v, i, -1); } else if (b.x < -HX && b.vx < 0) { b.x = -HX; b.vx *= -0.35; if (cb) cb('borde', v, i, -1); }
      if (b.z > HZ && b.vz > 0) { b.z = HZ; b.vz *= -0.35; if (cb) cb('borde', v, i, -1); } else if (b.z < -HZ && b.vz < 0) { b.z = -HZ; b.vz *= -0.35; if (cb) cb('borde', v, i, -1); }
    }
    for (let i = 0; i < n; i++) {
      const a = bs[i]; if (!a.on) continue;
      const am = a.vx !== 0 || a.vz !== 0;
      for (let j = i + 1; j < n; j++) {
        const c = bs[j]; if (!c.on || (!am && c.vx === 0 && c.vz === 0)) continue;
        const dx = c.x - a.x, dz = c.z - a.z, d2 = dx * dx + dz * dz;
        if (d2 >= D2) continue;
        let d = Math.sqrt(d2), nx = 1, nz = 0; if (d > 1e-6) { nx = dx / d; nz = dz / d; } else d = 0;
        const ov = (2 * BR - d) / 2, vn = (a.vx - c.vx) * nx + (a.vz - c.vz) * nz;
        a.x -= nx * ov; a.z -= nz * ov; c.x += nx * ov; c.z += nz * ov;
        if (vn <= 0) continue;
        const J = vn * 0.96; a.vx -= J * nx; a.vz -= J * nz; c.vx += J * nx; c.vz += J * nz;
        if (i === this.cue || j === this.cue) { const o = i === this.cue ? j : i; if (e.primera < 0) e.primera = o; if (e.tocadas.indexOf(o) < 0) e.tocadas.push(o); }
        if (cb) cb('bola', vn, i, j);
      }
    }
    return mov;
  };
  Fis.prototype.resultado = function () {
    const bs = this.b, q = bs[this.cue], fuera = [];
    for (let i = 0; i < this.n; i++) { const b = bs[i]; if (i !== this.cue && b.on && b.d0 && b.x * b.x + b.z * b.z >= RC * RC) fuera.push(b.id); }
    return { fuera, tocadas: this.ev.tocadas.map(i => bs[i].id), primera: this.ev.primera < 0 ? null : bs[this.ev.primera].id,
      final: q ? { x: q.x, z: q.z } : { x: 0, z: 0 }, dentro: !!q && q.x * q.x + q.z * q.z < RC * RC };
  };
  Fis.prototype.simular = function (max) { let k = 0; max = max || 4000; while (k < max && this.paso()) k++; this.b.forEach(b => { b.vx = b.vz = 0; }); return this.resultado(); };
  Fis.RC = RC; Fis.BR = BR; Fis.RAYA = RAYA; Fis.HX = HX; Fis.HZ = HZ; Fis.vel = vel;
  OJ.CanicasFis = Fis;

  /* ============================ dibujo de las canicas ============================ */
  const rgb = h => h.charAt(0) === '#' ? [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] : h.replace(/[^0-9,]/g, '').split(',').slice(0, 3).map(Number);
  const mz = (a, b, t) => { const x = rgb(a), y = rgb(b); return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ')'; };
  const rgba = (h, a) => 'rgba(' + rgb(h).join(',') + ',' + a + ')';
  function cinta(g, w, y0, amp, k, fase, ancho, color, alfa) {      // cinta ondulada que da la vuelta completa (empata en la costura)
    g.globalAlpha = alfa == null ? 1 : alfa; g.strokeStyle = color; g.lineWidth = ancho; g.beginPath();
    for (let x = -8; x <= w + 8; x += 6) { const y = y0 + Math.sin(x / w * TAU * k + fase) * amp; if (x === -8) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke(); g.globalAlpha = 1;
  }
  function fondo(g, w, h, a, b, c) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, a); gr.addColorStop(.5, b); gr.addColorStop(1, c || a); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  function mancha(g, w, x, y, r, color, alfa) {                    // mancha suave, repetida a los lados para que empate
    [-w, 0, w].forEach(o => { const gr = g.createRadialGradient(x + o, y, 0, x + o, y, r); gr.addColorStop(0, rgba(color, alfa)); gr.addColorStop(1, rgba(color, 0)); g.fillStyle = gr; g.fillRect(x + o - r, y - r, 2 * r, 2 * r); });
  }
  function aroTirito(g, w, h) {                                    // el tirito lleva un aro blanco de polo a polo
    [w * .25, w * .75].forEach(x => { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(x - 9, 0, 18, h); g.fillStyle = 'rgba(40,40,60,.35)'; g.fillRect(x - 11, 0, 2, h); g.fillRect(x + 9, 0, 2, h); });
  }
  const PINTA = {
    clasica(g, w, h, c, r) {
      fondo(g, w, h, mz(c, '#0a2030', .25), mz(c, '#ffffff', .45), mz(c, '#0a2030', .35));
      for (let i = 0; i < 3; i++) { const y = h * (.24 + i * .26), a = 26 + r() * 22, f = r() * TAU, k = 1 + (i % 2);
        cinta(g, w, y, a, k, f, 44, mz(c, '#000000', .45)); cinta(g, w, y, a, k, f, 30, i === 1 ? '#fff6e0' : mz(c, '#000000', .15)); cinta(g, w, y - 5, a, k, f, 9, mz(c, '#ffffff', .6)); }
      cinta(g, w, h * .38, 30, 2, r() * TAU, 7, '#ffffff', .9); cinta(g, w, h * .63, 34, 1, r() * TAU, 6, '#ffffff', .85);
      for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,' + (.25 + r() * .5).toFixed(2) + ')'; g.beginPath(); g.arc(r() * w, r() * h, .8 + r() * 2.2, 0, TAU); g.fill(); }
    },
    ojo_de_gato(g, w, h, c, r) {
      fondo(g, w, h, '#cfeedd', '#effaf2', '#c2e6d4');
      for (let i = 0; i < 4; i++) {
        const x = w * (i + .5) / 4, a = 30 + r() * 10, col = i % 2 ? mz(c, '#ffffff', .3) : c;
        [[a, mz(col, '#000000', .3)], [a * .7, col], [a * .25, mz(col, '#ffffff', .65)]].forEach(p => {
          g.fillStyle = p[1]; g.beginPath(); g.moveTo(x, h * .06); g.bezierCurveTo(x + p[0] * 1.5, h * .35, x + p[0] * 1.5, h * .65, x, h * .94); g.bezierCurveTo(x - p[0] * 1.5, h * .65, x - p[0] * 1.5, h * .35, x, h * .06); g.fill();
        });
      }
      for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,255,255,' + (.3 + r() * .4).toFixed(2) + ')'; g.beginPath(); g.arc(r() * w, r() * h, .8 + r() * 2, 0, TAU); g.fill(); }
    },
    galaxia(g, w, h, c, r) {
      fondo(g, w, h, '#070620', '#150c3a', '#05041a');
      for (let i = 0; i < 9; i++) mancha(g, w, r() * w, h * (.2 + r() * .6), 50 + r() * 70, i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? c : mz(c, '#b040ff', .6), .28 + r() * .3);
      cinta(g, w, h * .5, 46, 1, r() * TAU, 22, mz(c, '#ffffff', .5), .35); cinta(g, w, h * .5, 46, 1, 1.2, 5, '#ffffff', .5);
      for (let i = 0; i < 260; i++) { const s = r(); g.fillStyle = 'rgba(255,255,' + (200 + r() * 55 | 0) + ',' + (.4 + r() * .6).toFixed(2) + ')'; g.beginPath(); g.arc(r() * w, r() * h, s > .93 ? 2.6 : .6 + s * 1.2, 0, TAU); g.fill(); }
    },
    fuego(g, w, h, c, r) {
      fondo(g, w, h, '#fff0a0', '#ff8a00', '#5a0800');
      for (let i = 0; i < 26; i++) {
        const x = r() * w, an = 14 + r() * 26, alto = h * (.45 + r() * .5), col = i % 3 === 0 ? '#ffe66b' : i % 3 === 1 ? '#ff5a00' : '#d81c00';
        [-w, 0, w].forEach(o => { g.fillStyle = col; g.globalAlpha = .75; g.beginPath(); g.moveTo(x + o - an, h); g.bezierCurveTo(x + o - an, h - alto * .5, x + o + an * .8, h - alto * .6, x + o + (r() - .5) * 30, h - alto); g.bezierCurveTo(x + o + an * .2, h - alto * .5, x + o + an, h - alto * .4, x + o + an, h); g.fill(); });
      }
      g.globalAlpha = 1; cinta(g, w, h * .5, 20, 2, r() * TAU, 20, '#ffffff', .9); cinta(g, w, h * .5, 20, 2, 0, 12, c);
    },
    oro(g, w, h, c, r) {
      fondo(g, w, h, '#f2c34a', '#ffdf7a', '#c8901a');
      for (let i = 0; i < 300; i++) { g.fillStyle = r() < .5 ? 'rgba(120,70,0,' + (r() * .12).toFixed(3) + ')' : 'rgba(255,250,210,' + (r() * .16).toFixed(3) + ')'; g.fillRect(r() * w, r() * h, 20 + r() * 80, 1 + r()); }
      g.fillStyle = '#7a4d05'; g.fillRect(0, h * .5 - 21, w, 42); g.fillStyle = c; g.fillRect(0, h * .5 - 16, w, 32); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, h * .5 - 13, w, 5);
      for (let i = 0; i < 8; i++) { const x = w * (i + .5) / 8; g.fillStyle = '#fff3c0'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 4.5 : 10; g.lineTo(x + Math.cos(a) * q, h * .5 + Math.sin(a) * q); } g.fill(); }
    },
    perla(g, w, h, c, r) {
      fondo(g, w, h, '#fbf7f0', '#f3ece2', '#e9dfd2');
      for (let i = 0; i < 16; i++) mancha(g, w, r() * w, r() * h, 50 + r() * 60, ['#ff9ad0', '#8fd0ff', '#a8ffcf', '#fff2a8'][i % 4], .16);
      cinta(g, w, h * .5, 34, 1, r() * TAU, 16, c, .9); cinta(g, w, h * .5 - 3, 34, 1, 0, 4, '#ffffff', .7);
      cinta(g, w, h * .28, 16, 2, r() * TAU, 3, mz(c, '#ffffff', .4), .7); cinta(g, w, h * .72, 16, 2, r() * TAU, 3, mz(c, '#ffffff', .4), .7);
    },
    diamante(g, w, h, c, r) {
      fondo(g, w, h, mz(c, '#ffffff', .8), mz(c, '#ffffff', .55), mz(c, '#ffffff', .8));
      for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, s = 14 + r() * 34; g.fillStyle = r() < .5 ? 'rgba(255,255,255,' + (.2 + r() * .5).toFixed(2) + ')' : rgba(c, (.15 + r() * .45).toFixed(2)); g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * .8, y + s * .5); g.lineTo(x - s * .8, y + s * .5); g.fill(); }
    }
  };
  /* Canicas de vidrio de verdad: lo de adentro se pinta aparte, sobre fondo transparente, y va en una esfera más chica dentro del vidrio */
  const ADENTRO = {
    clasica(g, w, h, c, r) {      // cintas de color que dan la vuelta, con sus hilos blancos
      for (let i = 0; i < 3; i++) { const y = h * (.24 + i * .26), a = 26 + r() * 22, f = r() * TAU, k = 1 + (i % 2);
        cinta(g, w, y, a, k, f, 48, mz(c, '#000000', .3)); cinta(g, w, y, a, k, f, 38, i === 1 ? '#fffaf0' : mz(c, '#ffffff', .5)); cinta(g, w, y - 7, a, k, f, 10, i === 1 ? mz(c, '#ffffff', .35) : '#ffffff'); }
      cinta(g, w, h * .38, 30, 2, r() * TAU, 10, '#ffffff'); cinta(g, w, h * .63, 34, 1, r() * TAU, 10, '#ffffff');
    },
    ojo_de_gato(g, w, h, c, r) {      // las lengüetas de color del ojo de gato
      for (let i = 0; i < 4; i++) {
        const x = w * (i + .5) / 4, a = 34 + r() * 10, col = i % 2 ? mz(c, '#ffffff', .3) : c;
        [[a, mz(col, '#000000', .3)], [a * .72, col], [a * .26, mz(col, '#ffffff', .65)]].forEach(p => {
          g.fillStyle = p[1]; g.beginPath(); g.moveTo(x, h * .05); g.bezierCurveTo(x + p[0] * 1.5, h * .35, x + p[0] * 1.5, h * .65, x, h * .95); g.bezierCurveTo(x - p[0] * 1.5, h * .65, x - p[0] * 1.5, h * .35, x, h * .05); g.fill();
        });
      }
    }
  };
  /* r, m, env, emi: como siempre · cc = capa de barniz (0..1) · vidrio = color del cristal ('' = el del dueño) */
  const PROPS = {
    clasica: { r: .3, m: 0, env: .5, emi: .45, vidrio: '' }, ojo_de_gato: { r: .3, m: 0, env: .5, emi: .4, vidrio: '#dff6ea' }, galaxia: { r: .16, m: 0, env: 1.3, emi: .5, cc: 1 },
    fuego: { r: .18, m: 0, env: 1.1, emi: .5, cc: 1 }, oro: { r: .2, m: 1, env: 1.6, emi: 0, cc: 0 }, perla: { r: .3, m: 0, env: 1.0, emi: .12, cc: 1 },
    diamante: { r: .02, m: .35, env: 2.6, emi: .25, cc: 1, facetas: true }
  };
  const ESTILOS = Object.keys(PROPS);

  /* ============================ vista ============================ */
  OJ.Canicas3D = function (opt) {
    opt = Object.assign({}, opt);
    const colores = opt.colores || COL;
    const skin = OJ.prog && OJ.prog.estilo('canicas.canica');
    const estiloBase = PROPS[opt.estilo] ? opt.estilo : (skin && PROPS[skin.id] ? skin.id : 'clasica');
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 0.5, 60);
    const fis = new Fis(), sim = new Fis();
    const view = { scene, cam, exposure: 0.9, nombre: 'canicas', fis, RC, BR, RAYA, HX, HZ, ESTILOS };
    OJ.semilla(77);
    const rnd = OJ.rnd, tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
    const plano = (w, h) => new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
    const suave = u => u * u * (3 - 2 * u);
    const lin = h => new THREE.Color(h).convertSRGBToLinear();

    /* ---------------- patio: tierra, tiza y luz de la tarde ---------------- */
    const FONDO = 0x2a1a0f;
    scene.background = new THREE.Color(FONDO).convertSRGBToLinear();
    OJ.entorno(scene, '#8ec2ff', '#806044', [
      { p: [-22, 36, -16], w: 16, h: 16, c: 0xfff1cf, f: 3.2 },
      { p: [26, 14, 18], w: 22, h: 14, c: 0xffffff, f: 1.6 },
      { p: [0, 10, -34], w: 30, h: 10, c: 0xcfe6ff, f: 1.8 },
      { p: [-30, 8, 20], w: 14, h: 12, c: 0xffe2b8, f: 1.3 }
    ]);
    const SUELO = 9, extras = [], CON_FOTO = !!OJ.matFoto && !opt.sinFotos;
    /* Con fotos: el suelo es tierra de patio fotografiada (color, relieve y aspereza reales) y encima va una calca transparente
       con lo que cuenta la historia del juego: el centro pisado, rayones de zapato y las huellas de los que se agachan a tirar. */
    const tierraT = tex(2048, 2048, (g, w, h) => {
      if (!CON_FOTO) g.fillStyle = '#a87a4e', g.fillRect(0, 0, w, h);
      if (!CON_FOTO) for (let k = 0; k < 220; k++) { const x = rnd() * w, y = rnd() * h, r = 60 + rnd() * 260, gr = g.createRadialGradient(x, y, 0, x, y, r), cl = rnd() < .5; gr.addColorStop(0, cl ? 'rgba(214,170,118,' + (.1 + rnd() * .16).toFixed(3) + ')' : 'rgba(96,60,32,' + (.08 + rnd() * .16).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      /* el centro está más pisado y claro */
      const gc = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * .3); gc.addColorStop(0, CON_FOTO ? 'rgba(236,206,160,.28)' : 'rgba(226,186,134,.5)'); gc.addColorStop(1, 'rgba(226,186,134,0)'); g.fillStyle = gc; g.fillRect(0, 0, w, h);
      if (!CON_FOTO) for (let k = 0; k < 60000; k++) { const t = rnd(); g.fillStyle = t < .45 ? 'rgba(60,34,14,' + (rnd() * .22).toFixed(3) + ')' : t < .9 ? 'rgba(240,206,160,' + (rnd() * .2).toFixed(3) + ')' : 'rgba(255,240,215,' + (rnd() * .3).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.4, 1 + rnd() * 2.4); }
      /* grietas finas y rayones de zapato */
      g.lineCap = 'round';
      for (let k = 0; k < 46; k++) { let x = rnd() * w, y = rnd() * h, a = rnd() * TAU; g.strokeStyle = 'rgba(58,32,14,' + (.18 + rnd() * .25).toFixed(2) + ')'; g.lineWidth = .8 + rnd() * 1.6; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 9; s++) { a += (rnd() - .5) * 1.1; x += Math.cos(a) * (10 + rnd() * 26); y += Math.sin(a) * (10 + rnd() * 26); g.lineTo(x, y); } g.stroke(); }
      for (let k = 0; k < 16; k++) { const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, l = 60 + rnd() * 160; g.strokeStyle = 'rgba(232,198,150,.16)'; g.lineWidth = 10 + rnd() * 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      /* huellas de zapato alrededor del círculo (de los que se agachan a tirar) */
      const huella = (x, y, a, s, iz) => {
        g.save(); g.translate(x, y); g.rotate(a); g.scale(s * (iz ? -1 : 1), s);
        g.beginPath(); g.ellipse(2, -24, 15, 27, 0.08, 0, TAU); g.ellipse(0, 27, 11.5, 14, 0, 0, TAU);
        g.fillStyle = 'rgba(64,38,18,.2)'; g.fill(); g.clip();
        g.strokeStyle = 'rgba(232,198,150,.3)'; g.lineWidth = 3; for (let q = -52; q <= 44; q += 8) { g.beginPath(); g.moveTo(-20, q); g.lineTo(0, q + 5); g.lineTo(20, q); g.stroke(); }
        g.strokeStyle = 'rgba(40,22,8,.3)'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(2, -24, 15, 27, 0.08, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(0, 27, 11.5, 14, 0, 0, TAU); g.stroke();
        g.restore();
      };
      const M = w / SUELO, cz0 = h / 2 - 0.4 * M;      // pixeles por metro y el centro del círculo dentro de la textura
      [[-1.65, -0.9, 0.5], [1.7, -0.5, -0.7], [-1.45, 1.1, 0.9], [1.55, 1.5, -0.5], [0.3, -1.75, 0.15], [-0.6, 2.55, 0.1], [0.9, 2.6, -0.2], [2.4, 0.6, -1.2], [-2.5, 0.2, 1.3]].forEach((q, i) => {
        const a = q[2] + (rnd() - .5) * .3, cx = w / 2 + q[0] * M, cy = cz0 + q[1] * M, px = Math.cos(a) * 0.1 * M, py = Math.sin(a) * 0.1 * M, ax = -Math.sin(a) * 0.1 * M, ay = Math.cos(a) * 0.1 * M;
        huella(cx - px, cy - py, a, 0.72, true); huella(cx + px - ax * (i % 2 ? 1.4 : 0.4), cy + py - ay * (i % 2 ? 1.4 : 0.4), a + (rnd() - .5) * .2, 0.72, false);
      });
      /* piedritas pintadas con su sombra */
      if (!CON_FOTO) for (let k = 0; k < 900; k++) { const x = rnd() * w, y = rnd() * h, r = 1.2 + rnd() * rnd() * 7; g.fillStyle = 'rgba(40,22,10,.4)'; g.beginPath(); g.ellipse(x + r * .5, y + r * .5, r, r * .8, 0, 0, TAU); g.fill(); const t = rnd(); g.fillStyle = t < .4 ? '#8d8376' : t < .7 ? '#b9a58a' : '#6f5a48'; g.beginPath(); g.ellipse(x, y, r, r * .8, rnd() * 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,245,225,.35)'; g.beginPath(); g.arc(x - r * .3, y - r * .3, r * .35, 0, TAU); g.fill(); }
    });
    /* relieve de la arena: granos y hoyitos que la luz de la tarde resalta (mapa de normales que se repite) */
    const relieveT = tex(512, 512, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 260; k++) { const x = rnd() * w, y = rnd() * h, r = 8 + rnd() * 34, cl = rnd() < .5 ? 255 : 0; for (let ox = -w; ox <= w; ox += w) for (let oy = -h; oy <= h; oy += h) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, 'rgba(' + cl + ',' + cl + ',' + cl + ',.16)'); gr.addColorStop(1, 'rgba(' + cl + ',' + cl + ',' + cl + ',0)'); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } }
      for (let k = 0; k < 5200; k++) { const v = rnd() < .55 ? 255 : 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (.12 + rnd() * .3).toFixed(2) + ')'; g.beginPath(); g.arc(rnd() * w, rnd() * h, .7 + rnd() * rnd() * 3.2, 0, TAU); g.fill(); }
      const src = g.getImageData(0, 0, w, h), a = src.data, out = g.createImageData(w, h), d = out.data, H = (x, y) => a[(((y + h) % h) * w + ((x + w) % w)) * 4];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) / 255 * 3.2, dy = (H(x, y + 1) - H(x, y - 1)) / 255 * 3.2, l = Math.hypot(dx, dy, 1), o = (y * w + x) * 4; d[o] = (-dx / l * .5 + .5) * 255; d[o + 1] = (dy / l * .5 + .5) * 255; d[o + 2] = (1 / l * .5 + .5) * 255; d[o + 3] = 255; }
      g.putImageData(out, 0, 0);
    }, 8, 8);
    relieveT.encoding = THREE.LinearEncoding;
    if (CON_FOTO) {
      const sueloM = OJ.matFoto('dirt', SUELO / 2.4, { roughness: 1, normalScale: 1.8, color: 0xffe4c4 }); sueloM.envMapIntensity = .25;
      mesh(scene, plano(SUELO, SUELO), sueloM, V(0, 0, 0.4), false).receiveShadow = true;
      const calca = mesh(scene, plano(SUELO, SUELO), std({ map: tierraT, transparent: true, depthWrite: false, roughness: 1, metalness: 0, envMapIntensity: .2 }), V(0, 0.001, 0.4), false);
      calca.receiveShadow = true; calca.renderOrder = 0;
    } else mesh(scene, plano(SUELO, SUELO), std({ map: tierraT, normalMap: relieveT, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 1, metalness: 0, envMapIntensity: .25 }), V(0, 0, 0.4), false).receiveShadow = true;
    extras.push(relieveT);
    const vinT = tex(256, 256, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(42,26,15,0)'); gr.addColorStop(.52, 'rgba(42,26,15,0)'); gr.addColorStop(.8, 'rgba(42,26,15,.7)'); gr.addColorStop(.97, 'rgba(42,26,15,1)'); gr.addColorStop(1, 'rgba(42,26,15,1)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    mesh(scene, plano(SUELO + 0.1, SUELO + 0.1), new THREE.MeshBasicMaterial({ map: vinT, transparent: true, depthWrite: false }), V(0, 0.02, 0.4), false).renderOrder = 5;
    /* círculo de tiza, pintado a mano */
    const TZ = 2 * (RC + 0.14);
    const tizaT = tex(1024, 1024, (g, w) => {
      const c = w / 2, R = RC / TZ * w;
      g.lineCap = 'round';
      for (let p = 0; p < 5; p++) {
        let a = rnd() * TAU; const fin = a + TAU * 1.03, dr = (rnd() - .5) * 7;
        while (a < fin) { const da = .03 + rnd() * .07, r = R + dr + Math.sin(a * 3 + p) * 2.5; g.strokeStyle = 'rgba(250,247,236,' + (.35 + rnd() * .5).toFixed(2) + ')'; g.lineWidth = 5 + rnd() * 7; g.beginPath(); g.arc(c, c, r, a, a + da); g.stroke(); a += da * .9; }
      }
      g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 9000; k++) { const a = rnd() * TAU, r = R + (rnd() - .5) * 34; g.fillStyle = 'rgba(0,0,0,' + (.3 + rnd() * .7).toFixed(2) + ')'; g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 1 + rnd() * 2.5, 1 + rnd() * 2.5); }
      g.globalCompositeOperation = 'source-over';
      for (let k = 0; k < 500; k++) { const a = rnd() * TAU, r = R + OJ.gauss() * 16; g.fillStyle = 'rgba(250,247,236,' + (rnd() * .35).toFixed(2) + ')'; g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 1.5, 1.5); }
    });
    const tizaM = new THREE.MeshStandardMaterial({ map: tizaT, transparent: true, depthWrite: false, roughness: 1, metalness: 0, envMapIntensity: .2 });
    const tiza = mesh(scene, plano(TZ, TZ), tizaM, V(0, 0.004, 0), false); tiza.receiveShadow = true; tiza.renderOrder = 1;
    const rayaT = tex(1024, 64, (g, w, h) => {
      g.lineCap = 'round';
      for (let p = 0; p < 4; p++) { let x = 20 + rnd() * 20; while (x < w - 30) { const dx = 16 + rnd() * 40; g.strokeStyle = 'rgba(250,247,236,' + (.3 + rnd() * .45).toFixed(2) + ')'; g.lineWidth = 5 + rnd() * 6; g.beginPath(); g.moveTo(x, h / 2 + (rnd() - .5) * 8); g.lineTo(x + dx, h / 2 + (rnd() - .5) * 8); g.stroke(); x += dx * .9; } }
      g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 2500; k++) { g.fillStyle = 'rgba(0,0,0,' + (.3 + rnd() * .7).toFixed(2) + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 1 + rnd() * 2.5); }
    });
    const raya = mesh(scene, plano(2.6, 0.16), new THREE.MeshStandardMaterial({ map: rayaT, transparent: true, depthWrite: false, roughness: 1, envMapIntensity: .2, opacity: .85 }), V(0, 0.004, RAYA + BR + 0.09), false); raya.receiveShadow = true; raya.renderOrder = 1;
    /* piedras sueltas (lejos del círculo) */
    const NPI = 46, piedras = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std({ color: 0x9a8b78, roughness: .95, metalness: 0, envMapIntensity: .3, flatShading: true }), NPI), dummy = new THREE.Object3D();
    for (let i = 0; i < NPI; i++) {
      let x, z; do { x = (rnd() - .5) * 6.2; z = 0.3 + (rnd() - .5) * 7.4; } while (Math.hypot(x, z) < RC + 0.45 || (Math.abs(z - RAYA) < 0.5 && Math.abs(x) < 1.6));
      const s = 0.018 + rnd() * rnd() * 0.055; dummy.position.set(x, s * .35, z); dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); dummy.scale.set(s * (1 + rnd() * .6), s * .7, s); dummy.updateMatrix(); piedras.setMatrixAt(i, dummy.matrix);
      piedras.setColorAt(i, tmpC(rnd() < .5 ? 0x8f8477 : rnd() < .5 ? 0xb39f85 : 0x6e5c4c));
    }
    function tmpC(h) { return lin(h); }
    piedras.castShadow = true; piedras.receiveShadow = true; scene.add(piedras);

    scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x8a6a48, 0.5));
    const sol = new THREE.DirectionalLight(0xffeccc, 1.55);
    const SOL = V(-4.6, 4.6, -3.2); sol.position.copy(SOL);      /* sol de la tarde, bajo: la luz rasante saca el relieve de la tierra */ sol.target.position.set(0, 0, 0.3); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024);
    const sc = sol.shadow.camera; sc.left = -3.8; sc.right = 3.8; sc.top = 4.4; sc.bottom = -4.4; sc.near = 1; sc.far = 18; sol.shadow.bias = -0.0005; sol.shadow.normalBias = 0.012; sol.shadow.radius = 2.4;
    scene.add(sol); scene.add(sol.target);
    const LUZ = V(-SOL.x, 0, -SOL.z).normalize();           // hacia dónde cae la sombra en el suelo

    /* ---------------- canicas ---------------- */
    const esfG = new THREE.SphereGeometry(BR, 40, 26), dentroG = new THREE.SphereGeometry(BR * 0.8, 22, 14), facG = new THREE.IcosahedronGeometry(BR * 1.03, 1);
    const mats = {}, todosM = [];
    /* Lo que se ve A TRAVÉS del vidrio: un cubo pintado (cielo arriba, tierra abajo con el foco de luz que concentra la canica)
       que se mira con refracción. No cuesta nada: son seis dibujitos de 128 px. */
    const caraC = dib => { const c = document.createElement('canvas'); c.width = c.height = 128; dib(c.getContext('2d'), 128); return c; };
    const radial = (g, w, x, y, r, paradas) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); paradas.forEach(q => gr.addColorStop(q[0], q[1])); g.fillStyle = gr; g.fillRect(0, 0, w, w); };
    const cLado = caraC((g, w) => { const gr = g.createLinearGradient(0, 0, 0, w); gr.addColorStop(0, '#a9d4ff'); gr.addColorStop(.44, '#fffaf0'); gr.addColorStop(.56, '#e6dccc'); gr.addColorStop(1, '#b4a694'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const cArriba = caraC((g, w) => radial(g, w, w * .5, w * .5, w * .75, [[0, '#ffffff'], [.35, '#d6ebff'], [1, '#93c6f8']]));
    const cAbajo = caraC((g, w) => { radial(g, w, w * .5, w * .5, w * .72, [[0, '#ffffff'], [.25, '#f8f2e8'], [.55, '#e0d6c8'], [.85, '#bcae9e'], [1, '#9c8e7e']]); g.globalCompositeOperation = 'lighter'; radial(g, w, w * .4, w * .38, w * .2, [[0, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]); });
    const cubo = new THREE.CubeTexture([cLado, cLado, cArriba, cAbajo, cLado, cLado]); cubo.encoding = THREE.sRGBEncoding; cubo.mapping = THREE.CubeRefractionMapping; cubo.needsUpdate = true; extras.push(cubo);
    if (CON_FOTO) {      // a través del vidrio se ve, de cabeza y aumentada, la misma tierra de la foto con el foco de luz que concentra la canica
      const img = new Image();
      img.onload = () => {
        const g = cAbajo.getContext('2d'), w = 128; g.globalCompositeOperation = 'source-over'; g.drawImage(img, 0, 0, w, w);
        g.fillStyle = 'rgba(255,240,220,.28)'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter'; radial(g, w, w * .4, w * .38, w * .22, [[0, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]);
        const l = cLado.getContext('2d'); l.globalAlpha = .7; l.drawImage(img, 0, w * .56, w, w * .44); l.globalAlpha = 1; cubo.needsUpdate = true;
      };
      img.src = 'img/tex/dirt_diff.jpg';
    }
    /* la cáscara: vidrio pulido que solo deja ver sus reflejos (lo demás es transparente) */
    const cascaraM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transmission: 1, transparent: true, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.03 });
    todosM.push(cascaraM);
    function matCanica(estilo, dueno, tir) {
      const k = estilo + '|' + dueno + '|' + (tir ? 1 : 0); if (mats[k]) return mats[k];
      const P = PROPS[estilo], c = colores[dueno % colores.length] || COL[0], q = { facetas: !!P.facetas, color: lin(c), metal: P.m, base: null, dentro: null };
      OJ.semilla(101 + dueno * 13 + ESTILOS.indexOf(estilo) * 7 + (tir ? 3 : 0));
      if (P.vidrio != null) {      // vidrio: fondo refractado teñido del color del cristal + lo de adentro + la cáscara
        q.base = new THREE.MeshBasicMaterial({ envMap: cubo, color: lin(P.vidrio ? mz(P.vidrio, c, .12) : mz(c, '#ffffff', .2)), refractionRatio: 0.74, transparent: true, depthWrite: false });
        const t = tex(512, 256, (g, w, h) => { ADENTRO[estilo](g, w, h, c, OJ.rnd); if (tir) aroTirito(g, w, h); });
        q.dentro = std({ map: t, alphaTest: 0.4, transparent: true, side: THREE.DoubleSide, roughness: P.r, metalness: 0, envMapIntensity: P.env, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: P.emi });
        todosM.push(q.base, q.dentro);
      } else {
        const t = tex(512, 256, (g, w, h) => { PINTA[estilo](g, w, h, c, OJ.rnd); if (tir) aroTirito(g, w, h); });
        const m = q.base = new THREE.MeshPhysicalMaterial({ map: t, roughness: P.r, metalness: P.m, envMapIntensity: P.env, flatShading: !!P.facetas, clearcoat: P.cc || 0, clearcoatRoughness: 0.03 });
        if (P.emi) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = t; m.emissiveIntensity = P.emi; }       // deja pasar la luz
        todosM.push(m);
      }
      return (mats[k] = q);
    }
    const causG = plano(BR * 3.2, BR * 3.2), sombG = plano(BR * 3, BR * 3);
    const sombT = tex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(20,10,4,.6)'); gr.addColorStop(.5, 'rgba(20,10,4,.3)'); gr.addColorStop(1, 'rgba(20,10,4,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const sombM = new THREE.MeshBasicMaterial({ map: sombT, transparent: true, depthWrite: false });
    /* sombra larga de la tarde (elipse estirada hacia donde cae la luz) y el destello del sol en el vidrio */
    const largaM = new THREE.MeshBasicMaterial({ map: sombT, transparent: true, opacity: .75, depthWrite: false }), largaG = plano(BR * 2.6, BR * 2.6);
    const chispaM = new THREE.SpriteMaterial({ map: OJ.dotTex, color: 0xfffaf0, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const medio = V(0, 0, 0), mirada = V(0, 0, 0); todosM.push(largaM, chispaM);
    let objs = [], porId = new Map();
    const qd = new THREE.Quaternion(), eje = V(1, 0, 0);
    function soltar(o) { scene.remove(o.m); scene.remove(o.cau); scene.remove(o.som); scene.remove(o.larga); scene.remove(o.chispaS); o.cau.material.dispose(); }
    view.armar = function (lista) {
      objs.forEach(soltar); objs = []; porId = new Map(); tiro = null; view.guia(null); manoS.vis = false;
      (lista || []).forEach((c, i) => {
        const dueno = (c['dueño'] != null ? c['dueño'] : c.dueno) | 0, est = PROPS[c.estilo] ? c.estilo : estiloBase, mat = matCanica(est, dueno, !!c.tirito);
        const m = mesh(scene, mat.facetas ? facG : esfG, mat.base, V(+c.x || 0, BR, +c.z || 0)); m.receiveShadow = false;
        if (mat.dentro) { mesh(m, dentroG, mat.dentro, null, false); mesh(m, esfG, cascaraM, null, false); }      // se dibujan en este orden: fondo, lo de adentro y la cáscara
        m.quaternion.setFromEuler(new THREE.Euler(rnd() * TAU, rnd() * TAU, rnd() * TAU));
        /* luz de color que el vidrio concentra en el suelo, del lado de la sombra */
        const cau = mesh(scene, causG, new THREE.MeshBasicMaterial({ map: OJ.dotTex, color: mat.color, transparent: true, opacity: mat.metal > .5 ? .2 : .42, depthWrite: false, blending: THREE.AdditiveBlending }), V(0, 0.008, 0), false); cau.renderOrder = 3;
        const som = mesh(scene, sombG, sombM, V(0, 0.006, 0), false); som.renderOrder = 2;
        const larga = mesh(scene, largaG, largaM, V(0, 0.005, 0), false); larga.renderOrder = 2; larga.rotation.y = Math.atan2(LUZ.x, LUZ.z);
        const chispaS = new THREE.Sprite(chispaM); chispaS.scale.setScalar(BR * (mat.metal > .5 ? 1.3 : 1.05)); chispaS.renderOrder = 6; scene.add(chispaS);
        const o = { id: c.id, dueno, tir: !!c.tirito, i, m, col: mat.color, cau, som, larga, chispaS, px: +c.x || 0, pz: +c.z || 0, y: 0, vy: 0, salto: 0, anim: null, dentro: false, s: 1 };
        objs.push(o); porId.set(c.id, o);
      });
      fis.poner(lista); objs.forEach(o => { const b = fis.b[o.i]; o.dentro = b.x * b.x + b.z * b.z < RC * RC; });
      colocar();
    };
    function colocar() {
      medio.copy(SOL).normalize().add(mirada.copy(cam.position).normalize()).normalize();      // el reflejo del sol queda donde la normal parte en dos la luz y la mirada
      objs.forEach(o => {
        const b = fis.b[o.i], dx = b.x - o.px, dz = b.z - o.pz, d = Math.hypot(dx, dz);
        if (d > 1e-6 && d < 0.5) { eje.set(dz / d, 0, -dx / d); qd.setFromAxisAngle(eje, d / BR); o.m.quaternion.premultiply(qd); }
        o.px = b.x; o.pz = b.z;
        o.m.position.set(b.x, BR * o.s + o.y, b.z); o.m.scale.setScalar(o.s);
        const k = 1 / (1 + o.y * 5);
        o.cau.position.set(b.x + LUZ.x * (BR * 1.15 + o.y * .6), 0.008, b.z + LUZ.z * (BR * 1.15 + o.y * .6)); o.cau.scale.setScalar(o.s * k);
        o.som.position.set(b.x + LUZ.x * o.y * .3, 0.006, b.z + LUZ.z * o.y * .3); o.som.scale.setScalar(o.s * (1 + o.y * 2)); o.som.visible = o.m.visible; o.cau.visible = o.m.visible;
        o.larga.position.set(b.x + LUZ.x * (BR * 1.5 + o.y * .8), 0.005, b.z + LUZ.z * (BR * 1.5 + o.y * .8)); o.larga.scale.set(o.s * k * .9, 1, o.s * k * 2.1); o.larga.visible = o.m.visible;
        o.chispaS.position.set(b.x + medio.x * BR * o.s * .92, BR * o.s + o.y + medio.y * BR * o.s * .92, b.z + medio.z * BR * o.s * .92); o.chispaS.visible = o.m.visible;
      });
    }
    view.posiciones = () => objs.filter(o => fis.b[o.i].on).map(o => { const b = fis.b[o.i]; return { id: o.id, 'dueño': o.dueno, dueno: o.dueno, x: b.x, z: b.z, dentro: b.x * b.x + b.z * b.z < RC * RC, tirito: o.tir }; });
    view.dentro = (x, z) => x * x + z * z < RC * RC;
    view.mover = function (id, x, z) { const o = porId.get(id); if (!o) return false; const b = fis.b[o.i]; b.x = +x || 0; b.z = +z || 0; b.vx = b.vz = 0; b.on = true; o.px = b.x; o.pz = b.z; o.m.visible = true; o.s = 1; o.anim = null; o.y = 0.12; o.vy = 0; o.dentro = view.dentro(b.x, b.z); guiaK = ''; return true; };
    view.quitar = function (id, cb) { const o = porId.get(id); if (!o || !fis.b[o.i].on) { if (cb) cb(); return false; } o.anim = { t: 0, cb }; OJ.snd.punto(); return true; };

    /* ---------------- polvo, chispas y papelitos ---------------- */
    const NP = 220, pP = new Float32Array(NP * 3), pC = new Float32Array(NP * 4), pV = new Float32Array(NP * 3), pL = new Float32Array(NP), pD = new Float32Array(NP), pGr = new Float32Array(NP);
    const pG = new THREE.BufferGeometry(); pG.setAttribute('position', new THREE.BufferAttribute(pP, 3)); pG.setAttribute('color', new THREE.BufferAttribute(pC, 4));
    const polvo = new THREE.Points(pG, new THREE.PointsMaterial({ size: 0.13, map: OJ.dotTex, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false })); polvo.frustumCulled = false; polvo.renderOrder = 6; scene.add(polvo);
    let pN = 0, pVivo = false;
    const POLVO = lin(0xd9b88c), BLANCO = lin(0xffffff), ORO = lin(0xffd04a);
    function chispa(x, y, z, vx, vy, vz, c, dur, grav) {
      const i = pN; pN = (pN + 1) % NP; pP[i * 3] = x; pP[i * 3 + 1] = y; pP[i * 3 + 2] = z; pV[i * 3] = vx; pV[i * 3 + 1] = vy; pV[i * 3 + 2] = vz;
      pC[i * 4] = c.r; pC[i * 4 + 1] = c.g; pC[i * 4 + 2] = c.b; pC[i * 4 + 3] = 1; pL[i] = 1; pD[i] = dur; pGr[i] = grav == null ? 3 : grav; pVivo = true;
    }
    function nube(x, z, n, fuerza) { for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = (0.15 + Math.random() * 0.5) * fuerza; chispa(x, 0.03, z, Math.cos(a) * v, 0.15 + Math.random() * 0.4 * fuerza, Math.sin(a) * v, POLVO, 0.45 + Math.random() * 0.4, 0.6); } }
    function destello(x, y, z, n, c, v0) { for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = v0 * (0.4 + Math.random()); chispa(x, y, z, Math.cos(a) * v, 0.6 + Math.random() * 1.6, Math.sin(a) * v, k % 3 ? c : BLANCO, 0.5 + Math.random() * 0.5); } }
    const NC = 110, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.045), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), NC), cP = [];
    for (let i = 0; i < NC; i++) { cP.push({ on: 0, p: V(0, 0, 0), v: V(0, 0, 0), e: new THREE.Euler(), w: V(0, 0, 0), t: 0 }); dummy.scale.setScalar(0); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix); conf.setColorAt(i, BLANCO); }
    conf.frustumCulled = false; conf.visible = false; conf.renderOrder = 7; scene.add(conf);
    let cN = 0;
    function confeti(x, z, n, cols) {
      for (let k = 0; k < n; k++) {
        const c = cP[cN], a = Math.random() * TAU, v = 0.5 + Math.random() * 1.6; conf.setColorAt(cN, cols[k % cols.length]); cN = (cN + 1) % NC;
        c.on = 1; c.p.set(x, 0.15, z); c.v.set(Math.cos(a) * v, 2.2 + Math.random() * 2.2, Math.sin(a) * v); c.e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); c.w.set((Math.random() - .5) * 14, (Math.random() - .5) * 14, (Math.random() - .5) * 14); c.t = 3.2 + Math.random() * 1.2;
      }
      conf.instanceColor.needsUpdate = true; conf.visible = true;
    }
    view.celebrar = function (id) {
      const o = porId.get(id), b = o ? fis.b[o.i] : null, x = b ? b.x : 0, z = b ? b.z : 0, c = o ? o.col : ORO;
      confeti(x, z, 70, [c, c, BLANCO, ORO, lin(0xff5a7a), lin(0x4ad2ff)]); destello(x, 0.15, z, 40, ORO, 1.6);
      if (o) { o.salto = 3; o.vy = 2.4; }
      OJ.snd.punto(); OJ.vib(30);
    };

    /* ---------------- la mano que da el tingazo ---------------- */
    const mano = new THREE.Group(); mano.visible = false; scene.add(mano);
    const pielM = std({ color: 0xa8683c, roughness: .7, metalness: 0, envMapIntensity: .15 }), unaM = std({ color: 0xf0cdb4, roughness: .3, metalness: 0, envMapIntensity: .6 });
    const bolaG = new THREE.SphereGeometry(1, 20, 14);
    const parte = (padre, mat, sx, sy, sz, x, y, z) => { const m = mesh(padre, bolaG, mat, V(x, y, z)); m.scale.set(sx, sy, sz); m.receiveShadow = false; return m; };
    const cuerpo = new THREE.Group(); mano.add(cuerpo);
    const pulgar = new THREE.Group(); cuerpo.add(pulgar); pulgar.position.set(0, 0.06, BR + 0.27);
    parte(pulgar, pielM, .04, .034, .13, 0, 0, -.12); parte(pulgar, unaM, .028, .012, .04, 0, .027, -.2);
    parte(cuerpo, pielM, .125, .085, .15, .04, .095, BR + .37);                               // puño
    parte(cuerpo, pielM, .04, .036, .1, -.035, .125, BR + .22).rotation.x = .35;                // índice que sostiene el pulgar
    for (let k = 0; k < 3; k++) parte(cuerpo, pielM, .04, .04, .07, .03 + k * .055, .15 - k * .012, BR + .27 + k * .02);
    const brazo = mesh(cuerpo, new THREE.CylinderGeometry(.07, .085, .7, 16), pielM, V(.06, .22, BR + .78)); brazo.rotation.x = Math.PI / 2 - .36; brazo.receiveShadow = false;
    const manoS = { vis: false, k: 0, id: null, ang: 0, f: 0, fa: 0, golpe: -1, x: 0, z: 0 };
    view.dedo = function (id, ang, fuerza) {
      const o = id == null ? null : porId.get(id); if (!o) { manoS.vis = false; return; }
      manoS.vis = true; manoS.id = id; manoS.ang = +ang || 0; manoS.f = clamp(+fuerza || 0, 0, 1); manoS.golpe = -1;
    };

    /* ---------------- guía de puntos ---------------- */
    const NG = 34, guiaM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, toneMapped: false });
    const puntos = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), guiaM, NG); puntos.frustumCulled = false; puntos.visible = false; puntos.renderOrder = 4; scene.add(puntos);
    const aro = mesh(scene, new THREE.RingGeometry(BR * .78, BR * 1.02, 30).rotateX(-Math.PI / 2), guiaM, V(0, 0.012, 0), false); aro.visible = false; aro.renderOrder = 4;
    let guiaK = '', guiaOn = false;
    view.guia = function (id, ang, fuerza) {
      const o = id == null ? null : porId.get(id);
      if (!o || tiro) { puntos.visible = false; aro.visible = false; guiaOn = false; guiaK = ''; return; }
      const b0 = fis.b[o.i], k = id + '|' + (+ang).toFixed(4) + '|' + (+fuerza).toFixed(3) + '|' + b0.x.toFixed(3) + '|' + b0.z.toFixed(3); if (k === guiaK) return; guiaK = k; guiaOn = true;
      sim.copiar(fis); if (!sim.tirar(id, ang, fuerza)) return;
      const q = sim.b[o.i], pts = []; let ux = q.x, uz = q.z, n = 0, golpe = -1, pasos = 0, sx = 0, sz = 0;
      while (pasos < 1500 && sim.paso()) {
        pasos++;
        if (golpe < 0 && sim.ev.primera >= 0) { golpe = sim.ev.primera; sx = q.x; sz = q.z; pasos = 1500 - 50; }      // 50 pasos más: hacia dónde sale la golpeada
        if (golpe < 0 && Math.hypot(q.x - ux, q.z - uz) >= 0.085) { ux = q.x; uz = q.z; if (n < NG - 6) pts.push([ux, uz, 0.02 * (1 - n / NG * .5)]), n++; }
      }
      if (golpe >= 0) { const h = sim.b[golpe], h0 = fis.b[golpe], dx = h.x - h0.x, dz = h.z - h0.z, d = Math.hypot(dx, dz); if (d > 0.004) for (let s = 1; s <= 5; s++) pts.push([h0.x + dx / d * (BR + s * 0.075), h0.z + dz / d * (BR + s * 0.075), 0.014]); aro.position.set(sx, 0.012, sz); } else aro.position.set(q.x, 0.012, q.z);
      for (let i = 0; i < NG; i++) { const p = pts[i]; if (p) { dummy.position.set(p[0], 0.011, p[1]); dummy.scale.setScalar(p[2]); } else dummy.scale.setScalar(0); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); puntos.setMatrixAt(i, dummy.matrix); }
      puntos.instanceMatrix.needsUpdate = true; puntos.visible = true; aro.visible = true;
    };

    /* ---------------- el surco que deja el tirito en la arena (se borra solo) ---------------- */
    const NH = 110, hP = new Float32Array(NH * 12), hG = new THREE.BufferGeometry();
    { const ix = []; for (let k = 0; k < NH; k++) ix.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 1, k * 4 + 2, k * 4 + 3); hG.setAttribute('position', new THREE.BufferAttribute(hP, 3)); hG.setIndex(ix); hG.setDrawRange(0, 0); }
    const surco = mesh(scene, hG, new THREE.MeshBasicMaterial({ color: lin(0x4a2c12), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), null, false); surco.frustumCulled = false; surco.renderOrder = 0.5;
    const hS = { n: 0, x: 0, z: 0, op: 0 };
    function surcoHasta(x, z) {
      const dx = x - hS.x, dz = z - hS.z, d = Math.hypot(dx, dz); if (d < 0.045 || hS.n >= NH) return;
      const ox = -dz / d * BR * 0.3, oz = dx / d * BR * 0.3, o = hS.n++ * 12, y = 0.003;
      hP[o] = hS.x - ox; hP[o + 1] = y; hP[o + 2] = hS.z - oz; hP[o + 3] = hS.x + ox; hP[o + 4] = y; hP[o + 5] = hS.z + oz; hP[o + 6] = x - ox; hP[o + 7] = y; hP[o + 8] = z - oz; hP[o + 9] = x + ox; hP[o + 10] = y; hP[o + 11] = z + oz;
      hS.x = x; hS.z = z; hG.setDrawRange(0, hS.n * 6); hG.attributes.position.needsUpdate = true;
    }

    /* ---------------- el tiro ---------------- */
    let tiro = null, tt = 0, sonT = 0;
    function alChocar(tipo, vn, i, j) {
      if (tipo === 'bola') {
        const a = fis.b[i], c = fis.b[j], x = (a.x + c.x) / 2, z = (a.z + c.z) / 2;
        if (vn > 0.25 && tt - sonT > 0.03) { sonT = tt; OJ.snd.canica(Math.min(1, vn * .55)); if (vn > 1.2) OJ.vib(8); }
        if (vn > 0.5) { nube(x, z, Math.min(7, 2 + vn * 2 | 0), 0.6 + vn * 0.25); for (let k = 0; k < 4; k++) { const an = Math.random() * TAU; chispa(x, BR, z, Math.cos(an) * vn * .4, .3 + Math.random() * .8, Math.sin(an) * vn * .4, BLANCO, .25, 2); } }
      } else if (vn > 0.4) nube(fis.b[i].x, fis.b[i].z, 4, 0.8);
    }
    view.tirar = function (id, ang, fuerza, cb) {
      const o = porId.get(id); if (!o || tiro || !fis.tirar(id, ang, fuerza)) return false;
      view.guia(null);
      const b = fis.b[o.i]; tiro = { cb, acc: 0, t: 0, id, rastro: 0 }; hS.n = 0; hS.x = b.x; hS.z = b.z; hS.op = 0.13; hG.setDrawRange(0, 0);
      if (!manoS.vis || manoS.id !== id) { manoS.id = id; manoS.ang = ang; manoS.f = fuerza; manoS.fa = fuerza; manoS.k = Math.max(manoS.k, .85); }
      manoS.vis = false; manoS.golpe = 0; manoS.ang = ang; manoS.x = b.x; manoS.z = b.z;
      OJ.snd.taco(0.35 + fuerza * 0.65); nube(b.x - Math.sin(ang) * BR, b.z + Math.cos(ang) * BR, 5 + fuerza * 5 | 0, 0.7 + fuerza);
      return true;
    };
    view.ocupado = () => !!tiro || objs.some(o => o.anim);

    /* ---------------- toques ---------------- */
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), piso = new THREE.Plane(V(0, 1, 0), 0);
    view.sueloEn = function (x, y) {
      cam.updateMatrixWorld(); ndc.set(x / OJ.W * 2 - 1, -(y / OJ.H * 2 - 1)); ray.setFromCamera(ndc, cam);
      const p = ray.ray.intersectPlane(piso, tmp); return p ? { x: p.x, z: p.z } : null;
    };
    view.aPantalla = function (x, z, y) { cam.updateMatrixWorld(); tmp.set(x, y || 0, z).project(cam); return { x: (tmp.x + 1) / 2 * OJ.W, y: (1 - tmp.y) / 2 * OJ.H }; };
    view.canicaEn = function (x, y) {
      let mejor = null, md = 1e9; const a = view.aPantalla(0, 0), b = view.aPantalla(BR, 0), lim = Math.max(26, Math.abs(b.x - a.x) * 2.2);
      objs.forEach(o => { const q = fis.b[o.i]; if (!q.on) return; const p = view.aPantalla(q.x, q.z, BR), d = Math.hypot(p.x - x, p.y - y); if (d < lim && d < md) { md = d; mejor = o; } });
      return mejor ? mejor.id : null;
    };

    /* ---------------- cámara: alta, sigue la acción ---------------- */
    const EL = 1.0, SE = Math.sin(EL), CE = Math.cos(EL), BANDA = [0.19, 0.83];
    let fitW = 0, fitH = 0, distBase = 8, tzBase = 0.3, zf = 1, fx = 0, fz = 0, primer = true;
    const XB = RC + 0.2, ZA = -(RC + 0.2), ZB = RAYA + BR + 0.25;
    function encuadrar() {
      fitW = OJ.W; fitH = OJ.H; const asp = fitW / fitH, th = Math.tan(cam.fov * Math.PI / 360), hiMax = 1 - 2 * BANDA[0], loMin = 1 - 2 * BANDA[1], r = [0, 0, 0];
      const P = [[-XB, 0, ZA], [XB, 0, ZA], [-XB, 0, ZB], [XB, 0, ZB], [0, 2 * BR, ZA], [XB, 0, 0]];
      const medir = (dist, tz) => { r[0] = 0; r[1] = 9; r[2] = -9; P.forEach(p => { const dy = p[1] - SE * dist, dz = p[2] - tz - CE * dist, zc = -(dy * SE + dz * CE), ny = (dy * CE - dz * SE) / (zc * th); r[0] = Math.max(r[0], Math.abs(p[0]) / (zc * th * asp)); r[1] = Math.min(r[1], ny); r[2] = Math.max(r[2], ny); }); };
      const centrar = dist => { let a = -6, b = 6, tz = 0; for (let k = 0; k < 24; k++) { tz = (a + b) / 2; medir(dist, tz); if ((r[1] + r[2]) / 2 < (hiMax + loMin) / 2) a = tz; else b = tz; } return tz; };
      let lo = 2, hi = 40;
      for (let n = 0; n < 26; n++) { const dist = (lo + hi) / 2; centrar(dist); if (r[0] <= 0.97 && r[2] - r[1] <= hiMax - loMin) hi = dist; else lo = dist; }
      distBase = hi; tzBase = centrar(hi);
    }
    view.resize = () => { encuadrar(); };

    /* ---------------- bucle ---------------- */
    view.update = function (dt) {
      tt += dt;
      if (tiro) {
        tiro.acc += dt; tiro.t += dt; let n = 0, vivo = true;
        while (tiro.acc >= DT && n < 14) { vivo = fis.paso(alChocar); tiro.acc -= DT; n++; if (!vivo) break; }
        if (n >= 14) tiro.acc = 0;
        /* polvito que levanta la canica rápida y chispa al cruzar la raya de tiza */
        const q = fis.b[porId.get(tiro.id).i], vq = Math.hypot(q.vx, q.vz); surcoHasta(q.x, q.z);
        tiro.rastro += vq * dt; if (tiro.rastro > 0.16 && vq > 1.2) { tiro.rastro = 0; chispa(q.x, 0.03, q.z, (Math.random() - .5) * .3, .2 + Math.random() * .3, (Math.random() - .5) * .3, POLVO, .5, .5); }
        objs.forEach(o => { const b = fis.b[o.i]; if (!b.on) return; const d = b.x * b.x + b.z * b.z < RC * RC; if (d !== o.dentro) { o.dentro = d; if (!d && !o.tir) { destello(b.x, BR, b.z, 14, o.col, 1); nube(b.x, b.z, 5, 1); } } });
        if (!vivo || tiro.t > 14) {
          fis.b.forEach(b => { b.vx = b.vz = 0; });
          const cb = tiro.cb, res = fis.resultado(); tiro = null; if (cb) cb(res);
        }
      }
      if (!tiro && hS.op > 0) hS.op = Math.max(0, hS.op - dt * 0.035);
      surco.material.opacity = hS.op; surco.visible = hS.op > 0.003;
      /* saltos y canicas que salen del juego */
      objs.forEach(o => {
        if (o.anim) {
          const a = o.anim; a.t += dt / 0.7; const u = Math.min(a.t, 1), b = fis.b[o.i];
          o.y = Math.sin(u * Math.PI * .5) * 0.7; o.s = u < .6 ? 1 + .25 * Math.sin(u / .6 * Math.PI) : Math.max(0.001, 1 - (u - .6) / .4);
          qd.setFromAxisAngle(eje.set(0, 1, 0), dt * 14); o.m.quaternion.premultiply(qd);
          if (Math.random() < .6) chispa(b.x + (Math.random() - .5) * .1, BR + o.y, b.z + (Math.random() - .5) * .1, (Math.random() - .5) * .5, Math.random() * .6, (Math.random() - .5) * .5, Math.random() < .5 ? ORO : o.col, .5, 1.5);
          if (u >= 1) { b.on = false; o.m.visible = false; o.anim = null; o.y = 0; destello(b.x, 0.7, b.z, 18, ORO, 1.2); const cb = a.cb; if (cb) cb(); }
        } else if (o.y > 0 || o.vy !== 0) {
          o.vy -= 9.8 * dt; o.y += o.vy * dt;
          if (o.y <= 0) { o.y = 0; if (o.salto > 0) { o.salto--; o.vy = 1.4 + o.salto * 0.5; } else o.vy = Math.abs(o.vy) > 0.6 ? -o.vy * 0.35 : 0; }
        }
      });
      colocar();
      /* mano */
      const mo = porId.get(manoS.id);
      manoS.k += ((manoS.vis ? 1 : 0) - manoS.k) * (1 - Math.exp(-dt * (manoS.vis ? 14 : 7)));
      manoS.fa += (manoS.f - manoS.fa) * (1 - Math.exp(-dt * 16));
      if (manoS.golpe >= 0) manoS.golpe += dt;
      mano.visible = manoS.k > 0.02 && !!mo;
      if (mano.visible) {
        if (manoS.golpe < 0) { const b = fis.b[mo.i]; manoS.x = b.x; manoS.z = b.z; }
        const g = manoS.golpe, tiembla = manoS.golpe < 0 ? Math.sin(tt * 38) * 0.004 * manoS.fa : 0;
        const atras = g < 0 ? 0.03 + 0.15 * manoS.fa : 0.03 + 0.15 * manoS.fa + g * 1.4;
        mano.position.set(manoS.x, 0, manoS.z); mano.rotation.y = -manoS.ang;
        cuerpo.position.set(tiembla, g < 0 ? 0 : g * 0.6, atras); cuerpo.scale.setScalar(0.4 + 0.6 * manoS.k);
        pulgar.position.z = BR + 0.27 + (g < 0 ? 0.05 * manoS.fa : -0.1 * Math.min(1, g / 0.05) - atras * (g < 0.12 ? 1 : 0) * 0);
        pulgar.rotation.x = g < 0 ? 0.25 * manoS.fa : -0.25;
      }
      /* guía que late */
      if (guiaOn) guiaM.opacity = 0.7 + 0.25 * Math.sin(tt * 6);
      /* partículas */
      if (pVivo) {
        pVivo = false;
        for (let i = 0; i < NP; i++) { if (pL[i] <= 0) continue; pL[i] -= dt / pD[i]; pV[i * 3 + 1] -= pGr[i] * dt; pP[i * 3] += pV[i * 3] * dt; pP[i * 3 + 1] = Math.max(0.02, pP[i * 3 + 1] + pV[i * 3 + 1] * dt); pP[i * 3 + 2] += pV[i * 3 + 2] * dt; pC[i * 4 + 3] = Math.max(0, pL[i]) * .9; if (pL[i] > 0) pVivo = true; }
        pG.attributes.position.needsUpdate = true; pG.attributes.color.needsUpdate = true;
      }
      if (conf.visible) {
        let vivos = 0;
        for (let i = 0; i < NC; i++) {
          const c = cP[i]; if (!c.on) continue; vivos++; c.t -= dt;
          if (c.on === 1) { c.v.y = Math.max(c.v.y - 6 * dt, -0.9); const fr = Math.exp(-dt * 1.6); c.v.x *= fr; c.v.z *= fr; c.p.addScaledVector(c.v, dt); c.e.x += c.w.x * dt; c.e.y += c.w.y * dt; c.e.z += c.w.z * dt; if (c.v.y < 0 && c.p.y <= 0.012) { c.p.y = 0.012 + i * 0.0001; c.on = 2; c.e.set(-Math.PI / 2, 0, c.e.z); } }
          let s = c.t < 0.5 ? Math.max(0, c.t / 0.5) : 1; if (c.t <= 0) { c.on = 0; s = 0; }
          dummy.position.copy(c.p); dummy.rotation.copy(c.e); dummy.scale.setScalar(s); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix);
        }
        conf.instanceMatrix.needsUpdate = true; if (!vivos) conf.visible = false;
      }
      /* cámara: se aleja lo justo para que no se pierda ninguna canica y se corre un poco hacia la acción */
      if (OJ.W !== fitW || OJ.H !== fitH) encuadrar();
      let need = 1, ax = 0, az = 0, na = 0; const zc = (ZA + ZB) / 2, zh = (ZB - ZA) / 2;
      objs.forEach(o => { const b = fis.b[o.i]; if (!b.on || o.anim) return; need = Math.max(need, (Math.abs(b.x) + 0.12) / XB, (Math.abs(b.z - zc) + 0.12) / zh); if (b.vx !== 0 || b.vz !== 0) { ax += b.x; az += b.z; na++; } });
      need = Math.min(need, 2.1);
      const kx = na ? ax / na * 0.22 : 0, kz = na ? az / na * 0.18 : 0, lerp = primer ? 1 : 1 - Math.exp(-dt * (need > zf ? 5 : 1.6));
      zf += (need - zf) * lerp; fx += (kx - fx) * (primer ? 1 : 1 - Math.exp(-dt * 2.5)); fz += (kz - fz) * (primer ? 1 : 1 - Math.exp(-dt * 2.5)); primer = false;
      const dist = distBase * zf, cz = tzBase + fz;
      cam.position.set(fx, SE * dist, cz + CE * dist); cam.lookAt(fx, 0, cz);
    };

    view.dispose = function () { objs.forEach(o => o.cau.material.dispose()); extras.forEach(t => t.dispose()); todosM.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); if (sol.shadow.map) sol.shadow.map.dispose(); conf.dispose(); puntos.dispose(); piedras.dispose(); OJ.liberar(scene); };

    /* una partida de muestra para que nunca se vea vacío; el juego llama armar() con lo suyo */
    view.muestra = function () {
      const l = []; let id = 0;
      [[0, 0], [0.3, 0.12], [-0.28, 0.2], [0.1, -0.32], [-0.2, -0.22], [0.36, -0.3], [-0.45, -0.05], [0.05, 0.42]].forEach((p, i) => l.push({ id: id++, 'dueño': i % 2, x: p[0], z: p[1] }));
      l.push({ id: 't0', 'dueño': 0, x: 0, z: RAYA, tirito: true }); l.push({ id: 't1', 'dueño': 1, x: 0.5, z: RAYA, tirito: true });
      view.armar(l); return l;
    };
    view.armar([]);
    return view;
  };
})();
