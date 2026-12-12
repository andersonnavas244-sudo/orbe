  /* ---------- texturas fotográficas (Poly Haven, CC0) con cargador propio: guarda los mapas en «lista» para liberarlos al salir ---------- */
  function fotoMat(lista, nombre, rep, o) {
    o = o || {}; const L = new THREE.TextureLoader();
    const m = new (o.fisico ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ roughness: o.roughness == null ? 1 : o.roughness, metalness: 0 });
    if (o.color != null) m.color.set(o.color);
    const una = (k, prop, color) => { const t = L.load('img/tex/' + nombre + '_' + k + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep || 1, o.repY || rep || 1); t.anisotropy = OJ.aniso || 4; if (color) t.encoding = THREE.sRGBEncoding; m[prop] = t; lista.push(t); };
    una('diff', 'map', true);
    if (!o.sinNor) { una('nor', 'normalMap'); m.normalScale.set(o.normalScale || 1, o.normalScale || 1); }
    if (!o.sinRough) una('rough', 'roughnessMap');
    if (o.fisico) { m.clearcoat = o.clearcoat == null ? 1 : o.clearcoat; m.clearcoatRoughness = o.clearcoatRoughness == null ? .2 : o.clearcoatRoughness; }
    if (o.vertexColors) m.vertexColors = true;
    if (o.env != null) m.envMapIntensity = o.env;
    return m;
  }
  /* Coordenadas de textura por tamaño real (k = repeticiones por metro), según hacia dónde mira cada cara. gira: las tablas corren a lo ancho */
  function uvCaja(g, k, gira) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let a, b;
      if (ax >= ay && ax >= az) { a = p.getZ(i); b = p.getY(i); } else if (ay >= az) { a = p.getX(i); b = p.getZ(i); } else { a = p.getX(i); b = p.getY(i); }
      u.setXY(i, (gira ? b : a) * k, (gira ? a : b) * k);
    }
    return g;
  }

  /* ---------- piezas del cuerpo humano (se comparten entre el jugador y el público) ---------- */
  const PIEL = 0xb47a52, PELO = 0x241710, JEAN = 0x2c4672, GORRA = 0x111216, TENIS = 0x1d1d22, SUELA = 0xf1efe8;
  const L1 = 0.29, L2 = 0.26, LM = 0.44, LP = 0.43;     // brazo, antebrazo, muslo y pierna
  const tono = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
  // camiseta por fuera: baja hasta tapar la cintura del pantalón
  const torsoL = () => loft([[-0.215, .19, .13, .008], [-0.15, .186, .124, .006], [-0.06, .178, .116, .008], [0.04, .162, .103, .010], [0.16, .170, .108, .012], [0.28, .186, .116, .018], [0.36, .192, .112, .022],
    [0.415, .176, .098, .018], [0.447, .118, .076, .012], [0.468, .068, .062, .006], [0.48, .058, .056, .004]], 24, 3);
  const pelvisL = () => loft([[-.2, .001], [-.185, .08, .07], [-.13, .146, .1, .008], [-.07, .158, .106, .012], [0, .148, .097, .008], [.07, .128, .084, .006]], 18, 3);
  const musloL = () => loft([[.03, .001], [0, .082, .086], [-.07, .096, .1], [-.2, .088, .093], [-.36, .074, .077], [-.44, .068, .07], [-.468, .001]], 14, 3);
  const piernaL = () => loft([[.03, .001], [0, .066, .068], [-.1, .068, .072], [-.24, .061, .064], [-.38, .056, .058], [-.435, .06, .062], [-.44, .03]], 12, 3);
  const anteL = () => loft([[.028, .001], [.008, .036], [-.04, .044, .041], [-.12, .04, .036], [-.22, .03, .026], [-.26, .027, .024], [-.275, .001]], 12, 3);
  const zapatoL = () => unir([[esf(.056, .05, .13, 12, 8), TENIS, M([0, -.04, -.055])], [esf(.054, .05, .075, 10, 6), TENIS, M([0, -.03, .03])],
    [esf(.059, .02, .15, 14, 6), SUELA, M([0, -.068, -.045])], [esf(.045, .026, .05, 8, 5), SUELA, M([0, -.052, -.15])], [esf(.03, .012, .05, 8, 5), SUELA, M([0, .002, -.09])]]);
  /* Brazo de arriba: manga corta con puño de dos colores y la piel hasta el codo */
  const brazoSupL = (c, piel) => unir([
    [loft([[.05, .001], [.043, .033], [.01, .057, .055], [-.06, .06, .058], [-.13, .058, .056], [-.165, .058, .056]], 14, 3), c[0]],
    [loft([[-.165, .059, .057], [-.18, .059, .057]], 14, 1), c[1]], [loft([[-.18, .0595, .0575], [-.195, .059, .057], [-.197, .038]], 14, 1), c[2]],
    [loft([[-.15, .028], [-.17, .046], [-.24, .043], [-.285, .04], [-.305, .038], [-.318, .001]], 12, 2), piel == null ? PIEL : piel]]);
  /* Mano con dedos: muñeca en el origen, dedos hacia +z, palma hacia +y. lado −1 = derecha */
  function manoL(lado, piel) {
    piel = piel == null ? PIEL : piel;
    const p = [[esf(.04, .017, .05, 10, 8), piel, M([0, 0, .045])]];
    for (let k = 0; k < 4; k++) {
      const x = (k - 1.5) * .019, c = Math.abs(k - 1.5) * .005;
      p.push([esf(.0098, .0098, .026, 6, 5), piel, M([x, .006, .105 - c], [-.45, 0, 0])], [esf(.0092, .0092, .022, 6, 5), piel, M([x, .028, .134 - c], [-1.15, 0, 0])]);
    }
    p.push([esf(.012, .011, .03, 6, 5), piel, M([lado * .045, .012, .055], [-.3, lado * .7, 0])]);
    return unir(p);
  }
  /* Cabeza con rasgos: cráneo con mandíbula y mentón, nariz, ojos, cejas, boca, orejas, cuello, pelo y gorra o sombrero
     (centro de la cabeza en el origen, la cara mira a −z). o: { largo: pelo largo, sombrero: sombrero de paja } */
  function cabezaL(gorra, pelo, piel, o) {
    piel = piel == null ? PIEL : piel; o = o || {};
    const labio = tono(piel, .7), sombra = tono(piel, .88);
    const p = [[loft([[-.21, .055], [-.15, .052, .055], [-.07, .048, .052], [-.02, .048, .052]], 12, 2), piel],
      [loft([[-.126, .012, .014, -.03], [-.113, .034, .04, -.026], [-.085, .055, .066, -.018], [-.045, .07, .084, -.008], [0, .08, .095, 0], [.04, .083, .098, .004], [.075, .074, .09, .008], [.1, .05, .064, .01], [.113, .012, .016, .01]], 20, 3), piel],
      [esf(.012, .028, .017, 8, 6), sombra, M([.083, -.008, .01])], [esf(.012, .028, .017, 8, 6), sombra, M([-.083, -.008, .01])],
      [esf(.0125, .026, .016, 8, 6), piel, M([0, -.012, -.094], [-.25, 0, 0])], [esf(.0155, .0105, .013, 8, 6), sombra, M([0, -.034, -.099])],
      [esf(.025, .0052, .008, 10, 5), labio, M([0, -.066, -.084])]];
    [1, -1].forEach(s => p.push([esf(.0155, .0085, .006, 8, 6), 0xf1ece2, M([s * .032, .014, -.0875], [0, -s * .28, 0])], [esf(.0068, .0068, .004, 8, 6), 0x24160e, M([s * .032, .014, -.0915], [0, -s * .28, 0])],
      [esf(.019, .0048, .007, 8, 5), pelo, M([s * .033, .034, -.0895], [0, -s * .28, -s * .12])]));
    if (!o.calvo) p.push([new THREE.SphereGeometry(1, 18, 10, Math.PI / 2 - 1.9, 3.8, 0.3, 1.5).scale(.09, .118, .105), pelo, M([0, -.002, .006])],
      [new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, 0.8).scale(.089, .118, .102), pelo, M([0, 0, .004])]);
    if (o.largo) p.push([esf(.088, .14, .055, 12, 8), pelo, M([0, -.075, .07])], [esf(.03, .09, .04, 8, 6), pelo, M([.08, -.08, .03])], [esf(.03, .09, .04, 8, 6), pelo, M([-.08, -.08, .03])]);
    if (o.sombrero) p.push([new THREE.CylinderGeometry(.2, .215, .012, 28), 0xe6d9b4, M([0, .058, 0], [.07, 0, 0])], [new THREE.CylinderGeometry(.082, .098, .1, 24), 0xe6d9b4, M([0, .112, 0], [.07, 0, 0])],
      [new THREE.CylinderGeometry(.1, .1005, .028, 24), 0x2a2420, M([0, .08, 0], [.07, 0, 0])], [esf(.082, .02, .082, 16, 5), 0xe6d9b4, M([0, .16, .004])]);
    else if (gorra != null) p.push([new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(.096, .1, .108), gorra, M([0, .024, .004], [.1, 0, 0])],
      [new THREE.CylinderGeometry(1, 1, .012, 16, 1, false, Math.PI / 2, Math.PI).scale(.085, 1, .1), gorra, M([0, .034, -.08], [-.1, 0, 0])], [esf(.012, .006, .012, 6, 4), gorra, M([0, .125, .016])]);
    return unir(p);
  }

  /*
   * ---------- persona articulada: el jugador, el público y el garitero ----------
   * Pelvis, torso y cabeza son grupos; brazos y piernas se acomodan con cinemática inversa hacia la muñeca o el pie.
   *   const p = Persona(padre, { camisa, mangas: [c0, c1, c2], camisaM, piel, pelo, gorra, sombrero, largo, pantalon, alto, ancho, base: 'pie' | 'sentado', col, ropa, cache });
   *   p.update(dt)            respira, mira a los lados y baila si le toca
   *   p.bailar(tipo, seg)     tipo: 'cumbia' | 'salsa' | 'brinco' | 'champeta' | 'azar' (o null para parar)
   * Los bailes están en BAILES (OJ.Tejo.BAILES): cada uno es una función (t, q) que llena la pose q. Para añadir uno nuevo
   * (o cambiarlos por animaciones grabadas más adelante) basta con registrar otra función ahí o reemplazar p.bailar.
   * Pose q: x, y, z y pr, pl (pelvis: posición, giro y ladeo) · tp, ty, tl (torso) · cp, cy (cabeza) · dx, dy, dz / ix, iy, iz
   * (muñeca derecha / izquierda respecto al hombro) · ax, ay, az / bx, by, bz (pie derecho / izquierdo) · sy (salto).
   */
  const CLAVES = ['x', 'y', 'z', 'pr', 'pl', 'tp', 'ty', 'tl', 'cp', 'cy', 'dx', 'dy', 'dz', 'ix', 'iy', 'iz', 'ax', 'ay', 'az', 'bx', 'by', 'bz', 'sy'];
  const BASES = {
    pie(t, q) { const r = Math.sin(t * 1.7); q.x = Math.sin(t * .6) * .012; q.tp = -.03 + r * .008; q.dx = .06; q.dy = -.53 + r * .004; q.dz = -.03; q.ix = -.06; q.iy = -.53 + r * .004; q.iz = -.03; q.cy = Math.sin(t * .37) * .28; },
    sentado(t, q) { const r = Math.sin(t * 1.7); q.y = -.5; q.tp = -.07 + r * .008; q.dx = -.02; q.dy = -.37; q.dz = -.27; q.ix = .02; q.iy = -.37; q.iz = -.27; q.az = q.bz = -.4; q.cy = Math.sin(t * .4) * .3; },
  };
  const BAILES = {
    /* cumbia: cadera de lado a lado, pasitos arrastrados, una mano arriba (como con el sombrero) y vuelta entera */
    cumbia(t, q) {
      const w = t * 5.4, s = Math.sin(w), c = Math.cos(w);
      q.x = s * .045; q.y = -.035 - .02 * Math.cos(2 * w); q.pl = s * .13; q.pr = s * .12; q.tl = -s * .09; q.ty = -s * .1; q.tp = -.05; q.cy = s * .15;
      q.dx = .16 + s * .03; q.dy = .15 + .05 * Math.sin(2 * w); q.dz = -.22; q.ix = -.13; q.iy = -.3; q.iz = .1 + c * .03;
      q.az = -.05 * s; q.ay = .035 * Math.max(0, c); q.bz = .05 * s; q.by = .035 * Math.max(0, -c);
    },
    /* salsa: paso básico adelante y atrás con los brazos doblados */
    salsa(t, q) {
      const w = t * 6.6, s = Math.sin(w), h = Math.sin(w / 2);
      q.z = -.07 * h; q.x = .02 * s; q.y = -.04 - .02 * Math.cos(w); q.pl = s * .11; q.ty = h * .22; q.tl = -s * .06; q.tp = -.04; q.cy = -h * .12;
      q.dx = .1; q.dy = -.2 + .05 * s; q.dz = -.22 - .1 * h; q.ix = -.1; q.iy = -.2 - .05 * s; q.iz = -.22 + .1 * h;
      q.az = -.16 * Math.max(0, h); q.ay = .05 * Math.max(0, Math.sin(w + 1)); q.bz = .16 * Math.max(0, -h); q.by = .05 * Math.max(0, -Math.sin(w + 1));
    },
    /* brinco: salta con los brazos arriba */
    brinco(t, q) {
      const w = t * 7.4, s = Math.sin(w), a = Math.sin(w * 2) * .04;
      q.sy = Math.max(0, s) * .2; q.y = -.07 * Math.max(0, -s); q.tp = -.06 + .05 * Math.max(0, -s); q.cp = -.15;
      q.dx = .13; q.dy = .4 + a; q.dz = -.08; q.ix = -.13; q.iy = .4 - a; q.iz = -.08; q.ay = q.by = Math.max(0, s) * .06;
    },
    /* champeta: rodillas dobladas, cadera rápida y hombros que tiemblan */
    champeta(t, q) {
      const w = t * 9, s = Math.sin(w), h = Math.sin(w / 2);
      q.y = -.1 - .02 * Math.cos(2 * w); q.pl = s * .15; q.x = s * .03; q.ty = -s * .18; q.tl = h * .08; q.tp = -.12; q.pr = h * .3;
      q.dx = .26; q.dy = -.12 + .07 * s; q.dz = -.2; q.ix = -.26; q.iy = -.12 - .07 * s; q.iz = -.2;
      q.ax = .08; q.bx = -.08; q.ay = .04 * Math.max(0, h); q.by = .04 * Math.max(0, -h);
    },
  };
  BAILES.cumbia.vueltas = .22;       // vueltas por segundo (la persona termina mirando a donde empezó)
  const _d = V(), _p = V(), _e = V(), _x = V(), _y = V(), _h = V(), _w = V(), _m = new THREE.Matrix4(), ABAJO = V(0, -1, 0), EJEX = V(1, 0, 0);
  /* Cinemática inversa de dos huesos: dobla el codo (o la rodilla) hacia «polo». Deja en T el punto alcanzado y en _x la dirección del segundo hueso */
  function dosHuesos(A, T, l1, l2, m) {
    _d.subVectors(T, A); const D = _d.length() || 1e-4, dist = clamp(D, Math.abs(l1 - l2) + .02, l1 + l2 - .004); _d.multiplyScalar(1 / D);
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _p.copy(m.polo).addScaledVector(_d, -m.polo.dot(_d)).normalize();
    _e.copy(A).addScaledVector(_d, a).addScaledVector(_p, h); T.copy(A).addScaledVector(_d, dist);
    m.sup.position.copy(A); m.sup.quaternion.setFromUnitVectors(ABAJO, _x.subVectors(_e, A).normalize());
    m.inf.position.copy(_e); m.inf.quaternion.setFromUnitVectors(ABAJO, _x.subVectors(T, _e).normalize());
  }
  function Persona(padre, o) {
    const piel = o.piel == null ? PIEL : o.piel, pant = o.pantalon == null ? JEAN : o.pantalon, K = o.cache || {}, col = o.col, ropa = o.ropa || col;
    const geo = (k, f) => K[k] || (K[k] = f()), a = o.alto || 1, an = a * (o.ancho || 1);
    const g = new THREE.Group(); g.scale.set(an, a, an); padre.add(g);
    const pz = (geom, mat, pa) => { const x = mesh(pa || g, geom, mat); if (o.sombra === false) x.castShadow = false; return x; };
    const pelvis = new THREE.Group(), torso = new THREE.Group(); pelvis.position.y = 1.03; g.add(pelvis); torso.position.y = .04; pelvis.add(torso);
    pz(geo('pv' + pant, () => unir([[pelvisL(), pant]])), ropa, pelvis);
    pz(o.camisaM ? geo('torso', torsoL) : geo('to' + o.camisa, () => unir([[torsoL(), o.camisa]])), o.camisaM || ropa, torso);
    const cabeza = pz(geo('cb' + [o.gorra, o.pelo, piel, o.sombrero, o.largo].join(), () => cabezaL(o.gorra, o.pelo == null ? PELO : o.pelo, piel, o)), col, torso); cabeza.position.y = .6;
    const mg = o.mangas || [o.camisa, o.camisa, o.camisa];
    const supG = o.brazoG || geo('bs' + mg.join() + piel, () => brazoSupL(mg, piel)), anteG = geo('an' + piel, () => unir([[anteL(), piel]])), musloG = geo('mu' + pant, () => unir([[musloL(), pant]])), piernaG = geo('pi' + pant, () => unir([[piernaL(), pant]])), zapG = geo('zap', zapatoL);
    const bD = { sup: pz(supG, col), inf: pz(anteG, col), mano: pz(geo('mD' + piel, () => manoL(-1, piel)), col), h: V(.19, .372, .012), polo: V(.5, -.3, .8), w: V(.25, .93, -.05) };
    const bI = { sup: pz(supG, col), inf: pz(anteG, col), mano: pz(geo('mI' + piel, () => manoL(1, piel)), col), h: V(-.19, .372, .012), polo: V(-.5, -.3, .8), w: V(-.25, .93, -.05) };
    const pD = { sup: pz(musloG, ropa), inf: pz(piernaG, ropa), pie: pz(zapG, col), h: V(.092, -.1, 0), polo: V(.14, 0, -1), t: V(.11, .085, 0) };
    const pI = { sup: pz(musloG, ropa), inf: pz(piernaG, ropa), pie: pz(zapG, col), h: V(-.092, -.1, 0), polo: V(-.14, 0, -1), t: V(-.11, .085, 0) };
    const mT = new THREE.Matrix4(), q = {}, q2 = {}, c = {}; let listo = false, vuelta = 0;
    const me = { g, pelvis, torso, cabeza, bD, bI, pD, pI, mT, t: Math.random() * 9, base: o.base || 'pie', baile: null, rot0: null, y0: 0, desf: Math.random() * 6 };
    me.matrices = () => { pelvis.updateMatrix(); torso.updateMatrix(); mT.multiplyMatrices(pelvis.matrix, torso.matrix); };
    /* lleva la muñeca hacia wd (o la deja donde está) y acomoda la mano con la palma hacia el balanceo */
    me.brazo = (m, dt, vel, wd) => {
      if (wd) m.w.lerp(wd, 1 - Math.exp(-dt * vel));
      _h.copy(m.h).applyMatrix4(mT); dosHuesos(_h, m.w, L1, L2, m);
      _y.crossVectors(EJEX, _x); if (_y.lengthSq() < 1e-4) _y.set(0, 0, -1); _y.normalize(); _p.crossVectors(_y, _x).normalize();
      m.mano.quaternion.setFromRotationMatrix(_m.makeBasis(_p, _y, _x)); m.mano.position.copy(m.w);
    };
    me.pierna = (m, cabeceo, giro) => { _h.copy(m.h).applyMatrix4(pelvis.matrix); dosHuesos(_h, m.t, LM, LP, m); m.pie.position.copy(m.t); m.pie.rotation.set(cabeceo, giro, 0); };
    me.bailar = (tipo, seg) => {
      if (tipo === 'azar' || tipo === true) { const k = Object.keys(BAILES); tipo = k[Math.floor(Math.random() * k.length)]; }
      me.baile = BAILES[tipo] ? { fn: BAILES[tipo], t: 0, dur: seg || 3, tipo } : null; if (!me.baile) vuelta = 0;
    };
    me.update = dt => {
      if (me.rot0 == null) { me.rot0 = g.rotation.y; me.y0 = g.position.y; }
      me.t += dt; CLAVES.forEach(k => { q[k] = 0; }); BASES[me.base](me.t, q);
      const b = me.baile; let gy = 0;
      if (b) {
        b.t += dt;
        if (b.t >= b.dur) { me.baile = null; vuelta = 0; }
        else {
          const w = clamp(Math.min(b.t / .3, (b.dur - b.t) / .4), 0, 1), u = b.t / b.dur;
          CLAVES.forEach(k => { q2[k] = 0; }); b.fn(b.t + me.desf, q2);
          if (me.base === 'sentado') { q2.z -= .3; q2.az -= .3; q2.bz -= .3; }
          CLAVES.forEach(k => { q[k] += (q2[k] - q[k]) * w; });
          if (b.fn.vueltas) gy = Math.PI * 2 * Math.max(1, Math.round(b.fn.vueltas * b.dur)) * u * u * (3 - 2 * u);
        }
      }
      if (!listo) {       // arranca desde donde esté el cuerpo (sin brincos al pasar de otra animación)
        listo = true; CLAVES.forEach(k => { c[k] = q[k]; });
        c.x = pelvis.position.x; c.y = pelvis.position.y - 1.03; c.z = pelvis.position.z; c.pr = pelvis.rotation.y; c.pl = pelvis.rotation.z; c.tp = torso.rotation.x; c.ty = torso.rotation.y; c.tl = torso.rotation.z;
      }
      const k = 1 - Math.exp(-dt * 13); CLAVES.forEach(n => { c[n] += (q[n] - c[n]) * k; });
      g.position.y = me.y0 + c.sy; g.rotation.y = me.rot0 + gy;
      pelvis.position.set(c.x, 1.03 + c.y, c.z); pelvis.rotation.set(0, c.pr, c.pl); torso.rotation.set(c.tp, c.ty, c.tl); cabeza.rotation.set(c.cp, c.cy, 0);
      me.matrices();
      _h.copy(bD.h).applyMatrix4(mT); _w.set(_h.x + c.dx, _h.y + c.dy, _h.z + c.dz); me.brazo(bD, dt, 20, _w);
      _h.copy(bI.h).applyMatrix4(mT); _w.set(_h.x + c.ix, _h.y + c.iy, _h.z + c.iz); me.brazo(bI, dt, 20, _w);
      const kp = 1 - Math.exp(-dt * 20);
      pD.t.lerp(_w.set(.11 + c.ax, .085 + c.ay, c.az), kp); me.pierna(pD, c.ay * 4, -.15);
      pI.t.lerp(_w.set(-.11 + c.bx, .085 + c.by, c.bz), kp); me.pierna(pI, c.by * 4, .15);
    };
    me.soltar = () => { listo = false; };       // otra animación tomó el cuerpo: la próxima vez arranca desde ahí
    return me;
  }
  /* Gente distinta para el público: ropa, piel, pelo, estatura y sombrero o gorra */
  const GENTE = [
    { camisa: 0xc62828, gorra: GORRA, piel: 0xb47a52, pantalon: JEAN, alto: 1.0 },
    { camisa: 0x2f66c8, pelo: 0x2a1a10, piel: 0x8a5a3c, pantalon: 0x3a3f4a, alto: .94, largo: true },
    { camisa: 0xf2efe6, sombrero: true, piel: 0xc99570, pantalon: 0x6a5a48, alto: 1.03, pelo: 0x8a8a86 },
    { camisa: 0xf2b705, pelo: 0x0e0c0b, piel: 0x6e4630, pantalon: 0x4a5d7a, alto: .9, ancho: 1.08 },
    { camisa: 0x2a8a5a, gorra: 0xd8d8d8, piel: 0xd7a680, pantalon: 0x2c3a52, alto: 1.05 },
    { camisa: 0xe07a1e, pelo: 0x3a2412, largo: true, piel: 0xa9714b, pantalon: 0x22262e, alto: .93 },
    { camisa: 0x7a3ab0, sombrero: true, piel: 0x7a4c32, pantalon: JEAN, alto: 1.0, ancho: 1.1 },
    { camisa: 0xe8e2d2, pelo: 0x1a1210, piel: 0x9a6846, pantalon: 0x5a4632, alto: .98 },
  ];
  /* Tela para la ropa lisa: trama fina y pliegues suaves (el color lo pone cada prenda) y su relieve */
  const telaT = relieve => (g, w, h) => {
    const r = azar(87); g.fillStyle = relieve ? '#808080' : '#f4f4f4'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 34; k++) { const x = r() * w, a = relieve ? .25 + r() * .3 : .08 + r() * .14, q = 14 + r() * 30, gr = g.createLinearGradient(x - q, 0, x + q, 0), c = relieve ? (k % 2 ? '30,30,30' : '225,225,225') : '0,0,0'; gr.addColorStop(0, 'rgba(' + c + ',0)'); gr.addColorStop(.5, 'rgba(' + c + ',' + a.toFixed(2) + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = gr; g.fillRect(x - q, r() * h * .5, 2 * q, h * (.3 + r() * .7)); }
    for (let k = 0; k < 16; k++) { const y = r() * h, a = relieve ? .3 : .12, q = 5 + r() * 9, gr = g.createLinearGradient(0, y - q, 0, y + q), c = relieve ? '30,30,30' : '0,0,0'; gr.addColorStop(0, 'rgba(' + c + ',0)'); gr.addColorStop(.5, 'rgba(' + c + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = gr; g.fillRect(r() * w * .6, y - q, w * (.2 + r() * .4), 2 * q); }
    for (let k = 0; k < 9000; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,' + (relieve ? .2 : .05) + ')' : 'rgba(0,0,0,' + (relieve ? .2 : .05) + ')'; g.fillRect(r() * w, r() * h, 2, 1); }
  };

