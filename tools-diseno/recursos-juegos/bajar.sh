# Baja (o completa) sonidos y modelos CC0 de OpenGameArt; revisa cada zip y reintenta los dañados.
cd /c/Users/laura/orbe-recursos
bien() { case "$1" in *.zip) python -c "import zipfile,sys;zipfile.ZipFile(sys.argv[1]).testzip()" "$1" 2>/dev/null;; *) [ -s "$1" ];; esac; }
bajar() { # carpeta pagina extensiones
  dir=$1; p=$2; ext=$3
  h=""; for i in 1 2 3 4 5 6; do h=$(curl -s -m 120 "https://opengameart.org/content/$p"); echo "$h" | grep -q 'field-name-field-art-licenses\|publicdomain\|licenses/' && break; sleep 10; done
  lic=$(echo "$h" | grep -o 'licenses/[a-z0-9.-]*/[0-9.]*\|publicdomain/zero/1.0' | sort -u | tr '\n' ' ')
  sed -i "/^$p: *http/d" $dir/LICENCIAS.txt 2>/dev/null; grep -q "^$p:" $dir/LICENCIAS.txt 2>/dev/null || echo "$p: $lic https://opengameart.org/content/$p" >> $dir/LICENCIAS.txt
  case "$lic" in *publicdomain/zero*) ;; *) echo "SALTADO $p ($lic)"; return;; esac
  mkdir -p "$dir/$p"
  for u in $(echo "$h" | grep -o "https://opengameart.org/sites/default/files/[^\"' <>]*\.\($ext\)" | grep -v '/styles/\|audio_preview' | sort -u); do
    f="$dir/$p/$(basename "$u" | sed 's/%20/_/g;s/%40/@/g')"
    for i in 1 2 3 4; do bien "$f" && break; rm -f "$f"; curl -s -m 3000 -o "$f" "$u" || sleep 15; done
    bien "$f" || { echo "FALLO $f"; rm -f "$f"; }
  done
  echo "ok $p $(du -sh "$dir/$p" | cut -f1)"
}
for p in lowpoly-animated-farm-animal-pack sheep animated-characters-1 animated-human-low-poly lowpoly-posed-humans stylized-nature-megakit; do bajar modelos $p 'zip\|glb\|gltf\|fbx\|blend\|png\|jpg'; done
for p in 75-cc0-breaking-falling-hit-sfx interface-sounds 35-wooden-crackshitsdestructions metal-impact-sounds punch impact applause-in-a-large-hall-or-church crowd-shoutingspeaking-ambience fireworks-with-applause-happy-people dull-explosion chunky-explosion 100-cc0-sfx 12-coin-sound-effects coin-drop 80-cc0-rpg-sfx bowling-ball-rolling swishes-sound-pack air-whoosh bell-dingschimes 85-short-music-jingles; do bajar sonidos $p 'zip\|ogg\|wav\|mp3\|flac'; done
echo FIN
