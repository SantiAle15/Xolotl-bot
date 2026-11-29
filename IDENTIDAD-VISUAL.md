# Identidad visual · Urban Pet / GEBE-BOT

> Estética: graffiti urbano · Splatoon · Y2K.
> Este documento describe **lo que ya existe** en `css/styles.css` (sobre todo el bloque
> «REDISEÑO · SPLATOON / URBANO CAÓTICO», línea ~2982 en adelante) y fija **un único valor**
> donde hoy hay varios. Cuando dice «hoy», se refiere al CSS actual; cuando dice «queda»,
> es el valor que debería quedar.

---

## 1. Principios

1. **Nada está recto: todo está pegado a mano.** Los botones llevan `skewX(-7deg) rotate(-0.8deg)`,
   el modal `rotate(-0.6deg)`, las pestañas alternan entre −1.6° y +1.7°, las etiquetas −2°.
   La inclinación nunca pasa de ±2° en superficies grandes ni de −7° de skew en bloques.
2. **Tinta sólida sobre papel.** Borde negro de 3–4 px, colores planos muy saturados y una sombra
   **dura**, sin desenfoque, desplazada en diagonal (`4px 4px 0 var(--ink-black)`). Los degradados
   son la excepción (relleno de barras, chapa del locker), no la regla.
3. **Cada toque deja marca.** Cada `pointerdown` en un botón, pestaña o día suelta una mancha de
   tinta del color de su contexto (`app.js · initInkSplats`). Pulsar hunde el bloque: la sombra pasa
   de 7 px a 1 px y el botón se desplaza 3 px.
4. **Los objetos tienen peso.** Los stickers son cuerpos físicos (Matter.js en `physics.js`) que
   chocan y rebotan, y las microinteracciones usan curvas con rebote (`cubic-bezier(0.34, 1.56, 0.64, 1)`).

---

## 2. Paleta

### 2.1 Colores de marca (tinta)

| Token | Hex | Nombre | Para qué se usa hoy |
|---|---|---|---|
| `--ink-lime` | `#9bf300` | Lima | Acción principal (`.btn-primary`), **tareas**, día de hoy, foco de inputs, estado «conectado», valor de stats |
| `--ink-magenta` | `#ff2d94` | Magenta | Peligro / borrar (`.btn-danger`), día seleccionado, calendario, errores de conexión |
| `--ink-cyan` | `#00e5ff` | Cian | **Recordatorios** (pestaña, cabecera del modal, mancha) |
| `--ink-orange` | `#ff6b00` | Naranja | **Hábitos**, placa de cabecera del GEBE-BOT, barra de hambre |
| `--ink-purple` | `#7b2fff` | Morado | Pestaña GEBE-BOT, mancha de tinta |
| `--ink-black` | `#12101a` | Negro tinta | Texto, bordes, sombra dura. **Es el único negro.** |

### 2.2 Neutros y de apoyo

| Token | Hex | Nombre | Uso |
|---|---|---|---|
| `--ink-paper` | `#f4f1e8` | Papel | Fondo del modal, paneles, botones fantasma |
| `--ink-white` | `#ffffff` | Blanco | Inputs, cuerpo del sticker, celdas del calendario |
| `--ink-yellow` | `#ffd400` | Amarillo precaución | **Solo** cinta de precaución y LED «sincronizando». No es color de marca. |
| `--metal-*` | ver tokens | Chapa | Locker del GEBE-BOT (`#4a4a52 → #26252c`) |

### 2.3 Contraste (WCAG 2.x, calculado)

AA exige **4.5:1** para texto normal y **3:1** para texto grande (≥ 24 px, o ≥ 18.66 px en negrita).

| Fondo ↓ / Texto → | Tinta `#12101a` | Blanco `#fff` | Papel `#f4f1e8` |
|---|---|---|---|
| Lima `#9bf300` | **13.65 ✅ AA** | 1.38 ❌ | 1.22 ❌ |
| Magenta `#ff2d94` | **5.43 ✅ AA** | 3.47 ⚠️ solo grande | 3.07 ⚠️ solo grande |
| Cian `#00e5ff` | **12.25 ✅ AA** | 1.54 ❌ | 1.36 ❌ |
| Naranja `#ff6b00` | **6.60 ✅ AA** | 2.86 ❌ ni grande | 2.53 ❌ |
| Morado `#7b2fff` | 3.31 ⚠️ solo grande | **5.69 ✅ AA** | **5.04 ✅ AA** |
| Amarillo `#ffd400` | **13.16 ✅ AA** | 1.43 ❌ | 1.27 ❌ |
| Papel `#f4f1e8` | **16.68 ✅ AA** | — | — |
| Blanco `#ffffff` | **18.84 ✅ AA** | — | — |

