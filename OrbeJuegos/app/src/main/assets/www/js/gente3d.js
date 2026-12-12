/*
 * Personajes realistas (Mixamo) con animaciones: OJ.Gente
 *
 *   OJ.Gente.cargar(['campesino', 'claire'], ['samba', 'hiphop'])  → Promise (precarga modelos y bailes)
 *   const p = OJ.Gente.crear('campesino', { escala: 1, sombra: true })  → persona lista (o null si el modelo no cargó)
 *       p.g            grupo para poner en la escena (posición, rotación)
 *       p.hacer('samba', { vueltas: Infinity, mezcla: .3, vel: 1 })   cambia de animación con mezcla suave
 *       p.bailar()     un baile al azar de los que haya;  p.quieto()  vuelve a su animación de reposo
 *       p.update(dt)   llamarlo en el update(dt) del juego
 *       p.dispose()
 *
 * Archivos: modelos/<nombre>.glb (personaje con esqueleto mixamorig, sin animación) y modelos/anim_<nombre>.glb (solo esqueleto + acción).
 * Los nombres de huesos se igualan quitando el prefijo «mixamorig:», así cualquier animación sirve para cualquier personaje.
 * Las animaciones van «en el sitio»: se quita el desplazamiento horizontal de la cadera.
 * Si el GLTFLoader o los archivos no están, crear() devuelve null y el juego sigue con sus personajes de siempre.
 */
