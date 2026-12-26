# Joyas Meliá — Rediseño responsive del panel administrativo y eliminación permanente de productos

Fecha: 2026-12-26 · Rama `fase-2-auth` (sin commits).

Restricciones cumplidas en esta tarea:
- No se ejecutó SQL en Supabase, no se desplegó y no se cambiaron variables de entorno.
- No se borró ningún producto real ni se tocó `dist/`.
- No se eliminaron datos de demostración ni se modificaron precios, la tienda pública, el banner, el catálogo ni el encabezado general.

> **La eliminación permanente NO está habilitada en producción.** Depende de SQL que todavía no se ha aplicado: B-mínima, C y la nueva propuesta F2. Mientras tanto, el botón no simula ningún éxito: el servidor responde que la función no existe y la interfaz muestra «La eliminación permanente aún no está habilitada en el servidor. No se eliminó nada» (prueba 8).

---

## 1. Auditoría (FASE 1, antes de implementar)

**Dónde viven los datos.** Cada tipo de dato tiene un origen distinto:

| Dato | Dónde vive realmente | Evidencia |
|---|---|---|
| Productos | Solo Supabase `public.products` (16 columnas). El panel no usa productos ficticios. | `productApi.fetchAdminProducts` / `fetchAdminProduct` |
| Imágenes | Bucket público `products` de Supabase Storage, más URL externas (Unsplash) y algunas `blob:` rotas antiguas. Hay imágenes compartidas entre productos. | `productImages.ts`, `isBrokenImageUrl` |
| Pedidos y líneas de venta | Las tablas `pedidos` y `pedidos_producto` existen en Supabase con **0 filas** a 22-12-2026 (dato de `RESULTADOS-D6-D12`, no reverificado). Sin privilegios para los clientes (E1). | `supabase/backup/RESULTADOS-D6-D12.md` |
| Pedidos que muestra la app | **Datos ficticios locales** (`mockOrders` en `mock-data.ts`), en `AdminOrders.tsx` y `ProfilePage.tsx`. No se persisten. | grep |
| Checkout | Llama a `rpc('create_order')`, que **no existe** en producción (G2 sin aplicar). | `CheckoutPage.tsx:57` |

**Relaciones, claves foráneas, triggers y políticas:**
- `pedidos_producto(id, order_id, product_id, quantity, price)`:
  - FK `order_items_product_id_fkey` → `products(id)`, **NO ACTION**;
  - `product_id` admite NULL;
  - **no guarda ni el nombre ni el SKU**.
- FK `order_items_order_id_fkey` → `pedidos`, NO ACTION. No hay índices sobre las FK.
- `products`:
  - RLS activado;
  - políticas `select_public_active`, `select_admin`, `insert_admin`, `update_admin` y `products_delete_admin`;
  - E2.2 concede DELETE a `authenticated`, así que hoy un admin podría borrar por REST directo;
  - la propuesta B-mínima lo cierra.
- Trigger `product_code_trigger` (`generate_product_code()`, COUNT(*)+1): borrar con este generador provoca SKU repetidos. La propuesta C (secuencia) lo corrige.
- Storage: sin políticas en `storage.objects` (E1b). Hoy nadie puede subir ni borrar archivos desde la app.

**Estado anterior de la eliminación:**
- El frontend ya llamaba a `rpc('admin_delete_product')`: diálogo con `ELIMINAR`, nombre y SKU, protección contra doble envío y borrado posterior solo de imágenes exclusivas.
- La función correspondía a la propuesta F1.2, que no está aplicada y **bloqueaba el borrado si el producto tenía ventas** (`PRODUCT_HAS_ORDERS`): sin nombre ni SKU en la línea, borrar habría dejado ventas huérfanas.

**Por qué no estaba habilitada:**
1. La función no existe en el servidor.
2. Dependía de B-mínima y C, que tampoco están aplicadas.
3. Con el modelo actual, el historial no se podía conservar.

**Decisión anterior que cambia:** el diseño E2.3 recogía la decisión D-4 («eliminación lógica; nunca se borra físicamente»). Esta tarea la sustituye por una eliminación permanente que conserva las ventas; el bloqueo del DELETE directo (B-mínima) se mantiene.

## 2. Componentes