Texto de color sobre fondo claro (papel/blanco): solo **morado** pasa AA (5.04 / 5.69).
Magenta sobre blanco (3.47) solo sirve para texto grande, como el sello «HECHO».

**Regla resultante, una por color:**

| Fondo | Texto que va encima |
|---|---|
| Lima, cian, naranja, amarillo | **siempre tinta** |
| Magenta | **tinta** (el blanco solo vale a partir de 24 px) |
| Morado | **blanco** |
| Papel, blanco | tinta; morado si hace falta texto de color |

### 2.4 Colores que NO deben usarse como fondo de texto normal

- ❌ **Lima, cian y amarillo con texto blanco**: nunca (1.38 / 1.54 / 1.43).
- ❌ **Naranja con texto blanco**: nunca, ni grande (2.86). **Hoy se rompe en** `.modal-header-tag.habit`
  (¡HOLA! blanco sobre naranja) y en `.gebebot-header .dash-title` («COMMAND CENTER» blanco sobre la placa naranja;
  la sombra de texto disimula, pero no cuenta para el contraste).
- ⚠️ **Magenta con texto blanco pequeño**: hoy en `.btn-danger` (0.95rem), `.cal-day.selected` y
  `.tab-calendar.active`. Cambiar a tinta.
- ⚠️ **Stickers**: `state.js` genera colores HSL aleatorios (hábitos: matiz 40–60, luminosidad 50–65 %,
  es decir amarillos) y el título va en blanco → ~1.5:1. Ver §5.1.

### 2.5 Inconsistencias de color en el CSS actual

| Qué | Hoy | Queda |
|---|---|---|
| Lima | `#9bf300` ×4, `#9bff33` ×6, `#7ae020` ×2, `#b6ff4d` ×1, `--accent-2: #9bff33` | `#9bf300` (y `#b6ff4d` solo como brillo del degradado de la barra) |
| Negro | 11 variantes: `#12101a` ×18, `#000` ×11, `#1a1a1a` ×6, `#000000` ×4, `#14131a` ×3, `#111` ×2, `#16151b` ×2, `#0a0a0e`, `#0d0d10`, `#15141a`, `#1c1b22` | `#12101a` para todo lo que es tinta. Los grises del locker pasan a `--metal-*` |
| Magenta / rosa | `#ff2d94`, `#ff6b9d` (`--accent`), `#ec4899`, `#ff5588`, `#e91e63` | `#ff2d94` |
| Amarillo | `#ffd400` ×5, `#ffcc00` ×2, `#ffcc33`, `#FFC107` | `#ffd400`, y solo para precaución |
| Rojo de error | `--danger: #ff4444`, `#ff4d4d`, `rgba(220,30,30,.85)` (sello HECHO) | `--ink-magenta`. El rojo sale de la paleta |
| Dos `:root` | Uno pastel (línea 15: `--accent #ff6b9d`, `--accent-3 #33ccff`, `--terracotta`…) y otro de tinta (línea 2987) | Solo el de tinta (§7) |
| Fondo de página | `body` y `theme-color` = `#fff5e6` (crema viejo) | `--ink-paper #f4f1e8` |
| **Color por tipo** | Tarea/hábito/recordatorio cambian de color según dónde mires: pestaña y modal = lima/naranja/cian; sticker = HSL aleatorio verde/amarillo/azul (`state.js`); flechas = Material `#4CAF50/#FFC107/#2196F3/#f44336/#FF9800` (`app.js · TAB_COLORS`); animación STOP = Material (`tasks.js`); calendario = `#9bff33/#ffcc00`; botones «+» = sombra con `rgba` Material | **Tarea = lima, hábito = naranja, recordatorio = cian, calendario = magenta, GEBE-BOT = morado.** En todas partes. |
| Títulos de mes | 12 colores Material (`#e74c3c`…`#ff5722`) | Rotar los 5 de tinta: `lima, magenta, cian, naranja, morado` (mes % 5), con texto tinta y la sombra dura detrás |

---

