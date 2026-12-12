# Copia las texturas de Poly Haven al juego (www/img/tex/<id>_diff|nor|rough|ao.jpg), recomprimidas.
import glob, os, re
from PIL import Image
SRC = 'C:/Users/laura/orbe-recursos/texturas/'; OUT = 'C:/Users/laura/Documents/Orbe/OrbeJuegos/app/src/main/assets/www/img/tex/'
os.makedirs(OUT, exist_ok=True); n = 0
for p in glob.glob(SRC + '*/*.jpg'):
  m = re.match(r'(.+)_(diff|nor|rough|ao)_(\dk)\.jpg$', os.path.basename(p))
  if not m: continue
  ide, k, res = m.groups(); out = OUT + f'{ide}_{k}.jpg'
  # si hay 2k y 1k del mismo mapa, gana el más grande
  if os.path.exists(out) and Image.open(out).width >= Image.open(p).width: continue
  im = Image.open(p).convert('RGB' if k in ('diff', 'nor') else 'L')
  im.save(out, quality=92 if k == 'nor' else 86, optimize=True); n += 1
tot = sum(os.path.getsize(OUT + f) for f in os.listdir(OUT))
print(n, 'copiadas;', len(os.listdir(OUT)), 'archivos en img/tex,', round(tot / 1e6, 1), 'MB')
print(sorted({f.rsplit('_', 1)[0] for f in os.listdir(OUT)}))
