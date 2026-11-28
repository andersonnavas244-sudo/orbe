/*
 * Lotería de figuras — reglas, cantor, máquina rival e interfaz. Lo visual (mazo de 40 figuras, carta cantada y cartones)
 * está en loteria3d.js.   OJ.Loteria({ rivales: 1..3, dif: 0..2, tam: 4 | 5, modo: 'lleno' | 'linea' })
 *  · Cada jugador tiene un cartón de tam × tam figuras distintas (de las 40). El cantor saca una carta del mazo cada pocos
 *    segundos (6,5 s en fácil, 5 s en normal y 3,6 s en difícil) y dice su nombre.
 *  · Tú marcas tocando tu cartón. Vale marcar cualquier figura que ya haya salido (aunque no sea la última).
 *    Si marcas una que no ha salido: la casilla parpadea en rojo y tienes 3 s de penalidad (no puedes marcar ni cantar).
 *  · En fácil, si una figura tuya salió y no la marcas en unos segundos, la casilla se ilumina (pista).
 *  · Gana quien complete primero su línea (modo 'linea': una fila, una columna o una de las dos diagonales) o su cartón
 *    entero (modo 'lleno') y cante: tú tocas el botón «¡Lotería!». Cantar sin tenerla también da penalidad.
 *  · Los rivales (máquinas) marcan solos, con demora y con olvidos según la dificultad (se acuerdan después), y cantan
 *    cuando completan, tras un momento de reacción. No ven tu cartón.
 * Para pruebas: opt.auto = true marca y canta la máquina por ti (con hoja final); opt.demo = true sin hoja final.
 * Ganchos: game.marcar(i), game.cantar(), game.ver().
 */