## 3. Tipografía

### 3.1 Familias

| Rol | Fuente | Token |
|---|---|---|
| Títulos, botones, etiquetas, pestañas | **Permanent Marker** | `--font-display` |
| Cuerpo, inputs, datos | **Inter** 400 / 600 / 700 | `--font-body` |

**Inconsistencias que hay que resolver:**

- **Permanent Marker no es lo que se ve hoy.** `--font-graffiti` es `"Reticulum3", "Permanent Marker"`,
  así que casi todos los títulos salen en **Reticulum3**. Esa fuente no trae `¡` (hay un parche con
  `.punct`) y sus letras se salen de la caja de línea (hay 6 parches de `line-height: 1.6–1.75` y
  `overflow: visible`). Queda: `--font-display: "Permanent Marker", cursive`. Si quieres conservar
  Reticulum3, que sea **solo** para una palabra suelta y gigante (el mes del calendario), con su propio
  token `--font-tag`.
- **`var(--font-display)` se usa 5 veces y nunca se define**: hoy esos títulos (barras del GEBE-BOT,
  estado de conexión) caen al respaldo `'Permanent Marker'`, mientras el resto sale en Reticulum3.
  Por eso la pantalla del GEBE-BOT mezcla dos fuentes de título.
- **Se cargan 4 familias** de Google Fonts (Inter, Press Start 2P, Permanent Marker, Fredericka the Great)
  más Reticulum3. Press Start 2P (`--font-pixel`) es del diseño viejo y solo queda en `.pixel-title`,
  `.btn-pixel`, `.cal-hour-time` y `.cal-cap-count`. Fredericka (`--font-handwritten`) solo en
  `.sticker-text`. Queda: **2 familias**. El texto del sticker pasa a Inter 600, y si se quiere el toque
  Y2K/pixel, Press Start 2P solo en números pequeños de 0.75rem (contador de tapón).

### 3.2 Escala

Hoy hay **30 tamaños distintos** de `font-size`, entre ellos 0.8 / 0.85 / 0.9 / 0.95rem (43 usos que no se
distinguen a simple vista) y tamaños ilegibles: 0.35rem (5.6 px), 0.4rem, 0.5rem.

Queda una escala de 7 pasos, con razón ≈ 1.25:

| Nombre | Token | Valor | Fuente | Interlineado | Sustituye a (hoy) |
|---|---|---|---|---|---|
| **Display** | `--text-display` | `clamp(2.25rem, 8vw, 3.5rem)` | display | 1.1 | `.cal-title` 5rem/3rem/2.5rem/2rem/1.75rem, `.tag-title` 4rem/2.5rem |
| **Título** | `--text-title` | `clamp(1.5rem, 5vw, 2rem)` | display | 1.2 | `.dash-title` 2.1rem, `.remote-title` 1.9rem, `.sticker-title` 2rem/1.5rem |
| **Subtítulo** | `--text-subtitle` | `1.25rem` (20 px) | display | 1.3 | `.section-label` 1.35rem, `.modal-header-tag` 1.4rem, 1.2rem, 1.3rem |
| **Cuerpo grande** | `--text-body-lg` | `1.125rem` (18 px) | body 600 | 1.4 | `#task-title` 1.3rem/1.1rem, `.sticker-text` 1.2rem, 1.05rem, 1.1rem |
| **Cuerpo** | `--text-body` | `1rem` (16 px) | body | 1.5 | 1rem, 0.95rem, **todos los inputs** |
| **Pequeño** | `--text-small` | `0.875rem` (14 px) | body / display | 1.4 | 0.8, 0.85, 0.9rem (35 usos) |
| **Etiqueta** | `--text-label` | `0.75rem` (12 px) | display, MAYÚSCULAS, `letter-spacing: 0.06em` | 1.3 | 0.7, 0.72, 0.65, 0.6, 0.55, 0.5, 0.4, 0.35rem |

Reglas:
- **Mínimo absoluto: 0.75rem (12 px).** Nada por debajo.
- **Inputs, selects y textareas: siempre 1rem (16 px).** Hoy el modal baja a 0.95rem y a 0.9rem en móvil:
  en iPhone eso hace que Safari amplíe la página al enfocar.
- **Espaciado de letras en mayúsculas display: `0.06em`** (hoy: 0.5px, 1px, 1.5px, 2px, 3px, 4px, 0.1em, 0.3em).

---

