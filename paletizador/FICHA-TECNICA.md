# Ficha técnica · Paletizador Estacional

Calculadora web para celular que en segundos dice cuántas unidades caben por parihuela, cómo armarlas y si el armado cumple con el rack, el peso y la manipulación segura. No requiere instalación ni guarda datos.

| Dato | Valor |
| --- | --- |
| Usuario | Auxiliares de slotting, almacén y picking; jefaturas para revisar |
| Entrada | Alto, ancho, largo, peso, cantidad y, si aplica, bultos del juego |
| Salida | Und por parihuela, armado en 3D, parihuelas y huecos, alertas y reporte |
| Acceso | Navegador del celular o la PC: https://aldoyzx.github.io/rack-operacion/paletizador/ |
| Estado | Prototipo funcional para demostración (piloto) |

## Problema que atiende
- El armado depende del criterio de cada persona: cajas aplastadas, parihuelas rotas y bultos muy pesados para un solo auxiliar en picking.
- Mercadería suelta de contenedor, un SKU por parihuela (220×120 y 120×100), rack 238 × 120–125 × 130 cm **sin travesaños**.
- Productos no transportables por faja de 77 kg a más de 120 kg, movidos por 2 a 4 estibadores.

## Funciones principales
| Función | Qué hace |
| --- | --- |
| 4 tipos de armado | Máxima, Estándar (Ti×Hi), Parejo (tope plano) y Seguro (80 % del peso) |
| Posiciones permitidas | Respeta si la caja puede ir echada o parada |
| Productos con complementos | Arma juegos de varios bultos, lo pesado abajo |
| Vista 3D | Armado capa por capa; lo que sobresale en rojo |
| Editor manual | Suma o quita capas, columnas y filas; botón para volver |
| Control de rack | Alto 130, fondo 120–125, frente 238 cm y 800 kg brutos sin travesaños |
| Personas por bulto | Personas necesarias y si el picking lo hace un solo auxiliar |
| Validación | Veredicto rápido y alertas con su norma de respaldo |
| Ficha y reporte | Ficha corta para WhatsApp, reporte completo o archivo para Excel |

## Beneficios esperados
| Problema | Cómo ayuda | Indicador del piloto |
| --- | --- | --- |
| Parihuelas rotas | Máx. 800 kg brutos en rack sin travesaños, alerta desde 90 % | Parihuelas rotas/mes |
| Cajas aplastadas | Capas completas o tope parejo; límite de cajas encima si es frágil | Cajas dañadas/mes |
| Picking lento por peso | Avisa qué bultos necesitan 2–4 personas o equipo | Tiempo de picking de pesados |
| Espacio en rack | Compara armados y parihuelas; aprovechamiento del volumen | Parihuelas y huecos por SKU |
| Seguridad | 25 kg por persona (R.M. 375-2008-TR) | Bultos a mano sobre la referencia |
| Visibilidad | Ficha y reporte de cada caso real | Casos documentados |

No reemplaza ningún sistema actual: complementa al WMS y puede ser la base de un proyecto mayor.

## Normas y estándares de respaldo
| Norma o fuente | Uso | Valor aplicado |
| --- | --- | --- |
| R.M. 375-2008-TR (Perú) | Carga manual | 25 kg general, 15 kg mayor protección, 40 kg entrenados; caras > 60×60 cm |
| ISO 8611-1/-2/-3 | Carga nominal de parihuelas por ensayo | Pedir al proveedor ≥ 1 000 kg en rack; operar hasta 800 kg brutos |
| ISO 6780 | Medidas estándar | La 220×120 no es medida ISO |
| EPAL 1 / EPAL 2 / GMA | Capacidad de referencia | 1 500 kg / 1 250 kg / 900–1 270 kg |
| Estándar interno | Rack y parihuelas | Rack 238 × 120–125 × 130 cm; Industrial 120×100 a 300 kg |

El límite de 800 kg sale de un cálculo de flexión entre vigas y coincide con la práctica: 10 clósets de 77 kg ≈ 780 kg brutos.

## Tecnología usada
| Componente | Tecnología |
| --- | --- |
| Interfaz | HTML5 + CSS3, diseño para celular desde 320 px, modo claro/oscuro |
| Lógica | JavaScript puro, sin frameworks ni servidor |
| Motor de armado | Programación dinámica tipo guillotina en milímetros, con caché |
| Vista 3D | three.js 0.128 (se carga solo al usarla) |
| Reportes | Portapapeles y CSV (punto y coma, tildes) para Excel |
| Publicación | GitHub Pages |
| Pruebas | Playwright (Chromium), celular y escritorio |
| Desarrollo | Asistido con IA (Claude) con criterios del equipo de slotting |

## Pruebas realizadas
16 combinaciones de celular (320, 360, 390, 412 px; claro y oscuro) sin errores ni desplazamiento horizontal. Casos extremos (medidas inválidas, 999 999 und, producto que no entra, 180 kg, complementos, SKU largo), editor, ficha, reporte y CSV.

## Límites y siguientes pasos
- No guarda historial: cada caso se documenta con la ficha o el reporte.
- Los 800 kg se confirman con la carga nominal ensayada del proveedor (ISO 8611).
- Pendiente: apilado en piso de línea blanca por pictograma.

1. Piloto de 4 semanas con slotting, registrando los indicadores.
2. Pedir al proveedor la carga nominal en rack ensayada.
3. Decidir su integración al flujo con el WMS.
