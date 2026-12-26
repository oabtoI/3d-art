#!/bin/sh
# Copies the latest version of each 3D scene into the gallery. Run it after changing a scene.
set -e
cd "$(dirname "$0")/.."
for scene in eyes big-eye lightbulb; do
  mkdir -p "gallery/scenes/$scene/js"
  rsync -a --delete "$scene/js/" "gallery/scenes/$scene/js/"
  rsync -a --exclude js --exclude '*.mjs' --exclude .DS_Store "$scene/" "gallery/scenes/$scene/"
  # no control bar in the gallery, and a sharpness that keeps things smooth
  sed 's#</head>#<link rel="stylesheet" href="../scene.css"><script src="../pace.js"></script></head>#' "$scene/index.html" > "gallery/scenes/$scene/index.html"
done
# the watcher's shadows are the slowest part of its picture: refresh them every other picture instead of every one
main=gallery/scenes/big-eye/js/main.js
sed -i.old 's#^  clock.value = time;#  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = (tick.n = (tick.n || 0) + 1) % 2 === 1;\
&#' "$main" && rm "$main.old"
grep -q 'tick.n' "$main" || echo "big-eye: main.js has changed, so its shadows are redrawn every picture again"
# save the slow shapes of the eyes scene, so visitors don't wait for them
work=$(mktemp -d)
cp -R eyes/js "$work/js"
echo '{"type":"module"}' > "$work/package.json"
(cd "$work" && npm install --silent --no-audit --no-fund three@0.172.0)
node gallery/save-shapes.mjs "$work" gallery/scenes/eyes/shapes.bin
rm -rf "$work"