## 4. Espaciado

Hoy hay **más de 35 valores** distintos de padding/margin/gap (0.15, 0.2, 0.3, 0.35, 0.45, 0.55, 0.6, 0.65,
0.7, 0.85, 0.9, 0.95, 1.1, 1.4, 1.6, 1.8, 1.9, 2.2, 2.25, 2.75, 3.4rem…). Los valores más usados ya son
0.5 / 0.75 / 1 / 1.25 / 1.5 / 2rem, así que la escala sale de ahí:

Base de 4 px, 7 pasos:

| Token | Valor | Uso típico |
|---|---|---|
| `--space-1` | `0.25rem` · 4 px | Separación icono–texto, huecos entre tapones |
| `--space-2` | `0.5rem` · 8 px | Gap entre botones, padding de etiquetas pequeñas |
| `--space-3` | `0.75rem` · 12 px | Padding vertical de botones e inputs, gap en formularios |
| `--space-4` | `1rem` · 16 px | Padding horizontal de botones/inputs, **margen lateral en móvil** |
| `--space-5` | `1.5rem` · 24 px | Padding de modal y panel, separación entre secciones |
| `--space-6` | `2rem` · 32 px | Padding de tablero, aire sobre una etiqueta rotada |
| `--space-7` | `3rem` · 48 px | Respiro superior/inferior de pantalla |

Correspondencias: 0.15–0.35 → `1`; 0.4–0.6 → `2`; 0.65–0.9 → `3`; 0.95–1.25 → `4`; 1.4–1.9 → `5`;
2–2.75 → `6`; 3–3.4 → `7`.

---

## 5. Lenguaje de superficie

Base común a todas las superficies de UI: **borde tinta + sombra dura + leve giro**.

### 5.0 Sombra dura

Desplazamiento igual en X e Y, desenfoque 0, color `--ink-black`. Hoy hay desplazamientos de
1, 3, 4, 5, 7 y 10 px, y el color cambia entre `var(--ink-black)`, `#12101a`, `rgba(0,0,0,.85)`, `.6`, `.55` y `.5`.

| Token | Valor | Cuándo |
|---|---|---|
| `--shadow-press` | `1px 1px 0 var(--ink-black)` | Estado `:active` (pulsado) |
| `--shadow-sm` | `3px 3px 0 var(--ink-black)` | Etiquetas, celdas, botones en móvil, LED |
| `--shadow-md` | `5px 5px 0 var(--ink-black)` | Botones, pestaña activa, cabecera de modal |
| `--shadow-hover` | `7px 7px 0 var(--ink-black)` | `:hover` de cualquier bloque `md` |
| `--shadow-lg` | `10px 10px 0 var(--ink-black)` | Modal, paneles, locker |
| `--shadow-lift` | `0 24px 60px rgb(18 16 26 / .5)` | **Solo** se suma a `lg` en superficies que flotan sobre el fondo (modal, panel) |

Hoy los botones usan 4 px de reposo; queda en 5 px para que el salto a 7 px en hover y a 1 px al pulsar
se note igual en los dos sentidos.

Las sombras suaves (`0 8px 24px rgba(0,0,0,.2)` y parecidas: **137** `rgba(0,0,0,…)` en el archivo)
quedan prohibidas en la UI. Excepción: el **sticker**, que es papel físico (ver abajo).

### 5.1 Sticker («¡HOLA! Mi tarea es…»)

Objeto físico arrastrable. Es lo único que **no** lleva sombra dura, porque se levanta y cae con física.

- **Tamaño:** `280px` de escritorio · `240px` ≤768 · `200px` ≤600 · `165px` ≤420. Rotación de reposo
  aleatoria de −8° a +8° (`state.js`).
- **Estructura:** `.sticker-header` (fondo `--sticker-color`, padding `space-5 space-4 space-4`)
  → `.sticker-title` (`¡HOLA!`, display, `--text-title`) + `.sticker-subtitle` (body 600, `--text-small`)
  → `.sticker-body` blanco (padding `space-4`, mín. 80 px) → `.sticker-footer` (franja de 20 px del color).
- **Papel:** `::after` con brillo `radial-gradient` en `soft-light`; arrugas `::before` (6 variantes,
  pliegue = línea de luz pegada a una de sombra, `blur(0.55–0.7px)`, `overlay` al 55 %). 85 % de
  probabilidad de llevar arrugas.
