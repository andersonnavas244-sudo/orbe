# Juegos de Colombia

Tejo, bolirana, bolo criollo, billar, parqués y dominó en 3D, contra la máquina o con amigos en el mismo celular, y sin internet.
En esta app no aparece el globo terráqueo: el nombre visible es «Juegos de Colombia».

- Paquete: `com.orbejuegos.app` · versión 1.2 (código 3) · Android 8.0 o superior · solo vertical, pantalla completa inmersiva
- APK de prueba: `dist/JuegosDeColombia-1.2.apk` (se genera con `bash tools-diseno/compilar-todas.sh OrbeJuegos`)

## Juegos

- **Tejo 3D:** cancha de greda, bocín y mechas que explotan. Mano 1, mecha 3, embocinada 6 y moñona 9.
  Cada ronda cada uno lanza 2 tejos. Partidas a 9, 15 o 27 puntos, contra la máquina (fácil, normal o difícil) o 2 jugadores.
- **Bolirana 3D (nuevo en 1.2):** la mesa de lata de la tienda con la rana, el molino que gira, dos puentes y 21 huecos.
  Rana 100 · molino 50 · puentes 30 · huecos de 5 a 40; 6 bolas por turno y +50 si entran las 6. Partidas a 500, 1.000 o 1.500.
  Se lanza **deslizando la bola hacia la rana** (la bola sigue el dedo); si el dedo hace una curva, la bola sale con **efecto**
  y se curva en el aire. Para que no se vuelva aburrida: **hueco de la suerte** (x3, cambia cada turno), **bola dorada**
  (la sexta, x2), **racha de fuego** (desde la 4.ª bola seguida que entra, x2) y **rana bailarina** (cada 3 rondas se
  mueve de lado a lado y vale 150). Los premios juntos valen como máximo x4. La rana parpadea, croa, se sacude si le
  pegas y salta con la lengua afuera cuando le embocas. Física propia: la misma simulación sirve para el tiro, la guía
  y la máquina (que prueba 32 tiros, de a 6 por cuadro para no congelar la pantalla, y escoge según su nivel).
  **Rápida en cualquier celular:** sin sombras calculadas (la bola y la rana llevan sombras suaves propias), sin la luz
  extra del destello (la rana se ilumina sola), materiales estándar en la rana y mates (luz por vértice) en paredes,
  piso, canastas y cuerpo de la mesa; los reflejos del entorno solo en la lata, la bola, el bronce y la rana; los
  brillos y chispas que no se ven no se dibujan. Ritmo ágil: la máquina piensa menos, su bola va un poco más rápido y
  **tocar la pantalla en su turno lo adelanta** (x3).
- **Bolo criollo 3D (nuevo en 1.2):** la cancha del pueblo con techo de zinc, pistas de arena con bordillos amarillos y
  rojos, matacheros, tres palos de madera en fila india, bolas de aluminio con la concavidad para el dedo, el tablero de
  clavijas y el garitero, que levanta los palos y devuelve la bola. **La fuerza decide:** con poca (menos de la mitad
  de la barra) la bola va rodando y con mucha, por el aire; no hay botones. **Por el aire** cuentan todos los palos que caigan;
  **rodando** solo los que caen de adelante hacia atrás en la ida (el rebote del matachero no vale). Cada palo vale 1;
  chico a 9, 15 o 21; en cada ronda cada uno lanza 2 bolas (postor y matador) y el ganador se lleva la cabra.
  Para que no sea siempre igual: efecto con la curva del dedo, viento que cambia en cada tiro (banderín), palo dorado
  (+1), rondas especiales (aire doble, rodada doble, arena pesada, vendaval, palos de oro), **¡chuza!** con repetición en
  cámara lenta y racha (+2 por dos chuzas seguidas), **reto del garitero** en cada ronda (el palo del medio, chuza por el
  aire, solo el primero, dos rodando, con efecto…: +1 o +2), **la gallina del garitero** que a veces cruza la pista (rodando
  le puedes pegar y la bola se desvía; por el aire pasas por encima), el público que salta con la chuza y se agarra la cabeza
  con el ¡uy! Más difícil: la guía solo muestra el comienzo del tiro y tiembla con el pulso (más en difícil); la marca de
  fuerza para llegar a los palos solo sale en fácil. Física propia: los palos caen girando sobre su base, salen despedidos
  y hasta saltan con los golpes duros, y tumban al que encuentren; la misma simulación sirve para el tiro, la guía y la máquina.
