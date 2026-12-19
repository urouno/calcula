# Calcula

Calculadora multifuncional minimalista para el teléfono. Es una sola calculadora que adapta su teclado al tipo de operación: básica, tiempo, unidades, IVA, porcentajes, fechas, monedas y científica.

Es una app web (PWA). Funciona sin conexión, guarda el historial en el dispositivo y se instala en la pantalla de inicio desde Safari.

## Instalar en iPhone

1. Abre el link de GitHub Pages en **Safari**.
2. Toca **Compartir** → **Agregar a pantalla de inicio**.
3. Ábrela desde el icono: se ve a pantalla completa, como una app.

En iOS 26 la app instalada termina una barra de estado antes del borde inferior (error de WebKit): esa franja no se puede usar. Calcula lo detecta y ajusta el teclado al espacio visible, sin reservar otra vez el del indicador de inicio.

## Modos

| Modo | Qué hace |
|---|---|
| Básica | Suma, resta, multiplicación, división, %, ±, decimales, borrado individual y completo, operaciones encadenadas, repetir con `=` |
| Tiempo | Opera con duraciones (d, h, min, s), normaliza el resultado y lo muestra como `2 h 30 min`, `02:30:00`, minutos, segundos, horas o días |
| Unidades | Longitud, superficie, volumen, masa, temperatura, velocidad, tiempo, presión, energía, almacenamiento y combustible |
| IVA | Agregar IVA, desglosar un precio con IVA incluido y calcular solo el IVA. Tasa inicial 16 %, editable |
| Porcentajes | % de una cantidad, aumento, descuento, qué % representa, variación, precio antes del descuento, margen sobre la venta y ganancia sobre el costo |
| Fechas | Diferencia entre fechas (días naturales, hábiles, semanas) y sumar o restar días, días hábiles, semanas, meses o años. Festivos configurables |
| Monedas | Tipos de cambio de ExchangeRate-API (respaldo: Banco Central Europeo vía Frankfurter). Sin conexión usa el último tipo guardado e indica su antigüedad. Tipo manual por par de monedas |
| Científica | Paréntesis, potencias, raíces, logaritmos, trigonometría (grados o radianes), factorial, π, e, notación científica. También aparece en horizontal desde la básica |

## Gestos y atajos

- Desliza el resultado hacia un lado para borrar el último dígito.
- Mantén presionado el resultado para **Copiar** o **Pegar**.
- Teclado físico: números, `+ - * /`, `Enter`, `Backspace`, `Esc`, `%`, `( ) ^ !` en científica, `d h m s` en tiempo, `Tab` para cambiar de campo, `Alt+1…8` para cambiar de modo.

## Sistema de diseño

| Token | Oscuro | Claro | Uso |
|---|---|---|---|
| `--bg` | `#000000` | `#FFFFFF` | Fondo |
| `--num` | `#29292B` | `#EDEDEF` | Botones numéricos |
| `--fn` | `#5C5C5E` | `#D3D3D7` | Funciones secundarias |
| `--op` | `#FF9F0A` | `#FF9F0A` | Operadores y acentos |
| `--ink` | `#FFFFFF` | `#000000` | Texto principal |
| `--mute` | `#8E8E93` | `#86868B` | Información secundaria |

- Tipografía: la del sistema (San Francisco en Apple). Resultado en peso 300, que se reduce solo para que no se desborde.
- Componentes: tecla circular (`.k`), tecla científica (`.sk`), fila de campo (`.frow`), fila de conversión (`.crow`), control segmentado (`.seg`), chip (`.chip`), hoja inferior (`.sheet`), aviso (`#toast`).
- Espaciado: margen lateral común de 16 px (`--side`) para teclado, controles y barra superior; el texto de la pantalla va 6 px más adentro para alinearse ópticamente con las teclas redondas. Abajo, el margen del teclado no se suma a la zona del indicador de inicio.
- Retícula del teclado: 4 columnas fijas que ocupan todo el ancho. Las teclas nunca bajan de 44 px de alto (tamaño táctil mínimo de iOS), salvo en pantallas de 4" (39 px). La altura de las teclas se calcula según la pantalla y el modo: si falta espacio vertical se achatan (cápsulas) y las filas se juntan, y si aun así el contenido no cabe se reducen las cifras grandes. La pantalla nunca hace scroll; solo el historial.

## Archivos

- `index.html`: estructura
- `style.css`: sistema de diseño y estilos
- `app.js`: motor de cálculo, modos, historial e interacción
- `sw.js`: funcionamiento sin conexión
- `manifest.webmanifest` e `icons/`: instalación como app
- `tests/`: pruebas automáticas (no forman parte de la app)

## Pruebas

Requieren Node y Playwright con Chromium. En la carpeta del proyecto:

```bash
python3 -m http.server 8765
```

```bash
node tests/stress.cjs && node tests/flows.cjs && node tests/robust.cjs
```

- `stress.cjs`: operaciones de todos los modos con resultados conocidos, comprobación exacta de lo que se ve, 1 500 operaciones aleatorias comparadas con una evaluación independiente y 20 000 pulsaciones aleatorias buscando errores, en formato de México y de España.
- `flows.cjs`: historial, recarga, pegar, IVA, porcentajes, fechas y monedas.
- `robust.cjs`: la app debe abrir aunque los datos guardados estén dañados.
