#!/bin/sh
# Une src/ en index.html (página completa para abrir con doble clic o publicar en GitHub Pages)
set -e
cd "$(dirname "$0")"
S=src
{ printf '<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="referrer" content="no-referrer">\n<meta name="theme-color" content="#1C2440">\n'
  cat $S/head.html; printf '</head>\n<body>\n'; cat $S/body.html; echo; echo '<script>'; cat $S/pre.js $S/engine.js $S/ui.js; printf '</script>\n</body>\n</html>\n'; } > index.html
echo "index.html generado"
