/*
 * Canicas en el círculo — reglas, turnos, máquina rival e interfaz. Lo visual y la física están en canicas3d.js
 * (OJ.Canicas3D y OJ.CanicasFis).
 *   OJ.Canicas({ modo: 'ia' | '2j', dif: 0..2, canicas: 3 | 5 })      por defecto { modo: 'ia', dif: 1, canicas: 3 }
 * Reglas:
 *  · Cada jugador pone sus canicas en el círculo y tiene su «tirito» (la canica con aro blanco).
 *  · Al empezar el turno se tira desde la raya (toca la raya para correr el tirito a los lados).
 *  · Las canicas que saques del círculo son tuyas y sigues tirando desde donde quedó tu tirito. Si no sacas nada, pasa el turno.
 *  · Si tu tirito queda dentro del círculo, en tu siguiente tiro tienes que sacarlo; si no sale, devuelves una canica al círculo
 *    y vuelves a la raya.
 *  · Cuando el círculo queda vacío gana quien tenga más canicas.
 * Controles: toca tu tirito y arrastra hacia atrás (como una cauchera): la distancia es la fuerza; suelta para el tingazo.
 * La máquina prueba tiros con la misma física (OJ.CanicasFis) y escoge según su nivel. Todas las esperas van por update(dt).
 */
