/*
 * Coca (balero) — reglas, puntos e interfaz para 1 jugador. Lo visual y la física están en coca3d.js (OJ.Coca3D).
 *   OJ.Coca({ modo: 'clasico' | 'reto', dif: 0..2 })      por defecto { modo: 'clasico', dif: 1 }
 * Reglas:
 *  · Dale el tirón para que la coca caiga ensartada en el palo. Sencilla 10 · 1 maroma 30 · 2 maromas 80 · 3 maromas 200.
 *  · Combo: si ensartas seguido, los puntos se multiplican (x2 a la 3.ª seguida, x3 a la 5.ª… hasta x5). Un fallo lo corta.
 *  · Clásico: 3 fallos y se acaba.  Reto: 60 segundos (desde el primer tirón), los fallos solo cortan el combo.
 *  · El récord se guarda en el celular (uno por modo y dificultad).
 * Controles: pon el dedo y arrástralo hacia abajo para la fuerza (o déjalo quieto y se carga solo); suelta para el tirón.
 * Si el dedo se va de lado, la coca sale torcida. Las maromas se escogen con los botones o deslizando el dedo hacia arriba.
 * Todas las esperas avanzan por update(dt).
 */
(function () {
  'use strict';
  const { clamp } = OJ;
  const BASE = [10, 30, 80, 200], VIDAS = 3, RETO = 60;
  const NOMV = ['Sencilla', '1 maroma', '2 maromas', '3 maromas'];
  /* temblor del pulso (fuerza y desvío), error al soltar, por dificultad */
  const TF = [0.006, 0.011, 0.018], TD = [0.025, 0.045, 0.075], SF = [0.003, 0.006, 0.01], SD = [0.015, 0.03, 0.05];
  const mult = c => Math.min(5, 1 + Math.floor((c - 1) / 2));

  let estilos = false;
  function css() {
    if (estilos) return; estilos = true;
    const s = document.createElement('style');
    s.textContent = `.cc-top{position:absolute;left:0;right:0;top:0;padding:calc(10px + env(safe-area-inset-top)) 12px 18px;background:linear-gradient(rgba(10,8,24,.62),rgba(10,8,24,.2) 70%,rgba(10,8,24,0))}
.cc-fila{display:flex;align-items:center;gap:8px;max-width:400px;margin:0 auto}
.cc-fila .ic{flex:none;width:34px;height:34px;font-size:16px;background:rgba(255,255,255,.14)}
.cc-pts{flex:1;text-align:center;line-height:1}
.cc-pts b{display:block;font-family:'Baloo 2';font-weight:800;font-size:40px;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.35),0 0 14px rgba(255,211,77,.35);font-variant-numeric:tabular-nums}
.cc-pts b.sube{animation:sube .5s}
.cc-pts small{display:block;margin-top:2px;font-size:11px;font-weight:900;color:#ffe08a;letter-spacing:.3px}
.cc-lado{flex:none;width:78px;display:flex;flex-direction:column;align-items:center;gap:3px;font-weight:900;font-size:12px;color:#e8e0ff}
.cc-vidas{font-size:17px;letter-spacing:1px;line-height:1}.cc-vidas i{font-style:normal}.cc-vidas i.no{filter:grayscale(1);opacity:.3}
.cc-reloj{font-family:'Baloo 2';font-weight:800;font-size:24px;line-height:1;color:#fff}.cc-reloj.poco{color:#ff6a5a;animation:late .6s infinite}
.cc-combo{display:table;margin:8px auto 0;padding:4px 14px;border-radius:99px;font-size:13.5px;font-weight:900;color:#2a1400;background:linear-gradient(#ffe27a,#ffb02e);box-shadow:0 3px 10px rgba(0,0,0,.35)}
.cc-combo.oculto{display:none}.cc-combo.pum{animation:sube .45s}
.cc-bot{position:absolute;left:0;right:0;bottom:0;padding:34px 14px calc(14px + env(safe-area-inset-bottom));background:linear-gradient(rgba(8,5,20,0),rgba(8,5,20,.88) 42%)}
.cc-vu{display:flex;gap:6px;max-width:400px;margin:0 auto}
.cc-vu button{flex:1;padding:6px 2px 5px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.1);color:#fff;font-weight:900;font-size:12.5px;line-height:1.15}
.cc-vu button small{display:block;font-size:10.5px;font-weight:800;color:#ffe08a}
.cc-vu button.on{background:linear-gradient(#ffe27a,#ffb02e);color:#2a1400;border-color:#fff}.cc-vu button.on small{color:#5a3300}
.cc-bot .bar{max-width:400px;margin:12px auto 8px}
.cc-bot .bar s{position:absolute;top:-3px;bottom:-3px;border-radius:99px;background:rgba(93,255,138,.35);box-shadow:0 0 0 2px rgba(93,255,138,.8);text-decoration:none}
.cc-bot .ayuda{font-size:14px}
@media (max-height:700px){.cc-pts b{font-size:34px}.cc-vu button{padding:5px 2px 4px;font-size:12px}.cc-bot{padding-top:26px}}`;
    document.head.appendChild(s);
  }

  OJ.Coca = function (opt) {
    opt = Object.assign({ modo: 'clasico', dif: 1 }, opt);
    opt.dif = clamp(opt.dif | 0, 0, 2); if (opt.modo !== 'reto') opt.modo = 'clasico';
    css();
    const v = OJ.Coca3D({});
    const reto = opt.modo === 'reto', d = opt.dif;
    const game = { scene: v.scene, cam: v.cam, exposure: v.exposure, nombre: 'coca', vista: v, resize: v.resize };
    const REC = 'coca.rec.' + opt.modo + d;
    const IDEAL = [0, 1, 2, 3].map(n => v.ideal(n));
    const st = { pts: 0, combo: 0, mejorCombo: 0, fallos: 0, ensartadas: 0, tiros: 0, maromas: 0, reloj: RETO, vu: OJ.store.get('coca.vueltas', 0) | 0,
      fase: 'apunta', t: 0, fn: null, arr: false, sx: 0, sy: 0, px: 0, py: 0, t0: 0, quieto: true, carga: 0, pot: 0, desv: 0, tt: 0, fin: false, record: OJ.store.get(REC, 0) };
    st.vu = clamp(st.vu, 0, 3);
    game.st = st;
    let aprendido = OJ.store.get('coca.tiros', 0);

    /* ---------------- interfaz ---------------- */
    const hud = OJ.el('div', 'hud cc-hud', `
      <div class="cc-top">
        <div class="cc-fila"><button class="ic" data-a="pausa" aria-label="Menú">☰</button>
          <div class="cc-pts"><b data-r="pts">0</b><small data-r="rec"></small></div>
          <div class="cc-lado">${reto ? '<span>Tiempo</span><span class="cc-reloj" data-r="reloj">60</span>' : '<span>Fallos</span><span class="cc-vidas" data-r="vidas"></span>'}</div></div>
        <div class="cc-combo oculto" data-r="combo"></div>
      </div>
      <div class="tuto oculto" data-r="tuto"><div class="tuto-mano">👆</div><div class="tuto-t"><b>1.</b> Pon el dedo y arrástralo hacia abajo<br><b>2.</b> Suelta cuando el aro esté <i>verde</i><br><b>✦</b> Escoge las maromas abajo o desliza el dedo hacia arriba</div></div>
      <div class="cc-bot">
        <div class="cc-vu" data-r="vu">${NOMV.map((n, i) => `<button data-v="${i}">${n}<small>${BASE[i]} pts</small></button>`).join('')}</div>
        <div class="bar"><s data-r="zona"></s><i data-r="bar"></i></div>
        <div class="ayuda" data-r="ayuda"></div>
      </div>`);
    OJ.ui.appendChild(hud);
    const R = {}; hud.querySelectorAll('[data-r]').forEach(e => { R[e.dataset.r] = e; });
    hud.querySelector('[data-a="pausa"]').onclick = () => OJ.app.pausa(game);
    const botones = [...hud.querySelectorAll('.cc-vu button')];
    botones.forEach(b => { b.onclick = () => { if (st.fin) return; elegir(+b.dataset.v); OJ.snd.toque(); }; });
    function elegir(n) { st.vu = clamp(n | 0, 0, 3); OJ.store.set('coca.vueltas', st.vu); pintar(); }
    const libre = () => st.fase === 'apunta' && !st.fin;

    function pintar() {
      R.pts.textContent = st.pts;
      R.rec.textContent = st.record ? '🏆 Récord ' + st.record : '🏆 Haz tu primer récord';
      if (R.vidas) R.vidas.innerHTML = Array.from({ length: VIDAS }, (_, i) => `<i class="${i < st.fallos ? 'no' : ''}">❤️</i>`).join('');
      if (R.reloj) { const s = Math.max(0, Math.ceil(st.reloj)); R.reloj.textContent = s; R.reloj.classList.toggle('poco', s <= 10 && !st.fin); }
      const m = mult(st.combo + 1);
      R.combo.classList.toggle('oculto', st.combo < 1 || st.fin);
      R.combo.textContent = '🔥 Combo ' + st.combo + (m > 1 ? ' · la próxima vale x' + m : '');
      botones.forEach((b, i) => b.classList.toggle('on', i === st.vu));
      const z = IDEAL[st.vu];
      R.zona.style.display = d < 2 && z.ok ? '' : 'none';
      R.zona.style.left = (z.min * 100).toFixed(1) + '%'; R.zona.style.width = Math.max(1.2, (z.max - z.min) * 100).toFixed(1) + '%';
      if (!st.arr) R.ayuda.textContent = libre() ? 'Arrastra hacia abajo y suelta' : '';
      R.ayuda.classList.toggle('late', libre() && !st.arr);
      R.tuto.classList.toggle('oculto', !(libre() && !st.arr && aprendido < 3));
    }
    function sumar(n) { st.pts += n; R.pts.classList.remove('sube'); void R.pts.offsetWidth; R.pts.classList.add('sube'); }
    const aviso = (t, s, c, ms) => { OJ.gran(t, s, c || '#ffffff', ms || 1200); if (game.log) game.log.push(t + (s ? ' · ' + s : '')); };

    /* ---------------- flujo ---------------- */
    function espera(seg, fn) { st.fase = 'espera'; st.t = seg; st.fn = fn; }
    function listo() {
      if (reto && st.reloj <= 0) return terminar();
      st.fase = 'apunta'; st.arr = false; st.pot = 0; st.desv = 0; R.bar.style.width = '0%'; v.guia(null); v.brazo(null); pintar();
    }
    function lanzar(f, de, n) {
      f = clamp(+f || 0, 0, 1); de = clamp(+de || 0, -1, 1); n = clamp(n | 0, 0, 3);
      if (!v.lanzar(f, de, n, resultado)) return false;
      st.fase = 'vuelo'; st.tiros++; st.n = n; v.guia(null); R.bar.style.width = '0%';
      R.ayuda.textContent = ''; R.ayuda.classList.remove('late'); R.tuto.classList.add('oculto');
      return true;
    }
    function resultado(r) {
      if (r.ensarta) {
        st.combo++; st.ensartadas++; st.mejorCombo = Math.max(st.mejorCombo, st.combo);
        const n = r.vueltas, m = mult(st.combo), val = BASE[n] * m;
        sumar(val); if (n > 0) st.maromas++;
        v.celebrar(n > 0 ? 'maroma' : 'ensarta');
        const tit = n === 3 ? '¡TRIPLE MAROMA!' : n === 2 ? '¡Doble maroma!' : n === 1 ? '¡Maroma!' : '¡Ensartada!';
        aviso(tit, '+' + val + (m > 1 ? ' · combo x' + m : ''), n >= 2 ? '#ffe14d' : n ? '#9dff6a' : '#ffffff', n >= 2 ? 1700 : 1100);
        if (n === 3) { OJ.snd.gana(); OJ.destello('#fff2b0', 0.45); OJ.vib(150); }
        if (m > 1 && mult(st.combo - 1) < m) { R.combo.classList.remove('pum'); void R.combo.offsetWidth; R.combo.classList.add('pum'); }
        if (OJ.prog) {
          OJ.prog.evento('coca.ensarta'); OJ.prog.evento('coca.puntos', val);
          if (n > 0) OJ.prog.evento('coca.maroma'); if (n === 3) OJ.prog.evento('coca.triple');
          if (st.combo === 5) OJ.prog.evento('coca.combo');
        }
        pintar();
        espera(n >= 2 ? 1.1 : 0.7, () => { st.fase = 'suelta'; v.soltar(() => listo()); });
        return;
      }
      const corta = st.combo >= 3;
      st.combo = 0; OJ.snd.falla();
      const txt = r.tipo === 'corta' ? ['Le faltó', 'Dale un tirón más fuerte'] : r.tipo === 'lado' ? ['Por un lado', 'El dedo se fue de lado: tira derecho'] :
        r.causa === 'tiron' ? ['¡Muy duro!', 'La pita la jaló: suave'] : r.causa === 'torcida' ? ['Llegó torcida', r.vueltas ? 'Ajusta la fuerza para la maroma' : 'Tira más derecho'] : ['¡Uy, en el borde!', 'Casi entra'];
      if (!reto) {
        st.fallos++;
        const quedan = VIDAS - st.fallos;
        aviso(txt[0], quedan > 0 ? txt[1] + ' · te ' + (quedan === 1 ? 'queda 1 intento' : 'quedan ' + quedan) : 'Se acabó', '#ffffff', 1200);
      } else aviso(txt[0], corta ? 'Se cortó el combo' : txt[1], '#ffffff', 1000);
      pintar();
      if (!reto && st.fallos >= VIDAS) return espera(1.2, terminar);
      espera(0.25, listo);
    }
    function terminar() {
      if (st.fin) return;
      st.fin = true; st.fase = 'fin'; v.guia(null); v.brazo(null);
      const nuevo = st.pts > st.record;
      if (nuevo) { st.record = st.pts; OJ.store.set(REC, st.pts); v.celebrar('gana'); OJ.snd.gana(); if (OJ.prog) OJ.prog.evento('coca.record'); }
      else OJ.snd.pierde();
      pintar();
      OJ.app.final({ juego: 'coca', gano: nuevo, titulo: nuevo ? '¡Nuevo récord!' : reto ? '¡Se acabó el tiempo!' : '¡Se acabó!',
        filas: [{ nombre: 'Puntos', valor: st.pts, color: '#ffb02e', gana: nuevo }, { nombre: 'Récord', valor: st.record, color: '#ffd34d' },
          { nombre: 'Ensartadas', valor: st.ensartadas + ' de ' + st.tiros, color: '#3ee0b0' }, { nombre: 'Mejor combo', valor: st.mejorCombo, color: '#ff8a5a' }],
        resumen: 'Hice ' + st.pts + ' puntos en la coca' + (reto ? ' (reto de 60 s)' : ''), opt });
    }

    /* ---------------- entrada ---------------- */
    function valores() {
      const f = clamp(st.pot + Math.sin(st.tt * 2.1 + 1) * TF[d] + Math.sin(st.tt * 3.3) * TF[d] * 0.4, 0, 1);
      const de = clamp(st.desv + Math.sin(st.tt * 1.7) * TD[d], -1, 1);
      return { f, de };
    }
    game.input = {
      down(x, y) {
        if (!libre()) return;
        st.arr = true; st.sx = st.px = x; st.sy = st.py = y; st.t0 = st.tt; st.quieto = true; st.carga = 0; st.pot = 0; st.desv = 0; R.tuto.classList.add('oculto'); R.ayuda.classList.remove('late');
      },
      move(x, y) {
        if (!st.arr) return; st.px = x; st.py = y;
        if (Math.hypot(x - st.sx, y - st.sy) > 14) st.quieto = false;
        if (!st.quieto || st.carga === 0) { st.pot = clamp((y - st.sy) / (OJ.H * 0.3), 0, 1); st.desv = clamp((x - st.sx) / (OJ.W * 0.5), -1, 1); }
      },
      up(x, y) {
        if (!st.arr) return; st.arr = false;
        const dy = (y == null ? st.py : y) - st.sy;
        if (dy < -50 && st.tt - st.t0 < 0.45) { elegir((st.vu + 1) % 4); OJ.snd.toque(); OJ.toast(NOMV[st.vu] + ' · ' + BASE[st.vu] + ' puntos'); v.brazo(null); return; }      // deslizar hacia arriba: más maromas
        if (st.pot < 0.06) { st.pot = 0; v.guia(null); v.brazo(null); R.bar.style.width = '0%'; pintar(); return; }
        aprendido++; OJ.store.set('coca.tiros', aprendido);
        const q = valores();
        lanzar(q.f + OJ.gauss() * SF[d], q.de + OJ.gauss() * SD[d], st.vu);
      }
    };
    /* Para pruebas: tiro directo, o el gesto de una persona que busca la fuerza ideal con un error de dedo en píxeles */
    game.probar = (f, de, n) => (libre() ? lanzar(f, de || 0, n == null ? st.vu : n) : false);
    game.probarDedo = function (n, errDedo) {
      if (!libre()) return false;
      elegir(n); const z = IDEAL[st.vu], err = errDedo == null ? 2 : errDedo, x0 = OJ.W / 2, y0 = OJ.H * 0.4;
      game.input.down(x0, y0); st.tt += 0.3 + Math.random() * 5;
      const x1 = x0 + OJ.gauss() * err * 2, y1 = y0 + z.fuerza * OJ.H * 0.3 + OJ.gauss() * err;
      game.input.move(x0, (y0 + y1) / 2); game.input.move(x1, y1); game.input.up(x1, y1); return true;
    };
    game.elegir = elegir;

    /* ---------------- bucle ---------------- */
    let relAnt = -1;
    game.update = function (dt) {
      v.update(dt);
      st.tt += dt;
      if (reto && !st.fin && st.reloj > 0 && st.tiros > 0) {        // el reloj arranca con el primer tirón
        st.reloj = Math.max(0, st.reloj - dt);
        const s = Math.ceil(st.reloj); if (s !== relAnt) { relAnt = s; pintar(); if (s <= 5 && s > 0) OJ.snd.toque(); }
        if (st.reloj <= 0 && st.fase === 'apunta') terminar();
      }
      if (st.fase === 'apunta' && st.arr) {
        if (st.quieto && st.tt - st.t0 > 0.3) {        // dedo quieto: la fuerza se carga sola, sube y baja
          st.carga += dt; const u = (st.carga / 2.4) % 1; st.pot = u < 0.5 ? u * 2 : 2 - u * 2; st.desv = 0;
        }
        const q = valores();
        v.brazo(q.f);
        if (st.pot > 0.02) {
          if (d < 2) v.guia(q.f, st.vu); else v.guia(null);
          R.bar.style.width = Math.round(q.f * 100) + '%';
          const z = IDEAL[st.vu];
          R.ayuda.textContent = Math.abs(q.de) > 0.12 ? 'El dedo se va de lado: baja derecho' : d === 2 ? 'Suelta para dar el tirón' : q.f < z.min ?'Más fuerza: sigue bajando' : q.f > z.max ? 'Mucha fuerza: sube un poco' : '¡Ahí! Suelta';
        } else { v.guia(null); R.bar.style.width = '0%'; }
      } else if (st.fase === 'espera') {
        st.t -= dt; if (st.t <= 0) { const f = st.fn; st.fn = null; f(); }
      }
    };
    game.dispose = function () { hud.remove(); if (OJ.input === game.input) OJ.input = null; v.dispose(); };
    game.reiniciar = () => OJ.app.jugar('coca', opt);

    OJ.input = game.input;
    listo();
    return game;
  };
})();
