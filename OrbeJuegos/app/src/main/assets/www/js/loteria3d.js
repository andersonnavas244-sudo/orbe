/*
 * Lotería 3D (la de figuras, con fríjoles) — SOLO la parte visual. Las reglas, el cantor y la máquina van en otro archivo.
 * Sobre la mesa: arriba el mazo, la carta cantada (grande), las últimas cantadas y los cartoncitos de los rivales;
 * abajo tu cartón, grande, donde pones las fichas. 40 figuras propias dibujadas por código.
 *
 * Figuras:  OJ.Loteria3D.FIGURAS = [{ id, nom }, ...]  (40)   ·   OJ.Loteria3D.dibujar(g, id, cx, cy, medioLado) las pinta en un canvas 2D
 *
 * Uso:  const v = OJ.Loteria3D({ filas: 4, cols: 4, rivales: 0..3 });  OJ.setGame(v);
 *   Opciones extra (pruebas o vistas previas): { fichas: 'id', carton: 'id' } en vez de lo que diga la tienda.
 *   Las casillas se numeran de izquierda a derecha y de arriba abajo: i = fila * cols + columna.
 *   Devuelve { scene, cam, exposure, nombre, update(dt), dispose(), resize(w, h) } más:
 *
 *   v.carton(lista)                pone tu cartón: lista de ids de figura (filas × cols). Sin lista: uno al azar. Quita las fichas.  → la lista
 *   v.cantar(id, cb)               sale la carta del mazo, se voltea y queda como «la cantada»; la anterior pasa a la fila de últimas
 *   v.mazo(n)                      cuántas cartas quedan en el mazo (cantar() ya va restando de 40)
 *   v.marcar(i, cb)                cae una ficha en la casilla i  → true / false (ya estaba marcada o no existe)
 *   v.desmarcar(i)                 quita la ficha
 *   v.marcas(lista)                pone o quita fichas sin animación (lista de true/false);  v.marcadas() → copia de la lista
 *   v.error(i)                     la casilla parpadea en rojo (marcó una que no ha salido)
 *   v.pista(i)                     la casilla late en azul claro (ayuda);  v.pista(-1) quita todas
 *   v.resaltar(indices)            línea ganadora: brilla en dorado y las fichas saltan;  v.resaltar(null) lo quita
 *   v.rival(j, marcas)             cartoncito del rival j (0..2): lista de true/false, o un número de casillas marcadas
 *   v.marcarRival(j, i)            el rival j marca la casilla i (sin i: la siguiente libre) y su cartoncito da un brinco
 *   v.asiento(j)                   → { x, y } en píxeles del cartoncito del rival j (para el nombre en HTML)
 *   v.casillaEn(x, y)              casilla de tu cartón bajo el dedo, o -1;   v.casillaPantalla(i) → { x, y }
 *   v.celebrar()                   papelitos y brinco de todas las fichas
 *   v.reiniciar()                  mesa limpia para otra partida (conserva el cartón)
 *   v.ocupado()                    true mientras hay una carta o una ficha en el aire
 *   v.muestra()                    arma una mesa de ejemplo (pruebas)
 *
 * Diseños de la tienda (todos propios):
 *   OJ.prog.estilo('loteria.fichas') → 'frijol' (por defecto) | 'maiz' | 'moneda' | 'gema' | 'estrella'
 *   OJ.prog.estilo('loteria.carton') → 'clasico' (por defecto) | 'tricolor' | 'neon' | 'oro'
 * Todas las animaciones avanzan solo con update(dt).
 */