| Componente | Cambio |
|---|---|
| `components/admin/AdminShell.tsx` | Armazón más ancho y con menos margen; se quita «Ver tienda» |
| `pages/AdminDashboard.tsx` | Tarjetas proporcionales; tabla sin desbordamiento; fila resaltada tras guardar |
| `components/admin/ProductForm.tsx` | Columnas equilibradas en xl; miniaturas cuadradas. Controles y validaciones intactos |
| `pages/AdminCreateProduct.tsx`, `pages/AdminProductDetail.tsx` | Redirección a Productos tras un guardado confirmado; aviso de ventas conservadas |
| `components/admin/DeleteProductDialog.tsx` | Nuevo texto: las ventas se conservan. Se quita «No se puede eliminar un producto que aparece en pedidos» |
| `lib/productApi.ts` | `DeleteResult.preservedOrderLines` (dato devuelto por F2) |
| `lib/supabaseErrors.ts` | Mensaje para `SNAPSHOT_MISSING` |
| `test/fakeProductsBackend.ts` | Simula F2 por defecto: ventas, líneas y desvinculación. F1.2 se puede seleccionar |

## 3. Diseño responsive (FASE 2)

**Armazón:**
- antes: `max-w-[1480px] px-8`, barra lateral de 236 px, separación de 32 px;
- ahora: `max-w-[1600px]` (el mismo ancho que el encabezado), márgenes de 20/24/32 px y barra lateral de 208 px en lg y 224 px en xl.

Ancho útil del contenido (medido en el navegador):

| Ancho de pantalla | 1024 | 1280 | 1366 | 1440 | 1600 |
|---|---|---|---|---|---|
| Antes | 692 | 948 | 1034 | 1108 | 1148 |
| Ahora | **756** | **984** | **1070** | **1144** | **1288** |

**Tarjetas del panel:**
- antes, «Valor Inventario» ocupaba dos filas y estiraba toda la cuadrícula (unos 330 px de alto);
- ahora, desde 1280 px las cinco tarjetas van en **una sola fila** (1,55 : 1 : 1 : 1 : 1,15);
- entre 768 y 1279 px quedan en 2 filas completas, sin huecos;
- tamaño de letra y altura de las tarjetas pequeñas sin cambios.

**Tabla de productos:**
- A 1024 px **antes necesitaba desplazamiento horizontal** (887 px de columnas para 692 disponibles); ahora no se desplaza en ningún ancho de 390 a 1600.
- La columna «Producto» muestra el nombre completo (hasta 2 líneas, sin `truncate`) con el SKU debajo, en monoespaciada. La categoría va como columna propia desde 1280 px y, por debajo, junto al SKU.
- Precio y stock alineados a la derecha; estado y acciones siempre visibles en escritorio.
- Miniaturas de 48 px a **56 px** (lg) y **64 px** (xl), cuadradas con `object-cover` (se recortan, no se deforman).

**Formulario:**
- 2 columnas desde 1024 px (antes 334 + 334 px a 1024; ahora 368 + 368);
- en xl, proporción 1,08 : 1 (1440 px: 582 + 538);
- miniaturas de imagen cuadradas, de 3 a 5 por fila según el ancho.

**Móvil y tablet:**
- 390, 430 y 768 px: sin desbordamiento de página ni de tabla.
- 360 px: la tabla se desplaza dentro de su tarjeta, igual que antes del cambio (las columnas sumaban 356 px para 328 disponibles); no hay desbordamiento de la página.

## 4. «Ver tienda» (FASE 3)

- Se quitó del menú lateral del panel junto con el import `ExternalLink`, que ya no se usaba.
- No aparecía en la navegación móvil del panel ni en ningún otro sitio.
- La tienda sigue accesible desde el logo y el menú del encabezado general, que no se tocó. No se eliminaron rutas, productos ni imágenes.
- Prueba: `AdminShell.test.tsx` (2 casos).

## 5. Flujo de crear y editar (FASE 4)

- **Crear:** solo tras el INSERT confirmado → `/admin` con `state.highlightId`. El producto nuevo aparece primero (orden por fecha de creación) y resaltado.
- **Editar:** solo tras el UPDATE confirmado → `/admin`. La fila se resalta y se desplaza hasta quedar visible.
- **Error:** se queda en el formulario con lo escrito y el mensaje en un aviso. El botón vuelve a habilitarse.
- **Sin cambios:** no guarda nada y se queda en el formulario con «No hay cambios que guardar»; no hubo guardado que confirmar.
- **Sin cambios de comportamiento:** precio en US$, imágenes, stock, novedad (N1), la protección contra doble envío y la limpieza de imágenes antiguas.
- **Verificado en el navegador** (arnés, 1366 px): editar stock → guardar → `#/admin`, aviso «Producto actualizado» y fila PROD007 resaltada y visible con el stock nuevo.

