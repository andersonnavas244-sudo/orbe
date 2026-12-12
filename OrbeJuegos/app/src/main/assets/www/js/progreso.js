/*
 * Juegos de Colombia — progreso del jugador: monedas, nivel y experiencia, misiones diarias, racha de días, ruleta de la suerte,
 * logros e insignias y tienda de estilos. Todo se guarda en el celular (sin cuenta y sin internet).
 *
 *   OJ.prog.evento('bolirana.rana')        cuenta una jugada (misiones y logros)
 *   OJ.prog.partida(juego, gano)           al terminar una partida: da monedas y experiencia → { monedas, xp }
 *   OJ.prog.estilo('billar.bolas')         el estilo que el jugador tiene puesto ({ id, nom, ...datos })
 *   OJ.prog.abrirMisiones() / abrirTienda() / abrirRuleta() / diario()
 *
 * Monedas: partidas (15 a 40), misiones (60 a 150), logros (50 a 800), premio diario por racha (20 por día, hasta 140),
 * ruleta (25 a 500), subir de nivel (50 × nivel) y anuncios con premio que pide el jugador (+100, hasta 8 al día).
 * Cada estilo se desbloquea con monedas o viendo videos con premio (5 los comunes y raros, 10 los épicos; los legendarios
 * solo con monedas). Con Premium no hay anuncio: el premio se da igual.
 * Rarezas por precio: común 200–600 · raro 800–1.500 · épico 3.000–8.000 · legendario 20.000–60.000.
 * Todos los diseños de la tienda son propios: sin escudos, marcas, uniformes ni personajes reales.
 */
