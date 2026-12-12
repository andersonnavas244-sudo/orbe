/*
 * Cartas 3D — SOLO la parte visual (mesa, baraja española y animaciones). Las reglas y los turnos van en otro archivo.
 * Sirve para chinchón, carga montón y veintiuna. Baraja española de 40 o 48 cartas, con arte propio dibujado por código.
 * Una carta es { palo: 'oros' | 'copas' | 'espadas' | 'bastos', n: 1..12 }  (10 = sota, 11 = caballo, 12 = rey).
 * La mesa se ve desde arriba y en vertical: rivales arriba (cartas de espaldas), mazo y descarte al centro, las cartas
 * jugadas a la mesa debajo de ellos y tu mano abajo, grande y en abanico. Fichas y monedas a los lados.
 *
 * Uso:   const v = OJ.Cartas3D({ rivales: 1 | 2 | 3, baraja: 40 | 48 });  OJ.setGame(v);
 *   Opciones extra (para pruebas o vistas previas): { reverso: 'id', mesa: 'id' } en vez de lo que diga la tienda.
 *   Jugadores: j = 0 eres tú (abajo); j = 1..3 son los rivales, de izquierda a derecha.
 *   Devuelve { scene, cam, exposure, nombre, update(dt), dispose(), resize(w, h) } más:
 *
 *   v.mano(lista, jugables)          muestra tus cartas. jugables = índices que se levantan y brillan; las demás se agrisan.
 *                                    Sin jugables (null) todas se ven normales. Borra la elegida y las combinaciones.
 *   v.ordenarMano(lista)             las mismas cartas en otro orden: se deslizan a su nuevo puesto
 *   v.elegida(i)                     levanta la carta que el jugador tocó (-1: ninguna)
 *   v.combinaciones(grupos)          resalta escaleras o tríos: grupos = [[índices o cartas], ...]; cada grupo con su color,
 *                                    un poco levantado y separado del resto. null o [] lo quita. Llamar después de mano().
 *   v.rivales([n1, n2, n3])          cuántas cartas tiene cada rival (de espaldas)
 *   v.voltear(j, cartas)             muestra boca arriba las cartas del rival j (un null en la lista = esa sigue tapada)
 *   v.mazo(n)                        cuántas cartas quedan en el mazo (0 lo deja vacío)
 *   v.descarte(lista)                pone el descarte sin animación (la última de la lista queda arriba); [] lo vacía
 *   v.centro(lista)                  pone las cartas de la mesa sin animación; [] las quita
 *   v.repartir(reparto, cb)          reparte desde el mazo, una carta por jugador y por ronda. reparto =
 *                                    { mano: [cartas tuyas], rivales: [n1, n2, n3], mazo: cuántas quedan (opcional),
 *                                      descarte: carta que se voltea al final (opcional), centro: [cartas a la mesa] (opcional) }
 *   v.robar(j, carta, desde, cb)     el jugador j roba del 'mazo' o del 'descarte'. carta = la que robó (null si es un
 *                                    rival y no se sabe). Si j es 0 la carta queda al final de tu mano.
 *   v.descartar(j, carta, cb)        el jugador j tira esa carta boca arriba al descarte
 *   v.jugarAlCentro(j, carta, cb)    el jugador j pone esa carta boca arriba en la mesa
 *   v.recoger(j, cartas, cb)         las cartas de la mesa (todas si cartas es null) se van para el jugador j
 *   v.monton(j, n, carta)            montón del jugador j (carga montón): n cartas y la de arriba a la vista; n = 0 lo quita
 *   v.turno(j)                       ilumina el puesto de quien juega (-1 o null lo apaga)
 *   v.cartaEn(x, y)                  índice de la carta de tu mano bajo el dedo, o -1
 *   v.mazoEn(x, y)  v.descarteEn(x, y)  v.centroEn(x, y)   true/true/índice de la carta de la mesa (-1) bajo el dedo
 *   v.asiento(j)                     → { x, y } en píxeles del puesto del jugador j (para poner nombres o puntos en HTML)
 *   v.reiniciar()                    limpia la mesa para otra mano
 *   v.apuesta(j, n)                  (opcional, veintiuna) pila de fichas 3D frente al jugador j: n fichas apostadas; 0 la quita
 *   v.celebrar()                     confeti
 *   v.ocupado()                      true mientras hay una animación en curso
 * Después de robar/descartar/jugarAlCentro con j = 0 la mano ya queda al día; igual se puede llamar a mano() para marcar jugables.
 *
 * Diseños de la tienda (todos propios):
 *   OJ.prog.estilo('cartas.reverso') → 'clasico' (por defecto) | 'tricolor' | 'oro' | 'neon' | 'galaxia'
 *   OJ.prog.estilo('cartas.mesa')    → 'verde' (por defecto) | 'azul' | 'vino' | 'madera'
 * Todas las animaciones avanzan solo con update(dt).
 */
