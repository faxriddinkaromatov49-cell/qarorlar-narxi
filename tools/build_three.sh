#!/bin/sh
# Builds vendor/three.r187.min.js: three.js r187 (MIT), GLTFLoader and the meshopt decoder (MIT) as one minified ES module.
# Needs: npm i three@0.187.0 esbuild  (in a scratch dir, run this script from there)
set -e
R=$(cd "$(dirname "$0")/.." && pwd)
NODE_PATH="$PWD/node_modules" npx esbuild "$R/tools/three.entry.js" --bundle --format=esm --minify --legal-comments=none \
  --banner:js="/* three.js r187 + GLTFLoader, MIT License, Copyright 2010-2026 three.js authors; meshoptimizer decoder, MIT License, Copyright 2016-2026 Arseny Kapoulkine */" \
  --outfile="$R/vendor/three.r187.min.js"