- **Sombra:** reposo `0 8px 24px rgb(0 0 0/.2)`; arrastrando `0 25px 50px rgb(0 0 0/.45)`.
- **Radio:** 6 px (hoy 8 px; se iguala a `--radius-md`).
- **Completado:** opacidad .62, `saturate(.6)`, texto tachado 3 px, sello «HECHO» rotado −18°.
  El sello pasa del rojo `rgba(220,30,30)` a `--ink-magenta`.
- **Color, lo que queda:** `--sticker-color` = token del tipo (`lima / naranja / cian`), con una
  variación aleatoria de **solo ±6° de matiz y ±5 % de luminosidad** para que no sean todos idénticos.
  Título y subtítulo en **tinta**, no en blanco (ver contraste §2.3).
- **Cuándo:** solo para elementos del usuario (tareas, hábitos, recordatorios) en sus tableros.

### 5.2 Panel (papel pegado a la pared)

`.modal` y paneles de contenido.

- Fondo `--ink-paper`, borde `--border-thick` (4 px) tinta, radio `--radius-md` (6 px).
- Sombra `--shadow-lg, --shadow-lift`.
- Giro `--tilt-1` negativo (−0.6°). Hoy el modal va a −0.6°, −0.7° y −1.5° según la capa, y el panel a −0.9°.
- Padding `--space-5`; arriba `--space-6` si lleva una etiqueta rotada.
- Dos tiras de **cinta adhesiva** en las esquinas de arriba (§5.3).
- Fondo detrás del modal: `rgb(10 8 16 / .78)` + `blur(3px)`.
- **Variante locker** (solo GEBE-BOT): chapa `linear-gradient(160deg, #4a4a52, #35343c 45%, #26252c)`,
  borde 4 px (hoy 5 px), rejilla de ventilación `::before` y manija `::after`. Las etiquetas encima son
  calcas lima.
- **Cuándo:** contenido que se lee o se rellena (formulario, estado del bot, detalle del día).

### 5.3 Cinta

**a) Cinta adhesiva (masking tape)** – sujeta paneles.
- `90×30 px` (móvil `60×22`), `repeating-linear-gradient(45deg, rgb(255 255 255/.55) 0 6px, rgb(218 212 192/.55) 6px 12px)`.
  Hoy el beige se escribe de dos formas (`220,215,195` y `216,210,190`).
- Borde `1px rgb(0 0 0/.18)`, sombra `0 3px 8px rgb(0 0 0/.3)`.
- Posición `top: -14px; left/right: -22px`, giro **−27° / +27°** (hoy: −28, 26, −27, 25).
- Siempre en pares y en las esquinas superiores. Nunca sobre botones.

**b) Cinta de precaución** – estado del sistema.
- `repeating-linear-gradient(45deg, <color> 0 14px, var(--ink-black) 14px 28px)`, borde 3 px tinta,
  radio 3 px, giro −1°, `--shadow-md`.
- `<color>`: `--ink-yellow` conectando · `--ink-lime` conectado · `--ink-magenta` error.
- Texto display `--text-small`, en tinta con un halo blanco `0 0 6px #fff` (las franjas negras rompen el contraste).
- Hoy en estado error la franja usa `#1a1a1a` y el texto blanco: queda `--ink-black` y texto tinta con halo.
- **Cuándo:** solo para comunicar estado (conexión, sincronía). Nunca como adorno.

### 5.4 Manchas de pintura

**a) Mancha al tocar** (`.ink-splat`, generada por `app.js`).
- Forma: `clip-path` de estrella de 24 puntos. Tamaño aleatorio **70–140 px**, giro inicial aleatorio.
- 4–7 gotas (`.ink-drop`), círculos de 4–12 px lanzados a 30–85 px.
- Color según contexto: tarea/primario → lima, peligro/calendario → magenta, recordatorio → cian,
  hábito → naranja, GEBE-BOT → morado, resto → aleatorio entre los 5.
- Capa `--z-fx`, `pointer-events: none`. Tiempos en §6.

**b) Salpicadura fija** (`.btn-primary::before`).
- Polígono irregular de 16 puntos, `inset: -8px -12px`, mismo color al 35 %, `blur(1px)`, detrás del botón.
- **Cuándo:** solo en el botón principal de cada pantalla (uno por pantalla).

### 5.5 Bloque de tinta (botón) y etiqueta

