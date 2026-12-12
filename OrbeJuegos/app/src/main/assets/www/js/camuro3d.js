/*
 * El camuro — el carnero que se juega en el bolo criollo. Modelado y animado por código (sin modelos descargados):
 * cuerpo lanudo con volumen irregular (foto de lana real + relieve), cuernos en espiral con anillos, cara de pelo corto,
 * orejas, ojos de pupila horizontal, patas con rodilla y corvejón, pezuñas partidas, cola, collar y campana.
 * Animaciones por update(dt): respira, mira alrededor, mueve orejas y cola, mastica, parpadea, camina o trota (las patas
 * pisan con cinemática inversa), salta de alegría y bala abriendo la boca.
 *
 *   const c = OJ.Camuro3D({ escala: 1, mudo: false });
 *   scene.add(c.g); c.g.position.set(x, 0, z); c.g.rotation.y = rumbo;       // mira hacia +z de su grupo
 *   c.update(dt)                    en cada cuadro
 *   c.irA(x, z, alLlegar, trote)    camina (o trota) hasta ese punto del piso
 *   c.girarA(angulo)                se acomoda mirando hacia ese rumbo
 *   c.mirar(vector | null)          sigue con la cabeza un punto del mundo
 *   c.saltar() · c.balar() · c.celebrar(true | false)
 *   c.collar                        punto del collar (para amarrarle la soga)
 *   c.dispose()                     libera las texturas propias (la geometría la libera OJ.liberar con la escena)
 */
