# Entrega: Juegos de Colombia 1.5 pasa a la torre (DESKTOP-NIAUT2V)

El usuario quiere que este trabajo siga en la torre, que tiene más capacidad. El portátil solo tiene 2,8 GB libres.
Antes de empezar, lee `OrbeJuegos/NOTAS-AGENTES.md`: explica el motor, cómo probar y las reglas.

## Qué pidió el usuario
Lo dijo él mismo, en mayúsculas, con insistencia:
- **Mucha más calidad y realismo** en los 11 juegos: imagen, texturas, física, animación, personajes y movimientos. No importa cuánto pese la app.
- **Personajes realistas y variados.** Él tiene personajes de Mixamo en `D:\Herramientas\Mixamo` y texturas en `D:\Herramientas\Texturas_CC0`.
- **Bailes:** hay unos 5 bailes en Mixamo.
  - Cada vez que el jugador revienta una **mecha en el tejo**, su personaje baila.
  - El **público** del tejo y del bolo baila cada vez que alguien gana.
- **Bolo criollo:** se juega un **camuro**, como en la tradición. El camuro va hasta el ganador y, si gana el jugador, sale «¡Te ganaste el camuro!».
- **Sonidos mejores:** ya hay sonidos CC0 reales (ver abajo). Si faltan más, se pueden descargar, pero solo si son CC0.
- Va a estar pidiendo ver el avance con capturas: «muéstrame qué llevas».

## Qué ya está hecho (en GitHub)
- **Sonidos grabados reales:**
  - Están en `www/audio/*.ogg` y la lista en `js/sonidos.js` (`OJ.SONIDOS`). Son 20 sonidos, 427 KB.
  - El motor está en `js/comun.js`: toca la grabación y, si no existe, usa el sonido sintetizado.
  - Sonidos nuevos: `OJ.snd.carta`, `baraja`, `moneda`, `aplauso`, `argolla`, `canica`.
- **Texturas fotográficas de Poly Haven (CC0):**
  - Están en `www/img/tex/<nombre>_diff|nor|rough|ao.jpg` y se usan con el ayudante `OJ.matFoto(nombre, repeticiones, opciones)` / `OJ.foto(...)` de comun.js.
  - Hay 11 juegos de texturas: brown_mud, red_dirt_mud_01, dry_ground_01, sparse_grass, leafy_grass, raked_dirt, distressed_painted_planks, weathered_planks, clay_plaster, clay_roof_tiles, lana.
  - Faltan unas 20 que no alcanzaron a bajar por los cortes de internet. Se bajan con `tools-diseno/recursos-juegos/ph.js`, o se toman de `D:\Herramientas\Texturas_CC0`.
- **Cargadores 3D de three r128** (sin módulos) en `www/lib/`: GLTFLoader, FBXLoader (más fflate y NURBS) y SkeletonUtils.
  - Todavía no están en `index.html`: hay que agregar los `<script>` cuando se usen.
- **Convertir FBX de Mixamo a GLB:** `tools-diseno/recursos-juegos/conv.html` + `conv.js`, con puppeteer y Chrome headless.
  - Allí hay que ajustar las rutas de la torre.
  - Las animaciones de Mixamo se pueden sacar «without skin» y reutilizar en un solo esqueleto.
- **Progreso:** logros «Me gané el camuro» y «Finca de camuros» y la misión `bolo-camuro`, que escuchan el evento `bolo.camuro` en `js/progreso.js`.
- **Camuro low-poly de referencia:** `tools-diseno/recursos-juegos/glb/camuro.glb`. Es muy simple; la idea es uno realista.
- **Trabajo de 2 agentes Fable que se cortó a mitad** (ver «Estado de los agentes» abajo):
  - tejo y bolo: texturas, camuro en `js/camuro3d.js` si alcanzó;
  - billar, rana y bolirana.

## Reglas del proyecto
- **Quién hace qué:** Fable (modelo `fable`) hace solo la animación y el 3D; Opus hace el resto (reglas, interfaz, sonidos, integración, firma).
- Español de Colombia. **El mundo o globo no aparece.** Diseños originales: nada de marcas, escudos, uniformes ni personas reales.
- Vertical 9:16. Todas las animaciones van por `update(dt)`.
- Nada de llaves ni contraseñas en el repo.
- Commits con la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Licencias:**
  - Mixamo está bien dentro de la app, pero no se pueden subir los FBX sueltos a un repo público. Solo los GLB ya integrados en la app.
  - Todo lo demás debe ser CC0.

## Compilar y firmar
- JDK 17. El script es `tools-diseno/firmar-todas.sh OrbeJuegos` y deja el resultado en `dist/aab/`.
- La llave **no** está en GitHub. Está en el portátil, en `C:\Users\laura\orbe-firma\` (`firma.properties` + `orbe-juegos.jks`).
  - El usuario debe copiarla a la torre, en `%USERPROFILE%\orbe-firma\`, o indicar la ruta con la variable `ORBE_FIRMA`.
- Versión actual: 1.4 (versionCode 5). La siguiente es **1.5 (versionCode 6)**.

## Estado de los agentes al entregar
Se completa abajo, con los resúmenes de los agentes.

### Agente 1: tejo, bolo y camuro
- `tejo.js` y `bolo.js` quedaron **sin cambios**.
- Nuevo: `js/camuro3d.js` (`OJ.Camuro3D`). Es un carnero realista con lana fotográfica, cuernos en espiral y animaciones: respira, camina, salta, bala y celebra. Ya tiene su `<script>`, pero **todavía no se usa en el bolo**.
  - API: `c.g`, `update(dt)`, `irA(x, z, cb, trote)`, `girarA`, `mirar`, `saltar`, `balar`, `celebrar(bool)`, `dispose`.
- Hay un borrador (nunca ejecutado) de persona articulada con bailes (cumbia, salsa, brinco, champeta) y público variado en `tools-diseno/recursos-juegos/borradores/tejo-persona-bailes.js`.
- Pendiente: el camuro en el bolo (amarrado a un poste con el letrero «¡Se juega el camuro!»; al final va al ganador). También cambiar los títulos finales que dicen «cabra», el salto de calidad completo del tejo, los bailes y el público.

### Agente 2: billar, rana y bolirana
- Texturas fotográficas con respaldo, usando un ayudante propio `fotoReal(...)` en cada archivo.
- Rana y bolirana: cambio evidente (ladrillo, baldosa de barro, madera, bronce con rayones, luz de bombillo con sombras).
- Billar: madera lacada real, piso, troneras de cuero, paño con fibras. Desde arriba todavía se ve parecido.
  - Faltan contraste, sombras de contacto, bajar el reflejo blanco de la laca y oscurecer el piso.
- La física no se tocó.

### Ya arreglado en comun.js
- `OJ.foto` le pasaba `null` como onLoad, lo que causaba el error «e is not a function». Ahora pasa `undefined`.
- `OJ.liberar` ahora libera también los mapas de normales, rugosidad, ao y los demás.
- Están las 31 texturas en `www/img/tex` (31,5 MB).