- **Billar 3D:** cuatro juegos en la misma mesa: **bola 8** y **bola 9** (pool con troneras), **carambola libre** y
  **tres bandas**. Efecto con el punto del taco, línea de ayuda, tres cámaras (mesa, arriba y taco) y El Profe como rival.
- **Parqués 3D:** de 2 a 4 jugadores (contra la máquina o varios en el mismo celular, el tablero gira hacia quien juega).
  Reglas del parqués colombiano (salen todas las fichas con pares, 3 intentos si están todas presas) o de parchís
  (sale una ficha con cada 5). Cada dado por separado, comer fuera de seguro (+20 casillas de premio), +10 al llegar al
  cielo, barreras de dos fichas (con pares hay que abrirlas), tres pares seguidos suben una ficha al cielo, cuenta exacta.
- **Dominó 3D:** doble seis. 1 contra 1 (con pozo para robar), parejas 2 contra 2 o todos contra todos (sin pozo).
  Sale el doble más alto en la primera mano y después quien ganó; dominó o tranca (gana quien sume menos);
  el ganador suma las fichas de los rivales; partidas a 50 o 100. Sin pistas: ninguna ficha se marca como jugable, cada
  quien mira las puntas y piensa su jugada (si toca una que no cabe, le avisa).
- En parqués y dominó: rivales con avatar ilustrado (emoji) y nombre, frases rápidas y emojis en globitos,
  reloj de turno (20 s en parqués y 30 s en dominó; si se acaba, la máquina juega por ti) y una ayuda corta la primera vez.

## Monedas, nivel, misiones, ruleta, logros y tienda de estilos (`www/js/progreso.js`)

- **Monedas:** 200 de bienvenida; partida ganada 40, perdida 15, entre 2 jugadores 25; misiones de 60 a 150; logros de 50 a 800;
  **premio diario** por días seguidos (20 por día, hasta 140) y **anuncio con premio** que pide el jugador (+100, hasta 8 al día).
  Reclamar una misión o el premio diario con anuncio da **x2**. Con Premium no hay anuncio: el premio se entrega igual.
