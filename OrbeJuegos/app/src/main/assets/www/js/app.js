/*
 * Juegos de Colombia — menú (tejo, rana, bolirana, bolo, billar, coca, canicas, parqués, dominó, lotería y cartas), opciones de partida,
 * pausa, final, ajustes y puente con Android. Un juego cuyo archivo todavía no está cargado sale en el menú como «Pronto».
 * Puente nativo (window.AndroidJuegos, opcional): adBreak(), share(texto), openUrl(url), buyPremium(),
 * manageSubscription(), isPremium(), vibrate(ms). Android llama a onNativePremium(bool, precio), orbeToast(msg) y orbeBack().
 */
(function () {
  'use strict';
  const { el, store } = OJ;
  const N = OJ.N;
  const app = OJ.app = { pantalla: 'inicio', premium: false, precio: '' };
  const POLITICA = 'https://github.com/andersonnavas244-sudo/orbe/blob/main/politicas/privacidad-orbe-juegos.md';
  try { app.premium = !!(N && N.isPremium && N.isPremium()); } catch (e) { /* */ }
  window.onNativePremium = function (p, precio) { app.premium = !!p; if (precio) app.precio = precio; if (app.pantalla === 'inicio') inicio(); };

  const REGLAS_BILLAR = {
    bola8: '<b>Bola 8</b> · mete tus 7 bolas: lisas (1 a 7) o rayadas (9 a 15), según la primera que metas. Al final mete la <b>negra</b> y ganas.<br><b>Falta</b>: meter la blanca, no tocar bola o pegarle primero a una que no es tuya. Si metes la negra antes de tiempo, pierdes.',
    bola9: '<b>Bola 9</b> · pégale siempre primero a la bola más baja de la mesa. Gana quien meta la <b>9</b>, aunque sea de rebote.<br><b>Falta</b>: meter la blanca o no pegarle primero a la más baja. Pasa el turno.',
    libre: '<b>Carambola libre</b> · tu bola debe tocar las otras dos. Cada carambola vale un punto y sigues tacando.',
    tres: '<b>Tres bandas</b> · tu bola toca las otras dos y, antes de la segunda, pega en <b>3 bandas o más</b>. Cada carambola vale un punto y sigues tacando.'
  };
  const stats = Object.assign({ tejo: { g: 0, p: 0 }, bolirana: { g: 0, p: 0 }, bolo: { g: 0, p: 0 }, billar: { g: 0, p: 0 }, parques: { g: 0, p: 0 }, domino: { g: 0, p: 0 } }, store.get('stats', {}));
  ['rana', 'coca', 'canicas', 'cartas', 'loteria'].forEach(j => { if (!stats[j]) stats[j] = { g: 0, p: 0 }; });
  const REGLAS_CARTAS = {
    chinchon: '<b>Chinchón</b> · 7 cartas: robas y tiras. Junta <b>escaleras</b> del mismo palo o <b>grupos</b> del mismo número. <b>Cierra</b> cuando te sobren 5 o menos; los demás suman lo que les sobra. Quien pasa de 100 queda fuera. Las 7 en escalera: <b>¡chinchón!</b>',
    carga: '<b>Carga montón</b> · tira del <b>mismo palo</b> o del <b>mismo número</b>; si no puedes, <b>carga</b> del mazo. <b>As</b>: cambia el palo · <b>2</b>: el siguiente carga 2 · <b>Rey</b>: salta al siguiente. Gana quien se quede sin cartas.',
    21: '<b>Veintiuna</b> · contra la casa, con 100 <b>fichas de juego</b> (no es plata de verdad). Pide cartas para acercarte a <b>21</b> sin pasarte; la casa pide hasta 17. Son 10 manos: gana quien termine con más fichas.'
  };
  const RIV_CARTAS = { chinchon: [[1, '1 rival'], [2, '2 rivales'], [3, '3 rivales']], carga: [[1, '1 rival'], [2, '2 rivales'], [3, '3 rivales']], 21: [[1, 'Solo tú', 'y la casa'], [2, '+1 jugador'], [3, '+2 jugadores']] };
  const prefs = store.get('prefs', { v: 2, tejo: { modo: 'ia', dif: 1, meta: 27 }, billar: { modo: 'bola8', rival: 'ia', dif: 1, meta: 10 } });
  if (!prefs.parques) prefs.parques = { modo: 'ia', n: 4, dif: 1, reglas: 'colombiano' };
  if (!prefs.parques.reglas) prefs.parques.reglas = 'colombiano';
  if (!prefs.bolirana) prefs.bolirana = { modo: 'ia', dif: 1, meta: 1000 };
  if (!prefs.bolo) prefs.bolo = { modo: 'ia', dif: 1, meta: 15 };
  if (!stats.bolo) stats.bolo = { g: 0, p: 0 };
  if (!stats.bolirana) stats.bolirana = { g: 0, p: 0 };
  if (!prefs.domino) prefs.domino = { modo: '1v1', dif: 1, meta: 100 };
  if (!prefs.domino.modo) prefs.domino.modo = prefs.domino.n === 4 ? 'todos' : '1v1';
  if (!(prefs.v >= 2)) { prefs.v = 2; prefs.billar.modo = 'bola8'; }      // llegaron bola 8 y bola 9: se estrenan con el pool
  if (!REGLAS_BILLAR[prefs.billar.modo]) prefs.billar.modo = 'bola8';
  if (!prefs.rana) prefs.rana = { modo: 'ia', dif: 1, meta: 1000 };
  if (!prefs.coca) prefs.coca = { modo: 'clasico', dif: 1 };
  if (!prefs.canicas) prefs.canicas = { modo: 'ia', dif: 1, canicas: 3 };
  if (!prefs.cartas) prefs.cartas = { juego: 'chinchon', rivales: 1, dif: 1 };
  if (!REGLAS_CARTAS[prefs.cartas.juego]) prefs.cartas.juego = 'chinchon';
  if (!prefs.loteria) prefs.loteria = { modo: 'lleno', tam: 4, rivales: 2, dif: 1 };
  const JUEGOS = [['tejo', 'Tejo', 'Revienta las mechas', 'Mecha · Moñona'], ['rana', 'Rana', 'De argollas', 'Boca · Molino · Puentes'],
    ['bolirana', 'Bolirana', 'Embócala en la rana', 'Rana 100 · Molino · Puentes'], ['bolo', 'Bolo criollo', 'Tumba los tres palos', 'Por el aire · Rodando'],
    ['billar', 'Billar', 'Pool y carambola', 'Bola 8 · Bola 9 · 3 bandas'],
    ['coca', 'Coca', 'Ensártala en el palo', 'Sencilla · Maromas'], ['canicas', 'Canicas', 'Sácalas del círculo', 'Piquis · Tingazo'],
    ['parques', 'Parqués', 'De 2 a 4 jugadores', 'Pares · Cárcel · Cielo'], ['domino', 'Dominó', 'Doble seis', 'Dominó · Tranca'],
    ['loteria', 'Lotería', 'De figuras', 'Línea · Cartón lleno'], ['cartas', 'Cartas', 'Baraja española', 'Chinchón · Carga · 21']];
  const CATEGORIAS = [['De tienda', 'los de la tienda del barrio', ['tejo', 'rana', 'bolirana', 'bolo', 'billar']],
    ['De la calle', 'los del patio y el andén', ['coca', 'canicas']], ['De mesa', 'tablero, fichas y cartas', ['parques', 'domino', 'loteria', 'cartas']]];
  const NUEVOS = ['rana', 'coca', 'canicas', 'loteria', 'cartas'];
  const NOMBRE_J = { tejo: 'Tejo 3D', bolirana: 'Bolirana 3D', bolo: 'Bolo criollo 3D', billar: 'Billar 3D', parques: 'Parqués 3D', domino: 'Dominó 3D',
    rana: 'Rana 3D', coca: 'Coca 3D', canicas: 'Canicas 3D', cartas: 'Cartas 3D', loteria: 'Lotería 3D' };
  /* cada juego y la función que lo crea; si su archivo aún no llegó, la tarjeta dice «Pronto» y no abre */
  const CTOR = { tejo: 'Tejo', bolirana: 'Bolirana', bolo: 'Bolo', billar: 'Billar', parques: 'Parques', domino: 'Domino',
    rana: 'Rana', coca: 'Coca', canicas: 'Canicas', cartas: 'Cartas', loteria: 'Loteria' };
  const jugable = j => !!CTOR[j] && typeof OJ[CTOR[j]] === 'function';
  app.jugable = jugable; app.juegos = JUEGOS.map(x => x[0]);
  let hoja = null;
  function cerrarHoja() { if (hoja) { hoja.remove(); hoja = null; } OJ.pausado = false; }
  function abrirHoja(html, centro) {
    cerrarHoja();
    hoja = el('div', 'velo' + (centro ? ' centro' : ''), '<div class="sheet">' + html + '</div>');
    OJ.ui.appendChild(hoja); return hoja;
  }
  app.abrirHoja = abrirHoja; app.cerrarHoja = cerrarHoja;
  function limpiar() { cerrarHoja(); OJ.ui.querySelectorAll('.home').forEach(e => e.remove()); OJ.granFuera(); }

  /* ---------------- inicio ---------------- */
  function inicio() {
    limpiar(); app.pantalla = 'inicio';
    if (!OJ.juego || !OJ.juego.demo) { const g = OJ.Tejo({ demo: true, meta: 1e9, nombre: prefs.tejo.nombre, num: prefs.tejo.num }); g.demo = true; OJ.setGame(g); }
    const h = el('div', 'home', `
      <div class="home-top">
        <button class="ht-mon" data-a="tienda" aria-label="Monedas">💰 <b data-monedas>${OJ.prog.miles(OJ.prog.monedas)}</b></button>
        <button class="ht-nv" data-a="misiones" aria-label="Nivel">⭐ <b data-nivel>${OJ.prog.nivel().n}</b><i class="ht-xp"><i data-xp></i></i></button>
        <button class="ht-ic" data-a="misiones" aria-label="Misiones">🎯<b class="punto" data-punto-mis></b></button>
        <button class="ht-ic" data-a="ruleta" aria-label="Ruleta de la suerte">🎡<b class="punto" data-punto-rul></b></button>
        <button class="ht-ic" data-a="tienda" aria-label="Tienda de estilos">🛍️</button>
      </div>
      <div class="franja"><i></i><i></i><i></i></div>
      <div class="logo">Juegos de <b>Colombia</b></div>
      <div class="lema">${JUEGOS.length} juegos colombianos en 3D</div>
      <div class="cats">${CATEGORIAS.map(c => `<h4 class="cat-t">${c[0]}<small>${c[1]}</small></h4>
        <div class="cards">${c[2].map(id => JUEGOS.find(x => x[0] === id)).map(x => { const ya = jugable(x[0]); return `
        <button class="card ${x[0]}${ya ? '' : ' pronto'}" data-j="${x[0]}">${!ya ? '<span class="card-pronto">PRONTO</span>' : NUEVOS.includes(x[0]) && !stats[x[0]].g && !stats[x[0]].p ? '<span class="card-nuevo">NUEVO</span>' : ''}<div class="card-img" style="background-image:url(img/${x[0]}.jpg)"></div>
          <div class="card-b"><div class="card-t">${x[1]}</div><div class="card-s">${x[2]}</div><div class="card-e">${stats[x[0]].g ? '🏆 Ganadas: ' + stats[x[0]].g : x[3]}</div></div></button>`; }).join('')}
        </div>`).join('')}
      </div>
      <div class="home-bot"><button data-a="ajustes">⚙ Ajustes</button>${app.premium ? '' : '<button class="oro" data-a="premium">★ Sin anuncios</button>'}</div>`);
    OJ.ui.appendChild(h);
    h.querySelectorAll('.card').forEach(c => { c.onclick = () => { OJ.audio(); OJ.snd.toque(); if (jugable(c.dataset.j)) opciones(c.dataset.j); else OJ.toast('¡Muy pronto! Este juego ya casi llega'); }; });
    const cats = h.querySelector('.cats'); cats.scrollTop = app.scrollInicio || 0; cats.addEventListener('scroll', () => { app.scrollInicio = cats.scrollTop; }, { passive: true });
    h.querySelector('[data-a="ajustes"]').onclick = ajustes;
    h.querySelectorAll('[data-a="misiones"]').forEach(b => { b.onclick = () => OJ.prog.abrirMisiones(); });
    h.querySelector('[data-a="ruleta"]').onclick = () => OJ.prog.abrirRuleta();
    h.querySelectorAll('[data-a="tienda"]').forEach(b => { b.onclick = () => { OJ.snd.toque(); OJ.prog.abrirTienda(); }; });
    OJ.prog.pintarMonedas();
    const p = h.querySelector('[data-a="premium"]'); if (p) p.onclick = premium;
  }
  app.inicio = inicio;

  /* ---------------- opciones de partida ---------------- */
  function segmento(titulo, clave, ops, val) {
    return (titulo ? `<h3>${titulo}</h3>` : '') + `<div class="seg" data-k="${clave}">` + ops.map(o => `<button data-v="${o[0]}" class="${String(o[0]) === String(val) ? 'on' : ''}">${o[1]}${o[2] ? '<small>' + o[2] + '</small>' : ''}</button>`).join('') + '</div>';
  }
  function opciones(j) {
    const p = prefs[j];
    const html = j === 'tejo' ? `
      <h2>Tejo 3D</h2><p>Lanza el tejo a la cancha de greda y revienta las mechas del bocín.</p>
      <div class="reglas"><b>Mecha 3</b> · revientas una mecha<br><b>Embocinada 6</b> · el tejo queda dentro del bocín<br><b>Moñona 9</b> · revientas la mecha y quedas en el bocín<br><b>Mano 1</b> · si nadie revienta, gana el tejo más cercano</div>
      ${segmento('Jugadores', 'modo', [['ia', '1 jugador', 'contra la máquina'], ['2j', '2 jugadores', 'en el mismo celular']], p.modo)}
      <h3>Tu camiseta</h3>
      <div class="camiseta"><input data-c="nombre" maxlength="12" placeholder="Tu nombre" autocomplete="off"><input data-c="num" type="number" min="1" max="99" placeholder="10" inputmode="numeric"></div>
      <div class="camiseta" data-r="otro"><input data-c="nombre2" maxlength="12" placeholder="Nombre del rival" autocomplete="off"><input data-c="num2" type="number" min="1" max="99" placeholder="7" inputmode="numeric"></div>
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      ${segmento('Partida a', 'meta', [[9, '9', 'rápida'], [15, '15'], [27, '27', 'tradicional']], p.meta)}
      <button class="btn" data-x="jugar">Jugar</button>` : j === 'bolo' ? `
      <h2>Bolo criollo 3D</h2><p>Tumba los tres palos de madera al fondo de la pista de arena.</p>
      <div class="reglas"><b>Por el aire</b> · como el tejo: cuentan todos los palos que caigan<br><b>Rodando</b> · como el bowling: solo cuentan de adelante hacia atrás en la ida; el rebote del matachero no vale<br>Cada palo vale <b>1</b> · el que abre la ronda es el <b>postor</b> y el que la cierra, el <b>matador</b> · el ganador se lleva <b>el camuro</b></div>
      ${segmento('Jugadores', 'modo', [['ia', '1 jugador', 'contra la máquina'], ['2j', '2 jugadores', 'en el mismo celular']], p.modo)}
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      ${segmento('Chico a', 'meta', [[9, '9', 'rápido'], [15, '15', 'tradicional'], [21, '21', 'largo']], p.meta)}
      <button class="btn" data-x="jugar">Jugar</button>` : j === 'bolirana' ? `
      <h2>Bolirana 3D</h2><p>Lanza las bolas a la mesa y embócalas en la boca de la rana.</p>
      <div class="reglas"><b>Rana 100</b> · la bola entra por la boca de la rana<br><b>Molino 50</b> · el disco que gira en la mitad<br><b>Puentes 30</b> · entra rodando por debajo del arco<br>Huecos de <b>5 a 40</b> · 6 bolas por turno; si entran las 6, <b>+50</b></div>
      ${segmento('Jugadores', 'modo', [['ia', '1 jugador', 'contra la máquina'], ['2j', '2 jugadores', 'en el mismo celular']], p.modo)}
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      ${segmento('Partida a', 'meta', [[500, '500', 'rápida'], [1000, '1.000', 'tradicional'], [1500, '1.500', 'larga']], p.meta)}
      <button class="btn verde" data-x="jugar">Jugar</button>` : j === 'parques' ? `
      <h2>Parqués 3D</h2>
      <div class="reglas">Cada dado mueve por separado · cae sobre un rival fuera de seguro y <b>te lo comes</b> (+20) · al cielo +10 · dos fichas iguales hacen <b>barrera</b> · lleva tus 4 fichas al <b>cielo</b>.</div>
      ${segmento('Modo', 'modo', [['ia', 'Contra la máquina', 'tú eres amarillo'], ['local', 'Con amigos', 'en el mismo celular']], p.modo)}
      ${segmento('Jugadores', 'n', [[2, '2'], [3, '3'], [4, '4']], p.n)}
      ${segmento('Reglas', 'reglas', [['colombiano', 'Parqués', 'sales con pares'], ['parchis', 'Parchís', 'sales con un 5']], p.reglas)}
      <div data-r="dif">${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}</div>
      <button class="btn" data-x="jugar">Jugar</button>` : j === 'domino' ? `
      <h2>Dominó 3D</h2>
      <div class="reglas">Doble seis · pon una ficha que case con una punta · gana la mano quien se quede sin fichas (<b>¡dominó!</b>) o quien sume menos si se <b>tranca</b>, y se lleva los puntos de los demás.</div>
      ${segmento('Modo', 'modo', [['1v1', '1 contra 1', 'con pozo'], ['parejas', 'Parejas', '2 contra 2'], ['todos', 'Todos', '4 jugadores']], p.modo)}
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      ${segmento('Partida a', 'meta', [[50, '50', 'rápida'], [100, '100', 'tradicional']], p.meta)}
      <button class="btn" data-x="jugar">Jugar</button>` : j === 'rana' ? `
      <h2>Rana 3D</h2><p>Lanza las argollas a la rana de bronce y embócalas en su boca.</p>
      <div class="reglas"><b>Boca 500</b> · la argolla entra por la boca de la rana<br><b>Molino 200</b> · <b>Puentes 150</b> · huecos de 10 a 100 · sobre la mesa 5<br>6 argollas por turno · la casilla de la suerte vale <b>doble</b> · 3 seguidas en casilla <b>+100</b></div>
      ${segmento('Jugadores', 'modo', [['ia', '1 jugador', 'contra la máquina'], ['2j', '2 jugadores', 'en el mismo celular']], p.modo)}
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      ${segmento('Partida a', 'meta', [[1000, '1.000', 'rápida'], [2000, '2.000', 'tradicional'], [3000, '3.000', 'larga']], p.meta)}
      <button class="btn verde" data-x="jugar">Jugar</button>` : j === 'coca' ? `
      <h2>Coca 3D</h2><p>Dale el tirón a la coca y que caiga ensartada en el palo.</p>
      <div class="reglas"><b>Sencilla 10</b> · <b>1 maroma 30</b> · <b>2 maromas 80</b> · <b>3 maromas 200</b><br>Si ensartas seguido los puntos se multiplican (hasta <b>x5</b>) · un fallo corta el combo</div>
      ${segmento('Modo', 'modo', [['clasico', 'Clásico', '3 fallos y se acaba'], ['reto', 'Reto', '60 segundos']], p.modo)}
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      <button class="btn" data-x="jugar">Jugar</button>` : j === 'canicas' ? `
      <h2>Canicas 3D</h2><p>Desde la raya, impulsa tu canica con el dedo y saca las del círculo de tiza.</p>
      <div class="reglas">Toca tu <b>tirito</b> y jálalo hacia atrás como una cauchera · las canicas que saques son <b>tuyas</b> y sigues tirando · si tu tirito queda adentro, tienes que sacarlo · cuando el círculo queda vacío gana quien tenga <b>más</b></div>
      ${segmento('Jugadores', 'modo', [['ia', '1 jugador', 'contra la máquina'], ['2j', '2 jugadores', 'en el mismo celular']], p.modo)}
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      ${segmento('Canicas de cada uno', 'canicas', [[3, '3', 'rápida'], [5, '5', 'larga']], p.canicas || 3)}
      <button class="btn" data-x="jugar">Jugar</button>` : j === 'cartas' ? `
      <h2>Cartas 3D</h2><p>Baraja española, como en la casa de la abuela.</p>
      <h3>Juego</h3>${segmento('', 'juego', [['chinchon', 'Chinchón', 'escaleras'], ['carga', 'Carga montón', 'tira y carga'], ['21', 'Veintiuna', 'contra la casa']], p.juego)}
      <div class="reglas" data-r="reglas" style="margin-top:10px">${REGLAS_CARTAS[p.juego]}</div>
      <div data-r="rivales">${segmento('Rivales', 'rivales', RIV_CARTAS[p.juego], p.rivales)}</div>
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      <button class="btn" data-x="jugar">Jugar</button>` : j === 'loteria' ? `
      <h2>Lotería 3D</h2><p>El cantor saca las figuras: márcalas en tu cartón y grita <b>¡Lotería!</b></p>
      <div class="reglas">Toca las figuras que van saliendo · marcar una que no ha salido da <b>3 s de penalidad</b> · gana quien complete primero y toque <b>¡Lotería!</b></div>
      ${segmento('Gana con', 'modo', [['linea', 'Línea', 'fila, columna o diagonal'], ['lleno', 'Cartón lleno', 'todas las figuras']], p.modo)}
      ${segmento('Cartón', 'tam', [[4, '4 × 4', '16 figuras'], [5, '5 × 5', '25 figuras']], p.tam)}
      ${segmento('Rivales', 'rivales', [[1, '1'], [2, '2'], [3, '3']], p.rivales)}
      ${segmento('Dificultad', 'dif', [[0, 'Fácil', 'canta despacio'], [1, 'Normal'], [2, 'Difícil', 'canta rápido']], p.dif)}
      <button class="btn" data-x="jugar">Jugar</button>` : `
      <h2>Billar 3D</h2>
      <h3>Juego</h3>
      <div class="juegos">${segmento('', 'modo', [['bola8', 'Bola 8', 'pool clásico'], ['bola9', 'Bola 9', 'rápido']], p.modo)}
      ${segmento('', 'modo', [['libre', 'Carambola libre', 'sin troneras'], ['tres', 'Tres bandas', 'para expertos']], p.modo)}</div>
      <div class="reglas" data-r="reglas">${REGLAS_BILLAR[p.modo]}</div>
      ${segmento('Jugadores', 'rival', [['ia', '1 jugador', 'contra El Profe'], ['2j', '2 jugadores', 'en el mismo celular']], p.rival)}
      ${segmento('Dificultad', 'dif', [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], p.dif)}
      <div data-r="meta">${segmento('Partida a', 'meta', [[5, '5 puntos'], [10, '10 puntos'], [20, '20 puntos']], p.meta)}</div>
      <button class="btn verde" data-x="jugar">Jugar</button>`;
    const v = abrirHoja(html + '<button class="btn gris" data-x="cerrar">Volver</button>');
    const reglas = v.querySelector('[data-r="reglas"]'), meta = v.querySelector('[data-r="meta"]');
    const verModo = () => {
      if (j === 'cartas') {
        v.querySelector('[data-r="reglas"]').innerHTML = REGLAS_CARTAS[p.juego];
        const r = v.querySelector('[data-r="rivales"]'); r.innerHTML = segmento('Rivales', 'rivales', RIV_CARTAS[p.juego], p.rivales); atar(r);
      }
      if (j === 'parques') v.querySelector('[data-r="dif"]').classList.toggle('oculto', p.modo === 'local');
      if (j === 'tejo') v.querySelector('[data-r="otro"]').classList.toggle('oculto', p.modo === 'ia');
      if (j !== 'billar') return; reglas.innerHTML = REGLAS_BILLAR[p.modo]; meta.classList.toggle('oculto', p.modo === 'bola8' || p.modo === 'bola9'); };
    verModo();
    v.querySelectorAll('.camiseta input').forEach(inp => {      // nombre y número de la camiseta (se guardan en el celular)
      const k = inp.dataset.c; inp.value = p[k] || '';
      inp.addEventListener('input', () => {
        if (k.startsWith('num')) { const n = Math.max(0, Math.min(99, parseInt(inp.value, 10) || 0)); inp.value = n || ''; p[k] = n || ''; }
        else { inp.value = inp.value.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü0-9 .'-]/g, ''); p[k] = inp.value.trim(); }
        store.set('prefs', prefs);
      });
    });
    function atar(raiz) {
      raiz.querySelectorAll('.seg button').forEach(b => {
        b.onclick = () => {
          const k = b.parentNode.dataset.k, val = b.dataset.v; p[k] = /^\d+$/.test(val) && k !== 'juego' ? +val : val;
          // una misma opción puede estar repartida en varias filas (los 4 juegos del billar): se limpian todas
          v.querySelectorAll('.seg[data-k="' + k + '"] button').forEach(x => x.classList.toggle('on', x === b)); store.set('prefs', prefs); OJ.snd.toque();
          if (k === 'modo' || k === 'juego') verModo();
        };
      });
    }
    atar(v);
    v.querySelector('[data-x="jugar"]').onclick = () => app.jugar(j, Object.assign({}, p));
    v.querySelector('[data-x="cerrar"]').onclick = cerrarHoja;
    v.addEventListener('click', e => { if (e.target === v) cerrarHoja(); });
  }
  app.opciones = opciones;
  app.jugar = function (j, opt) {
    if (!jugable(j)) { OJ.toast('¡Muy pronto! Este juego ya casi llega'); return inicio(); }
    limpiar(); app.pantalla = j; OJ.audio();
    OJ.setGame(OJ[CTOR[j]](opt));
  };

  /* ---------------- pausa ---------------- */
  app.pausa = function (game) {
    OJ.snd.toque();
    const v = abrirHoja(`<h2>Pausa</h2>
      <button class="btn" data-x="seguir">Seguir jugando</button>
      <button class="btn gris" data-x="reiniciar">Empezar de nuevo</button>
      <button class="btn gris" data-x="salir">Salir al menú</button>
      <div class="opc" style="margin-top:12px"><span>Sonido</span><button class="sw ${OJ.cfg.sonido ? 'on' : ''}" data-c="sonido" aria-label="Sonido"></button></div>
      <div class="opc"><span>Vibración</span><button class="sw ${OJ.cfg.vibrar ? 'on' : ''}" data-c="vibrar" aria-label="Vibración"></button></div>`, true);
    OJ.pausado = true;
    interruptores(v);
    v.querySelector('[data-x="seguir"]').onclick = cerrarHoja;
    v.querySelector('[data-x="reiniciar"]').onclick = () => { cerrarHoja(); game.reiniciar(); };
    v.querySelector('[data-x="salir"]').onclick = () => { cerrarHoja(); anuncio(); inicio(); };
  };
  function interruptores(v) {
    v.querySelectorAll('.sw').forEach(s => { s.onclick = () => { const k = s.dataset.c; OJ.cfg[k] = !OJ.cfg[k]; s.classList.toggle('on', OJ.cfg[k]); OJ.guardarCfg(); if (OJ.cfg[k]) { k === 'sonido' ? OJ.snd.toque() : OJ.vib(40); } }; });
  }

  /* ---------------- final de partida ---------------- */
  app.final = function (r) {
    if (r.gano != null) { const s = stats[r.juego]; r.gano ? s.g++ : s.p++; store.set('stats', stats); }
    const premio = OJ.prog.partida(r.juego, r.gano);
    const JN = { bola8: 'Bola 8', bola9: 'Bola 9', libre: 'Carambola libre', tres: 'Tres bandas' }, o = r.opt || {};
    const juegoN = r.juego === 'billar' ? JN[o.modo] || '' : r.juego === 'cartas' ? { chinchon: 'Chinchón', carga: 'Carga montón', 21: 'Veintiuna' }[o.juego] || ''
      : r.juego === 'loteria' ? (o.modo === 'linea' ? 'Línea' : 'Cartón lleno') + ' · ' + (o.tam === 5 ? '5 × 5' : '4 × 4') : r.juego === 'coca' ? (o.modo === 'reto' ? 'Reto de 60 s' : 'Clásico') : '';
    let marc, resumen;
    if (r.filas) {        // parqués y dominó: de 2 a 4 jugadores en lista
      marc = '<div class="final-l">' + r.filas.map(f => `<div class="${f.gana ? 'gana' : ''}">${f.cara ? OJ.avatar(f.cara, f.color, 'chico') : '<i style="background:' + f.color + '"></i>'}<span>${f.nombre}</span><b>${f.valor}</b>${f.gana ? '<em>🏆</em>' : ''}</div>`).join('') + '</div>';
      resumen = r.resumen || r.titulo;
    } else {
      const m = r.marcador, num = typeof m[0][1] === 'number';      // en pool llega [[nombre,'🏆'],[nombre,'–']]
      const lado = x => `<div class="${!num && x[1] !== '🏆' ? 'pierde' : ''}">${x[1]}<small>${x[0]}</small></div>`;
      const quien = m[0][1] === '🏆' ? m[0][0] : m[1][0];
      resumen = num ? m[0][0] + ' ' + m[0][1] + ' – ' + m[1][1] + ' ' + m[1][0] : (quien === 'Tú' ? '¡Gané una partida de ' + juegoN + '!' : 'Ganó ' + quien + ' una partida de ' + juegoN);
      marc = `<div class="final-m${num ? '' : ' pool'}">${lado(m[0])}<div class="sep">${num ? '–' : 'vs'}</div>${lado(m[1])}</div>`;
    }
    const ICONO = { tejo: '🎯', bolirana: '🐸', bolo: '🎳', billar: '🎱', parques: '🎲', domino: '👏', rana: '⭕', coca: '🪀', canicas: '🔮', cartas: '🃏', loteria: '🎟️' };
    setTimeout(() => {
      const v = abrirHoja(`<div class="centro-t"><div class="final-copa">${r.gano === false ? ICONO[r.juego] : '🏆'}</div><h2>${r.titulo}</h2>${juegoN ? '<div class="final-j">' + juegoN + '</div>' : ''}
        ${marc}<div class="final-mon">+${premio.monedas} 💰 · +${premio.xp} XP <small>nivel ${OJ.prog.nivel().n}</small></div></div>
        <button class="btn ${r.juego === 'billar' ? 'verde' : ''}" data-x="otra">Revancha</button>
        <button class="btn gris" data-x="compartir">Compartir resultado</button>
        <button class="btn gris" data-x="salir">Menú</button>`, true);
      v.querySelector('[data-x="otra"]').onclick = () => { cerrarHoja(); anuncio(); app.jugar(r.juego, r.opt); };
      v.querySelector('[data-x="salir"]').onclick = () => { cerrarHoja(); anuncio(); inicio(); };
      v.querySelector('[data-x="compartir"]').onclick = () => {
        const t = ICONO[r.juego] + ' ' + NOMBRE_J[r.juego] + ' · ' + resumen + '\nJuega tejo, rana, billar, parqués, dominó, cartas, lotería y más en tu celular: Juegos de Colombia';
        try { if (N && N.share) N.share(t); else if (navigator.share) navigator.share({ text: t }); else OJ.toast(resumen); } catch (e) { /* */ }
      };
    }, 1300);
  };
  function anuncio() { try { if (N && N.adBreak && !app.premium) N.adBreak(); } catch (e) { /* */ } }

  /* ---------------- ajustes y premium ---------------- */
  function ajustes() {
    OJ.audio(); OJ.snd.toque();
    const v = abrirHoja(`<h2>Ajustes</h2>
      <div class="opc"><span>Sonido</span><button class="sw ${OJ.cfg.sonido ? 'on' : ''}" data-c="sonido" aria-label="Sonido"></button></div>
      <div class="opc"><span>Vibración</span><button class="sw ${OJ.cfg.vibrar ? 'on' : ''}" data-c="vibrar" aria-label="Vibración"></button></div>
      <h3>Tus partidas contra la máquina</h3>
      <div class="estad">${JUEGOS.map(x => `<div><span>${x[1]}</span><b>${stats[x[0]].g}</b><small>ganadas</small><b>${stats[x[0]].p}</b><small>perdidas</small></div>`).join('')}</div>
      ${app.premium ? '<button class="btn gris" data-x="sub">Administrar suscripción</button>' : '<button class="btn" data-x="premium">★ Quitar anuncios</button>'}
      <button class="btn gris" data-x="politica">Política de privacidad</button>
      <button class="btn gris" data-x="creditos">Créditos</button>
      <button class="btn gris" data-x="cerrar">Cerrar</button>`);
    interruptores(v);
    const b = (x, f) => { const e = v.querySelector('[data-x="' + x + '"]'); if (e) e.onclick = f; };
    b('cerrar', cerrarHoja); b('premium', premium); b('creditos', creditos);
    b('sub', () => { try { N && N.manageSubscription && N.manageSubscription(); } catch (e) { /* */ } });
    b('politica', () => { try { if (N && N.openUrl) N.openUrl(POLITICA); else window.open(POLITICA, '_blank'); } catch (e) { /* */ } });
    v.addEventListener('click', e => { if (e.target === v) cerrarHoja(); });
  }
  /* créditos: las licencias CC-BY piden nombrar a los autores dentro de la app */
  function creditos() {
    const v = abrirHoja(`<h2>Créditos</h2>
      <p><b>Música</b><br>«Gunma-chan Gambol» por Yubatake (CC-BY 4.0) · «Deliciously Sour» por Matthew Pablo, www.matthewpablo.com (CC-BY 3.0) ·
      «Forest Ambience» (CC0). Fuente: OpenGameArt.org</p>
      <p><b>Sonidos</b><br>Kenney (kenney.nl) y OpenGameArt.org, licencia CC0.</p>
      <p><b>Texturas</b><br>Poly Haven y ambientCG, licencia CC0.</p>
      <p><b>Personajes y animaciones</b><br>Mixamo (Adobe). Animaciones adicionales: Quaternius (CC0).</p>
      <p><b>Juegos de Colombia</b> · hecho en Colombia 🇨🇴</p>
      <button class="btn gris" data-x="cerrar">Cerrar</button>`);
    const c = v.querySelector('[data-x="cerrar"]'); if (c) c.onclick = cerrarHoja;
    v.addEventListener('click', e => { if (e.target === v) cerrarHoja(); });
  }
  function premium() {
    const v = abrirHoja(`<h2>Juega sin anuncios</h2><p>Con Premium quitas todos los anuncios y apoyas que sigamos haciendo juegos colombianos.</p>
      <div class="reglas"><b>${app.precio || '$9.000 COP al mes'}</b><br>Se renueva cada mes. Puedes cancelar cuando quieras desde Google Play.</div>
      <button class="btn" data-x="comprar">Quitar anuncios</button><button class="btn gris" data-x="cerrar">Ahora no</button>`);
    v.querySelector('[data-x="comprar"]').onclick = () => { try { if (N && N.buyPremium) N.buyPremium(); else OJ.toast('Disponible en la app de Google Play'); } catch (e) { /* */ } cerrarHoja(); };
    v.querySelector('[data-x="cerrar"]').onclick = cerrarHoja;
    v.addEventListener('click', e => { if (e.target === v) cerrarHoja(); });
  }

  /* ---------------- botón atrás de Android ---------------- */
  window.orbeBack = function () {
    if (hoja) { cerrarHoja(); return true; }
    if (app.pantalla !== 'inicio') { if (OJ.juego && OJ.juego.st && OJ.juego.st.fin) inicio(); else app.pausa(OJ.juego); return true; }
    return false;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.pantalla !== 'inicio' && !hoja && OJ.juego && !(OJ.juego.st && OJ.juego.st.fin)) app.pausa(OJ.juego); });

  /* ---------------- arranque ---------------- */
  function arrancar() {
    OJ.iniciar();
    const q = OJ.Q.get('juego');
    if (prefs[q] && NOMBRE_J[q] && jugable(q)) {
      const o = Object.assign({}, prefs[q]);
      ['modo', 'rival', 'reglas'].forEach(k => { if (OJ.Q.get(k)) o[k] = OJ.Q.get(k); });
      ['dif', 'meta', 'n', 'rivales', 'tam', 'canicas'].forEach(k => { if (OJ.Q.get(k)) o[k] = +OJ.Q.get(k); });
      if (OJ.Q.get('tipo')) o.juego = OJ.Q.get('tipo');            // cartas: ?juego=cartas&tipo=chinchon|carga|21
      if (OJ.Q.has('demo')) o.demo = true;
      app.jugar(q, o);
    } else inicio();
    OJ.prog.diario();
    const s = document.getElementById('splash'); s.classList.add('fuera'); setTimeout(() => s.remove(), 600);
    window.__listo = true;
    // los personajes realistas pesan: se cargan desde el menú, en segundo plano, para que al entrar al tejo o al bolo ya estén
    setTimeout(() => { try { if (OJ.Gente) OJ.Gente.cargar(['jugador_hombre', 'jugador_mujer', 'david', 'joe', 'josh', 'kate', 'louise', 'leonard'], ['quieto', 'lanzar', 'saludar', 'samba', 'hiphop', 'dance', 'capoeira']); } catch (e) { /* */ } }, 2500);
  }
  const fuentes = document.fonts ? Promise.all([document.fonts.load('800 60px "Baloo 2"'), document.fonts.load('900 20px Nunito')]) : Promise.resolve();
  Promise.race([fuentes, new Promise(r => setTimeout(r, 1800))]).catch(() => { }).then(arrancar);
})();