(function () {
  'use strict';
  const modelos = {}, clips = {}, pend = {};
  const limpia = n => String(n).replace(/^mixamorig[0-9]*[:_]?/i, '');
  const BAILES = ['samba', 'hiphop', 'capoeira', 'dance'];
  const ARCH = { samba: 'samba_dancing', hiphop: 'hip_hop_dancing', capoeira: 'capoeira', saludar: 'waving_gesture', hablar: 'talking',
    sentado: 'sitting_idle', llorar: 'crying', lanzar: 'toss_grenade', recoger: 'picking_up_object', susto: 'terrified', quieto: 'idle', dance: 'dance' };

  function loader() { return window.THREE && THREE.GLTFLoader ? new THREE.GLTFLoader() : null; }
  function bajar(url) {
    if (pend[url]) return pend[url];
    const L = loader(); if (!L) return Promise.resolve(null);
    return (pend[url] = new Promise(ok => L.load(url, ok, undefined, () => ok(null))));
  }
  function cargarModelo(nombre) {
    if (nombre in modelos) return Promise.resolve(modelos[nombre]);
    return bajar('modelos/' + nombre + '.glb').then(gl => {
      if (!gl) return (modelos[nombre] = null);
      gl.scene.traverse(o => {
        if (o.isBone) o.name = limpia(o.name);
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          [].concat(o.material).forEach(m => { if (m.map) m.map.anisotropy = OJ.aniso || 4; m._fijaGente = true; }); }
      });
      return (modelos[nombre] = gl.scene);
    });
  }
  function cargarAnim(clave) {
    if (clave in clips) return Promise.resolve(clips[clave]);
    const arch = ARCH[clave] || clave;
    return bajar('modelos/anim_' + arch + '.glb').then(gl => {
      const c = gl && gl.animations && gl.animations[0];
      if (!c) return (clips[clave] = null);
      c.name = clave;
      c.tracks.forEach(t => {
        const i = t.name.lastIndexOf('.'); t.name = limpia(t.name.slice(0, i)) + t.name.slice(i);
        // en el sitio: la cadera sube y baja pero no se va por el piso
        if (/^Hips\.position$/.test(t.name)) for (let k = 0; k < t.values.length; k += 3) { t.values[k] = t.values[0]; t.values[k + 2] = t.values[2]; }
      });
      return (clips[clave] = c);
    });
  }

  OJ.Gente = {
    BAILES,
    cargar(nombres, anims) {
      // la pose «quieto» (de pie en guardia) se ve rígida: en reposo se usa «hablar», de pie conversando, si está
      anims = (anims || []).slice(); if (anims.indexOf('quieto') >= 0 && anims.indexOf('hablar') < 0) anims.push('hablar');
      return Promise.all([].concat((nombres || []).map(cargarModelo), (anims || []).map(cargarAnim)));
    },
    hay(nombre) { return !!modelos[nombre]; },
    bailesListos() { return BAILES.filter(b => clips[b]); },
    crear(nombre, opc) {
      opc = opc || {};
      const base = modelos[nombre]; if (!base || !THREE.SkeletonUtils) return null;
      const g = new THREE.Group(), cuerpo = THREE.SkeletonUtils.clone(base);
      // Mixamo exporta en centímetros a veces: se normaliza la estatura a ~1,72 m (o la pedida)
      // la estatura se mide con los huesos (la caja de una malla con esqueleto no sirve: sus vértices los mueven los huesos)
      cuerpo.updateMatrixWorld(true);
      let y0 = Infinity, y1 = -Infinity, cabeza = 0; const v = new THREE.Vector3();
      cuerpo.traverse(o => { if (!o.isBone) return; o.getWorldPosition(v); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); if (/HeadTop/i.test(o.name)) cabeza = 1; });
      if (!isFinite(y0)) { const c = new THREE.Box3().setFromObject(cuerpo); y0 = c.min.y; y1 = c.max.y; cabeza = 1; }
      const alto = ((y1 - y0) || 1) * (cabeza ? 1.02 : 1.1);
      const esc = (opc.alto || 1.72) / alto * (opc.escala || 1);
      cuerpo.scale.multiplyScalar(esc); cuerpo.position.y = -y0 * esc + .01;
      cuerpo.traverse(o => { if (o.isMesh) o.castShadow = opc.sombra !== false; });
      g.add(cuerpo);
      const mixer = new THREE.AnimationMixer(cuerpo);
      let actual = null, reposo = opc.reposo || 'quieto';
      // una pista de un hueso que este personaje no tiene moverá al personaje entero (three r128): se quitan
      const huesos = new Set(); cuerpo.traverse(o => { if (o.isBone) huesos.add(o.name); });
      const propios = {}, soloMisHuesos = c => { const t = c.tracks.filter(k => huesos.has(k.name.split('.')[0])); return t.length === c.tracks.length ? c : new THREE.AnimationClip(c.name, c.duration, t); };
      const p = {
        g, cuerpo, mixer,
        hacer(clave, o) {
          o = o || {}; if (clave === 'quieto' && clips.hablar && !o.guardia) clave = 'hablar';
          const c = propios[clave] || (clips[clave] && (propios[clave] = soloMisHuesos(clips[clave]))); if (!c) return false;
          const a = mixer.clipAction(c);
          a.reset(); a.setLoop(o.vueltas === 1 ? THREE.LoopOnce : THREE.LoopRepeat, o.vueltas || Infinity);
          a.clampWhenFinished = true; a.timeScale = o.vel || 1;
          if (o.desde != null) a.time = o.desde * c.duration;
          if (actual && actual !== a) a.crossFadeFrom(actual, o.mezcla == null ? .35 : o.mezcla, false);
          a.play(); actual = a; return true;
        },
        bailar(cual) {
          const l = OJ.Gente.bailesListos(); if (!l.length) return false;
          return p.hacer(cual && clips[cual] ? cual : l[Math.floor(Math.random() * l.length)], { desde: Math.random() * .3 });
        },
        quieto() { return p.hacer(reposo) || (actual && (actual.fadeOut(.3), actual = null), false); },
        update(dt) { mixer.update(dt); },
        dispose() { mixer.stopAllAction(); mixer.uncacheRoot(cuerpo); if (g.parent) g.parent.remove(g); }
      };
      p.hacer(reposo, { desde: Math.random() });
      return p;
    }
  };
})();