No los pediste, pero son las piezas que más se repiten.

- **Botón:** display MAYÚSCULAS, borde 3 px tinta, radio 3 px, padding `space-3 space-5`,
  `skewX(-6deg) rotate(-0.8deg)` con el texto enderezado (`skewX(6deg)`), `--shadow-md`.
  Hover: `translate(-2px,-2px)`, `--shadow-hover`. Pulsado: `translate(3px,3px)`, `--shadow-press`.
  Primario = lima, peligro = magenta + **texto tinta**, fantasma = papel.
  Hoy hay skews de −7°, −6°, −5°, −4° y −3°: queda **−6°** en todos, también dentro del modal.
- **Etiqueta / calca** (`.pixel-tag.sm`, `.section-label` del GEBE-BOT, `.modal-header-tag`):
  bloque de color con borde 2–3 px, radio 3 px, giro −2°, `--shadow-sm`, display `--text-subtitle`
  o `--text-label`.

### 5.6 Grosores y radios

| | Hoy | Queda |
|---|---|---|
| Borde | 1, 2, 3, 4, 5 px | `--border-thin` 2 px (celdas, calcas) · `--border` 3 px (botones, inputs) · `--border-thick` 4 px (paneles) |
| Radio | 2, 3, 4, 5, 6, 8, 16 px y `--radius 8px` / `--radius-lg 16px` | `--radius-sm` 3 px · `--radius-md` 6 px · `--radius-pill` 999px |
| Giro | 25 valores distintos entre −5° y +5° | `--tilt-1` 0.6° · `--tilt-2` 1.2° · `--tilt-3` 2° (con signo + o −) |

---

## 6. Movimiento

Hoy hay 12 duraciones (0.12, 0.15, 0.2, 0.25, 0.3, 0.4, 0.45, 0.5, 0.6, 0.62, 0.7, 0.75 s) y 7 curvas,
de las cuales 3 son casi la misma con rebote: `(0.34,1.56,0.64,1)`, `(0.34,1.6,0.5,1)` y `(0.34,1.3,0.64,1)`.

### 6.1 Duraciones

| Token | Valor | Para |
|---|---|---|
| `--dur-press` | `120ms` | Pulsar / soltar, hover de botones y celdas |
| `--dur-fast` | `200ms` | Cambios de color, foco, LED, salidas pequeñas |
| `--dur-base` | `320ms` | Entrada del modal, cabecera que cambia de color |
| `--dur-slide` | `450ms` | Cambio de pestaña (las dos a la vez) |
| `--dur-fill` | `500ms` | Relleno de las barras de stats |
| `--dur-splat` | `620ms` | Mancha de tinta |
| `--dur-drop` | `750ms` | Gotas de tinta |

**Las salidas duran ~70 % de la entrada** (modal: entra en 320, sale en 220 ms).

### 6.2 Curvas

| Token | Valor | Para |
|---|---|---|
| `--ease-pop` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | **Microinteracciones y entradas con rebote**: botones, celdas, flechas, sticker nuevo, botones «+» |
| `--ease-fill` | `cubic-bezier(0.34, 1.3, 0.64, 1)` | Barras de stats (rebote más corto) |
| `--ease-out` | `cubic-bezier(0.2, 0.9, 0.3, 1)` | **Entradas sin rebote**: modal, gotas, fundidos |
| `--ease-in` | `cubic-bezier(0.5, 0, 0.75, 0)` | **Salidas**: cerrar modal, quitar elementos |
| `--ease-inout` | `cubic-bezier(0.65, 0, 0.35, 1)` | Movimiento de un sitio a otro: slide de pestañas |
| `--ease-splat` | `cubic-bezier(0.2, 1.5, 0.4, 1)` | Solo la mancha de tinta |

### 6.3 Reglas

