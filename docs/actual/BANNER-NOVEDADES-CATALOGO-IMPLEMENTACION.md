# Banner de novedades, productos nuevos, tarjetas y contador del carrito

Fecha: 25-12-2026 · Rama `fase-2-auth` (HEAD `894f3a4e`, sin commits nuevos).

**Veredicto: APROBADO PARA REVISIÓN VISUAL.**

Aviso: hoy ningún producto real está dentro de sus 45 días de novedad.
- Por eso la vista de novedades aparece vacía y no se muestra ninguna etiqueta «Nuevo» con los datos reales.
- La etiqueta y la vista con contenido solo se han visto en pruebas simuladas.
- El reinicio del plazo al editar necesita la propuesta SQL N1, que no está aplicada (sección 4).

---

## 1. Estado inicial encontrado

- **Cabecera del catálogo.** Mostraba el título «Toda la colección» (o el nombre de la categoría) y el número de piezas. A su
  lado, a la derecha en escritorio, estaba el buscador. Debajo, las categorías.
- **Novedades.** No había ningún concepto de producto nuevo: ni etiqueta, ni sección, ni banner, ni lógica de fechas.
- **Orden del catálogo.** Los productos salían en el orden que devolvía la base de datos, sin mezcla.
- **Esquema de `public.products`.** Solo tiene `created_at` (`timestamp` sin zona, en UTC). **No hay fecha de
  modificación** ni ninguna columna que cambie al editar.
- **Datos reales.** Los 13 productos tienen `created_at` entre el 16-05-2026 y el 18-09-2026. Se comprobó en la
  instantánea S0 y en la lectura real de la tienda. Hoy ninguno tiene menos de 45 días. El más reciente es
  «Anillo Elegante Solitario1» (PROD013, 18-09-2026), con foto en el Storage del proyecto.
- **Tarjetas.** Fotografía cuadrada (`aspect-square`) en todos los tamaños.
- **Contador del carrito.** Turquesa claro `#20BFA9` con número oscuro. Con número blanco, ese turquesa solo da
  2.3:1 de contraste, lo que no es legible.

---

## 2. Archivos modificados

**Nuevos**
- `src/lib/novelty.ts`: lógica de novedades (45 días, fechas de la BD, producto más reciente, mezcla aleatoria).
- `src/app/components/shop/NoveltyBanner.tsx`: el banner.
- `src/lib/novelty.test.ts` (16 pruebas) y `src/app/pages/catalogNovelties.test.tsx` (9 pruebas).
- `supabase/propuestas/N1-productos-novedad.PROPUESTA-NO-EJECUTADA.sql` y su `REVERSION-NO-EJECUTADA.sql`.
- `supabase/propuestas/evidencias/N1-prueba-local-pglite.mjs` y su `.salida.txt`.
- `evidencias-visual-actuales/banner-novedades/`: capturas y scripts de verificación.
- Este informe.

**Modificados**
- `src/app/pages/CatalogPage.tsx`: banner, vista de novedades, etiqueta «Nuevo», mezcla aleatoria y foto 6:5 en móvil.
- `src/app/components/shop/ProductCardSkeleton.tsx`: misma proporción que la tarjeta.
- `src/app/types.ts`: `createdAt` y `noveltyStartedAt` en `Product`.
- `src/lib/products.ts`:
  - nueva columna opcional `novelty_started_at`;
  - el UPDATE del panel la envía al guardar cambios.
- `src/lib/productApi.ts`: detecta si existe `novelty_started_at`.
- `src/styles/theme.css`: token `--jm-vibrant-strong: #0f7f71`.
- `src/app/components/Header.tsx` y `src/app/components/BottomNav.tsx`: **solo la clase del contador** del carrito.
  La posición y el funcionamiento no cambian.
- `src/lib/products.test.ts`: 6 pruebas nuevas.

**Sin tocar**
- Encabezado (salvo el contador), menú hamburguesa, navegación inferior (salvo el contador) y footer.
- Ficha de producto.
- Precios y lógica USD/PEN.
- Propuestas G1 y G2: sus SHA-256 son los mismos que en `G1-CORRECCIONES-2026-12-25.md`.
- `dist/`, `.env*`, `vercel.json`.

---

## 3. Funcionalidades implementadas

### Banner de novedades
- Sustituye el título «Toda la colección» y el contador de piezas.
- Contenido:
  - «EL ARTE DE BRILLAR»;
  - «Elegancia atemporal»;
  - la descripción;
  - el botón «Explorar colección».
