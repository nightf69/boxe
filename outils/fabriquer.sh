#!/bin/bash
# Refabrique les combattants et leurs textures. TENUES="player_kick rival_kick" pour n'en refaire que deux.
#   MH_DATA    dossier « makehuman/data » du dépôt makehuman
#   MPFB_TEX   dossier « data/textures » du dépôt mpfb2
#   OUT        dossier de travail
# Il faut Python avec numpy, pillow et bpy 5.3, et gltf-transform (npm) dans le PATH.
set -e
ICI=$(cd "$(dirname "$0")" && pwd); MODELES="$ICI/../modeles"; export MH_DATA MPFB_TEX OUT RES=${RES:-2048} TH=${TH:-2} SPP=${SPP:-3}
mkdir -p "$OUT/tex"
for n in ${TENUES:-player rival player_kick rival_kick}; do
  python "$ICI/build.py" $n; python "$ICI/export.py" $n
  gltf-transform meshopt "$OUT/${n}_raw.glb" "$MODELES/$n.glb" --level medium; cp "$OUT/$n.json" "$MODELES/"
  python -c "from PIL import Image; Image.open('$OUT/${n}_oeil.png').save('$MODELES/${n}_oeil.webp', quality=92)"
  for m in corps tenue; do for c in col orm nor; do python "$ICI/bake.py" $n $m $c; done; done
done
cp "$OUT"/tex/*.webp "$MODELES/"