(function () {
  'use strict';
  const { V, std, tex, clamp } = OJ;
  const LANA = 0xf6efe0, LANA2 = 0xd8ccb4, CARA = 0xd6c4a6, HOCICO = 0xa88f74, NARIZ = 0x3a2d29, PEZ = 0x2b2420, ROSA = 0xd9998b, BOCA = 0x56282a,
    CUERNO0 = 0x6f5a3e, CUERNO1 = 0xd2c19a, PATA = 0xc9b697, PATA2 = 0x937c5e;

  /* ---------- ruido suave en 3D (para los mechones de lana) ---------- */
  function h3(i, j, k) { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function ruido(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const L = (a, b, t) => a + (b - a) * t;
    return L(L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v),
      L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
  }
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  /* iguala las normales de los vértices que están en el mismo punto (costuras y polos) */
  function soldar(g) {
    const p = g.attributes.position, n = g.attributes.normal, m = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4); let a = m.get(k);
      if (!a) { a = [0, 0, 0, []]; m.set(k, a); }
      a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); a[3].push(i);
    }
    m.forEach(a => { if (a[3].length < 2) return; const l = Math.hypot(a[0], a[1], a[2]) || 1; a[3].forEach(i => n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l)); });
    return g;
  }
  /*
   * Tubo suave a lo largo de una curva: anillos [x, y, z, radioDeLado, radioDeFrente, color]. Sirve para el cuerpo, el
   * cuello, la cara, las patas, la cola y los cuernos. o: { seg, sub, ru, rv } (ru, rv = repeticiones de la textura).
   */
  function tubo(an, o) {
    o = o || {}; const seg = o.seg || 14, sub = o.sub || 3, n = an.length - 1, nv = n * sub, ru = o.ru || 1, rv = o.rv || 3, lin = OJ.Tejo.piezas.lin;
    const cols = an.map(a => lin(a[5] == null ? 0xffffff : a[5]));
    const at = (f, i) => { const k = Math.min(Math.floor(f), n - 1), t = f - k, A = an[Math.max(k - 1, 0)], B = an[k], C = an[k + 1], D = an[Math.min(k + 2, n)]; return cr(A[i], B[i], C[i], D[i], t); };
    const cnt = (seg + 1) * (nv + 1), P = new Float32Array(cnt * 3), U = new Float32Array(cnt * 2), C = new Float32Array(cnt * 3);
    let len = 0, px = 0, py = 0, pz = 0, q = 0;
    for (let j = 0; j <= nv; j++) {
      const f = j / sub, cx = at(f, 0), cy = at(f, 1), cz = at(f, 2), rl = Math.max(at(f, 3), 1e-4), rs = Math.max(at(f, 4), 1e-4);
      const f0 = Math.max(f - .05, 0), f1 = Math.min(f + .05, n);
      let tx = at(f1, 0) - at(f0, 0), ty = at(f1, 1) - at(f0, 1), tz = at(f1, 2) - at(f0, 2); const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let nx = 1 - tx * tx, ny = -tx * ty, nz = -tx * tz; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      if (j) len += Math.hypot(cx - px, cy - py, cz - pz); px = cx; py = cy; pz = cz;
      const k = Math.min(Math.floor(f), n - 1), t = f - k, c0 = cols[k], c1 = cols[k + 1];
      for (let i = 0; i <= seg; i++, q++) {
        const th = i / seg * Math.PI * 2, c = Math.cos(th) * rl, s = Math.sin(th) * rs;
        P[q * 3] = cx + c * nx + s * bx; P[q * 3 + 1] = cy + c * ny + s * by; P[q * 3 + 2] = cz + c * nz + s * bz;
        U[q * 2] = i / seg * ru; U[q * 2 + 1] = len * rv;
        C[q * 3] = c0.r + (c1.r - c0.r) * t; C[q * 3 + 1] = c0.g + (c1.g - c0.g) * t; C[q * 3 + 2] = c0.b + (c1.b - c0.b) * t;
      }
    }
    const I = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; I.push(a, d, b, a, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals();
    // ¿quedó al revés? la normal del anillo del medio debe apuntar hacia afuera
    const m = Math.floor(nv / 2) * (seg + 1), f = Math.floor(nv / 2) / sub, N = g.attributes.normal;
    if (N.getX(m) * (P[m * 3] - at(f, 0)) + N.getY(m) * (P[m * 3 + 1] - at(f, 1)) + N.getZ(m) * (P[m * 3 + 2] - at(f, 2)) < 0) {
      for (let i = 0; i < I.length; i += 3) { const a = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = a; }
      g.setIndex(I); g.computeVertexNormals();
    }
    return soldar(g);
  }
  /* Lana: empuja cada vértice hacia afuera con ruido en "copos" (mechones redondos con surcos entre ellos) */
  function lanudo(g, amp, fr) {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = amp * (.62 * Math.abs(2 * ruido(x * fr, y * fr, z * fr) - 1) + .38 * Math.abs(2 * ruido(x * fr * 2.3 + 7, y * fr * 2.3, z * fr * 2.3) - 1));
      p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
    }
    g.computeVertexNormals(); return soldar(g);
  }

  OJ.Camuro3D = function (opt) {
    opt = Object.assign({ escala: 1, mudo: false }, opt);
    const T = OJ.Tejo.piezas, M = T.M, esf = T.esf, unir = T.unir;
    const azar = (q => () => (q = q * 16807 % 2147483647) / 2147483647)(opt.semilla || 97);
    let vivo = true; const propias = [];

    /* ---------- materiales ---------- */
    // la foto de lana es un "desdoblado" de piel: se usa solo el centro, que es lana pareja, aclarado a blanco hueso
    function recorte(arch, relleno, aclarar) {
      const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = relleno; g.fillRect(0, 0, 512, 512);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = OJ.aniso || 4; if (aclarar) t.encoding = THREE.sRGBEncoding;
      const im = new Image();
      im.onload = () => {
        if (!vivo) return;
        try {
          const k = im.width / 1024; g.drawImage(im, 170 * k, 290 * k, 420 * k, 420 * k, 0, 0, 512, 512);
          if (aclarar) { g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(255,246,226,.5)'; g.fillRect(0, 0, 512, 512); g.globalCompositeOperation = 'source-over'; }
          t.needsUpdate = true;
        } catch (e) { /* se queda con el color liso */ }
      };
      im.src = 'img/tex/' + arch; propias.push(t); return t;
    }
    const lanaM = std({ map: recorte('lana_diff.jpg', '#e9e1d0', true), normalMap: recorte('lana_nor.jpg', '#8080ff', false), vertexColors: true, roughness: 1, envMapIntensity: .5 });
    lanaM.normalScale.set(1.6, 1.6);
    const peloB = tex(128, 128, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let k = 0; k < 2600; k++) { const c = 70 + Math.floor(azar() * 120); g.strokeStyle = 'rgba(' + c + ',' + c + ',' + c + ',.55)'; g.lineWidth = 1; const x = azar() * w, y = azar() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (azar() - .5) * 3, y + 4 + azar() * 6); g.stroke(); } }, 3, 3);
    const pielM = std({ vertexColors: true, roughness: .86, bumpMap: peloB, bumpScale: .006, envMapIntensity: .4 });
    const cuernoB = tex(64, 256, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 5 + azar() * 5) { g.fillStyle = 'rgba(30,30,30,' + (.35 + azar() * .4).toFixed(2) + ')'; g.fillRect(0, y, w, 1.5 + azar() * 1.5); g.fillStyle = 'rgba(225,225,225,.4)'; g.fillRect(0, y + 2.5, w, 1.5); }
      for (let k = 0; k < 500; k++) { g.fillStyle = k % 2 ? 'rgba(40,40,40,.3)' : 'rgba(220,220,220,.25)'; g.fillRect(azar() * w, azar() * h, 1, 3 + azar() * 12); }
    }, 2, 1);
    const cuernoM = std({ vertexColors: true, roughness: .5, bumpMap: cuernoB, bumpScale: .006, envMapIntensity: .8 });
    const brilloM = std({ vertexColors: true, roughness: .16, envMapIntensity: 1.3 });
    const metalM = std({ color: 0xd8a83a, metalness: 1, roughness: .28 }), cueroM = std({ color: 0x4a0f0b, roughness: .55 });
    propias.push(peloB, cuernoB);

    /* ---------- cuerpo ---------- */
    const raiz = new THREE.Group(); raiz.scale.setScalar(opt.escala);
    const cuerpo = new THREE.Group(); raiz.add(cuerpo);
    const m = (padre, geo, mat) => { const x = new THREE.Mesh(geo, mat); x.castShadow = true; x.receiveShadow = true; padre.add(x); return x; };
    const ANILLOS = [[0, .60, -.455, .012, .012, LANA2], [0, .60, -.43, .105, .115, LANA2], [0, .59, -.35, .168, .185, LANA], [0, .58, -.20, .194, .206, LANA], [0, .572, -.02, .204, .214, LANA],
      [0, .58, .13, .198, .208, LANA], [0, .60, .25, .172, .198, LANA], [0, .63, .34, .118, .15, LANA], [0, .65, .395, .012, .02, LANA]];
    {
      const p = [[tubo(ANILLOS, { seg: 30, sub: 5, ru: 3, rv: 2.6 }), null]];
      // mechones: bolas achatadas regadas por el lomo, los costados, el pecho y el anca (menos en la barriga)
      for (let k = 0; k < 170; k++) {
        const f = .12 + azar() * .8, th = azar() * 6.283, sy = Math.sin(th);
        if (sy < -.55 && azar() < .75) continue;
        const z = -.43 + f * .8, rr = .2 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + f * .88)), .45), cy = .585 + (f > .75 ? (f - .75) * .22 : 0);
        const r = .03 + azar() * .028, q = .9;
        p.push([esf(r * (1 + azar() * .3), r * (.8 + azar() * .3), r * (1 + azar() * .4), 9, 7), sy < -.2 ? LANA2 : LANA, M([Math.cos(th) * rr * q * .97, cy + sy * rr * q * 1.05, z], [azar() * 3, azar() * 3, 0])]);
      }
      // pechera y nalgas más pobladas
      [[0, .56, .34, .075], [.07, .62, .32, .06], [-.07, .62, .32, .06], [0, .47, .3, .06], [.1, .56, -.37, .07], [-.1, .56, -.37, .07], [0, .68, -.38, .07]].forEach(a => p.push([esf(a[3], a[3], a[3], 10, 8), a[1] < .5 ? LANA2 : LANA, M([a[0], a[1], a[2]])]));
      // lana que baja por las piernas (hombros y muslos)
      [[.105, .46, .235, .062, .1, .07], [-.105, .46, .235, .062, .1, .07], [.118, .47, -.30, .072, .12, .1], [-.118, .47, -.30, .072, .12, .1]].forEach(a => p.push([esf(a[3], a[4], a[5], 10, 8), LANA, M([a[0], a[1], a[2]])]));
      m(cuerpo, lanudo(lanudo(unir(p), .022, 17), .012, 41), lanaM);
    }
    /* cola corta y lanuda */
    const cola = new THREE.Group(); cola.position.set(0, .67, -.435); cuerpo.add(cola);
    m(cola, lanudo(tubo([[0, .03, .03, .012, .012, LANA], [0, .0, .0, .036, .036, LANA], [0, -.06, -.03, .042, .04, LANA], [0, -.12, -.04, .034, .032, LANA2], [0, -.165, -.036, .02, .02, LANA2], [0, -.185, -.034, .004, .004, LANA2]], { seg: 10, sub: 3, ru: 1, rv: 3 }), .012, 22), lanaM);

    /* patas: dos tramos con cinemática inversa; las de adelante doblan la rodilla al frente y las de atrás el corvejón hacia atrás */
    const pezG = unir([[esf(.0135, .026, .028, 8, 6), PEZ, M([.0125, 0, .012])], [esf(.0135, .026, .028, 8, 6), PEZ, M([-.0125, 0, .012])], [esf(.02, .012, .02, 8, 5), PEZ, M([0, .018, .004])]]);
    const DEL = { l1: .26, l2: .252, dobla: -1 }, TRA = { l1: .29, l2: .272, dobla: 1 };
    const supDelG = tubo([[0, .07, 0, .012, .012, PATA], [0, .05, 0, .056, .07, PATA], [0, -.06, .004, .047, .058, PATA], [0, -.16, .004, .034, .04, PATA], [0, -.235, 0, .028, .031, PATA], [0, -.262, 0, .027, .029, PATA2]], { seg: 10, sub: 3, rv: 6 });
    const infDelG = unir([[tubo([[0, .02, .004, .012, .012, PATA2], [0, .004, .004, .029, .031, PATA2], [0, -.03, .002, .025, .026, PATA], [0, -.1, 0, .0195, .021, PATA], [0, -.17, 0, .0205, .022, PATA], [0, -.205, .004, .026, .027, PATA2], [0, -.228, .01, .023, .025, PATA2], [0, -.24, .012, .008, .008, PEZ]], { seg: 10, sub: 3, rv: 6 }), null],
      [pezG.clone(), null, M([0, -.23, 0])]]);
    const supTraG = tubo([[0, .09, 0, .012, .012, PATA], [0, .06, 0, .066, .088, PATA], [0, -.07, 0, .056, .074, PATA], [0, -.18, .002, .038, .05, PATA], [0, -.26, 0, .028, .036, PATA], [0, -.292, 0, .026, .031, PATA2]], { seg: 10, sub: 3, rv: 6 });
    const infTraG = unir([[tubo([[0, .03, -.018, .01, .01, PATA2], [0, .012, -.012, .025, .032, PATA2], [0, -.03, -.002, .023, .027, PATA], [0, -.12, 0, .019, .021, PATA], [0, -.19, 0, .0205, .022, PATA], [0, -.225, .004, .026, .027, PATA2], [0, -.248, .01, .023, .025, PATA2], [0, -.26, .012, .008, .008, PEZ]], { seg: 10, sub: 3, rv: 6 }), null],
      [pezG, null, M([0, -.25, 0])]]);
    // orden de las patas: trasera izq., delantera izq., trasera der., delantera der. (el orden en que pisan al caminar)
    const patas = [[-1, TRA, -.29, .52, -.325], [-1, DEL, .235, .50, .24], [1, TRA, -.29, .52, -.325], [1, DEL, .235, .50, .24]].map(a => {
      const d = a[1], sup = new THREE.Group(), inf = new THREE.Group(); sup.position.set(a[0] * (d === DEL ? .105 : .116), a[3], a[2]); cuerpo.add(sup);
      inf.position.set(0, -d.l1, 0); sup.add(inf);
      m(sup, d === DEL ? supDelG : supTraG, pielM); m(inf, d === DEL ? infDelG : infTraG, pielM);
      return { d, sup, inf, hy: a[3], hz: a[2], z0: a[4] };
    });
    function pata(p, fy, fz, cy, cz, cp, sp) {       // lleva la pezuña al punto (fy, fz) del espacio del camuro
      const vy = fy - cy, vz = fz - cz, ly = vy * cp + vz * sp, lz = -vy * sp + vz * cp, dy = ly - p.hy, dz = lz - p.hz, d = p.d;
      const D = clamp(Math.hypot(dy, dz), Math.abs(d.l1 - d.l2) + .02, d.l1 + d.l2 - .002), base = Math.atan2(-dz, -dy);
      const b = Math.acos(clamp((d.l1 * d.l1 + D * D - d.l2 * d.l2) / (2 * d.l1 * D), -1, 1)), c = Math.acos(clamp((d.l1 * d.l1 + d.l2 * d.l2 - D * D) / (2 * d.l1 * d.l2), -1, 1));
      p.sup.rotation.x = base + d.dobla * b; p.inf.rotation.x = -d.dobla * (Math.PI - c);
    }

    /* cuello, collar con campana y cabeza */
    const cuello = new THREE.Group(); cuello.position.set(0, .68, .30); cuello.rotation.order = 'YXZ'; cuerpo.add(cuello);
    m(cuello, lanudo(unir([[tubo([[0, -.09, -.07, .012, .012, LANA], [0, -.05, -.04, .112, .13, LANA], [0, .05, .03, .1, .112, LANA], [0, .15, .1, .083, .092, LANA], [0, .235, .158, .07, .076, LANA], [0, .275, .188, .03, .034, LANA]], { seg: 16, sub: 4, ru: 2, rv: 2.6 }), null],
      [esf(.05, .045, .045, 9, 7), LANA, M([.04, .0, .09])], [esf(.05, .045, .045, 9, 7), LANA, M([-.04, .02, .09])], [esf(.045, .04, .04, 9, 7), LANA, M([0, .1, .135])], [esf(.05, .04, .05, 9, 7), LANA, M([.03, .12, .02])], [esf(.05, .04, .05, 9, 7), LANA, M([-.03, .1, .0])]]), .02, 24), lanaM);
    const aroG = new THREE.Group(); aroG.position.set(0, .135, .092); aroG.rotation.x = -.96; cuello.add(aroG);
    m(aroG, new THREE.TorusGeometry(.108, .011, 8, 28), cueroM);
    const campana = new THREE.Group(); campana.position.set(0, -.112, 0); aroG.add(campana); campana.rotation.x = .96;
    m(campana, unir([[new THREE.CylinderGeometry(.014, .026, .038, 12, 1, true), 0xffffff, M([0, -.028, 0])], [esf(.015, .01, .015, 10, 6), 0xffffff, M([0, -.01, 0])], [esf(.008, .008, .008, 6, 5), 0x9a7a30, M([0, -.05, 0])]]), std({ vertexColors: true, color: 0xe0b040, metalness: 1, roughness: .3, side: THREE.DoubleSide }));
    const collar = new THREE.Object3D(); collar.position.set(0, .1, 0); aroG.add(collar);

    const cabeza = new THREE.Group(); cabeza.position.set(0, .268, .182); cabeza.rotation.order = 'YXZ'; cuello.add(cabeza);
    m(cabeza, unir([
      [tubo([[0, .0, -.078, .008, .008, CARA], [0, .002, -.055, .058, .064, CARA], [0, .004, .0, .071, .078, CARA], [0, .0, .06, .064, .068, CARA], [0, -.006, .12, .05, .05, CARA], [0, -.02, .17, .041, .041, HOCICO], [0, -.033, .205, .035, .033, HOCICO], [0, -.04, .226, .019, .017, HOCICO], [0, -.04, .234, .004, .004, NARIZ]], { seg: 18, sub: 4, rv: 5 }), null],
      [esf(.03, .044, .052, 10, 8), CARA, M([.043, -.022, .02])], [esf(.03, .044, .052, 10, 8), CARA, M([-.043, -.022, .02])],                 // cachetes
      [esf(.021, .009, .026, 8, 6), CARA, M([.055, .043, .04], [0, 0, -.5])], [esf(.021, .009, .026, 8, 6), CARA, M([-.055, .043, .04], [0, 0, .5])],   // cejas
      [esf(.021, .013, .011, 10, 6), NARIZ, M([0, -.035, .227])], [esf(.0055, .004, .004, 6, 4), 0x0c0808, M([.011, -.03, .237])], [esf(.0055, .004, .004, 6, 4), 0x0c0808, M([-.011, -.03, .237])],
      [esf(.025, .007, .06, 8, 6), BOCA, M([0, -.064, .135])],
    ]), pielM);
    m(cabeza, lanudo(unir([[esf(.055, .04, .05, 10, 8), LANA, M([0, .062, -.012])], [esf(.04, .03, .04, 9, 7), LANA, M([.03, .055, .03])], [esf(.04, .03, .04, 9, 7), LANA, M([-.03, .055, .03])], [esf(.06, .05, .045, 9, 7), LANA, M([0, .02, -.06])]]), .012, 22), lanaM);   // copete de lana
    // ojos ámbar con la pupila horizontal de las ovejas
    const ojoG = unir([[esf(.0165, .0165, .0165, 14, 10), 0xa9742a, M([0, 0, 0])], [esf(.006, .0048, .0115, 8, 6), 0x070504, M([.0125, 0, 0])], [esf(.0178, .006, .0178, 12, 5), 0x5a4a3c, M([-.002, .0135, 0])]]);
    const parpados = [];
    [1, -1].forEach(sx => {
      const o = new THREE.Group(); o.position.set(sx * .0605, .02, .045); o.scale.x = sx; o.rotation.y = -.28 * sx; cabeza.add(o);
      m(o, ojoG, brilloM);
      const pp = m(o, esf(.0176, .0176, .0176, 10, 8), pielM); pp.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pp.geometry.attributes.position.count * 3).fill(.62), 3)); pp.visible = false; parpados.push(pp);
    });
    // orejas (el grupo de la izquierda es el espejo del de la derecha)
    const orejaG = unir([[esf(.052, .009, .026, 12, 8), CARA, M([.05, 0, 0])], [esf(.038, .004, .016, 10, 6), ROSA, M([.052, .002, .007])]]);
    const orejas = [1, -1].map(sx => { const o = new THREE.Group(); o.position.set(sx * .064, -.004, -.03); o.scale.x = sx; cabeza.add(o); const i = new THREE.Group(); o.add(i); m(i, orejaG, pielM); return i; });
    // cuernos: espiral que sale hacia atrás, baja, vuelve al frente y abre la punta hacia afuera
    {
      const an = [], N = 34, FM = Math.PI * 2 * 1.02;
      for (let k = 0; k <= N; k++) {
        const u = k / N, f = u * FM, R = .074 + .0085 * f, r = (.031 * Math.pow(1 - u, .7) + .0035) * (k % 2 ? 1.05 : .97);
        const c = T.lin(CUERNO0).lerp(T.lin(CUERNO1), Math.pow(u, 1.4)).convertLinearToSRGB();
        an.push([.046 + .02 * f + .012 * u * u * f, -.012 + R * Math.cos(f), -.022 - R * Math.sin(f), r * .92, r * 1.08, c.getHex()]);
      }
      an.push([an[N][0] + .004, an[N][1] + .008, an[N][2] - .002, .001, .001, CUERNO1]);
      const g = tubo(an, { seg: 12, sub: 2, ru: 2, rv: 9 });
      [1, -1].forEach(sx => { const o = new THREE.Group(); o.scale.x = sx; cabeza.add(o); m(o, g, cuernoM); });
    }
    // quijada (abre al balar y al mascar) con la lengua
    const quijada = new THREE.Group(); quijada.position.set(0, -.04, -.012); cabeza.add(quijada);
    m(quijada, unir([[tubo([[0, -.006, -.01, .006, .006, CARA], [0, -.012, .0, .026, .018, CARA], [0, -.024, .08, .028, .015, CARA], [0, -.031, .16, .024, .012, HOCICO], [0, -.032, .207, .019, .01, HOCICO], [0, -.03, .225, .005, .004, HOCICO]], { seg: 12, sub: 3, rv: 5 }), null],
      [esf(.012, .005, .04, 8, 6), ROSA, M([0, -.021, .165])]]), pielM);

    /* ---------- animación ---------- */
    const s = { t: azar() * 9, fase: 0, amp: 0, vel: 0, dest: null, cb: null, trote: false, rumbo: null, mira: null, gx: 0, gy: 0, gT: 1, salto: 0, saltoG: 0, bala: 0, parp: 2, parpT: 0,
      oreja: 1.5, orejaT: 0, orejaL: 0, cola: 2, colaT: 0, masca: 3, mascaT: 0, celebra: false, celT: 0, celK: 0, alto: 0 };
    const P = { by: 0, pitch: 0, roll: 0, cp: 0, cy: 0, hp: 0, hy: 0, hr: 0, boca: 0, bocaY: 0 };
    const SALTO = .62, BALA = 1.15, _v = V();
    const giro = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
    const api = { g: raiz, collar, st: s };
    api.irA = (x, z, cb, trote) => { s.dest = { x, z }; s.cb = cb || null; s.trote = !!trote; s.rumbo = null; };
    api.girarA = a => { s.rumbo = a; };
    api.mirar = p => { s.mira = p || null; };
    api.saltar = () => { if (s.salto <= 0) { s.salto = SALTO; s.saltoG = (azar() - .5) * 1.6; } };
    api.balar = () => { if (s.bala <= 0) { s.bala = BALA; if (!opt.mudo && OJ.snd.camuro) OJ.snd.camuro(.9); } };
    api.celebrar = on => { s.celebra = !!on; s.celT = 0; s.celK = 0; };
    api.quieto = () => !s.dest && s.vel < .05;
    api.update = function (dt) {
      s.t += dt; const t = s.t, pos = raiz.position, e = raiz.scale.x;
      /* caminar hacia el destino */
      let velQ = 0;
      if (s.dest) {
        const dx = s.dest.x - pos.x, dz = s.dest.z - pos.z, dist = Math.hypot(dx, dz);
        if (dist < .05 * e) { s.dest = null; const f = s.cb; s.cb = null; if (f) f(); }
        else {
          const da = giro(raiz.rotation.y, Math.atan2(dx, dz)); raiz.rotation.y += clamp(da, -dt * 3.2, dt * 3.2);
          velQ = (s.trote ? 2.1 : .95) * e * clamp(Math.cos(da), .12, 1) * clamp(dist / (.5 * e) + .25, 0, 1);
          if (dist < .3 * e) raiz.rotation.y += clamp(da, -dt * 6, dt * 6);
        }
      } else if (s.rumbo != null) { const da = giro(raiz.rotation.y, s.rumbo); raiz.rotation.y += clamp(da, -dt * 2.6, dt * 2.6); if (Math.abs(da) > .12) velQ = .0001; else s.rumbo = null; }
      s.vel += (velQ - s.vel) * (1 - Math.exp(-dt * 6));
      if (s.vel > .002) { pos.x += Math.sin(raiz.rotation.y) * s.vel * dt; pos.z += Math.cos(raiz.rotation.y) * s.vel * dt; }
      const anda = s.vel > .05 * e || (s.rumbo != null && !s.dest), trote = s.trote && s.vel > 1.2 * e, paso = trote ? .62 : .44;
      s.amp += ((anda ? 1 : 0) - s.amp) * (1 - Math.exp(-dt * 7));
      s.fase += dt * Math.max(s.vel / e, anda ? .45 : 0) / paso;
      /* celebración: bala y da saltos, una y otra vez */
      if (s.celebra && !s.dest) { s.celT -= dt; if (s.celT <= 0 && s.salto <= 0 && s.bala <= 0) { if (s.celK++ % 4 === 0) { api.balar(); s.celT = BALA + .1; } else { api.saltar(); s.celT = SALTO + .05; } } }
      /* salto de alegría: se agacha, sale con las cuatro patas tiesas y cae */
      let by = 0, alto = 0, pitch = 0;
      if (s.salto > 0) {
        s.salto -= dt; const u = clamp(1 - s.salto / SALTO, 0, 1);
        if (u < .2) by = -.065 * Math.sin(u / .2 * Math.PI / 2);
        else if (u < .86) { const a = (u - .2) / .66; alto = .34 * 4 * a * (1 - a); by = -.065 * Math.max(0, 1 - a * 5) + alto; pitch = -.16 * Math.sin(a * Math.PI * 2); raiz.rotation.y += s.saltoG * dt; }
        else by = -.05 * Math.sin((u - .86) / .14 * Math.PI);
      }
      s.alto = alto * e;
      /* balido */
      let boca = 0, bocaY = 0, cp = 0, hp = 0, tiembla = 0;
      if (s.bala > 0) { s.bala -= dt; const u = clamp(1 - s.bala / BALA, 0, 1), env = Math.pow(Math.sin(Math.PI * u), .6); boca = .5 * env * (.82 + .18 * Math.sin(t * 46)); cp = .16 * env; hp = -.5 * env; tiembla = env; }
      /* mascar de vez en cuando, parpadear, orejas y cola */
      s.masca -= dt; if (s.masca <= 0) { s.mascaT = 1.6 + azar() * 2; s.masca = s.mascaT + 2.5 + azar() * 5; }
      if (s.mascaT > 0 && s.bala <= 0) { s.mascaT -= dt; boca = Math.max(boca, .07 * Math.abs(Math.sin(t * 6.5))); bocaY = .16 * Math.sin(t * 6.5); }
      s.parp -= dt; if (s.parp <= 0) { s.parpT = .14; s.parp = 2 + azar() * 4; }
      if (s.parpT > 0) s.parpT -= dt; parpados.forEach(p => { p.visible = s.parpT > 0; });
      s.oreja -= dt; if (s.oreja <= 0) { s.orejaT = .32; s.orejaL = azar() < .5 ? 0 : 1; s.oreja = 1.2 + azar() * 3.5; }
      if (s.orejaT > 0) s.orejaT -= dt;
      const alegre = s.celebra || s.salto > 0;
      orejas.forEach((o, k) => { const f = s.orejaT > 0 && s.orejaL === k ? Math.sin(s.orejaT * 42) * .5 * (s.orejaT / .32) : 0; o.rotation.set(0, .38 + f + tiembla * .3 - alto * 1.2, -.32 - f * .4 - alto * 1.5 + (alegre ? .25 : 0)); });
      s.cola -= dt; if (s.cola <= 0) { s.colaT = .9 + azar(); s.cola = s.colaT + 2 + azar() * 5; }
      if (s.colaT > 0) s.colaT -= dt;
      const menea = alegre || s.bala > 0 ? 1 : s.colaT > 0 ? Math.min(1, s.colaT * 3) : 0;
      cola.rotation.set(-.15 - (alegre ? .7 : 0) - s.amp * .12, 0, Math.sin(t * 24) * .6 * menea);
      /* a dónde mira: un punto del mundo, o vistazos al azar cuando está quieto */
      let yaw = 0, mp = 0;
      if (s.mira) {
        _v.copy(s.mira); raiz.worldToLocal(_v); _v.y -= .95; _v.z -= .45;
        yaw = clamp(Math.atan2(_v.x, _v.z), -1.25, 1.25); mp = clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -.5, .6);
      } else if (!anda) { s.gT -= dt; if (s.gT <= 0) { s.gT = 1.6 + azar() * 3.2; s.gx = (azar() - .5) * 1.7; s.gy = (azar() - .4) * .35; } yaw = s.gx; mp = s.gy; }
      const f2 = s.fase * Math.PI * 2, resp = Math.sin(t * 2.1);
      /* la pose se acerca suave a lo que toca */
      const k = 1 - Math.exp(-dt * 11), kl = 1 - Math.exp(-dt * 5);
      P.by += (by - P.by) * (1 - Math.exp(-dt * 40)); P.pitch += (pitch - P.pitch) * k;
      P.cp += (cp - mp * .35 - P.cp) * kl; P.hp += (hp - mp * .6 - P.hp) * kl; P.cy += (yaw * .55 - P.cy) * kl; P.hy += (yaw * .45 - P.hy) * kl;
      P.boca += (boca - P.boca) * (1 - Math.exp(-dt * 26)); P.bocaY += (bocaY - P.bocaY) * k;
      const bob = (trote ? .022 : .01) * Math.sin(f2 * 2) * s.amp, roll = (trote ? .02 : .035) * Math.sin(f2) * s.amp, pt = P.pitch + (trote ? .02 : .012) * Math.sin(f2 * 2 + 1) * s.amp;
      const cyy = P.by + bob + .58 * (1 - Math.cos(pt)), czz = -.58 * Math.sin(pt), cpp = Math.cos(pt), spp = Math.sin(pt);
      cuerpo.position.set(0, cyy, czz); cuerpo.rotation.set(pt, 0, roll);
      cuerpo.scale.set(1 + resp * .012, 1 + resp * .008, 1);
      cuello.rotation.set(P.cp + s.amp * .1 + .045 * Math.sin(f2 * 2 + .6) * s.amp + resp * .008 + (alto > 0 ? -.12 : 0), P.cy, Math.sin(t * 31) * .012 * tiembla);
      cabeza.rotation.set(.52 + P.hp - .03 * Math.sin(f2 * 2 + .6) * s.amp, P.hy, P.cy * -.25);
      quijada.rotation.set(P.boca, P.bocaY * .25, 0); quijada.position.x = P.bocaY * .006;
      campana.rotation.z = Math.sin(t * 9) * .25 * Math.min(1, s.amp + (alto > 0 ? 1 : 0) + tiembla);
      /* patas: al caminar pisan una por una (trasera, delantera del mismo lado; luego el otro lado); al trotar, en diagonal */
      const apoyo = trote ? .5 : .62, medio = paso * apoyo / 2;
      for (let i = 0; i < 4; i++) {
        const p = patas[i], q = ((s.fase + (trote ? (i === 0 || i === 3 ? 0 : .5) : i * .25)) % 1 + 1) % 1; let fz = p.z0, fy = 0;
        if (q < apoyo) fz += medio * (1 - 2 * q / apoyo) * s.amp;
        else { const u = (q - apoyo) / (1 - apoyo), su = u * u * (3 - 2 * u); fz += medio * (2 * su - 1) * s.amp; fy = (trote ? .085 : .055) * Math.sin(Math.PI * u) * s.amp; }
        if (alto > 0) { fy = alto * .82; fz += (p.d === DEL ? .05 : -.07) * Math.min(1, alto * 6); }
        pata(p, fy, fz, cyy, czz, cpp, spp);
      }
    };
    api.dispose = function () { vivo = false; propias.forEach(x => x.dispose()); };
    api.update(0);
    return api;
  };
})();
