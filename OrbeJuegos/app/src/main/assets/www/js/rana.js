/*
 * Rana de argollas — reglas, turnos, máquina rival e interfaz. Lo visual y la física están en rana3d.js (OJ.Rana3D).
 *   OJ.Rana({ modo: 'ia' | '2j', dif: 0..2, meta: 1000 | 2000 | 3000 })      por defecto { modo: 'ia', dif: 1, meta: 1000 }
 * Reglas:
 *  · Cada turno se lanzan 6 argollas. Gana quien llegue primero a la meta.
 *  · Boca 500 · molino 200 · puentes 150 · huecos de 10 a 100 · si la argolla queda sobre la mesa, 5.
 *  · Cada turno hay una casilla de la suerte (con aro de luz) que vale doble.
 *  · Racha: cada 3 argollas seguidas que entran en una casilla dan +100.
 * Controles (como el tejo): pon el dedo, arrástralo hacia abajo para la fuerza y a los lados para apuntar; si curvas el dedo, la
 * argolla sale con efecto. En fácil la guía muestra todo el recorrido y dice a qué casilla va; en difícil la guía es corta.
 * Todas las esperas avanzan por update(dt).
 */
(function () {
  'use strict';
  const { clamp } = OJ;
  const POR_TURNO = 6, MESA = 5, BONO_RACHA = 100, BONO_PERFECTO = 200;
  const EQ = [{ c: '#1e56c9' }, { c: '#d0202f' }];
  /* pulso (cuánto tiembla la puntería mientras apuntas), guía y error de la máquina, por dificultad */
  const SWAY = [0.0025, 0.0045, 0.007], SUELTA = [0.002, 0.004, 0.006], GUIA = [1, 1, 0.5];
  const IA_ANG = [0.022, 0.013, 0.009], IA_F = [0.065, 0.038, 0.027], IA_FALLA = [0.2, 0.11, 0.05], IA_SUERTE = [0.15, 0.3, 0.45];
  /* a qué le apunta la máquina (peso de cada casilla) */
  const IA_PLAN = [
    { boca: 4, molino: 8, puenteI: 6, puenteD: 6, fondoI: 10, fondoD: 10, medioI: 14, medioD: 14, frenteCI: 10, frenteCD: 10, frenteI: 5, frenteD: 5 },
    { boca: 12, molino: 12, puenteI: 8, puenteD: 8, fondoI: 14, fondoD: 14, medioI: 10, medioD: 10, frenteCI: 3, frenteCD: 3 },
    { boca: 26, molino: 16, puenteI: 9, puenteD: 9, fondoI: 15, fondoD: 15, medioI: 4, medioD: 4 }
  ];
  const SUERTE = ['molino', 'puenteI', 'puenteD', 'fondoI', 'fondoD', 'medioI', 'medioD', 'frenteCI', 'frenteCD'];
  const NOM_CAS = { boca: 'la boca', molino: 'el molino', puenteI: 'el puente', puenteD: 'el puente' };

  let estilos = false;
  function css() {
    if (estilos) return; estilos = true;
    const s = document.createElement('style');
    s.textContent = `.rn-hud .tuto-mano{animation-name:tuto-baja}
.rn-hud .bol-chips span.suerte{color:#9dff6a;border-color:rgba(157,255,106,.6)}
.rn-hud .lbl [data-r="va"]{color:#ffe08a}.rn-hud .lbl [data-r="va"].bien{color:#9dff6a}
@media (max-height:700px){.rn-hud .tuto-mano{animation-name:tuto-baja-c}}`;
    document.head.appendChild(s);
  }

  OJ.Rana = function (opt) {
    opt = Object.assign({ modo: 'ia', dif: 1, meta: 1000 }, opt);
    opt.dif = clamp(opt.dif | 0, 0, 2); opt.meta = +opt.meta || 1000;
    css();
    const v = OJ.Rana3D({});
    const CAS = v.CASILLAS, cas = id => CAS.find(c => c.id === id), ANG = v.ANG_MAX;
    const game = { scene: v.scene, cam: v.cam, exposure: v.exposure, nombre: 'rana', vista: v, resize: v.resize, auto: false };
    const nombres = opt.modo === 'ia' ? ['Tú', 'Máquina'] : ['Jugador 1', 'Jugador 2'];
    const esIA = t => game.auto || (opt.modo === 'ia' && t === 1);
    const difJ = opt.modo === 'ia' ? opt.dif : 1;           // ayudas del jugador: en 2 jugadores, las de normal
    const st = { pts: [0, 0], turno: 0, ronda: 1, arg: 0, racha: 0, aciertos: 0, parcial: 0, suerte: null, fase: 'apunta', t: 0, fn: null,
      arr: false, sx: 0, sy: 0, px: 0, py: 0, camino: [], pot: 0, aim: 0, ef: 0, tt: 0, iaT: 0, ia: null, rapido: false, fin: false, ultimo: null };
    game.st = st;
    let aprendido = OJ.store.get('rana.tiros', 0);
    const FB = OJ.Rana3D.apuntarA('boca').fuerza;

    /* ---------------- interfaz ---------------- */
    const hud = OJ.el('div', 'hud tejo-hud bol-hud rn-hud', `
      <div class="tj-top">
        <div class="marc"><div class="marc-l" data-r="l"><i class="band"></i><b data-r="s0">0</b></div><div class="marc-c"><span>🐸</span><b>${OJ.prog ? OJ.prog.miles(opt.meta) : opt.meta}</b></div><div class="marc-r" data-r="r"><b data-r="s1">0</b><i class="band"></i></div></div>
        <div class="marc-n"><button class="ic" data-a="pausa" aria-label="Menú">☰</button><span data-r="n0">${nombres[0]}</span><span class="marc-ronda" data-r="ronda"></span><span data-r="n1">${nombres[1]}</span><span class="tejos-rest bol-rest" data-r="rest"></span></div>
        <div class="turno tj-turno" data-r="turno"></div>
        <div class="bol-chips" data-r="chips"></div>
      </div>
      <div class="tuto oculto" data-r="tuto"><div class="tuto-mano">👆</div><div class="tuto-t"><b>1.</b> Pon el dedo en la pantalla<br><b>2.</b> Arrástralo hacia abajo: fuerza<br><b>3.</b> A los lados: puntería · suelta<br><b>✦</b> Curva el dedo y sale con efecto</div></div>
      <div class="hud-bot">
        <div class="lbl"><span>Fuerza</span><span data-r="va">Boca 500 · Molino 200 · Puentes 150</span></div>
        <div class="bar"><i data-r="bar"></i><em style="left:${(FB * 100).toFixed(1)}%">boca</em></div>
        <div class="ayuda" data-r="ayuda"></div>
      </div>`);
    OJ.ui.appendChild(hud);
    const R = {}; hud.querySelectorAll('[data-r]').forEach(e => { R[e.dataset.r] = e; });
    hud.querySelector('[data-a="pausa"]').onclick = () => OJ.app.pausa(game);
    const humano = () => st.fase === 'apunta' && !esIA(st.turno) && !st.fin;
    const cuenta = eq => !!OJ.prog && !esIA(eq) && !game.auto;
    const valorCas = id => { const c = cas(id); return c ? c.puntos * (id === st.suerte ? 2 : 1) : 0; };
    const LEYENDA = 'Boca 500 · Molino 200 · Puentes 150';

    function pintar() {
      R.s0.textContent = st.pts[0]; R.s1.textContent = st.pts[1]; R.ronda.textContent = 'Ronda ' + st.ronda;
      R.l.classList.toggle('on', st.turno === 0 && !st.fin); R.r.classList.toggle('on', st.turno === 1 && !st.fin);
      const quedan = POR_TURNO - st.arg;
      R.turno.textContent = st.fin ? '' : (esIA(st.turno) && opt.modo === 'ia' ? 'Lanza la máquina' : opt.modo === 'ia' ? 'Te toca lanzar' : 'Lanza ' + nombres[st.turno]) + (st.parcial ? ' · +' + st.parcial : '');
      R.turno.style.background = EQ[st.turno].c;
      R.rest.style.color = st.turno ? '#ff8f98' : '#8fb8ff';
      R.rest.innerHTML = st.fin ? '' : Array.from({ length: POR_TURNO }, (_, i) => `<i class="${i < quedan ? 'q' : ''}"></i>`).join('');
      const chips = [];
      if (!st.fin && st.suerte) chips.push(`<span class="suerte">🍀 ${cas(st.suerte).puntos} vale doble</span>`);
      if (!st.fin && st.racha > 0) chips.push(`<span class="fuego">🔥 Racha ${st.racha % 3 || 3}/3</span>`);
      R.chips.innerHTML = chips.join('');
      R.ayuda.textContent = humano() ? 'Arrastra hacia abajo y suelta' : (esIA(st.turno) && !st.fin && opt.modo === 'ia' && !game.auto) ? (st.rapido ? '⏩ Adelantando…' : 'Toca la pantalla para adelantar ⏩') : '';
      R.ayuda.classList.toggle('late', humano());
      R.tuto.classList.toggle('oculto', !(humano() && aprendido < 3));
    }
    function sumar(eq, n) {
      if (!n) return;
      st.pts[eq] += n; const p = eq ? R.s1 : R.s0; p.classList.remove('sube'); void p.offsetWidth; p.classList.add('sube');
    }
    const aviso = (t, s, c, ms) => { OJ.gran(t, s, c || '#ffffff', ms || 1300); if (game.log) game.log.push(t + (s ? ' · ' + s : '')); };

    /* ---------------- flujo ---------------- */
    function espera(seg, fn) { st.fase = 'espera'; st.t = seg; st.fn = fn; }
    function ponerSuerte() {
      let id; do id = SUERTE[Math.floor(Math.random() * SUERTE.length)]; while (id === st.suerte && SUERTE.length > 1);
      st.suerte = id; v.resaltar(id);
    }
    function tomar() {
      st.fase = 'apunta'; st.arr = false; st.pot = 0; st.aim = 0; st.ef = 0; st.ia = null;
      st.iaT = game.auto ? 0.5 : 0.95; R.bar.style.width = '0%'; R.va.textContent = LEYENDA; R.va.classList.remove('bien');
      v.guia(null); v.brazo(null); v.guiaLargo(GUIA[difJ]);
      pintar();
    }
    function lanzar(a, f, e) {
      a = clamp(a, -ANG * 1.4, ANG * 1.4); f = clamp(f, 0, 1); e = clamp(e || 0, -1, 1);
      if (!isFinite(a) || !isFinite(f)) { a = 0; f = 0.5; }
      if (!v.lanzar(a, f, e, resultado)) return false;
      st.fase = 'vuelo'; st.ultimo = { a, f, e }; v.guia(null);
      R.ayuda.textContent = ''; R.ayuda.classList.remove('late'); R.tuto.classList.add('oculto');
      return true;
    }
    /* La máquina escoge una casilla (a veces la de la suerte), apunta con la física y le tiembla el pulso según su nivel */
    function planIA() {
      const d = opt.dif;
      let id;
      if (st.suerte && Math.random() < IA_SUERTE[d]) id = st.suerte;
      else {
        const pl = IA_PLAN[d]; let tot = 0; for (const k in pl) tot += pl[k];
        let u = Math.random() * tot; for (const k in pl) { u -= pl[k]; if (u <= 0) { id = k; break; } }
        if (!id) id = 'medioI';
      }
      return id;
    }
    function lanzarIA() {
      const d = game.auto ? 1 : opt.dif, id = st.ia || planIA(), a = v.apuntarA(id);
      // si va muy adelante se relaja; si va perdiendo, se concentra
      const dif = st.pts[st.turno] - st.pts[1 - st.turno], k = game.auto ? 1 : dif > opt.meta * 0.25 ? 1.45 : dif < -opt.meta * 0.25 ? 0.85 : 1;
      const mal = Math.random() < IA_FALLA[d] ? 3 : 1;
      lanzar(a.angulo + OJ.gauss() * IA_ANG[d] * k * mal, a.fuerza + OJ.gauss() * IA_F[d] * k * mal, 0);
    }
    function resultado(r) {
      if (st.fin) return;
      const eq = st.turno, ia = esIA(eq), lento = ia && !game.auto ? 0.8 : 1;
      let val = 0, txt = '';
      if (r.casilla) {
        const doble = r.casilla === st.suerte; val = r.puntos * (doble ? 2 : 1);
        st.racha++; st.aciertos++;
        if (r.tipo === 'boca') { v.celebrar('boca'); aviso('¡EN LA BOCA! 🐸', '+' + val + ' puntos' + (doble ? ' · doble' : ''), '#8dff5a', 2300); }
        else {
          v.celebrar(r.tipo, r.casilla);
          txt = r.tipo === 'molino' ? '¡Molino!' : r.tipo === 'puente' ? '¡Puente!' : doble ? '¡Casilla de la suerte!' : r.puntos >= 100 ? '¡Al fondo!' : '+' + val;
          aviso(txt, (txt.startsWith('+') ? '' : '+' + val + ' puntos') + (doble && txt !== '¡Casilla de la suerte!' ? ' · doble 🍀' : doble ? ' · vale doble 🍀' : ''), r.puntos >= 150 || doble ? '#ffe14d' : '#ffffff', r.puntos >= 150 ? 1600 : 1200);
        }
        if (cuenta(eq)) {
          OJ.prog.evento('rana.puntos', val);
          if (r.tipo === 'boca') OJ.prog.evento('rana.boca'); else if (r.tipo === 'molino') OJ.prog.evento('rana.molino'); else if (r.tipo === 'puente') OJ.prog.evento('rana.puente');
          if (doble) OJ.prog.evento('rana.suerte');
        }
      } else {
        st.racha = 0;
        if (r.tipo === 'mesa') { val = MESA; aviso('En la mesa', '+' + MESA + ' · no cayó en ningún hueco', '#ffffff', 1100); OJ.snd.ficha(); }
        else {
          const casi = r.por === 'corto' ? ['Corta', 'Le faltó fuerza: arrastra más abajo'] : r.por === 'largo' ? ['Se pasó', 'Mucha fuerza: arrastra menos'] : r.por === 'salio' ? ['Se salió', 'Rodó fuera de la mesa'] : ['Por un lado', 'Se fue fuera de la mesa'];
          aviso(casi[0], ia ? '' : casi[1], '#ffffff', 1200); OJ.snd.falla();
        }
        if (cuenta(eq) && val) OJ.prog.evento('rana.puntos', val);
      }
      sumar(eq, val); st.parcial += val;
      let bono = 0;
      if (r.casilla && st.racha > 0 && st.racha % 3 === 0) {
        bono = BONO_RACHA; sumar(eq, bono); st.parcial += bono;
        if (cuenta(eq)) { OJ.prog.evento('rana.racha'); OJ.prog.evento('rana.puntos', bono); }
      }
      st.arg++;
      pintar();
      const sigue = () => {
        if (st.pts[eq] >= opt.meta) return terminar(eq);
        if (st.arg >= POR_TURNO) return finTurno();
        tomar();
      };
      const pausa = (r.tipo === 'boca' ? 2.3 : r.casilla ? 1.1 : 0.8) * lento;
      if (bono) espera(pausa, () => { aviso('¡Racha de 3! 🔥', '+' + BONO_RACHA + ' de bono', '#ffa45a', 1400); OJ.snd.punto(); OJ.vib(50); espera(1.3 * lento, sigue); });
      else espera(pausa, sigue);
    }
    function finTurno() {
      const eq = st.turno;
      const cambia = () => {
        st.fase = 'recoge';
        v.limpiar(() => {
          st.turno = 1 - eq; st.arg = 0; st.parcial = 0; st.racha = 0; st.aciertos = 0;
          if (st.turno === 0) st.ronda++;
          ponerSuerte();
          if (opt.modo !== 'ia') OJ.toast('Turno de ' + nombres[st.turno]);
          tomar();
        });
      };
      if (st.aciertos >= POR_TURNO) {
        sumar(eq, BONO_PERFECTO); st.parcial += BONO_PERFECTO; pintar();
        if (cuenta(eq)) { OJ.prog.evento('rana.perfecto'); OJ.prog.evento('rana.puntos', BONO_PERFECTO); }
        OJ.snd.gana(); v.celebrar('gana'); aviso('¡Turno perfecto!', 'Las 6 argollas en casilla · +' + BONO_PERFECTO, '#ffe14d', 2000);
        if (st.pts[eq] >= opt.meta) return espera(2, () => terminar(eq));
        return espera(2.1, cambia);
      }
      cambia();
    }
    function terminar(eq) {
      st.fin = true; st.fase = 'fin'; v.resaltar(null); v.guia(null); v.brazo(null); pintar();
      v.celebrar('gana');
      const gano = opt.modo !== 'ia' || eq === 0;
      gano ? OJ.snd.gana() : OJ.snd.pierde();
      OJ.app.final({ juego: 'rana', gano: opt.modo === 'ia' ? eq === 0 : null, titulo: opt.modo === 'ia' ? (eq === 0 ? '¡Ganaste!' : 'Ganó la máquina') : '¡Ganó ' + nombres[eq] + '!',
        marcador: [[nombres[0], st.pts[0]], [nombres[1], st.pts[1]]], opt });
    }

    /* ---------------- entrada: como el tejo ---------------- */
    function gesto() {
      st.pot = clamp((st.py - st.sy) / (OJ.H * 0.27), 0, 1);
      st.aim = clamp(-(st.px - st.sx) / (OJ.W * 0.42), -1, 1);
      // curva del dedo: cuánto se aleja el camino de la línea recta entre el inicio y donde va el dedo
      const dx = st.px - st.sx, dy = st.py - st.sy, L = Math.hypot(dx, dy); let dev = 0;
      if (L > 40) for (const q of st.camino) { const d = ((q[0] - st.sx) * dy - (q[1] - st.sy) * dx) / L; if (Math.abs(d) > Math.abs(dev)) dev = d; }
      const e = clamp(dev / (OJ.W * 0.12), -1, 1);
      st.ef = Math.abs(e) < 0.25 ? 0 : (e - Math.sign(e) * 0.25) / 0.75;
    }
    function valores() {
      const sw = SWAY[difJ];
      const a = st.aim * ANG + Math.sin(st.tt * 2.3) * sw + Math.sin(st.tt * 3.7 + 1) * sw * 0.5;
      const f = clamp(st.pot + Math.sin(st.tt * 1.9 + 2) * sw * 1.5, 0, 1);
      return { a, f, e: st.ef };
    }
    game.input = {
      down(x, y) {
        if (!humano()) { if (!st.rapido && opt.modo === 'ia' && esIA(st.turno) && !st.fin && !game.auto) { st.rapido = true; pintar(); } return; }
        st.arr = true; st.sx = st.px = x; st.sy = st.py = y; st.camino = [[x, y]]; st.pot = 0; st.aim = 0; st.ef = 0; R.tuto.classList.add('oculto'); R.ayuda.classList.remove('late');
      },
      move(x, y) { if (!st.arr) return; st.px = x; st.py = y; st.camino.push([x, y]); if (st.camino.length > 80) st.camino.splice(1, 1); gesto(); },
      up() {
        if (!st.arr) return; st.arr = false;
        if (st.pot < 0.08) { st.pot = 0; v.guia(null); v.brazo(null); R.bar.style.width = '0%'; R.va.textContent = LEYENDA; pintar(); return; }
        aprendido++; OJ.store.set('rana.tiros', aprendido);
        const q = valores(), e = SUELTA[difJ];
        lanzar(q.a + OJ.gauss() * e, q.f + OJ.gauss() * e * 3, q.e);
      }
    };
    /* Para pruebas: lanza con ángulo, fuerza y efecto; o simula el dedo de una persona que apunta a una casilla */
    game.probar = (a, f, e) => (st.fase === 'apunta' ? lanzar(a, f, e) : false);
    game.probarDedo = function (id, errDedo) {        // apunta con el gesto real (con su temblor y su error al soltar)
      if (!humano()) return false;
      const s = v.apuntarA(id), err = errDedo == null ? 3 : errDedo;
      const x0 = OJ.W / 2, y0 = OJ.H * 0.45;
      game.input.down(x0, y0);
      const x1 = x0 - s.angulo / ANG * OJ.W * 0.42 + OJ.gauss() * err, y1 = y0 + s.fuerza * OJ.H * 0.27 + OJ.gauss() * err;
      game.input.move((x0 + x1) / 2, (y0 + y1) / 2); game.input.move(x1, y1);
      st.tt += Math.random() * 10;
      game.input.up(x1, y1); return true;
    };

    /* ---------------- bucle ---------------- */
    game.update = function (dt) {
      if (st.rapido && (!esIA(st.turno) || st.fin)) { st.rapido = false; pintar(); }
      if (st.rapido) dt *= 3;
      v.update(dt);
      st.tt += dt;
      if (st.fase === 'apunta') {
        if (esIA(st.turno)) {
          if (!st.ia) st.ia = planIA();
          st.iaT -= dt; const k = clamp(1 - st.iaT / 0.8, 0, 1);
          v.brazo(k * 0.85, 0);
          if (st.iaT <= 0) lanzarIA();
        } else if (st.arr) {
          const q = valores();
          v.brazo(q.f, q.a);
          if (st.pot > 0.03) {
            v.guia(q.a, q.f, q.e);
            R.bar.style.width = Math.round(q.f * 100) + '%';
            let va = q.e ? 'Efecto ' + (q.e > 0 ? 'a la derecha ↷' : 'a la izquierda ↶') : LEYENDA, bien = false;
            if (difJ === 0) {         // fácil: la guía dice a dónde va
              const r = v.tray(q.a, q.f, q.e, v.hora());
              va = r.casilla ? 'Va para ' + (NOM_CAS[r.casilla] || 'el ' + r.puntos) + ' · ' + valorCas(r.casilla) : r.tipo === 'mesa' ? 'Queda en la mesa · 5' : 'Se va por fuera';
              bien = !!r.casilla;
            }
            R.va.textContent = va; R.va.classList.toggle('bien', bien);
            R.ayuda.textContent = st.pot < 0.08 ? 'Sigue arrastrando hacia abajo' : 'Suelta para lanzar · a los lados apuntas';
          } else v.guia(null);
        }
      } else if (st.fase === 'espera') {
        st.t -= dt; if (st.t <= 0) { const f = st.fn; st.fn = null; f(); }
      }
    };
    game.dispose = function () { hud.remove(); if (OJ.input === game.input) OJ.input = null; v.dispose(); };
    game.reiniciar = () => OJ.app.jugar('rana', opt);

    OJ.input = game.input;
    ponerSuerte();
    tomar();
    return game;
  };
})();
