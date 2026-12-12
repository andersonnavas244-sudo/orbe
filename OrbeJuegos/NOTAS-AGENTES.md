# Notas para quien trabaje en Juegos de Colombia (OrbeJuegos)

App Android WebView, todo offline, three.js r128 sin módulos (`www/lib/three.min.js`). Carpeta web: `OrbeJuegos/app/src/main/assets/www/`.

## Motor común (`js/comun.js`)
- `OJ.tex(w, h, dibujar)`, `OJ.std(opciones)`, `OJ.mesh(padre, geo, mat, pos, sombra)`, `OJ.sprite(...)`, `OJ.Chispas(scene, n, color, tam)`,
  `OJ.entorno(scene, colorArriba, colorAbajo, luces)` (reflejos), `OJ.cajaRedonda(w, h, d, radio, seg)`, `OJ.snd.*`, `OJ.vib(ms)`,
  `OJ.liberar(scene)`, `OJ.setGame(juego)`, `OJ.input` (toques sobre el lienzo: `down/move/up(x, y)`), `OJ.ui` (capa HTML), `OJ.el(tag, clase, html)`,
  `OJ.gran(titulo, sub, color)`, `OJ.toast(msg)`, `OJ.audio()`, `OJ.store.get/set`, `OJ.avanzar(seg)` (pruebas: adelanta el juego sin reloj).
- Un juego es un objeto `{ scene, cam, exposure, nombre, update(dt), dispose(), resize(w, h), st, reiniciar() }` que se activa con `OJ.setGame`.
- **Todas las animaciones y esperas van por `update(dt)`**, nunca con `setTimeout` ni `requestAnimationFrame` propios (así funcionan la pausa y `OJ.avanzar`).
- Menú, opciones, pausa y final: `js/app.js` (`OJ.app.jugar`, `OJ.app.pausa(juego)`, `OJ.app.final({...})`).
- Progreso, monedas, misiones, logros y tienda de estilos: `js/progreso.js`
  (`OJ.prog.evento('juego.algo')`, `OJ.prog.partida(juego, gano)`, `OJ.prog.estilo('juego.parte')` → el diseño que el jugador tiene puesto).
- Ejemplos de juego completo: `js/tejo.js`, `js/bolirana.js`. Ejemplos de vista 3D separada de las reglas: `js/parques3d.js` + `js/parques.js`, `js/domino3d.js` + `js/domino.js`.

## Reglas del proyecto
- Español de Colombia, sencillo. **El mundo/globo no aparece.** Diseños originales: nada de marcas, escudos, uniformes ni personajes reales.
- Vertical 9:16; todo debe verse bien en 360x640 y 390x844. La interfaz HTML va arriba (~0–18 %) y abajo (~84–100 %).
- Calidad alta pero fluida en celulares de gama media: geometrías y materiales compartidos, una sola luz con sombras, sin postproceso.
- Nada de llaves ni contraseñas en el repo. No hacer commit ni push: lo hace la sesión principal al revisar.

## Pruebas sin teléfono
- puppeteer-core: `C:/Users/laura/Documents/HojaYa/marketing/tools/node_modules (require('.../puppeteer-core'))`
- Chrome: `C:/Program Files/Google/Chrome/Application/chrome.exe` con `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --allow-file-access-from-files`
- Abrir `file:///C:/Users/laura/Documents/Orbe/OrbeJuegos/app/src/main/assets/www/index.html?captura=1&dpr=2[&juego=...]`, esperar `window.__listo` (timeout 300 s), `OJ.mudo = true`, cerrar la ayuda con `document.querySelector('.velo .btn')?.click()`.
- Para probar una vista 3D suelta: abrir `index.html?captura=1&dpr=2`, quitar `.home`, `addScriptTag` con el archivo y `OJ.setGame(OJ.MiVista3D({...}))`.
- **Para no bloquearse:** cada comando de consola termina en menos de 4 minutos (`timeout 220 node ...`), deviceScaleFactor 2, una página a la vez. Varias sesiones comparten la CPU: no lances pruebas en paralelo. Guarda tus scripts de prueba en tu carpeta temporal, no en el repo.

## Texturas fotográficas y sonidos grabados (1.5)
- Texturas reales CC0 de Poly Haven en `www/img/tex/<nombre>_diff|nor|rough|ao.jpg` (fuente: `C:/Users/laura/orbe-recursos/texturas/`, se copian con `orbe-recursos/scripts/copiar-texturas.py`).
  Úsalas con `OJ.matFoto('brown_mud', repeticiones, { roughness, normalScale, color, fisico, clearcoat })` o `OJ.foto(nombre, rx, ry)` → { map, normalMap, roughnessMap, aoMap }.
  `lana_diff/lana_nor` = piel de oveja (para el camuro).
- Presupuesto de memoria del celular: máximo ~8 juegos de texturas fotográficas por escena; la superficie principal puede ser 2k, el resto 1k.
- Sonidos grabados: `www/audio/*.ogg` + `js/sonidos.js` (OJ.SONIDOS). `OJ.snd.nombre(fuerza)` toca la grabación y si no hay, el sintetizado.
  Nuevos: carta, baraja, moneda, aplauso, argolla, canica.
- Modelos y animaciones descargados (CC0) en `C:/Users/laura/orbe-recursos/modelos/_x/` y convertidos a GLB en `orbe-recursos/glb/`.
  GLTFLoader/SkeletonUtils r128 (sin módulos) en `orbe-recursos/three-r128/` por si hacen falta (copiar a `www/lib/`).