- Animar solo `transform`, `opacity`, `filter` y `box-shadow`. **Nunca `transition: all`** (hoy hay 16).
- **No hay ni un `prefers-reduced-motion`** en el CSS. Hace falta:
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition-duration: 1ms !important; animation-duration: 1ms !important; animation-iteration-count: 1 !important; }
    .ink-splat, .ink-drop { display: none; }
  }
  ```
  y en `physics.js`, desactivar el empujón al cambiar de pestaña (`nudgeBoard`).
- Los bucles infinitos (`syncPulse`, `blink`) solo mientras dure el estado que avisan.

---

## 7. Tokens

Sustituyen a los **dos** `:root` actuales (líneas 15 y 2987) y al de las flechas (2413).

```css
:root {
  /* ── Color: tinta ── */
  --ink-lime:     #9bf300;
  --ink-magenta:  #ff2d94;
  --ink-cyan:     #00e5ff;
  --ink-orange:   #ff6b00;
  --ink-purple:   #7b2fff;
  --ink-black:    #12101a;

  /* ── Color: neutros y apoyo ── */
  --ink-paper:    #f4f1e8;
  --ink-white:    #ffffff;
  --ink-yellow:   #ffd400;            /* solo precaución */
  --ink-muted:    #5a5566;            /* texto secundario: 6.35:1 sobre papel, 7.18:1 sobre blanco */
  --metal-light:  #4a4a52;
  --metal-mid:    #35343c;
  --metal-dark:   #26252c;
  --tape:         rgb(218 212 192 / .55);
  --backdrop:     rgb(10 8 16 / .78);

  /* ── Color: texto encima de cada tinta (AA) ── */
  --on-lime:      var(--ink-black);
  --on-magenta:   var(--ink-black);
  --on-cyan:      var(--ink-black);
  --on-orange:    var(--ink-black);
  --on-purple:    var(--ink-white);
  --on-yellow:    var(--ink-black);
  --on-paper:     var(--ink-black);

  /* ── Color: semántico ── */
  --color-task:      var(--ink-lime);
  --color-habit:     var(--ink-orange);
  --color-reminder:  var(--ink-cyan);
  --color-calendar:  var(--ink-magenta);
  --color-bot:       var(--ink-purple);
  --color-primary:   var(--ink-lime);
  --color-danger:    var(--ink-magenta);
  --color-success:   var(--ink-lime);
  --color-warning:   var(--ink-yellow);
  --stat-hunger:     var(--ink-orange);
  --stat-happiness:  var(--ink-magenta);
  --stat-health:     var(--ink-lime);

  /* ── Tipografía ── */
  --font-display: "Permanent Marker", cursive;
  --font-body:    "Inter", system-ui, -apple-system, sans-serif;

  --text-display:  clamp(2.25rem, 8vw, 3.5rem);
  --text-title:    clamp(1.5rem, 5vw, 2rem);
  --text-subtitle: 1.25rem;
  --text-body-lg:  1.125rem;
  --text-body:     1rem;
  --text-small:    0.875rem;
  --text-label:    0.75rem;

  --leading-tight: 1.1;
  --leading-snug:  1.3;
  --leading-body:  1.5;
  --tracking-caps: 0.06em;

  /* ── Espaciado ── */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-5: 1.5rem;
  --space-6: 2rem;
  --space-7: 3rem;

  /* ── Bordes y radios ── */
  --border-thin:  2px solid var(--ink-black);
  --border:       3px solid var(--ink-black);
  --border-thick: 4px solid var(--ink-black);
  --radius-sm:    3px;
  --radius-md:    6px;
  --radius-pill:  999px;

  /* ── Sombras ── */
  --shadow-press: 1px 1px 0 var(--ink-black);
  --shadow-sm:    3px 3px 0 var(--ink-black);
  --shadow-md:    5px 5px 0 var(--ink-black);
  --shadow-hover: 7px 7px 0 var(--ink-black);
  --shadow-lg:    10px 10px 0 var(--ink-black);
  --shadow-lift:  0 24px 60px rgb(18 16 26 / .5);
  --shadow-sticker:      0 8px 24px rgb(0 0 0 / .2);
  --shadow-sticker-drag: 0 25px 50px rgb(0 0 0 / .45);

  /* ── Inclinación ── */
  --tilt-1: 0.6deg;
  --tilt-2: 1.2deg;
  --tilt-3: 2deg;
  --skew:   -6deg;

  /* ── Movimiento ── */
  --dur-press: 120ms;
  --dur-fast:  200ms;
  --dur-base:  320ms;
  --dur-slide: 450ms;
  --dur-fill:  500ms;
  --dur-splat: 620ms;
  --dur-drop:  750ms;

  --ease-pop:   cubic-bezier(0.34, 1.56, 0.64, 1);
  --ease-fill:  cubic-bezier(0.34, 1.3, 0.64, 1);
  --ease-out:   cubic-bezier(0.2, 0.9, 0.3, 1);
  --ease-in:    cubic-bezier(0.5, 0, 0.75, 0);
  --ease-inout: cubic-bezier(0.65, 0, 0.35, 1);
  --ease-splat: cubic-bezier(0.2, 1.5, 0.4, 1);

  /* ── Capas (hoy: 1, 2, 3, 4, 5, 10, 12, 20, 100, 600, 1000, 9999) ── */
  --z-board:   1;
  --z-sticker: 10;
  --z-drag:    50;
  --z-nav:     100;
  --z-modal:   200;
  --z-fx:      300;   /* manchas de tinta: por encima de todo, sin eventos */
}
```

Para JS (`app.js`, `tasks.js`, `state.js`, `Collage.js`), leer los colores de estos tokens en vez de
repetir hex:

```js
const ink = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
const TAB_COLORS = { tasks: ink("color-task"), habits: ink("color-habit"), reminders: ink("color-reminder"),
                     calendar: ink("color-calendar"), gebebot: ink("color-bot") };
