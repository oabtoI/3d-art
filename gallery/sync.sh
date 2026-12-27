#!/bin/sh
# Copies the latest version of each 3D scene into the gallery, in a form that loads quickly. Run it after changing a scene.
# It needs Node, and Google Chrome for the last step.
set -e
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
echo '{"type":"module"}' > "$work/package.json"
(cd "$work" && npm install --silent --no-audit --no-fund three@0.172.0 esbuild@0.25.0 puppeteer-core@24)
for scene in eyes big-eye lightbulb; do
  mkdir -p "$work/$scene" "gallery/scenes/$scene"
  cp -R "$scene/js" "$scene/index.html" "$work/$scene/"
done
cp gallery/save-shapes.mjs gallery/speed-up.mjs gallery/save-programs.mjs "$work/"
# save the slow shapes of the eyes scene, so visitors don't wait for them
node "$work/save-shapes.mjs" "$work/eyes" "$work/shapes.bin"
# quicker steps, one packed file per scene
node "$work/speed-up.mjs" "$work" gallery/scenes
# note down the graphics programs each scene uses, so the gallery can prepare them before anyone clicks
node "$work/save-programs.mjs" gallery