- Foto real del producto activo más reciente, es decir, el de inicio de novedad más reciente. Con fechas iguales,
  gana el último SKU.
- La foto abre la ficha del producto.
- Si no hubiera fotos ni fechas, muestra un icono neutro, sin inventar nada.
- Estilo: degradado morado `jm-mesh` de la identidad aprobada, botón blanco y acento turquesa en el texto pequeño.
- Alto medido:

  | Ancho | Alto del banner |
  |---|---|
  | 360 px | 167 px |
  | 390 px | 151 px |
  | 768 px | 181 px |
  | 1024–1440 px | 184 px |

- **Móvil y tableta (< 1024 px):** banner → buscador → categorías → productos.
- **Laptop y escritorio (≥ 1024 px):** banner a la izquierda y buscador a la derecha en la misma fila → categorías →
  productos.
- Accesibilidad: el título de la página se mantiene como `h1` para lectores de pantalla, y el número de piezas se
  anuncia con `aria-live`.

### Productos nuevos
- **Regla.** Un producto es nuevo durante 45 días exactos (45 × 24 h) desde el inicio de su periodo de novedad:
  - con N1 aplicada, `novelty_started_at`;
  - si no, `created_at`.
- **Vencimiento.** Se calcula en cada carga del catálogo, sin acción manual.
- **Etiqueta «Nuevo».** Turquesa `#0F7F71` con texto blanco, en la esquina superior izquierda de la tarjeta.
- **Vista de novedades** (`/catalogo?vista=novedades`), abierta con «Explorar colección»:
  - quita los filtros previos y muestra todas las novedades vigentes, de la más reciente a la más antigua;
  - los filtros y el buscador existentes siguen funcionando dentro de ella;
  - «Ver toda la colección» vuelve al catálogo completo;
  - sin novedades, lo dice y ofrece volver.
- **Catálogo principal.** Mezcla al azar productos nuevos y normales en cada carga (algoritmo Fisher–Yates).
- **Reinicio al modificar.** Si N1 está aplicada, al guardar cambios desde el panel se envía `novelty_started_at` y la
  BD lo fija con su propia hora (`now()`).
  - Activar o desactivar un producto no reinicia el plazo.
  - Crear un producto nunca envía la fecha: la pone la BD.

### Tarjetas en móvil
- Foto 6:5, ligeramente horizontal, por debajo de 768 px. Desde 768 px sigue cuadrada, como en el diseño aprobado.
- Sin deformación: se usa `object-cover`.
- Revisé las 13 fotos reales a 360, 390 y 430 px, incluidas las verticales (proporción 0.67). Ninguna joya queda cortada.
- Probé primero 5:4 y descarté esa proporción porque recortaba más las fotos verticales.

### Contador del carrito
- Círculo `#0F7F71` (verde turquesa) con número blanco en negrita: contraste 4.9:1, nivel AA.
- Medidas: 18 px en el encabezado y 17 px en la barra inferior, con borde blanco.
- Misma posición y mismo comportamiento.

---

## 4. Persistencia de fechas

**Problema.** Para reiniciar el plazo al modificar un producto hace falta guardar cuándo se modificó, y `products` no
tiene esa columna.

**Por qué no un `updated_at` genérico.** Cambiaría con cualquier actualización. Así, cada pedido que descuenta stock
(create_order, G2) y cada activación volvería a marcar el producto como «Nuevo».

**Decisión: columna dedicada `novelty_started_at`** (propuesta **N1**). Funciona así:
- La pone siempre el servidor: un trigger la fija con `now()`. Nunca se usa la hora del navegador; el valor que envía
  el panel solo señala el reinicio y el trigger lo sustituye.
- Al aplicarla, se carga con `created_at`, así que ningún producto cambia de estado.
- No se guarda nada en el navegador.

**Mientras N1 no se aplique:**
- La tienda usa `created_at`.
- La etiqueta, la vista de novedades, el vencimiento y el banner funcionan.
- **El reinicio al modificar todavía no tiene efecto**: el panel no envía la columna porque detecta que no existe.

**Cálculo del plazo.** La fecha de inicio sale de la BD. El «ahora» de la comparación es el reloj del dispositivo, al
cargar la página. Un dispositivo con la hora muy desajustada podría ver la etiqueta unas horas antes o después.
Solo afecta a la etiqueta: no hay precios ni compras implicados.

---

## 5. Propuestas SQL (no ejecutadas)

