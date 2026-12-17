#!/bin/sh
# Builds vendor/three-lite.module.min.js (a tree-shaken subset of three.js, MIT) and 3d/sedan.glb.
# Needs: npm i three@0.187.0 esbuild @gltf-transform/cli  (in a scratch dir, run from there)
set -e
R=$(cd "$(dirname "$0")/.." && pwd)
NODE_PATH="$PWD/node_modules" npx esbuild "$R/tools/three-lite.entry.js" --bundle --format=esm --minify --legal-comments=none \
  --banner:js="/* three.js r187 subset, MIT License, Copyright 2010-2025 three.js authors */" \
  --outfile="$R/vendor/three-lite.module.min.js"
# Model: Kenney Car Kit sedan (CC0). Texture embedded, tangents dropped, vertices welded and quantized.
# gltf-transform copy sedan.glb a.glb && gltf-transform prune a.glb b.glb --keep-attributes false
# gltf-transform weld b.glb c.glb && gltf-transform quantize c.glb "$R/3d/sedan.glb"