(function () {
  'use strict';
  const { clamp } = OJ;
  const F = OJ.CanicasFis, RC = F.RC, BR = F.BR, RAYA = F.RAYA;
  const COL = ['#1f7ae0', '#e5352b'], EQ = ['#1e56c9', '#d0202f'];
  const TID = ['t0', 't1'], PARQUE = [[-1.25, RAYA + 0.22], [1.25, RAYA + 0.22]];
  const SW = [0.004, 0.008, 0.013], SUELTA = [0.004, 0.008, 0.012];
  const IA_ANG = [0.055, 0.028, 0.011], IA_F = [0.08, 0.05, 0.025], IA_TOP = [0.4, 0.15, 0.02], IA_CAND = 48;

  let estilos = false;
  function css() {
    if (estilos) return; estilos = true;
    const s = document.createElement('style');
    s.textContent = `.cn-hud .marc-c span{font-size:13px}
.cn-hud .marc-l b,.cn-hud .marc-r b{min-width:40px}
.cn-hud .tj-turno.debe{box-shadow:0 3px 10px rgba(0,0,0,.35),inset 0 0 0 2px #ffd34d}`;
    document.head.appendChild(s);
  }

  OJ.Canicas = function (opt) {
    opt = Object.assign({ modo: 'ia', dif: 1, canicas: 3 }, opt);
    opt.dif = clamp(opt.dif | 0, 0, 2); opt.canicas = +opt.canicas === 5 ? 5 : 3;
    css();
    const v = OJ.Canicas3D({ colores: COL });
    const game = { scene: v.scene, cam: v.cam, exposure: v.exposure, nombre: 'canicas', vista: v, resize: v.resize, auto: false };
    const nombres = opt.modo === 'ia' ? ['Tú', 'Máquina'] : ['Jugador 1', 'Jugador 2'];
    const esIA = j => game.auto || (opt.modo === 'ia' && j === 1);
    const difJ = opt.modo === 'ia' ? opt.dif : 1;
    const sim = new F();
    const st = { P: [0, 0], gan: [[], []], turno: 0, fase: 'espera', t: 0, fn: null, enJuego: [], tir: [{ raya: true, debe: false, x: -0.3 }, { raya: true, debe: false, x: 0.3 }],
      arr: false, desliza: false, ang: 0, pot: 0, tt: 0, tiros: 0, sinSacar: 0, ia: null, rapido: false, fin: false, inicioDebe: false };
    game.st = st;
    let aprendido = OJ.store.get('canicas.tiros', 0);

    /* ---------------- armar el círculo ---------------- */
    function armar() {
      const n = opt.canicas * 2, pos = [];
      if (n === 6) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; pos.push([Math.cos(a) * 0.34, Math.sin(a) * 0.34]); }
      else {
        for (let k = 0; k < 3; k++) { const a = k * 2 * Math.PI / 3 + 0.3; pos.push([Math.cos(a) * 0.2, Math.sin(a) * 0.2]); }
        for (let k = 0; k < 7; k++) { const a = k * 2 * Math.PI / 7; pos.push([Math.cos(a) * 0.53, Math.sin(a) * 0.53]); }
      }
      const l = pos.map((p, i) => ({ id: i, 'dueño': i % 2, x: p[0] + (Math.random() - 0.5) * 0.05, z: p[1] + (Math.random() - 0.5) * 0.05 }));
      l.push({ id: TID[0], 'dueño': 0, x: PARQUE[0][0], z: PARQUE[0][1], tirito: true });
      l.push({ id: TID[1], 'dueño': 1, x: PARQUE[1][0], z: PARQUE[1][1], tirito: true });
      v.armar(l);
      st.enJuego = pos.map((p, i) => i);
    }
    const bola = id => v.fis.b[v.fis.indice(id)];
    const dentro = id => { const b = bola(id); return !!b && b.on && b.x * b.x + b.z * b.z < RC * RC; };
    const quedan = () => st.enJuego.length;

    /* ---------------- interfaz ---------------- */
    const hud = OJ.el('div', 'hud tejo-hud cn-hud', `
      <div class="tj-top">
        <div class="marc"><div class="marc-l" data-r="l"><i class="band"></i><b data-r="s0">0</b></div><div class="marc-c"><span>⭕</span><b data-r="quedan">0</b></div><div class="marc-r" data-r="r"><b data-r="s1">0</b><i class="band"></i></div></div>
        <div class="marc-n"><button class="ic" data-a="pausa" aria-label="Menú">☰</button><span data-r="n0">${nombres[0]}</span><span class="marc-ronda">En el círculo</span><span data-r="n1">${nombres[1]}</span></div>
        <div class="turno tj-turno" data-r="turno"></div>
      </div>
      <div class="tuto oculto" data-r="tuto"><div class="tuto-mano">👆</div><div class="tuto-t"><b>1.</b> Toca tu tirito (el del aro blanco)<br><b>2.</b> Arrastra hacia atrás: fuerza y dirección<br><b>3.</b> Suelta para el tingazo<br><b>✦</b> Toca la raya para correr el tirito</div></div>
      <div class="hud-bot">
        <div class="lbl"><span>Fuerza</span><span data-r="info"></span></div>
        <div class="bar"><i data-r="bar"></i></div>
        <div class="ayuda" data-r="ayuda"></div>
      </div>`);
    OJ.ui.appendChild(hud);
    const R = {}; hud.querySelectorAll('[data-r]').forEach(e => { R[e.dataset.r] = e; });
    hud.querySelector('[data-a="pausa"]').onclick = () => OJ.app.pausa(game);
    const humano = () => st.fase === 'apunta' && !esIA(st.turno) && !st.fin;
    const cuenta = j => !!OJ.prog && !esIA(j) && !game.auto;

    function pintar() {
      R.s0.textContent = st.P[0]; R.s1.textContent = st.P[1]; R.quedan.textContent = quedan();
      R.l.classList.toggle('on', st.turno === 0 && !st.fin); R.r.classList.toggle('on', st.turno === 1 && !st.fin);
      const j = st.turno, t = st.tir[j];
      R.turno.textContent = st.fin ? '' : (esIA(j) && opt.modo === 'ia' ? 'Tira la máquina' : opt.modo === 'ia' ? 'Te toca' : 'Tira ' + nombres[j]) + (t.debe ? (esIA(j) && opt.modo === 'ia' ? ' · tiene que sacar su tirito' : ' · ¡saca tu tirito del círculo!') : t.raya ? ' desde la raya' : '');
      R.turno.style.background = EQ[j]; R.turno.classList.toggle('debe', !st.fin && t.debe);
      R.info.textContent = st.fin ? '' : 'Canicas: ' + opt.canicas + ' cada uno · ' + quedan() + ' en el círculo';
      if (!st.arr) R.ayuda.textContent = humano() ? (t.raya ? 'Arrastra el tirito hacia atrás · toca la raya para correrlo' : 'Arrastra el tirito hacia atrás y suelta') :
        (esIA(j) && !st.fin && opt.modo === 'ia' && !game.auto) ? (st.rapido ? '⏩ Adelantando…' : 'Toca la pantalla para adelantar ⏩') : '';
      R.ayuda.classList.toggle('late', humano() && !st.arr);
      R.tuto.classList.toggle('oculto', !(humano() && !st.arr && aprendido < 3));
    }
    function sumar(j) { const p = j ? R.s1 : R.s0; p.classList.remove('sube'); void p.offsetWidth; p.classList.add('sube'); }
    const aviso = (t, s, c, ms) => { OJ.gran(t, s, c || '#ffffff', ms || 1300); if (game.log) game.log.push(t + (s ? ' · ' + s : '')); };

    /* ---------------- flujo (las esperas corren cuando la vista termina sus animaciones) ---------------- */
    function espera(seg, fn) { st.fase = 'espera'; st.t = seg; st.fn = fn; }
    function empezarTurno() {
      const j = st.turno, o = 1 - j, t = st.tir[j];
      // el tirito del otro: si quedó afuera se guarda a un lado; si quedó adentro se queda (estorba y se puede sacar)
      if (!dentro(TID[o])) { v.mover(TID[o], PARQUE[o][0], PARQUE[o][1]); st.tir[o].raya = true; st.tir[o].debe = false; }
      if (dentro(TID[j])) { t.raya = false; t.debe = true; }
      else { t.raya = true; t.debe = false; v.mover(TID[j], t.x, RAYA); }
      if (opt.modo !== 'ia' && !game.auto) OJ.toast('Turno de ' + nombres[j]);
      apuntar();
    }
    function apuntar() {
      st.fase = 'apunta'; st.arr = false; st.desliza = false; st.pot = 0; st.ia = null; st.iaT = game.auto ? 0.3 : 0.7;
      R.bar.style.width = '0%'; v.guia(null); v.dedo(null); pintar();
    }
    function tirar(ang, f) {
      const j = st.turno; if (!isFinite(ang) || !isFinite(f)) { ang = 0; f = 0.5; }
      f = clamp(f, 0.02, 1);
      st.inicioDebe = st.tir[j].debe;
      if (!v.tirar(TID[j], ang, f, resultado)) return false;
      st.fase = 'tiro'; st.tiros++; st.tir[j].raya = false;
      R.ayuda.textContent = ''; R.ayuda.classList.remove('late'); R.tuto.classList.add('oculto'); R.bar.style.width = '0%';
      return true;
    }
    function lugarLibre() {
      for (let k = 0; k < 200; k++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (v.fis.b.every(b => !b.on || Math.hypot(b.x - x, b.z - z) > 2 * BR + 0.03)) return [x, z];
      }
      return [0, 0];
    }
    function resultado(r) {
      if (st.fin) return;
      const j = st.turno, o = 1 - j, ia = esIA(j);
      const ganadas = r.fuera.filter(id => st.enJuego.indexOf(id) >= 0), suTir = opt.modo === 'ia' && !ia ? 'Tu tirito' : 'El tirito de ' + nombres[j];
      const rival = r.fuera.indexOf(TID[o]) >= 0;
      ganadas.forEach(id => { st.enJuego.splice(st.enJuego.indexOf(id), 1); st.gan[j].push(id); v.quitar(id); });
      st.P[j] += ganadas.length;
      const fin = st.enJuego.length === 0;
      let castigo = false;
      if (!fin && st.inicioDebe && r.dentro) {        // no sacó su tirito del círculo: devuelve una canica y vuelve a la raya
        castigo = true;
        if (st.gan[j].length) { const id = st.gan[j].pop(); st.P[j]--; st.enJuego.push(id); castigo = 'devuelve'; v.mover(id, ...lugarLibre()); }
      }
      if (ganadas.length) {
        sumar(j); v.celebrar(TID[j]);
        aviso(ganadas.length > 1 ? '¡Sacaste ' + ganadas.length + '!' : '¡Afuera!', ia && opt.modo === 'ia' ? 'La máquina sigue tirando' : 'Son tuyas · sigues tirando', ganadas.length > 1 ? '#ffe14d' : '#9dff6a', 1300);
        OJ.snd.punto(); OJ.vib(ganadas.length > 1 ? 80 : 40);
        if (cuenta(j)) { OJ.prog.evento('canicas.saca', ganadas.length); if (ganadas.length > 1) OJ.prog.evento('canicas.doble'); }
      }
      st.sinSacar = ganadas.length ? 0 : st.sinSacar + 1;
      pintar();
      if (fin) return espera(1.4, terminar);
      if (castigo) {
        st.tir[j].debe = false; st.tir[j].raya = true;
        aviso(suTir + ' no salió', castigo === 'devuelve' ? 'Devuelves una canica al círculo' : 'Vuelves a la raya', '#ffb36a', 1600); OJ.snd.falla();
        return espera(1.7, () => { v.mover(TID[j], PARQUE[j][0], PARQUE[j][1]); siguiente(); });
      }
      if (ganadas.length) {
        st.tir[j].debe = r.dentro;
        return espera(1.3, () => { if (r.dentro) aviso(suTir + ' quedó adentro', 'En el próximo tiro tiene que salir', '#ffd34d', 1400); apuntar(); });
      }
      st.tir[j].debe = r.dentro;
      if (rival) aviso('¡Le sacaste el tirito!', '', '#ffffff', 1100);
      else if (!r.tocadas.length) { aviso('Nada', 'No tocó ninguna canica · pasa el turno', '#ffffff', 1100); OJ.snd.falla(); }
      else { aviso('¡Uy, casi!', 'No salió ninguna · pasa el turno', '#ffffff', 1100); OJ.snd.falla(); }
      espera(1.2, siguiente);
    }
    function siguiente() { st.turno = 1 - st.turno; empezarTurno(); }
    function terminar() {
      st.fin = true; st.fase = 'fin'; v.guia(null); v.dedo(null);
      const [a, b] = st.P, gana = a > b ? 0 : b > a ? 1 : -1;
      v.celebrar(gana >= 0 ? TID[gana] : undefined); pintar();
      const yo = opt.modo === 'ia' ? (gana === 0 ? true : gana === 1 ? false : null) : null;
      yo === false ? OJ.snd.pierde() : OJ.snd.gana();
      OJ.app.final({ juego: 'canicas', gano: yo, titulo: gana < 0 ? '¡Empate!' : opt.modo === 'ia' ? (gana === 0 ? '¡Ganaste!' : 'Ganó la máquina') : '¡Ganó ' + nombres[gana] + '!',
        marcador: [[nombres[0], a], [nombres[1], b]], opt });
    }

    /* ---------------- la máquina: prueba tiros con la física y escoge según su nivel ---------------- */
    function candidato() {
      const j = st.turno, t = st.tir[j], tid = TID[j];
      const blancos = st.enJuego.filter(id => dentro(id)); if (!blancos.length) blancos.push(...st.enJuego);
      const T = bola(blancos[Math.floor(Math.random() * blancos.length)]);
      const x0 = t.raya ? clamp((Math.random() - 0.5) * 1.8, -0.95, 0.95) : bola(tid).x, z0 = t.raya ? RAYA : bola(tid).z;
      if (!T) return { x0, ang: 0, f: 0.6, sc: -1 };
      const dx = T.x - x0, dz = T.z - z0, dl = Math.hypot(dx, dz) || 1, rl = Math.hypot(T.x, T.z) || 1, w = Math.random();
      let ux = dx / dl * (1 - w) + T.x / rl * w, uz = dz / dl * (1 - w) + T.z / rl * w; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
      const gx = T.x - ux * 2 * BR, gz = T.z - uz * 2 * BR, ang = Math.atan2(gx - x0, -(gz - z0)) + OJ.gauss() * 0.006, f = 0.4 + Math.random() * 0.6;
      sim.copiar(v.fis); const i = sim.indice(tid); sim.b[i].x = x0; sim.b[i].z = z0;
      if (!sim.tirar(tid, ang, f)) return { x0, ang, f, sc: -1 };
      const r = sim.simular(3000), n = r.fuera.filter(id => st.enJuego.indexOf(id) >= 0).length;
      let sc = n * 10 + (r.tocadas.length ? 0.6 : 0) - (r.dentro ? (t.debe ? 9 : 2.5) : 0) - (r.fuera.indexOf(TID[1 - j]) >= 0 && st.tir[1 - j].debe ? 1 : 0) + Math.random() * 0.3;
      return { x0, ang, f, sc };
    }
    function elegirIA() {
      const d = game.auto ? 1 : opt.dif, c = st.ia.cand.sort((a, b) => b.sc - a.sc);
      const k = Math.floor(Math.random() * Math.max(1, c.length * IA_TOP[d]));
      return c[k];
    }

    /* ---------------- entrada ---------------- */
    function apuntarDedo(x, y) {
      const p = v.sueloEn(x, y), b = bola(TID[st.turno]); if (!p || !b) return;
      const dx = b.x - p.x, dz = b.z - p.z, dl = Math.hypot(dx, dz);
      st.pot = clamp((dl - 0.06) / 0.85, 0, 1); if (dl > 0.03) st.ang = Math.atan2(dx, -dz);
    }
    const valores = () => ({ ang: st.ang + Math.sin(st.tt * 2.3) * SW[difJ] + Math.sin(st.tt * 3.9 + 1) * SW[difJ] * 0.4, f: clamp(st.pot + Math.sin(st.tt * 1.7 + 2) * SW[difJ], 0, 1) });
    function deslizar(x, y) { const p = v.sueloEn(x, y); if (!p) return; const t = st.tir[st.turno]; t.x = clamp(p.x, -1, 1); v.mover(TID[st.turno], t.x, RAYA); }
    game.input = {
      down(x, y) {
        if (!humano()) { if (!st.rapido && opt.modo === 'ia' && esIA(st.turno) && !st.fin && !game.auto) { st.rapido = true; pintar(); } return; }
        const j = st.turno, t = st.tir[j], id = v.canicaEn(x, y);
        R.tuto.classList.add('oculto');
        if (id === TID[j]) { st.arr = true; st.pot = 0; st.ang = 0; R.ayuda.classList.remove('late'); return; }
        const p = v.sueloEn(x, y);
        if (t.raya && p && Math.abs(p.z - RAYA) < 0.45) { st.desliza = true; deslizar(x, y); return; }
        OJ.toast('Toca tu tirito (el del aro blanco) y arrastra hacia atrás');
      },
      move(x, y) { if (st.arr) apuntarDedo(x, y); else if (st.desliza) deslizar(x, y); },
      up() {
        if (st.desliza) { st.desliza = false; return; }
        if (!st.arr) return; st.arr = false;
        if (st.pot < 0.05) { v.guia(null); v.dedo(null); R.bar.style.width = '0%'; pintar(); return; }
        aprendido++; OJ.store.set('canicas.tiros', aprendido);
        const q = valores(), e = SUELTA[difJ];
        tirar(q.ang + OJ.gauss() * e, q.f + OJ.gauss() * e * 2);
      }
    };
    /* Para pruebas: tiro directo con ángulo y fuerza (desde la raya en x si se da) */
    game.probar = function (ang, f, x) {
      if (st.fase !== 'apunta') return false;
      const t = st.tir[st.turno]; if (t.raya && x != null) { t.x = clamp(x, -1, 1); v.mover(TID[st.turno], t.x, RAYA); }
      return tirar(ang, f);
    };
    game.apuntarA = function (id) {      // ángulo para pegarle derecho a una canica desde donde está el tirito
      const b = bola(TID[st.turno]), T = bola(id); return b && T ? Math.atan2(T.x - b.x, -(T.z - b.z)) : 0;
    };

    /* ---------------- bucle ---------------- */
    game.update = function (dt) {
      if (st.rapido && (!esIA(st.turno) || st.fin)) { st.rapido = false; pintar(); }
      if (st.rapido) dt *= 3;
      v.update(dt); st.tt += dt;
      if (st.fase === 'apunta') {
        if (esIA(st.turno)) {
          if (!st.ia) st.ia = { cand: [], t: 0, elegido: null };
          const ia = st.ia;
          if (!ia.elegido) {
            for (let n = 0; n < 4 && ia.cand.length < IA_CAND; n++) ia.cand.push(candidato());
            if (ia.cand.length >= IA_CAND) {
              const c = elegirIA(), j = st.turno, d = game.auto ? 1 : opt.dif;
              const ventaja = st.P[j] - st.P[1 - j], k = game.auto ? 1 : ventaja >= 2 ? 1.4 : ventaja <= -2 ? 0.85 : 1;
              ia.elegido = { ang: c.ang + OJ.gauss() * IA_ANG[d] * k, f: clamp(c.f + OJ.gauss() * IA_F[d] * k, 0.1, 1), t: 0 };
              if (st.tir[j].raya) { st.tir[j].x = c.x0; v.mover(TID[j], c.x0, RAYA); }
            }
          } else {
            const e = ia.elegido; e.t += dt; const u = clamp(e.t / 0.7, 0, 1);
            v.dedo(TID[st.turno], e.ang, e.f * u);
            if (e.t >= 0.85) tirar(e.ang, e.f);
          }
        } else if (st.arr) {
          const q = valores();
          v.dedo(TID[st.turno], q.ang, q.f);
          if (st.pot > 0.03) v.guia(TID[st.turno], q.ang, q.f); else v.guia(null);
          R.bar.style.width = Math.round(q.f * 100) + '%';
          R.ayuda.textContent = st.pot < 0.05 ? 'Arrastra más hacia atrás' : 'Suelta para el tingazo';
        }
      } else if (st.fase === 'espera' && !v.ocupado()) {
        st.t -= dt; if (st.t <= 0) { const f = st.fn; st.fn = null; if (f) f(); }
      }
    };
    game.dispose = function () { hud.remove(); if (OJ.input === game.input) OJ.input = null; v.dispose(); };
    game.reiniciar = () => OJ.app.jugar('canicas', opt);

    OJ.input = game.input;
    armar();
    pintar();
    espera(0.4, empezarTurno);
    return game;
  };
})();