```

---

## 8. Qué NO hacer

Cada regla sale de algo que hoy está en `css/styles.css`.

1. **No arreglar añadiendo otra capa al final con `!important`.**
   Hay **396 `!important`**. El bloque «NUEVA FUNCIONALIDAD (NO BORRAR NADA ARRIBA)» está **pegado
   dos veces** (líneas ~1893 y ~2266) y otra vez a medias (~2350); `.modal` se redefine en 5 sitios
   (1232, 3109, 3304, 3509, 3615) y `.modal-header-tag` en 4; `#btn-add-*` se resetea 3 veces entera.
   → Se edita la regla original. Un selector, una definición.

2. **No escribir un hex ni un `rgba` suelto.**
   La lima está escrita de 4 formas, el negro de 11 y hay 137 `rgba(0,0,0,…)`. `app.js` y `tasks.js`
   pintan con colores Material que no existen en la paleta.
   → Solo `var(--…)` en CSS y `ink("…")` en JS.

3. **No poner texto blanco sobre lima, cian, naranja o amarillo, ni texto blanco pequeño sobre magenta.**
   Hoy: ¡HOLA! del hábito (2.86:1), «COMMAND CENTER» sobre naranja, `.btn-danger` (3.47:1 a 15 px),
   día seleccionado, títulos de sticker sobre HSL amarillo (~1.5:1). Una sombra de texto no arregla el contraste.
   → Usar `--on-<color>`.

4. **No animar ni transicionar `transform` en un elemento cuyo `transform` escribe JS.**
   `physics.js` escribe `translate(-50%,-50%) rotate(…)` en línea a cada frame, pero
   `.sticker.clicked { animation: stickerShake }` anima `transform` con `translateY(-8px) scale(1.02)`.
   Las animaciones mandan sobre los estilos en línea, así que durante 400 ms el sticker pierde el
   `translate(-50%,-50%)` y **salta** medio ancho. Pasa lo mismo con `.btn-add` (el `transform` con
   `!important` del reset anula el hover `scale(1.12) rotate(-5deg)` del rediseño).
   → Animar un hijo (`.sticker-header`), o usar las propiedades sueltas `scale`/`rotate`/`translate`,
   que se combinan con `transform` sin pisarlo. Y nunca `transition: all` (16 usos).

5. **No bajar de 12 px el texto ni de 16 px los inputs, ni dejar CSS muerto.**
   Hoy hay texto a 0.35rem (5.6 px, contador del tapón en ≤360 px), 0.4rem y 0.5rem (valores de stats), y los
   inputs del modal bajan a 0.9rem en móvil (Safari amplía la página al enfocar). Además, más de 15
   bloques de CSS no corresponden a nada del HTML ni del JS: `.tab`, `.tab-nav`, `.item-card`, `.dash-header`,
   `.stats-panel`, `.add-form`, `.gebebot-panel`, `.stats-wrapper`, `.remote-title`, `.gebebot-stat`,
   `.stat-label`, `.stat-value`, `.cal-grid-head`, `.auth-card`, `.empty-state`, `.btn-accent`.
   Al revés, `#sticker-overlay` / `.stop-sign` sí están en el HTML y `tasks.js` los activa, pero **no
   tienen ni una línea de CSS** (la animación «STOP» no se ve), y `Collage.js` no lo importa nadie.
   → Escala de §3.2, y borrar lo que no se usa antes de añadir nada nuevo.
