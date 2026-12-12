# Prepara los sonidos CC0 para Juegos de Colombia: recorta silencio, limita duración, normaliza y comprime a OGG mono.
import subprocess, os, json, glob
FF = r"C:/Users/laura/AppData/Local/Python/pythoncore-3.15-64/Lib/site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe"
X = "C:/Users/laura/orbe-recursos/sonidos/_x/"
OUT = "C:/Users/laura/Documents/Orbe/OrbeJuegos/app/src/main/assets/www/audio/"
c = X + "54-casino-sound-effects-cards-dice-chips/"
c = c + os.listdir(c)[0] + "/" if not os.path.exists(c + "card-place-1.ogg") else c
K = "//192.168.1.137/Herramientas/Texturas_CC0/kenney/impact-sounds/"
def k(pat): r = sorted(glob.glob(K + "**/" + pat, recursive=True)); assert r, pat; return r
def f(pat): r = sorted(glob.glob(X + pat, recursive=True)); assert r, pat; return r
# nombre: (archivos, duración máx, volumen relativo en el juego, variación de tono)
M = {
  'toque':   (f('51-ui*/**/click[123].wav'), .25, .45, .06),
  'bola':    (f('54-casino*/**/chips-collide-[1-4].ogg'), .35, 1, .1),
  'banda':   (k('impactSoft_medium_00[0-3].ogg'), .4, .8, .08),
  'taco':    (k('impactWood_light_00[0-3].ogg'), .3, .8, .06),
  'tronera': (f('50-rpg*/**/dropLeather.ogg'), .5, 1, .08),
  'greda':   (k('impactSoft_heavy_00[0-3].ogg'), .6, 1, .1),
  'tabla':   (k('impactPlank_medium_00[0-3].ogg'), .5, .9, .08),
  'metal':   (k('impactBell_heavy_00[0-3].ogg'), 1.4, .7, .05),
  'mecha':   (f('dull-explosion/*.mp3') + f('100-cc0-sfx/**/explosion.ogg'), 1.8, 1, .08),
  'punto':   (f('12-coin-sound-effects/**/coin.[1-4].ogg'), .6, .7, .04),
  'moneda':  (f('12-coin-sound-effects/**/coin.[5-8].ogg'), .6, .7, .04),
  'gana':    (f('fireworks-with-applause-happy-people/*.mp3'), 4.0, .8, 0),
  'publico': (f('crowd-shoutingspeaking-ambience/crowd_shouting.ogg'), 2.4, .7, .04),
  'aplauso': (f('applause-in-a-large-hall-or-church/*immersive.wav'), 3.5, .8, 0),
  'dado':    (f('54-casino*/**/dice-throw-[1-3].ogg'), .9, .9, .06),
  'ficha':   (f('54-casino*/**/chip-lay-[1-3].ogg'), .4, .9, .08),
  'carta':   (f('54-casino*/**/card-place-[1-4].ogg'), .4, .8, .06),
  'baraja':  (f('54-casino*/**/card-shuffle.ogg'), 1.6, .8, 0),
  'argolla': (k('impactMetal_light_00[0-3].ogg'), .8, .8, .08),
  'canica':  (k('impactGlass_light_00[0-3].ogg'), .35, .7, .1),
  'palo':    (k('impactWood_heavy_00[0-3].ogg'), .6, 1, .08),
  'pasos':   (k('footstep_grass_00[0-3].ogg'), .4, .5, .1),
}
lista = {}
for nombre, (fs, dur, vol, var) in M.items():
  arch = []
  for i, src in enumerate(fs[:4]):
    out = f"{nombre}{i + 1}.ogg"
    af = (f"silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:{dur},"
          f"afade=t=out:st={max(0, dur - min(.25, dur * .3)):.2f}:d={min(.25, dur * .3):.2f},loudnorm=I=-15:TP=-1.5:LRA=11")
    subprocess.run([FF, '-y', '-loglevel', 'error', '-i', src, '-af', af, '-ac', '1', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '3', OUT + out], check=True)
    arch.append(out)
  lista[nombre] = {'a': arch, 'vol': vol, 'var': var}
total = sum(os.path.getsize(OUT + a) for v in lista.values() for a in v['a'])
js = ("/* Sonidos grabados (CC0: Kenney, OpenGameArt). Los prepara orbe-recursos/scripts/sonidos.py. a: archivos en audio/, vol: volumen, var: variación de tono */\n"
      "OJ.SONIDOS = " + json.dumps(lista, ensure_ascii=False) + ";\n")
open("C:/Users/laura/Documents/Orbe/OrbeJuegos/app/src/main/assets/www/js/sonidos.js", 'w', encoding='utf-8').write(js)
print(len(lista), 'sonidos,', sum(len(v['a']) for v in lista.values()), 'archivos,', round(total / 1024), 'KB')