(function () {
  'use strict';
  const { V, std, tex, clamp } = OJ;
  const PI = Math.PI, DOS_PI = PI * 2, AL = 1.55;              // la carta mide 1 de ancho por AL de alto
  const FOV = 30, DIST = 10 / Math.tan(FOV * PI / 360), INCL = 0.17;
  const TINTA = { oros: '#b06a00', copas: '#c4122e', espadas: '#1a4fa8', bastos: '#1d7a36' };
  const PINTAS = { oros: 0, copas: 1, espadas: 2, bastos: 3 };
  const NOMBRE = { 10: 'SOTA', 11: 'CABALLO', 12: 'REY' };
  const COLG = [0xffc83a, 0x3fe0ff, 0xff6ad0, 0x7dff7a, 0xff9a3c];   // colores de las combinaciones
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const disco = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, DOS_PI); g.fill(); };
  const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const clave = c => c ? c.palo + c.n : '';
  const snd = n => { try { if (OJ.snd && OJ.snd[n]) OJ.snd[n](); } catch (e) { /* sin sonido */ } };
  const FUENTE = '"Baloo 2", Nunito, sans-serif';

  /* ---------------- los cuatro palos (dibujo propio; s = medio tamaño) ---------------- */
  const PALO = {
    oros(g, x, y, s) {
      g.save(); g.translate(x, y);
      const gr = g.createRadialGradient(-s * .3, -s * .35, s * .1, 0, 0, s); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(.45, '#f6c63c'); gr.addColorStop(1, '#c98a0a');
      g.fillStyle = gr; disco(g, 0, 0, s);
      g.lineWidth = Math.max(1.5, s * .1); g.strokeStyle = '#7a4a00'; g.beginPath(); g.arc(0, 0, s - g.lineWidth / 2, 0, DOS_PI); g.stroke();
      g.lineWidth = Math.max(1, s * .05); g.strokeStyle = '#9a6200'; g.beginPath(); g.arc(0, 0, s * .7, 0, DOS_PI); g.stroke();
      g.fillStyle = '#a86a00'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * PI / 8, r = i % 2 ? s * .24 : s * .58; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fill();
      g.fillStyle = '#ffe58a'; disco(g, 0, 0, s * .15);
      if (s > 18) {                         // cordoncillo, rayos finos y brillo del canto
        g.fillStyle = '#8a5600'; for (let i = 0; i < 28; i++) { const a = i * DOS_PI / 28; disco(g, Math.sin(a) * s * .845, -Math.cos(a) * s * .845, s * .032); }
        g.strokeStyle = 'rgba(255,236,150,.9)'; g.lineWidth = Math.max(1, s * .035); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * PI / 4; g.moveTo(Math.sin(a) * s * .2, -Math.cos(a) * s * .2); g.lineTo(Math.sin(a) * s * .5, -Math.cos(a) * s * .5); } g.stroke();
        g.strokeStyle = '#7a4a00'; g.lineWidth = Math.max(1, s * .04); g.beginPath(); g.arc(0, 0, s * .15, 0, DOS_PI); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1.2, s * .07); g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, s * .93, PI * 1.08, PI * 1.42); g.stroke();
      g.strokeStyle = 'rgba(90,50,0,.35)'; g.beginPath(); g.arc(0, 0, s * .93, PI * .08, PI * .42); g.stroke();
      g.restore();
    },
    copas(g, x, y, s) {
      g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineWidth = Math.max(1.2, s * .075);
      g.fillStyle = '#e9b93a'; g.strokeStyle = '#7a4a00';
      g.beginPath(); g.moveTo(-s * .5, s * .98); g.lineTo(s * .5, s * .98); g.lineTo(s * .42, s * .8); g.quadraticCurveTo(s * .12, s * .74, s * .1, s * .42); g.lineTo(-s * .1, s * .42); g.quadraticCurveTo(-s * .12, s * .74, -s * .42, s * .8); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(0, s * .42, s * .2, s * .11, 0, 0, DOS_PI); g.fill(); g.stroke();
      const gr = g.createLinearGradient(-s * .7, 0, s * .7, 0); gr.addColorStop(0, '#f2566a'); gr.addColorStop(.5, '#d21f3c'); gr.addColorStop(1, '#9c1028');
      g.fillStyle = gr; g.strokeStyle = '#6a0a1a';
      g.beginPath(); g.moveTo(-s * .74, -s * .78); g.bezierCurveTo(-s * .74, s * .1, -s * .38, s * .36, 0, s * .36); g.bezierCurveTo(s * .38, s * .36, s * .74, s * .1, s * .74, -s * .78); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#f6d25a'; g.strokeStyle = '#7a4a00'; g.beginPath(); g.ellipse(0, -s * .78, s * .74, s * .18, 0, 0, DOS_PI); g.fill(); g.stroke();
      g.fillStyle = '#8a1022'; g.beginPath(); g.ellipse(0, -s * .77, s * .52, s * .09, 0, 0, DOS_PI); g.fill();
      g.strokeStyle = 'rgba(255,224,130,.95)'; g.lineWidth = Math.max(1, s * .07); g.beginPath(); g.moveTo(-s * .6, -s * .28); g.quadraticCurveTo(0, -s * .06, s * .6, -s * .28); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.ellipse(-s * .44, -s * .3, s * .09, s * .3, .12, 0, DOS_PI); g.fill();      // brillo del cuenco
      g.fillStyle = 'rgba(80,0,14,.28)'; g.beginPath(); g.ellipse(s * .46, -s * .22, s * .1, s * .32, -.14, 0, DOS_PI); g.fill();
      if (s > 18) {                         // piedras del cuenco y filo del pie
        g.strokeStyle = '#7a4a00'; g.lineWidth = Math.max(1, s * .04);
        [[-s * .3, '#3aa0e8'], [0, '#fff3b0'], [s * .3, '#3ac878']].forEach(q => { g.fillStyle = q[1]; g.beginPath(); g.arc(q[0], -s * (.17 - Math.abs(q[0]) / s * .12), s * .065, 0, DOS_PI); g.fill(); g.stroke(); });
        g.strokeStyle = 'rgba(255,246,200,.85)'; g.lineWidth = Math.max(1, s * .045); g.beginPath(); g.moveTo(-s * .36, s * .9); g.lineTo(s * .2, s * .9); g.stroke();
        g.beginPath(); g.arc(0, -s * .78, s * .62, PI * 1.08, PI * 1.45); g.stroke();
      }
      g.restore();
    },
    espadas(g, x, y, s) {
      g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineWidth = Math.max(1.2, s * .075);
      const gr = g.createLinearGradient(-s * .2, 0, s * .2, 0); gr.addColorStop(0, '#eef4ff'); gr.addColorStop(.49, '#b9cdf0'); gr.addColorStop(.51, '#5f8ad6'); gr.addColorStop(1, '#2f5fb8');
      g.fillStyle = gr; g.strokeStyle = '#143a80';
      g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .22, -s * .66); g.lineTo(s * .17, s * .38); g.lineTo(-s * .17, s * .38); g.lineTo(-s * .22, -s * .66); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#e9b93a'; g.strokeStyle = '#7a4a00'; rr(g, -s * .58, s * .35, s * 1.16, s * .18, s * .08); g.fill(); g.stroke();
      g.fillStyle = '#8a1a2a'; rr(g, -s * .11, s * .53, s * .22, s * .27, s * .04); g.fill(); g.stroke();
      g.fillStyle = '#e9b93a'; g.beginPath(); g.arc(0, s * .87, s * .14, 0, DOS_PI); g.fill(); g.stroke();
      g.beginPath(); g.arc(-s * .58, s * .44, s * .09, 0, DOS_PI); g.fill(); g.stroke(); g.beginPath(); g.arc(s * .58, s * .44, s * .09, 0, DOS_PI); g.fill(); g.stroke();      // remates de la guarda
      g.strokeStyle = 'rgba(20,58,128,.7)'; g.lineWidth = Math.max(1, s * .035); g.beginPath(); g.moveTo(0, -s * .86); g.lineTo(0, s * .34); g.stroke();                               // nervio de la hoja
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(1, s * .04); g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * .11, -s * .6); g.lineTo(-s * .09, s * .26); g.stroke();
      if (s > 18) {
        g.strokeStyle = 'rgba(255,246,200,.9)'; g.beginPath(); g.moveTo(-s * .46, s * .4); g.lineTo(s * .3, s * .4); g.stroke();
        g.strokeStyle = 'rgba(255,220,150,.75)'; g.lineWidth = Math.max(1, s * .03); for (let i = 0; i < 3; i++) { const yy = s * (.59 + i * .07); g.beginPath(); g.moveTo(-s * .1, yy); g.lineTo(s * .1, yy + s * .04); g.stroke(); }
      }
      g.restore();
    },
    bastos(g, x, y, s) {
      g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineWidth = Math.max(1.2, s * .075);
      const gr = g.createLinearGradient(-s * .4, 0, s * .4, 0); gr.addColorStop(0, '#62c264'); gr.addColorStop(.55, '#2c8a3c'); gr.addColorStop(1, '#145a26');
      g.fillStyle = gr; g.strokeStyle = '#0c3c18';
      g.beginPath(); g.moveTo(-s * .2, s * .94);
      g.lineTo(-s * .24, s * .3); g.lineTo(-s * .44, s * .18); g.lineTo(-s * .3, s * .02); g.lineTo(-s * .36, -s * .45); g.lineTo(-s * .54, -s * .6); g.lineTo(-s * .36, -s * .72);
      g.quadraticCurveTo(-s * .36, -s, 0, -s); g.quadraticCurveTo(s * .36, -s, s * .36, -s * .72);
      g.lineTo(s * .34, -s * .3); g.lineTo(s * .52, -s * .16); g.lineTo(s * .32, -s * .02); g.lineTo(s * .26, s * .5); g.lineTo(s * .42, s * .62); g.lineTo(s * .22, s * .74); g.lineTo(s * .2, s * .94);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#e9c98a'; g.strokeStyle = '#6a4a1a'; g.beginPath(); g.ellipse(0, s * .93, s * .2, s * .07, 0, 0, DOS_PI); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(8,50,20,.55)'; g.lineWidth = Math.max(1, s * .05); g.beginPath(); g.moveTo(-s * .08, -s * .7); g.lineTo(-s * .04, s * .1); g.moveTo(s * .14, -s * .5); g.lineTo(s * .08, s * .5); g.stroke();
      g.strokeStyle = 'rgba(214,255,190,.75)'; g.lineWidth = Math.max(1, s * .06); g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * .24, -s * .74); g.quadraticCurveTo(-s * .22, -s * .9, -s * .04, -s * .92); g.moveTo(-s * .24, -s * .6); g.lineTo(-s * .17, s * .1); g.stroke();      // brillo del lomo
      if (s > 18) {                         // nudos de la madera y brotes
        g.fillStyle = '#145a26'; g.strokeStyle = '#0c3c18'; g.lineWidth = Math.max(1, s * .035);
        [[s * .12, -s * .64, .3], [-s * .02, s * .28, -.2], [s * .06, -s * .12, .1]].forEach(q => { g.beginPath(); g.ellipse(q[0], q[1], s * .07, s * .11, q[2], 0, DOS_PI); g.fill(); g.stroke(); });
        g.fillStyle = '#8ad86a'; [[-s * .5, -s * .62], [s * .5, -s * .18], [-s * .42, s * .16], [s * .4, s * .6]].forEach(q => { g.beginPath(); g.arc(q[0], q[1], s * .06, 0, DOS_PI); g.fill(); g.stroke(); });
      }
      g.restore();
    }
  };
  const X3 = [.22, .5, .78], PIPS = {
    2: [[.5, .22], [.5, .78]], 3: [[.5, .16], [.5, .5], [.5, .84]], 4: [[.28, .24], [.72, .24], [.28, .76], [.72, .76]],
    5: [[.28, .22], [.72, .22], [.5, .5], [.28, .78], [.72, .78]], 6: [[.28, .17], [.72, .17], [.28, .5], [.72, .5], [.28, .83], [.72, .83]],
    7: [[.28, .15], [.72, .15], [.5, .325], [.28, .5], [.72, .5], [.28, .85], [.72, .85]],
    8: [[.28, .13], [.72, .13], [.28, .377], [.72, .377], [.28, .623], [.72, .623], [.28, .87], [.72, .87]],
    9: [0, 1, 2].reduce((a, f) => a.concat(X3.map(x => [x, [.15, .5, .85][f]])), [])
  };

  /* ---------------- figuras: sota, caballo y rey (trazo simple y propio) ---------------- */
  const TRAZO = '#2a1a10', PIEL = '#f4cfa4';
  function cara(g, y, r) {
    g.fillStyle = PIEL; g.strokeStyle = TRAZO; g.beginPath(); g.arc(0, y, r, 0, DOS_PI); g.fill(); g.stroke();
    g.fillStyle = TRAZO; disco(g, -r * .36, y - r * .08, r * .1); disco(g, r * .36, y - r * .08, r * .1);
    g.fillStyle = 'rgba(214,90,80,.45)'; disco(g, -r * .58, y + r * .28, r * .16); disco(g, r * .58, y + r * .28, r * .16);
  }
  const FIGURA = {
    10(g, col) {                          // sota: paje de boina con pluma
      g.fillStyle = col; g.beginPath(); g.moveTo(-70, 122); g.lineTo(-56, 36); g.quadraticCurveTo(0, 8, 56, 36); g.lineTo(70, 122); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fbf6e6'; g.beginPath(); g.moveTo(-24, 22); g.lineTo(0, 62); g.lineTo(24, 22); g.quadraticCurveTo(0, 10, -24, 22); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#e9b93a'; rr(g, -62, 88, 124, 14, 5); g.fill(); g.stroke();
      g.fillStyle = '#6a3a14'; g.beginPath(); g.moveTo(-42, -4); g.quadraticCurveTo(-48, -72, 0, -72); g.quadraticCurveTo(48, -72, 42, -4); g.closePath(); g.fill(); g.stroke();
      cara(g, -28, 33);
      g.strokeStyle = TRAZO; g.beginPath(); g.arc(0, -20, 12, .2 * PI, .8 * PI); g.stroke();
      g.fillStyle = col; g.beginPath(); g.ellipse(-4, -62, 46, 17, -.12, 0, DOS_PI); g.fill(); g.stroke();
      g.fillStyle = '#fbf6e6'; g.beginPath(); g.moveTo(28, -66); g.quadraticCurveTo(70, -92, 60, -128); g.quadraticCurveTo(38, -104, 20, -72); g.closePath(); g.fill(); g.stroke();
    },
    11(g, col) {                          // caballo: cabeza de perfil con crin y brida
      g.fillStyle = col; g.beginPath(); g.moveTo(-10, -74); g.bezierCurveTo(56, -78, 96, -6, 84, 122); g.lineTo(52, 122); g.bezierCurveTo(60, 4, 30, -46, -12, -56); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fbf3e0'; g.beginPath(); g.moveTo(-22, 122); g.bezierCurveTo(-30, 66, -10, 34, -38, 14); g.lineTo(-66, 34); g.quadraticCurveTo(-92, 26, -84, 2); g.lineTo(-42, -62); g.lineTo(-34, -104); g.lineTo(-10, -74);
      g.bezierCurveTo(40, -70, 72, -8, 66, 122); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = TRAZO; disco(g, -36, -30, 6.5); disco(g, -74, 10, 3.5);
      g.strokeStyle = col; g.lineWidth = 7; g.beginPath(); g.moveTo(-62, -30); g.lineTo(-34, 12); g.moveTo(-70, -8); g.lineTo(-22, -40); g.moveTo(-34, 12); g.quadraticCurveTo(10, 30, 30, 122); g.stroke();
      g.fillStyle = '#e9b93a'; g.strokeStyle = TRAZO; g.lineWidth = 3; g.beginPath(); g.arc(-34, 12, 7, 0, DOS_PI); g.fill(); g.stroke();
    },
    12(g, col) {                          // rey: corona, barba y manto con armiño
      g.fillStyle = col; g.beginPath(); g.moveTo(-80, 122); g.lineTo(-62, 34); g.quadraticCurveTo(0, 6, 62, 34); g.lineTo(80, 122); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fbf6e6'; g.beginPath(); g.moveTo(-62, 34); g.quadraticCurveTo(0, 4, 62, 34); g.lineTo(56, 60); g.quadraticCurveTo(0, 30, -56, 60); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = TRAZO; [-40, -14, 14, 40].forEach(x => disco(g, x, 40 - Math.abs(x) * .06, 3.2));
      g.fillStyle = '#e9b93a'; g.beginPath(); g.arc(0, 88, 13, 0, DOS_PI); g.fill(); g.stroke();
      cara(g, -30, 34);
      g.fillStyle = '#f7f3ea'; g.beginPath(); g.moveTo(-34, -26); g.quadraticCurveTo(-36, 30, 0, 44); g.quadraticCurveTo(36, 30, 34, -26); g.quadraticCurveTo(18, -6, 0, -12); g.quadraticCurveTo(-18, -6, -34, -26); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#f2c63a'; g.beginPath(); g.moveTo(-38, -58); g.lineTo(-44, -108); g.lineTo(-22, -86); g.lineTo(0, -116); g.lineTo(22, -86); g.lineTo(44, -108); g.lineTo(38, -58); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = col; disco(g, 0, -74, 6); disco(g, -22, -70, 4.5); disco(g, 22, -70, 4.5);
    }
  };

  /* ---------------- cara de una carta (se dibuja en un lienzo de 320 x 496) ---------------- */
  function pintaCara(carta) {
    return (g) => {
      const W = 320, H = 496, col = TINTA[carta.palo], dib = PALO[carta.palo], n = carta.n;
      const palo = (gg, x, y, s) => {       // cada palo con una sombra suave debajo: se ve impreso en relieve
        const so = gg.createRadialGradient(x + s * .05, y + s * .13, s * .35, x + s * .05, y + s * .13, s * 1.22); so.addColorStop(0, 'rgba(70,44,10,.3)'); so.addColorStop(1, 'rgba(70,44,10,0)');
        gg.fillStyle = so; gg.fillRect(x - s * 1.3, y - s * 1.2, s * 2.7, s * 2.7); dib(gg, x, y, s);
      };
      const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#fffefa'); gr.addColorStop(.55, '#fcf8ec'); gr.addColorStop(1, '#f5eddb'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.lineWidth = 0.6;                    // fibra del papel
      for (let k = 0; k < 420; k++) { const x = OJ.rnd() * W, y = OJ.rnd() * H, a = OJ.rnd() * 6.3, l = 2 + OJ.rnd() * 7; g.strokeStyle = k % 3 ? 'rgba(140,110,60,.055)' : 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      const orla = g.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .64); orla.addColorStop(0, 'rgba(150,116,60,0)'); orla.addColorStop(1, 'rgba(150,116,60,.1)'); g.fillStyle = orla; g.fillRect(0, 0, W, H);
      g.strokeStyle = col; g.globalAlpha = 0.9; g.lineWidth = 3.6; rr(g, 9, 9, W - 18, H - 18, 20); g.stroke();
      g.globalAlpha = 0.5; g.lineWidth = 1.3; rr(g, 15.5, 15.5, W - 31, H - 31, 15); g.stroke(); g.globalAlpha = 1;
      const k = PINTAS[carta.palo]; g.fillStyle = '#fbf8ec';                 // «pintas»: cortes en el filete que dicen el palo
      for (let i = 0; i < k; i++) { const x = W * (i + 1) / (k + 1); g.fillRect(x - 9, 5, 18, 9); g.fillRect(x - 9, H - 14, 18, 9); }
      const indice = () => {
        const s = String(n); g.save(); g.translate(48, 88); if (s.length > 1) g.scale(0.74, 1);
        g.font = '800 96px ' + FUENTE; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
        g.fillStyle = col; g.fillText(s, 0, 0); g.restore();
        palo(g, 48, 128, 25);
      };
      indice(); g.save(); g.translate(W, H); g.rotate(PI); indice(); g.restore();
      if (n >= 10) {                        // figura dentro de un marco
        g.save(); g.fillStyle = col; g.globalAlpha = 0.1; rr(g, 86, 62, 148, 372, 16); g.fill(); g.globalAlpha = 0.8; g.strokeStyle = col; g.lineWidth = 3; rr(g, 86, 62, 148, 372, 16); g.stroke(); g.restore();
        palo(g, 160, 106, 30);
        g.save(); g.translate(160, 268); g.scale(0.8, 0.86); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = TRAZO; FIGURA[n](g, col); g.restore();
        g.fillStyle = col; g.font = '800 ' + (n === 11 ? 25 : 31) + 'px ' + FUENTE; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(NOMBRE[n], 160, 421);
      } else if (n === 1) {                 // as: el palo en grande con una orla
        g.save(); g.strokeStyle = col; g.globalAlpha = 0.3; g.lineWidth = 3; g.beginPath(); g.arc(160, 248, 112, 0, DOS_PI); g.stroke();
        g.fillStyle = col; for (let i = 0; i < 12; i++) { const a = i * PI / 6; disco(g, 160 + Math.sin(a) * 112, 248 - Math.cos(a) * 112, i % 3 ? 4 : 7); }
        g.restore(); palo(g, 160, 248, 86);
      } else {
        const s = n <= 3 ? 44 : n <= 6 ? 38 : 31;
        PIPS[n].forEach(p => palo(g, 58 + p[0] * 204, 92 + p[1] * 312, s));
      }
    };
  }
  /* ---------------- reversos de la tienda ---------------- */
  const sol = (g, cx, cy, r, c1, c2) => { g.fillStyle = c1; g.beginPath(); for (let i = 0; i < 16; i++) { const an = i * PI / 8, q = i % 2 ? r * .44 : (i % 4 ? r * .74 : r); g.lineTo(cx + Math.sin(an) * q, cy - Math.cos(an) * q); } g.closePath(); g.fill(); g.fillStyle = c2; disco(g, cx, cy, r * .3); g.fillStyle = c1; disco(g, cx, cy, r * .14); };
  const rejilla = (g, W, H, paso, color, lw) => { g.strokeStyle = color; g.lineWidth = lw; for (let i = -H; i < W + H; i += paso) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.moveTo(i, 0); g.lineTo(i - H, H); g.stroke(); } };
  const REVERSO = {
    clasico(g, W, H) {
      const gr = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, H * .62); gr.addColorStop(0, '#9a2034'); gr.addColorStop(1, '#4a0914'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      rejilla(g, W, H, 26, 'rgba(255,214,130,.16)', 2);
      g.strokeStyle = '#e6bb52'; g.lineWidth = 5; rr(g, 16, 16, W - 32, H - 32, 14); g.stroke(); g.strokeStyle = 'rgba(230,187,82,.6)'; g.lineWidth = 2; rr(g, 27, 27, W - 54, H - 54, 9); g.stroke();
      sol(g, W / 2, H / 2, 66, '#f0c85c', '#5a0c18');
      [[W / 2, 76], [W / 2, H - 76]].forEach(p => { g.fillStyle = '#e6bb52'; g.beginPath(); g.moveTo(p[0], p[1] - 22); g.lineTo(p[0] + 14, p[1]); g.lineTo(p[0], p[1] + 22); g.lineTo(p[0] - 14, p[1]); g.closePath(); g.fill(); });
    },
    tricolor(g, W, H) {
      g.fillStyle = '#fcd116'; g.fillRect(0, 0, W, H / 2); g.fillStyle = '#0a3a9a'; g.fillRect(0, H / 2, W, H / 4); g.fillStyle = '#ce1126'; g.fillRect(0, H * .75, W, H / 4);
      rejilla(g, W, H, 30, 'rgba(255,255,255,.2)', 2);
      g.strokeStyle = '#ffffff'; g.lineWidth = 5; rr(g, 16, 16, W - 32, H - 32, 14); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(W / 2, H / 2 - 92); g.lineTo(W / 2 + 70, H / 2); g.lineTo(W / 2, H / 2 + 92); g.lineTo(W / 2 - 70, H / 2); g.closePath(); g.fill();
      sol(g, W / 2, H / 2, 46, '#0a3a9a', '#fcd116');
    },
    oro(g, W, H) {
      g.fillStyle = '#0c0a08'; g.fillRect(0, 0, W, H);
      rejilla(g, W, H, 22, 'rgba(233,194,90,.3)', 1.6);
      const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#fff0b0'); gr.addColorStop(.5, '#e2b040'); gr.addColorStop(1, '#a87818');
      g.strokeStyle = gr; g.lineWidth = 7; rr(g, 16, 16, W - 32, H - 32, 14); g.stroke(); g.lineWidth = 2.5; rr(g, 30, 30, W - 60, H - 60, 9); g.stroke();
      g.fillStyle = '#0c0a08'; disco(g, W / 2, H / 2, 86); g.lineWidth = 4; g.beginPath(); g.arc(W / 2, H / 2, 84, 0, DOS_PI); g.stroke();
      sol(g, W / 2, H / 2, 70, '#eec455', '#0c0a08');
    },
    neon(g, W, H) {
      g.fillStyle = '#080814'; g.fillRect(0, 0, W, H);
      g.shadowBlur = 16; g.lineWidth = 5;
      [['#3ff3ff', 18], ['#ff3ad0', 40], ['#3ff3ff', 62]].forEach(q => { g.shadowColor = q[0]; g.strokeStyle = q[0]; rr(g, q[1], q[1], W - 2 * q[1], H - 2 * q[1], 16); g.stroke(); });
      g.shadowColor = '#ffe14d'; g.strokeStyle = '#ffe14d'; g.lineWidth = 6; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(W / 2 + 22, H / 2 - 96); g.lineTo(W / 2 - 34, H / 2 + 8); g.lineTo(W / 2 + 6, H / 2 + 8); g.lineTo(W / 2 - 22, H / 2 + 96); g.lineTo(W / 2 + 38, H / 2 - 14); g.lineTo(W / 2 - 2, H / 2 - 14); g.closePath(); g.stroke();
      g.shadowBlur = 0;
    },
    galaxia(g, W, H) {
      g.fillStyle = '#07041a'; g.fillRect(0, 0, W, H);
      [['#6a3df0', .3, .28, 190], ['#ff5ad2', .72, .62, 170], ['#2aa8ff', .3, .82, 150], ['#c58cff', .7, .16, 120]].forEach(q => { const x = q[1] * W, y = q[2] * H, gr = g.createRadialGradient(x, y, 0, x, y, q[3]); gr.addColorStop(0, q[0] + 'aa'); gr.addColorStop(1, q[0] + '00'); g.fillStyle = gr; g.fillRect(0, 0, W, H); });
      for (let k = 0; k < 150; k++) { g.fillStyle = 'rgba(255,255,255,' + (0.35 + OJ.rnd() * 0.65).toFixed(2) + ')'; disco(g, OJ.rnd() * W, OJ.rnd() * H, OJ.rnd() < .12 ? 2.2 : 1.1); }
      g.save(); g.translate(W / 2, H / 2); g.rotate(-.4); g.strokeStyle = '#ffe9b0'; g.lineWidth = 7; g.beginPath(); g.ellipse(0, 0, 92, 24, 0, 0, DOS_PI); g.stroke();
      const gp = g.createRadialGradient(-14, -16, 4, 0, 0, 50); gp.addColorStop(0, '#ffd9a0'); gp.addColorStop(1, '#b0508a'); g.fillStyle = gp; disco(g, 0, 0, 50);
      g.beginPath(); g.ellipse(0, 0, 92, 24, 0, 0, PI); g.stroke(); g.restore();
      g.strokeStyle = 'rgba(197,140,255,.8)'; g.lineWidth = 4; rr(g, 16, 16, W - 32, H - 32, 14); g.stroke();
    }
  };
  const pintaDorso = id => (g) => {
    const W = 320, H = 496; g.fillStyle = '#fbf8ee'; g.fillRect(0, 0, W, H);
    g.save(); rr(g, 13, 13, W - 26, H - 26, 16); g.clip(); (REVERSO[id] || REVERSO.clasico)(g, W, H); g.restore();
  };
  /* ---------------- paños y madera ---------------- */
  const PANOS = { verde: '#16663f', azul: '#17508f', vino: '#6e1730' };
  /* Fieltro de mesa de juego: nubes suaves del teñido, pelusa y, píxel a píxel, el grano fino de la fibra (como la foto de un paño de verdad) */
  const pintaPano = base => (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 30; k++) { const x = OJ.rnd() * w, y = OJ.rnd() * h, r = 80 + OJ.rnd() * 220, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, k % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,12,6,.06)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let k = 0; k < 15000; k++) { g.fillStyle = k % 2 ? 'rgba(240,255,245,.05)' : 'rgba(0,10,6,.085)'; g.fillRect(OJ.rnd() * w, OJ.rnd() * h, 1 + OJ.rnd() * 1.3, 1 + OJ.rnd() * 1.3); }
    g.lineWidth = 1;
    for (let k = 0; k < 9000; k++) { const x = OJ.rnd() * w, y = OJ.rnd() * h, an = OJ.rnd() * 6.3, l = 3 + OJ.rnd() * 8; g.strokeStyle = k % 3 ? 'rgba(225,255,235,.07)' : 'rgba(0,10,6,.09)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(an + 1) * l * .5, y + Math.sin(an + 1) * l * .5, x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); }
    const im = g.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const f = 0.84 + Math.random() * 0.3; d[i] *= f; d[i + 1] *= f; d[i + 2] *= f; }
    g.putImageData(im, 0, 0);
  };
  const pintaMadera = (c0, c1, veta) => (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, c0); gr.addColorStop(0.5, c1); gr.addColorStop(1, c0); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 420; k++) { g.fillStyle = k % 3 ? 'rgba(8,3,0,' + (0.05 + OJ.rnd() * 0.16).toFixed(3) + ')' : 'rgba(' + veta + ',' + (0.02 + OJ.rnd() * 0.07).toFixed(3) + ')'; g.fillRect(OJ.rnd() * w - 60, OJ.rnd() * h, 50 + OJ.rnd() * 320, 1 + OJ.rnd() * 2.6); }
  };
  /* Relieves finos hechos píxel a píxel (gris = altura): la fibra del paño y el grano de la cartulina.
     Con la luz de lado dan la textura real del material (no son dibujos planos). */
  function relieve(w, h, rep, pintar) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const im = g.createImageData(w, h), d = im.data;
    for (let i = 0; i < w * h; i++) { const v = 128 + (Math.random() - 0.5) * 70; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); if (pintar) pintar(g, w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = OJ.aniso || 4; return t;
  }
  const fibras = (g, w, h) => {           // pelusa del fieltro: miles de fibras cortas, claras y oscuras, en todas las direcciones
    g.lineWidth = 1;
    for (let k = 0; k < 9000; k++) { const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3, l = 2 + Math.random() * 7; g.strokeStyle = k % 2 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.22)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 1) * l * .5, y + Math.sin(a + 1) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    g.globalAlpha = 0.5; g.drawImage(g.canvas, 1, 1); g.globalAlpha = 1;
  };
  const grano = (g, w, h) => {            // cartulina: grano suave y fibras largas del papel
    g.globalAlpha = 0.6; g.drawImage(g.canvas, 0.5, 0.5); g.globalAlpha = 1; g.lineWidth = 0.7;
    for (let k = 0; k < 500; k++) { const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3, l = 4 + Math.random() * 14; g.strokeStyle = k % 2 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.1)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  };

  /* textura de tamaño fijo (no se duplica en alta: son muchas cartas) */
  let papelCv = null;
  function papel() {                      // grano de cartulina (una vez): se multiplica encima de cada carta impresa
    if (papelCv) return papelCv;
    const c = papelCv = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const v = 236 + Math.random() * 19; d[i] = v; d[i + 1] = v - 1; d[i + 2] = v - 5; d[i + 3] = 255; }
    g.putImageData(im, 0, 0); g.lineWidth = 0.6;
    for (let k = 0; k < 260; k++) { const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * 6.3, l = 3 + Math.random() * 10; g.strokeStyle = 'rgba(120,100,70,.18)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    return c;
  }
  function lienzo(w, h, dibujar) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.scale(w / 320, h / 496); dibujar(g);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = g.createPattern(papel(), 'repeat'); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = OJ.aniso || 4; return t;
  }

  OJ.Cartas3D = function (opt) {
    opt = Object.assign({ rivales: 1, baraja: 40 }, opt);
    const NR = clamp(Math.round(opt.rivales) || 1, 1, 3), BARAJA = opt.baraja === 48 ? 48 : 40;
    const estilo = k => { try { const e = OJ.prog && OJ.prog.estilo(k); return (e && e.id) || null; } catch (e) { return null; } };
    const REV = opt.reverso || estilo('cartas.reverso') || 'clasico', MESA = opt.mesa || estilo('cartas.mesa') || 'verde';
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, (OJ.W || 9) / (OJ.H || 16), 6, 90);
    const view = { scene, cam, exposure: 1.1, nombre: 'cartas' };
    scene.add(cam); OJ.semilla(83); scene.background = new THREE.Color(0x050806);
    const camBase = V(0, Math.cos(INCL) * DIST, Math.sin(INCL) * DIST);
    const propios = [], guarda = o => { propios.push(o); return o; };
    const TW = OJ.HD ? 512 : 256, TH = OJ.HD ? 768 : 512;      // en alta la carta queda igual de nítida a lo ancho y a lo alto
    /* fracciones de la pantalla donde va cada cosa */
    const SX = [[0.5], [0.27, 0.73], [0.18, 0.5, 0.82]][NR - 1];
    const F = { rivY: 0.245, pilaY: 0.415, mazoX: 0.36, descX: 0.64, cenY: 0.552, manoY: 0.728, baranda: 0.118, repisa: 0.868, montY: 0.324, mont0X: 0.885, mont0Y: 0.553 };
    const L = { U: 1, eMano: 2.5, eRiv: 1, ePila: 1.5, eCen: 1.4, eMont: 0.85, visW: 11.25, mano: V(0, 0, 0), mazo: V(0, 0, 0), desc: V(0, 0, 0), cen: V(0, 0, 0), riv: [], mont: [], zArr: -10, zAb: 10 };

    /* ---------------- luz y ambiente ---------------- */
    scene.add(new THREE.HemisphereLight(0xfff2dc, 0x1a2420, 0.45));
    const relleno = new THREE.DirectionalLight(0xc8dcff, 0.28); relleno.position.set(18, 12, 16); scene.add(relleno);      // relleno frío sin sombras
    const lamp = new THREE.DirectionalLight(0xffe6c0, 1.2); lamp.position.set(-13, 30, -10); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048);
    Object.assign(lamp.shadow.camera, { left: -9, right: 9, top: 13, bottom: -13, near: 6, far: 66 }); lamp.shadow.bias = -0.0004; lamp.shadow.normalBias = 0.012; scene.add(lamp);
    OJ.entorno(scene, '#4a3d2e', '#0a0f0c', [{ p: [-5, 44, -8], w: 30, h: 30, c: 0xfff0d6, f: 4.5 }, { p: [34, 14, 22], w: 22, h: 14, c: 0xc4d8ff, f: 1.1 }, { p: [-34, 12, 10], w: 18, h: 12, c: 0xffd9a0, f: 0.9 }]);

    /* ---------------- mesa: paño (o madera) con luz de lámpara, baranda arriba y repisa abajo ---------------- */
    const esMadera = MESA === 'madera';
    const panoT = esMadera ? tex(512, 512, pintaMadera('#7a4a24', '#5e3618', '235,170,100'), 2, 6) : tex(1024, 1024, pintaPano(PANOS[MESA] || PANOS.verde), 4, 4);
    const panoG = new THREE.PlaneGeometry(1, 1, 40, 40).rotateX(-PI / 2);
    {
      const p = panoG.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {   // luz de lámpara: claro y cálido al centro, oscuro hacia las orillas
        const r = Math.hypot(p.getX(i) * 2.25, (p.getZ(i) + 0.02) * 2.25), f = 1.04 - 0.72 * suave(0.12, 1.05, r);
        c[i * 3] = f; c[i * 3 + 1] = f * 0.99; c[i * 3 + 2] = f * 0.9;
      }
      panoG.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    /* el paño es fieltro de verdad: fibra en relieve y brillo aterciopelado (sheen) cuando la luz lo roza; la mesa de madera es foto real */
    let panoM, fibraT = null;
    if (esMadera && OJ.matFoto) { panoM = OJ.matFoto('wood_table_001', 4, { roughness: 1.1, normalScale: 0.9, color: 0xe8d4c4 }); panoM.envMapIntensity = 0.35; panoM.vertexColors = true; panoT.dispose(); }
    else if (esMadera) panoM = std({ map: panoT, roughness: 0.5, metalness: 0, envMapIntensity: 0.3, vertexColors: true });
    else {
      fibraT = guarda(relieve(512, 512, 4, fibras));
      panoM = new THREE.MeshPhysicalMaterial({ map: panoT, bumpMap: fibraT, bumpScale: 0.045, roughness: 1, metalness: 0, envMapIntensity: 0.12, vertexColors: true });
      panoM.sheen = new THREE.Color(PANOS[MESA] || PANOS.verde).multiplyScalar(0.55);
    }
    guarda(panoM);
    const pano = new THREE.Mesh(panoG, panoM); pano.receiveShadow = true; scene.add(pano);
    /* repisa y baranda de palo de rosa lacado (foto real) */
    const maderaM = OJ.matFoto ? OJ.matFoto('rosewood_veneer1', 8, { repY: 2.4, fisico: true, clearcoat: 0.6, clearcoatRoughness: 0.2, roughness: 0.6, normalScale: 0.6, color: 0x9a6a5a })
      : std({ map: tex(512, 512, pintaMadera('#2c190d', '#1f1108', '205,135,70'), 8, 2.4), roughness: 0.45, metalness: 0, envMapIntensity: 0.2 });
    maderaM.envMapIntensity = 0.25;
    const tablaG = OJ.cajaRedonda(48, 0.5, 12, 0.16, 5);
    const repisa = new THREE.Mesh(tablaG, maderaM), baranda = new THREE.Mesh(tablaG, maderaM);
    [repisa, baranda].forEach(m => { m.castShadow = true; m.receiveShadow = true; scene.add(m); });
    /* filete de latón en media caña (el latón no debe verse blanco bajo la lámpara) */
    const oroM = std({ color: 0xc9902e, metalness: 1, roughness: 0.46, envMapIntensity: 0.62 });
    const fileteG = new THREE.CylinderGeometry(0.055, 0.055, 48, 10, 1, false, 0, PI).rotateZ(PI / 2), filete1 = new THREE.Mesh(fileteG, oroM), filete2 = new THREE.Mesh(fileteG, oroM); scene.add(filete1); scene.add(filete2);
    const bordeT = tex(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.72)'); gr.addColorStop(0.35, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const GQ = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
    const bordeM = new THREE.MeshBasicMaterial({ map: bordeT, transparent: true, depthWrite: false });
    const sombraAb = new THREE.Mesh(GQ, bordeM), sombraArr = new THREE.Mesh(GQ, bordeM); scene.add(sombraAb); scene.add(sombraArr);
    /* estampado del paño: un óvalo de doble línea con un sol al centro, alrededor del mazo y el descarte */
    const motivoT = tex(1024, 512, (g, w, h) => {
      g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 7; rr(g, 16, 16, w - 32, h - 32, h / 2 - 16); g.stroke(); g.lineWidth = 2.5; rr(g, 34, 34, w - 68, h - 68, h / 2 - 34); g.stroke();
      sol(g, w / 2, h / 2, 46, '#fff', 'rgba(0,0,0,0)');
      [[w / 2, 60], [w / 2, h - 60]].forEach(p => { g.beginPath(); g.moveTo(p[0], p[1] - 17); g.lineTo(p[0] + 11, p[1]); g.lineTo(p[0], p[1] + 17); g.lineTo(p[0] - 11, p[1]); g.closePath(); g.fill(); });
      for (let i = 0; i < 9; i++) { const a = -PI / 2 + (i - 4) * 0.2; [-1, 1].forEach(l => disco(g, w / 2 + l * (w / 2 - 78) + l * (Math.cos(a) - 1) * 60, h / 2 + Math.sin(a + PI / 2) * 170, i === 4 ? 9 : 5)); }
    });
    const motivoM = new THREE.MeshBasicMaterial({ map: motivoT, color: esMadera ? 0x2a1206 : 0xfff0c8, transparent: true, opacity: esMadera ? 0.3 : 0.2, depthWrite: false });
    const motivo = new THREE.Mesh(GQ, motivoM); scene.add(motivo); [motivoT, motivoM].forEach(guarda);

    /* ---------------- cartas ---------------- */
    const forma = new THREE.Shape(); { const w = 0.5, h = AL / 2, r = 0.075; forma.moveTo(-w + r, -h); forma.lineTo(w - r, -h); forma.absarc(w - r, -h + r, r, -PI / 2, 0, false); forma.lineTo(w, h - r); forma.absarc(w - r, h - r, r, 0, PI / 2, false); forma.lineTo(-w + r, h); forma.absarc(-w + r, h - r, r, PI / 2, PI, false); forma.lineTo(-w, -h + r); forma.absarc(-w + r, -h + r, r, PI, PI * 1.5, false); }
    const GC = new THREE.ShapeGeometry(forma, 6);
    { const p = GC.attributes.position, u = GC.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) + 0.5, p.getY(i) / AL + 0.5); }
    GC.rotateX(-PI / 2); GC.translate(0, 0.004, 0);            // cara hacia arriba; el borde de arriba de la carta mira a -z
    const GD = GC.clone().rotateZ(PI);                          // el dorso mira hacia abajo
    const GH = new THREE.PlaneGeometry(1.36, AL + 0.36).rotateX(-PI / 2);
    const GP = new THREE.ExtrudeGeometry(forma, { depth: 1, bevelEnabled: false, curveSegments: 6 }).rotateX(-PI / 2);   // pila: y de 0 a 1
    const dorsoT = lienzo(TW, TH, pintaDorso(REV));
    const dorsoO = { map: dorsoT, roughness: 0.44, metalness: 0, envMapIntensity: 0.24 };
    if (REV === 'oro') Object.assign(dorsoO, { roughness: 0.32, metalness: 0.45, envMapIntensity: 0.9 });
    if (REV === 'neon' || REV === 'galaxia') Object.assign(dorsoO, { emissive: 0xffffff, emissiveMap: dorsoT, emissiveIntensity: REV === 'neon' ? 0.55 : 0.3 });
    const granoT = guarda(relieve(256, 384, 1, grano)); granoT.wrapS = granoT.wrapT = THREE.ClampToEdgeWrapping;
    Object.assign(dorsoO, { bumpMap: granoT, bumpScale: 0.006 });
    const dorsoM = std(dorsoO), papelM = std({ color: 0xfbf8ee, roughness: 0.6, metalness: 0, envMapIntensity: 0.1 });
    const cantoM = std({ color: 0xd9d2c0, roughness: 0.7, metalness: 0, envMapIntensity: 0.1 });
    const caras = {}, matsN = {}, matsG = {};
    function matCara(carta, gris) {       // un material por carta, en caché (y su versión gris para las que no se pueden jugar)
      const k = clave(carta);
      if (!caras[k]) { caras[k] = guarda(lienzo(TW, TH, pintaCara(carta))); matsN[k] = guarda(new THREE.MeshPhysicalMaterial({ map: caras[k], bumpMap: granoT, bumpScale: 0.006, roughness: 0.55, metalness: 0, envMapIntensity: 0.25, clearcoat: 0.35, clearcoatRoughness: 0.35 })); }      // cartulina con grano y barniz satinado
      if (gris && !matsG[k]) matsG[k] = guarda(std({ map: caras[k], bumpMap: granoT, bumpScale: 0.006, color: 0x8a8782, roughness: 0.7, metalness: 0, envMapIntensity: 0.05 }));
      return gris ? matsG[k] : matsN[k];
    }
    const sombraT = tex(128, 192, (g, w, h) => { g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 13; g.fillStyle = 'rgba(0,0,0,.85)'; rr(g, 20, 21, w - 40, h - 42, 9); g.fill(); });
    const haloT = tex(128, 192, (g, w, h) => { g.shadowColor = '#fff'; g.shadowBlur = 12; g.strokeStyle = '#fff'; g.lineWidth = 9; rr(g, 16, 17, w - 32, h - 34, 10); g.stroke(); g.stroke(); });
    const ranuraT = tex(128, 192, (g, w, h) => { g.strokeStyle = 'rgba(255,246,214,.5)'; g.lineWidth = 3; g.setLineDash([9, 7]); rr(g, 16, 17, w - 32, h - 34, 9); g.stroke(); g.fillStyle = 'rgba(0,0,0,.14)'; g.fill(); });
    const sombraM = new THREE.MeshBasicMaterial({ map: sombraT, transparent: true, opacity: 0.5, depthWrite: false });
    const halos = {};
    const haloM = color => halos[color] || (halos[color] = guarda(new THREE.MeshBasicMaterial({ map: haloT, color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })));
    [panoG, tablaG, fileteG, GQ, GC, GD, GH, GP, dorsoT, dorsoM, papelM, cantoM, sombraT, haloT, ranuraT, sombraM, bordeM, maderaM, oroM].forEach(guarda);

    const activos = []; let bloq = 0, tt = 0;
    function nueva(carta, bocaAbajo) {
      const c = new THREE.Group(), cu = new THREE.Group();
      const fr = new THREE.Mesh(GC, carta ? matCara(carta, false) : papelM), dr = new THREE.Mesh(GD, dorsoM); fr.receiveShadow = true; dr.receiveShadow = true;
      cu.add(fr); cu.add(dr); c.add(cu); cu.rotation.z = bocaAbajo ? PI : 0;
      const so = new THREE.Mesh(GH, sombraM); so.position.y = -0.007; c.add(so);
      c.userData = { carta: carta || null, cu, fr, so, flip: bocaAbajo ? 1 : 0, yaw: 0, tw: null, halo: null, jit: (Math.random() - 0.5), d: null };
      scene.add(c); return c;
    }
    function ponerCarta(c, carta, gris) { const u = c.userData; if (carta) u.carta = carta; u.fr.material = u.carta ? matCara(u.carta, !!gris) : papelM; }
    function halo(c, color) {
      const u = c.userData;
      if (color == null) { if (u.halo) u.halo.visible = false; return; }
      if (!u.halo) { u.halo = new THREE.Mesh(GH, haloM(color)); u.halo.position.y = -0.003; u.halo.renderOrder = 2; c.add(u.halo); }
      u.halo.material = haloM(color); u.halo.visible = true;
    }
    const quitar = c => { const i = activos.indexOf(c); if (i >= 0) { activos.splice(i, 1); soltar(c.userData.tw); c.userData.tw = null; } if (c.parent) c.parent.remove(c); };
    function soltar(tw) { if (!tw) return; if (tw.bloquea) bloq--; if (tw.cb) { const f = tw.cb; tw.cb = null; f(); } }
    function fijar(c, d) {                // deja la carta ya en su sitio, sin animación
      const u = c.userData; soltar(u.tw); u.tw = null; const i = activos.indexOf(c); if (i >= 0) activos.splice(i, 1);
      c.position.set(d.x, d.y, d.z); u.yaw = d.yaw || 0; c.rotation.y = u.yaw; u.flip = d.flip || 0; u.cu.rotation.set(0, 0, PI * u.flip); c.scale.setScalar(d.e); u.d = d;
      u.so.position.set(0, -0.007, 0); u.so.scale.setScalar(1);
    }
    /* mueve una carta a d = { x, y, z, yaw, flip, e }; o = { dur, espera, arco, cb, bloquea, snd } */
    function ir(c, d, o) {
      o = o || {}; const u = c.userData; if (u.tw) { const v = u.tw; u.tw = null; soltar(v); }
      u.d = d; u.tw = { t: -(o.espera || 0), dur: o.dur || 0.26, p0: null, yaw0: 0, flip0: 0, e0: 1, d, arco: o.arco || 0, cb: o.cb || null, bloquea: !!o.bloquea, snd: o.snd || null, fin: o.fin || null };
      if (u.tw.bloquea) bloq++;
      if (activos.indexOf(c) < 0) activos.push(c);
    }
    function avanzar(dt) {
      for (let i = activos.length - 1; i >= 0; i--) {
        const c = activos[i], u = c.userData, a = u.tw; if (!a) { activos.splice(i, 1); continue; }
        const antes = a.t; a.t += dt; if (a.t < 0) continue;
        if (antes < 0 || !a.p0) { a.p0 = c.position.clone(); a.yaw0 = u.yaw; a.flip0 = u.flip; a.e0 = c.scale.x; if (a.snd) snd(a.snd); }
        const k = Math.min(a.t / a.dur, 1), s = k * k * (3 - 2 * k), d = a.d, alto = a.arco * 4 * k * (1 - k);
        c.position.set(a.p0.x + (d.x - a.p0.x) * s, a.p0.y + (d.y - a.p0.y) * s + alto, a.p0.z + (d.z - a.p0.z) * s);
        u.yaw = a.yaw0 + ((d.yaw || 0) - a.yaw0) * s; const incl = Math.min(alto, 0.9) * Math.cos(k * PI);      // sube de punta y baja de cola, como una carta lanzada
        c.rotation.y = u.yaw + Math.sin(k * PI) * u.jit * Math.min(a.arco, 1) * 0.5; u.cu.rotation.x = -incl * 0.5;      // se inclina solo la carta: su sombra sigue plana sobre la mesa
        u.flip = a.flip0 + ((d.flip || 0) - a.flip0) * s; u.cu.rotation.z = PI * u.flip;
        const e = a.e0 + (d.e - a.e0) * s; c.scale.setScalar(e);
        u.so.position.set(alto * 0.22 / e, -0.007 - alto / e, alto * 0.3 / e); u.so.scale.setScalar(1 + alto * 0.22);
        if (k >= 1) { c.rotation.y = u.yaw; u.cu.rotation.x = 0; }
        if (k >= 1) { u.tw = null; activos.splice(i, 1); if (a.bloquea) bloq--; if (a.fin) snd(a.fin); if (a.cb) a.cb(); }
      }
    }

    /* ---------------- estado de la mesa ---------------- */
    let manoC = [], jug = null, eleg = -1, grupoDe = [];
    const riv = [0, 1, 2].map(() => ({ cs: [], abierta: false }));
    let desc = [], cen = [], mazoN = 0, turnoJ = -1;
    const mont = [0, 1, 2, 3].map(() => ({ n: 0, pila: null, top: null }));
    const pilaMazo = new THREE.Mesh(GP, [papelM, cantoM]); pilaMazo.castShadow = true; pilaMazo.receiveShadow = true; pilaMazo.visible = false; scene.add(pilaMazo);
    const topeMazo = nueva(null, true); topeMazo.visible = false;
    const ranuraM = new THREE.MeshBasicMaterial({ map: ranuraT, transparent: true, depthWrite: false });
    const ranuras = [0, 1].map(() => { const m = new THREE.Mesh(GH, ranuraM); scene.add(m); return m; });
    const focoM = new THREE.MeshBasicMaterial({ map: OJ.dotTex, color: 0xffe9b0, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const foco = new THREE.Mesh(GQ, focoM); foco.visible = false; foco.renderOrder = 1; scene.add(foco);

    /* ---------------- fichas y monedas a los lados ---------------- */
    const adorno = new THREE.Group(), adorno2 = new THREE.Group(); scene.add(adorno); scene.add(adorno2);
    const matsFicha = {}; let fichaG0 = null, matFicha = null;
    {
      const fichaG = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 40), monedaG = new THREE.CylinderGeometry(0.34, 0.34, 0.055, 32);
      const cantoT = c => tex(256, 32, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = '#f6f1e2'; for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 6, 4, 14, h - 8); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, h / 2 - 1, w, 2); });
      const tapaT = c => tex(256, 256, (g, w) => {
        g.save(); g.scale(2, 2);
        g.fillStyle = c; disco(g, 64, 64, 64); g.fillStyle = '#f6f1e2';
        for (let i = 0; i < 8; i++) { g.save(); g.translate(64, 64); g.rotate(i * PI / 4); g.fillRect(-9, -64, 18, 15); g.restore(); }
        g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1.5; g.beginPath(); g.arc(64, 64, 49.5, 0, DOS_PI); g.stroke();
        g.strokeStyle = '#f6f1e2'; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 40, 0, DOS_PI); g.stroke();
        g.fillStyle = '#f6f1e2'; for (let i = 0; i < 16; i++) { const a = (i + .5) * PI / 8; disco(g, 64 + Math.sin(a) * 45, 64 - Math.cos(a) * 45, 1.7); }
        const hd = g.createRadialGradient(54, 52, 4, 64, 64, 37); hd.addColorStop(0, 'rgba(255,255,255,.12)'); hd.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = hd; disco(g, 64, 64, 37);
        sol(g, 64, 64, 26, '#f6f1e2', c);
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 62.5, PI * 1.05, PI * 1.5); g.stroke(); g.restore(); void w;
      });
      fichaG0 = fichaG;
      matFicha = color => matsFicha[color] || (matsFicha[color] = (() => { const m = [new THREE.MeshPhysicalMaterial({ map: cantoT(color), roughness: 0.45, metalness: 0, envMapIntensity: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.15 }), new THREE.MeshPhysicalMaterial({ map: tapaT(color), roughness: 0.45, metalness: 0, envMapIntensity: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.15 })]; m.push(m[1]); m.forEach(x => { guarda(x); guarda(x.map); }); return m; })());
      const monT = tex(128, 128, g => { const gr = g.createRadialGradient(46, 42, 6, 64, 64, 64); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(.5, '#f0c040'); gr.addColorStop(1, '#b8800c'); g.fillStyle = gr; disco(g, 64, 64, 64); g.strokeStyle = '#8a5a00'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 58, 0, DOS_PI); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 44, 0, DOS_PI); g.stroke(); sol(g, 64, 64, 34, '#a87008', '#f6d25a'); });
      const monM = [std({ color: 0xe0ad3a, metalness: 0.9, roughness: 0.32, envMapIntensity: 1.2 }), std({ map: monT, metalness: 0.75, roughness: 0.3, envMapIntensity: 1.1 })]; monM.push(monM[1]);
      const pila = (grupo, color, n, x, z) => {
        const m = matFicha(color);
        for (let i = 0; i < n; i++) { const f = OJ.mesh(grupo, fichaG, m, V(x + (OJ.rnd() - .5) * 0.05, 0.05 + i * 0.1, z + (OJ.rnd() - .5) * 0.05)); f.rotation.y = OJ.rnd() * 6.3; }
      };
      pila(adorno, '#c4122e', 6, 0, -0.62); pila(adorno, '#1a4fa8', 4, 0.12, 0.32); pila(adorno, '#1d1d24', 3, -0.08, 1.2);
      const moneda = (x, y, z, rx) => { const m = OJ.mesh(adorno2, monedaG, monM, V(x, y, z)); m.rotation.y = OJ.rnd() * 6.3; if (rx) m.rotation.x = rx; };
      for (let i = 0; i < 5; i++) moneda((OJ.rnd() - .5) * 0.04, 0.03 + i * 0.056, -0.5 + (OJ.rnd() - .5) * 0.04);
      for (let i = 0; i < 3; i++) moneda(0.1 + (OJ.rnd() - .5) * 0.04, 0.03 + i * 0.056, 0.3);
      moneda(-0.12, 0.03, 1.02); moneda(0.14, 0.075, 1.2, 0.2);
    }

    /* apuestas (veintiuna): pilas de fichas 3D frente a cada jugador; cada ficha vale 5 y caen una tras otra */
    const apu = [0, 1, 2, 3].map(() => ({ g: null, ms: [] })), COLAP = ['#c4122e', '#1a4fa8', '#1d1d24'];
    function ponerApuestas() {
      apu.forEach((a, j) => { if (!a.g || j > NR) return; const p = j ? P(SX[j - 1], F.rivY + 0.082) : P(0.8, 0.535); a.g.position.set(p.x, 0, p.z); a.g.scale.setScalar(L.U * (j ? 0.68 : 1)); });
    }
    view.apuesta = function (j, n) {
      if (j < 0 || j > NR) return; const a = apu[j], cuantas = n > 0 ? clamp(Math.ceil(n / 5), 1, 15) : 0;
      if (!a.g) { a.g = new THREE.Group(); scene.add(a.g); ponerApuestas(); }
      while (a.ms.length > cuantas) a.g.remove(a.ms.pop());
      while (a.ms.length < cuantas) {
        const i = a.ms.length, col = Math.floor(i / 5), m = OJ.mesh(a.g, fichaG0, matFicha(COLAP[col % 3]), V(0, 0, 0));
        m.userData = { x: (col - 1) * 0.92 + (Math.random() - .5) * 0.04, y: 0.05 + (i % 5) * 0.1, z: (col % 2) * 0.16 + (Math.random() - .5) * 0.04, t: -(i * 0.05), cae: true };
        m.rotation.y = Math.random() * 6.3; m.visible = false; a.ms.push(m);
      }
      const cols = Math.ceil(cuantas / 5); a.ms.forEach(m => { m.userData.dx = (3 - cols) * 0.46; if (!m.userData.cae) m.position.x = m.userData.x + m.userData.dx; });
    };
    function caerFichas(dt) {
      for (let j = 0; j <= NR; j++) for (let i = 0; i < apu[j].ms.length; i++) {
        const m = apu[j].ms[i], u = m.userData; if (!u.cae) continue;
        u.t += dt; if (u.t < 0) continue;
        const k = Math.min(u.t / 0.24, 1), r = clamp((u.t - 0.24) / 0.14, 0, 1);
        m.visible = true; m.position.set(u.x + u.dx, u.y + (1 - k * k) * 2.4 + Math.sin(r * PI) * 0.06 * (k >= 1 ? 1 : 0), u.z + (1 - k) * 1.6);
        if (k >= 1 && !u.son) { u.son = true; snd('carta'); }
        if (r >= 1) u.cae = false;
      }
    }

    /* ---------------- cámara y reparto de la pantalla ---------------- */
    const _d = V(0, 0, 0);
    function aMesa(fx, fy, y, out) {
      _d.set(fx * 2 - 1, 1 - fy * 2, 0.5).unproject(cam).sub(cam.position).normalize();
      return out.copy(cam.position).addScaledVector(_d, (y - cam.position.y) / _d.y);
    }
    const P = (fx, fy, y) => aMesa(fx, fy, y || 0, V(0, 0, 0));
    function distribuir() {
      cam.aspect = (OJ.W || 360) / (OJ.H || 640); cam.updateProjectionMatrix();
      cam.position.copy(camBase); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
      const e0 = P(0, 0), e2 = P(0, 1), mx = Math.max(Math.abs(e0.x), Math.abs(e2.x), Math.abs(P(1, 0).x), Math.abs(P(1, 1).x));
      L.visW = P(1, 0.5).x - P(0, 0.5).x; L.zArr = e0.z; L.zAb = e2.z;
      const U = L.U = clamp(L.visW / 11.25, 0.7, 1.25);
      L.eMano = 2.5 * U; L.eRiv = (NR === 3 ? 0.95 : 1.05) * U; L.ePila = 1.5 * U; L.eCen = 1.4 * U; L.eMont = 0.85 * U;
      pano.scale.set(mx * 2.5, 1, (e2.z - e0.z) * 1.25); pano.position.set(0, 0, (e0.z + e2.z) / 2); const rx = pano.scale.x / (esMadera ? 7 : 3.1), rz = pano.scale.z / (esMadera ? 7 : 3.1);
      ['map', 'normalMap', 'roughnessMap'].forEach(k => { if (panoM[k]) panoM[k].repeat.set(rx, rz); }); if (fibraT) fibraT.repeat.set(rx * 1.6, rz * 1.6);
      const zr = P(0.5, F.repisa, 0.5).z, zb = P(0.5, F.baranda, 0.5).z;
      repisa.position.set(0, 0.25, zr + 6); baranda.position.set(0, 0.25, zb - 6);
      filete1.position.set(0, 0.5, zr + 0.3); filete2.position.set(0, 0.5, zb - 0.3);
      sombraAb.scale.set(mx * 2.5, 1, -1.1); sombraAb.position.set(0, 0.01, zr - 0.5); sombraArr.scale.set(mx * 2.5, 1, 1.5); sombraArr.position.set(0, 0.01, zb + 0.7);
      L.mano.copy(P(0.5, F.manoY)); L.mazo.copy(P(F.mazoX, F.pilaY)); L.desc.copy(P(F.descX, F.pilaY)); L.cen.copy(P(0.5, F.cenY));
      L.riv = SX.map(x => P(x, F.rivY)); L.mont = [P(F.mont0X, F.mont0Y)].concat(SX.map(x => P(x, F.montY)));
      motivo.position.set((L.mazo.x + L.desc.x) / 2, 0.007, L.mazo.z); motivo.scale.set(L.desc.x - L.mazo.x + L.ePila * 2.3, 1, L.ePila * AL * 1.42);
      ponerApuestas();
      ranuras[0].position.set(L.mazo.x, 0.012, L.mazo.z); ranuras[1].position.set(L.desc.x, 0.012, L.desc.z); ranuras.forEach(m => m.scale.setScalar(L.ePila * 1.04));
      adorno.position.copy(P(0.085, F.pilaY)); adorno.scale.setScalar(U); adorno2.position.copy(P(0.915, F.pilaY)); adorno2.scale.setScalar(U);
    }

    /* ---------------- dónde va cada carta ---------------- */
    function destinosMano() {
      const n = manoC.length, e = L.eMano, ancho = L.visW * 0.955 - e, out = [];
      let cortes = 0; for (let i = 1; i < n; i++) if ((grupoDe[i] == null ? -1 : grupoDe[i]) !== (grupoDe[i - 1] == null ? -1 : grupoDe[i - 1])) cortes++;
      const hayG = grupoDe.some(x => x != null && x >= 0), hueco = hayG ? e * 0.14 : 0;
      const paso = n > 1 ? Math.min(e * 0.8, (ancho - hueco * cortes) / (n - 1)) : 0, total = paso * (n - 1) + hueco * cortes;
      let x = L.mano.x - total / 2;
      for (let i = 0; i < n; i++) {
        if (i > 0) x += paso + (hayG && (grupoDe[i] == null ? -1 : grupoDe[i]) !== (grupoDe[i - 1] == null ? -1 : grupoDe[i - 1]) ? hueco : 0);
        const t = clamp((x - L.mano.x) / (L.visW * 0.5), -1, 1), g = grupoDe[i] != null && grupoDe[i] >= 0;
        const sube = i === eleg ? 0.2 : jug && jug.has(i) ? 0.15 : g ? 0.09 : 0;
        out.push({ x, y: 0.05 + i * 0.022 * e, z: L.mano.z + t * t * e * 0.11 - sube * e * AL, yaw: -t * 0.13, flip: 0, e });
      }
      return out;
    }
    function colocarMano(dur, especial) {
      const ds = destinosMano();
      manoC.forEach((c, i) => {
        const u = c.userData, g = grupoDe[i] != null && grupoDe[i] >= 0;
        ponerCarta(c, null, jug && !jug.has(i));
        halo(c, i === eleg ? 0xffffff : g ? COLG[grupoDe[i] % COLG.length] : jug && jug.has(i) ? 0xffc84a : null);
        const o = especial && especial.get(c);
        if (dur === 0 && !o) fijar(c, ds[i]); else ir(c, ds[i], o || { dur: dur || 0.24, arco: u.d && Math.abs((u.d.x || 0) - ds[i].x) > L.eMano * 0.5 && !u.tw ? 0.25 : 0 });
      });
    }
    function destinosRival(r) {
      const R = riv[r], n = R.cs.length, p = L.riv[r], out = [], anchoMax = (NR === 1 ? 5.2 : NR === 2 ? 4 : 3.1) * L.U;
      if (!R.abierta) {
        const e = L.eRiv, paso = n > 1 ? Math.min(e * 0.42, (anchoMax - e) / (n - 1)) : 0;
        for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1) - 0.5) * 2 : 0, k = paso * (n - 1) / 2; out.push({ x: p.x + t * k, y: 0.03 + i * 0.012, z: p.z - t * t * 0.1 * Math.min(1, n / 6), yaw: t * 0.1 * Math.min(1, n / 5), flip: 1, e }); }
        return out;
      }
      const e = L.eRiv * 1.18, filas = n > 1 && (anchoMax - e) / (n - 1) < e * 0.62 ? 2 : 1, n1 = filas === 2 ? Math.ceil(n / 2) : n;
      for (let i = 0; i < n; i++) {
        const f = i < n1 ? 0 : 1, m = f ? n - n1 : n1, j = f ? i - n1 : i, paso = m > 1 ? Math.min(e * 1.06, (anchoMax - e) / (m - 1)) : 0;
        out.push({ x: p.x + (j - (m - 1) / 2) * paso, y: 0.03 + i * 0.012, z: p.z + (filas === 2 ? (f ? 0.42 : -0.3) * e * AL : 0.1 * e), yaw: 0, flip: R.cs[i].userData.carta ? 0 : 1, e });
      }
      return out;
    }
    function colocarRival(r, dur, especial) {
      const ds = destinosRival(r);
      riv[r].cs.forEach((c, i) => { const o = especial && especial.get(c); if (dur === 0 && !o) fijar(c, ds[i]); else ir(c, ds[i], o || { dur: dur || 0.24, arco: riv[r].abierta && c.userData.flip > 0.5 && ds[i].flip === 0 ? ds[i].e * 0.6 : 0, espera: riv[r].abierta ? i * 0.05 : 0 }); });
    }
    const destMazo = () => ({ x: L.mazo.x, y: L.ePila * 0.0065 * Math.max(mazoN, 1) + 0.012, z: L.mazo.z, yaw: 0, flip: 1, e: L.ePila });
    const destDesc = (i, c) => ({ x: L.desc.x + c.userData.jit * 0.12, y: 0.03 + i * 0.014, z: L.desc.z + c.userData.jit * 0.06, yaw: c.userData.jit * 0.22, flip: 0, e: L.ePila });
    function pintarMazo() {
      const hay = mazoN > 0; pilaMazo.visible = hay && mazoN > 1; topeMazo.visible = hay; ranuras[0].visible = !hay;
      if (!hay) return;
      const d = destMazo(); pilaMazo.position.set(L.mazo.x, 0.004, L.mazo.z); pilaMazo.scale.set(L.ePila, d.y - 0.012, L.ePila); fijar(topeMazo, d);
    }
    function destinosCentro() {
      const n = cen.length, e = L.eCen, out = [], x0 = -L.visW * 0.46, x1 = L.visW * (mont[0].n > 0 ? 0.3 : 0.46), ancho = x1 - x0, cx = (x0 + x1) / 2;
      const filas = n > 1 && (ancho - e) / (n - 1) < e * 0.55 ? 2 : 1, n1 = filas === 2 ? Math.ceil(n / 2) : n;
      for (let i = 0; i < n; i++) {
        const f = i < n1 ? 0 : 1, m = f ? n - n1 : n1, j = f ? i - n1 : i, paso = m > 1 ? Math.min(e * 1.1, (ancho - e) / (m - 1)) : 0, q = cen[i].userData.jit;
        out.push({ x: cx + (j - (m - 1) / 2) * paso, y: 0.03 + i * 0.014, z: L.cen.z + (filas === 2 ? (f ? 0.3 : -0.26) * e * AL : 0) + q * 0.08, yaw: q * 0.14, flip: 0, e });
      }
      return out;
    }
    function colocarCentro(dur, especial) { const ds = destinosCentro(); cen.forEach((c, i) => { const o = especial && especial.get(c); if (dur === 0 && !o) fijar(c, ds[i]); else ir(c, ds[i], o || { dur: dur || 0.24 }); }); }
    function pintarDescarte() { desc.forEach((c, i) => fijar(c, destDesc(i, c))); ranuras[1].visible = !desc.length; }
    function podarDescarte() { while (desc.length > 5) quitar(desc.shift()); desc.forEach((c, i) => { if (!c.userData.tw) fijar(c, destDesc(i, c)); else c.userData.d.y = 0.03 + i * 0.014; }); ranuras[1].visible = !desc.length; }
    function pintarMonton(j) {
      const m = mont[j], p = L.mont[j], e = L.eMont;
      if (m.n <= 0) { if (m.pila) m.pila.visible = false; if (m.top) m.top.visible = false; return; }
      if (!m.pila) { m.pila = new THREE.Mesh(GP, [papelM, cantoM]); m.pila.castShadow = true; scene.add(m.pila); m.top = nueva(null, false); }
      const alto = e * 0.0065 * Math.min(m.n, 48);
      m.pila.visible = m.n > 1; m.pila.position.set(p.x, 0.004, p.z); m.pila.scale.set(e, alto, e);
      m.top.visible = true; ponerCarta(m.top, m.carta || null); fijar(m.top, { x: p.x, y: alto + 0.012, z: p.z, yaw: j ? 0 : 0.06, flip: m.carta ? 0 : 1, e });
    }
    function todo() { colocarMano(0); for (let r = 0; r < NR; r++) colocarRival(r, 0); pintarMazo(); pintarDescarte(); colocarCentro(0); for (let j = 0; j <= NR; j++) pintarMonton(j); ponerFoco(); }
    function ponerFoco() {
      if (turnoJ == null || turnoJ < 0 || turnoJ > NR) return;
      const p = turnoJ ? L.riv[turnoJ - 1] : L.mano; foco.position.set(p.x, 0.02, p.z);
      foco.scale.set(turnoJ ? (NR === 1 ? 7 : 4.6) * L.U : L.visW * 1.25, 1, (turnoJ ? 3.6 : 7) * L.U);
    }
    const asientoMundo = j => j ? L.riv[clamp(j, 1, NR) - 1] : L.mano;
    const buscar = (lista, carta) => { const k = clave(carta); for (let i = lista.length - 1; i >= 0; i--) if (clave(lista[i].userData.carta) === k) return i; return -1; };

    /* ---------------- API ---------------- */
    function ponerMano(lista, nuevoJug, dur) {
      const viejas = manoC.slice(), sig = [];
      (lista || []).forEach(carta => {
        const i = buscar(viejas, carta); let c;
        if (i >= 0) c = viejas.splice(i, 1)[0];
        else { c = nueva(carta, false); fijar(c, { x: L.mano.x, y: 0.05, z: L.mano.z + L.eMano * 1.2, yaw: 0, flip: 0, e: L.eMano }); }
        sig.push(c);
      });
      viejas.forEach(quitar); manoC = sig; jug = nuevoJug ? new Set(nuevoJug) : null; eleg = -1; grupoDe = [];
      colocarMano(dur);
    }
    view.mano = function (lista, jugables) { ponerMano(lista, jugables && jugables.length != null ? jugables : null, 0.22); };
    view.ordenarMano = function (lista) { ponerMano(lista, null, 0.34); };
    view.elegida = function (i) { eleg = i == null ? -1 : i; colocarMano(0.16); };
    view.combinaciones = function (grupos) {
      grupoDe = [];
      (grupos || []).forEach((gr, gi) => (gr || []).forEach(x => { const i = typeof x === 'number' ? x : buscar(manoC, x); if (i >= 0 && i < manoC.length) grupoDe[i] = gi; }));
      colocarMano(0.26);
    };
    view.rivales = function (ns) {
      for (let r = 0; r < NR; r++) {
        const n = Math.max(0, (ns && ns[r]) | 0), R = riv[r], p = L.riv[r];
        if (R.abierta) { R.abierta = false; R.cs.forEach(c => { c.userData.carta = null; }); }
        while (R.cs.length > n) quitar(R.cs.pop());
        while (R.cs.length < n) { const c = nueva(null, true); fijar(c, { x: p.x, y: 0.03, z: p.z - 1.2, yaw: 0, flip: 1, e: L.eRiv }); R.cs.push(c); }
        colocarRival(r, 0.22);
      }
    };
    view.voltear = function (j, cartas) {
      const r = j - 1; if (r < 0 || r >= NR) return; const R = riv[r], p = L.riv[r]; cartas = cartas || [];
      while (R.cs.length > cartas.length) quitar(R.cs.pop());
      while (R.cs.length < cartas.length) { const c = nueva(null, true); fijar(c, { x: p.x, y: 0.03, z: p.z, yaw: 0, flip: 1, e: L.eRiv }); R.cs.push(c); }
      R.cs.forEach((c, i) => { c.userData.carta = null; ponerCarta(c, cartas[i] || null); if (!cartas[i]) c.userData.carta = null; });
      R.abierta = true; colocarRival(r, 0.34); snd('toque');
    };
    view.mazo = function (n) { mazoN = Math.max(0, n | 0); pintarMazo(); };
    view.descarte = function (lista) { desc.forEach(quitar); desc = (lista || []).slice(-5).map(c => nueva(c, false)); pintarDescarte(); };
    view.centro = function (lista) { cen.forEach(quitar); cen = (lista || []).map(c => nueva(c, false)); colocarCentro(0); };
    view.monton = function (j, n, carta) { if (j < 0 || j > NR) return; const m = mont[j], antes = m.n > 0; m.n = Math.max(0, n | 0); m.carta = carta || null; pintarMonton(j); if (j === 0 && antes !== (m.n > 0)) colocarCentro(0.24); };
    view.turno = function (j) { turnoJ = j == null ? -1 : j; if (turnoJ >= 0) { foco.visible = true; ponerFoco(); } };

    const delMazo = carta => { const c = nueva(carta || null, true); fijar(c, destMazo()); return c; };
    view.repartir = function (rep, cb) {
      rep = rep || {}; const M = rep.mano || [], ns = (rep.rivales || []).slice(0, NR).map(x => Array.isArray(x) ? x.length : x | 0);
      manoC.forEach(quitar); manoC = []; riv.forEach(R => { R.cs.forEach(quitar); R.cs = []; R.abierta = false; }); cen.forEach(quitar); cen = []; desc.forEach(quitar); desc = [];
      jug = null; eleg = -1; grupoDe = []; ranuras[1].visible = true;
      const C = rep.centro || [], total = M.length + ns.reduce((a, b) => a + b, 0) + C.length + (rep.descarte ? 1 : 0);
      mazoN = rep.mazo != null ? rep.mazo | 0 : Math.max(0, BARAJA - total); pintarMazo();
      const esp = new Map(), rondas = Math.max(M.length, ...ns, 0); let k = 0, ultimo = null;
      const op = (arco) => { const o = { dur: 0.36, espera: 0.12 + k * 0.085, arco, snd: 'toque', bloquea: true }; k++; ultimo = o; return o; };
      for (let q = 0; q < rondas; q++) {
        for (let r = 0; r < NR; r++) if (q < ns[r]) { const c = delMazo(null); riv[r].cs.push(c); esp.set(c, op(0.7)); }
        if (q < M.length) { const c = delMazo(M[q]); manoC.push(c); esp.set(c, op(L.eMano * 0.62)); }
      }
      C.forEach(carta => { const c = delMazo(carta); cen.push(c); esp.set(c, op(L.eCen * 0.62)); });
      let dc = null; if (rep.descarte) { dc = delMazo(rep.descarte); desc.push(dc); }
      const fin = () => { if (cb) cb(); };
      if (dc) ir(dc, destDesc(0, dc), { dur: 0.4, espera: 0.2 + k * 0.085, arco: L.ePila * 0.62, snd: 'toque', fin: 'ficha', bloquea: true, cb: () => { ranuras[1].visible = false; fin(); } });
      else if (ultimo) ultimo.cb = fin; else fin();
      colocarMano(0.3, esp); for (let r = 0; r < NR; r++) colocarRival(r, 0.3, esp); colocarCentro(0.3, esp);
    };
    view.robar = function (j, carta, desde, cb) {
      let c;
      if (desde === 'descarte' && desc.length) { c = desc.pop(); if (carta) ponerCarta(c, carta); ranuras[1].visible = !desc.length; }
      else { c = delMazo(carta); if (desde !== 'descarte' && mazoN > 0) { mazoN--; pintarMazo(); } }
      const esp = new Map(), viene = c.userData.flip > 0.5;
      if (j === 0) {
        manoC.push(c); jug = null; eleg = -1; grupoDe = [];
        esp.set(c, { dur: 0.42, arco: viene ? L.eMano * 0.62 : 0.8, snd: 'toque', bloquea: true, cb });
        colocarMano(0.24, esp);
      } else {
        const r = clamp(j, 1, NR) - 1, R = riv[r]; R.cs.push(c); if (!R.abierta) c.userData.carta = null;
        esp.set(c, { dur: 0.42, arco: viene ? 0.7 : L.ePila * 0.62, snd: 'toque', bloquea: true, cb: () => { if (!R.abierta) ponerCarta(c, null); if (cb) cb(); } });
        colocarRival(r, 0.24, esp);
      }
    };
    function sacar(j, carta) {            // saca la carta del jugador j (de su mano o de su abanico) lista para volar boca arriba
      let c;
      if (j === 0) {
        const i = buscar(manoC, carta);
        if (i >= 0) { c = manoC.splice(i, 1)[0]; if (grupoDe.length) grupoDe.splice(i, 1); }
        else { c = nueva(carta, false); fijar(c, { x: L.mano.x, y: 0.4, z: L.mano.z, yaw: 0, flip: 0, e: L.eMano }); }
        jug = null; eleg = -1; halo(c, null); ponerCarta(c, carta); colocarMano(0.24);
      } else {
        const r = clamp(j, 1, NR) - 1, R = riv[r]; let i = R.abierta ? buscar(R.cs, carta) : -1; if (i < 0) i = R.cs.length - 1;
        if (i >= 0) c = R.cs.splice(i, 1)[0]; else { c = nueva(null, true); const p = L.riv[r]; fijar(c, { x: p.x, y: 0.3, z: p.z, yaw: 0, flip: 1, e: L.eRiv }); }
        ponerCarta(c, carta); colocarRival(r, 0.24);
      }
      c.position.y += 0.5; return c;
    }
    view.descartar = function (j, carta, cb) {
      const c = sacar(j, carta), boca = c.userData.flip > 0.5; desc.push(c); ranuras[1].visible = false;
      ir(c, destDesc(desc.length - 1, c), { dur: 0.38, arco: boca ? L.ePila * 0.7 : 0.9, snd: 'toque', fin: 'ficha', bloquea: true, cb: () => { OJ.vib && OJ.vib(12); podarDescarte(); if (cb) cb(); } });
    };
    view.jugarAlCentro = function (j, carta, cb) {
      const c = sacar(j, carta), boca = c.userData.flip > 0.5, esp = new Map(); cen.push(c);
      esp.set(c, { dur: 0.38, arco: boca ? L.eCen * 0.7 : 0.9, snd: 'toque', fin: 'ficha', bloquea: true, cb: () => { OJ.vib && OJ.vib(12); if (cb) cb(); } });
      colocarCentro(0.24, esp);
    };
    view.recoger = function (j, cartas, cb) {
      let van;
      if (cartas) { van = []; cartas.forEach(carta => { const i = buscar(cen, carta); if (i >= 0) van.push(cen.splice(i, 1)[0]); }); } else { van = cen; cen = []; }
      const p = j === 0 ? (mont[0].n > 0 ? L.mont[0] : V(L.mano.x, 0, L.zAb + 2)) : (mont[clamp(j, 1, NR)].n > 0 ? L.mont[clamp(j, 1, NR)] : V(asientoMundo(j).x, 0, L.zArr - 2));
      if (!van.length) { if (cb) cb(); return; }
      van.forEach((c, i) => ir(c, { x: p.x, y: 0.2, z: p.z, yaw: 0, flip: 0, e: L.eMont }, { dur: 0.4, espera: i * 0.06, arco: 0.6, snd: 'toque', bloquea: true, cb: () => { quitar(c); if (i === van.length - 1 && cb) cb(); } }));
      colocarCentro(0.24);
    };
    view.reiniciar = function () {
      manoC.forEach(quitar); manoC = []; riv.forEach(R => { R.cs.forEach(quitar); R.cs = []; R.abierta = false; }); cen.forEach(quitar); cen = []; desc.forEach(quitar); desc = [];
      for (let j = 0; j <= NR; j++) if (apu[j].ms.length) view.apuesta(j, 0);
      jug = null; eleg = -1; grupoDe = []; mazoN = 0; turnoJ = -1; mont.forEach((m, j) => { m.n = 0; if (j <= NR) pintarMonton(j); }); pintarMazo(); pintarDescarte();
    };
    view.ocupado = () => bloq > 0;

    /* ---------------- toques ---------------- */
    const pT = V(0, 0, 0);
    const enMesa = (x, y) => aMesa(x / (OJ.W || 360), y / (OJ.H || 640), 0.05, pT);
    function dentro(d, p, margen) {
      if (!d) return false; const dx = p.x - d.x, dz = p.z - d.z, c = Math.cos(d.yaw || 0), s = Math.sin(d.yaw || 0), lx = dx * c - dz * s, lz = dx * s + dz * c;
      return Math.abs(lx) <= d.e / 2 + margen && Math.abs(lz) <= d.e * AL / 2 + margen;
    }
    view.cartaEn = function (x, y) { const p = enMesa(x, y); for (let i = manoC.length - 1; i >= 0; i--) if (dentro(manoC[i].userData.d, p, i === manoC.length - 1 ? 0.12 : 0.04)) return i; return -1; };
    view.centroEn = function (x, y) { const p = enMesa(x, y); for (let i = cen.length - 1; i >= 0; i--) if (dentro(cen[i].userData.d, p, 0.05)) return i; return -1; };
    view.mazoEn = function (x, y) { return dentro({ x: L.mazo.x, z: L.mazo.z, yaw: 0, e: L.ePila }, enMesa(x, y), 0.3); };
    view.descarteEn = function (x, y) { return dentro({ x: L.desc.x, z: L.desc.z, yaw: 0, e: L.ePila }, enMesa(x, y), 0.3); };
    view.asiento = function (j) { pT.copy(asientoMundo(j)).project(cam); return { x: (pT.x + 1) / 2 * (OJ.W || 360), y: (1 - pT.y) / 2 * (OJ.H || 640) }; };

    /* ---------------- confeti ---------------- */
    const NC = 160, cPos = new Float32Array(NC * 3), cCol = new Float32Array(NC * 3), cVel = new Float32Array(NC * 3), cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3)); cGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
    const cMat = new THREE.PointsMaterial({ size: 0.36, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false });
    const cPts = new THREE.Points(cGeo, cMat); cPts.frustumCulled = false; cPts.visible = false; cPts.renderOrder = 5; scene.add(cPts);
    const chispas = [0xffd34d, 0xffffff].map(c => new OJ.Chispas(scene, 60, c, 0.5));
    const PAPEL = [[1, .82, .1], [.1, .3, .95], [.92, .12, .16], [1, 1, 1], [.2, .85, .45], [1, .5, .1]];
    let cVida = 0;
    view.celebrar = function () {
      const alto = L.zAb - L.zArr;
      for (let i = 0; i < NC; i++) {
        const c = PAPEL[i % PAPEL.length]; cCol[i * 3] = c[0]; cCol[i * 3 + 1] = c[1]; cCol[i * 3 + 2] = c[2];
        cPos[i * 3] = (Math.random() - 0.5) * L.visW * 1.1; cPos[i * 3 + 1] = 2 + Math.random() * 5; cPos[i * 3 + 2] = L.zArr - 0.5 - Math.random() * alto * 0.9;
        cVel[i * 3] = (Math.random() - 0.5) * 2.4; cVel[i * 3 + 1] = Math.random() * 6.3; cVel[i * 3 + 2] = 7 + Math.random() * 6;
      }
      cGeo.attributes.color.needsUpdate = true; cVida = 3.4; cPts.visible = true;
      chispas.forEach((c, i) => c.explotar(V(L.cen.x, 1, L.cen.z), V(0, 5, 0), 2, 6 + i * 3, 1.6));
    };

    /* ---------------- bucle ---------------- */
    view.resize = function () { distribuir(); todo(); };
    view.update = function (dt) {
      tt += dt; avanzar(dt); caerFichas(dt);
      const late = 0.5 + 0.5 * Math.sin(tt * 5);
      for (const k in halos) halos[k].opacity = 0.62 + 0.33 * late;
      const o = turnoJ >= 0 ? 0.2 + 0.05 * Math.sin(tt * 3) : 0; focoM.opacity += (o - focoM.opacity) * (1 - Math.exp(-dt * 7)); foco.visible = focoM.opacity > 0.01;
      if (cVida > 0) {
        cVida -= dt;
        for (let i = 0; i < NC; i++) { cPos[i * 3] += (cVel[i * 3] + Math.sin(tt * 5 + cVel[i * 3 + 1]) * 1.6) * dt; cPos[i * 3 + 2] += cVel[i * 3 + 2] * dt; }
        cGeo.attributes.position.needsUpdate = true; cMat.opacity = clamp(cVida * 1.5, 0, 1); if (cVida <= 0) cPts.visible = false;
      }
      chispas.forEach(c => c.update(dt));
    };
    view.dispose = function () { OJ.liberar(scene); propios.forEach(o => { if (o && o.dispose) o.dispose(); }); };

    distribuir(); todo();
    return view;
  };
})();