## 6. Eliminación permanente (FASE 5)

Garantías de la eliminación:

| Garantía | Cómo se cumple |
|---|---|
| Confirmación explícita | Diálogo con nombre y SKU, aviso de irreversibilidad y escribir `ELIMINAR` (el servidor también lo exige) |
| Administrador verificado en el servidor | `private.is_admin()` dentro de la función SECURITY DEFINER. anon → 42501; cliente → NOT_ADMIN |
| Peticiones repetidas | Botón deshabilitado y referencia de bloqueo en el cliente; `FOR UPDATE` en el servidor. La 2.ª petición recibe `PRODUCT_NOT_FOUND` sin más cambios |
| Atómica | Una sola función y una transacción. Si algo falla (otra FK, CHECK), se deshace también la desvinculación de las ventas |
| Imágenes | Solo se borran las exclusivas del bucket, **después** del commit; nunca las compartidas, externas, `blob:` ni `data:`. Si Storage falla, se avisa de las imágenes sin uso |
| Sin éxito simulado | Sin F2 en el servidor la interfaz dice que no está habilitada y no borra nada |
| Única vía de borrado | B-mínima retira el DELETE directo; F2 lo exige en su comprobación previa |

**Productos solo locales:** no hay. Todos los del panel son de Supabase, así que no existe un caso de borrado local.

## 7. Estrategia para conservar el historial

- Antes de borrar el producto, cada línea de venta recibe una **copia** de su nombre (`product_name`) y su SKU (`product_code`) y queda desvinculada (`product_id = NULL`).
- `quantity`, `price` (precio histórico), `order_id` y toda la tabla `pedidos` (total, estado, fechas, cliente) **no se tocan**. Los informes y totales son idénticos antes y después (comprobado en PGlite).
- Las líneas nuevas reciben la copia automáticamente (trigger), y una CHECK impide una línea sin producto y sin copia.
- La FK no se cambia (sigue NO ACTION): el desvínculo es explícito dentro de la función, no un ON DELETE implícito. No hay un cambio silencioso del modelo; todo está documentado en la cabecera de F2.

**Qué se pierde al eliminar:** la ficha del producto (descripción, fotos, stock, tallas). Si se muestra el historial en el futuro, debe leer `product_name` y `product_code` de la línea.

**Compatibilidad con otras propuestas:**
- E2.3 S1 (`product_id NOT NULL`) debe revisarse; F2 aborta si se aplicó.
- E2.3 S3 y G2 añaden las mismas dos columnas sin IF NOT EXISTS: si F2 va antes, hay que quitarlas de S3.
- El `create_order` de G2 ya rellena las copias.

## 8. Propuesta SQL y reversión (no ejecutadas)

**Archivos** (en `supabase/propuestas/`):
- `F2-eliminacion-preserva-historial.PROPUESTA-NO-EJECUTADA.sql`
- `F2-eliminacion-preserva-historial.REVERSION-NO-EJECUTADA.sql`
- Prueba: `evidencias/F2-prueba-local-pglite.mjs`, `evidencias/F2-fixture-pglite.sql` y `evidencias/F2-prueba-local-pglite.salida.txt`.

**Orden:** aplicar B-mínima → C → F2; revertir en orden inverso. F1.2 ya no hace falta; si estuviera aplicada, F2 la reemplaza.

**Comprobación previa** (aborta sin cambiar nada) si:
- falta E2.1, C o B-mínima;
- no existen las tablas;
- `product_id` es NOT NULL;
- la FK es CASCADE o SET DEFAULT;
- hay líneas antiguas sin producto y sin copia;
- F2 ya está aplicada.

**Autocomprobación final:** CHECK validada, anon sin EXECUTE y ninguna línea sin SKU.

**Reversión:**
- Quita la función, el trigger y la CHECK. El índice y las columnas se quitan solo si los creó F2 (comentario «F2: …»).
- **Aborta si ya hay ventas de productos eliminados**, porque borrar las columnas destruiría su historial. Para retirar solo la eliminación basta con `drop function public.admin_delete_product(uuid, text)`.
- Los productos ya eliminados no se recuperan con la reversión; hace falta la instantánea previa.

**Antes de aplicarla en producción** (solo lectura): número de líneas, líneas con `product_id` NULL, `confdeltype` de la FK e instantánea `F1.1-respaldo-snapshot.sql`.

