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
 * Cada estilo se desbloquea con monedas o viendo 5 videos con premio. Con Premium no hay anuncio: el premio se da igual.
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
  const ADS_DIA = 8, AD_PREMIO = 100, VIDEOS_ITEM = 5, RULETA_EXTRA = 3;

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
    { id: 'mete50', ev: 'billar.mete', meta: 50, nom: 'Taco fino', ico: '🎱', premio: 200 },
    { id: 'caram20', ev: 'billar.carambola', meta: 20, nom: 'Maestro de carambola', ico: '🎳', premio: 250 },
    { id: 'come25', ev: 'parques.come', meta: 25, nom: 'Come fichas', ico: '😋', premio: 200 },
    { id: 'cielo40', ev: 'parques.cielo', meta: 40, nom: 'Camino al cielo', ico: '☁️', premio: 200 },
    { id: 'domino20', ev: 'domino.domino', meta: 20, nom: 'Duro del dominó', ico: '🁫', premio: 200 },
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

  /* ---------------- tienda: todo es diseño propio ---------------- */
  const bola = (a, b, c) => `radial-gradient(circle at 34% 30%, #fff 0 5%, ${a} 9% 42%, ${b} 72%, ${c} 100%)`;
  const lisa = (a, b) => `linear-gradient(135deg,${a},${b})`;
  const CAT = [
    { id: 'billar.bolas', juego: 'billar', nom: 'Bolas de billar', items: [
      { id: 'clasicas', nom: 'Clásicas', precio: 0, css: bola('#f2c21a', '#b48a08', '#4a3800') },
      { id: 'galaxia', nom: 'Galaxia', precio: 900, d: 'Nebulosas y estrellas; la blanca es una luna con cráteres', css: 'radial-gradient(circle at 34% 30%, #fff 0 4%, #c58cff 6%, #6a3df0 22%, #1b0d55 55%, #05030f 100%)' },
      { id: 'lava', nom: 'Lava', precio: 900, d: 'Roca volcánica con grietas que brillan', css: 'radial-gradient(circle at 42% 38%, #ffd27a 0 8%, #ff6a1a 16%, #7a1205 38%, #1a0604 70%, #050202 100%)' },
      { id: 'neon', nom: 'Neón', precio: 1100, d: 'Negras con anillos de luz', css: 'radial-gradient(circle, #0c0c14 0 36%, #3ff3ff 38% 44%, #ff3ad0 46% 52%, #0c0c14 54%)' },
      { id: 'oro', nom: 'Oro y obsidiana', precio: 1400, d: 'Vetas de oro sobre piedra oscura', css: 'radial-gradient(circle at 34% 30%, #fff6d0 0 6%, #f0c75a 12%, #a8781c 40%, #2a1c06 78%, #000 100%)' },
      { id: 'cristal', nom: 'Cristal', precio: 1200, d: 'Transparentes, con reflejos', css: 'radial-gradient(circle at 34% 30%, rgba(255,255,255,.95) 0 7%, rgba(150,230,255,.6) 14% 50%, rgba(40,110,190,.85) 100%)' },
      { id: 'carnaval', nom: 'Carnaval', precio: 1000, d: 'Confeti y serpentinas de colores', css: 'radial-gradient(circle at 30% 30%,#fff 0 4%,transparent 5%),conic-gradient(#ff4a5a,#ffe14d,#4ade80,#38bdf8,#a78bfa,#ff4a5a)' },
      { id: 'marmol', nom: 'Mármol', precio: 1000, d: 'Piedra pulida con vetas', css: 'radial-gradient(circle at 34% 30%,#fff 0 6%,#e9e6e0 20%,#9a948a 70%,#4a463e)' },
    ] },
    { id: 'billar.pano', juego: 'billar', nom: 'Paño de la mesa', items: [
      { id: 'clasico', nom: 'Clásico', precio: 0, css: lisa('#1c9a5a', '#0f6a3a') },
      { id: 'azul', nom: 'Azul real', precio: 300, color: '#1b4fb0', css: lisa('#2a62cc', '#123a88') },
      { id: 'vino', nom: 'Vino tinto', precio: 300, color: '#7a1630', css: lisa('#9a1e3e', '#5a0e22') },
      { id: 'morado', nom: 'Morado', precio: 350, color: '#5a2a9a', css: lisa('#6e36b8', '#3e1a70') },
      { id: 'negro', nom: 'Negro', precio: 450, color: '#1c1d22', css: lisa('#2c2d34', '#0e0f12') },
      { id: 'turquesa', nom: 'Caribe', precio: 400, color: '#0f8c8c', css: lisa('#16b0b0', '#0a6464') },
      { id: 'rosa', nom: 'Rosado', precio: 400, color: '#b0306a', css: lisa('#cc4a86', '#7a1a48') },
      { id: 'arena', nom: 'Arena', precio: 400, color: '#a8854a', css: lisa('#c9a466', '#806030') },
    ] },
    { id: 'billar.taco', juego: 'billar', nom: 'Taco', items: [
      { id: 'clasico', nom: 'Arce', precio: 0, css: 'linear-gradient(90deg,#ecd6aa 0 55%,#1d7a52 55% 62%,#3a160a 62%)' },
      { id: 'carbono', nom: 'Carbono', precio: 500, t: { arce: '#2a2b2f', culata: '#0b0b0d', puntas: '#d0202f', agarre: '#18181b', virola: '#c9ccd2' }, css: 'linear-gradient(90deg,#2a2b2f 0 55%,#d0202f 55% 62%,#0b0b0d 62%)' },
      { id: 'dorado', nom: 'Dorado', precio: 700, t: { arce: '#ecd08a', culata: '#1a1208', puntas: '#d4a838', agarre: '#3a2a10', virola: '#e8c060' }, css: 'linear-gradient(90deg,#ecd08a 0 55%,#d4a838 55% 62%,#1a1208 62%)' },
      { id: 'neon', nom: 'Neón', precio: 650, t: { arce: '#1a1a26', culata: '#0f0f18', puntas: '#ff3ad0', agarre: '#16343a', virola: '#3ff3ff' }, css: 'linear-gradient(90deg,#1a1a26 0 55%,#ff3ad0 55% 62%,#3ff3ff 62% 66%,#0f0f18 66%)' },
      { id: 'guayacan', nom: 'Guayacán', precio: 600, t: { arce: '#6a2a14', culata: '#2a0e06', puntas: '#f5c518', agarre: '#1a120c', virola: '#d4a838' }, css: 'linear-gradient(90deg,#6a2a14 0 55%,#f5c518 55% 62%,#2a0e06 62%)' },
      { id: 'hielo', nom: 'Hielo', precio: 650, t: { arce: '#d8f0ff', culata: '#1a3a6a', puntas: '#3ac0ff', agarre: '#0e2240', virola: '#ffffff' }, css: 'linear-gradient(90deg,#d8f0ff 0 55%,#3ac0ff 55% 62%,#1a3a6a 62%)' },
      { id: 'llamas', nom: 'Fuego', precio: 900, d: 'Llamas pintadas a mano en el cuerpo', t: { arce: '#f1e2c4', culata: '#120604', puntas: '#ff3a0a', agarre: '#1a0a06', virola: '#d4a838', patron: 'llamas' }, css: 'linear-gradient(0deg,#3a0a04 0 30%,#ff3a0a 30% 50%,#ff8a1a 50% 65%,#ffd34d 65% 75%,#120604 75%)' },
      { id: 'galaxia', nom: 'Galaxia', precio: 1000, d: 'Nebulosas y estrellas en todo el cuerpo', t: { arce: '#e8e4f4', culata: '#0a0620', puntas: '#6a3df0', agarre: '#120a2a', virola: '#c58cff', patron: 'galaxia' }, css: 'radial-gradient(circle at 30% 30%,#fff 0 2px,transparent 3px) 0 0/12px 12px,radial-gradient(circle at 60% 50%,#ff5ad2,#2a0f6a 50%,#05030f)' },
      { id: 'rayo', nom: 'Rayo', precio: 800, d: 'Relámpagos de neón', t: { arce: '#d8dde6', culata: '#0b0f1e', puntas: '#3ff3ff', agarre: '#0b0f1e', virola: '#3ff3ff', patron: 'rayo' }, css: 'linear-gradient(135deg,#0b0f1e 0 40%,#3ff3ff 40% 46%,#0b0f1e 46% 60%,#3ff3ff 60% 64%,#0b0f1e 64%)' },
      { id: 'tricolor', nom: 'Tricolor', precio: 600, d: 'Anillos amarillo, azul y rojo', t: { arce: '#ecd6aa', culata: '#1a1208', puntas: '#fcd116', agarre: '#101830', virola: '#e8c060', patron: 'tricolor' }, css: 'linear-gradient(90deg,#fcd116 0 50%,#003893 50% 75%,#ce1126 75%)' },
      { id: 'diamantes', nom: 'Diamantes', precio: 1200, d: 'Incrustaciones de nácar con filo dorado', t: { arce: '#efe2c8', culata: '#140c08', puntas: '#ffffff', agarre: '#140c08', virola: '#d4a838', patron: 'diamantes' }, css: 'linear-gradient(45deg,transparent 40%,#e8f4ff 40% 60%,transparent 60%) 0 0/16px 16px,linear-gradient(-45deg,transparent 40%,#e8f4ff 40% 60%,transparent 60%) 0 0/16px 16px,#140c08' },
    ] },
    { id: 'bolirana.rana', juego: 'bolirana', nom: 'La rana', items: [
      { id: 'verde', nom: 'Rana verde', precio: 0, css: 'radial-gradient(circle at 40% 35%,#7ad04a,#2f7a1c)', ico: '🐸' },
      { id: 'dorada', nom: 'Rana dorada', precio: 800, d: 'Como la rana dorada del Pacífico colombiano', css: 'radial-gradient(circle at 40% 35%,#fff0a8,#e0a823 55%,#7a5208)', ico: '🐸' },
      { id: 'dardo', nom: 'Rana dardo azul', precio: 700, d: 'Azul eléctrico con manchas negras', css: 'radial-gradient(circle at 30% 30%,#111 0 10%,transparent 11%),radial-gradient(circle at 70% 60%,#111 0 12%,transparent 13%),radial-gradient(circle at 45% 40%,#3a8af5,#0d2f8a)', ico: '🐸' },
      { id: 'neon', nom: 'Rana neón', precio: 1000, d: 'Sus manchas brillan en la oscuridad', css: 'radial-gradient(circle at 35% 35%,#39ff6a 0 8%,transparent 9%),radial-gradient(circle at 65% 55%,#39ff6a 0 9%,transparent 10%),radial-gradient(circle,#1a1d24,#050608)', ico: '🐸' },
      { id: 'arcoiris', nom: 'Rana arcoíris', precio: 1100, css: 'conic-gradient(#ff4a5a,#ffb347,#ffe14d,#4ade80,#38bdf8,#a78bfa,#ff4a5a)', ico: '🐸' },
      { id: 'lava', nom: 'Rana de lava', precio: 1200, d: 'Grietas encendidas y ojos de fuego', css: 'radial-gradient(circle at 45% 40%,#ffb347 0 6%,#ff4a1a 14%,#3a0a05 45%,#0a0303)', ico: '🐸' },
      { id: 'cristal', nom: 'Rana de cristal', precio: 1300, css: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.95) 0 8%,rgba(160,235,255,.55) 20%,rgba(60,140,200,.75))', ico: '🐸' },
      { id: 'esmeralda', nom: 'Rana esmeralda', precio: 1500, d: 'Tallada en esmeralda colombiana', css: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.9) 0 7%,#5af0a0 18%,#0a8a4a 60%,#03401f)', ico: '🐸' },
      { id: 'cromo', nom: 'Rana robot', precio: 1200, d: 'Cromada como un espejo', css: 'radial-gradient(circle at 35% 30%,#fff 0 8%,#d8dde3 20%,#6a7078 60%,#2a2e34)', ico: '🐸' },
      { id: 'cebra', nom: 'Rana cebra', precio: 900, css: 'repeating-linear-gradient(100deg,#f4f4f4 0 7px,#111 7px 12px)', ico: '🐸' },
      { id: 'carnaval', nom: 'Rana de carnaval', precio: 1000, d: 'Amarilla con confeti de colores', css: 'radial-gradient(circle at 30% 30%,#ff3a5a 0 9%,transparent 10%),radial-gradient(circle at 70% 40%,#3a7bff 0 9%,transparent 10%),radial-gradient(circle at 50% 75%,#2ecc71 0 9%,transparent 10%),#ffd23a', ico: '🐸' },
    ] },
    { id: 'bolirana.bola', juego: 'bolirana', nom: 'Bolas de la bolirana', items: [
      { id: 'acero', nom: 'Acero', precio: 0, css: bola('#e8ecef', '#9aa3ab', '#4a5058') },
      { id: 'cobre', nom: 'Cobre', precio: 300, color: 0xd98a52, css: bola('#f2a878', '#b8642c', '#4a2008') },
      { id: 'negra', nom: 'Cromo negro', precio: 400, color: 0x2a2c30, css: bola('#6a6e76', '#24262a', '#050506') },
      { id: 'rosa', nom: 'Oro rosado', precio: 500, color: 0xf0a8a0, css: bola('#ffd0c8', '#d9827a', '#6a2a24') },
      { id: 'esmeralda', nom: 'Esmeralda', precio: 500, color: 0x2ecc71, css: bola('#9af0c0', '#2ecc71', '#0a4a24') },
      { id: 'azul', nom: 'Azul anodizado', precio: 450, color: 0x3a7bd5, css: bola('#9ac4ff', '#3a7bd5', '#0e2a5a') },
    ] },
    { id: 'bolirana.mesa', juego: 'bolirana', nom: 'Color de la mesa', items: [
      { id: 'roja', nom: 'Roja', precio: 0, color: '#b8231f', css: lisa('#d0302a', '#8a1a16') },
      { id: 'azul', nom: 'Azul', precio: 350, color: '#1e4fb0', css: lisa('#2a62cc', '#123a88') },
      { id: 'verde', nom: 'Verde', precio: 350, color: '#1f7a45', css: lisa('#28995a', '#145a32') },
      { id: 'morada', nom: 'Morada', precio: 400, color: '#5a2a9a', css: lisa('#6e36b8', '#3e1a70') },
      { id: 'negra', nom: 'Negra y oro', precio: 600, color: '#18181c', css: lisa('#2c2d34', '#0e0f12') },
    ] },
    { id: 'tejo.camisa', juego: 'tejo', nom: 'Camiseta del tejo', items: [
      { id: 'tricolor', nom: 'Tricolor', precio: 0, css: 'linear-gradient(#f5cc10 0 70%,#0c3b93 70% 85%,#cf142b 85%)', ico: '👕' },
      { id: 'cafetera', nom: 'Cafetera', precio: 500, c: ['#5a3622', '#2f8a3c', '#f3e2c0', '#f3e2c0'], patron: 'franjas', css: 'repeating-linear-gradient(90deg,#5a3622 0 14px,#2f8a3c 14px 18px,#f3e2c0 18px 20px)', ico: '👕' },
      { id: 'caribe', nom: 'Caribe', precio: 500, c: ['#14aebf', '#ffffff', '#0b4a7a', '#ffffff'], patron: 'olas', css: 'radial-gradient(circle at 50% 120%,transparent 40%,#fff 41% 46%,transparent 47%) 0 0/24px 14px,#14aebf', ico: '👕' },
      { id: 'selva', nom: 'Selva', precio: 600, c: ['#2d6b2f', '#1a4a1e', '#7ac04a', '#f2e85a'], patron: 'hojas', css: 'radial-gradient(ellipse 8px 4px at 30% 30%,#7ac04a 90%,transparent),radial-gradient(ellipse 8px 4px at 70% 70%,#1a4a1e 90%,transparent),#2d6b2f', ico: '👕' },
      { id: 'silletera', nom: 'Silletera', precio: 650, c: ['#f6efe2', '#d0202f', '#f5b70a', '#d0202f'], patron: 'flores', css: 'radial-gradient(circle at 30% 30%,#d0202f 0 5px,transparent 6px),radial-gradient(circle at 70% 65%,#f5b70a 0 5px,transparent 6px),radial-gradient(circle at 60% 25%,#7a3ad0 0 4px,transparent 5px),#f6efe2', ico: '👕' },
      { id: 'ruana', nom: 'Ruana', precio: 600, c: ['#7a2230', '#2a1a40', '#e8c890', '#f5e6c8'], patron: 'ruana', css: 'repeating-linear-gradient(0deg,#7a2230 0 8px,#2a1a40 8px 11px,#e8c890 11px 13px)', ico: '👕' },
      { id: 'neon', nom: 'Neón', precio: 800, c: ['#121218', '#ff3ad0', '#3ff3ff', '#3ff3ff'], patron: 'rayos', css: 'repeating-linear-gradient(135deg,#121218 0 10px,#ff3ad0 10px 12px,#121218 12px 20px,#3ff3ff 20px 22px)', ico: '👕' },
      { id: 'oro', nom: 'Oro ancestral', precio: 1000, c: ['#161010', '#e8b84a', '#8a5a14', '#e8b84a'], patron: 'ancestral', css: 'repeating-linear-gradient(45deg,#161010 0 6px,#e8b84a 6px 8px),#161010', ico: '👕' },
      { id: 'pollera', nom: 'Pollera de cumbia', precio: 700, c: ['#fbf7ef', '#d0202f', '#f5b70a', '#1e56c9'], patron: 'pollera', css: 'repeating-linear-gradient(0deg,#fbf7ef 0 8px,#d0202f 8px 11px,#fbf7ef 11px 18px,#f5b70a 18px 21px,#fbf7ef 21px 28px,#1e56c9 28px 31px)', ico: '👕' },
      { id: 'tigre', nom: 'Tigrillo', precio: 800, c: ['#f08a1c', '#1a1008', '#ffd08a', '#1a1008'], patron: 'tigre', css: 'repeating-linear-gradient(80deg,#f08a1c 0 9px,#1a1008 9px 12px),#f08a1c', ico: '👕' },
      { id: 'galaxia', nom: 'Galaxia', precio: 900, c: ['#0b0a2a', '#6a3df0', '#ff6ad0', '#ffffff'], patron: 'galaxia', css: 'radial-gradient(circle at 30% 30%,#fff 0 1px,transparent 2px) 0 0/10px 10px,radial-gradient(circle at 60% 50%,#6a3df0,#0b0a2a)', ico: '👕' },
      { id: 'arcoiris', nom: 'Arcoíris', precio: 750, c: ['#ffffff', '#ff4a5a', '#38bdf8', '#2a1a40'], patron: 'arcoiris', css: 'repeating-linear-gradient(135deg,#ff4a5a 0 6px,#ffb347 6px 12px,#ffe14d 12px 18px,#4ade80 18px 24px,#38bdf8 24px 30px,#a78bfa 30px 36px)', ico: '👕' },
    ] },
    { id: 'tejo.tejo', juego: 'tejo', nom: 'El tejo', items: [
      { id: 'acero', nom: 'Acero', precio: 0, color: 0xc3c8ce, css: bola('#e8ecef', '#a8aeb6', '#4a5058') },
      { id: 'oro', nom: 'Oro', precio: 700, color: 0xe8b84a, css: bola('#fff0b0', '#e0a823', '#6a4808') },
      { id: 'cobre', nom: 'Cobre', precio: 450, color: 0xd98a52, css: bola('#f2a878', '#b8642c', '#4a2008') },
      { id: 'negro', nom: 'Hierro negro', precio: 500, color: 0x2a2c30, css: bola('#6a6e76', '#24262a', '#050506') },
      { id: 'esmeralda', nom: 'Esmeralda', precio: 800, color: 0x2ecc71, css: bola('#9af0c0', '#2ecc71', '#0a4a24') },
    ] },
    { id: 'bolo.bola', juego: 'bolo', nom: 'Bola del bolo', items: [
      { id: 'aluminio', nom: 'Aluminio', precio: 0, css: bola('#e8ecef', '#a8aeb6', '#4a5058') },
      { id: 'cobre', nom: 'Cobre', precio: 350, color: 0xd98a52, css: bola('#f2a878', '#b8642c', '#4a2008') },
      { id: 'oro', nom: 'Oro', precio: 800, color: 0xe8b84a, css: bola('#fff0b0', '#e0a823', '#6a4808') },
      { id: 'negra', nom: 'Hierro negro', precio: 450, color: 0x2a2c30, css: bola('#6a6e76', '#24262a', '#050506') },
      { id: 'roja', nom: 'Roja', precio: 450, color: 0xc62828, css: bola('#ff9a9a', '#c62828', '#4a0808') },
    ] },
    { id: 'bolo.palos', juego: 'bolo', nom: 'Los palos', items: [
      { id: 'madera', nom: 'Madera', precio: 0, css: 'linear-gradient(90deg,#c62828 0 14%,#d9a066 14% 86%,#c62828 86%)' },
      { id: 'rojiblanco', nom: 'Rojo y blanco', precio: 400, css: 'repeating-linear-gradient(90deg,#f4f1ea 0 10px,#d0202f 10px 18px)' },
      { id: 'tricolor', nom: 'Tricolor', precio: 600, css: 'linear-gradient(90deg,#f5cc10 0 50%,#0c3b93 50% 75%,#cf142b 75%)' },
      { id: 'neon', nom: 'Neón', precio: 1000, d: 'Palos negros con bandas que brillan', css: 'linear-gradient(90deg,#3ff3ff 0 12%,#14161e 12% 88%,#ff3ad0 88%)' },
      { id: 'oro', nom: 'Oro', precio: 1200, d: 'Palos dorados de campeonato', css: 'linear-gradient(90deg,#1a1208 0 10%,#e8b84a 10% 90%,#1a1208 90%)' },
    ] },
    { id: 'parques.fichas', juego: 'parques', nom: 'Fichas del parqués', items: [
      { id: 'laca', nom: 'Laca', precio: 0, css: 'radial-gradient(circle at 35% 30%,#fff 0 6%,#f5c518 12%,#a07a00)' },
      { id: 'metal', nom: 'Metálicas', precio: 450, css: 'radial-gradient(circle at 35% 30%,#fff 0 10%,#c9ccd2 20%,#3a3d44)' },
      { id: 'neon', nom: 'Neón', precio: 600, css: 'radial-gradient(circle,#ffffff 0 10%,#3ff3ff 24%,#0a3a5a 70%)' },
      { id: 'cristal', nom: 'Cristal', precio: 700, css: 'radial-gradient(circle at 35% 30%,rgba(255,255,255,.95) 0 8%,rgba(255,120,160,.5) 30%,rgba(140,30,80,.8))' },
      { id: 'perla', nom: 'Perla', precio: 650, css: 'radial-gradient(circle at 35% 30%,#fff 0 10%,#f4e8f0 25%,#c9b8d8 60%,#8a7a9a)' },
      { id: 'mate', nom: 'Mate', precio: 350, css: 'radial-gradient(circle at 40% 35%,#f0c84a,#b08a10)' },
    ] },
    { id: 'domino.fichas', juego: 'domino', nom: 'Fichas del dominó', items: [
      { id: 'marfil', nom: 'Marfil', precio: 0, color: 0xf1e9d5, css: 'linear-gradient(#f6f0e0,#ddd2b8)' },
      { id: 'jade', nom: 'Jade', precio: 400, color: 0xa8e6c4, css: 'linear-gradient(#c4f2d8,#6cbf94)' },
      { id: 'coral', nom: 'Coral', precio: 400, color: 0xffbcaa, css: 'linear-gradient(#ffd6c8,#e8907a)' },
      { id: 'hielo', nom: 'Hielo', precio: 450, color: 0xc4e6ff, css: 'linear-gradient(#e0f2ff,#8cc4ee)' },
      { id: 'oro', nom: 'Oro', precio: 900, color: 0xf3d27a, metal: true, css: 'linear-gradient(#fff0b0,#d9a82a)' },
      { id: 'rosa', nom: 'Rosa', precio: 400, color: 0xffc8dc, css: 'linear-gradient(#ffe0ec,#f09ab8)' },
      { id: 'lila', nom: 'Lila', precio: 400, color: 0xd8c8ff, css: 'linear-gradient(#ece4ff,#a890e8)' },
    ] },
  ];
  const TABS = [['billar', '🎱 Billar'], ['bolirana', '🐸 Bolirana'], ['bolo', '🎳 Bolo'], ['tejo', '🎯 Tejo'], ['parques', '🎲 Parqués'], ['domino', '🁫 Dominó']];
  const catDe = id => CAT.find(c => c.id === id);
  const clave = (cat, it) => cat + ':' + it.id;
  const tiene = (cat, item) => item.precio === 0 || P.tiene.includes(clave(cat, item));
  const rareza = it => (it.precio >= 1000 ? ['ÉPICO', 'epico'] : it.precio >= 600 ? ['RARO', 'raro'] : it.precio > 0 ? ['COMÚN', 'comun'] : ['', '']);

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
    for (const m of pool) { if (lista.length >= 3) break; if (usados.has(m.j)) continue; usados.add(m.j); lista.push({ id: m.id, n: 0, hecha: false, cobrada: false }); }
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

  /* ---------------- tienda de estilos ---------------- */
  let tabTienda = 'billar', scrollTienda = 0;
  function abrirTienda(tab) {
    if (tab) { tabTienda = tab; scrollTienda = 0; }
    revisarDia(); OJ.audio();
    const quedan = ADS_DIA - P.ads;
    const total = CAT.reduce((a, c) => a + c.items.length, 0), mios = CAT.reduce((a, c) => a + c.items.filter(i => tiene(c.id, i)).length, 0);
    const html = `<h2>Tienda de estilos</h2>
      <div class="pg-saldo"><div>💰 <b data-monedas>${miles(P.monedas)}</b></div><button class="btn ${quedan > 0 ? '' : 'gris'}" data-x="ad">📺 +${AD_PREMIO} 💰 <small>${quedan > 0 ? 'quedan ' + quedan + ' hoy' : 'mañana hay más'}</small></button></div>
      <div class="pg-sub pg-col">Tienes ${mios} de ${total} estilos · desbloquea con monedas o viendo ${VIDEOS_ITEM} videos</div>
      <div class="pg-tabs">${TABS.map(t => `<button data-t="${t[0]}" class="${t[0] === tabTienda ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
      ${CAT.filter(c => c.juego === tabTienda).map(c => `<h3>${c.nom}</h3><div class="pg-items">${c.items.map(it => {
        const tengo = tiene(c.id, it), usando = (P.usa[c.id] || c.items[0].id) === it.id, r = rareza(it), vids = P.vid[clave(c.id, it)] || 0;
        return `<button class="pg-item ${usando ? 'usando' : ''} ${tengo ? '' : 'bloq'} ${r[1]}" data-c="${c.id}" data-i="${it.id}">
          ${r[0] && !tengo ? `<em class="pg-rar ${r[1]}">${r[0]}</em>` : ''}
          <span class="pg-prev" style="background:${it.css}">${it.ico || ''}</span><b>${it.nom}</b>
          <small>${usando ? '✔ Usando' : tengo ? 'Usar' : '💰 ' + miles(it.precio)}</small>${!tengo ? `<i class="pg-vid">📺 ${vids}/${VIDEOS_ITEM}</i>` : ''}</button>`; }).join('')}</div>`).join('')}
      <p class="pg-nota">Todos los diseños son propios de Juegos de Colombia.</p>
      <button class="btn gris" data-x="cerrar">Cerrar</button>`;
    const v = hoja(html), sh = v.querySelector('.sheet');
    sh.scrollTop = scrollTienda; sh.addEventListener('scroll', () => { scrollTienda = sh.scrollTop; });
    const re = () => { OJ.app.cerrarHoja(); abrirTienda(); };
    v.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { tabTienda = b.dataset.t; scrollTienda = 0; OJ.snd.toque(); re(); }; });
    v.querySelector('[data-x="ad"]').onclick = () => {
      if (P.ads >= ADS_DIA) { OJ.toast('Ya viste los videos de monedas de hoy. Mañana hay más.'); return; }
      anuncioPremio(() => { P.ads++; sumar(AD_PREMIO, `📺 +${AD_PREMIO} 💰`); re(); });
    };
    v.querySelectorAll('.pg-item').forEach(b => {
      b.onclick = () => {
        const c = catDe(b.dataset.c), it = c.items.find(x => x.id === b.dataset.i);
        if (tiene(c.id, it)) { OJ.snd.toque(); P.usa[c.id] = it.id; guardar(); re(); return; }
        abrirItem(c, it);
      };
    });
    return v;
  }
  /* Detalle de un estilo bloqueado: comprarlo con monedas o desbloquearlo viendo 5 videos */
  function abrirItem(c, it) {
    OJ.snd.toque();
    const k = clave(c.id, it), vids = P.vid[k] || 0, r = rareza(it), falta = Math.max(0, it.precio - P.monedas);
    const html = `<div class="pg-det"><span class="pg-prev grande" style="background:${it.css}">${it.ico || ''}</span>
      ${r[0] ? `<em class="pg-rar ${r[1]}">${r[0]}</em>` : ''}<h2>${it.nom}</h2><p>${it.d || c.nom + ' · diseño propio'}</p></div>
      <button class="btn ${falta ? 'gris' : ''}" data-x="comprar">Comprar por 💰 ${miles(it.precio)}${falta ? ' · te faltan ' + miles(falta) : ''}</button>
      <div class="pg-vids">${Array.from({ length: VIDEOS_ITEM }, (_, i) => `<i class="${i < vids ? 'on' : ''}">${i < vids ? '✔' : '📺'}</i>`).join('')}</div>
      <button class="btn verde" data-x="video">📺 Ver video para desbloquear (${vids}/${VIDEOS_ITEM})</button>
      <button class="btn gris" data-x="volver">Volver a la tienda</button>`;
    const v = hoja(html);
    const volver = () => { OJ.app.cerrarHoja(); abrirTienda(); };
    const desbloquear = como => {
      P.tiene.push(k); P.usa[c.id] = it.id; delete P.vid[k]; guardar();
      OJ.snd.gana(); OJ.destello('#ffd34d', .35); avisar(`🛍️ ¡Desbloqueaste ${it.nom}${como}! Ya lo tienes puesto`); chequearLogros(); volver();
    };
    v.querySelector('[data-x="volver"]').onclick = volver;
    v.querySelector('[data-x="comprar"]').onclick = () => {
      if (P.monedas < it.precio) { OJ.snd.falla(); OJ.toast(`Te faltan ${miles(it.precio - P.monedas)} 💰 · cumple misiones, gira la ruleta o mira videos`); return; }
      P.monedas -= it.precio; pintarMonedas(); desbloquear('');
    };
    v.querySelector('[data-x="video"]').onclick = () => anuncioPremio(() => {
      P.vid[k] = (P.vid[k] || 0) + 1; guardar();
      if (P.vid[k] >= VIDEOS_ITEM) desbloquear(' con videos');
      else { OJ.snd.punto(); avisar(`📺 Video ${P.vid[k]} de ${VIDEOS_ITEM} para ${it.nom}`); OJ.app.cerrarHoja(); abrirItem(c, it); }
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
    estilo(cat) { const c = catDe(cat); if (!c) return null; const id = P.usa[cat] || c.items[0].id; return c.items.find(i => i.id === id) || c.items[0]; },
    nivel: () => nivel(P.xp), titulo,
    get monedas() { return P.monedas; }, datos: P, CAT, MIS, LOG };
})();