`supabase/propuestas/N1-productos-novedad.PROPUESTA-NO-EJECUTADA.sql`
- Añade `novelty_started_at timestamptz not null default now()` y la carga con `created_at` en UTC.
- Trigger `private.products_novelty_touch`:
  - al crear, `now()`;
  - en un UPDATE que envía la columna, `now()`;
  - en cualquier otro UPDATE, no la toca.
- Se aborta si ya está aplicada. Comprueba que las 13 fechas coinciden con `created_at`.
- No cambia los privilegios de `products`. Revoca EXECUTE de la función a todos los roles.
- Avisa si `authenticated` no puede escribir la columna. Esto pasaría con los privilegios por columna de S6: si se
  aplica S6, su lista debe incluir `novelty_started_at`.

`…REVERSION-NO-EJECUTADA.sql`
- Copia todas las fechas a `private.n1_archivo_novedad` antes de quitar la columna; esa tabla no se borra.
- Se detiene si falta alguna fecha por archivar.

SHA-256 (copia de trabajo, CRLF):
```
a231bdcb4a9b2fd37bc00bb305668dd63bfacf45b238d024b4a1d97d3b6d5be4  N1-productos-novedad.PROPUESTA-NO-EJECUTADA.sql
01c1ce09fdfc888293c6c8e7d0d29f3e67d1483048168041aa50a9246994690f  N1-productos-novedad.REVERSION-NO-EJECUTADA.sql
```

**Prueba local en PGlite:** 12/12 (`evidencias/N1-prueba-local-pglite.salida.txt`). Comprueba:
- carga inicial en los 13 productos reales, sin cambios en otras columnas;
- reinicio con la hora del servidor aunque el cliente envíe otra fecha;
- descontar stock o activar no reinicia el plazo;
- creación;
- privilegios;
- idempotencia;
- convivencia con G1;
- reversión con archivo.

PGlite no es Supabase (mismas limitaciones que se describen en `G1-CORRECCIONES-2026-12-25.md`). Habría que probarla
en staging antes de aplicarla.

---

## 6. Pruebas ejecutadas y resultados reales (25-12-2026)

### Automáticas

| Prueba | Resultado |
|---|---|
| `npx vitest run` (todas) | **15 archivos, 296/296** (antes 265; +31 nuevas) |
| `novelty.test.ts` | 16/16 (ver detalle abajo) |
| `catalogNovelties.test.tsx` (backend simulado, reloj fijado) | 9/9 (ver detalle abajo) |
| `products.test.ts` (reinicio en el payload del panel) | 6 nuevas (ver detalle abajo) |
| TypeScript estricto (`src` + `api` + `vite.config.ts`) | Sin errores |
| `vite build` (al scratchpad) | Correcto; `git status --short dist` vacío |
| N1 en PGlite | 12/12 |

Qué cubren las pruebas nuevas:

- **`novelty.test.ts`:**
  - vence exactamente a los 45 días;
  - fechas en UTC;
  - reinicio por `novelty_started_at`;
  - producto más reciente para el banner;
  - orden de la sección;
  - mezcla (permutación sin pérdidas);
  - 13 productos reales: hoy ninguno es nuevo y el banner muestra PROD013.
- **`catalogNovelties.test.tsx`:**
  - textos y foto del banner;
  - etiqueta solo en productos vigentes;
  - vencimiento a los 45 días;
  - navegación de «Explorar colección» y vuelta al catálogo;
  - la vista limpia los filtros previos;
  - filtros y buscador dentro de la vista;
  - estado vacío;
  - mezcla aleatoria;
  - sin datos, no se inventa nada.
- **`products.test.ts`:**
  - se envía al guardar cambios, no al activar o desactivar;
  - nunca sin N1 ni al crear.

### En navegador

Build local en la vista previa, con **datos reales de Supabase en solo lectura**: la misma consulta pública que hace
la tienda.

| Verificación | 360 | 390 | 430 | 768 | 1024 | 1280 | 1440 |
|---|---|---|---|---|---|---|---|
| Desbordamiento horizontal | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Buscador | debajo | debajo | debajo | debajo | derecha | derecha | derecha |
| Proporción de la foto | 1.20 | 1.20 | 1.20 | 1.00 | 1.00 | 1.00 | 1.00 |
| Tarjetas / fotos cargadas | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 |

En los 7 anchos el banner muestra la foto real de «Anillo Elegante Solitario1», cargada correctamente.

