#!/bin/sh
# Builds vendor/three.r187.min.js: three.js r187 (MIT) and GLTFLoader as one minified ES module.
# Needs: npm i three@0.187.0 esbuild  (in a scratch dir, run this script from there)
set -e
R=$(cd "$(dirname "$0")/.." && pwd)
NODE_PATH="$PWD/node_modules" npx esbuild "$R/tools/three.entry.js" --bundle --format=esm --minify --legal-comments=none \
  --banner:js="/* three.js r187 + GLTFLoader, MIT License, Copyright 2010-2026 three.js authors */" \
  --outfile="$R/vendor/three.r187.min.js"
