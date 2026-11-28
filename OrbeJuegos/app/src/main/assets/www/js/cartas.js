/*
 * Cartas — reglas, turnos, máquina rival e interfaz de tres juegos con baraja española. Lo visual está en cartas3d.js.
 *   OJ.Cartas({ juego: 'chinchon' | 'carga' | '21', rivales: 1..3, dif: 0..2 })
 * Barajas: el chinchón usa la de 48 (del 1 al 12, con 8 y 9: así las escaleras van seguidas y alcanzan para 4 jugadores);
 * la carga montón y la veintiuna usan la de 40 (sin 8 ni 9). Las figuras son 10 sota, 11 caballo y 12 rey.
 *
 * CHINCHÓN (versión clara) · 7 cartas cada uno y una boca arriba en el descarte.
 *  · En tu turno robas (del mazo o la de arriba del descarte) y tiras una.
 *  · Combinaciones: escaleras del mismo palo de 3 o más cartas seguidas, o grupos de 3 o 4 cartas del mismo número.
 *  · Cierras cuando, después de tirar, lo que no combina suma 5 o menos. Si no te sobra nada, te restas 10.
 *  · Al cerrar todos muestran sus cartas: cada uno suma lo que no le combina (las figuras valen 10).
 *  · Chinchón (las 7 cartas en escalera del mismo palo) gana la partida de una.
 *  · Se juega a 100: quien pasa de 100 queda eliminado; gana el último que quede (si te eliminan a ti, pierdes).
 *  · Si el mazo se acaba, se baraja el descarte (menos la de arriba).
 * CARGA MONTÓN · 7 cartas cada uno (6 si son 4 jugadores) y una boca arriba: el montón.
 *  · Tiras una carta del mismo palo o del mismo número que la de arriba. Si no puedes, cargas del mazo hasta poder.
 *  · Especiales: el as (1) es comodín y cambia el palo (quien lo tira escoge); el 2 hace que el siguiente cargue 2 y pierda
 *    el turno; el rey (12) salta al siguiente. La primera carta del montón no tiene efecto.
 *  · Gana quien se quede sin cartas primero; los demás pierden. Si el mazo se acaba se baraja el montón (menos la de arriba);
 *    si ya no hay nada que cargar, se pasa; si todos pasan, gana quien tenga menos cartas.
 * VEINTIUNA · contra la casa (la máquina), con fichas de juego (no hay dinero real). En la mesa también pueden jugar otras
 *    máquinas contra la casa: rivales = 1 → solo tú y la casa; 2 → un jugador más; 3 → dos jugadores más.
 *  · Cada uno empieza con 100 fichas. Antes de cada mano se apuesta. Las figuras valen 10, el as 1 u 11, lo demás su número.
 *  · Pides cartas o te plantas; si pasas de 21 pierdes lo apostado. La casa muestra una carta, destapa la otra al final
 *    y pide hasta tener 17 o más. Le ganas: cobras lo apostado. Empate: te devuelven la apuesta.
 *    Veintiuna de entrada (as y figura con las dos primeras cartas) paga 1,5 veces, salvo que la casa también la tenga.
 *  · Son 10 manos. Gana quien termine con más fichas (si juegas solo contra la casa: terminar con más de 100).
 *    Quien se queda sin fichas sale; si eres tú, pierdes.
 * La máquina no ve tus cartas: decide solo con su mano, la carta de arriba y lo que está a la vista. Tres niveles:
 * fácil (se equivoca y juega por instinto), normal y difícil (cuenta lo que le conviene y guarda los comodines).
 * Asientos (los pone cartas3d.js): 0 abajo (tú), 1..3 arriba de izquierda a derecha.
 * Para pruebas: opt.auto = true juega la máquina por ti (y sí termina con la hoja final); opt.demo = true sin hoja final.
 */