Comportamiento observado:
- **«Explorar colección»** (390 y 1440): lleva a `#/catalogo?vista=novedades` con la página arriba. Muestra
  «Aún no hay novedades» porque no hay productos reales vigentes, con un solo botón para volver. «Ver toda la
  colección» devuelve las 13 piezas.
- **Mezcla:** dos cargas seguidas dan órdenes distintos con los mismos 13 productos.
- **Filtros:** «Collares» deja 3 piezas, y «Collares» + «anillo» en el buscador, 0. Funcionan igual que antes.
- **Contador:** tras añadir 2 productos muestra «2» en el encabezado y en la barra inferior, con fondo
  `rgb(15,127,113)` y número blanco.
- **Consola:** un 404 que ya existía antes (falta `favicon`) y un `ERR_ABORTED` de `/api/exchange-rate` al recargar a
  propósito durante la prueba. No hay errores nuevos.

**Simulación de control visual.** Se hizo solo dentro del navegador de pruebas y está rotulada como tal:
- Se interceptó la respuesta real de Supabase y se cambió únicamente `novelty_started_at` de dos productos reales:
  «Pulsera Baby Premium» a hace 2 días y «Collar Perlas Clásico» a hace 10.
- No se escribió nada en la base de datos ni se creó ningún producto.
- Resultado:
  - etiqueta «Nuevo» solo en esos dos;
  - el banner pasó a la foto de «Pulsera Baby Premium»;
  - la vista de novedades listó ambos, del más reciente al más antiguo, sin desbordamiento, a 390 y 1440 px.

**No verificado en un entorno real:** el reinicio del plazo al editar desde el panel. Necesita N1 aplicada y una
sesión de administrador. Solo está probado con PGlite y con pruebas unitarias del payload.

---

## 7. Capturas (`evidencias-visual-actuales/banner-novedades/`)

**Con datos reales**
- Catálogo: `catalogo-360.png`, `catalogo-390.png`, `catalogo-430.png`, `catalogo-768.png`, `catalogo-1024.png`,
  `catalogo-1440.png`.
- Vista de novedades vacía: `novedades-390.png`, `novedades-1440.png`.
- Contador: `carrito-contador-encabezado-390.png`, `carrito-contador-encabezado-1440.png`,
  `carrito-contador-navegacion-390.png`.

**Simulación visual** (rotulada)
- `SIMULACION-QA-etiqueta-nuevo-390.png`, `SIMULACION-QA-etiqueta-nuevo-1440.png`.
- `SIMULACION-QA-novedades-390.png`, `SIMULACION-QA-novedades-1440.png`.

Scripts usados: `qa-banner.mjs`, `qa-banner2.mjs`.

---

## 8. Problemas encontrados y pendientes

1. **Novedades vacías hoy.** Ningún producto real tiene menos de 45 días. El botón del banner lleva a una vista vacía
   hasta que se cree o modifique un producto. No se inventaron novedades.
2. **El reinicio al modificar necesita N1.** Hay que revisar, probar en staging y aplicar la propuesta. Sin ella, el
   plazo cuenta desde la creación.
3. **S6 (E2.3).** Si pasa `products` a privilegios por columna, debe incluir `novelty_started_at`. Lo mismo vale para
   `price_usd`, como ya indicaba el informe de G1.
4. **Reloj del dispositivo.** La comparación usa la hora local del dispositivo (sección 4). El impacto es solo visual.
5. **Mezcla en cada carga.** El orden del catálogo cambia en cada carga y cada vez que cambian los parámetros de la
   URL. Es lo pedido, pero el cliente no reencontrará un producto en la misma posición.
6. **Corregido durante la verificación.**
   - El banner medía 189 px de alto en móvil y el título ocupaba dos líneas: ahora mide 151 px y el título cabe en
     una línea.
   - El botón «Ver toda la colección» salía dos veces en la vista vacía.
   - Se descartó la proporción 5:4 porque recortaba más las fotos verticales.
7. **Anterior a esta tarea:** sigue faltando el `favicon` (404).

---

## 9. Confirmación

- No se ejecutó SQL en Supabase ni se modificaron datos, tablas, políticas ni Storage. N1 queda solo como propuesta.
- La única conexión a Supabase fue la lectura pública del catálogo que hace la propia tienda en la vista previa local.
- No se cambiaron variables de entorno ni se desplegó en Vercel.
- Sin commits, push ni merges. Rama `fase-2-auth`, HEAD `894f3a4e`.
- `dist/` sin cambios: el build se generó en el scratchpad.
- No se eliminaron productos, usuarios, pedidos ni datos de demostración.