(function () {
  'use strict';
  const INTERVALO = [6.5, 5, 3.6], PENA = 3;
  const OLVIDO = [0.3, 0.14, 0.04];                    // probabilidad de que un rival no marque a tiempo
  const DEMORA = [[2.2, 2.6], [1.5, 1.8], [0.9, 1.0]];  // [base, al azar] segundos para marcar
  const REACCION = [[3.0, 2.0], [2.0, 1.3], [1.1, 0.7]]; // para cantar al completar
  const al = k => Math.floor(Math.random() * k);
  function mezclar(l) { for (let i = l.length - 1; i > 0; i--) { const k = al(i + 1), t = l[i]; l[i] = l[k]; l[k] = t; } return l; }

  OJ.Loteria = function (opt) {
    opt = Object.assign({ rivales: 1, dif: 1, tam: 4, modo: 'lleno' }, opt);
    const tam = +opt.tam === 5 ? 5 : 4, NC = tam * tam, NR = Math.max(1, Math.min(3, opt.rivales | 0 || 1)), n = NR + 1;
    const dif = Math.max(0, Math.min(2, opt.dif | 0)), LINEA = opt.modo === 'linea';
    const auto = !!(opt.auto || opt.demo);
    const v = OJ.Loteria3D({ filas: tam, cols: tam, rivales: NR });
    const game = { scene: v.scene, cam: v.cam, exposure: v.exposure, nombre: 'loteria', vista: v };
    const FIG = OJ.Loteria3D.FIGURAS, NOM = {}; FIG.forEach(f => { NOM[f.id] = f.nom; });
    const ids = FIG.map(f => f.id);
    const cart = [v.carton(mezclar(ids.slice()).slice(0, NC))];
    for (let j = 1; j < n; j++) cart.push(mezclar(ids.slice()).slice(0, NC));
    const marcas = cart.map(() => new Array(NC).fill(false));
    const RIV = [['Rosa', '👵', '#ff8fb1'], ['Pacho', '👨', '#7fc8ff'], ['Lucho', '🧔', '#8ee07a']];
    const GENTE = [opt.demo ? ['Ana', '👩', '#ffc93c'] : ['Tú', '😀', '#ffc93c']].concat(NR === 1 ? [RIV[1]] : NR === 2 ? [RIV[0], RIV[1]] : RIV);
    const nombre = j => GENTE[j][0];
    /* líneas que valen en el modo «línea»: filas, columnas y las dos diagonales */
    const LINEAS = [];
    for (let f = 0; f < tam; f++) LINEAS.push(Array.from({ length: tam }, (_, c) => f * tam + c));
    for (let c = 0; c < tam; c++) LINEAS.push(Array.from({ length: tam }, (_, f) => f * tam + c));
    LINEAS.push(Array.from({ length: tam }, (_, k) => k * tam + k), Array.from({ length: tam }, (_, k) => k * tam + tam - 1 - k));
    const TODO = Array.from({ length: NC }, (_, i) => i);
    const completo = m => (LINEA ? LINEAS.find(l => l.every(i => m[i])) || null : m.every(Boolean) ? TODO : null);
    const mazo = mezclar(ids.slice()), cantadas = new Set();
    const st = { fin: false, finT: -1, tCanto: 2.4, cantando: false, bloqueo: 0, pend: [], canta: [], pistas: [], revisar: 0, dice: null, ganador: -1 };
    game.st = st;

    /* ---------------- interfaz ---------------- */
    const hud = OJ.el('div', 'hud lt-hud', `
      <div class="dm-barra"><button class="ic" data-a="pausa" aria-label="Menú">☰</button><div class="dm-info" data-r="info"></div><button class="ic" data-a="ayuda" aria-label="Cómo se juega">?</button></div>
      <div class="lt-canto" data-r="canto"><span data-r="cantoT">El cantor baraja…</span><i class="lt-prox"><i data-r="prox"></i></i></div>
      <div class="lt-pena oculto" data-r="pena"></div>
      ${GENTE.map((g, j) => j ? `<div class="lt-riv" data-j="${j}">${OJ.avatar(g[1], g[2], 'chico')}<span>${g[0]}</span></div>` : '').join('')}
      <div class="lt-ab"><div class="cj-yo" data-j="0">${OJ.avatar(GENTE[0][1], GENTE[0][2], 'chico')}<b data-r="yo"></b></div>
        <button class="btn lt-lot" data-a="loteria">¡Lotería!</button></div>`);
    OJ.ui.appendChild(hud);
    const R = {}; hud.querySelectorAll('[data-r]').forEach(e => { R[e.dataset.r] = e; });
    const avEl = j => hud.querySelector('[data-j="' + j + '"]');
    const lotB = hud.querySelector('[data-a="loteria"]');
    hud.querySelector('[data-a="pausa"]').onclick = () => OJ.app.pausa(game);
    hud.querySelector('[data-a="ayuda"]').onclick = () => ayuda(false);
    lotB.onclick = () => { OJ.audio(); cantarLoteria(0); };
    const charla = OJ.charla('boton', t => { OJ.globo(avEl(0), t); const d = OJ.dicho('saludo', 0.45); if (d && !opt.demo) st.dice = { j: 1 + al(NR), t: d, en: 0.9 + Math.random() }; });
    hud.querySelector('.lt-ab').appendChild(charla);
    function hablar(j, tipo, prob) { if (j <= 0 || opt.demo) return; const d = OJ.dicho(tipo, prob); if (d) OJ.globo(avEl(j), d); }
    const aviso = (t, s, c, ms) => { if (!opt.demo || game.avisos) OJ.gran(t, s, c || '#ffd34d', ms || 1300); };
    function colocar() {                   // nombres encima de los cartoncitos de los rivales
      for (let j = 1; j < n; j++) { const p = v.asiento(j - 1), e = avEl(j); if (!p || !e) continue; e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; }
    }
    let tuto = null;
    function ayuda(primera) {
      if (tuto) return;
      tuto = OJ.el('div', 'velo centro', `<div class="sheet"><h2>Lotería</h2><div class="reglas">
        · El cantor saca una figura cada pocos segundos. Si está en tu cartón, <b>tócala</b> para ponerle una ficha (vale aunque ya hayan salido otras).<br>
        · Si marcas una que no ha salido, tienes <b>penalidad</b> de ${PENA} segundos.<br>
        · Gana quien complete primero ${LINEA ? 'una <b>línea</b> (fila, columna o diagonal)' : 'el <b>cartón lleno</b>'} y toque <b>¡Lotería!</b> antes que los demás.${dif === 0 ? '<br>· En fácil, las que se te pasen se iluminan.' : ''}</div>
        <button class="btn" data-x="ok">${primera ? '¡A jugar!' : 'Seguir'}</button></div>`);
      hud.appendChild(tuto);
      tuto.querySelector('[data-x="ok"]').onclick = () => { OJ.store.set('loteria.ayuda', 1); tuto.remove(); tuto = null; OJ.snd.toque(); };
    }
    if (!auto && !OJ.store.get('loteria.ayuda', 0)) ayuda(true);
    function pintar() {
      R.info.innerHTML = `<b>Lotería</b> · ${LINEA ? 'Línea' : 'Cartón lleno'} · ${cantadas.size}/${ids.length}`;
      R.yo.textContent = marcas[0].filter(Boolean).length + '/' + NC;
      lotB.classList.toggle('lista', dif === 0 && !st.fin && !!completo(marcas[0]));
      lotB.classList.toggle('apagado', st.bloqueo > 0 || st.fin);
    }

    /* ---------------- el cantor ---------------- */
    function cantar() {
      const id = mazo.pop(); st.cantando = true;
      v.cantar(id, () => {
        st.cantando = false; cantadas.add(id); st.tCanto = INTERVALO[dif];
        R.cantoT.textContent = '🎤 ¡' + NOM[id] + '!'; R.canto.classList.remove('nueva'); void R.canto.offsetWidth; R.canto.classList.add('nueva');
        for (let j = 0; j < n; j++) {
          const i = cart[j].indexOf(id); if (i < 0) continue;
          if (j === 0 && !auto) { if (dif === 0) st.pistas.push({ i, t: 3.2 }); continue; }
          if (Math.random() < OLVIDO[dif] && j !== 0) continue;          // se le pasó: se acordará más tarde
          const d = DEMORA[dif]; st.pend.push({ j, i, t: (j === 0 ? 0.6 : d[0]) + Math.random() * d[1] });
        }
        recordar(0.35);
        pintar();
      });
    }
    /* los rivales a veces se acuerdan de las que se les pasaron */
    function recordar(prob) {
      for (let j = 1; j < n; j++) cart[j].forEach((id, i) => {
        if (marcas[j][i] || !cantadas.has(id) || st.pend.some(p => p.j === j && p.i === i)) return;
        if (Math.random() < prob) st.pend.push({ j, i, t: DEMORA[dif][0] + Math.random() * DEMORA[dif][1] });
      });
    }
    function marcarRival(j, i) {
      if (marcas[j][i]) return;
      marcas[j][i] = true;
      if (j === 0) { v.marcar(i); pintar(); } else v.marcarRival(j - 1, i);
      if (completo(marcas[j]) && !st.canta.some(c => c.j === j)) { const r = REACCION[dif]; st.canta.push({ j, t: (j === 0 ? 0.8 : r[0]) + Math.random() * r[1] }); }
      else if (j > 0 && Math.random() < 0.05) hablar(j, 'bien', 1);
    }

    /* ---------------- tus jugadas ---------------- */
    function penalidad(txt) { st.bloqueo = PENA; R.pena.dataset.t = txt; R.pena.classList.remove('oculto'); OJ.vib(40); pintar(); }
    function marcar(i) {
      if (st.fin || tuto || i < 0 || i >= NC || marcas[0][i]) return;
      if (st.bloqueo > 0) { OJ.toast('Espera: tienes penalidad'); return; }
      const id = cart[0][i];
      if (!cantadas.has(id)) { v.error(i); penalidad('¡' + NOM[id] + ' no ha salido!'); if (game.log) game.log.push('error ' + id); return; }
      marcas[0][i] = true; v.marcar(i); st.pistas = st.pistas.filter(p => p.i !== i);
      if (!opt.demo) OJ.prog.evento('loteria.marca');
      pintar();
    }
    function cantarLoteria(j) {
      if (st.fin || (j === 0 && tuto)) return;
      if (j === 0 && st.bloqueo > 0) { OJ.toast('Espera: tienes penalidad'); return; }
      const l = completo(marcas[j]);
      if (!l) { OJ.snd.falla(); aviso('¡Todavía no!', LINEA ? 'Te falta completar una línea' : 'Te falta llenar el cartón', '#ff7a6a', 1300); penalidad('Cantaste antes de tiempo'); return; }
      st.fin = true; st.ganador = j; st.pend.length = 0; st.canta.length = 0;
      if (j === 0) {
        v.resaltar(l); v.celebrar(); OJ.vib(60);
        if (!opt.demo) OJ.prog.evento('loteria.canta');
        aviso('¡Lotería!', opt.demo ? 'La cantó ' + nombre(0) : '¡La cantaste tú!', '#3ee0b0', 2200);
        for (let k = 1; k < n; k++) hablar(k, 'fin', 0.5);
      } else {
        OJ.globo(avEl(j), '¡Lotería!'); OJ.snd.metal();
        aviso('¡Lotería!', 'La cantó ' + nombre(j), '#ffe14d', 2200);
      }
      st.finT = 2.4; pintar();
    }
    function terminar() {
      const j = st.ganador; if (opt.demo) return;
      const gano = j === 0; gano ? OJ.snd.gana() : OJ.snd.pierde();
      OJ.app.final({ juego: 'loteria', gano, titulo: gano ? '¡Lotería!' : 'Ganó ' + nombre(j),
        filas: GENTE.map((g, k) => ({ nombre: g[0], valor: marcas[k].filter(Boolean).length + '/' + NC, color: g[2], cara: g[1], gana: k === j })),
        resumen: (gano ? '¡Canté lotería' : 'Jugué lotería') + ' (' + (LINEA ? 'línea' : 'cartón lleno') + ', ' + tam + '×' + tam + ') con ' + cantadas.size + ' figuras cantadas', opt });
    }

    game.input = { down(x, y) { if (st.fin || tuto || auto) return; const i = v.casillaEn(x, y); if (i >= 0) marcar(i); } };
    game.marcar = marcar; game.cantar = () => cantarLoteria(0);
    game.ver = () => ({ cantadas: [...cantadas], carton: cart[0].slice(), marcas: marcas.map(m => m.filter(Boolean).length), fin: st.fin, ganador: st.ganador, bloqueo: st.bloqueo, quedan: mazo.length });
    game.completo = () => !!completo(marcas[0]);
    game.resize = (w, h) => { v.resize(w, h); colocar(); };

    let colocado = 0;
    game.update = function (dt) {
      v.update(dt);
      if (colocado < 2) { colocado++; colocar(); }
      if (st.dice) { st.dice.en -= dt; if (st.dice.en <= 0) { OJ.globo(avEl(st.dice.j), st.dice.t); st.dice = null; } }
      if (st.fin) { if (st.finT > 0) { st.finT -= dt; if (st.finT <= 0) terminar(); } return; }
      if (tuto) return;
      if (st.bloqueo > 0) {
        st.bloqueo -= dt; R.pena.textContent = '⛔ ' + R.pena.dataset.t + ' · ' + Math.max(1, Math.ceil(st.bloqueo));
        if (st.bloqueo <= 0) { st.bloqueo = 0; R.pena.classList.add('oculto'); pintar(); }
      }
      if (!st.cantando) {
        st.tCanto -= dt;
        R.prox.style.transform = 'scaleX(' + Math.max(0, Math.min(1, st.tCanto / INTERVALO[dif])).toFixed(3) + ')';
        if (st.tCanto <= 0 && !v.ocupado()) { if (mazo.length) cantar(); else { st.tCanto = 1e9; R.cantoT.textContent = 'Ya salieron todas: ¡a cantar!'; } }
      }
      for (let k = st.pend.length - 1; k >= 0; k--) { const p = st.pend[k]; p.t -= dt; if (p.t <= 0) { st.pend.splice(k, 1); marcarRival(p.j, p.i); } }
      if (!mazo.length) { st.revisar -= dt; if (st.revisar <= 0) { st.revisar = 2.5; recordar(0.6); } }
      for (let k = st.canta.length - 1; k >= 0 && !st.fin; k--) { const c = st.canta[k]; c.t -= dt; if (c.t <= 0) { st.canta.splice(k, 1); cantarLoteria(c.j); } }
      for (let k = st.pistas.length - 1; k >= 0; k--) { const p = st.pistas[k]; p.t -= dt; if (p.t <= 0) { st.pistas.splice(k, 1); if (!marcas[0][p.i]) v.pista(p.i); } }
    };
    game.dispose = function () { hud.remove(); if (OJ.input === game.input) OJ.input = null; v.dispose(); };
    game.reiniciar = () => OJ.app.jugar('loteria', opt);

    OJ.input = game.input;
    for (let j = 1; j < n; j++) v.rival(j - 1, marcas[j]);
    v.mazo(ids.length);
    pintar();
    if (!opt.demo) st.dice = { j: 1 + al(NR), t: '¡Buena suerte!', en: 1 };
    return game;
  };
})();