(function () {
  'use strict';
  const { store, el } = OJ;
  const N = OJ.N;
  const fecha = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const HOY = () => fecha(new Date()), AYER = () => fecha(new Date(Date.now() - 864e5));
  const P = Object.assign({ v: 2, monedas: 200, xp: 0, dia: '', racha: 0, mis: [], cont: {}, logros: [], tiene: [], usa: {}, vid: {}, ads: 0, ruletaDia: '', ruletaExtra: 0, nuevo: true },
    store.get('prog', {}));
  P.vid = P.vid || {}; P.xp = P.xp || 0;
  const guardar = () => store.set('prog', P);
  const miles = n => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const ADS_DIA = 8, AD_PREMIO = 100, VIDEOS_ITEM = 5, VIDEOS_EPICO = 10, RULETA_EXTRA = 3;

  /* ---------------- misiones (cada día salen 3 de juegos distintos) ---------------- */
  const MIS = [
    { id: 'tejo-mecha', ev: 'tejo.mecha', meta: 3, txt: 'Revienta 3 mechas en el tejo', premio: 80, j: 'tejo' },
    { id: 'tejo-monona', ev: 'tejo.monona', meta: 1, txt: 'Haz una moñona en el tejo', premio: 150, j: 'tejo' },
    { id: 'tejo-emboc', ev: 'tejo.embocinada', meta: 2, txt: 'Haz 2 embocinadas', premio: 100, j: 'tejo' },
    { id: 'tejo-gana', ev: 'tejo.gana', meta: 1, txt: 'Gana una partida de tejo', premio: 120, j: 'tejo' },
    { id: 'bol-rana', ev: 'bolirana.rana', meta: 3, txt: 'Emboca 3 bolas en la rana', premio: 100, j: 'bolirana' },
    { id: 'bol-molino', ev: 'bolirana.molino', meta: 2, txt: 'Mete 2 bolas en el molino', premio: 80, j: 'bolirana' },
    { id: 'bol-puntos', ev: 'bolirana.puntos', meta: 400, txt: 'Haz 400 puntos en la bolirana', premio: 90, j: 'bolirana' },
    { id: 'bol-perfecto', ev: 'bolirana.perfecto', meta: 1, txt: 'Haz un turno perfecto en la bolirana', premio: 150, j: 'bolirana' },
    { id: 'bil-mete', ev: 'billar.mete', meta: 5, txt: 'Mete 5 bolas en el pool', premio: 80, j: 'billar' },
    { id: 'bil-caram', ev: 'billar.carambola', meta: 3, txt: 'Haz 3 carambolas', premio: 100, j: 'billar' },
    { id: 'bil-gana', ev: 'billar.gana', meta: 1, txt: 'Gana una partida de billar', premio: 120, j: 'billar' },
    { id: 'par-come', ev: 'parques.come', meta: 3, txt: 'Cómete 3 fichas en el parqués', premio: 100, j: 'parques' },
    { id: 'par-cielo', ev: 'parques.cielo', meta: 2, txt: 'Lleva 2 fichas al cielo', premio: 80, j: 'parques' },
    { id: 'par-gana', ev: 'parques.gana', meta: 1, txt: 'Gana una partida de parqués', premio: 150, j: 'parques' },
    { id: 'dom-domino', ev: 'domino.domino', meta: 2, txt: 'Cierra 2 manos con ¡dominó!', premio: 100, j: 'domino' },
    { id: 'dom-gana', ev: 'domino.gana', meta: 1, txt: 'Gana una partida de dominó', premio: 120, j: 'domino' },
    { id: 'bolo-palos', ev: 'bolo.palos', meta: 6, txt: 'Tumba 6 palos en el bolo criollo', premio: 90, j: 'bolo' },
    { id: 'bolo-tres', ev: 'bolo.tres', meta: 1, txt: 'Tumba los tres palos de un solo tiro', premio: 130, j: 'bolo' },
    { id: 'bolo-gana', ev: 'bolo.gana', meta: 1, txt: 'Gana un chico de bolo criollo', premio: 120, j: 'bolo' },
    { id: 'bolo-camuro', ev: 'bolo.camuro', meta: 1, txt: 'Gánate el camuro en el bolo criollo', premio: 150, j: 'bolo' },
    /* juegos nuevos: los eventos los mandan rana.js, coca.js, canicas.js, cartas.js y loteria.js (y «juego.gana» lo manda partida()) */
    { id: 'rana-boca', ev: 'rana.boca', meta: 2, txt: 'Mete 2 argollas en la boca de la rana', premio: 130, j: 'rana' },
    { id: 'rana-molino', ev: 'rana.molino', meta: 2, txt: 'Mete 2 argollas por el molino', premio: 90, j: 'rana' },
    { id: 'rana-gana', ev: 'rana.gana', meta: 1, txt: 'Gana una partida de rana', premio: 120, j: 'rana' },
    { id: 'coca-ensarta', ev: 'coca.ensarta', meta: 5, txt: 'Ensarta la coca 5 veces', premio: 90, j: 'coca' },
    { id: 'coca-maroma', ev: 'coca.maroma', meta: 1, txt: 'Ensarta la coca con una maroma', premio: 140, j: 'coca' },
    { id: 'can-saca', ev: 'canicas.saca', meta: 4, txt: 'Saca 4 canicas del círculo', premio: 90, j: 'canicas' },
    { id: 'can-gana', ev: 'canicas.gana', meta: 1, txt: 'Gana una partida de canicas', premio: 120, j: 'canicas' },
    { id: 'car-gana', ev: 'cartas.gana', meta: 1, txt: 'Gana una partida de cartas', premio: 120, j: 'cartas' },
    { id: 'car-cierra', ev: 'cartas.cierra', meta: 2, txt: 'Cierra 2 rondas de chinchón', premio: 100, j: 'cartas' },
    { id: 'car-21', ev: 'cartas.veintiuna', meta: 2, txt: 'Saca 21 dos veces en la veintiuna', premio: 100, j: 'cartas' },
    { id: 'lot-marca', ev: 'loteria.marca', meta: 20, txt: 'Marca 20 figuras en la lotería', premio: 80, j: 'loteria' },
    { id: 'lot-canta', ev: 'loteria.canta', meta: 1, txt: 'Canta ¡Lotería! y gana', premio: 130, j: 'loteria' },
    { id: 'jugar-3', ev: 'partidas', meta: 3, txt: 'Juega 3 partidas de lo que quieras', premio: 60, j: 'todos' },
  ];
  /* ---------------- logros (insignias para siempre) ---------------- */
  const LOG = [
    { id: 'mecha1', ev: 'tejo.mecha', meta: 1, nom: 'Primera mecha', ico: '💥', premio: 50 },
    { id: 'mecha50', ev: 'tejo.mecha', meta: 50, nom: 'Rey de la mecha', ico: '🎯', premio: 300 },
    { id: 'monona10', ev: 'tejo.monona', meta: 10, nom: 'Moñonero', ico: '🔥', premio: 300 },
    { id: 'rana1', ev: 'bolirana.rana', meta: 1, nom: 'Primera rana', ico: '🐸', premio: 50 },
    { id: 'rana50', ev: 'bolirana.rana', meta: 50, nom: 'Domador de ranas', ico: '👑', premio: 300 },
    { id: 'perfecto', ev: 'bolirana.perfecto', meta: 1, nom: 'Turno perfecto', ico: '✨', premio: 150 },
    { id: 'palo1', ev: 'bolo.palos', meta: 1, nom: 'Primer palo', ico: '🎳', premio: 50 },
    { id: 'tres20', ev: 'bolo.tres', meta: 20, nom: 'Rey del bolo', ico: '🪵', premio: 300 },
    { id: 'camuro1', ev: 'bolo.camuro', meta: 1, nom: 'Me gané el camuro', ico: '🐏', premio: 250 },
    { id: 'camuro10', ev: 'bolo.camuro', meta: 10, nom: 'Finca de camuros', ico: '🐑', premio: 600 },
    { id: 'mete50', ev: 'billar.mete', meta: 50, nom: 'Taco fino', ico: '🎱', premio: 200 },
    { id: 'caram20', ev: 'billar.carambola', meta: 20, nom: 'Maestro de carambola', ico: '🎳', premio: 250 },
    { id: 'come25', ev: 'parques.come', meta: 25, nom: 'Come fichas', ico: '😋', premio: 200 },
    { id: 'cielo40', ev: 'parques.cielo', meta: 40, nom: 'Camino al cielo', ico: '☁️', premio: 200 },
    { id: 'domino20', ev: 'domino.domino', meta: 20, nom: 'Duro del dominó', ico: '🁫', premio: 200 },
    { id: 'boca1', ev: 'rana.boca', meta: 1, nom: 'En la boca', ico: '⭕', premio: 80 },
    { id: 'boca25', ev: 'rana.boca', meta: 25, nom: 'Rey de la rana', ico: '👑', premio: 300 },
    { id: 'ensarta50', ev: 'coca.ensarta', meta: 50, nom: 'Mano de coca', ico: '🪀', premio: 250 },
    { id: 'maroma10', ev: 'coca.maroma', meta: 10, nom: 'Maromero', ico: '🤸', premio: 300 },
    { id: 'saca30', ev: 'canicas.saca', meta: 30, nom: 'Tingazo fino', ico: '🔮', premio: 250 },
    { id: 'chinchon1', ev: 'cartas.chinchon', meta: 1, nom: '¡Chinchón!', ico: '🃏', premio: 400 },
    { id: 'cartas10', ev: 'cartas.gana', meta: 10, nom: 'As de la baraja', ico: '🂡', premio: 250 },
    { id: 'loteria5', ev: 'loteria.canta', meta: 5, nom: 'Cantor de lotería', ico: '🎟️', premio: 250 },
    { id: 'gana10', ev: 'ganadas', meta: 10, nom: 'Ganador', ico: '🏆', premio: 200 },
    { id: 'gana100', ev: 'ganadas', meta: 100, nom: 'Leyenda de la tienda', ico: '🌟', premio: 800 },
    { id: 'racha7', ev: 'racha', meta: 7, nom: 'Una semana seguida', ico: '📅', premio: 300 },
    { id: 'items10', ev: 'items', meta: 10, nom: 'Coleccionista', ico: '🛍️', premio: 400 },
    { id: 'items30', ev: 'items', meta: 30, nom: 'Gran coleccionista', ico: '💎', premio: 1000 },
    { id: 'nivel10', ev: 'nivel', meta: 10, nom: 'Nivel 10', ico: '⭐', premio: 500 },
    { id: 'ruleta10', ev: 'ruleta', meta: 10, nom: 'Suertudo', ico: '🎡', premio: 200 },
  ];
  /* ---------------- niveles: la experiencia sube jugando, con misiones y con logros ---------------- */
  const TITULOS = [[1, 'Novato'], [3, 'Aprendiz'], [5, 'Parcero'], [8, "Bueno pa' esto"], [12, 'Duro'], [16, 'Crack'], [20, 'Maestro'], [30, 'Leyenda']];
  function nivel(xp) { let n = 1, need = 100; while (xp >= need) { xp -= need; n++; need = 100 + 40 * (n - 1); } return { n, xp, need }; }
  const titulo = n => TITULOS.filter(t => n >= t[0]).pop()[1];

  /* ---------------- tienda: todo es diseño propio ----------------
   * Rareza según el precio: común 200–600 · raro 800–1.500 · épico 3.000–8.000 · legendario 20.000–60.000 (solo con monedas).
   * «compat»: lo que ve hoy el juego mientras su archivo aprende a dibujar el diseño nuevo. OJ.prog.estilo() lo mezcla encima y
   * deja el diseño de verdad en «diseno» (el id) y «dibujo» (el patrón nuevo), para que cada juego lo use cuando lo tenga listo. */
  const hex = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c;
  const mix = (a, b, k) => { const x = parseInt(hex(a).slice(1), 16), y = parseInt(hex(b).slice(1), 16), m = s => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
    return '#' + ((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1); };
  const bola = (a, b, c) => `radial-gradient(circle at 34% 30%, #fff 0 5%, ${a} 9% 42%, ${b} 72%, ${c} 100%)`;
  const bolaDe = c => bola(mix(c, '#ffffff', .45), hex(c), mix(c, '#000000', .7));
  const lisa = (a, b) => `linear-gradient(135deg,${a},${b})`;
  const lisaDe = c => lisa(mix(c, '#ffffff', .14), mix(c, '#000000', .32));
  const tacoCss = t => `linear-gradient(90deg,${t.arce} 0 55%,${t.puntas} 55% 62%,${t.virola} 62% 65%,${t.culata} 65%)`;
  const taco = (arce, culata, puntas, agarre, virola) => ({ arce, culata, puntas, agarre, virola });
  const RANA = '🐸';
  const CAT = [
    { id: 'billar.bolas', juego: 'billar', nom: 'Bolas de billar', items: [
      { id: 'clasicas', nom: 'Clásicas', precio: 0, css: bola('#f2c21a', '#b48a08', '#4a3800') },
      { id: 'pastel', nom: 'Pastel', precio: 350, d: 'Colores suaves de helado', compat: { id: 'cristal' }, css: 'radial-gradient(circle at 34% 30%,#fff 0 6%,#ffd6e8 16%,#c8b8ff 52%,#8ad0e8)' },
      { id: 'marmol', nom: 'Mármol', precio: 600, d: 'Piedra pulida con vetas', css: 'radial-gradient(circle at 34% 30%,#fff 0 6%,#e9e6e0 20%,#9a948a 70%,#4a463e)' },
      { id: 'perla', nom: 'Perla', precio: 800, d: 'Nácar que cambia de color con la luz', compat: { id: 'marmol' }, css: 'radial-gradient(circle at 34% 30%,#fff 0 8%,#f6eef4 22%,#d8c8dc 60%,#8a7a90)' },
      { id: 'carnaval', nom: 'Carnaval', precio: 1000, d: 'Confeti y serpentinas de colores', css: 'radial-gradient(circle at 30% 30%,#fff 0 4%,transparent 5%),conic-gradient(#ff4a5a,#ffe14d,#4ade80,#38bdf8,#a78bfa,#ff4a5a)' },
      { id: 'hielo', nom: 'Hielo', precio: 1100, d: 'Escarcha azul con burbujas atrapadas', compat: { id: 'cristal' }, css: 'radial-gradient(circle at 34% 30%,#fff 0 8%,#d8f6ff 18%,#7ad0f0 50%,#1a6a9a)' },
      { id: 'galaxia', nom: 'Galaxia', precio: 1200, d: 'Nebulosas y estrellas; la blanca es una luna con cráteres', css: 'radial-gradient(circle at 34% 30%, #fff 0 4%, #c58cff 6%, #6a3df0 22%, #1b0d55 55%, #05030f 100%)' },
      { id: 'lava', nom: 'Lava', precio: 1500, d: 'Roca volcánica con grietas que brillan', css: 'radial-gradient(circle at 42% 38%, #ffd27a 0 8%, #ff6a1a 16%, #7a1205 38%, #1a0604 70%, #050202 100%)' },
      { id: 'cristal', nom: 'Cristal', precio: 3000, d: 'Transparentes, con reflejos', css: 'radial-gradient(circle at 34% 30%, rgba(255,255,255,.95) 0 7%, rgba(150,230,255,.6) 14% 50%, rgba(40,110,190,.85) 100%)' },
      { id: 'neon', nom: 'Neón', precio: 3500, d: 'Negras con anillos de luz', css: 'radial-gradient(circle, #0c0c14 0 36%, #3ff3ff 38% 44%, #ff3ad0 46% 52%, #0c0c14 54%)' },
      { id: 'esmeralda', nom: 'Esmeralda', precio: 4000, d: 'Talladas en esmeralda verde profundo', compat: { id: 'cristal' }, css: 'radial-gradient(circle at 34% 30%,rgba(255,255,255,.95) 0 7%,#7af0b0 16%,#0a9a5a 50%,#03401f)' },
      { id: 'aurora', nom: 'Aurora', precio: 4500, d: 'Cortinas de luz verde y morada en el cielo de noche', compat: { id: 'galaxia' }, css: 'radial-gradient(circle at 34% 30%,#fff 0 4%,transparent 6%),linear-gradient(160deg,#0a1a3a 0 20%,#1aff9a 40%,#3a7aff 60%,#c050ff 80%,#0a0a2a)' },
      { id: 'oro', nom: 'Oro y obsidiana', precio: 5000, d: 'Vetas de oro sobre piedra oscura', css: 'radial-gradient(circle at 34% 30%, #fff6d0 0 6%, #f0c75a 12%, #a8781c 40%, #2a1c06 78%, #000 100%)' },
      { id: 'magma', nom: 'Corazón de volcán', precio: 6000, d: 'Magma vivo que late por dentro', compat: { id: 'lava' }, css: 'radial-gradient(circle at 50% 50%,#fff2a0 0 6%,#ffb020 14%,#ff3a0a 30%,#5a0a04 60%,#120202)' },
      { id: 'cyber', nom: 'Ciberpunk', precio: 7500, d: 'Circuitos de neón rosado, cian y amarillo', compat: { id: 'neon' }, css: 'radial-gradient(circle,#0a0a14 0 30%,#ff3ad0 32% 36%,#0a0a14 38% 46%,#3ff3ff 48% 52%,#0a0a14 54% 62%,#ffe14d 64% 67%,#0a0a14 69%)' },
      { id: 'dorado', nom: 'Tesoro de El Dorado', precio: 30000, d: 'Oro fundido de la leyenda de la laguna, con destellos', compat: { id: 'oro' }, css: 'radial-gradient(circle at 34% 30%,#fff 0 6%,#fff0a8 12%,#f0c040 30%,#b07810 60%,#4a2a00)' },
      { id: 'galaxia_inf', nom: 'Bolas Galaxia Infinita', precio: 45000, d: 'Cada bola es una galaxia distinta que gira sola', compat: { id: 'galaxia' }, css: 'radial-gradient(circle at 32% 28%,#fff 0 3%,transparent 4%),radial-gradient(circle at 68% 66%,#fff 0 2%,transparent 3%),radial-gradient(circle,transparent 18%,rgba(5,3,15,.85) 76%),conic-gradient(from 30deg,#ff5ad2,#6a3df0,#1ad0ff,#3dffb0,#ffe14d,#ff5ad2)' },
    ] },
    { id: 'billar.pano', juego: 'billar', nom: 'Paño de la mesa', forma: 'cuadro', items: [
      { id: 'clasico', nom: 'Clásico', precio: 0, css: lisa('#1c9a5a', '#0f6a3a') },
      ...[['azul', 'Azul real', 300, '#1b4fb0'], ['vino', 'Vino tinto', 300, '#7a1630'], ['gris', 'Gris acero', 300, '#4a5260'], ['morado', 'Morado', 350, '#5a2a9a'],
        ['oliva', 'Verde oliva', 350, '#5a6a2a'], ['turquesa', 'Caribe', 400, '#0f8c8c'], ['rosa', 'Rosado', 400, '#b0306a'], ['arena', 'Arena', 400, '#a8854a'],
        ['naranja', 'Naranja', 450, '#c8641a'], ['negro', 'Negro', 450, '#1c1d22'], ['cafe', 'Café', 500, '#5a3a22'], ['cielo', 'Azul cielo', 550, '#3a8ad0'],
        ['rojo', 'Rojo fuego', 800, '#b01a1a'], ['esmeralda', 'Esmeralda', 1000, '#0a8a5a'], ['medianoche', 'Medianoche', 1200, '#151a3a'],
        ['terciopelo', 'Terciopelo real', 3000, '#3a0a5a', 'Morado profundo como de palacio']].map(([id, nom, precio, color, d]) => ({ id, nom, precio, color, d, css: lisaDe(color) })),
    ] },
    { id: 'billar.taco', juego: 'billar', nom: 'Taco', forma: 'barra', items: [
      { id: 'clasico', nom: 'Arce', precio: 0, css: 'linear-gradient(90deg,#ecd6aa 0 55%,#1d7a52 55% 62%,#3a160a 62%)' },
      ...[['ebano', 'Ébano', 400, taco('#2a1a12', '#0e0805', '#ecd6aa', '#15120f', '#d3d6dc')], ['carbono', 'Carbono', 500, taco('#2a2b2f', '#0b0b0d', '#d0202f', '#18181b', '#c9ccd2')],
        ['rosa', 'Rosado', 500, taco('#f4d8e0', '#5a1a34', '#e0407a', '#2a1020', '#e8c0d0')], ['cafe', 'Cafetero', 550, taco('#c89a6a', '#3a2010', '#2f8a3c', '#1a120c', '#d4a838')],
        ['guayacan', 'Guayacán', 600, taco('#6a2a14', '#2a0e06', '#f5c518', '#1a120c', '#d4a838')], ['hielo', 'Hielo', 800, taco('#d8f0ff', '#1a3a6a', '#3ac0ff', '#0e2240', '#ffffff')],
        ['marino', 'Marino', 850, taco('#e8eef6', '#0c2a5a', '#1a5ad0', '#0c1a30', '#c9ccd2')], ['neon', 'Neón', 900, taco('#1a1a26', '#0f0f18', '#ff3ad0', '#16343a', '#3ff3ff')],
        ['dorado', 'Dorado', 1000, taco('#ecd08a', '#1a1208', '#d4a838', '#3a2a10', '#e8c060')], ['rubi', 'Rubí', 1100, taco('#f1e2c4', '#4a0810', '#d01a3a', '#1a0608', '#e8c060')],
        ['esmeralda', 'Esmeralda', 1400, taco('#e6f2e0', '#03401f', '#0a9a5a', '#0a1a10', '#e8c060')]].map(([id, nom, precio, t]) => ({ id, nom, precio, t, css: tacoCss(t) })),
      { id: 'tricolor', nom: 'Tricolor', precio: 600, d: 'Anillos amarillo, azul y rojo', t: { arce: '#ecd6aa', culata: '#1a1208', puntas: '#fcd116', agarre: '#101830', virola: '#e8c060', patron: 'tricolor' }, css: 'linear-gradient(90deg,#fcd116 0 50%,#003893 50% 75%,#ce1126 75%)' },
      { id: 'rayo', nom: 'Rayo', precio: 1200, d: 'Relámpagos de neón', t: { arce: '#d8dde6', culata: '#0b0f1e', puntas: '#3ff3ff', agarre: '#0b0f1e', virola: '#3ff3ff', patron: 'rayo' }, css: 'linear-gradient(135deg,#0b0f1e 0 40%,#3ff3ff 40% 46%,#0b0f1e 46% 60%,#3ff3ff 60% 64%,#0b0f1e 64%)' },
      { id: 'llamas', nom: 'Fuego', precio: 3000, d: 'Llamas pintadas a mano en el cuerpo', t: { arce: '#f1e2c4', culata: '#120604', puntas: '#ff3a0a', agarre: '#1a0a06', virola: '#d4a838', patron: 'llamas' }, css: 'linear-gradient(0deg,#3a0a04 0 30%,#ff3a0a 30% 50%,#ff8a1a 50% 65%,#ffd34d 65% 75%,#120604 75%)' },
      { id: 'galaxia', nom: 'Galaxia', precio: 3500, d: 'Nebulosas y estrellas en todo el cuerpo', t: { arce: '#e8e4f4', culata: '#0a0620', puntas: '#6a3df0', agarre: '#120a2a', virola: '#c58cff', patron: 'galaxia' }, css: 'radial-gradient(circle at 30% 30%,#fff 0 2px,transparent 3px) 0 0/12px 12px,radial-gradient(circle at 60% 50%,#ff5ad2,#2a0f6a 50%,#05030f)' },
      { id: 'aurora', nom: 'Aurora', precio: 4500, d: 'Luces del norte que corren por el taco', t: { arce: '#e8f4f0', culata: '#06142a', puntas: '#1aff9a', agarre: '#0a1a2a', virola: '#9ad0ff', patron: 'aurora' },
        compat: { t: { arce: '#e8f4f0', culata: '#06142a', puntas: '#1aff9a', agarre: '#0a1a2a', virola: '#9ad0ff', patron: 'galaxia' } }, css: 'linear-gradient(160deg,#06142a 0 15%,#1aff9a 35%,#3a7aff 60%,#c050ff 85%,#06142a)' },
      { id: 'diamantes', nom: 'Diamantes', precio: 5000, d: 'Incrustaciones de nácar con filo dorado', t: { arce: '#efe2c8', culata: '#140c08', puntas: '#ffffff', agarre: '#140c08', virola: '#d4a838', patron: 'diamantes' }, css: 'linear-gradient(45deg,transparent 40%,#e8f4ff 40% 60%,transparent 60%) 0 0/16px 16px,linear-gradient(-45deg,transparent 40%,#e8f4ff 40% 60%,transparent 60%) 0 0/16px 16px,#140c08' },
      { id: 'fenix', nom: 'Fénix', precio: 7000, d: 'Plumas de fuego que suben hasta la punta', t: { arce: '#fff0d8', culata: '#2a0604', puntas: '#ffb020', agarre: '#1a0604', virola: '#ffd34d', patron: 'fenix' },
        compat: { t: { arce: '#fff0d8', culata: '#2a0604', puntas: '#ffb020', agarre: '#1a0604', virola: '#ffd34d', patron: 'llamas' } }, css: 'radial-gradient(ellipse 40% 70% at 30% 100%,#fff0a0,#ffb020 40%,transparent 70%),radial-gradient(ellipse 40% 80% at 70% 100%,#ffd34d,#ff3a0a 45%,transparent 72%),#2a0604' },
      { id: 'relampago', nom: 'Taco Relámpago Eterno', precio: 22000, d: 'Una tormenta eléctrica encerrada en el taco', t: { arce: '#e6ecff', culata: '#05081a', puntas: '#ffe14d', agarre: '#05081a', virola: '#ffe14d', patron: 'tormenta' },
        compat: { t: { arce: '#e6ecff', culata: '#05081a', puntas: '#ffe14d', agarre: '#05081a', virola: '#ffe14d', patron: 'rayo' } }, css: 'linear-gradient(120deg,#05081a 0 34%,#ffe14d 34% 38%,#05081a 38% 52%,#9ad0ff 52% 55%,#05081a 55% 70%,#ffe14d 70% 73%,#05081a 73%)' },
      { id: 'maestro', nom: 'Taco del Maestro', precio: 35000, d: 'Oro, ébano y diamantes: el taco de los campeones', t: { arce: '#1a1008', culata: '#0a0604', puntas: '#ffe9a0', agarre: '#2a1a08', virola: '#ffd34d', patron: 'maestro' },
        compat: { t: { arce: '#1a1008', culata: '#0a0604', puntas: '#ffe9a0', agarre: '#2a1a08', virola: '#ffd34d', patron: 'diamantes' } }, css: 'linear-gradient(45deg,transparent 40%,#ffe9a0 40% 60%,transparent 60%) 0 0/14px 14px,linear-gradient(-45deg,transparent 40%,#ffd34d 40% 60%,transparent 60%) 0 0/14px 14px,linear-gradient(90deg,#1a1008,#3a2408 50%,#1a1008)' },
    ] },
    { id: 'bolirana.rana', juego: 'bolirana', nom: 'La rana', items: [
      { id: 'verde', nom: 'Rana verde', precio: 0, css: 'radial-gradient(circle at 40% 35%,#7ad04a,#2f7a1c)', ico: RANA },
      { id: 'menta', nom: 'Rana menta', precio: 300, d: 'Verde clarito y fresca', compat: { id: 'verde' }, css: 'radial-gradient(circle at 40% 35%,#c8ffd8,#5ad08a 55%,#1a7a4a)', ico: RANA },
      { id: 'fresa', nom: 'Rana fresa', precio: 400, d: 'Roja con patas azules, como las del Chocó', compat: { id: 'dardo' }, css: 'radial-gradient(circle at 30% 70%,#1e56c9 0 12%,transparent 13%),radial-gradient(circle at 40% 35%,#ff6a6a,#d0101a 55%,#6a0408)', ico: RANA },
      { id: 'cebra', nom: 'Rana cebra', precio: 500, css: 'repeating-linear-gradient(100deg,#f4f4f4 0 7px,#111 7px 12px)', ico: RANA },
      { id: 'dardo', nom: 'Rana dardo azul', precio: 600, d: 'Azul eléctrico con manchas negras', css: 'radial-gradient(circle at 30% 30%,#111 0 10%,transparent 11%),radial-gradient(circle at 70% 60%,#111 0 12%,transparent 13%),radial-gradient(circle at 45% 40%,#3a8af5,#0d2f8a)', ico: RANA },
      { id: 'dorada', nom: 'Rana dorada', precio: 800, d: 'Como la rana dorada del Pacífico colombiano', css: 'radial-gradient(circle at 40% 35%,#fff0a8,#e0a823 55%,#7a5208)', ico: RANA },
      { id: 'carnaval', nom: 'Rana de carnaval', precio: 900, d: 'Amarilla con confeti de colores', css: 'radial-gradient(circle at 30% 30%,#ff3a5a 0 9%,transparent 10%),radial-gradient(circle at 70% 40%,#3a7bff 0 9%,transparent 10%),radial-gradient(circle at 50% 75%,#2ecc71 0 9%,transparent 10%),#ffd23a', ico: RANA },
      { id: 'tigre', nom: 'Rana tigre', precio: 900, d: 'Naranja con rayas negras', compat: { id: 'cebra' }, css: 'repeating-linear-gradient(100deg,#ff9a1a 0 7px,#1a1008 7px 11px)', ico: RANA },
      { id: 'neon', nom: 'Rana neón', precio: 1000, d: 'Sus manchas brillan en la oscuridad', css: 'radial-gradient(circle at 35% 35%,#39ff6a 0 8%,transparent 9%),radial-gradient(circle at 65% 55%,#39ff6a 0 9%,transparent 10%),radial-gradient(circle,#1a1d24,#050608)', ico: RANA },
      { id: 'cromo', nom: 'Rana robot', precio: 1200, d: 'Cromada como un espejo', css: 'radial-gradient(circle at 35% 30%,#fff 0 8%,#d8dde3 20%,#6a7078 60%,#2a2e34)', ico: RANA },
      { id: 'oro_rosa', nom: 'Rana oro rosado', precio: 1300, d: 'Metal rosado pulido', compat: { id: 'dorada' }, css: 'radial-gradient(circle at 40% 35%,#ffe8e0,#e8a090 55%,#7a3a30)', ico: RANA },
      { id: 'arcoiris', nom: 'Rana arcoíris', precio: 1400, css: 'conic-gradient(#ff4a5a,#ffb347,#ffe14d,#4ade80,#38bdf8,#a78bfa,#ff4a5a)', ico: RANA },
      { id: 'lava', nom: 'Rana de lava', precio: 3000, d: 'Grietas encendidas y ojos de fuego', css: 'radial-gradient(circle at 45% 40%,#ffb347 0 6%,#ff4a1a 14%,#3a0a05 45%,#0a0303)', ico: RANA },
      { id: 'cristal', nom: 'Rana de cristal', precio: 3500, css: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.95) 0 8%,rgba(160,235,255,.55) 20%,rgba(60,140,200,.75))', ico: RANA },
      { id: 'galaxia', nom: 'Rana galaxia', precio: 4500, d: 'Piel de noche con estrellas', compat: { id: 'neon' }, css: 'radial-gradient(circle at 30% 30%,#fff 0 2px,transparent 3px) 0 0/10px 10px,radial-gradient(circle at 60% 50%,#6a3df0,#0b0a2a)', ico: RANA },
      { id: 'esmeralda', nom: 'Rana esmeralda', precio: 5000, d: 'Tallada en esmeralda colombiana', css: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.9) 0 7%,#5af0a0 18%,#0a8a4a 60%,#03401f)', ico: RANA },
      { id: 'obsidiana', nom: 'Rana de obsidiana', precio: 6000, d: 'Piedra negra de volcán, brillante', compat: { id: 'cromo' }, css: 'radial-gradient(circle at 35% 30%,#fff 0 6%,#5a5a6a 16%,#1a1a22 55%,#000)', ico: RANA },
      { id: 'sol', nom: 'Rana Sol de Oro', precio: 25000, d: 'Oro puro con rayos de sol grabados', compat: { id: 'dorada' }, css: 'radial-gradient(circle at 40% 35%,#fff 0 6%,#fff0a8 14%,#ffc81a 40%,#a86a00),repeating-conic-gradient(#ffe14d 0 10deg,#ffb020 10deg 20deg)', ico: RANA },
      { id: 'cosmica', nom: 'Rana Cósmica', precio: 40000, d: 'Una nebulosa viva que brilla en la mesa', compat: { id: 'neon' }, css: 'radial-gradient(circle at 32% 30%,#fff 0 4%,transparent 5%),radial-gradient(circle,transparent 20%,rgba(5,3,15,.8) 78%),conic-gradient(#ff5ad2,#6a3df0,#1ad0ff,#3dffb0,#ff5ad2)', ico: RANA },
    ] },
    { id: 'bolirana.bola', juego: 'bolirana', nom: 'Bolas de la bolirana', items: [
      { id: 'acero', nom: 'Acero', precio: 0, css: bola('#e8ecef', '#9aa3ab', '#4a5058') },
      ...[['cobre', 'Cobre', 300, 0xd98a52], ['roja', 'Roja', 350, 0xc62828], ['negra', 'Cromo negro', 400, 0x2a2c30], ['azul', 'Azul anodizado', 450, 0x3a7bd5],
        ['morada', 'Morada', 450, 0x7a3ad0], ['rosa', 'Oro rosado', 500, 0xf0a8a0], ['esmeralda', 'Esmeralda', 500, 0x2ecc71], ['blanca', 'Perla blanca', 550, 0xf4efe6],
        ['oro', 'Oro', 900, 0xe8b84a], ['turquesa', 'Turquesa', 1000, 0x1abcb0], ['platino', 'Platino', 1500, 0xe4e8f0],
        ['rubi', 'Rubí', 3000, 0x9a0a2a, 'Rojo profundo de piedra preciosa']].map(([id, nom, precio, color, d]) => ({ id, nom, precio, color, d, css: bolaDe(color) })),
    ] },
    { id: 'bolirana.mesa', juego: 'bolirana', nom: 'Color de la mesa', forma: 'cuadro', items: [
      { id: 'roja', nom: 'Roja', precio: 0, color: '#b8231f', css: lisa('#d0302a', '#8a1a16') },
      ...[['azul', 'Azul', 350, '#1e4fb0'], ['verde', 'Verde', 350, '#1f7a45'], ['amarilla', 'Amarilla', 400, '#d8a010'], ['naranja', 'Naranja', 400, '#d0601a'],
        ['morada', 'Morada', 400, '#5a2a9a'], ['turquesa', 'Turquesa', 450, '#0f8c8c'], ['rosada', 'Rosada', 450, '#c0306a'], ['cafe', 'Café', 500, '#5a3a22'],
        ['negra', 'Negra y oro', 600, '#18181c'], ['blanca', 'Blanca', 800, '#d8d2c4'], ['medianoche', 'Medianoche', 1000, '#151a3a'],
        ['oro', 'Dorada', 1200, '#b8892a']].map(([id, nom, precio, color]) => ({ id, nom, precio, color, css: lisaDe(color) })),
    ] },
    { id: 'tejo.camisa', juego: 'tejo', nom: 'Camiseta del tejo', forma: 'camisa', items: [
      { id: 'tricolor', nom: 'Tricolor', precio: 0, css: 'linear-gradient(#f5cc10 0 70%,#0c3b93 70% 85%,#cf142b 85%)' },
      { id: 'rayas', nom: 'Rayas marinas', precio: 300, c: ['#f4f6fa', '#1e56c9', '#0c2a5a', '#0c2a5a'], patron: 'franjas', css: 'repeating-linear-gradient(90deg,#f4f6fa 0 10px,#1e56c9 10px 16px)' },
      { id: 'caribe', nom: 'Caribe', precio: 400, c: ['#14aebf', '#ffffff', '#0b4a7a', '#ffffff'], patron: 'olas', css: 'radial-gradient(circle at 50% 120%,transparent 40%,#fff 41% 46%,transparent 47%) 0 0/24px 14px,#14aebf' },
      { id: 'atardecer', nom: 'Atardecer', precio: 450, d: 'Degradado de sol a morado', c: ['#ff7a3a', '#ffd34d', '#c0306a', '#ffffff'], patron: 'degradado', compat: { patron: '' }, css: 'linear-gradient(#ffd34d,#ff7a3a 45%,#c0306a 80%,#5a1a6a)' },
      { id: 'cafetera', nom: 'Cafetera', precio: 500, c: ['#5a3622', '#2f8a3c', '#f3e2c0', '#f3e2c0'], patron: 'franjas', css: 'repeating-linear-gradient(90deg,#5a3622 0 14px,#2f8a3c 14px 18px,#f3e2c0 18px 20px)' },
      { id: 'ruana', nom: 'Ruana', precio: 500, c: ['#7a2230', '#2a1a40', '#e8c890', '#f5e6c8'], patron: 'ruana', css: 'repeating-linear-gradient(0deg,#7a2230 0 8px,#2a1a40 8px 11px,#e8c890 11px 13px)' },
      { id: 'cuadros', nom: 'Cuadros llaneros', precio: 550, d: 'Cuadros de camisa de llano', c: ['#c0202a', '#1a1a30', '#f4e2b0', '#ffffff'], patron: 'cuadros', compat: { patron: 'ruana' }, css: 'repeating-linear-gradient(90deg,rgba(20,20,40,.5) 0 7px,transparent 7px 16px),repeating-linear-gradient(0deg,rgba(20,20,40,.5) 0 7px,transparent 7px 16px),#c0202a' },
      { id: 'selva', nom: 'Selva', precio: 600, c: ['#2d6b2f', '#1a4a1e', '#7ac04a', '#f2e85a'], patron: 'hojas', css: 'radial-gradient(ellipse 8px 4px at 30% 30%,#7ac04a 90%,transparent),radial-gradient(ellipse 8px 4px at 70% 70%,#1a4a1e 90%,transparent),#2d6b2f' },
      { id: 'grano', nom: 'Grano de café', precio: 600, d: 'Granos de café tostado sobre fondo café', c: ['#3a2414', '#6a4022', '#a8743a', '#f3e2c0'], patron: 'hojas', css: 'radial-gradient(ellipse 7px 4px at 30% 30%,#a8743a 90%,transparent) 0 0/22px 22px,radial-gradient(ellipse 7px 4px at 70% 70%,#6a4022 90%,transparent) 0 0/22px 22px,#3a2414' },
      { id: 'pollera', nom: 'Pollera de cumbia', precio: 800, c: ['#fbf7ef', '#d0202f', '#f5b70a', '#1e56c9'], patron: 'pollera', css: 'repeating-linear-gradient(0deg,#fbf7ef 0 8px,#d0202f 8px 11px,#fbf7ef 11px 18px,#f5b70a 18px 21px,#fbf7ef 21px 28px,#1e56c9 28px 31px)' },
      { id: 'camuflado', nom: 'Camuflado', precio: 850, d: 'Manchas verdes, cafés y arena', c: ['#5a6a3a', '#2f3a20', '#8a7a4a', '#f2e8c0'], patron: 'camuflado', compat: { patron: 'hojas' }, css: 'radial-gradient(14px 9px at 25% 30%,#2f3a20 96%,transparent),radial-gradient(12px 8px at 70% 60%,#8a7a4a 96%,transparent),radial-gradient(10px 12px at 45% 82%,#3a2a1a 96%,transparent),radial-gradient(9px 7px at 80% 18%,#3a2a1a 96%,transparent),#5a6a3a' },
      { id: 'silletera', nom: 'Silletera', precio: 900, c: ['#f6efe2', '#d0202f', '#f5b70a', '#d0202f'], patron: 'flores', css: 'radial-gradient(circle at 30% 30%,#d0202f 0 5px,transparent 6px),radial-gradient(circle at 70% 65%,#f5b70a 0 5px,transparent 6px),radial-gradient(circle at 60% 25%,#7a3ad0 0 4px,transparent 5px),#f6efe2' },
      { id: 'arcoiris', nom: 'Arcoíris', precio: 900, c: ['#ffffff', '#ff4a5a', '#38bdf8', '#2a1a40'], patron: 'arcoiris', css: 'repeating-linear-gradient(135deg,#ff4a5a 0 6px,#ffb347 6px 12px,#ffe14d 12px 18px,#4ade80 18px 24px,#38bdf8 24px 30px,#a78bfa 30px 36px)' },
      { id: 'tigre', nom: 'Tigrillo', precio: 1000, c: ['#f08a1c', '#1a1008', '#ffd08a', '#1a1008'], patron: 'tigre', css: 'repeating-linear-gradient(80deg,#f08a1c 0 9px,#1a1008 9px 12px),#f08a1c' },
      { id: 'tri_rayo', nom: 'Tricolor relámpago', precio: 1000, d: 'Rayos azules y rojos sobre amarillo', c: ['#f5cc10', '#0c3b93', '#cf142b', '#0c3b93'], patron: 'rayos', css: 'repeating-linear-gradient(135deg,#f5cc10 0 10px,#0c3b93 10px 12px,#f5cc10 12px 20px,#cf142b 20px 22px)' },
      { id: 'flamas', nom: 'Flamas', precio: 1100, d: 'Llamas que suben desde abajo', c: ['#1a0604', '#ff5a0a', '#ffd34d', '#ffd34d'], patron: 'flamas', compat: { patron: 'tigre' }, css: 'radial-gradient(30% 62% at 18% 100%,#ffd34d,#ff5a0a 50%,transparent 72%),radial-gradient(30% 75% at 52% 100%,#ffd34d,#ff3a0a 50%,transparent 72%),radial-gradient(30% 58% at 86% 100%,#ffd34d,#ff5a0a 50%,transparent 72%),#1a0604' },
      { id: 'neon', nom: 'Neón', precio: 1200, c: ['#121218', '#ff3ad0', '#3ff3ff', '#3ff3ff'], patron: 'rayos', css: 'repeating-linear-gradient(135deg,#121218 0 10px,#ff3ad0 10px 12px,#121218 12px 20px,#3ff3ff 20px 22px)' },
      { id: 'carnaval', nom: 'Carnaval de Barranquilla', precio: 1300, d: 'Confeti y serpentinas de fiesta', c: ['#ffd23a', '#e8202a', '#1e56c9', '#2f9a4a'], patron: 'carnaval', compat: { patron: 'pollera' }, css: 'radial-gradient(circle at 20% 25%,#e8202a 0 3px,transparent 4px) 0 0/18px 18px,radial-gradient(circle at 70% 60%,#1e56c9 0 3px,transparent 4px) 0 0/22px 22px,radial-gradient(circle at 40% 80%,#2f9a4a 0 3px,transparent 4px) 0 0/16px 16px,repeating-linear-gradient(120deg,#ffd23a 0 14px,#ff7ab0 14px 17px)' },
      { id: 'feria', nom: 'Feria de Flores', precio: 1400, d: 'Un jardín de flores sobre verde', c: ['#2a8a4a', '#ff6fae', '#ffd34d', '#ffffff'], patron: 'flores', css: 'radial-gradient(circle at 25% 30%,#ff6fae 0 5px,transparent 6px),radial-gradient(circle at 72% 62%,#ffd34d 0 5px,transparent 6px),radial-gradient(circle at 55% 22%,#ffffff 0 4px,transparent 5px),radial-gradient(circle at 35% 75%,#a060ff 0 4px,transparent 5px),#2a8a4a' },
      { id: 'galaxia', nom: 'Galaxia', precio: 3000, c: ['#0b0a2a', '#6a3df0', '#ff6ad0', '#ffffff'], patron: 'galaxia', css: 'radial-gradient(circle at 30% 30%,#fff 0 1px,transparent 2px) 0 0/10px 10px,radial-gradient(circle at 60% 50%,#6a3df0,#0b0a2a)' },
      { id: 'guacamaya', nom: 'Selva y guacamaya', precio: 3500, d: 'Plumas rojas, azules y amarillas entre hojas', c: ['#1f6a2a', '#e8202a', '#1e56c9', '#ffd34d'], patron: 'guacamaya', compat: { patron: 'hojas' }, css: 'repeating-linear-gradient(160deg,#e8202a 0 8px,#ffd34d 8px 12px,#1e56c9 12px 20px,#1f6a2a 20px 30px)' },
      { id: 'oro', nom: 'Oro ancestral', precio: 4000, c: ['#161010', '#e8b84a', '#8a5a14', '#e8b84a'], patron: 'ancestral', css: 'repeating-linear-gradient(45deg,#161010 0 6px,#e8b84a 6px 8px),#161010' },
      { id: 'diamante', nom: 'Camiseta Diamante', precio: 6000, d: 'Rombos que brillan como piedras preciosas', c: ['#0e1a3a', '#bfe8ff', '#ffffff', '#ffffff'], patron: 'diamante', compat: { patron: 'rayos' }, css: 'linear-gradient(45deg,transparent 42%,rgba(191,232,255,.9) 42% 58%,transparent 58%) 0 0/16px 16px,linear-gradient(-45deg,transparent 42%,rgba(191,232,255,.9) 42% 58%,transparent 58%) 0 0/16px 16px,#0e1a3a' },
      { id: 'supernova', nom: 'Camiseta Supernova', precio: 25000, d: 'Una estrella que explota en tu pecho', c: ['#05030f', '#ff5ad2', '#3ad0ff', '#ffffff'], patron: 'supernova', compat: { patron: 'galaxia' }, css: 'radial-gradient(circle at 50% 45%,#fff 0 6%,#ffe14d 12%,#ff5ad2 28%,#6a3df0 50%,#05030f 75%)' },
      { id: 'leyenda', nom: 'Camiseta Leyenda Dorada', precio: 50000, d: 'Hilo de oro y laureles: solo para leyendas del tejo', c: ['#d9a52a', '#fff3c4', '#7a4a08', '#3a2408'], patron: 'leyenda', compat: { patron: 'rayos' }, css: 'linear-gradient(115deg,transparent 30%,rgba(255,255,255,.75) 45%,transparent 60%),repeating-linear-gradient(45deg,#e8b84a 0 8px,#f6d77a 8px 10px),#d9a52a' },
    ] },
    { id: 'tejo.tejo', juego: 'tejo', nom: 'El tejo', items: [
      { id: 'acero', nom: 'Acero', precio: 0, color: 0xc3c8ce, css: bola('#e8ecef', '#a8aeb6', '#4a5058') },
      ...[['bronce', 'Bronce', 350, 0xb07a3a], ['rojo', 'Rojo', 400, 0xc62828], ['azul', 'Azul', 450, 0x2a5ad0], ['cobre', 'Cobre', 450, 0xd98a52],
        ['negro', 'Hierro negro', 500, 0x2a2c30], ['morado', 'Morado', 550, 0x7a3ad0], ['oro', 'Oro', 1000, 0xe8b84a], ['esmeralda', 'Esmeralda', 1200, 0x2ecc71],
        ['platino', 'Platino', 1400, 0xe4e8f0], ['rubi', 'Rubí', 3000, 0x9a0a2a, 'Rojo de piedra preciosa'], ['meteorito', 'Meteorito', 4000, 0x4a4440, 'Hierro caído del cielo'],
        ['sol', 'Sol de los Andes', 5000, 0xffd34d, 'Oro brillante como el sol de la montaña']].map(([id, nom, precio, color, d]) => ({ id, nom, precio, color, d, css: bolaDe(color) })),
    ] },
    { id: 'bolo.bola', juego: 'bolo', nom: 'Bola del bolo', items: [
      { id: 'aluminio', nom: 'Aluminio', precio: 0, css: bola('#e8ecef', '#a8aeb6', '#4a5058') },
      ...[['bronce', 'Bronce', 300, 0xb07a3a], ['cobre', 'Cobre', 350, 0xd98a52], ['azul', 'Azul', 400, 0x2a5ad0], ['verde', 'Verde', 400, 0x2e9a4a],
        ['negra', 'Hierro negro', 450, 0x2a2c30], ['roja', 'Roja', 450, 0xc62828], ['morada', 'Morada', 500, 0x7a3ad0], ['oro', 'Oro', 800, 0xe8b84a],
        ['platino', 'Platino', 1100, 0xe4e8f0], ['esmeralda', 'Esmeralda', 1300, 0x2ecc71], ['rubi', 'Rubí', 3000, 0x9a0a2a, 'Rojo de piedra preciosa']].map(([id, nom, precio, color, d]) => ({ id, nom, precio, color, d, css: bolaDe(color) })),
    ] },
    { id: 'bolo.palos', juego: 'bolo', nom: 'Los palos', forma: 'barra', items: [
      { id: 'madera', nom: 'Madera', precio: 0, css: 'linear-gradient(90deg,#c62828 0 14%,#d9a066 14% 86%,#c62828 86%)' },
      { id: 'guadua', nom: 'Guadua', precio: 350, d: 'Verde claro con nudos', compat: { id: 'madera' }, css: 'linear-gradient(90deg,#5a7a2a 0 8%,#b8c86a 8% 46%,#5a7a2a 46% 50%,#b8c86a 50% 92%,#5a7a2a 92%)' },
      { id: 'rojiblanco', nom: 'Rojo y blanco', precio: 400, css: 'repeating-linear-gradient(90deg,#f4f1ea 0 10px,#d0202f 10px 18px)' },
      { id: 'azulblanco', nom: 'Azul y blanco', precio: 450, compat: { id: 'rojiblanco' }, css: 'repeating-linear-gradient(90deg,#f4f1ea 0 10px,#1e56c9 10px 18px)' },
      { id: 'tricolor', nom: 'Tricolor', precio: 600, css: 'linear-gradient(90deg,#f5cc10 0 50%,#0c3b93 50% 75%,#cf142b 75%)' },
      { id: 'carnaval', nom: 'Carnaval', precio: 900, d: 'Bandas de todos los colores', compat: { id: 'tricolor' }, css: 'linear-gradient(90deg,#ff4a5a 0 20%,#ffe14d 20% 40%,#4ade80 40% 60%,#38bdf8 60% 80%,#a78bfa 80%)' },
      { id: 'neon', nom: 'Neón', precio: 1000, d: 'Palos negros con bandas que brillan', css: 'linear-gradient(90deg,#3ff3ff 0 12%,#14161e 12% 88%,#ff3ad0 88%)' },
      { id: 'hielo', nom: 'Hielo', precio: 1200, d: 'Azul helado con bandas de luz', compat: { id: 'neon' }, css: 'linear-gradient(90deg,#ffffff 0 12%,#7ad0f0 12% 88%,#ffffff 88%)' },
      { id: 'oro', nom: 'Oro', precio: 1400, d: 'Palos dorados de campeonato', css: 'linear-gradient(90deg,#1a1208 0 10%,#e8b84a 10% 90%,#1a1208 90%)' },
      { id: 'fuego', nom: 'Fuego', precio: 3500, d: 'Palos que arden sin quemarse', compat: { id: 'neon' }, css: 'linear-gradient(0deg,#3a0a04 0 25%,#ff3a0a 25% 50%,#ff8a1a 50% 70%,#ffd34d 70%)' },
      { id: 'diamante', nom: 'Diamante', precio: 6000, d: 'Tallados como piedras preciosas', compat: { id: 'oro' }, css: 'linear-gradient(45deg,transparent 40%,#e8f4ff 40% 60%,transparent 60%) 0 0/12px 12px,linear-gradient(-45deg,transparent 40%,#bfe8ff 40% 60%,transparent 60%) 0 0/12px 12px,#2a4a7a' },
      { id: 'rey', nom: 'Palos del Rey', precio: 8000, d: 'Oro con coronas grabadas', compat: { id: 'oro' }, css: 'linear-gradient(90deg,#7a0a1a 0 10%,#ffd34d 10% 90%,#7a0a1a 90%)' },
    ] },
    { id: 'parques.fichas', juego: 'parques', nom: 'Fichas del parqués', items: [
      { id: 'laca', nom: 'Laca', precio: 0, css: 'radial-gradient(circle at 35% 30%,#fff 0 6%,#f5c518 12%,#a07a00)' },
      { id: 'mate', nom: 'Mate', precio: 300, css: 'radial-gradient(circle at 40% 35%,#f0c84a,#b08a10)' },
      { id: 'madera', nom: 'Madera', precio: 400, d: 'Talladas y sin brillo', compat: { id: 'mate' }, css: 'repeating-radial-gradient(circle at 40% 40%,#c8935a 0 4px,#a8733a 4px 7px)' },
      { id: 'metal', nom: 'Metálicas', precio: 450, css: 'radial-gradient(circle at 35% 30%,#fff 0 10%,#c9ccd2 20%,#3a3d44)' },
      { id: 'caramelo', nom: 'Caramelo', precio: 550, d: 'Brillantes como dulces', compat: { id: 'laca' }, css: 'radial-gradient(circle at 35% 30%,#fff 0 8%,#ff7ab0 18%,#c0306a)' },
      { id: 'perla', nom: 'Perla', precio: 800, css: 'radial-gradient(circle at 35% 30%,#fff 0 10%,#f4e8f0 25%,#c9b8d8 60%,#8a7a9a)' },
      { id: 'neon', nom: 'Neón', precio: 900, css: 'radial-gradient(circle,#ffffff 0 10%,#3ff3ff 24%,#0a3a5a 70%)' },
      { id: 'cromo', nom: 'Cromo', precio: 1000, d: 'Espejo pulido', compat: { id: 'metal' }, css: 'radial-gradient(circle at 35% 30%,#fff 0 12%,#e8ecf0 22%,#7a8088 55%,#1a1c20)' },
      { id: 'cristal', nom: 'Cristal', precio: 1100, css: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.95) 0 8%,rgba(255,120,160,.5) 30%,rgba(140,30,80,.8))' },
      { id: 'hielo', nom: 'Hielo', precio: 1300, d: 'Fichas de hielo que no se derriten', compat: { id: 'cristal' }, css: 'radial-gradient(circle at 35% 30%,#fff 0 10%,#d8f6ff 22%,#7ad0f0 55%,#1a6a9a)' },
      { id: 'brasa', nom: 'Brasas', precio: 3000, d: 'Brillan como carbón encendido', compat: { id: 'neon' }, css: 'radial-gradient(circle,#fff2a0 0 8%,#ff8a1a 22%,#7a1205 60%,#1a0604)' },
      { id: 'gema', nom: 'Gemas', precio: 5000, d: 'Cada jugador con su piedra preciosa', compat: { id: 'cristal' }, css: 'conic-gradient(from 45deg,#ff3a5a,#ffd34d,#2ecc71,#3a7bff,#ff3a5a)' },
      { id: 'oro', nom: 'Oro macizo', precio: 8000, d: 'Fichas de oro con el color de cada jugador', compat: { id: 'metal' }, css: 'radial-gradient(circle at 35% 30%,#fff 0 8%,#fff0a8 16%,#e8b84a 45%,#6a4808)' },
    ] },
    { id: 'domino.fichas', juego: 'domino', nom: 'Fichas del dominó', forma: 'cuadro', items: [
      { id: 'marfil', nom: 'Marfil', precio: 0, color: 0xf1e9d5, css: 'linear-gradient(#f6f0e0,#ddd2b8)' },
      ...[['menta', 'Menta', 300, 0xc4f2e0], ['limon', 'Limón', 350, 0xfff2a0], ['jade', 'Jade', 400, 0xa8e6c4], ['coral', 'Coral', 400, 0xffbcaa],
        ['rosa', 'Rosa', 400, 0xffc8dc], ['lila', 'Lila', 400, 0xd8c8ff], ['cielo', 'Cielo', 400, 0xb8d8ff], ['hielo', 'Hielo', 450, 0xc4e6ff],
        ['durazno', 'Durazno', 450, 0xffd0a8], ['turquesa', 'Turquesa', 800, 0x7ae0d8], ['oro', 'Oro', 1000, 0xf3d27a, '', true], ['nacar', 'Nácar', 1200, 0xf4ecff],
        ['oro_rosa', 'Oro rosado', 1400, 0xf8c0b0, '', true], ['esmeralda', 'Esmeralda', 3000, 0x5ad89a, 'Verde de piedra preciosa con brillo', true]]
        .map(([id, nom, precio, color, d, metal]) => ({ id, nom, precio, color, d: d || undefined, metal: metal || undefined, css: lisa(mix(color, '#ffffff', .35), mix(color, '#000000', .12)) })),
    ] },
    /* ---- juegos nuevos de la versión 1.3 ---- */
    { id: 'rana.rana', juego: 'rana', nom: 'La rana', items: [
      { id: 'bronce', nom: 'Rana de bronce', precio: 0, color: '#b07a3a', css: bolaDe('#b07a3a'), ico: RANA },
      { id: 'neon', nom: 'Rana neón', precio: 500, color: '#39ff6a', d: 'Brilla en la oscuridad', css: 'radial-gradient(circle at 35% 35%,#39ff6a 0 8%,transparent 9%),radial-gradient(circle,#1a1d24,#050608)', ico: RANA },
      { id: 'oro', nom: 'Rana de oro', precio: 1000, color: '#e8b84a', css: bolaDe('#e8b84a'), ico: RANA },
      { id: 'esmeralda', nom: 'Rana esmeralda', precio: 1400, color: '#0a8a4a', d: 'Tallada en esmeralda', css: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.9) 0 7%,#5af0a0 18%,#0a8a4a 60%,#03401f)', ico: RANA },
      { id: 'lava', nom: 'Rana de lava', precio: 3500, color: '#ff4a1a', d: 'Grietas encendidas', css: 'radial-gradient(circle at 45% 40%,#ffb347 0 6%,#ff4a1a 14%,#3a0a05 45%,#0a0303)', ico: RANA },
      { id: 'cristal', nom: 'Rana de cristal', precio: 5000, color: '#9fe8ff', d: 'Transparente, con reflejos', css: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.95) 0 8%,rgba(160,235,255,.55) 20%,rgba(60,140,200,.75))', ico: RANA },
      { id: 'diamante', nom: 'Rana de Diamante', precio: 60000, color: '#e8f8ff', d: 'Un diamante gigante que lanza destellos de arcoíris', css: 'radial-gradient(circle at 34% 28%,#fff 0 10%,transparent 11%),conic-gradient(from 20deg,#e8f8ff,#bfe8ff,#ffe8fb,#ffffff,#c8f0ff,#f0e0ff,#e8f8ff)', ico: RANA },
    ] },
    { id: 'rana.argollas', juego: 'rana', nom: 'Argollas', items: [
      { id: 'hierro', nom: 'Hierro', precio: 0, color: '#8a9098', css: bolaDe('#8a9098') },
      ...[['cobre', 'Cobre', 300, '#d98a52'], ['roja', 'Rojas', 450, '#c62828'], ['azul', 'Azules', 450, '#2a5ad0'], ['oro', 'Oro', 900, '#e8b84a'],
        ['neon', 'Neón', 1200, '#3ff3ff'], ['cristal', 'Cristal', 3000, '#bff0ff', 'Transparentes como el hielo'],
        ['arcoiris', 'Arcoíris', 4500, '#ff5ad2', 'Cada argolla de un color']].map(([id, nom, precio, color, d]) => ({ id, nom, precio, color, d, css: id === 'arcoiris' ? 'conic-gradient(#ff4a5a,#ffe14d,#4ade80,#38bdf8,#a78bfa,#ff4a5a)' : bolaDe(color) })),
    ] },
    { id: 'coca.coca', juego: 'coca', nom: 'La coca', items: [
      { id: 'madera', nom: 'Madera', precio: 0, color: '#c8935a', css: 'repeating-radial-gradient(circle at 40% 40%,#d8a36a 0 4px,#a8733a 4px 7px)' },
      { id: 'roja', nom: 'Roja', precio: 400, color: '#c62828', css: bolaDe('#c62828') },
      { id: 'tricolor', nom: 'Tricolor', precio: 600, color: '#f5cc10', css: 'linear-gradient(#f5cc10 0 50%,#0c3b93 50% 75%,#cf142b 75%)' },
      { id: 'oro', nom: 'Oro', precio: 1200, color: '#e8b84a', css: bolaDe('#e8b84a') },
      { id: 'galaxia', nom: 'Galaxia', precio: 3500, color: '#6a3df0', d: 'Nebulosas y estrellas', css: 'radial-gradient(circle at 30% 30%,#fff 0 1px,transparent 2px) 0 0/10px 10px,radial-gradient(circle at 60% 50%,#6a3df0,#0b0a2a)' },
      { id: 'fuego', nom: 'Fuego', precio: 5000, color: '#ff5a0a', d: 'Llamas pintadas que parecen moverse', css: 'radial-gradient(circle at 50% 70%,#fff2a0 0 8%,#ffb020 20%,#ff3a0a 45%,#3a0a04 80%)' },
    ] },
    { id: 'canicas.canica', juego: 'canicas', nom: 'Canicas', items: [
      { id: 'clasica', nom: 'Clásica', precio: 0, color: '#3a8af5', css: 'radial-gradient(circle at 34% 30%,rgba(255,255,255,.95) 0 8%,rgba(120,190,255,.6) 20%,rgba(20,80,200,.85))' },
      { id: 'ojo_de_gato', nom: 'Ojo de gato', precio: 300, color: '#c8f0ff', d: 'Cristal con una lengüeta de color adentro', css: 'radial-gradient(circle at 34% 30%,#fff 0 7%,transparent 9%),linear-gradient(60deg,transparent 42%,#ff6a1a 44% 56%,transparent 58%),radial-gradient(circle,rgba(220,245,255,.7),rgba(80,150,200,.85))' },
      { id: 'fuego', nom: 'Fuego', precio: 900, color: '#ff5a0a', css: 'radial-gradient(circle at 34% 30%,#fff 0 7%,#ffd34d 14%,#ff5a0a 45%,#5a0a04)' },
      { id: 'perla', nom: 'Perla', precio: 1200, color: '#f4eef4', css: 'radial-gradient(circle at 34% 30%,#fff 0 10%,#f6eef4 25%,#d8c8dc 60%,#8a7a90)' },
      { id: 'galaxia', nom: 'Galaxia', precio: 3500, color: '#6a3df0', d: 'Un universo en miniatura', css: 'radial-gradient(circle at 30% 30%,#fff 0 1px,transparent 2px) 0 0/8px 8px,radial-gradient(circle at 60% 50%,#ff5ad2,#6a3df0 40%,#0b0a2a)' },
      { id: 'oro', nom: 'Oro', precio: 6000, color: '#e8b84a', d: 'Oro macizo pulido', css: bolaDe('#e8b84a') },
      { id: 'diamante', nom: 'Canica de Diamante', precio: 30000, color: '#e8f8ff', d: 'Diamante tallado que reparte arcoíris', css: 'radial-gradient(circle at 34% 28%,#fff 0 10%,transparent 11%),conic-gradient(from 20deg,#e8f8ff,#bfe8ff,#ffe8fb,#ffffff,#c8f0ff,#f0e0ff,#e8f8ff)' },
    ] },
    { id: 'loteria.fichas', juego: 'loteria', nom: 'Fichas de la lotería', items: [
      { id: 'frijol', nom: 'Fríjol', precio: 0, color: '#7a2a1a', css: 'radial-gradient(ellipse 60% 40% at 50% 50%,#c0503a,#7a2a1a 60%,transparent 62%),#2a1a12' },
      { id: 'maiz', nom: 'Maíz', precio: 300, color: '#f5c518', css: 'radial-gradient(ellipse 45% 55% at 50% 50%,#ffe14d,#e0a823 60%,transparent 62%),#2a1a12' },
      { id: 'moneda', nom: 'Monedas', precio: 600, color: '#d4a838', css: bolaDe('#d4a838') },
      { id: 'gema', nom: 'Gemas', precio: 1200, color: '#2ecc71', css: 'conic-gradient(from 45deg,#ff3a5a,#ffd34d,#2ecc71,#3a7bff,#ff3a5a)' },
      { id: 'estrella', nom: 'Estrellas', precio: 3000, color: '#ffd34d', d: 'Estrellitas que brillan al marcar', css: 'radial-gradient(circle,#fff 0 10%,#ffe14d 25%,#ffb020 50%,#5a3a00)' },
    ] },
    { id: 'loteria.carton', juego: 'loteria', nom: 'Cartón de la lotería', forma: 'carta', items: [
      { id: 'clasico', nom: 'Clásico', precio: 0, color: '#f4ecd8', css: 'repeating-linear-gradient(0deg,#f4ecd8 0 12px,#c8b890 12px 13px),#f4ecd8' },
      { id: 'tricolor', nom: 'Tricolor', precio: 500, color: '#f5cc10', css: 'linear-gradient(#f5cc10 0 50%,#0c3b93 50% 75%,#cf142b 75%)' },
      { id: 'neon', nom: 'Neón', precio: 1000, color: '#3ff3ff', css: 'repeating-linear-gradient(0deg,#121218 0 12px,#3ff3ff 12px 13px),repeating-linear-gradient(90deg,transparent 0 12px,#ff3ad0 12px 13px),#121218' },
      { id: 'oro', nom: 'Oro', precio: 3500, color: '#e8b84a', d: 'Cartón con filo de oro', css: 'linear-gradient(115deg,transparent 30%,rgba(255,255,255,.6) 45%,transparent 60%),linear-gradient(#f6d77a,#c8962a)' },
    ] },
    { id: 'cartas.reverso', juego: 'cartas', nom: 'Reverso de las cartas', forma: 'carta', items: [
      { id: 'clasico', nom: 'Clásico', precio: 0, color: '#b01a2a', css: 'repeating-linear-gradient(45deg,#b01a2a 0 5px,#e8e0d0 5px 7px)' },
      { id: 'tricolor', nom: 'Tricolor', precio: 500, color: '#f5cc10', css: 'linear-gradient(#f5cc10 0 50%,#0c3b93 50% 75%,#cf142b 75%)' },
      { id: 'neon', nom: 'Neón', precio: 1000, color: '#3ff3ff', css: 'repeating-linear-gradient(135deg,#121218 0 8px,#ff3ad0 8px 10px,#121218 10px 16px,#3ff3ff 16px 18px)' },
      { id: 'oro', nom: 'Oro', precio: 4000, color: '#e8b84a', d: 'Filigrana dorada sobre negro', css: 'repeating-linear-gradient(45deg,#161010 0 6px,#e8b84a 6px 8px),#161010' },
      { id: 'galaxia', nom: 'Galaxia', precio: 6000, color: '#6a3df0', d: 'Un cielo de estrellas en cada carta', css: 'radial-gradient(circle at 30% 30%,#fff 0 1px,transparent 2px) 0 0/10px 10px,radial-gradient(circle at 60% 50%,#6a3df0,#0b0a2a)' },
    ] },
    { id: 'cartas.mesa', juego: 'cartas', nom: 'Mesa de cartas', forma: 'cuadro', items: [
      { id: 'verde', nom: 'Verde', precio: 0, color: '#17834c', css: lisaDe('#17834c') },
      { id: 'azul', nom: 'Azul', precio: 300, color: '#1b4fb0', css: lisaDe('#1b4fb0') },
      { id: 'vino', nom: 'Vino', precio: 400, color: '#7a1630', css: lisaDe('#7a1630') },
      { id: 'madera', nom: 'Madera', precio: 900, color: '#8a5a2c', css: 'repeating-linear-gradient(90deg,#9a6a3a 0 6px,#7a4a22 6px 9px,#8a5a2c 9px 15px)' },
    ] },
  ];
  CAT.forEach(c => { const [gratis, ...resto] = c.items; c.items = [gratis, ...resto.sort((a, b) => a.precio - b.precio)]; });      // de más barato a más caro (el gratis siempre primero)
  const TABS = [['billar', '🎱', 'Billar'], ['bolirana', '🐸', 'Bolirana'], ['bolo', '🎳', 'Bolo'], ['tejo', '🎯', 'Tejo'], ['parques', '🎲', 'Parqués'], ['domino', '🁫', 'Dominó'],
    ['rana', '⭕', 'Rana'], ['coca', '🪀', 'Coca'], ['canicas', '🔮', 'Canicas'], ['loteria', '🎟️', 'Lotería'], ['cartas', '🃏', 'Cartas']];
  /* Un juego «existe» si está en el menú; los que vengan después se ven como «Próximamente» y no se pueden comprar todavía */
  const YA = new Set(['tejo', 'billar', 'parques', 'domino', 'bolirana', 'bolo', 'rana', 'coca', 'canicas', 'loteria', 'cartas']);
  /* las misiones del día solo salen de juegos que ya se pueden abrir */
  const jugable = j => j === 'todos' || !(OJ.app && OJ.app.jugable) || OJ.app.jugable(j);
  const existe = j => {
    if (YA.has(j)) return true;
    const ok = (OJ.app && Array.isArray(OJ.app.juegos) && OJ.app.juegos.includes(j)) || !!document.querySelector('.card[data-j="' + j + '"]');
    if (ok) YA.add(j);
    return ok;
  };
  const catDe = id => CAT.find(c => c.id === id);
  const clave = (cat, it) => cat + ':' + it.id;
  const tiene = (cat, item) => item.precio === 0 || P.tiene.includes(clave(cat, item));
  const RAR = { comun: ['COMÚN', 'comun'], raro: ['RARO', 'raro'], epico: ['ÉPICO', 'epico'], legendario: ['LEGENDARIO', 'legendario'] };
  const rareza = it => (!it.precio ? ['', ''] : it.precio >= 20000 ? RAR.legendario : it.precio >= 3000 ? RAR.epico : it.precio >= 800 ? RAR.raro : RAR.comun);
  const videosDe = it => (it.precio >= 20000 ? 0 : it.precio >= 3000 ? VIDEOS_EPICO : VIDEOS_ITEM);      // los legendarios solo con monedas

  /* ---------------- avisos en fila (para que no se pisen) ---------------- */
  const cola = []; let mostrando = false;
  function avisar(msg) {
    if (OJ.Q.has('captura')) return;      // al grabar videos y capturas no salen avisos de logros ni misiones
    cola.push(msg);
    if (mostrando) return;
    const sig = () => { const m = cola.shift(); if (!m) { mostrando = false; return; } mostrando = true; OJ.toast(m); setTimeout(sig, 2700); };
    sig();
  }

  /* ---------------- día nuevo: misiones y racha ---------------- */
  function semillaDia(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return () => { h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
  function revisarDia() {
    const hoy = HOY();
    if (P.dia === hoy) return false;
    P.racha = P.dia === AYER() ? P.racha + 1 : 1;
    P.dia = hoy; P.ads = 0; P.diarioCobrado = false; P.ruletaExtra = 0;
    const r = semillaDia(hoy + P.racha), usados = new Set(), lista = [];
    const pool = MIS.slice().sort(() => r() - 0.5);
    for (const m of pool) { if (lista.length >= 3) break; if (usados.has(m.j) || !jugable(m.j)) continue; usados.add(m.j); lista.push({ id: m.id, n: 0, hecha: false, cobrada: false }); }
    P.mis = lista;
    guardar(); chequearLogros();
    return true;
  }
  const premioDiario = () => Math.min(P.racha, 7) * 20;

  /* ---------------- experiencia, eventos y logros ---------------- */
  function ganarXp(n) {
    const antes = nivel(P.xp).n; P.xp += n; const ahora = nivel(P.xp).n;
    for (let k = antes + 1; k <= ahora; k++) {
      P.monedas += 50 * k;
      avisar(`⭐ ¡Nivel ${k}! Ahora eres «${titulo(k)}» · +${50 * k} 💰`); OJ.snd.gana();
    }
    if (ahora > antes) chequearLogros();
    guardar(); pintarMonedas();
  }
  function valor(ev) { return ev === 'racha' ? P.racha : ev === 'items' ? P.tiene.length : ev === 'nivel' ? nivel(P.xp).n : (P.cont[ev] || 0); }
  function chequearLogros() {
    LOG.forEach(l => {
      if (P.logros.includes(l.id) || valor(l.ev) < l.meta) return;
      P.logros.push(l.id); P.monedas += l.premio; P.xp += 80;
      avisar(`🏅 Logro: ${l.nom} · +${l.premio} 💰`); OJ.snd.punto();
    });
    guardar(); pintarMonedas();
  }
  function evento(ev, n) {
    n = n || 1; revisarDia();
    P.cont[ev] = (P.cont[ev] || 0) + n;
    P.mis.forEach(m => {
      const d = MIS.find(x => x.id === m.id);
      if (!d || d.ev !== ev || m.hecha) return;
      m.n = Math.min(d.meta, m.n + n);
      if (m.n >= d.meta) { m.hecha = true; avisar(`🎯 ¡Misión cumplida! ${d.txt} · reclama ${d.premio} 💰`); }
    });
    chequearLogros();
  }
  function partida(juego, gano) {
    evento('partidas');
    if (gano !== false) { evento(juego + '.gana'); evento('ganadas'); }
    const m = gano === true ? 40 : gano === null ? 25 : 15, xp = gano === true ? 60 : gano === null ? 40 : 25;
    P.monedas += m; guardar(); ganarXp(xp);
    return { monedas: m, xp };
  }

  /* ---------------- anuncio con premio ---------------- */
  function anuncioPremio(alGanar) {
    if (OJ.app && OJ.app.premium) { alGanar(); avisar('★ Premium: premio sin anuncio'); return; }
    if (N && N.showRewarded) {
      window.onNativeReward = ok => { window.onNativeReward = null; if (ok) alGanar(); else OJ.toast('El video aún no está listo. Intenta en un momento.'); };
      try { N.showRewarded(); } catch (e) { OJ.toast('No se pudo abrir el video'); }
      return;
    }
    // en el navegador se simula (la app real muestra el anuncio con premio de AdMob)
    const v = el('div', 'anuncio-sim', '<div><small>Video de prueba</small><b>3</b><span>En la app aquí va el anuncio con premio</span></div>');
    document.body.appendChild(v); let n = 3;
    const it = setInterval(() => { n--; v.querySelector('b').textContent = n; if (n <= 0) { clearInterval(it); v.remove(); alGanar(); } }, 1000);
  }

  /* ---------------- interfaz ---------------- */
  const ruletaLibre = () => { revisarDia(); return P.ruletaDia !== HOY(); };
  function pintarMonedas() {
    document.querySelectorAll('[data-monedas]').forEach(e => { e.textContent = miles(P.monedas); });
    const nv = nivel(P.xp);
    document.querySelectorAll('[data-nivel]').forEach(e => { e.textContent = nv.n; });
    document.querySelectorAll('[data-xp]').forEach(e => { e.style.width = (nv.xp / nv.need * 100).toFixed(0) + '%'; });
    const listas = P.mis.some(m => m.hecha && !m.cobrada) || (P.dia === HOY() && !P.diarioCobrado);
    document.querySelectorAll('[data-punto-mis]').forEach(e => e.classList.toggle('on', listas));
    document.querySelectorAll('[data-punto-rul]').forEach(e => e.classList.toggle('on', P.ruletaDia !== HOY()));
  }
  function sumar(n, txt) {
    P.monedas += n; guardar(); pintarMonedas(); OJ.snd.punto();
    if (txt) avisar(txt);
  }
  function barra(n, meta) { return `<div class="pg-barra"><i style="width:${Math.min(100, n / meta * 100).toFixed(0)}%"></i></div>`; }
  function hoja(html) {
    const v = OJ.app.abrirHoja(html), cerrar = () => OJ.app.cerrarHoja();
    const b = v.querySelector('[data-x="cerrar"]'); if (b) b.onclick = cerrar;
    v.addEventListener('click', e => { if (e.target === v) cerrar(); });
    return v;
  }

  function abrirMisiones() {
    revisarDia(); OJ.audio(); OJ.snd.toque();
    const nv = nivel(P.xp);
    const dias = Array.from({ length: 7 }, (_, i) => `<i class="${i < Math.min(P.racha, 7) ? 'on' : ''}">${i + 1}</i>`).join('');
    const html = `<h2>Misiones de hoy</h2>
      <div class="pg-nivel"><div class="pg-nv">${nv.n}</div><div><b>Nivel ${nv.n} · ${titulo(nv.n)}</b>${barra(nv.xp, nv.need)}<small>${nv.xp} / ${nv.need} de experiencia · juega y cumple misiones para subir</small></div></div>
      <div class="pg-racha"><div><b>🔥 ${P.racha} ${P.racha === 1 ? 'día' : 'días'} seguido${P.racha === 1 ? '' : 's'}</b><small>Entra cada día: el premio sube hasta 140 💰</small></div><div class="pg-dias">${dias}</div></div>
      ${P.diarioCobrado ? '' : `<div class="pg-mis pg-diario"><div class="pg-t">🎁 Premio del día ${Math.min(P.racha, 7)}</div><div class="pg-btns"><button class="btn" data-x="diario">Reclamar ${premioDiario()} 💰</button><button class="btn gris" data-x="diario2">📺 x2</button></div></div>`}
      ${P.mis.map((m, i) => { const d = MIS.find(x => x.id === m.id); if (!d) return ''; return `<div class="pg-mis ${m.cobrada ? 'hecha' : ''}">
        <div class="pg-t">${d.txt}</div><div class="pg-sub">${m.cobrada ? '✔ Cobrada' : m.n + ' / ' + d.meta} · ${d.premio} 💰 · 50 XP</div>${barra(m.n, d.meta)}
        ${m.hecha && !m.cobrada ? `<div class="pg-btns"><button class="btn" data-m="${i}">Reclamar ${d.premio} 💰</button><button class="btn gris" data-m2="${i}">📺 x2</button></div>` : ''}</div>`; }).join('')}
      <button class="btn gris" data-x="ruleta">🎡 Ruleta de la suerte${ruletaLibre() ? ' · ¡gratis hoy!' : ''}</button>
      <h3>Logros · ${P.logros.length} de ${LOG.length}</h3>
      <div class="pg-logros">${LOG.map(l => { const ok = P.logros.includes(l.id), v = Math.min(valor(l.ev), l.meta); return `<div class="${ok ? 'ok' : ''}"><span>${l.ico}</span><b>${l.nom}</b><small>${ok ? '✔ ' + l.premio + ' 💰' : v + ' / ' + l.meta}</small></div>`; }).join('')}</div>
      <button class="btn gris" data-x="cerrar">Cerrar</button>`;
    const v = hoja(html);
    const re = () => { OJ.app.cerrarHoja(); abrirMisiones(); };
    const cobrarDiario = k => { if (P.diarioCobrado) return; P.diarioCobrado = true; sumar(premioDiario() * k, `🎁 +${premioDiario() * k} 💰 · día ${P.racha} seguido`); re(); };
    const b1 = v.querySelector('[data-x="diario"]'), b2 = v.querySelector('[data-x="diario2"]');
    if (b1) b1.onclick = () => cobrarDiario(1);
    if (b2) b2.onclick = () => anuncioPremio(() => cobrarDiario(2));
    v.querySelector('[data-x="ruleta"]').onclick = () => { OJ.app.cerrarHoja(); abrirRuleta(); };
    const cobrar = (i, k) => { const m = P.mis[i], d = MIS.find(x => x.id === m.id); if (!m.hecha || m.cobrada) return; m.cobrada = true; sumar(d.premio * k, `🎯 +${d.premio * k} 💰`); ganarXp(50); re(); };
    v.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => cobrar(+b.dataset.m, 1); });
    v.querySelectorAll('[data-m2]').forEach(b => { b.onclick = () => anuncioPremio(() => cobrar(+b.dataset.m2, 2)); });
  }

  /* ---------------- ruleta de la suerte: un giro gratis al día y hasta 3 más con video ---------------- */
  const RUL = [[50, 20], [100, 14], [25, 22], [300, 4], [75, 18], [150, 9], [40, 20], [500, 1]];
  const RCOL = ['#ff4a5a', '#ffb347', '#ffe14d', '#4ade80', '#38bdf8', '#a78bfa', '#ff7ab0', '#3ee0b0'];
  let giro = 0;
  function abrirRuleta() {
    revisarDia(); OJ.audio(); OJ.snd.toque();
    const libre = ruletaLibre(), extra = RULETA_EXTRA - P.ruletaExtra;
    const fondo = 'conic-gradient(' + RUL.map((_, i) => `${RCOL[i]} ${i * 45}deg ${(i + 1) * 45}deg`).join(',') + ')';
    const html = `<h2>Ruleta de la suerte</h2><p>Un giro gratis cada día. Gira otra vez viendo un video.</p>
      <div class="rul-caja"><div class="rul-flecha">▼</div><div class="rul" style="background:${fondo};transform:rotate(${giro}deg)">
        ${RUL.map((r, i) => `<span style="transform:rotate(${i * 45 + 22.5}deg)"><b>${r[0]}</b></span>`).join('')}</div><div class="rul-centro">💰</div></div>
      ${libre ? '<button class="btn" data-x="girar">¡Girar gratis!</button>' : `<button class="btn ${extra > 0 ? '' : 'gris'}" data-x="girar2">📺 Girar otra vez ${extra > 0 ? '(' + extra + ' hoy)' : '· mañana hay más'}</button>`}
      <button class="btn gris" data-x="cerrar">Cerrar</button>`;
    const v = hoja(html), rueda = v.querySelector('.rul');
    let girando = false;
    const girar = () => {
      if (girando) return; girando = true;
      const total = RUL.reduce((a, r) => a + r[1], 0); let x = Math.random() * total, k = 0;
      while (x >= RUL[k][1]) { x -= RUL[k][1]; k++; }
      const destino = 360 - (k * 45 + 22.5) + (Math.random() - .5) * 30;
      giro += 360 * 6 + ((destino - giro % 360) + 360) % 360;
      rueda.style.transition = 'transform 4.2s cubic-bezier(.12,.75,.12,1)'; rueda.style.transform = `rotate(${giro}deg)`;
      for (let t = 0; t < 26; t++) setTimeout(() => OJ.snd.toque(), 80 + t * t * 6);
      setTimeout(() => {
        P.cont.ruleta = (P.cont.ruleta || 0) + 1;
        sumar(RUL[k][0], `🎡 ¡Ganaste ${RUL[k][0]} 💰!`); OJ.snd.gana(); OJ.destello(RCOL[k], .35); chequearLogros();
        OJ.app.cerrarHoja(); abrirRuleta();
      }, 4400);
    };
    const g1 = v.querySelector('[data-x="girar"]'), g2 = v.querySelector('[data-x="girar2"]');
    if (g1) g1.onclick = () => { P.ruletaDia = HOY(); guardar(); g1.disabled = true; girar(); };
    if (g2) g2.onclick = () => { if (P.ruletaExtra >= RULETA_EXTRA) { OJ.toast('Ya giraste todo hoy. Mañana hay más.'); return; } anuncioPremio(() => { P.ruletaExtra++; guardar(); g2.disabled = true; girar(); }); };
  }

  /* ---------------- tienda de estilos: pestañas por juego, una categoría a la vez y detalle grande al tocar ---------------- */
  let tabTienda = 'billar', scrollTienda = 0;
  const catTab = {};      // categoría elegida en cada juego
  const usaId = c => P.usa[c.id] || c.items[0].id;
  const vista = (c, it, grande) => `<span class="pg-prev ${c.forma || ''} ${grande ? 'grande' : ''}" style="background:${it.css}">${c.forma === 'camisa' ? '' : it.ico || ''}</span>`;
  function abrirTienda(tab) {
    if (tab) { const [j, k] = String(tab).split('.'); tabTienda = j; scrollTienda = 0; if (k) catTab[j] = tab; }
    if (!TABS.some(t => t[0] === tabTienda)) tabTienda = 'billar';
    revisarDia(); OJ.audio();
    const quedan = ADS_DIA - P.ads, vivas = CAT.filter(c => existe(c.juego));
    const total = vivas.reduce((a, c) => a + c.items.length, 0), mios = vivas.reduce((a, c) => a + c.items.filter(i => tiene(c.id, i)).length, 0);
    const cats = CAT.filter(c => c.juego === tabTienda), cat = cats.find(c => c.id === catTab[tabTienda]) || cats[0], pronto = !existe(tabTienda);
    const html = `<h2>Tienda de estilos</h2>
      <div class="pg-saldo"><div>💰 <b data-monedas>${miles(P.monedas)}</b></div><button class="btn ${quedan > 0 ? '' : 'gris'}" data-x="ad">📺 +${AD_PREMIO} 💰 <small>${quedan > 0 ? 'quedan ' + quedan + ' hoy' : 'mañana hay más'}</small></button></div>
      <div class="pg-sub pg-col">Tienes ${mios} de ${total} estilos · toca uno para verlo en grande</div>
      <div class="pg-tabs">${TABS.map(t => { const ya = existe(t[0]); return `<button data-t="${t[0]}" class="${t[0] === tabTienda ? 'on' : ''} ${ya ? '' : 'pronto'}">${t[1]} ${t[2]}${ya ? '' : '<i>pronto</i>'}</button>`; }).join('')}</div>
      ${cats.length > 1 ? `<div class="pg-cats">${cats.map(c => `<button data-cat="${c.id}" class="${c === cat ? 'on' : ''}">${c.nom}<small>${c.items.filter(i => tiene(c.id, i)).length}/${c.items.length}</small></button>`).join('')}</div>` : `<h3>${cat.nom}</h3>`}
      ${pronto ? '<div class="pg-pronto">🚧 <b>Próximamente</b> · este juego llega pronto. Ya puedes mirar sus diseños.</div>' : ''}
      <div class="pg-items">${cat.items.map(it => {
        const tengo = tiene(cat.id, it), usando = usaId(cat) === it.id, r = rareza(it);
        return `<button class="pg-item ${r[1]} ${usando ? 'usando' : ''} ${tengo ? '' : 'bloq'}" data-i="${it.id}">${r[0] ? `<em class="pg-rar ${r[1]}">${r[0]}</em>` : ''}
          ${vista(cat, it)}<b>${it.nom}</b><small>${usando ? '✔ Usando' : tengo ? 'Usar' : pronto ? 'Pronto' : '💰 ' + miles(it.precio)}</small></button>`; }).join('')}</div>
      <p class="pg-nota">Todos los diseños son propios de Juegos de Colombia.</p>
      <button class="btn gris" data-x="cerrar">Cerrar</button>`;
    const v = hoja(html), sh = v.querySelector('.sheet');
    sh.scrollTop = scrollTienda; sh.addEventListener('scroll', () => { scrollTienda = sh.scrollTop; });
    const re = () => { OJ.app.cerrarHoja(); abrirTienda(); };
    const tabs = v.querySelector('.pg-tabs'), on = tabs.querySelector('.on');
    if (on) tabs.scrollLeft = Math.max(0, on.offsetLeft - tabs.clientWidth / 2 + on.offsetWidth / 2);      // la pestaña elegida queda a la vista
    v.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { tabTienda = b.dataset.t; scrollTienda = 0; OJ.snd.toque(); re(); }; });
    v.querySelectorAll('[data-cat]').forEach(b => { b.onclick = () => { catTab[tabTienda] = b.dataset.cat; OJ.snd.toque(); re(); }; });
    v.querySelector('[data-x="ad"]').onclick = () => {
      if (P.ads >= ADS_DIA) { OJ.toast('Ya viste los videos de monedas de hoy. Mañana hay más.'); return; }
      anuncioPremio(() => { P.ads++; sumar(AD_PREMIO, `📺 +${AD_PREMIO} 💰`); re(); });
    };
    v.querySelectorAll('.pg-item').forEach(b => { b.onclick = () => abrirItem(cat, cat.items.find(x => x.id === b.dataset.i)); });
    return v;
  }
  /* Detalle de un estilo: vista grande, rareza y botón «Usar» o «Comprar» (o desbloquear con videos, menos los legendarios) */
  function abrirItem(c, it) {
    OJ.snd.toque();
    const k = clave(c.id, it), r = rareza(it), tengo = tiene(c.id, it), usando = usaId(c) === it.id, pronto = !existe(c.juego);
    const nv = videosDe(it), vids = P.vid[k] || 0, falta = Math.max(0, it.precio - P.monedas);
    const botones = usando ? '<button class="btn verde apagado">✔ Lo tienes puesto</button>'
      : tengo ? '<button class="btn verde" data-x="usar">Usar</button>'
      : pronto ? '<button class="btn gris apagado">🚧 Próximamente</button><p class="pg-nota">Lo podrás comprar cuando llegue el juego.</p>'
      : `<button class="btn ${falta ? 'gris' : ''}" data-x="comprar">Comprar por 💰 ${miles(it.precio)}</button>${falta ? `<p class="pg-falta">Te faltan ${miles(falta)} 💰 · cumple misiones, gira la ruleta o mira videos</p>` : ''}
        ${nv ? `<div class="pg-vids ${nv > 5 ? 'muchos' : ''}">${Array.from({ length: nv }, (_, i) => `<i class="${i < vids ? 'on' : ''}">${i < vids ? '✔' : '📺'}</i>`).join('')}</div>
        <button class="btn verde" data-x="video">📺 Ver video para desbloquear (${vids}/${nv})</button>` : '<p class="pg-solo">👑 Legendario: solo se consigue con monedas</p>'}`;
    const html = `<div class="pg-det ${r[1]}">${vista(c, it, true)}
      ${r[0] ? `<em class="pg-rar ${r[1]}">${r[0]}</em>` : ''}<h2>${it.nom}</h2><p>${it.d || c.nom + ' · diseño propio'}</p></div>
      ${botones}
      <button class="btn gris" data-x="volver">Volver a la tienda</button>`;
    const v = hoja(html);
    const volver = () => { OJ.app.cerrarHoja(); abrirTienda(); };
    const desbloquear = como => {
      P.tiene.push(k); P.usa[c.id] = it.id; delete P.vid[k]; guardar();
      OJ.snd.gana(); OJ.destello(r[1] === 'legendario' ? '#ffd34d' : r[1] === 'epico' ? '#c050ff' : '#ffd34d', r[1] === 'legendario' ? .6 : .35);
      avisar(`🛍️ ¡Desbloqueaste ${it.nom}${como}! Ya lo tienes puesto`); chequearLogros(); volver();
    };
    v.querySelector('[data-x="volver"]').onclick = volver;
    const bU = v.querySelector('[data-x="usar"]'), bC = v.querySelector('[data-x="comprar"]'), bV = v.querySelector('[data-x="video"]');
    if (bU) bU.onclick = () => { OJ.snd.toque(); P.usa[c.id] = it.id; guardar(); volver(); };
    if (bC) bC.onclick = () => {
      if (P.monedas < it.precio) { OJ.snd.falla(); OJ.toast(`Te faltan ${miles(it.precio - P.monedas)} 💰 · cumple misiones, gira la ruleta o mira videos`); return; }
      P.monedas -= it.precio; pintarMonedas(); desbloquear('');
    };
    if (bV) bV.onclick = () => anuncioPremio(() => {
      P.vid[k] = (P.vid[k] || 0) + 1; guardar();
      if (P.vid[k] >= nv) desbloquear(' con videos');
      else { OJ.snd.punto(); avisar(`📺 Video ${P.vid[k]} de ${nv} para ${it.nom}`); OJ.app.cerrarHoja(); abrirItem(c, it); }
    });
  }

  /* Premio diario al abrir la app (una vez al día) */
  function diario() {
    const nuevo = revisarDia();
    if (OJ.Q.has('captura') || OJ.Q.has('juego')) return;
    if (P.nuevo) { P.nuevo = false; guardar(); setTimeout(() => avisar('🎁 Regalo de bienvenida: 200 💰 para la tienda de estilos'), 900); }
    if (nuevo || !P.diarioCobrado) setTimeout(() => { if (OJ.app.pantalla === 'inicio' && !document.querySelector('.velo')) abrirMisiones(); }, 1200);
  }

  OJ.prog = { evento, partida, abrirMisiones, abrirTienda, abrirRuleta, diario, pintarMonedas, anuncioPremio, miles,
    estilo(cat) {      // el diseño puesto; con «compat», lo que el juego ya sabe dibujar (el diseño de verdad queda en «diseno» y «dibujo»)
      const c = catDe(cat); if (!c) return null; const id = P.usa[cat] || c.items[0].id, it = c.items.find(i => i.id === id) || c.items[0];
      return it.compat ? Object.assign({}, it, it.compat, { diseno: it.id, dibujo: it.patron || (it.t && it.t.patron) }) : it;
    },
    rareza, existe,
    nivel: () => nivel(P.xp), titulo,
    get monedas() { return P.monedas; }, datos: P, CAT, MIS, LOG };
})();