## 9. Pruebas (FASE 6)

| Prueba | Resultado |
|---|---|
| PGlite F2 (réplica ficticia con E2.1, E2.2, B-mínima y C reales) | **45 OK · 0 fallos** |
| Mutación: la función borra las líneas en lugar de desvincularlas | La prueba falla en 5 puntos (detecta la pérdida de historial) |
| Vitest, suite completa | **19 archivos · 435/435** (antes 424; +11) |
| Mutación: redirigir antes de que termine el INSERT | La prueba «espera al INSERT confirmado» falla (código restaurado) |
| `tsc --strict` (comando habitual) | exit 0 |
| Build (en el scratchpad) | OK. `dist/` sin cambios |
| Hashes SQL G1, G2, N1 y F1.2 | Sin cambios (5424f84c, 4f85e5fd, 014baa81, 0c7d4842, a231bdcb, 01c1ce09, 31c14e01) |

**Casos de PGlite:**
- requisitos previos (4 abortos sin cambios);
- aplicación (en products y Storage solo cambian funciones; carga inicial de las copias);
- permisos (anon, cliente, confirmaciones inválidas, DELETE directo y REST sobre pedidos);
- borrado sin ventas (imagen exclusiva, compartida, externa y blob);
- petición repetida;
- **borrado con ventas: mismas líneas, cantidades, precios, pedidos e informe por pedido**;
- copia automática y CHECK;
- atomicidad con otra FK;
- defensa del SKU;
- reversión (abortada con historial; exacta sin él; conserva columnas e índice previos);
- convivencia con F1.2.

**Casos de Vitest nuevos o cambiados:**
- `deleteProduct.test.tsx`, 15 casos:
  - 12: ventas históricas conservadas, totales iguales y una copia previa no se sobrescribe;
  - 13: sin ventas;
  - 14: petición repetida;
  - 15: otra FK y atomicidad;
  - 5: pasa a «servidor con F1.2».
- `adminProducts.test.tsx`, flujo tras guardar (5): crear espera al INSERT y resalta; error al crear; editar resalta con datos nuevos; error al editar; sin cambios.
- `AdminShell.test.tsx` (2).

**Qué NO se pudo verificar** (el SQL no está aplicado):
- El comportamiento real en Supabase: permisos efectivos de PostgREST y el propietario `postgres` de la función.
- La concurrencia real entre dos sesiones (PGlite tiene una sola conexión; el bloqueo `FOR UPDATE` está razonado, no probado).
- El borrado real de archivos en Storage: requiere políticas de Storage para admin, sin aplicar. Hoy fallaría y se avisaría de imágenes sin uso.
- El número real de líneas en producción hoy.

## 10. Capturas antes y después

En `evidencias-visual-actuales/panel-admin/`:
- `antes/` y `despues/`: panel, crear y editar a 390, 768, 1024, 1280, 1366, 1440 y 1600 px, con `metricas.json` (anchos, columnas, desbordamiento y miniaturas).
- `despues/flujo-editar-guardar-1366.png` y `despues/dialogo-eliminar-1366.png`.

Todas tomadas con el arnés local, con sesión de admin simulada y backend ficticio. Sin cotización, por eso el precio en S/ muestra «—».

En las capturas de página completa, la barra fija «Cancelar / Guardar» aparece a media altura: es un efecto de la captura del elemento `sticky`. En pantalla queda abajo, como antes.

## 11. Limitaciones y pendientes

1. **La eliminación permanente no funciona en producción hasta aplicar B-mínima → C → F2**, con autorización expresa y siguiendo las comprobaciones de la sección 8.
2. El borrado de imágenes requiere además las políticas de Storage para admin (F0/F1-storage).
3. Revisar E2.3 S1 y S3 y G2 según la sección 7 antes de aplicarlas después de F2.
4. Los pedidos del panel y del perfil siguen siendo ficticios y el checkout depende de G2; esta tarea no los cambia.
5. A 360 px la tabla se desplaza dentro de su tarjeta (igual que antes).
6. El resaltado de la fila persiste si se recarga la página justo después de guardar, porque viaja en el estado del historial del navegador.

---

**Veredicto: APROBADO PARA REVISIÓN TÉCNICA**

El panel, el flujo de guardado y la interfaz de eliminación están listos y verificados. La eliminación permanente queda **preparada pero no habilitada**: depende de SQL no aplicado (B-mínima, C y F2), que requiere revisión y autorización antes de ejecutarse en Supabase.