(function () {
  'use strict';
  const PALOS = ['oros', 'copas', 'espadas', 'bastos'];
  const ICO = { oros: '🟡', copas: '🍷', espadas: '🗡️', bastos: '🌿' };
  const NOMN = { 1: 'As', 10: 'Sota', 11: 'Caballo', 12: 'Rey' };
  const nomC = c => (NOMN[c.n] || c.n) + ' de ' + c.palo;
  const TITULO = { chinchon: 'Chinchón', carga: 'Carga montón', 21: 'Veintiuna' };
  const RELOJ = { chinchon: 40, carga: 25, 21: 30 };
  const META = 100, MANOS21 = 10;
  const al = k => Math.floor(Math.random() * k);
  function mezclar(l) { for (let i = l.length - 1; i > 0; i--) { const k = al(i + 1), t = l[i]; l[i] = l[k]; l[k] = t; } return l; }
  function nuevaBaraja(de48) { const l = []; PALOS.forEach(p => { for (let n = 1; n <= 12; n++) if (de48 || n < 8 || n > 9) l.push({ palo: p, n }); }); return mezclar(l); }
  const porPalo = (a, b) => PALOS.indexOf(a.palo) - PALOS.indexOf(b.palo) || a.n - b.n;

  /* ---------------- chinchón: combinaciones ---------------- */
  const valCh = c => (c.n >= 10 ? 10 : c.n);
  function candidatos(m) {          // todas las combinaciones posibles (listas de índices)
    const out = [], porN = {};
    m.forEach((c, i) => { (porN[c.n] = porN[c.n] || []).push(i); });
    Object.keys(porN).forEach(k => {
      const l = porN[k]; if (l.length < 3) return;
      if (l.length >= 4) out.push(l.slice(0, 4));
      for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) for (let c = b + 1; c < l.length; c++) out.push([l[a], l[b], l[c]]);
    });
    PALOS.forEach(p => {
      const idx = m.map((c, i) => i).filter(i => m[i].palo === p).sort((a, b) => m[a].n - m[b].n);
      for (let a = 0; a < idx.length; a++) {
        for (let b = a + 1; b < idx.length; b++) {
          if (m[idx[b]].n !== m[idx[b - 1]].n + 1) break;
          if (b - a >= 2) out.push(idx.slice(a, b + 1));
        }
      }
    });
    return out;
  }
  /* la mejor forma de juntar la mano: lo que sobra suma lo menos posible → { grupos: [[índices]], sueltas: [índices], resto } */
  function juntar(m) {
    const cand = candidatos(m), N = m.length;
    let mejor = { grupos: [], usado: 0, resto: 1e9 };
    const resto = usado => { let r = 0; for (let i = 0; i < N; i++) if (!(usado >> i & 1)) r += valCh(m[i]); return r; };
    (function dfs(k, usado, grupos) {
      const r = resto(usado);
      if (r < mejor.resto || (r === mejor.resto && grupos.length < mejor.grupos.length)) mejor = { grupos: grupos.slice(), usado, resto: r };
      for (let j = k; j < cand.length; j++) {
        let mk = 0; cand[j].forEach(i => { mk |= 1 << i; });
        if (usado & mk) continue;
        grupos.push(cand[j]); dfs(j + 1, usado | mk, grupos); grupos.pop();
      }
    })(0, 0, []);
    const sueltas = []; for (let i = 0; i < N; i++) if (!(mejor.usado >> i & 1)) sueltas.push(i);
    return { grupos: mejor.grupos.map(g => g.slice()), sueltas, resto: mejor.resto };
  }
  function esChinchon(m) {
    if (m.length !== 7 || !m.every(c => c.palo === m[0].palo)) return false;
    const ns = m.map(c => c.n).sort((a, b) => a - b);
    return ns.every((x, i) => !i || x === ns[i - 1] + 1);
  }
  /* con 8 cartas en la mano: cuál tirar para quedar lo mejor posible → { i, resto, chinchon } */
  function mejorCierre(m, prohibida) {
    let b = null;
    m.forEach((c, i) => {
      if (prohibida && c === prohibida) return;
      const r = m.filter((_, k) => k !== i), ch = esChinchon(r), x = ch ? -100 : juntar(r).resto;
      if (!b || x < b.x || (x === b.x && valCh(c) > valCh(m[b.i]))) b = { i, x, resto: ch ? 0 : x, chinchon: ch };
    });
    return b;
  }

  /* ---------------- veintiuna ---------------- */
  function total(m) {
    let t = 0, ases = 0; m.forEach(c => { if (c.n === 1) { ases++; t += 1; } else t += c.n >= 10 ? 10 : c.n; });
    const blando = ases > 0 && t + 10 <= 21; return { t: blando ? t + 10 : t, blando };
  }
  const natural = m => m.length === 2 && total(m).t === 21;

  OJ.Cartas = function (opt) {
    opt = Object.assign({ juego: 'chinchon', rivales: 1, dif: 1 }, opt);
    opt.juego = String(opt.juego); if (!TITULO[opt.juego]) opt.juego = 'chinchon';
    const J = opt.juego, CH = J === 'chinchon', CG = J === 'carga', V21 = J === '21';
    const dif = Math.max(0, Math.min(2, opt.dif | 0)), NR = Math.max(1, Math.min(3, opt.rivales | 0 || 1)), n = NR + 1;
    const v = OJ.Cartas3D({ rivales: NR, baraja: CH ? 48 : 40 });
    const game = { scene: v.scene, cam: v.cam, exposure: v.exposure, nombre: 'cartas', vista: v };
    const esIA = j => !!opt.demo || !!opt.auto || j !== 0;
    const CAS = V21 ? (NR === 3 ? 2 : 1) : -1;              // asiento de la casa en la veintiuna
    const RIV = [['Rosa', '👵', '#ff8fb1'], ['Pacho', '👨', '#7fc8ff'], ['Lucho', '🧔', '#8ee07a']];
    const GENTE = [['Tú', '😀', '#ffc93c']].concat(NR === 1 ? [RIV[1]] : NR === 2 ? [RIV[0], RIV[1]] : RIV);
    if (V21) GENTE[CAS] = ['La casa', '🎩', '#e8c25a'];
    if (opt.demo) GENTE[0] = ['Ana', '👩', '#ffc93c'];
    const nombre = j => GENTE[j][0];
    const SX = [[50], [27, 73], [18, 50, 82]][NR - 1];
    const manos = []; for (let j = 0; j < n; j++) manos.push([]);
    const st = { fin: false, fase: 'espera', t: 0, fn: null, turno: -1, reloj: 30, sel: -1, ronda: 0, dice: null, pases: 0, turnos: 0 };
    let mazo = [], desc = [];
    const fuera = new Array(n).fill(false);
    game.st = st; game.manos = manos;

    /* ---------------- interfaz ---------------- */
    const hud = OJ.el('div', 'hud cj-hud', `
      <div class="dm-barra"><button class="ic" data-a="pausa" aria-label="Menú">☰</button><div class="dm-info" data-r="info"></div><button class="ic" data-a="ayuda" aria-label="Cómo se juega">?</button></div>
      ${GENTE.map((g, j) => j ? `<div class="cj-av${j === CAS ? ' casa' : ''}" data-j="${j}" style="left:${SX[j - 1]}%">${OJ.avatar(g[1], g[2], 'chico')}<div class="cj-id"><span class="cj-nom">${g[0]}</span><b class="cj-val" data-v="${j}"></b></div></div>` : '').join('')}
      <div class="cj-msg oculto" data-r="msg"><b data-r="msgT"></b><span data-r="msgS"></span><i class="reloj" data-r="reloj"></i></div>
      <div class="cj-res oculto" data-r="res"></div>
      <div class="cj-ab"><div class="cj-yo" data-j="0">${OJ.avatar(GENTE[0][1], GENTE[0][2], 'chico')}<b data-v="0"></b></div><div class="cj-bts" data-r="bts"></div></div>`);
    OJ.ui.appendChild(hud);
    const R = {}; hud.querySelectorAll('[data-r]').forEach(e => { R[e.dataset.r] = e; });
    const avEl = j => hud.querySelector('[data-j="' + j + '"]');
    hud.querySelector('[data-a="pausa"]').onclick = () => OJ.app.pausa(game);
    hud.querySelector('[data-a="ayuda"]').onclick = () => ayuda(false);
    R.bts.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { OJ.audio(); accion(b.dataset.b); } };
    const charla = OJ.charla('boton', t => { OJ.globo(avEl(0), t); const k = rivalAlAzar(), d = OJ.dicho('saludo', 0.45); if (d && k > 0 && !opt.demo) st.dice = { j: k, t: d, en: 0.9 + Math.random() }; });
    hud.querySelector('.cj-ab').appendChild(charla);
    function rivalAlAzar() { const l = []; for (let j = 1; j < n; j++) if (!fuera[j]) l.push(j); return l.length ? l[al(l.length)] : -1; }
    function hablar(j, tipo, prob) { if (j <= 0 || opt.demo) return; const d = OJ.dicho(tipo, prob); if (d) OJ.globo(avEl(j), d); }
    const aviso = (t, s, c, ms) => { if (!opt.demo || game.avisos) OJ.gran(t, s, c || '#ffd34d', ms || 1300); if (game.log) game.log.push(t + (s ? ' · ' + s : '')); };

    const REGLAS = {
      chinchon: `· Tienes 7 cartas. En tu turno <b>roba</b> (toca el mazo o el descarte) y luego <b>tira</b> una (tócala dos veces).<br>
        · Junta <b>escaleras</b> del mismo palo (3 o más seguidas) o <b>grupos</b> de 3 o 4 cartas del mismo número: se iluminan solas. <b>Ordenar</b> las acomoda.<br>
        · Cuando lo que te sobra suma <b>5 o menos</b>, toca <b>Cerrar</b>. Los demás suman sus cartas sueltas (las figuras valen 10). Cerrar sin que te sobre nada: <b>−10</b>.<br>
        · <b>¡Chinchón!</b> (las 7 en escalera del mismo palo) gana la partida.<br>
        · Quien pase de <b>${META}</b> queda eliminado. Gana el último que quede.`,
      carga: `· Tira una carta del <b>mismo palo</b> o del <b>mismo número</b> que la de arriba del montón.<br>
        · Si no tienes, <b>carga</b> del mazo hasta que puedas tirar.<br>
        · <b>As</b>: comodín, cambia el palo (lo escoges tú). <b>2</b>: el siguiente carga 2 y pierde el turno. <b>Rey</b>: salta al siguiente.<br>
        · Gana quien se quede sin cartas primero.`,
      21: `· Juegas contra <b>la casa</b>. Las figuras valen 10, el <b>as</b> 1 u 11 y las demás su número.<br>
        · Apuestas fichas de juego: empiezas con <b>100</b> (no es plata de verdad). <b>Pide</b> cartas para acercarte a 21 sin pasarte, o <b>plántate</b>.<br>
        · La casa pide hasta tener 17 o más. Si le ganas, cobras lo apostado; veintiuna de entrada (as y figura) paga 1,5.<br>
        · Son ${MANOS21} manos: gana quien termine con más fichas${NR === 1 ? ' (contra la casa: terminar con más de 100)' : ''}. Sin fichas, pierdes.`
    };
    let tuto = null;
    function ayuda(primera) {
      if (tuto) return;
      tuto = OJ.el('div', 'velo centro', `<div class="sheet"><h2>${TITULO[J]}</h2><div class="reglas">${REGLAS[J]}</div><button class="btn" data-x="ok">${primera ? '¡A jugar!' : 'Seguir'}</button></div>`);
      hud.appendChild(tuto);
      tuto.querySelector('[data-x="ok"]').onclick = () => { OJ.store.set('cartas.ayuda.' + J, 1); tuto.remove(); tuto = null; OJ.snd.toque(); };
    }
    if (!opt.demo && !opt.auto && !OJ.store.get('cartas.ayuda.' + J, 0)) ayuda(true);

    const humano = () => !st.fin && st.turno === 0 && !esIA(0) && ['robar', 'descartar', 'jugar', 'palo', 'apostar', 'pedir'].includes(st.fase);
    let firma = '';
    function botones(lista) {           // [clave, texto, clase, deshabilitado]
      const f = lista.map(b => b.join('|')).join(';'); if (f === firma) return; firma = f;
      R.bts.innerHTML = lista.map(b => `<button data-b="${b[0]}" class="cj-b ${b[2] || ''}"${b[3] ? ' disabled' : ''}>${b[1]}</button>`).join('');
    }
    function valor(j) {
      if (CH) return fuera[j] ? 'Fuera' : st.pts[j] + ' pts';
      if (CG) { const c = manos[j].length; return c === 1 ? '¡1 carta!' : c + ' cartas'; }
      if (j === CAS) { const m = manos[j]; if (!m.length) return '—'; return st.tapada ? (m[0].n === 1 ? 'As' : total([m[0]]).t) + ' + ?' : total(m).t + ''; }
      if (fuera[j]) return 'Sin fichas';
      const m = manos[j], t = m.length ? total(m).t : 0;
      return '🔴' + st.fichas[j] + (m.length ? ' · ' + (t > 21 ? 'se pasó' : t) : '');
    }
    function pintar() {
      R.info.innerHTML = CH ? `<b>Chinchón</b> · Ronda ${Math.max(1, st.ronda)} · a ${META}`
        : CG ? `<b>Carga montón</b>${desc.length ? ' · palo ' + ICO[st.palo] + ' ' + st.palo : ''}`
          : `<b>Veintiuna</b> · Mano ${Math.max(1, Math.min(MANOS21, st.ronda))} de ${MANOS21}`;
      for (let j = 1; j < n; j++) {
        const a = avEl(j); a.classList.toggle('on', st.turno === j && !st.fin); a.classList.toggle('fuera', fuera[j]);
        a.classList.toggle('una', CG && manos[j].length === 1);
        a.querySelector('[data-v]').textContent = valor(j);
      }
      avEl(0).classList.toggle('on', st.turno === 0 && !st.fin);
      avEl(0).querySelector('[data-v]').textContent = V21 ? '🔴' + st.fichas[0] : CH ? st.pts[0] + ' pts' : manos[0].length + ' cartas';
      const yo = humano();
      let t = '', s = '';
      if (yo) {
        if (CH) {
          const r = st.fase === 'descartar' ? mejorCierre(manos[0]) : null, sobra = juntar(manos[0]).resto;
          t = st.fase === 'robar' ? '¡Tu turno!' : r && (r.chinchon || r.resto <= 5) ? '¡Puedes cerrar!' : 'Tira una carta';
          s = st.fase === 'robar' ? 'Roba del mazo o del descarte · te sobran ' + sobra : st.sel >= 0 ? 'Tócala otra vez para tirarla' : 'Toca la carta que quieres tirar';
          botones(st.fase === 'robar' ? [['mazo', 'Mazo'], ['descarte', 'Descarte', '', !desc.length], ['ordenar', 'Ordenar', 'gris']]
            : [['tirar', 'Tirar', '', st.sel < 0], ['cerrar', 'Cerrar', 'verde', !(r && (r.chinchon || r.resto <= 5))], ['ordenar', 'Ordenar', 'gris']]);
        } else if (CG) {
          if (st.fase === 'palo') { t = 'Escoge el palo'; s = 'Con el as cambias el palo'; botones(PALOS.map(p => ['palo-' + p, ICO[p] + '<small>' + p + '</small>', 'palo'])); }
          else {
            const hay = jugablesCg(0).length;
            t = hay ? '¡Tu turno!' : 'No tienes cómo tirar'; s = hay ? 'Tira del palo ' + ICO[st.palo] + ' ' + st.palo + ' o un ' + (NOMN[arriba().n] || arriba().n).toString().toLowerCase() : hayCartas() ? 'Carga del mazo hasta que puedas' : 'Ya no hay cartas: pasa';
            botones(hay ? [['nada', 'Toca una carta', 'gris', true]] : hayCartas() ? [['cargar', 'Cargar del mazo']] : [['pasar', 'Pasar']]);
          }
        } else if (st.fase === 'apostar') {
          t = '¿Cuánto apuestas?'; s = 'Tienes 🔴 ' + st.fichas[0] + ' · mano ' + st.ronda + ' de ' + MANOS21;
          botones(apuestas(st.fichas[0]).map(x => ['ap-' + x, x === st.fichas[0] && x !== 5 && x !== 10 && x !== 25 && x !== 50 ? 'Todo ' + x : '🔴 ' + x, 'ficha']));
        } else {
          const tt = total(manos[0]); t = 'Tienes ' + (tt.blando && tt.t < 21 ? (tt.t - 10) + ' o ' + tt.t : tt.t); s = '¿Pides otra carta o te plantas? · casa: ' + valor(CAS);
          botones([['pedir', 'Pedir'], ['plantar', 'Plantarse', 'verde']]);
        }
      } else {
        firma = ''; R.bts.innerHTML = '';
        if (!st.fin && st.turno > 0 && !fuera[st.turno]) { t = V21 && st.turno === CAS ? 'Juega la casa' : 'Juega ' + nombre(st.turno); s = ''; }
      }
      R.msg.classList.toggle('oculto', !t); R.msgT.textContent = t; R.msgS.textContent = s; R.msgS.classList.toggle('oculto', !s);
      R.reloj.classList.toggle('oculto', !yo || opt.reloj === false);
    }
    function resultado(titulo, filas) {     // cuadrito con lo que pasó en la ronda
      R.res.innerHTML = `<b class="cj-res-t">${titulo}</b>` + filas.map(f => `<div class="${f[3] || ''}">${OJ.avatar(GENTE[f[0]][1], GENTE[f[0]][2], 'chico')}<span>${nombre(f[0])}</span><em>${f[1]}</em><b>${f[2]}</b></div>`).join('');
      R.res.classList.remove('oculto');
    }
    const ocultarRes = () => R.res.classList.add('oculto');

    /* ---------------- flujo (todas las esperas van por update) ---------------- */
    function espera(seg, fn) { st.fase = 'espera'; st.t = seg; st.fn = fn; }
    const sig = j => { let k = j; for (let q = 0; q < n; q++) { k = (k + 1) % n; if (!fuera[k] && k !== CAS) return k; } return j; };
    const hayCartas = () => mazo.length > 0 || desc.length > 1;
    function sacarMazo() {
      if (!mazo.length && desc.length > 1) {
        const top = desc.pop(); mazo = mezclar(desc); desc = [top];
        v.descarte(desc); v.mazo(mazo.length); aviso('Se barajó', CG ? 'el montón vuelve al mazo' : 'el descarte vuelve al mazo', '#ffffff', 1100);
      }
      return mazo.pop() || null;
    }
    const arriba = () => desc[desc.length - 1];
    function verMano() {
      if (CH) { v.mano(manos[0], null); if (manos[0].length) v.combinaciones(juntar(manos[0]).grupos); if (st.sel >= 0) v.elegida(st.sel); }
      else if (CG) v.mano(manos[0], st.turno === 0 && st.fase === 'jugar' && !esIA(0) && dif < 2 ? jugablesCg(0) : null);
      else v.mano(manos[0], null);
    }
    function rivalesVista() { v.rivales(manos.slice(1).map(m => m.length)); }
    function solo() {            // se acabó el reloj: la máquina juega por ti
      OJ.toast('Se acabó tu tiempo: jugó la máquina por ti');
      if (CH) { if (st.fase === 'robar') chRobar(0, 'mazo'); else chIaDescartar(0); }
      else if (CG) { if (st.fase === 'palo') cgJugar(0, st.sel, paloFavorito(0, st.sel)); else cgIa(0); }
      else if (st.fase === 'apostar') apostar(0, Math.min(10, st.fichas[0]));
      else v21Plantar(0);
    }

    /* ================= chinchón ================= */
    st.pts = new Array(n).fill(0);
    let primero = -1; const tomo = new Array(n).fill(null);
    function chRonda() {
      st.ronda++; ocultarRes(); st.sel = -1; tomo.fill(null); st.tomada = null;
      const b = nuevaBaraja(true);
      for (let j = 0; j < n; j++) manos[j] = fuera[j] ? [] : b.splice(0, 7);
      desc = [b.pop()]; mazo = b;
      primero = primero < 0 ? al(n) : primero; if (fuera[primero]) primero = sig(primero); else if (st.ronda > 1) primero = sig(primero);
      v.reiniciar(); st.fase = 'animando'; st.turno = -1; pintar();
      aviso('Ronda ' + st.ronda, 'Empieza ' + nombre(primero), '#ffffff', 1300);
      v.repartir({ mano: manos[0], rivales: manos.slice(1).map(m => m.length), mazo: mazo.length, descarte: desc[0] }, () => {
        verMano(); pintar(); espera(0.5, () => chTurno(primero));
      });
    }
    function chTurno(j) {
      if (st.fin) return;
      st.turno = j; st.sel = -1; st.turnos++; v.turno(j); st.reloj = RELOJ.chinchon;
      if (esIA(j)) { st.fase = 'ia'; pintar(); espera(0.6 + Math.random() * 0.5, () => chIaRobar(j)); return; }
      st.fase = 'robar'; verMano(); pintar();
    }
    function chRobar(j, desde) {
      if (desde === 'descarte' && !desc.length) desde = 'mazo';
      const carta = desde === 'descarte' ? desc.pop() : sacarMazo();
      if (!carta) { aviso('Sin cartas', 'Ronda empatada', '#ffffff'); return espera(1.2, chRonda); }
      st.tomada = desde === 'descarte' ? carta : null; if (desde === 'descarte') tomo[j] = carta;
      st.fase = 'animando'; pintar();
      if (j !== 0 && desde === 'descarte') hablar(j, 'bien', 0.12);
      v.robar(j, j === 0 || desde === 'descarte' ? carta : null, desde, () => {
        manos[j].push(carta); v.mazo(mazo.length);
        if (j === 0) verMano();
        if (esIA(j)) { pintar(); return espera(0.45 + Math.random() * 0.4, () => chIaDescartar(j)); }
        st.fase = 'descartar'; st.reloj = Math.max(st.reloj, 12); pintar();
      });
    }
    function chDescartar(j, i, cierra) {
      const carta = manos[j].splice(i, 1)[0]; st.sel = -1; st.tomada = null; desc.push(carta);
      st.fase = 'animando'; pintar();
      v.descartar(j, carta, () => {
        if (j === 0) verMano();
        pintar();
        if (cierra) return espera(0.4, () => chCierre(j));
        espera(0.3, () => chTurno(sig(j)));
      });
    }
    function chCierre(j) {
      v.turno(-1); st.turno = -1;
      for (let r = 1; r < n; r++) if (!fuera[r]) v.voltear(r, manos[r]);
      if (esChinchon(manos[j])) {
        aviso('¡Chinchón!', nombre(j) + ' gana la partida', '#3ee0b0', 2400); OJ.snd.gana(); hablar(j, 'gana', 0.8);
        if (j === 0 && !opt.demo) OJ.prog.evento('cartas.chinchon');
        if (j === 0) v.celebrar();
        resultado('¡Chinchón de ' + nombre(j) + '!', [[j, '7 en escalera', '🏆', 'gana']]);
        return espera(3, () => terminar(j));
      }
      const filas = [];
      for (let k = 0; k < n; k++) {
        if (fuera[k]) continue;
        let s = juntar(manos[k]).resto; if (k === j && s === 0) s = -10;
        st.pts[k] += s; filas.push([k, k === j ? (s < 0 ? 'cerró limpio' : 'cerró') : 'sueltas', (s > 0 ? '+' : '') + s + ' → ' + st.pts[k], k === j ? 'gana' : '']);
      }
      if (j === 0 && !opt.demo) OJ.prog.evento('cartas.cierra');
      aviso(j === 0 && !opt.demo ? '¡Cerraste!' : '¡Cerró ' + nombre(j) + '!', 'Cada uno suma lo que le sobra', '#ffe14d', 1700); OJ.snd.punto();
      hablar(j, 'gana', 0.5);
      const fuera0 = fuera.slice();
      for (let k = 0; k < n; k++) if (!fuera[k] && st.pts[k] > META) fuera[k] = true;
      filas.forEach(f => { if (fuera[f[0]] && !fuera0[f[0]]) { f[2] += ' · ¡fuera!'; f[3] = 'pierde'; } });
      resultado('Ronda ' + st.ronda, filas); pintar();
      const vivos = []; for (let k = 0; k < n; k++) if (!fuera[k]) vivos.push(k);
      if (fuera[0] && !fuera0[0] && !opt.demo) return espera(3.4, () => terminar(vivos.length ? vivos.reduce((a, b) => (st.pts[b] < st.pts[a] ? b : a)) : j));
      if (vivos.length <= 1) {
        const w = vivos.length ? vivos[0] : filas.reduce((a, f) => (st.pts[f[0]] < st.pts[a] ? f[0] : a), j);
        return espera(3.4, () => terminar(w));
      }
      espera(3.8, chRonda);
    }
    /* máquina del chinchón: decide con su mano y la carta de arriba del descarte (no ve las demás) */
    function chIaRobar(j) {
      const m = manos[j], top = arriba(); let tomar = false;
      if (top) {
        const base = juntar(m).resto, con = m.concat([top]); let mr = 99;
        con.forEach((c, i) => { if (i === con.length - 1) return; const r = juntar(con.filter((_, k) => k !== i)).resto; if (r < mr) mr = r; });
        const gana = base - mr;
        tomar = dif === 0 ? gana > 0 && Math.random() < 0.55 : dif === 1 ? gana >= 3 || (gana > 0 && Math.random() < 0.5) : gana >= 1 && (gana >= 3 || top.n <= 7 || Math.random() < 0.6);
        if (mr <= 5 && dif > 0) tomar = true;
      }
      chRobar(j, tomar ? 'descarte' : 'mazo');
    }
    function chIaDescartar(j) {
      const m = manos[j], prox = sig(j), quiere = tomo[prox], prohibida = st.tomada;
      const mc = mejorCierre(m, prohibida) || mejorCierre(m);
      if (mc.chinchon) return chDescartar(j, mc.i, true);
      if (mc.resto <= 5) {
        const p = dif === 0 ? 0.85 : dif === 1 ? 1 : (mc.resto <= 2 || st.turnos > 5 * n ? 1 : 0.55);
        if (Math.random() < p) return chDescartar(j, mc.i, true);
      }
      let mejor = -1, ms = 1e9;
      m.forEach((c, i) => {
        if (c === prohibida) return;
        const r = m.filter((_, k) => k !== i); let sc = juntar(r).resto - valCh(c) * 0.05;
        sc += Math.random() * [9, 2.5, 0.6][dif];
        if (dif === 2 && quiere && (c.n === quiere.n || (c.palo === quiere.palo && Math.abs(c.n - quiere.n) <= 2))) sc += 2.5;   // no le da al siguiente lo que anda buscando
        if (sc < ms) { ms = sc; mejor = i; }
      });
      chDescartar(j, mejor < 0 ? 0 : mejor, false);
    }
    function chOrdenar() {
      const m = manos[0], jj = juntar(m), orden = [];
      jj.grupos.forEach(g => { g.slice().sort((a, b) => m[a].n - m[b].n || PALOS.indexOf(m[a].palo) - PALOS.indexOf(m[b].palo)).forEach(i => orden.push(m[i])); });
      jj.sueltas.map(i => m[i]).sort(porPalo).forEach(c => orden.push(c));
      const sel = st.sel >= 0 ? m[st.sel] : null;
      manos[0] = orden; st.sel = sel ? orden.indexOf(sel) : -1;
      v.ordenarMano(orden); v.combinaciones(juntar(orden).grupos); if (st.sel >= 0) v.elegida(st.sel);
      OJ.snd.toque(); pintar();
    }

    /* ================= carga montón ================= */
    st.palo = 'oros'; let pendiente = 0;
    const pega = c => c.n === 1 || c.palo === st.palo || c.n === arriba().n;
    const jugablesCg = j => (desc.length ? manos[j].map((c, i) => (pega(c) ? i : -1)).filter(i => i >= 0) : []);
    function cgInicio() {
      st.ronda = 1; const b = nuevaBaraja(false), k = NR === 3 ? 6 : 7;
      for (let j = 0; j < n; j++) manos[j] = b.splice(0, k);
      desc = [b.pop()]; mazo = b; st.palo = desc[0].palo; primero = al(n);
      v.reiniciar(); st.fase = 'animando'; pintar();
      aviso('Carga montón', 'Empieza ' + nombre(primero), '#ffffff', 1300);
      v.repartir({ mano: manos[0].sort(porPalo), rivales: manos.slice(1).map(m => m.length), mazo: mazo.length, descarte: desc[0] }, () => {
        verMano(); pintar(); espera(0.5, () => cgTurno(primero));
      });
    }
    function cgTurno(j) {
      if (st.fin) return;
      st.turno = j; st.sel = -1; v.turno(j); st.reloj = RELOJ.carga;
      if (pendiente) {
        const k = pendiente; pendiente = 0;
        aviso(j === 0 && !opt.demo ? '¡Cargas ' + k + '!' : nombre(j) + ' carga ' + k, 'y pierde el turno', '#ff9a6a', 1200);
        if (j === 0) OJ.vib(30); else hablar(j, 'mal', 0.5);
        st.fase = 'animando'; pintar();
        return cgCargar(j, k, false, () => espera(0.4, () => cgTurno(sig(j))));
      }
      if (esIA(j)) { st.fase = 'ia'; pintar(); return espera(0.6 + Math.random() * 0.45, () => cgIa(j)); }
      st.fase = 'jugar'; verMano(); pintar();
    }
    /* carga k cartas (o, con hasta = true, hasta que salga una que pegue) */
    function cgCargar(j, k, hasta, cb) {
      if (k <= 0) return cb();
      const carta = sacarMazo(); if (!carta) return cb();
      st.fase = 'animando'; pintar();
      v.robar(j, j === 0 ? carta : null, 'mazo', () => {
        manos[j].push(carta); v.mazo(mazo.length);
        if (j === 0) { manos[0].sort(porPalo); v.mano(manos[0], null); }
        pintar();
        if (hasta && pega(carta)) return cb();
        cgCargar(j, hasta ? k : k - 1, hasta, cb);
      });
    }
    function cgJugar(j, i, nuevoPalo) {
      const c = manos[j].splice(i, 1)[0]; desc.push(c); st.pases = 0;
      st.palo = c.n === 1 ? nuevoPalo || c.palo : c.palo; st.sel = -1;
      st.fase = 'animando'; pintar();
      v.descartar(j, c, () => {
        if (j === 0) verMano();
        pintar();
        if (!manos[j].length) return espera(0.5, () => cgFin(j));
        let k = sig(j);
        if (c.n === 1) { aviso('¡Comodín!', 'Ahora va ' + ICO[st.palo] + ' ' + st.palo, '#ffe14d', 1200); OJ.snd.punto(); }
        else if (c.n === 2) { pendiente = 2; OJ.snd.toque(); }
        else if (c.n === 12) { aviso('¡Salta!', nombre(k) + ' pierde el turno', '#7fc8ff', 1100); OJ.snd.toque(); if (k !== j) hablar(k, 'mal', 0.4); k = sig(k); }
        if (manos[j].length === 1) { aviso(j === 0 && !opt.demo ? '¡Te queda una!' : '¡A ' + nombre(j) + ' le queda una!', 'Cuidado', '#ffe14d', 1200); hablar(j, 'bien', 0.4); }
        espera(0.35, () => cgTurno(k));
      });
    }
    function cgPasar(j) {
      st.pases++; OJ.snd.falla(); aviso('Pasa', nombre(j) + ' no tiene cómo tirar', '#ffffff', 900); hablar(j, 'paso', 0.5);
      const vivos = fuera.filter(x => !x).length;
      if (st.pases >= vivos) {      // nadie puede: gana quien tenga menos cartas
        let w = 0; for (let k = 1; k < n; k++) if (manos[k].length < manos[w].length) w = k;
        return espera(1, () => cgFin(w));
      }
      espera(0.8, () => cgTurno(sig(j)));
    }
    function paloFavorito(j, sin) {
      const cuenta = {}; PALOS.forEach(p => { cuenta[p] = 0; });
      manos[j].forEach((c, i) => { if (i !== sin && c.n !== 1) cuenta[c.palo] += 1 + (c.n === 2 || c.n === 12 ? 0.3 : 0); });
      if (dif === 0 && Math.random() < 0.5) return PALOS[al(4)];
      return PALOS.reduce((a, p) => (cuenta[p] > cuenta[a] ? p : a), PALOS[al(4)]);
    }
    /* máquina de la carga: mira su mano, el montón y cuántas cartas tienen los demás (eso está a la vista) */
    function cgIa(j) {
      const jug = jugablesCg(j);
      if (!jug.length) {
        if (!hayCartas()) return cgPasar(j);
        return cgCargar(j, 1, true, () => espera(0.35, () => cgIa(j)));
      }
      const m = manos[j], prox = sig(j), poquitas = manos[prox].length <= 2;
      let mejor = jug[0], ms = -1e9;
      jug.forEach(i => {
        const c = m[i]; let sc = Math.random() * [10, 3, 1][dif];
        if (dif > 0) {
          sc += m.filter((x, k) => k !== i && x.palo === c.palo).length * 1.5;        // seguir en el palo que más tiene
          if (c.n === 1) sc -= m.length > 2 ? 6 : -2;                                  // el comodín, para el final
          if (c.n === 2 || c.n === 12) sc += dif === 2 && poquitas ? 6 : 1;
          if (dif === 2 && c.palo !== st.palo && m.filter(x => x.palo === c.palo).length >= 3) sc += 2;   // cambia a su palo fuerte
        }
        if (sc > ms) { ms = sc; mejor = i; }
      });
      cgJugar(j, mejor, m[mejor].n === 1 ? paloFavorito(j, mejor) : null);
    }
    function cgFin(w) {
      v.turno(-1); st.turno = -1;
      for (let r = 1; r < n; r++) if (r !== w) v.voltear(r, manos[r]);
      if (w === 0 && !opt.demo) OJ.prog.evento('cartas.carga');
      aviso(w === 0 && !opt.demo ? '¡Ganaste!' : '¡Ganó ' + nombre(w) + '!', manos[w].length ? 'Tiene menos cartas' : 'Se quedó sin cartas', '#3ee0b0', 2000);
      hablar(w, 'gana', 0.7);
      espera(2.2, () => terminar(w));
    }

    /* ================= veintiuna ================= */
    st.fichas = new Array(n).fill(100); st.apuesta = new Array(n).fill(0); st.tapada = false;
    const jugadores = []; for (let j = 0; j < n; j++) if (j !== CAS) jugadores.push(j);
    const pasado = new Array(n).fill(false);
    function apuestas(f) { const l = [5, 10, 25, 50].filter(x => x <= f); if (!l.length || (f < 50 && l.indexOf(f) < 0)) l.push(f); return l; }
    function v21Mano() {
      if (st.fin) return;
      st.ronda++; ocultarRes();
      if (st.ronda > MANOS21) return v21Fin();
      v.reiniciar(); st.apuesta.fill(0); pasado.fill(false); for (let j = 0; j < n; j++) manos[j] = [];
      jugadores.forEach(j => { if (j !== 0 || esIA(0)) { if (!fuera[j]) apostar(j, iaApuesta(j), true); } });
      aviso('Mano ' + st.ronda, st.ronda === MANOS21 ? '¡La última!' : 'de ' + MANOS21, '#ffffff', 1000);
      if (esIA(0)) return espera(0.6, v21Repartir);
      st.turno = 0; st.fase = 'apostar'; st.reloj = RELOJ['21']; pintar();
    }
    function iaApuesta(j) {
      const f = st.fichas[j], quedan = MANOS21 - st.ronda + 1, lider = Math.max(...jugadores.map(k => st.fichas[k]));
      let a = dif === 0 ? [5, 10, 15, 20, 25][al(5)] : dif === 1 ? [10, 10, 15, 20][al(4)] : 10 + al(3) * 5;
      if (dif === 2 && quedan <= 3 && f < lider) a = Math.max(a, Math.ceil((lider - f) / quedan / 5) * 5 + 5);   // va atrás: se arriesga
      return Math.max(1, Math.min(f, a));
    }
    function apostar(j, x, callado) {
      st.apuesta[j] = Math.max(1, Math.min(st.fichas[j], x | 0));
      if (v.apuesta) v.apuesta(j, st.apuesta[j]);      // pila de fichas 3D frente al jugador
      if (!callado) { OJ.snd.ficha(); pintar(); }
      if (j === 0 && !esIA(0)) { st.fase = 'animando'; firma = ''; espera(0.2, v21Repartir); }
    }
    function v21Repartir() {
      mazo = nuevaBaraja(false);
      for (let j = 0; j < n; j++) manos[j] = j === CAS || (!fuera[j] && st.apuesta[j] > 0) ? [mazo.pop(), mazo.pop()] : [];
      st.tapada = true; st.fase = 'animando'; st.turno = -1; pintar();
      v.repartir({ mano: manos[0], rivales: manos.slice(1).map(m => m.length), mazo: mazo.length }, () => {
        for (let r = 1; r < n; r++) { if (r === CAS) v.voltear(r, [manos[r][0], null]); else if (manos[r].length) v.voltear(r, manos[r]); }
        pintar(); espera(0.7, () => v21Turno(jugadores.find(j => manos[j].length)));
      });
    }
    const v21Sig = j => { const i = jugadores.indexOf(j); for (let k = i + 1; k < jugadores.length; k++) if (manos[jugadores[k]].length) return jugadores[k]; return null; };
    function v21Turno(j) {
      if (st.fin) return;
      if (j == null) return v21Casa();
      st.turno = j; v.turno(j); st.reloj = RELOJ['21'];
      if (natural(manos[j])) {
        aviso(j === 0 && !opt.demo ? '¡Veintiuna!' : '¡Veintiuna de ' + nombre(j) + '!', 'As y figura de entrada', '#3ee0b0', 1300); OJ.snd.punto();
        if (j === 0 && !opt.demo) OJ.prog.evento('cartas.veintiuna');
        hablar(j, 'bien', 0.6);
        st.fase = 'ia'; pintar(); return espera(1.2, () => v21Turno(v21Sig(j)));
      }
      if (esIA(j)) { st.fase = 'ia'; pintar(); return espera(0.75 + Math.random() * 0.4, () => v21Ia(j)); }
      st.fase = 'pedir'; pintar();
    }
    function v21Pedir(j) {
      const c = mazo.pop(); st.fase = 'animando'; pintar();
      v.robar(j, c, 'mazo', () => {
        manos[j].push(c); v.mazo(mazo.length);
        const t = total(manos[j]).t; pintar();
        if (t > 21) {
          pasado[j] = true; OJ.snd.falla();
          aviso(j === 0 && !opt.demo ? '¡Te pasaste!' : nombre(j) + ' se pasó', t + ' puntos', '#ff7a6a', 1100); hablar(j, 'mal', 0.6);
          return espera(1.1, () => v21Turno(v21Sig(j)));
        }
        if (t === 21) { if (j === 0 && !opt.demo) OJ.prog.evento('cartas.veintiuna'); aviso(j === 0 && !opt.demo ? '¡21!' : '¡21 de ' + nombre(j) + '!', '', '#3ee0b0', 900); return espera(0.9, () => v21Turno(v21Sig(j))); }
        if (esIA(j)) return espera(0.55 + Math.random() * 0.3, () => v21Ia(j));
        st.fase = 'pedir'; st.reloj = Math.max(st.reloj, 10); pintar();
      });
    }
    function v21Plantar(j) {
      OJ.snd.toque(); if (j === 0 && !opt.demo) OJ.globo(avEl(0), 'Me planto'); else hablar(j, 'bien', 0.15);
      st.fase = 'ia'; pintar(); espera(0.45, () => v21Turno(v21Sig(j)));
    }
    /* máquina jugadora: ve sus cartas y la carta destapada de la casa, nada más */
    function v21Ia(j) {
      const { t, blando } = total(manos[j]), up = manos[CAS][0], u = up.n === 1 ? 11 : up.n >= 10 ? 10 : up.n;
      let pide;
      if (dif === 0) pide = t < 13 + al(5);
      else if (dif === 1) pide = blando ? t < 18 : t < 17 && !(t >= 13 && u <= 6 && Math.random() < 0.6);
      else if (blando) pide = t <= 17 || (t === 18 && u >= 9);
      else pide = t <= 11 || (t === 12 && (u < 4 || u > 6)) || (t >= 13 && t <= 16 && u >= 7);
      if (dif === 1 && t >= 12 && t <= 16 && Math.random() < 0.1) pide = !pide;       // a veces le pica la corazonada
      pide ? v21Pedir(j) : v21Plantar(j);
    }
    function v21Casa() {
      st.turno = CAS; v.turno(CAS); st.tapada = false; st.fase = 'ia';
      v.voltear(CAS, manos[CAS]); OJ.snd.toque(); pintar();
      const vivos = jugadores.filter(j => manos[j].length && !pasado[j]);
      const paso = () => {
        const t = total(manos[CAS]).t;
        if (vivos.length && t < 17) {
          const c = mazo.pop(); st.fase = 'animando'; pintar();
          return v.robar(CAS, c, 'mazo', () => { manos[CAS].push(c); v.mazo(mazo.length); pintar(); espera(0.6, paso); });
        }
        if (t > 21) { aviso('¡La casa se pasó!', t + ' puntos', '#3ee0b0', 1200); OJ.snd.punto(); }
        espera(t > 21 ? 1.2 : 0.6, v21Pagar);
      };
      espera(0.9, paso);
    }
    function v21Pagar() {
      v.turno(-1); st.turno = -1;
      const tc = total(manos[CAS]).t, nc = natural(manos[CAS]), quema = tc > 21, filas = [];
      jugadores.forEach(j => {
        if (!manos[j].length) return;
        const t = total(manos[j]).t, nat = natural(manos[j]), a = st.apuesta[j]; let d;
        if (t > 21) d = -a;
        else if (nat && !nc) d = Math.floor(a * 1.5);
        else if (nc && !nat) d = -a;
        else if (quema || t > tc) d = a;
        else if (t === tc) d = 0;
        else d = -a;
        st.fichas[j] += d;
        filas.push([j, t > 21 ? 'se pasó' : nat ? 'veintiuna' : t + ' vs ' + tc, (d > 0 ? '+' : '') + d + ' → 🔴' + st.fichas[j], d > 0 ? 'gana' : d < 0 ? 'pierde' : '']);
        if (st.fichas[j] <= 0) fuera[j] = true;
      });
      const d0 = filas.find(f => f[0] === 0);
      if (d0 && !opt.demo) {
        const x = parseInt(d0[2], 10);
        if (x > 0) { aviso('¡Ganaste ' + x + '!', 'fichas de juego', '#3ee0b0', 1500); OJ.snd.gana(); OJ.vib(40); }
        else if (x < 0) { aviso('Perdiste ' + (-x), 'fichas de juego', '#ff9a6a', 1500); OJ.snd.pierde(); }
        else aviso('Empate', 'te devuelven la apuesta', '#ffffff', 1300);
      }
      st.apuesta.fill(0);
      if (v.apuesta) for (let j = 0; j < n; j++) v.apuesta(j, 0);
      resultado('Mano ' + st.ronda + ' · la casa: ' + (quema ? 'se pasó' : tc), filas); pintar();
      if (fuera[0] && !opt.demo) return espera(2.8, v21Fin);
      if (jugadores.every(j => fuera[j])) return espera(2.8, v21Fin);
      espera(3.2, v21Mano);
    }
    function v21Fin() {
      ocultarRes();
      let w = jugadores[0]; jugadores.forEach(j => { if (st.fichas[j] > st.fichas[w]) w = j; });
      terminar(w);
    }

    /* ---------------- final ---------------- */
    function terminar(w) {
      if (st.fin) return;
      st.fin = true; st.fase = 'fin'; st.turno = -1; v.turno(-1); pintar(); ocultarRes();
      for (let j = 1; j < n; j++) if (j !== CAS) hablar(j, j === w ? 'gana' : 'fin', 0.6);
      let gano;
      if (V21) {
        const max = Math.max(...jugadores.map(j => st.fichas[j])), empate = jugadores.filter(j => st.fichas[j] === max).length > 1;
        gano = st.fichas[0] <= 0 ? false : jugadores.length === 1 ? (st.fichas[0] > 100 ? true : st.fichas[0] < 100 ? false : null) : st.fichas[0] === max ? (empate ? null : true) : false;
      } else gano = w === 0;
      if (gano) v.celebrar();
      if (opt.demo) return;
      gano ? OJ.snd.gana() : gano === false ? OJ.snd.pierde() : OJ.snd.punto();
      const titulo = V21 ? (gano ? '¡Ganaste!' : gano === null ? 'Quedaste igual' : st.fichas[0] <= 0 ? 'Te quedaste sin fichas' : jugadores.length === 1 ? 'Ganó la casa' : 'Ganó ' + nombre(w))
        : CH && fuera[0] && w !== 0 ? 'Quedaste fuera' : gano ? '¡Ganaste!' : 'Ganó ' + nombre(w);
      const filas = V21 ? jugadores.map(j => ({ nombre: nombre(j), valor: '🔴 ' + st.fichas[j], color: GENTE[j][2], cara: GENTE[j][1], gana: gano !== false ? j === 0 && gano : j === w }))
        : GENTE.map((g, j) => ({ nombre: g[0], valor: CH ? (fuera[j] && j !== w ? 'fuera · ' : '') + st.pts[j] : manos[j].length + (manos[j].length === 1 ? ' carta' : ' cartas'), color: g[2], cara: g[1], gana: j === w }));
      const res = V21 ? (gano ? 'Gané' : 'Jugué') + ' veintiuna en Juegos de Colombia: terminé con ' + st.fichas[0] + ' fichas'
        : (gano ? 'Gané' : 'Perdí') + ' una partida de ' + TITULO[J].toLowerCase();
      OJ.app.final({ juego: 'cartas', gano, titulo, filas, resumen: res, opt });
    }

    /* ---------------- acciones y toques ---------------- */
    function tocarCarta(i) {
      if (CH && st.fase === 'descartar') {
        if (i === st.sel) return chDescartar(0, i, false);
        st.sel = i; v.elegida(i); OJ.snd.toque(); pintar(); return;
      }
      if (CG && st.fase === 'jugar') {
        if (jugablesCg(0).indexOf(i) < 0) { OJ.toast('Esa no pega: tira del mismo palo o del mismo número'); OJ.snd.falla(); OJ.vib(25); return; }
        if (manos[0][i].n === 1) { st.sel = i; st.fase = 'palo'; v.elegida(i); OJ.snd.toque(); pintar(); return; }
        OJ.snd.toque(); cgJugar(0, i, null);
      }
    }
    function accion(k) {
      if (!k || st.fin || tuto || !humano()) return;
      if (k === 'ordenar') return chOrdenar();
      if (CH) {
        if (st.fase === 'robar' && (k === 'mazo' || k === 'descarte')) return chRobar(0, k);
        if (st.fase === 'descartar') {
          if (k === 'tirar' && st.sel >= 0) return chDescartar(0, st.sel, false);
          if (k === 'cerrar') {
            const m = manos[0];
            if (st.sel >= 0) { const r = m.filter((_, x) => x !== st.sel); if (esChinchon(r) || juntar(r).resto <= 5) return chDescartar(0, st.sel, true); }
            const mc = mejorCierre(m);
            if (mc && (mc.chinchon || mc.resto <= 5)) return chDescartar(0, mc.i, true);
            OJ.toast('Todavía te sobran más de 5'); OJ.snd.falla();
          }
        }
        return;
      }
      if (CG) {
        if (st.fase === 'palo' && k.startsWith('palo-')) return cgJugar(0, st.sel, k.slice(5));
        if (st.fase === 'jugar' && k === 'cargar' && !jugablesCg(0).length) { OJ.snd.toque(); return cgCargar(0, 1, true, () => { st.fase = 'jugar'; verMano(); pintar(); }); }
        if (st.fase === 'jugar' && k === 'pasar' && !jugablesCg(0).length && !hayCartas()) return cgPasar(0);
        return;
      }
      if (st.fase === 'apostar' && k.startsWith('ap-')) return apostar(0, +k.slice(3));
      if (st.fase === 'pedir' && k === 'pedir') return v21Pedir(0);
      if (st.fase === 'pedir' && k === 'plantar') return v21Plantar(0);
    }
    game.input = {
      down(x, y) {
        if (st.fin || tuto || !humano()) return;
        if (CH && st.fase === 'robar') { if (v.mazoEn(x, y)) accion('mazo'); else if (v.descarteEn(x, y)) accion('descarte'); return; }
        if (CG && st.fase === 'palo') { const i = v.cartaEn(x, y); if (i === st.sel || i < 0) { st.fase = 'jugar'; st.sel = -1; v.elegida(-1); pintar(); } return; }
        if (CG && st.fase === 'jugar' && v.mazoEn(x, y) && !jugablesCg(0).length) return accion('cargar');
        const i = v.cartaEn(x, y); if (i >= 0) tocarCarta(i);
      }
    };
    /* para pruebas */
    game.accion = accion;
    game.tocarCarta = i => { if (humano()) tocarCarta(i); };
    game.humano = humano;
    game.ver = () => ({ fase: st.fase, turno: st.turno, ronda: st.ronda, fin: st.fin, mano: manos[0].map(nomC), pts: st.pts.slice(), fichas: st.fichas.slice(), fuera: fuera.slice(), mazo: mazo.length, desc: desc.length, palo: st.palo });
    game.juntar = juntar; game.total = total;

    game.resize = (w, h) => v.resize(w, h);
    game.update = function (dt) {
      v.update(dt);
      if (st.fase === 'espera' && !v.ocupado()) { st.t -= dt; if (st.t <= 0) { const f = st.fn; st.fn = null; f(); } }
      if (st.dice) { st.dice.en -= dt; if (st.dice.en <= 0) { OJ.globo(avEl(st.dice.j), st.dice.t); st.dice = null; } }
      if (humano() && !tuto && opt.reloj !== false) {
        st.reloj -= dt;
        R.reloj.style.transform = 'scaleX(' + Math.max(0, st.reloj / RELOJ[J]).toFixed(3) + ')'; R.reloj.classList.toggle('poco', st.reloj < 5);
        if (st.reloj <= 0) solo();
      }
    };
    game.dispose = function () { hud.remove(); if (OJ.input === game.input) OJ.input = null; v.dispose(); };
    game.reiniciar = () => OJ.app.jugar('cartas', opt);

    OJ.input = game.input;
    rivalesVista(); pintar();
    espera(0.05, CH ? chRonda : CG ? cgInicio : v21Mano);
    if (!opt.demo) { const k = 1 + al(NR); st.dice = { j: k, t: k === CAS ? 'Hagan sus apuestas' : '¡Buena suerte!', en: 0.9 }; }
    return game;
  };
})();
