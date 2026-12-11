# Paletizador Estacional

Calculadora de paletizado para celular: unidades por parihuela, armado en 3D, control de rack (130 cm de alto, 120–125 cm de fondo, 800 kg sin travesaños), personas por bulto, alertas con norma de respaldo y reporte para Excel. No guarda datos.

- **Usar:** abre `index.html` con doble clic o entra a https://aldoyzx.github.io/rack-operacion/paletizador/
- **Ficha técnica:** [FICHA-TECNICA.md](FICHA-TECNICA.md)

## Estructura
```
index.html        página completa, lista para usar (generada)
src/head.html     estilos (CSS)
src/body.html     estructura de la página
src/pre.js        base: parihuelas, rack, normas de referencia y fuentes
src/engine.js     motor de armado (programación dinámica tipo guillotina) y vista 3D
src/ui.js         pantalla: resultado, validación, editor manual, ficha y reporte
build.sh          une src/ en index.html
```

## Cambiar valores o el código
1. Edita el archivo de `src/` (por ejemplo, las parihuelas en `src/pre.js`).
2. Ejecuta `sh build.sh` (Git Bash en Windows) para regenerar `index.html`.

Requisitos: ninguno para usarla; para regenerar, un intérprete `sh`.