- **Nivel y experiencia:** partida ganada 60 XP, perdida 25, entre 2 jugadores 40; misión cobrada 50; logro 80. Cada nivel da
  50 × nivel en monedas y un título (Novato, Aprendiz, Parcero, Bueno pa' esto, Duro, Crack, Maestro, Leyenda).
- **Ruleta de la suerte:** un giro gratis al día y hasta 3 más con video; premios de 25 a 500 monedas.
- **Misiones diarias:** 3 cada día de juegos distintos (20 posibles: mechas, moñona, ranas, molino, bolas metidas, carambolas,
  fichas comidas, cielo, ¡dominó!…). Al abrir la app el primer día se muestran solas con el premio del día.
- **Logros:** 20 insignias para siempre (Primera rana, Rey de la mecha, Taco fino, Leyenda de la tienda, Una semana seguida, Nivel 10, Suertudo…).
- **Tienda de estilos (89 diseños propios, sin escudos, marcas, uniformes ni personajes reales).** Cada estilo se compra con
  monedas **o se desbloquea viendo 5 videos** (el avance se guarda). Rarezas: común, raro (desde 600) y épico (desde 1.000).
  - Billar: 8 juegos de bolas (clásicas + **Galaxia** con la blanca de luna, **Lava** con grietas que brillan, **Neón**,
    **Oro y obsidiana**, **Cristal**, **Carnaval**, **Mármol**), 8 paños y 11 tacos (arce, carbono, dorado, neón, guayacán, hielo y 5 épicos con dibujo en todo el taco: fuego, galaxia, rayo, tricolor, diamantes).
  - Bolirana: 11 ranas (verde, **dorada**, **dardo azul**, **neón** que brilla, **arcoíris**, **lava**, **cristal**, **esmeralda**,
    **robot** cromada, **cebra**, **carnaval**), 6 bolas y 5 colores de mesa.
  - Tejo: 12 camisetas con estampados pintados por código (tricolor, cafetera, caribe, selva, silletera, ruana, neón, oro
    ancestral, pollera de cumbia, tigrillo, galaxia, arcoíris) y 5 tejos (acero, oro, cobre, hierro negro, esmeralda).
  - Bolo criollo: 5 bolas (aluminio, cobre, oro, hierro negro, roja) y 5 juegos de palos (madera, rojo y blanco, tricolor, neón, oro).
  - Parqués: fichas en laca, metálicas, neón, cristal, perla o mate. Dominó: marfil, jade, coral, hielo, oro, rosa o lila.
- Los juegos avisan con `OJ.prog.evento('bolirana.rana')` y leen el estilo con `OJ.prog.estilo('billar.bolas')`.
  Todo se guarda en el celular (`juegos.prog`), sin cuenta ni internet.
- Android: `AndroidJuegos.showRewarded()` muestra el anuncio con premio (`AdsConfig.REWARDED_ID`, hoy el ID de prueba de
  Google) y responde con `onNativeReward(true|false)`.

## Calidad

El motor común (`comun.js`) dibuja a la **resolución real de la pantalla** (hasta 3x; máximo ~6,5 millones de píxeles por
cuadro en calidad alta y ~3,2 millones en los demás). La **calidad alta** se activa en celulares con 4 GB de memoria o más
y GPU con texturas de 8K: texturas pintadas al doble de resolución (hasta 4K con 6 GB o más) y sombras el doble de finas.
Para que nunca se ponga lento: arranca en 1,75x (o menos), los efectos se preparan antes de empezar (`R.compile`), los
primeros 2 s no cuentan, y si hay cuadros lentos seguidos (0,9 s) baja la resolución de a 0,25 (de a 0,5 si va muy lento;
al final apaga las sombras); si anda fluido 20 s la vuelve a subir hasta encontrar el punto justo de cada celular (se
guarda en `juegos.pr8`). Filtrado de texturas 8x en calidad alta y 4x en las demás. `?sd=1` fuerza la calidad normal.

## Cómo está hecho

| Parte | Archivo |
|---|---|
| Menú, opciones, pausa, final, ajustes y Premium | `app/src/main/assets/www/js/app.js`, `css/juegos.css` |
| Motor común (three.js, sonido sintetizado, partículas, entrada táctil) | `www/js/comun.js`, `www/lib/three.min.js` |
| Tejo | `www/js/tejo.js` |
| Bolirana (mesa, rana, física, premios y máquina) | `www/js/bolirana.js` |
| Bolo criollo (cancha, palos, física, reglas, viento, rondas especiales) | `www/js/bolo.js` (usa las piezas del cuerpo de `tejo.js`) |
| Billar (física propia de bolas, bandas y troneras) | `www/js/billar.js` |
| Parqués: tablero y animaciones 3D / reglas, máquina e interfaz | `www/js/parques3d.js` / `www/js/parques.js` |
| Dominó: mesa y fichas 3D / reglas, máquina e interfaz | `www/js/domino3d.js` / `www/js/domino.js` |
| Avatares, globitos, frases rápidas y emojis | `www/js/charla.js` |
| Miniaturas del menú (capturas reales, 600x600) | `www/img/{tejo,billar,parques,domino}.jpg` (`play-store/capturas_juegos.js`) |
| WebView, pantalla completa y puente `AndroidJuegos` | `MainActivity.java` |
| Anuncios (intersticial entre partidas y anuncio con premio que pide el jugador, sin banner) y Premium | `AdsManager.java`, `AdsConfig.java`, `BillingManager.java`, `Prefs.java` |
| Icono (tejo dorado con la mecha explotando y bola de billar) | `tools/hacer_icono.py` |

Puente nativo `window.AndroidJuegos`: `adBreak()`, `share(texto)`, `openUrl(url)`, `buyPremium()`,
`manageSubscription()`, `isPremium()` y `vibrate(ms)`. Android llama a `onNativePremium(bool, precio)`,
`orbeToast(msg)` y, con el botón atrás, `orbeBack()` (si devuelve `true` la app no se cierra).

Para probar en el computador: abre `app/src/main/assets/www/index.html` en Chrome. Parámetros:

- `?juego=tejo&modo=ia|2j&dif=0..2&meta=N`
- `?juego=bolirana&modo=ia|2j&dif=0..2&meta=500|1000|1500` (con `&demo=1` juega la máquina sola)
- `?juego=bolo&modo=ia|2j&dif=0..2&meta=9|15|21`
- `?sd=1` fuerza la calidad normal (sin la calidad alta del motor)
- `?juego=billar&modo=bola8|bola9|libre|tres&rival=ia|2j&dif=0..2&meta=N`
- `?juego=parques&modo=ia|local|demo&n=2..4&dif=0..2&reglas=colombiano|parchis` (`demo`: solo máquinas)
- `?juego=domino&modo=1v1|parejas|todos&dif=0..2&meta=50|100` (con `&demo=1` también juega la máquina por ti)

Con `captura=1`, `OJ.avanzar(seg)` adelanta el juego sin reloj y `OJ.mudo = true` apaga el sonido.
Ganchos de prueba: tejo `OJ.juego.probar(lx, ly)`, bolirana `OJ.juego.probar(ang, vel, efecto)` (sin `vel` tira a la rana), bolo `OJ.juego.probar('aire'|'piso', ang, vel, efecto)` y `OJ.juego.buscar(modo, palos)`, billar `OJ.juego.probar(ang, fuerza, lado, alto)`,
parqués `OJ.juego.forzar = [[a, b]]`, `tirar()`, `tocarFicha(f)`, `elegir(k)`, `poner(j, f, casilla)`,
dominó `OJ.juego.tocarFicha(i)`, `tocarLado('izq'|'der')`, `robar()`, `pasar()`. Todas las esperas van por `update(dt)`.

```bash
python OrbeJuegos/tools/hacer_icono.py
node play-store/capturas_juegos.js <carpeta node_modules con puppeteer-core>
python play-store/generar_juegos.py
```

## Antes de publicar

1. **AdMob:** cambia los ID de prueba del intersticial y del anuncio con premio en `AdsConfig.java` y el de la app en `res/values/strings.xml`.
2. **Premium:** crea la suscripción `premium_mensual` (9.000 COP/mes) en Play Console.
3. **Firma y AAB:** sigue los pasos de abajo («Firmar y generar el AAB»).
4. **Ficha:** textos en `play-store/juegos/ficha.md`; política en `politicas/privacidad-orbe-juegos.md`.

## Firmar y generar el AAB para Play Store

La llave y la contraseña son tuyas y no van en el repositorio: se guardan en `C:\Users\laura\orbe-firma\`
(`orbe-juegos.jks` y `firma.properties`). `app/build.gradle` lee ese archivo; si no existe, el release se firma con la
llave de depuración (sirve para probar, no para Play Store).

1. Abre **Git Bash** en la carpeta `C:\Users\laura\Documents\Orbe`.
2. Corre:

   ```bash
   bash tools-diseno/firmar-juegos.sh
   ```

3. La primera vez, **keytool** crea la llave y te pide una contraseña (mínimo 6 caracteres, dos veces) y unos datos
   (nombre, empresa, ciudad, país `CO`); al final escribe `sí`. Luego el script te pide la misma contraseña (no se ve
   al escribirla) para guardar `firma.properties`, compila y deja en `OrbeJuegos/dist/`:
   - `JuegosDeColombia-1.2.aab`: el que se sube a Play Store.
   - `JuegosDeColombia-1.2-firmada.apk`: para instalar y probar en un celular.

   Al final muestra la huella SHA-256 del certificado.
4. **Haz copia de la llave** (`orbe-juegos.jks`) y guarda la contraseña en un lugar seguro (USB, nube privada o un
   gestor de contraseñas). Si las pierdes, no podrás publicar actualizaciones con esa llave.
5. En [Play Console](https://play.google.com/console): **Juegos de Colombia → Probar y publicar → Producción**
   (o *Prueba interna* para probar primero) → **Crear versión** → acepta la **firma de apps de Google Play** →
   **Subir** el `.aab` → notas de la versión → **Revisar versión** → **Enviar a revisión**.

Las siguientes veces el script ya encuentra la llave: responde `N` cuando pregunte si reescribe `firma.properties`.
En cada actualización sube `versionCode` y `versionName` en `app/build.gradle` antes de correrlo.
En algunas versiones viejas de Git Bash, keytool muestra la contraseña mientras la escribes: no se guarda en ningún
lado, pero asegúrate de que nadie esté mirando y al terminar limpia la pantalla con `clear`.

## Créditos

Gráficos 3D con three.js (licencia MIT). Texturas, sonidos e icono hechos por código para la app.
Fuentes Baloo 2 y Nunito (SIL Open Font License).