(function () {
  'use strict';
  const { V, std, tex, mesh, clamp } = OJ;
  const PI = Math.PI, TAU = PI * 2, AL = 1.34, FUENTE = '"Baloo 2", Nunito, system-ui, sans-serif';
  const TR = '#3a2418';
  const snd = (n, a) => { try { if (OJ.snd && OJ.snd[n]) OJ.snd[n](a); } catch (e) { /* sin sonido */ } };
  const suave = u => u * u * (3 - 2 * u), lerp = (a, b, t) => a + (b - a) * t;
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  /* Relieve de cartón prensado (gris = altura) hecho píxel a píxel: grano, fibras recicladas y alguna motica.
     Va como bumpMap del cartón y de los naipes: con la luz de lado se nota el material de verdad. */
  function granoCarton(w, h, fino) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    for (let i = 0; i < w * h; i++) { const v = 128 + (Math.random() - .5) * (fino ? 50 : 80); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); g.globalAlpha = .55; g.drawImage(c, 1, 0); g.drawImage(c, 0, 1); g.globalAlpha = 1;
    g.lineWidth = 1; for (let k = 0; k < (fino ? 2400 : 2600); k++) { const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3, l = 3 + Math.random() * 12; g.strokeStyle = k % 2 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.16)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    if (!fino) for (let k = 0; k < 140; k++) { g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, .6 + Math.random() * 1.6, 0, 6.3); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = OJ.aniso || 4; return t;
  }

  let fibraCv = null;
  function fibraCarton() {                // cartón gris-crema prensado: grano píxel a píxel, fibras y moticas del reciclado (para multiplicar)
    if (fibraCv) return fibraCv;
    const c = fibraCv = document.createElement('canvas'); c.width = c.height = 384; const g = c.getContext('2d'), im = g.createImageData(384, 384), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const v = 226 + Math.random() * 29; d[i] = v; d[i + 1] = v - 3; d[i + 2] = v - 10; d[i + 3] = 255; }
    g.putImageData(im, 0, 0); g.lineWidth = 0.8;
    for (let k = 0; k < 700; k++) { const x = Math.random() * 384, y = Math.random() * 384, a = Math.random() * 6.3, l = 3 + Math.random() * 12; g.strokeStyle = k % 4 ? 'rgba(130,100,60,.2)' : 'rgba(90,90,110,.18)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + .8) * l * .5, y + Math.sin(a + .8) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    for (let k = 0; k < 90; k++) { g.fillStyle = 'rgba(80,60,40,.35)'; g.beginPath(); g.arc(Math.random() * 384, Math.random() * 384, .5 + Math.random() * 1.2, 0, 6.3); g.fill(); }
    return c;
  }

  /* ============================ figuras (caja de −1 a 1) ============================ */
  function o(g, c, sw) { if (c) { g.fillStyle = c; g.fill(); } if (sw !== 0) { g.lineWidth = sw || .07; g.strokeStyle = TR; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); } }
  function ci(g, x, y, r, c, sw) { g.beginPath(); g.arc(x, y, r, 0, TAU); o(g, c, sw); }
  function el(g, x, y, rx, ry, c, rot, sw) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); o(g, c, sw); }
  function po(g, p, c, sw) { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); o(g, c, sw); }
  function re(g, x, y, w, h, c, sw) { g.beginPath(); g.rect(x, y, w, h); o(g, c, sw); }
  function ln(g, p, c, w) { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.strokeStyle = c || TR; g.lineWidth = w || .07; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
  function ln2(g, p, c, w) { ln(g, p, TR, w + .12); ln(g, p, c, w); }
  function est(g, x, y, R, r, n, c, sw) { g.beginPath(); for (let k = 0; k < n * 2; k++) { const a = -PI / 2 + k * PI / n, q = k % 2 ? r : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); o(g, c, sw); }
  function arco(g, x, y, r, a, b, c, w) { g.beginPath(); g.arc(x, y, r, a, b); g.strokeStyle = c || TR; g.lineWidth = w || .07; g.lineCap = 'round'; g.stroke(); }
  const brillo = (g, x, y, rx, ry, rot) => el(g, x, y, rx, ry, 'rgba(255,255,255,.6)', rot, 0);
  function aguacateP(g) { g.beginPath(); g.moveTo(0, -.9); g.bezierCurveTo(.4, -.9, .35, -.2, .6, .2); g.bezierCurveTo(.9, .75, .3, .95, 0, .95); g.bezierCurveTo(-.3, .95, -.9, .75, -.6, .2); g.bezierCurveTo(-.35, -.2, -.4, -.9, 0, -.9); }
  const FIG = [
    ['sol', 'El sol', g => { est(g, 0, 0, .95, .62, 12, '#ffa41c'); ci(g, 0, 0, .52, '#ffd84a'); ci(g, -.18, -.1, .06, TR, 0); ci(g, .18, -.1, .06, TR, 0); arco(g, 0, .03, .24, .4, PI - .4); }],
    ['luna', 'La luna', g => { g.beginPath(); g.arc(0, 0, .8, -1.1, 1.1, true); g.arc(.45, 0, .718, 1.692, TAU - 1.692, false); g.closePath(); o(g, '#ffe28a'); est(g, .5, -.35, .22, .1, 5, '#fff3b0', .04); ci(g, .62, .3, .05, '#fff3b0', .03); }],
    ['estrella', 'La estrella', g => { est(g, 0, .05, .95, .42, 5, '#ffd23a'); brillo(g, -.15, -.25, .12, .07, -.6); }],
    ['corazon', 'El corazón', g => { g.beginPath(); g.moveTo(0, .82); g.bezierCurveTo(-1.35, -.1, -.7, -1.05, 0, -.4); g.bezierCurveTo(.7, -1.05, 1.35, -.1, 0, .82); o(g, '#e5352b'); brillo(g, -.4, -.33, .15, .09, -.6); }],
    ['arepa', 'La arepa', g => { ci(g, 0, 0, .84, '#f3dca6'); [[-.4, -.3, .16], [.3, -.45, .12], [.45, .2, .17], [-.25, .45, .13], [-.55, .15, .08], [.1, .6, .07]].forEach(p => ci(g, p[0], p[1], p[2], '#c9975a', 0)); po(g, [[-.2, -.05], [.12, -.18], [.24, .12], [-.08, .24]], '#ffe14d', .05); }],
    ['cafe', 'El café', g => { el(g, 0, .64, .85, .16, '#e8e2d6'); arco(g, .6, .14, .22, -1.3, 1.3, TR, .2); arco(g, .6, .14, .22, -1.3, 1.3, '#fff', .09); po(g, [[-.58, -.2], [.58, -.2], [.42, .58], [-.42, .58]], '#fff'); po(g, [[-.52, .08], [.52, .08], [.47, .32], [-.47, .32]], '#e5352b', 0); el(g, 0, -.2, .58, .13, '#5a3418'); ln(g, [[-.2, -.45], [-.3, -.6], [-.15, -.75], [-.25, -.92]], '#a89a90', .06); ln(g, [[.2, -.45], [.1, -.6], [.25, -.75], [.15, -.92]], '#a89a90', .06); }],
    ['sombrero', 'El sombrero', g => { el(g, 0, .32, .95, .32, '#f0e2b8'); g.beginPath(); g.moveTo(-.5, .28); g.bezierCurveTo(-.5, -.8, .5, -.8, .5, .28); g.bezierCurveTo(.2, .42, -.2, .42, -.5, .28); o(g, '#f6ecc8'); ln(g, [[-.5, .1], [-.2, .22], [.2, .22], [.5, .1]], TR, .11); ln(g, [[-.42, -.2], [-.15, -.1], [.15, -.1], [.42, -.2]], TR, .05); ln(g, [[-.8, .36], [-.6, .46], [-.4, .42], [-.2, .54], [0, .5], [.2, .54], [.4, .42], [.6, .46], [.8, .36]], TR, .045); }],
    ['guitarra', 'La guitarra', g => { re(g, -.09, -.8, .18, .8, '#6a4020'); re(g, -.15, -1, .3, .24, TR, 0); ci(g, 0, .48, .5, '#d98a3a'); ci(g, 0, -.02, .36, '#d98a3a'); el(g, 0, .2, .3, .28, '#d98a3a', 0, 0); ci(g, 0, .18, .15, TR, 0); re(g, -.2, .6, .4, .08, TR, 0); ln(g, [[-.04, -.78], [-.04, .62]], '#f4ecd8', .02); ln(g, [[.04, -.78], [.04, .62]], '#f4ecd8', .02); }],
    ['mariposa', 'La mariposa', g => { el(g, -.48, -.3, .46, .38, '#ff7a1a', .5); el(g, .48, -.3, .46, .38, '#ff7a1a', -.5); el(g, -.4, .42, .33, .3, '#ffc21a', -.4); el(g, .4, .42, .33, .3, '#ffc21a', .4); ci(g, -.52, -.32, .12, '#fff', 0); ci(g, .52, -.32, .12, '#fff', 0); ci(g, -.4, .44, .09, '#e5352b', 0); ci(g, .4, .44, .09, '#e5352b', 0); el(g, 0, .05, .1, .55, TR, 0, 0); ln(g, [[0, -.45], [-.2, -.85]], TR, .05); ln(g, [[0, -.45], [.2, -.85]], TR, .05); }],
    ['flor', 'La flor', g => { ln2(g, [[0, .2], [0, .95]], '#2e8b3a', .08); el(g, .26, .7, .24, .11, '#3aa648', -.5); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; el(g, Math.cos(a) * .42, -.22 + Math.sin(a) * .42, .32, .2, k % 2 ? '#d070e8' : '#b048cc', a); } ci(g, 0, -.22, .2, '#ffd23a'); }],
    ['palma', 'La palma', g => { g.beginPath(); g.moveTo(-.12, .95); g.quadraticCurveTo(-.3, .1, .02, -.32); g.lineTo(.24, -.26); g.quadraticCurveTo(0, .1, .2, .95); g.closePath(); o(g, '#a8703a'); [-2.75, -2.05, -1.2, -.45, .3].forEach(a => el(g, .13 + Math.cos(a) * .46, -.42 + Math.sin(a) * .34, .5, .15, '#2e9b46', a)); ci(g, .05, -.3, .11, '#6a4020'); ci(g, .25, -.3, .11, '#6a4020'); }],
    ['montana', 'La montaña', g => { ci(g, .58, -.6, .22, '#ffd23a'); po(g, [[-.95, .8], [-.25, -.65], [.45, .8]], '#4a9a5a'); po(g, [[-.05, .8], [.48, -.2], [.98, .8]], '#3a7f8f'); po(g, [[-.25, -.65], [-.46, -.22], [-.3, -.32], [-.2, -.18], [-.06, -.27]], '#fff', .04); }],
    ['casa', 'La casa', g => { re(g, -.62, -.1, 1.24, .9, '#fff6e0'); re(g, -.62, .6, 1.24, .2, '#1f7ae0'); po(g, [[-.88, -.08], [0, -.88], [.88, -.08]], '#c8452a'); re(g, -.42, .25, .3, .55, '#2e7a4a'); re(g, .12, .12, .3, .28, '#8ad0f5'); ln(g, [[.27, .12], [.27, .4]], TR, .04); }],
    ['pez', 'El pez', g => { po(g, [[.45, 0], [.95, -.45], [.95, .45]], '#ff8a1a'); po(g, [[-.15, -.38], [.2, -.72], [.3, -.3]], '#ff8a1a'); el(g, -.1, 0, .7, .42, '#ffa63a'); arco(g, -.75, 0, .5, -.6, .6, TR, .05); arco(g, -.1, 0, .35, -.7, .7, '#e06a10', .06); arco(g, .15, 0, .3, -.7, .7, '#e06a10', .06); ci(g, -.52, -.1, .11, '#fff', .04); ci(g, -.54, -.1, .05, TR, 0); }],
    ['balon', 'El balón', g => { ci(g, 0, 0, .85, '#fff'); const p = []; for (let k = 0; k < 5; k++) { const a = -PI / 2 + k * TAU / 5; p.push([Math.cos(a) * .3, Math.sin(a) * .3]); ln(g, [[Math.cos(a) * .3, Math.sin(a) * .3], [Math.cos(a) * .62, Math.sin(a) * .62]], TR, .06); po(g, [[Math.cos(a - .32) * .84, Math.sin(a - .32) * .84], [Math.cos(a) * .62, Math.sin(a) * .62], [Math.cos(a + .32) * .84, Math.sin(a + .32) * .84]], TR, .03); } po(g, p, TR, .03); }],
    ['cometa', 'La cometa', g => { ln(g, [[0, .5], [.22, .66], [-.1, .8], [.16, .96]], TR, .05); po(g, [[0, -.95], [.62, -.25], [0, .5], [-.62, -.25]], '#e5352b'); po(g, [[0, -.95], [0, -.25], [-.62, -.25]], '#ffd23a', .04); po(g, [[0, -.25], [.62, -.25], [0, .5]], '#1f7ae0', .04); po(g, [[.12, .58], [.34, .6], [.26, .74]], '#ffd23a', .04); po(g, [[-.2, .74], [0, .72], [-.06, .88]], '#17a34f', .04); }],
    ['campana', 'La campana', g => { ci(g, 0, .62, .15, '#c88a10'); g.beginPath(); g.moveTo(-.75, .5); g.bezierCurveTo(-.35, .3, -.5, -.75, 0, -.75); g.bezierCurveTo(.5, -.75, .35, .3, .75, .5); g.closePath(); o(g, '#f2b720'); ci(g, 0, -.82, .11, '#c88a10'); brillo(g, -.2, -.3, .07, .22, .25); }],
    ['vela', 'La vela', g => { el(g, 0, .78, .55, .15, '#c8962a'); re(g, -.2, -.2, .4, .98, '#fff3d0'); ln(g, [[0, -.2], [0, -.34]], TR, .05); g.beginPath(); g.moveTo(0, -.98); g.bezierCurveTo(.34, -.6, .22, -.3, 0, -.3); g.bezierCurveTo(-.22, -.3, -.34, -.6, 0, -.98); o(g, '#ffb020'); el(g, 0, -.48, .08, .14, '#fff3a0', 0, 0); }],
    ['sombrilla', 'La sombrilla', g => { ln(g, [[0, -.05], [0, .7]], TR, .08); arco(g, .15, .7, .15, 0, PI, TR, .08); ['#e5352b', '#ffd23a', '#1f7ae0', '#17a34f'].forEach((c, k) => { g.beginPath(); g.moveTo(0, -.05); g.arc(0, -.05, .9, PI + k * PI / 4, PI + (k + 1) * PI / 4); g.closePath(); o(g, c, .05); }); ci(g, 0, -.97, .06, TR, 0); }],
    ['escalera', 'La escalera', g => { for (let k = 0; k < 5; k++) { const y = .7 - k * .36, d = (y - .95) * -.08; ln2(g, [[-.42 + d, y], [.42 - d, y]], '#c8873f', .07); } ln2(g, [[-.5, .95], [-.34, -.95]], '#a8703a', .1); ln2(g, [[.5, .95], [.34, -.95]], '#a8703a', .1); }],
    ['barco', 'El barco', g => { ln(g, [[0, .3], [0, -.92]], TR, .08); po(g, [[.07, -.88], [.72, .16], [.07, .16]], '#fff'); po(g, [[-.07, -.6], [-.56, .16], [-.07, .16]], '#ffd23a'); po(g, [[-.88, .3], [.88, .3], [.6, .7], [-.6, .7]], '#a8552a'); ln(g, [[-.95, .88], [-.7, .8], [-.45, .88], [-.2, .8], [.05, .88], [.3, .8], [.55, .88], [.8, .8], [.95, .88]], '#2a8ae0', .08); }],
    ['nube', 'La nube', g => { ci(g, -.42, -.1, .35, '#fff'); ci(g, 0, -.3, .44, '#fff'); ci(g, .44, -.08, .33, '#fff'); el(g, 0, .02, .72, .24, '#fff', 0, 0); ln(g, [[-.5, .25], [.52, .25]], TR, .07); [[-.4, .6], [0, .72], [.4, .6]].forEach(p => el(g, p[0], p[1], .08, .14, '#3a9af0', .2, .04)); }],
    ['mango', 'El mango', g => { ln(g, [[.05, -.6], [.12, -.85]], TR, .07); el(g, .34, -.74, .3, .12, '#3aa648', -.4); el(g, 0, .12, .62, .78, '#ffb020', .25); el(g, .2, .32, .34, .46, 'rgba(229,53,43,.5)', .25, 0); brillo(g, -.25, -.25, .1, .2, .5); }],
    ['banano', 'El banano', g => { g.beginPath(); g.moveTo(-.85, -.38); g.quadraticCurveTo(-.3, .98, .85, .2); g.lineTo(.92, 0); g.quadraticCurveTo(-.1, .42, -.68, -.52); g.closePath(); o(g, '#ffd83a'); ci(g, -.77, -.45, .09, '#6a4a1a', 0); ci(g, .89, .1, .07, '#6a4a1a', 0); arco(g, -.05, -.55, .95, .75, 1.75, '#e0a823', .05); }],
    ['pina', 'La piña', g => { po(g, [[-.32, -.25], [-.45, -.85], [-.02, -.3]], '#2e9b46'); po(g, [[.32, -.25], [.45, -.85], [.02, -.3]], '#2e9b46'); po(g, [[-.17, -.25], [0, -1], [.17, -.25]], '#3aa648'); el(g, 0, .32, .52, .63, '#f2b720'); g.save(); g.beginPath(); g.ellipse(0, .32, .5, .61, 0, 0, TAU); g.clip(); for (let k = -6; k <= 6; k++) { ln(g, [[k * .22 - 1, -.5], [k * .22 + 1, 1.2]], '#b8780a', .035); ln(g, [[k * .22 + 1, -.5], [k * .22 - 1, 1.2]], '#b8780a', .035); } g.restore(); }],
    ['sandia', 'La sandía', g => { g.beginPath(); g.arc(0, -.38, .95, 0, PI); g.closePath(); o(g, '#2e9b46'); g.beginPath(); g.arc(0, -.38, .8, 0, PI); g.closePath(); o(g, '#f4f4dc', 0); g.beginPath(); g.arc(0, -.38, .71, 0, PI); g.closePath(); o(g, '#ef3b45', 0); ln(g, [[-.95, -.38], [.95, -.38]], TR, .07); [[-.42, -.18], [0, -.12], [.42, -.18], [-.2, .12], [.22, .12]].forEach(p => el(g, p[0], p[1], .045, .075, TR, 0, 0)); }],
    ['mazorca', 'La mazorca', g => { el(g, 0, -.12, .36, .8, '#ffd23a'); g.save(); g.beginPath(); g.ellipse(0, -.12, .34, .78, 0, 0, TAU); g.clip(); for (let y = -.9; y < .7; y += .16) for (let x = -.3; x <= .31; x += .15) ci(g, x + (Math.round(y * 100) % 2 ? .07 : 0), y, .05, '#e89a0c', 0); g.restore(); el(g, -.32, .4, .26, .6, '#3aa648', .45); el(g, .32, .4, .26, .6, '#3aa648', -.45); }],
    ['llave', 'La llave', g => { ln2(g, [[-.15, 0], [.85, 0]], '#f2b720', .1); ln2(g, [[.5, 0], [.5, .3]], '#f2b720', .1); ln2(g, [[.8, 0], [.8, .3]], '#f2b720', .1); arco(g, -.5, 0, .32, 0, TAU, TR, .3); arco(g, -.5, 0, .32, 0, TAU, '#f2b720', .18); }],
    ['tambor', 'El tambor', g => { ln2(g, [[-.85, -.95], [-.15, -.4]], '#c8873f', .06); ln2(g, [[.85, -.95], [.15, -.4]], '#c8873f', .06); el(g, 0, .58, .62, .2, '#c8452a'); re(g, -.62, -.25, 1.24, .83, '#e5352b', 0); ln(g, [[-.62, -.25], [-.62, .58]], TR, .07); ln(g, [[.62, -.25], [.62, .58]], TR, .07); ln(g, [[-.6, -.1], [-.4, .55], [-.2, -.05], [0, .62], [.2, -.05], [.4, .55], [.6, -.1]], '#ffe9a0', .05); el(g, 0, -.25, .62, .2, '#f4ecd8'); }],
    ['corona', 'La corona', g => { po(g, [[-.8, .55], [-.92, -.5], [-.42, 0], [0, -.78], [.42, 0], [.92, -.5], [.8, .55]], '#f2b720'); re(g, -.8, .32, 1.6, .26, '#e09a10', .05); ci(g, 0, .45, .09, '#e5352b', .03); ci(g, -.45, .45, .08, '#1f7ae0', .03); ci(g, .45, .45, .08, '#17a34f', .03); ci(g, -.92, -.52, .08, '#fff3b0', .04); ci(g, .92, -.52, .08, '#fff3b0', .04); ci(g, 0, -.8, .09, '#fff3b0', .04); }],
    ['rana', 'La rana', g => { el(g, 0, .3, .82, .56, '#3aa648'); ci(g, -.4, -.3, .3, '#3aa648'); ci(g, .4, -.3, .3, '#3aa648'); el(g, 0, .08, .5, .2, '#3aa648', 0, 0); ci(g, -.4, -.32, .17, '#fff', .04); ci(g, .4, -.32, .17, '#fff', .04); ci(g, -.4, -.3, .08, TR, 0); ci(g, .4, -.3, .08, TR, 0); arco(g, 0, .15, .5, .35, PI - .35); ci(g, -.1, .1, .03, TR, 0); ci(g, .1, .1, .03, TR, 0); el(g, 0, .62, .4, .14, '#bfe88a', 0, 0); }],
    ['gato', 'El gato', g => { po(g, [[-.78, -.05], [-.66, -.92], [-.12, -.5]], '#f29a3a'); po(g, [[.78, -.05], [.66, -.92], [.12, -.5]], '#f29a3a'); ci(g, 0, .12, .76, '#f29a3a'); el(g, -.3, 0, .11, .15, '#bfe84a', 0, .04); el(g, .3, 0, .11, .15, '#bfe84a', 0, .04); el(g, -.3, 0, .035, .12, TR, 0, 0); el(g, .3, 0, .035, .12, TR, 0, 0); po(g, [[-.09, .26], [.09, .26], [0, .37]], '#ff8aa0', .04); arco(g, -.12, .38, .12, 0, PI - .3, TR, .05); arco(g, .12, .38, .12, .3, PI, TR, .05); [[-1, .2], [-1, .42], [1, .2], [1, .42]].forEach(p => ln(g, [[p[0] * .3, .34], [p[0] * .92, p[1]]], TR, .03)); }],
    ['hoja', 'La hoja', g => { g.beginPath(); g.moveTo(-.72, .78); g.quadraticCurveTo(-.85, -.6, .78, -.82); g.quadraticCurveTo(.72, .72, -.72, .78); o(g, '#3aa648'); ln(g, [[-.72, .78], [.6, -.66]], '#1f6a2c', .06); [[-.3, .34, -.42, -.1], [0, .02, -.1, -.42], [-.3, .34, .15, .44], [0, .02, .42, .12], [.3, -.32, .22, -.62], [.3, -.32, .6, -.25]].forEach(p => ln(g, [[p[0], p[1]], [p[2], p[3]]], '#1f6a2c', .04)); }],
    ['aguacate', 'El aguacate', g => { aguacateP(g); o(g, '#2f6a34'); g.save(); g.translate(0, .06); g.scale(.8, .8); aguacateP(g); o(g, '#d9e27a', 0); g.restore(); ci(g, 0, .4, .27, '#8a5a2a', .05); brillo(g, -.08, .32, .07, .05, -.5); }],
    ['bombillo', 'El bombillo', g => { for (let k = 0; k < 7; k++) { const a = PI + k * PI / 6; ln(g, [[Math.cos(a) * .7, -.22 + Math.sin(a) * .7], [Math.cos(a) * .92, -.22 + Math.sin(a) * .92]], '#ffb020', .07); } re(g, -.22, .25, .44, .25, '#ffe14d'); ci(g, 0, -.22, .55, '#ffe14d'); re(g, -.19, .2, .38, .2, '#ffe14d', 0); re(g, -.22, .45, .44, .3, '#9aa0a8'); ln(g, [[-.22, .6], [.22, .6]], TR, .04); ci(g, 0, .82, .09, TR, 0); brillo(g, -.22, -.42, .1, .16, .6); }],
    ['trompo', 'El trompo', g => { re(g, -.12, -.9, .24, .32, '#a8703a'); g.beginPath(); g.moveTo(-.66, -.35); g.quadraticCurveTo(-.6, .3, 0, .86); g.quadraticCurveTo(.6, .3, .66, -.35); g.quadraticCurveTo(0, -.78, -.66, -.35); o(g, '#e5352b'); arco(g, 0, -1.1, 1.05, 1.02, PI - 1.02, '#ffd23a', .09); arco(g, 0, -1, 1.25, 1.2, PI - 1.2, '#1f7ae0', .08); ci(g, 0, .9, .07, '#9aa0a8', .04); }],
    ['arcoiris', 'El arcoíris', g => { ['#e5352b', '#ff9a1a', '#ffd23a', '#17a34f', '#1f7ae0', '#8a4ad0'].forEach((c, k) => arco(g, 0, .45, .88 - k * .1, PI, TAU, c, .11)); arco(g, 0, .45, .94, PI, TAU, TR, .04); arco(g, 0, .45, .33, PI, TAU, TR, .04); [[-.64, .5], [.64, .5]].forEach(p => { ci(g, p[0] - .14, p[1], .17, '#fff'); ci(g, p[0] + .14, p[1], .17, '#fff'); ci(g, p[0], p[1] - .1, .2, '#fff'); el(g, p[0], p[1] + .04, .24, .1, '#fff', 0, 0); }); }],
    ['olla', 'La olla', g => { ln(g, [[-.2, -.5], [-.3, -.68], [-.15, -.82]], '#a89a90', .06); ln(g, [[.2, -.5], [.1, -.68], [.25, -.82]], '#a89a90', .06); ci(g, -.82, .1, .13, '#8a4420'); ci(g, .82, .1, .13, '#8a4420'); el(g, 0, .28, .8, .62, '#a8552a'); el(g, 0, -.2, .68, .16, '#c8703a'); el(g, 0, -.2, .5, .09, '#5a2a12', 0, 0); ln(g, [[-.6, .4], [-.4, .52], [-.2, .4], [0, .52], [.2, .4], [.4, .52], [.6, .4]], '#f0d8a0', .05); }],
    ['cereza', 'La cereza', g => { ln(g, [[.12, -.82], [-.4, .15]], '#2e8b3a', .07); ln(g, [[.12, -.82], [.45, .25]], '#2e8b3a', .07); el(g, .42, -.76, .3, .13, '#3aa648', .25); ci(g, -.42, .42, .38, '#d81c2a'); ci(g, .46, .52, .36, '#d81c2a'); brillo(g, -.55, .28, .1, .07, -.6); brillo(g, .34, .4, .09, .06, -.6); }],
    ['globo', 'El globo', g => { ln(g, [[0, .58], [.1, .72], [-.08, .84], [.04, .98]], TR, .045); po(g, [[-.1, .62], [.1, .62], [0, .48]], '#c82a22'); el(g, 0, -.2, .6, .72, '#e5352b'); brillo(g, -.22, -.5, .1, .2, .5); }]
  ];
  const FIGURAS = FIG.map(f => ({ id: f[0], nom: f[1] })), IDX = {}; FIG.forEach((f, i) => { IDX[f[0]] = i; });
  const indice = f => typeof f === 'number' ? (f >= 0 && f < FIG.length ? f | 0 : -1) : (IDX[f] != null ? IDX[f] : -1);
  function dibujar(g, id, cx, cy, s) { const i = indice(id); if (i < 0) return; g.save(); g.translate(cx, cy); g.scale(s, s); FIG[i][2](g); g.restore(); }

  /* sombra suave en el piso de una figura: la despega del papel */
  function suelo(g, cx, cy, s, a) {
    g.save(); g.translate(cx, cy + s * .98); g.scale(1, .2); const gr = g.createRadialGradient(0, 0, s * .1, 0, 0, s * .95);
    gr.addColorStop(0, 'rgba(60,34,10,' + a + ')'); gr.addColorStop(1, 'rgba(60,34,10,0)'); g.fillStyle = gr; g.fillRect(-s, -s, 2 * s, 2 * s); g.restore();
  }
  const CARTONES = {
    clasico: { fondo: '#ecdfc0', celda: '#fffaf0', linea: '#8a5a2a', cab: '#b3261e', titulo: '#fff3d0', nombre: '#5a3418' },
    tricolor: { fondo: '#f5cc10', celda: '#ffffff', linea: '#0c3b93', cab: '#0c3b93', titulo: '#f5cc10', nombre: '#0c3b93', tri: true },
    neon: { fondo: '#101018', celda: '#1d1d2c', linea: '#3ff3ff', cab: '#17172a', titulo: '#ff3ad0', nombre: '#9af6ff', neon: true },
    oro: { fondo: '#d8a838', celda: '#fff8e2', linea: '#8a5c0c', cab: '#4a2c0a', titulo: '#ffe08a', nombre: '#6a4208', oro: true }
  };
  const FICHAS = ['frijol', 'maiz', 'moneda', 'gema', 'estrella'];
  const COLR = ['#e5352b', '#1f7ae0', '#17a34f'];

  OJ.Loteria3D = function (opt) {
    opt = Object.assign({ filas: 4, cols: 4, rivales: 0 }, opt);
    const filas = clamp(opt.filas | 0, 2, 6), cols = clamp(opt.cols | 0, 2, 6), NCAS = filas * cols, NRIV = clamp(opt.rivales | 0, 0, 3);
    const sk = c => { const e = OJ.prog && OJ.prog.estilo(c); return e ? (e.diseno || e.id) : null; };
    const estF = FICHAS.indexOf(opt.fichas) >= 0 ? opt.fichas : (FICHAS.indexOf(sk('loteria.fichas')) >= 0 ? sk('loteria.fichas') : 'frijol');
    const estC = CARTONES[opt.carton] ? opt.carton : (CARTONES[sk('loteria.carton')] ? sk('loteria.carton') : 'clasico'), CT = CARTONES[estC];
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.5, 80);
    const view = { scene, cam, exposure: 0.92, nombre: 'loteria', FIGURAS, filas, cols };
    const lin = h => new THREE.Color(h).convertSRGBToLinear();
    const plano = (w, h) => new THREE.PlaneGeometry(w, h).rotateX(-PI / 2);
    OJ.semilla(311); const rnd = OJ.rnd, propios = [], dummy = new THREE.Object3D(), tmp = V(0, 0, 0);

    /* ---------------- medidas ---------------- */
    const CEL = Math.min(4 / cols, 4 / filas), MG = 0.15, CAB = 0.42, GR = 0.04;
    const CW = cols * CEL + 2 * MG, CH = filas * CEL + 2 * MG + CAB, ZB = 3.45, CZ = ZB - 0.1 - CH / 2, ZA = -3.2, XB = Math.max(2.35, CW / 2 + 0.2);
    const TZ = -2.3, MX = -1.75, CX = -0.4, SM = 0.85, SC = 1.12, NH = 4, SH = 0.4, HX0 = 0.65, HDX = 0.5, HZ = NRIV ? -1.9 : -2.3, RZ = -2.72;
    const casX = i => -CW / 2 + MG + (i % cols + .5) * CEL, casZ = i => CZ - CH / 2 + MG + CAB + ((i / cols | 0) + .5) * CEL;

    /* ---------------- mesa y luz ---------------- */
    scene.background = lin(0x1c110a);
    OJ.entorno(scene, '#fff1d6', '#4a2e1a', [{ p: [-14, 30, -10], w: 18, h: 18, c: 0xfff0d0, f: 2.6 }, { p: [22, 14, 14], w: 20, h: 12, c: 0xffffff, f: 1.5 }, { p: [0, 10, -30], w: 26, h: 10, c: 0xffe2b8, f: 1.6 }]);
    const mesaT = tex(1024, 1024, (g, w, h) => {
      OJ.planks('#8a5a34', '#7c4f2c', 'rgba(40,20,8,.7)', 7)(g, w, h);
      for (let k = 0; k < 1400; k++) { g.fillStyle = rnd() < .5 ? 'rgba(40,20,6,' + (rnd() * .12).toFixed(3) + ')' : 'rgba(255,220,170,' + (rnd() * .07).toFixed(3) + ')'; g.fillRect(rnd() * w, rnd() * h, 30 + rnd() * 160, 1 + rnd() * 1.5); }
      for (let k = 0; k < 16; k++) { const x = rnd() * w, y = rnd() * h; g.strokeStyle = 'rgba(40,20,6,.3)'; g.lineWidth = 1.5; for (let r = 4; r < 22; r += 5) { g.beginPath(); g.ellipse(x, y, r * 2.2, r, 0, 0, TAU); g.stroke(); } }
      for (let k = 0; k < 120; k++) {       // vetas largas y onduladas (empatan por los lados)
        const y0 = rnd() * h, amp = 1.5 + rnd() * 7, f = 1 + (rnd() * 3 | 0), fa = rnd() * TAU, clara = k % 3 === 0;
        g.strokeStyle = clara ? 'rgba(255,214,160,' + (.05 + rnd() * .1).toFixed(3) + ')' : 'rgba(46,22,6,' + (.08 + rnd() * .2).toFixed(3) + ')'; g.lineWidth = .6 + rnd() * 2; g.beginPath();
        for (let x = 0; x <= w; x += 16) { const y = y0 + Math.sin(x / w * TAU * f + fa) * amp; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
      }
    }, 2, 2);
    /* mesa de tablas de madera real (foto): veta, juntas y desgaste */
    const mesaM = OJ.matFoto ? OJ.matFoto('wood_floor', 2.2, { roughness: 1.1, normalScale: 1.1, color: 0xf0dcc8 }) : std({ map: mesaT, roughness: .56, metalness: 0, envMapIntensity: .42 });
    mesaM.envMapIntensity = .4; if (OJ.matFoto) mesaT.dispose();
    mesh(scene, plano(16, 16), mesaM, V(0, 0, 0), false).receiveShadow = true;
    const vinT = tex(256, 256, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(18,10,6,0)'); gr.addColorStop(.5, 'rgba(18,10,6,0)'); gr.addColorStop(.85, 'rgba(18,10,6,.8)'); gr.addColorStop(1, 'rgba(18,10,6,1)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    mesh(scene, plano(16.1, 16.1), new THREE.MeshBasicMaterial({ map: vinT, transparent: true, depthWrite: false }), V(0, 0.003, 0), false).renderOrder = 1;
    scene.add(new THREE.HemisphereLight(0xfff0dc, 0x6a4a30, 0.3));
    const relleno = new THREE.DirectionalLight(0xcfe0ff, 0.22); relleno.position.set(4, 5, 6); scene.add(relleno);      // luz fría de la puerta, sin sombras
    const sol = new THREE.DirectionalLight(0xffeccc, 1.0); sol.position.set(-3, 8, -2.4); sol.target.position.set(0, 0, 0.2); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024);
    const sc = sol.shadow.camera; sc.left = -3.6; sc.right = 3.6; sc.top = 4.4; sc.bottom = -4.4; sc.near = 1; sc.far = 18; sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.01; sol.shadow.radius = 2.2;
    scene.add(sol); scene.add(sol.target);

    /* ---------------- tu cartón ---------------- */
    let miCarton = [];
    const UPX = 1024 / CW, CTW = 1024, CTH = Math.round(CH * UPX);
    function pintarCarton(g) {
      const w = CTW, h = CTH, u = UPX;
      if (CT.tri) { g.fillStyle = '#f5cc10'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c3b93'; g.fillRect(0, h * .5, w, h * .25); g.fillStyle = '#cf142b'; g.fillRect(0, h * .75, w, h * .25); }
      else if (CT.oro) { const gr = g.createLinearGradient(0, 0, w, h); ['#f6d77a', '#c8962a', '#ffe9a0', '#b8841c', '#f6d77a'].forEach((c, k) => gr.addColorStop(k / 4, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
      else { g.fillStyle = CT.fondo; g.fillRect(0, 0, w, h); }
      if (!CT.neon && !CT.oro) {         // cartón impreso: fibras, moticas del reciclado y manchas suaves de uso
        for (let k = 0; k < 6000; k++) { g.fillStyle = 'rgba(90,60,20,' + (Math.random() * .07).toFixed(3) + ')'; g.save(); g.translate(Math.random() * w, Math.random() * h); g.rotate(Math.random() * 6.3); g.fillRect(0, 0, 2 + Math.random() * 7, 1); g.restore(); }
        for (let k = 0; k < 260; k++) { g.fillStyle = k % 3 ? 'rgba(70,45,20,.22)' : 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, .6 + Math.random() * 1.4, 0, TAU); g.fill(); }
        for (let k = 0; k < 9; k++) { const x = Math.random() * w, y = Math.random() * h, r = 60 + Math.random() * 160, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(140,100,50,.07)'); gr.addColorStop(1, 'rgba(140,100,50,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
      }
      /* cabecera */
      rr(g, MG * u, MG * u * .7, w - 2 * MG * u, CAB * u * .86, 14); g.fillStyle = CT.cab; g.fill(); g.lineWidth = 4; g.strokeStyle = CT.linea; g.stroke();
      g.font = '800 ' + Math.round(CAB * u * .7) + 'px ' + FUENTE; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = CT.titulo;
      if (CT.neon) { g.shadowColor = CT.titulo; g.shadowBlur = 18; }
      g.fillText('LOTERÍA', w / 2, MG * u * .7 + CAB * u * .47); g.shadowBlur = 0;
      est(g, MG * u + 50, MG * u * .7 + CAB * u * .43, 22, 10, 5, CT.titulo, 0); est(g, w - MG * u - 50, MG * u * .7 + CAB * u * .43, 22, 10, 5, CT.titulo, 0);
      /* casillas */
      for (let i = 0; i < NCAS; i++) {
        const x = (MG + (i % cols) * CEL) * u, y = (MG + CAB + (i / cols | 0) * CEL) * u, s = CEL * u, p = 5;
        rr(g, x + p, y + p, s - 2 * p, s - 2 * p, 12); g.fillStyle = CT.celda; g.fill();
        if (CT.neon) { g.shadowColor = (i + (i / cols | 0)) % 2 ? '#ff3ad0' : '#3ff3ff'; g.shadowBlur = 12; g.strokeStyle = g.shadowColor; g.lineWidth = 3; g.stroke(); g.shadowBlur = 0; const gr = g.createRadialGradient(x + s / 2, y + s * .45, 0, x + s / 2, y + s * .45, s * .42); gr.addColorStop(0, 'rgba(235,240,255,.9)'); gr.addColorStop(.75, 'rgba(200,215,255,.75)'); gr.addColorStop(1, 'rgba(200,215,255,0)'); g.fillStyle = gr; g.fillRect(x, y, s, s); }
        else { g.strokeStyle = CT.linea; g.lineWidth = CT.oro ? 4 : 3; g.stroke(); }
        if (!CT.neon) { const vol = g.createLinearGradient(0, y, 0, y + s); vol.addColorStop(0, 'rgba(255,255,255,.5)'); vol.addColorStop(.35, 'rgba(255,255,255,0)'); vol.addColorStop(1, 'rgba(120,80,30,.1)'); rr(g, x + p, y + p, s - 2 * p, s - 2 * p, 12); g.fillStyle = vol; g.fill(); }
        const f = indice(miCarton[i]); if (f < 0) continue;
        suelo(g, x + s / 2, y + s * .44, s * .33, CT.neon ? .1 : .2);
        dibujar(g, f, x + s / 2, y + s * .44, s * .33);
        g.font = '800 ' + Math.round(s * .125) + 'px ' + FUENTE; g.fillStyle = CT.nombre; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(FIG[f][1], x + s / 2, y + s * .885);
      }
      if (!CT.neon && !CT.oro) {         // la tinta queda sobre cartón de verdad: grano y fibras encima de todo el impreso
        g.globalCompositeOperation = 'multiply'; g.fillStyle = g.createPattern(fibraCarton(), 'repeat'); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      }
    }
    const cartonT = tex(CTW, CTH, pintarCarton), cartonCv = cartonT.image;
    function repintar() { const g = cartonCv.getContext('2d'), k = cartonCv.width / CTW; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, CTW, CTH); pintarCarton(g); cartonT.needsUpdate = true; }
    const granoT = granoCarton(1024, 1024, false), granoF = granoCarton(1024, 1024, true); propios.push(granoT, granoF);
    const ladoM = std(CT.oro ? { color: 0xe8b84a, roughness: .25, metalness: 1, envMapIntensity: 1.4 } : { color: CT.neon ? 0x1a1a26 : 0x9c8462, roughness: .95, metalness: 0, bumpMap: granoT, bumpScale: .02 });
    const topM = std({ map: cartonT, bumpMap: CT.oro ? null : granoT, bumpScale: .012, roughness: CT.oro ? .45 : .85, metalness: 0, envMapIntensity: CT.oro ? .8 : .3 });
    if (CT.neon) { topM.emissive = new THREE.Color(0xffffff); topM.emissiveMap = cartonT; topM.emissiveIntensity = .35; }
    const cartonG = new THREE.Group(); cartonG.position.set(0, 0, CZ); scene.add(cartonG);
    const rect = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, PI / 2, false); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, PI / 2, PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, PI, PI * 1.5, false); return s; };
    {
      const bis = 0.011, cg = new THREE.ExtrudeGeometry(rect(CW, CH, CT.oro ? 0.035 : 0.12), { depth: GR - 2 * bis, bevelEnabled: true, bevelThickness: bis, bevelSize: bis, bevelOffset: -bis, bevelSegments: 2, curveSegments: 8 });
      const p = cg.attributes.position, uv = cg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CW + .5, p.getY(i) / CH + .5);
      cg.translate(0, 0, bis); cg.rotateX(-PI / 2);
      mesh(cartonG, cg, [topM, ladoM], V(0, 0, 0));
      const somT = tex(128, 128, (g, w) => { g.shadowColor = 'rgba(14,6,0,1)'; g.shadowBlur = 16; g.fillStyle = 'rgba(14,6,0,.9)'; rr(g, 22, 22, w - 44, w - 44, 8); g.fill(); });
      const som = mesh(cartonG, plano((CW + 0.1) * 128 / 84, (CH + 0.1) * 128 / 84), new THREE.MeshBasicMaterial({ map: somT, transparent: true, opacity: .62, depthWrite: false }), V(0.03, 0.004, 0.05), false); som.renderOrder = 2;
    }
    if (CT.oro) { const fm = std({ color: 0xf2c75a, roughness: .2, metalness: 1, envMapIntensity: 1.6 }), t = .07; [[0, -CH / 2 + t / 2, CW, t], [0, CH / 2 - t / 2, CW, t], [-CW / 2 + t / 2, 0, t, CH], [CW / 2 - t / 2, 0, t, CH]].forEach(p => mesh(cartonG, new THREE.BoxGeometry(p[2], .02, p[3]), fm, V(p[0], GR + .008, p[1]))); }

    /* brillo de las casillas: flash al marcar, rojo de error, azul de pista, dorado de línea */
    const marcoT = tex(128, 128, (g, w) => { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, 0, w, w); for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(255,255,255,' + (.9 * Math.pow(1 - k / 14, 1.6)).toFixed(3) + ')'; g.lineWidth = 2; g.strokeRect(5 + k * 2, 5 + k * 2, w - 10 - k * 4, w - 10 - k * 4); } });
    const brilloM = new THREE.MeshBasicMaterial({ map: marcoT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const brillos = new THREE.InstancedMesh(plano(CEL * .96, CEL * .96), brilloM, NCAS); brillos.frustumCulled = false; brillos.renderOrder = 3; scene.add(brillos);
    const BL = lin(0xffffff), ORO = lin(0xffc83a), ROJO = lin(0xff2a2a), CIAN = lin(0x5ad8ff), NEGRO = new THREE.Color(0, 0, 0), cTmp = new THREE.Color();
    const cas = [];
    for (let i = 0; i < NCAS; i++) { cas.push({ m: false, tok: null, fl: 0, flC: BL, modo: 0, y: 0, vy: 0 }); dummy.position.set(casX(i), GR + .004, casZ(i)); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); brillos.setMatrixAt(i, dummy.matrix); brillos.setColorAt(i, NEGRO); }

    /* ---------------- fichas ---------------- */
    const K = CEL, GEMAS = [0xe5354f, 0xffc83a, 0x2ecc71, 0x3a7bff];
    let fGeo, fMats, fEsc = [1, 1, 1], fAlto = 0;
    if (estF === 'frijol') {
      fGeo = new THREE.SphereGeometry(1, 28, 18).rotateZ(PI / 2); fEsc = [.2 * K, .098 * K, .135 * K]; fAlto = .098 * K;
      { const p = fGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setZ(i, z * (1 - .1 * x * x) + .2 * x * x - .07 + (z > 0 ? -.13 * z * (1 - x * x) : 0)); } fGeo.computeVertexNormals(); }      // curvado como un riñón, con la panza hundida
      const fT = tex(256, 128, (g, w, h) => {
        const fg = g.createLinearGradient(0, 0, w, 0); fg.addColorStop(0, '#7c1b10'); fg.addColorStop(.5, '#8f2616'); fg.addColorStop(1, '#7c1b10'); g.fillStyle = fg; g.fillRect(0, 0, w, h);
        for (let k = 0; k < 64; k++) { const x = rnd() * w, y = h * (.06 + rnd() * .88), r = 1 + rnd() * rnd() * 4.5; g.fillStyle = k % 3 ? 'rgba(226,190,150,' + (.35 + rnd() * .4).toFixed(2) + ')' : 'rgba(60,8,4,.45)'; g.beginPath(); g.ellipse(x, y, r * (1 + rnd()), r * .7, rnd() * 3, 0, TAU); g.fill(); if (x < 14) { g.beginPath(); g.ellipse(x + w, y, r * 1.5, r * .7, 0, 0, TAU); g.fill(); } }
        g.fillStyle = '#5a1208'; g.beginPath(); g.ellipse(w * .34, h * .5, 10, 15, 0, 0, TAU); g.fill(); g.fillStyle = '#f6ead2'; g.beginPath(); g.ellipse(w * .34, h * .5, 6, 11, 0, 0, TAU); g.fill();      // el ojo del fríjol
      });
      fMats = [0xffffff, 0xc9b4ac, 0xffe9dc].map(c => new THREE.MeshPhysicalMaterial({ map: fT, color: c, roughness: .4, metalness: 0, envMapIntensity: .3, clearcoat: .7, clearcoatRoughness: .2 }));      // fríjol con su piel brillante
    }
    else if (estF === 'maiz') { fGeo = new THREE.SphereGeometry(1, 22, 16); fEsc = [.14 * K, .08 * K, .18 * K]; fAlto = .08 * K; fMats = [std({ color: 0xf0b010, roughness: .42, metalness: 0, envMapIntensity: .45 }), std({ color: 0xf8c62a, roughness: .42, metalness: 0, envMapIntensity: .45 })]; }
    else if (estF === 'moneda') { fGeo = new THREE.CylinderGeometry(.22 * K, .22 * K, .045 * K, 30); fAlto = .0225 * K; const mt = tex(128, 128, (g, w) => { g.fillStyle = '#e2b040'; g.fillRect(0, 0, w, w); g.strokeStyle = '#9a6a10'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 52, 0, TAU); g.stroke(); est(g, 64, 66, 34, 15, 5, '#f8dc80', 0); }); const mm = std({ map: mt, roughness: .28, metalness: 1, envMapIntensity: 1.5 }); fMats = [mm]; }
    else if (estF === 'gema') { fGeo = new THREE.OctahedronGeometry(.22 * K, 0); fEsc = [1, .58, 1]; fAlto = .128 * K; fMats = GEMAS.map(c => { const m = std({ color: c, roughness: .25, metalness: 0, envMapIntensity: .4, flatShading: true }); m.emissive = new THREE.Color(c); m.emissiveIntensity = .1; return m; }); }
    else { const sh = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = PI / 2 + k * PI / 5, q = (k % 2 ? .115 : .26) * K; if (k) sh.lineTo(Math.cos(a) * q, Math.sin(a) * q); else sh.moveTo(Math.cos(a) * q, Math.sin(a) * q); } fGeo = new THREE.ExtrudeGeometry(sh, { depth: .055 * K, bevelEnabled: true, bevelThickness: .012 * K, bevelSize: .012 * K, bevelSegments: 2 }).rotateX(-PI / 2); fAlto = .012 * K; const m = std({ color: 0xe8a010, roughness: .45, metalness: 0, envMapIntensity: .3 }); m.emissive = new THREE.Color(0xff9a00); m.emissiveIntensity = .3; fMats = [m]; }
    propios.push(fGeo); fMats.forEach(m => propios.push(m));
    function ficha(i) { const m = mesh(scene, fGeo, fMats[i % fMats.length], V(0, 0, 0)); m.receiveShadow = false; m.scale.set(fEsc[0], fEsc[1], fEsc[2]); m.rotation.y = estF === 'moneda' ? 0 : (((i * 37) % 11) / 11 - .5) * (estF === 'estrella' ? .6 : 1.6); return m; }
    const fx = i => casX(i) + (((i * 53) % 7) / 7 - .5) * .08 * K, fz = i => casZ(i) + (((i * 29) % 5) / 5 - .5) * .06 * K - .02 * K, fy = () => GR + fAlto;
    /* fichas sueltas por la mesa */
    for (let k = 0; k < 9; k++) { const m = ficha(k + 3), l = k % 2 ? 1 : -1; m.position.set(l * (CW / 2 + .22 + rnd() * .45), fAlto, CZ - CH / 2 + .3 + rnd() * (CH - .5)); m.rotation.y = rnd() * TAU; }
    const chis = new OJ.Chispas(scene, 36, estF === 'gema' ? 0xbfe8ff : 0xffe08a, .11);

    /* ---------------- cartas: atlas de 8 × 5 ---------------- */
    const AC = 8, AF = 5, PW = 256, PH = 344;
    const atlasT = tex(AC * PW, AF * PH, g => {
      FIG.forEach((f, i) => {
        const x = (i % AC) * PW, y = (i / AC | 0) * PH;
        g.fillStyle = '#b3261e'; g.fillRect(x, y, PW, PH); rr(g, x + 9, y + 9, PW - 18, PH - 18, 16); g.fillStyle = '#fffaf0'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#e0b040'; g.stroke();
        const papel = g.createLinearGradient(0, y, 0, y + PH); papel.addColorStop(0, 'rgba(255,255,255,.55)'); papel.addColorStop(.4, 'rgba(255,255,255,0)'); papel.addColorStop(1, 'rgba(150,100,40,.1)'); rr(g, x + 9, y + 9, PW - 18, PH - 18, 16); g.fillStyle = papel; g.fill();
        g.lineWidth = 1.2; g.strokeStyle = 'rgba(179,38,30,.45)'; rr(g, x + 16, y + 16, PW - 32, PH - 32, 11); g.stroke();
        suelo(g, x + PW / 2, y + PH * .45, 88, .22);
        dibujar(g, i, x + PW / 2, y + PH * .45, 88);
        g.fillStyle = '#b3261e'; g.font = '800 34px ' + FUENTE; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x + 22, y + 38);
        g.fillStyle = '#5a3418'; g.textAlign = 'center'; let px = 34; g.font = '800 ' + px + 'px ' + FUENTE; while (g.measureText(f[1]).width > PW - 44 && px > 18) { px -= 2; g.font = '800 ' + px + 'px ' + FUENTE; } g.fillText(f[1], x + PW / 2, y + PH - 42);
      });
    });
    const dorsoT = tex(256, 344, (g, w, h) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); rr(g, 10, 10, w - 20, h - 20, 14); g.fillStyle = '#b3261e'; g.fill(); g.save(); g.clip(); g.strokeStyle = 'rgba(255,220,140,.55)'; g.lineWidth = 3; for (let k = -12; k < 24; k++) { g.beginPath(); g.moveTo(k * 26, 0); g.lineTo(k * 26 + h, h); g.stroke(); g.beginPath(); g.moveTo(k * 26, 0); g.lineTo(k * 26 - h, h); g.stroke(); } g.restore(); g.beginPath(); g.ellipse(w / 2, h / 2, 62, 80, 0, 0, TAU); g.fillStyle = '#fffaf0'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#e0b040'; g.stroke(); est(g, w / 2, h / 2 + 4, 44, 19, 5, '#f2b720', 0); });
    const caraM = std({ map: atlasT, bumpMap: granoF, bumpScale: .006, roughness: .6, metalness: 0, envMapIntensity: .4 }), dorsoM = std({ map: dorsoT, bumpMap: granoF, bumpScale: .006, roughness: .6, metalness: 0, envMapIntensity: .4 });
    /* naipe de esquinas redondas: la cara toma su pedazo del atlas y el dorso va por debajo */
    const naipeG = new THREE.ShapeGeometry(rect(1, AL, 0.075), 6), naipeUV = [];
    { const p = naipeG.attributes.position, uv = naipeG.attributes.uv; for (let i = 0; i < p.count; i++) { naipeUV.push(p.getX(i) + .5, p.getY(i) / AL + .5); uv.setXY(i, naipeUV[i * 2], naipeUV[i * 2 + 1]); } }
    const dorsoG = naipeG.clone().rotateX(PI / 2); naipeG.rotateX(-PI / 2);
    const somCT = tex(128, 172, (g, w, h) => { g.shadowColor = 'rgba(12,5,0,1)'; g.shadowBlur = 13; g.fillStyle = 'rgba(12,5,0,.85)'; rr(g, 20, 20, w - 40, h - 40, 9); g.fill(); });
    const somCG = plano(128 / 88, AL * 172 / 132), somCM = () => new THREE.MeshBasicMaterial({ map: somCT, transparent: true, opacity: .5, depthWrite: false });      // una por carta: se aclara cuando la carta sube
    propios.push(caraM, dorsoM, dorsoG, naipeG, atlasT, dorsoT, somCT, somCG);
    const libres = [], todas = [];
    function tomarCarta(idx) {
      let c = libres.pop();
      if (!c) { const g = new THREE.Group(), gF = naipeG.clone(); mesh(g, gF, caraM, V(0, .004, 0)).receiveShadow = false; mesh(g, dorsoG, dorsoM, V(0, .001, 0)).receiveShadow = false; scene.add(g); const so = mesh(scene, somCG, somCM(), V(0, .006, 0), false); so.renderOrder = 2; c = { g, gF, so, fig: -1 }; todas.push(c); }
      const uv = c.gF.attributes.uv, u0 = (idx % AC) / AC, v0 = 1 - (idx / AC | 0) / AF - 1 / AF;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + naipeUV[i * 2] / AC, v0 + naipeUV[i * 2 + 1] / AF);
      uv.needsUpdate = true;
      c.fig = idx; c.g.visible = true; c.g.rotation.set(0, 0, 0); return c;
    }
    const soltarCarta = c => { c.g.visible = false; c.so.visible = false; libres.push(c); };
    function sombrasCartas() {             // la sombra de cada carta se queda en la mesa: se corre y se abre cuando la carta sube
      for (let i = 0; i < todas.length; i++) { const c = todas[i], p = c.g.position, a = Math.max(0, p.y - .012); c.so.visible = c.g.visible; if (c.so.visible) { c.so.position.set(p.x + a * .1, .006 + i * .0004, p.z + a * .14); c.so.scale.setScalar(c.g.scale.x * (1 + a * .2)); c.so.rotation.y = c.g.rotation.y; c.so.material.opacity = .5 / (1 + a * 9); } }
    }
    /* mazo */
    let mazoN = FIG.length;
    const papelM = std({ color: 0xf2ead8, roughness: .9, metalness: 0 });
    const mazoM = mesh(scene, new THREE.BoxGeometry(SM, 1, AL * SM), [papelM, papelM, dorsoM, papelM, papelM, papelM], V(MX, 0, TZ));
    const mazoAlto = () => 0.012 + mazoN * 0.0065;
    let mazoPop = 0;
    function pintarMazo() { mazoM.visible = mazoN > 0; const h = mazoAlto(); mazoM.scale.y = h; mazoM.position.y = h / 2; }
    pintarMazo();
    view.mazo = n => { mazoN = clamp(n | 0, 0, 99); pintarMazo(); };
    /* puesto de la cantada */
    const puestoT = tex(128, 172, (g, w, h) => { rr(g, 6, 6, w - 12, h - 12, 12); g.fillStyle = 'rgba(20,10,4,.28)'; g.fill(); g.setLineDash([9, 7]); g.lineWidth = 3; g.strokeStyle = 'rgba(255,236,190,.55)'; g.stroke(); });
    mesh(scene, plano(SC * 1.08, AL * SC * 1.06), new THREE.MeshBasicMaterial({ map: puestoT, transparent: true, depthWrite: false }), V(CX, 0.005, TZ), false).renderOrder = 2;
    const halo = OJ.sprite(scene, 0xffd88a, V(CX, .3, TZ), 3.2, 0, true); let haloK = 0, cantPop = 0;
    const chisC = new OJ.Chispas(scene, 26, 0xffe6a0, .09);

    /* ---------------- animaciones ---------------- */
    const anims = []; let ocup = 0, tt = 0;
    const anim = (dur, fn, fin, espera) => { anims.push({ t: -(espera || 0), dur, fn, fin }); };
    let cant = null; const hist = [];
    function deslizar(c, x, y, z, s, dur) { const p = c.g.position, x0 = p.x, y0 = p.y, z0 = p.z, s0 = c.g.scale.x; anim(dur, u => { const e = suave(u); c.g.position.set(lerp(x0, x, e), lerp(y0, y, e) + Math.sin(u * PI) * .15, lerp(z0, z, e)); c.g.scale.setScalar(lerp(s0, s, e)); }); }
    view.cantar = function (fig, cb) {
      const idx = indice(fig); if (idx < 0) { if (cb) cb(); return false; }
      if (cant) { hist.unshift(cant); const viejo = hist.length > NH ? hist.pop() : null; hist.forEach((c, k) => deslizar(c, HX0 + k * HDX, .008 + k * .001, HZ, SH, .4)); if (viejo) anim(.25, u => viejo.g.scale.setScalar(SH * (1 - u) + .001), () => soltarCarta(viejo)); }
      const c = tomarCarta(idx), y0 = mazoAlto() + .01; cant = c; mazoN = Math.max(0, mazoN - 1); pintarMazo();
      c.g.position.set(MX, y0, TZ); c.g.rotation.z = PI; c.g.scale.setScalar(SM); ocup++; snd('ficha'); mazoPop = 1; cantPop = 0;
      anim(.55, u => { const e = suave(u), b = Math.sin(u * PI); c.g.position.set(lerp(MX, CX, e), lerp(y0, .012, e) + b * .95, TZ - b * .12); c.g.rotation.z = PI * (1 - suave(clamp(u * 1.35, 0, 1))); c.g.rotation.y = -b * .22; c.g.rotation.x = -Math.sin(u * TAU) * .12; c.g.scale.setScalar(lerp(SM, SC, e) * (1 + .12 * b)); },
        () => { ocup--; haloK = 1; c.g.rotation.set(0, 0, 0); cantPop = 1; chisC.explotar(tmp.set(CX, .08, TZ), V(0, .9, 0), .5, 1.7, .55); snd('toque'); if (cb) cb(); });
      return true;
    };

    /* ---------------- marcar ---------------- */
    function quitarFicha(i) { const c = cas[i]; if (c.tok) { scene.remove(c.tok); c.tok = null; } c.m = false; c.y = c.vy = 0; }
    function ponerFicha(i) { const c = cas[i]; if (!c.tok) c.tok = ficha(i); c.m = true; c.y = c.vy = 0; c.tok.position.set(fx(i), fy(), fz(i)); }
    view.marcar = function (i, cb) {
      i |= 0; const c = cas[i]; if (!c || c.m) { if (cb) cb(); return false; }
      ponerFicha(i); if (c.modo === 3) c.modo = 0;
      const t = c.tok, x1 = fx(i), z1 = fz(i), y1 = fy(), x0 = x1 + .25, z0 = z1 + 1.5, y0 = 2.4, r0 = t.rotation.y; ocup++; t.position.set(x0, y0, z0);
      anim(.3, u => { const e = u * u; t.position.set(lerp(x0, x1, u), lerp(y0, y1, e), lerp(z0, z1, u)); t.rotation.y = r0 + (1 - u) * 3; if (estF !== 'moneda') t.rotation.x = (1 - u) * 1.2; },
        () => { ocup--; t.rotation.x = 0; c.vy = 1.1; c.y = 0.0001; c.fl = 1; c.flC = estF === 'estrella' ? ORO : BL; snd('ficha'); OJ.vib(8);
          if (estF === 'estrella' || estF === 'gema') chis.explotar(tmp.set(x1, y1 + .05, z1), V(0, 1.4, 0), .4, 1.5, .7);
          if (cb) cb(); });
      return true;
    };
    view.desmarcar = function (i) { const c = cas[i | 0]; if (!c || !c.m) return false; quitarFicha(i | 0); return true; };
    view.marcas = function (l) { for (let i = 0; i < NCAS; i++) { if (l && l[i]) ponerFicha(i); else quitarFicha(i); } };
    view.marcadas = () => cas.map(c => c.m);
    view.error = function (i) { const c = cas[i | 0]; if (!c) return; c.fl = 1.6; c.flC = ROJO; snd('falla'); OJ.vib(20); const x0 = cartonG.position.x; anim(.3, u => { cartonG.position.x = x0 + Math.sin(u * PI * 5) * .03 * (1 - u); }, () => { cartonG.position.x = 0; }); };
    view.pista = function (i) { if (i == null || i < 0) { cas.forEach(c => { if (c.modo === 3) c.modo = 0; }); return; } const c = cas[i | 0]; if (c) c.modo = 3; };
    view.resaltar = function (ids) {
      cas.forEach(c => { if (c.modo === 2) c.modo = 0; }); if (!ids || !ids.length) return;
      ids.forEach((i, k) => { const c = cas[i | 0]; if (!c) return; c.modo = 2; anim(.01, () => {}, () => { if (c.tok) { c.vy = 2.2; c.y = 0.0001; } c.fl = 1.2; c.flC = ORO; snd('toque'); }, k * .09); });
    };
    view.carton = function (lista) {
      if (!lista) { const b = FIG.map((f, i) => i); for (let i = b.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0, t = b[i]; b[i] = b[j]; b[j] = t; } lista = b.slice(0, NCAS).map(i => FIG[i][0]); }
      miCarton = lista.slice(0, NCAS); repintar(); view.marcas(null); cas.forEach(c => { c.modo = 0; c.fl = 0; }); return miCarton.slice();
    };

    /* ---------------- rivales ---------------- */
    const riv = [], RS = 0.54;
    const ordenR = []; for (let i = 0; i < NCAS; i++) ordenR.push((i * 7 + 3) % NCAS); if (new Set(ordenR).size !== NCAS) for (let i = 0; i < NCAS; i++) ordenR[i] = i;
    function pintarRival(r) {
      const g = r.cv.getContext('2d'), w = 128; g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = r.color; g.fillRect(0, 0, w, w); rr(g, 10, 10, w - 20, w - 20, 7); g.fillStyle = '#fff6e0'; g.fill();
      const s = (w - 24) / Math.max(cols, filas), ox = (w - s * cols) / 2, oy = (w - s * filas) / 2;
      for (let i = 0; i < NCAS; i++) { const x = ox + (i % cols) * s, y = oy + (i / cols | 0) * s; g.strokeStyle = 'rgba(120,80,40,.5)'; g.lineWidth = 1.5; g.strokeRect(x + 1, y + 1, s - 2, s - 2); if (r.m[i]) { g.fillStyle = r.color; g.beginPath(); g.arc(x + s / 2, y + s / 2, s * .34, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x + s * .4, y + s * .4, s * .1, 0, TAU); g.fill(); } }
      r.t.needsUpdate = true;
    }
    for (let j = 0; j < NRIV; j++) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = OJ.aniso || 4;
      const x = NRIV === 1 ? 1.4 : NRIV === 2 ? 1.05 + j * .7 : .78 + j * .62;
      const m = mesh(scene, new THREE.BoxGeometry(RS, .025, RS), [papelM, papelM, std({ map: t, roughness: .8, metalness: 0, envMapIntensity: .3 }), papelM, papelM, papelM], V(x, .0125, RZ));
      const r = { cv, t, me: m, color: COLR[j], pop: 0 }; r.m = new Array(NCAS).fill(false); riv.push(r); pintarRival(r);
    }
    view.rival = function (j, marcas) { const r = riv[j]; if (!r) return; if (typeof marcas === 'number') { r.m.fill(false); for (let k = 0; k < Math.min(marcas, NCAS); k++) r.m[ordenR[k]] = true; } else for (let i = 0; i < NCAS; i++) r.m[i] = !!(marcas && marcas[i]); pintarRival(r); };
    view.marcarRival = function (j, i) { const r = riv[j]; if (!r) return false; if (i == null) i = ordenR.find(k => !r.m[k]); if (i == null || i < 0 || i >= NCAS || r.m[i]) return false; r.m[i] = true; r.pop = 1; pintarRival(r); return true; };

    /* ---------------- papelitos ---------------- */
    const NC = 110, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.065), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), NC), cP = [];
    for (let i = 0; i < NC; i++) { cP.push({ on: 0, p: V(0, 0, 0), v: V(0, 0, 0), e: new THREE.Euler(), w: V(0, 0, 0), t: 0 }); dummy.scale.setScalar(0); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix); conf.setColorAt(i, BL); }
    conf.frustumCulled = false; conf.visible = false; conf.renderOrder = 7; scene.add(conf);
    const CCOL = [lin(0xffd23a), lin(0xe5352b), lin(0x1f7ae0), lin(0x17a34f), lin(0xff5ad2), BL];
    view.celebrar = function () {
      for (let k = 0; k < NC; k++) { const c = cP[k], a = Math.random() * TAU, v = .6 + Math.random() * 2.6; conf.setColorAt(k, CCOL[k % CCOL.length]); c.on = 1; c.p.set((Math.random() - .5) * 1.5, .3, CZ + (Math.random() - .5) * 1.5); c.v.set(Math.cos(a) * v, 3 + Math.random() * 3.5, Math.sin(a) * v); c.e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); c.w.set((Math.random() - .5) * 14, (Math.random() - .5) * 14, (Math.random() - .5) * 14); c.t = 3.4 + Math.random() * 1.2; }
      conf.instanceColor.needsUpdate = true; conf.visible = true;
      cas.forEach((c, i) => { if (c.tok) anim(.01, () => {}, () => { c.vy = 1.6 + Math.random() * 1.2; c.y = 0.0001; }, (i % cols) * .05 + (i / cols | 0) * .05); });
      snd('punto'); OJ.vib(30);
    };
    view.reiniciar = function () {
      anims.length = 0; ocup = 0; view.marcas(null); cas.forEach(c => { c.modo = 0; c.fl = 0; }); cartonG.position.x = 0;
      if (cant) { soltarCarta(cant); cant = null; } hist.forEach(soltarCarta); hist.length = 0; todas.forEach(c => { if (c.g.visible) soltarCarta(c); });
      mazoN = FIG.length; pintarMazo(); riv.forEach(r => { r.m.fill(false); pintarRival(r); }); haloK = 0; mazoPop = cantPop = 0; mazoM.rotation.y = 0;
    };
    view.ocupado = () => ocup > 0;

    /* ---------------- toques y pantalla ---------------- */
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), piso = new THREE.Plane(V(0, 1, 0), -GR);
    view.casillaEn = function (x, y) {
      cam.updateMatrixWorld(); ndc.set(x / OJ.W * 2 - 1, -(y / OJ.H * 2 - 1)); ray.setFromCamera(ndc, cam);
      const p = ray.ray.intersectPlane(piso, tmp); if (!p) return -1;
      const c = Math.floor((p.x + CW / 2 - MG) / CEL), f = Math.floor((p.z - (CZ - CH / 2 + MG + CAB)) / CEL);
      return c >= 0 && c < cols && f >= 0 && f < filas ? f * cols + c : -1;
    };
    const aPantalla = (x, y, z) => { cam.updateMatrixWorld(); tmp.set(x, y, z).project(cam); return { x: (tmp.x + 1) / 2 * OJ.W, y: (1 - tmp.y) / 2 * OJ.H }; };
    view.casillaPantalla = i => aPantalla(casX(i), GR, casZ(i));
    view.asiento = j => riv[j] ? aPantalla(riv[j].me.position.x, 0, RZ) : null;
    view.cantadaPantalla = () => aPantalla(CX, 0, TZ);

    /* ---------------- cámara: casi desde arriba, todo dentro de la franja libre de botones ---------------- */
    const EL = 1.3, SE = Math.sin(EL), CE = Math.cos(EL), BANDA = [0.19, 0.83];
    let fitW = 0, fitH = 0;
    function encuadrar() {
      fitW = OJ.W; fitH = OJ.H; const asp = fitW / fitH, th = Math.tan(cam.fov * PI / 360), hiMax = 1 - 2 * BANDA[0], loMin = 1 - 2 * BANDA[1], r = [0, 0, 0];
      const P = [[-XB, 0, ZA], [XB, 0, ZA], [-XB, 0, ZB], [XB, 0, ZB], [0, .35, ZA], [XB, .1, 0]];
      const medir = (dist, tz) => { r[0] = 0; r[1] = 9; r[2] = -9; P.forEach(p => { const dy = p[1] - SE * dist, dz = p[2] - tz - CE * dist, zc = -(dy * SE + dz * CE), ny = (dy * CE - dz * SE) / (zc * th); r[0] = Math.max(r[0], Math.abs(p[0]) / (zc * th * asp)); r[1] = Math.min(r[1], ny); r[2] = Math.max(r[2], ny); }); };
      const centrar = dist => { let a = -8, b = 8, tz = 0; for (let k = 0; k < 26; k++) { tz = (a + b) / 2; medir(dist, tz); if ((r[1] + r[2]) / 2 < (hiMax + loMin) / 2) a = tz; else b = tz; } return tz; };
      let lo = 3, hi = 60;
      for (let n = 0; n < 28; n++) { const dist = (lo + hi) / 2; centrar(dist); if (r[0] <= 0.985 && r[2] - r[1] <= hiMax - loMin) hi = dist; else lo = dist; }
      const tz = centrar(hi); cam.position.set(0, SE * hi, tz + CE * hi); cam.lookAt(0, 0, tz);
    }
    view.resize = () => { encuadrar(); };

    /* ---------------- bucle ---------------- */
    view.update = function (dt) {
      tt += dt;
      if (OJ.W !== fitW || OJ.H !== fitH) encuadrar();
      if (anims.length) {
        const fin = [];
        for (let i = 0; i < anims.length; i++) { const a = anims[i]; a.t += dt; if (a.t < 0) continue; const u = Math.min(1, a.t / a.dur); a.fn(u); if (u >= 1) { anims.splice(i--, 1); if (a.fin) fin.push(a.fin); } }
        fin.forEach(f => f());
      }
      /* fichas que brincan y brillo de las casillas */
      for (let i = 0; i < NCAS; i++) {
        const c = cas[i];
        if (c.tok && (c.y > 0 || c.vy !== 0)) { c.vy -= 12 * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; c.vy = Math.abs(c.vy) > 0.9 ? -c.vy * 0.3 : 0; if (c.vy) c.y = 0.0001; } c.tok.position.y = fy() + c.y; }
        if (c.fl > 0) c.fl = Math.max(0, c.fl - dt * 2.4);
        let k = Math.min(1, c.fl); cTmp.copy(c.flC);
        if (c.modo === 2) { const p = .55 + .4 * Math.sin(tt * 7 - i * .5); if (p > k) { k = p; cTmp.copy(ORO); } }
        else if (c.modo === 3) { const p = .45 + .45 * Math.sin(tt * 5); if (p > k) { k = p; cTmp.copy(CIAN); } }
        brillos.setColorAt(i, cTmp.multiplyScalar(k));
      }
      brillos.instanceColor.needsUpdate = true;
      if (estF === 'estrella') fMats[0].emissiveIntensity = .3 + .14 * Math.sin(tt * 4);
      chis.update(dt); chisC.update(dt); sombrasCartas();
      if (mazoPop > 0) { mazoPop = Math.max(0, mazoPop - dt * 4); const b = Math.sin(mazoPop * PI), h = mazoAlto(); mazoM.position.y = h / 2 + b * .05; mazoM.rotation.y = b * .05; }
      if (cantPop > 0 && cant) { cantPop = Math.max(0, cantPop - dt * 5); cant.g.scale.setScalar(SC * (1 + .05 * Math.sin(cantPop * PI))); }
      /* halo de la carta recién cantada */
      if (haloK > 0) haloK = Math.max(0, haloK - dt * 1.6); halo.material.opacity = haloK * .2; halo.visible = haloK > 0;
      riv.forEach(r => { if (r.pop > 0) { r.pop = Math.max(0, r.pop - dt * 3.2); const s = 1 + .3 * Math.sin(r.pop * PI); r.me.scale.set(s, 1, s); r.me.position.y = .0125 + .25 * Math.sin(r.pop * PI); } });
      if (conf.visible) {
        let vivos = 0;
        for (let i = 0; i < NC; i++) {
          const c = cP[i]; if (!c.on) continue; vivos++; c.t -= dt;
          if (c.on === 1) { c.v.y = Math.max(c.v.y - 6 * dt, -1.1); const fr = Math.exp(-dt * 1.5); c.v.x *= fr; c.v.z *= fr; c.p.addScaledVector(c.v, dt); c.e.x += c.w.x * dt; c.e.y += c.w.y * dt; c.e.z += c.w.z * dt; if (c.v.y < 0 && c.p.y <= 0.07) { c.p.y = 0.07 + i * 0.0002; c.on = 2; c.e.set(-PI / 2, 0, c.e.z); } }
          let s = c.t < 0.5 ? Math.max(0, c.t / 0.5) : 1; if (c.t <= 0) { c.on = 0; s = 0; }
          dummy.position.copy(c.p); dummy.rotation.copy(c.e); dummy.scale.setScalar(s); dummy.updateMatrix(); conf.setMatrixAt(i, dummy.matrix);
        }
        conf.instanceMatrix.needsUpdate = true; if (!vivos) conf.visible = false;
      }
    };

    view.dispose = function () { riv.forEach(r => r.t.dispose()); propios.forEach(p => p.dispose()); if (sol.shadow.map) sol.shadow.map.dispose(); conf.dispose(); brillos.dispose(); OJ.liberar(scene); };

    view.muestra = function () {
      view.reiniciar(); const l = view.carton(); view.marcas(l.map((f, i) => i % 3 === 0));
      riv.forEach((r, j) => view.rival(j, 3 + j * 2));
      return l;
    };
    view.carton(opt.figuras || null);
    return view;
  };
  OJ.Loteria3D.FIGURAS = FIGURAS;
  OJ.Loteria3D.dibujar = dibujar;
  OJ.Loteria3D.CARTONES = Object.keys(CARTONES);
  OJ.Loteria3D.FICHAS = FICHAS;
})();
