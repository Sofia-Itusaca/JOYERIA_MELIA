# Joyas Meliá — Optimización automática de fotografías (WebP) para Supabase Storage

**Fecha:** 26-12-2026 · **Rama:** `fase-2-auth` · **Ámbito:** solo local.

No se subió, borró ni modificó ninguna foto real. No se cambiaron referencias de productos, no se ejecutó SQL, no se tocaron políticas ni variables de entorno, no se desplegó y no se hizo commit. `dist/` no cambió.

## Veredicto: **APROBADO PARA REVISIÓN VISUAL**

| Situación | Estado |
|---|---|
| **Optimización implementada en local** | Sí. Toda foto nueva pasa por el optimizador antes de subirse y no hay ninguna vía de subida que lo evite. |
| **Pruebas realizadas** | **Unitarias:** 544 de 544 en la última ejecución completa (ver §9 sobre un test intermitente que ya existía). **TypeScript estricto:** 0 errores. **Build:** correcto. **Chromium real:** 14 casos funcionales y uno extra de verificación fallida sobre el entorno simulado. **Fotos reales:** las 8 de Storage optimizadas en local y comparadas una a una. |
| **Fotos reales aún sin migrar** | Las 8 de Storage siguen siendo los JPEG originales. Las versiones WebP propuestas están en una carpeta temporal fuera del repositorio. |
| **Acciones que requieren tu autorización** | Subir las 8 WebP a Storage, actualizar las referencias de 7 productos y, más adelante, decidir si se borran los originales (ver §11 y §12). |

---

## 1. Auditoría inicial

### 1.1 Cómo funcionaban las imágenes antes del cambio

| Aspecto | Antes |
|---|---|
| Selección | `ProductForm.addImages` validaba el tipo, la extensión, la firma y el máximo de 5 MB, y guardaba el **archivo original** en el estado del formulario. |
| Formatos aceptados | JPG, PNG y WebP, comprobando también la firma real del archivo (`validateImageFile`). Máximo 5 MB. |
| Subida | Al guardar, `productApi.resolveMaterials` llama a `uploadProductImages(files)` (`src/lib/productImages.ts`). **Es la única vía de subida**: la usan tanto crear como editar. |
| Bucket y rutas | Bucket público `products`. El objeto se nombra `<UUID>.<ext>`, con `upsert: false` y `cacheControl` de un año. URL pública: `…/storage/v1/object/public/products/<archivo>`. |
| Guardado en `products` | URL completas en `image` (la principal) y en `materials[].images[]`, que son las fotos por material, es decir, la galería. |
| Sustitución y borrado | `updateProductRaw` → `cleanupUnusedImages`: después del UPDATE borra solo las imágenes que **ningún** producto usa. Si no puede comprobarlo, no borra nada. El borrado de un producto se hace con la RPC `admin_delete_product`, que distingue las imágenes exclusivas de las compartidas. |
| Rollback | Si falla una subida o la escritura en la base de datos, se borran los objetos ya subidos en esa operación. |
| Imágenes externas | Se admiten URL de Unsplash y nunca se borran (`objectPathFromUrl` devuelve `null`). |
| Encuadres | `photoFraming.ts` identifica cada foto por **el nombre de archivo sin extensión** (`photoKey`). Es decisivo para la migración (§11). |

**Rutas que llegan a la subida:** crear producto → `createProduct`; editar o reemplazar → `updateProduct`. Las dos pasan por `resolveMaterials` → `uploadProductImages`. No hay otra llamada a `storage.upload` en el código. Comprobado con `grep`: `upload(` solo aparece en `productImages.ts`.

### 1.2 Inventario real (lectura anónima, 26-12-2026)

- 17 productos, todos activos.
- 30 referencias de imagen.
- **19 fotos únicas: 8 en Supabase Storage y 11 en Unsplash.** Las cifras coinciden con las de la auditoría anterior, pero se volvieron a consultar.

| Origen | Archivo | Producto (SKU) | Formato | Dimensiones | Peso | Usos | ¿La comparten varios productos? |
|---|---|---|---|---|---|---|---|
| Storage | `2b75fb86-….jpg` | Aretes Diamante (PROD017) | JPEG | 1696×603 | 446 KB | 2 (image + materials) | No |
| Storage | `1789704548898-photo-1758995116142-….jpg` | Anillo Elegante Solitario1 (PROD013) | JPEG | 800×559 | 89 KB | 2 | No |
| Storage | `4601d20d-….jpg` | Anillo Elegante Solitario1 (PROD013) | JPEG | 1379×704 | 403 KB | 1 | No |
| Storage | `1789704551606-photo-1633934542430-….jpg` | Anillo Elegante Solitario1 (PROD013) | JPEG | 800×640 | 74 KB | 1 | No |
| Storage | `4b4217bd-….jpg` | Anillo Elegante Solitario1 (PROD013) | JPEG | 1393×704 | 390 KB | 1 | No |
| Storage | `e27cb693-….jpg` | Collar Elena (PROD015) | JPEG | 1472×696 | 417 KB | 2 | No |
| Storage | `e8a0a66b-….jpg` | Brasaletes Diamante (PROD016) | JPEG | 1600×630 | 442 KB | 2 | No |
| Storage | `13ba5b82-….jpg` | Pulsera de plata (PROD018) | JPEG | 1632×639 | 462 KB | 2 | No |
| Unsplash | `photo-1676329945867` | Collar Perlas Clásico (PROD002) | JPEG | 800 px de ancho | 25 KB | 3 | No |
| Unsplash | `photo-1772698262286` | Collar Perlas Clásico (PROD002) y Collar Cadena Oro Delicado (PROD010) | JPEG | 800 | 133 KB | 2 | **Sí** |
| Unsplash | `photo-1758995116142` | Anillo Elegante Solitario (PROD001) | JPEG | 800 | 89 KB | 2 | No |
| Unsplash | `photo-1763029513623` | Pulsera Diamantes Premium (PROD003) | JPEG | 800 | 128 KB | 2 | No |
| Unsplash | `photo-1629224316810` | Aretes Gota Elegantes (PROD004) y Aretes Aro Medianos (PROD012) | JPEG | 800 | 28 KB | 2 | **Sí** |
| Unsplash | `photo-1723328254549` | Reloj Clásico Premium (PROD005) | JPEG | 800 | 69 KB | 1 | No |
| Unsplash | `photo-1729290252735` | Cadena Plata Para Él (PROD006) | JPEG | 800 | 75 KB | 1 | No |
| Unsplash | `photo-1495477413750` | Pulsera Cuero Masculina (PROD007) | JPEG | 800 | 46 KB | 1 | No |
| Unsplash | `photo-1763368161154` | Pulsera Baby Premium (PROD008) | JPEG | 800 | 141 KB | 1 | No |
| Unsplash | `photo-1633934542430` | Anillo Oro Rosa Moderno (PROD009) | JPEG | 800 | 73 KB | 1 | No |
| Unsplash | `photo-1744472457504` | Pulsera Eslabones Gruesos (PROD011) | JPEG | 800 | 64 KB | 1 | No |

- **Ninguna foto de Storage la comparten varios productos.** Seis se repiten dentro de su propio producto (en `image` y en `materials`).
- Las dos fotos compartidas entre productos son de Unsplash y no se tocan.
- De las fotos de Unsplash solo se pidieron cabeceras (`HEAD`), sin descargarlas. El alto no se consultó.
- El inventario completo, con la URL enmascarada, está en `inventario.json`, en la carpeta de trabajo externa `Joyas-Melia-optimizacion-imagenes-prueba` (fuera del repositorio).

---

## 2. Arquitectura de la optimización

```
Selección en el formulario ─► validateImageFile (tipo, extensión, firma, 5 MB)
        │
        ▼  cola de una en una (no bloquea la UI; memoria acotada)
optimizeImage ─► createImageBitmap(imageOrientation: 'from-image')   ← corrige EXIF
        │        fitWithin(≤1200×1200, sin ampliar, sin deformar)
        │        reducción por mitades + paso final (imageSmoothingQuality: high)
        │        codificar WebP (si el navegador no sabe → JPEG, avisado)
        │        chooseQuality: medir PSNR y ajustar la calidad (ver §4)
        ▼        registerOptimizedFile(resultado)
Vista previa de la versión OPTIMIZADA + peso original → final (−%) + formato y dimensiones + estado
        │
Guardar ─► uploadProductImages: rechaza todo archivo NO registrado como optimizado
        │   sube con contentType image/webp, nombre UUID, upsert:false
        │   verifyPublicImage(url): la URL pública debe cargar como imagen
        │   si algo falla → borra lo subido y no devuelve referencias
        ▼
INSERT/UPDATE del producto (solo con URLs verificadas) ─► cleanupUnusedImages (sin cambios:
nunca borra una imagen que use otro producto)
```

**Garantía de que no se puede saltar la optimización:**

- `uploadProductImages` solo acepta `File` registrados en un `WeakSet` por el optimizador.
- Un archivo creado a mano o el original seleccionado se rechazan con el mensaje «no se ha optimizado».
- Hay un test que lo comprueba.
- El tipo `FormImage` de imagen nueva exige además el campo `optimization`.

**Relación con la carga progresiva:** no se tocó `ProductPhoto.tsx`, `photoLoader.ts` ni `photoFraming.ts`. La optimización solo afecta al archivo que se guarda; la carga progresiva, a cómo se muestra. Son responsabilidades independientes.

---

## 3. Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/lib/imageOptimizer.ts` (**nuevo**) | Configuración, optimizador, motor de canvas para el navegador, política de calidad, PSNR, alternativa JPEG y cancelación. |
| `src/lib/optimizedImageRegistry.ts` (**nuevo**) | Registro de archivos optimizados, verificación de que la imagen subida se ve y sustitución del motor en los tests. No importa nada más, para no cargar Supabase en el arranque de los tests. |
| `src/lib/productImages.ts` | `uploadProductImages` exige archivos optimizados y verifica cada URL pública antes de devolver referencias. Si algo falla, hace rollback. |
| `src/lib/products.ts` | Tipo `FormImage` `'new'`: campo obligatorio `optimization`. Son +3 líneas; el resto del diff de este archivo es de tareas anteriores. |
| `src/app/components/admin/ProductForm.tsx` | Tarjetas pendientes («Optimizando…» o «Error al optimizar», con «Reintentar» o cancelar), vista previa optimizada con pesos, porcentaje, formato y estado («Optimizada · se sube al guardar» o «Subiendo…»). Guardar queda bloqueado mientras haya fotos pendientes o con error. |
| `src/test/fakeImageEngine.ts` (**nuevo**) | Motor simulado para jsdom, que no tiene canvas. |
| `src/test/setup.ts` | Instala el motor simulado y un verificador simulado en cada test. |
| `src/lib/imageOptimizer.test.ts` (**nuevo**) | 18 tests: política de calidad, sin ampliar ni deformar, alternativa JPEG, conservar el original, errores, cancelación y encuadre. |
| `src/app/pages/imageOptimizationForm.test.tsx` (**nuevo**) | 9 tests del formulario completo. |
| `src/lib/productImages.test.ts`, `src/app/pages/adminProducts.test.tsx` | Adaptados: ahora se sube `.webp`. Nuevos casos: archivo sin optimizar rechazado, MIME `image/webp`, rollback si la verificación falla. |

No se añadieron dependencias. Todo usa APIs nativas del navegador: `createImageBitmap`, `OffscreenCanvas` y `canvas.toBlob`.

---

## 4. Configuración de compresión

| Parámetro | Valor | Nota |
|---|---|---|
| Formato | WebP (alternativa: JPEG) | Si el navegador no codifica WebP, el canvas devuelve otro formato. Se detecta, se usa JPEG redimensionado y se avisa. **Nunca se sube el original sin optimizar.** |
| Ancho y alto máximos | 1200 × 1200 px | Se conserva la proporción y no se amplía. |
| Calidad inicial | 82 | — |
| Fidelidad mínima | **PSNR ≥ 40 dB** respecto de la imagen ya redimensionada | Calibrada con las 8 fotos reales: con calidad 82 dan 38,8–42,5 dB y todas superan 40 dB con calidad 90 o menos. |
| Si no alcanza la fidelidad | Sube la calidad de 4 en 4 hasta 94 | Para detalles finos y reflejos. |
| Si pesa más de 200 KB y es fiel | Baja la calidad de 4 en 4 hasta 74, **solo mientras siga siendo fiel** | El peso es un objetivo, no una obligación. |
| Si pesa menos de 100 KB | Sube la calidad hasta 90 mientras no pase de 100 KB | Aprovecha el margen para conservar el detalle. |
| WebP que ya era pequeño | Se conserva el original | Solo si no hay que redimensionarlo y ocupa menos que el resultado. |
| Metadatos | Se eliminan (EXIF, GPS…) | Efecto del canvas: sin datos de ubicación del móvil. |

---

## 5. Resultados con imágenes nuevas (Chromium real, entorno simulado)

| Caso | Entrada | Resultado | Tiempo de optimización | Subida |
|---|---|---|---|---|
| 1 · JPG real (Pulsera de plata) | 462 KB, 1632×639 | **59 KB** (−87 %) · WebP 1200×470 | 252 ms | `image/webp`, 59 KB; la imagen se ve a 1200×470 |
| 2 · PNG | 1,5 MB, 1600×627 | **55 KB** (−96 %) · WebP 1200×470 | 331 ms | `image/webp` |
| 3 · WebP | 70 KB, 1000×392 | **50 KB** (−28 %) · WebP 1000×392 (sin ampliar) | 108 ms | `image/webp` |
| 6 · JPG grande | 1,1 MB, 4000×1566 | **55 KB** (−95 %) · WebP 1200×470 | 302 ms | `image/webp` |
| 7 · JPG pequeña | 24 KB, 500×196 | **15 KB** (−36 %) · WebP 500×196 (**sin ampliar**) | 37 ms | `image/webp` |
| 8 · JPG con EXIF Orientation=6 | 36 KB, píxeles 600×300 | 21 KB · **WebP 300×600** (girada, vertical) | 45 ms | `image/webp` |

Las imágenes de prueba se generaron en el navegador a partir de una foto real descargada en la carpeta temporal. La de 4000 px y la de EXIF están guardadas en la carpeta externa `Joyas-Melia-optimizacion-imagenes-prueba`, fuera del repositorio (`fixture-*.jpg`).

**Bloqueo del hilo principal** (medido con `longtask`):

| Caso | CPU normal | CPU 4× más lenta (móvil modesto, emulado) |
|---|---|---|
| JPG real de 1632 px | 0 tareas largas | 6 tareas, la mayor de 248 ms |
| JPG de 4000 px | 2 tareas, la mayor de 52 ms | 8 tareas, la mayor de 647 ms |

En equipos normales la interfaz no se bloquea de forma apreciable. En un móvil lento hay pausas breves mientras se optimiza (§10).

---

## 6. Comparación de las imágenes existentes de Storage

Proceso:

1. Descarga del original con GET público.
2. Optimización con el **mismo módulo de la app** en Chromium.
3. Nueva decodificación del WebP para validarlo.
4. Comparación con el original redimensionado a la misma resolución.

| Producto (SKU) | Original → propuesta | Peso | Reducción | Calidad | PSNR | Desplazamiento de color medio (R/G/B, 0–255) | Validación |
|---|---|---|---|---|---|---|---|
| Aretes Diamante (PROD017) | 1696×603 → 1200×427 | 446 → **48 KB** | **−89 %** | 90 | 43,2 dB | 0,15 / 0,10 / 0,13 | ✔ decodifica; proporción 2,8126 → 2,8103 (redondeo) |
| Anillo Elegante Solitario1 (PROD013) · `1789704548898…` | 800×559 → 800×559 | 89 → **66 KB** | −26 % | 90 | 41,3 dB | 0,04 / 0,17 / 0,17 | ✔ |
| Anillo Elegante Solitario1 (PROD013) · `4601d20d` | 1379×704 → 1200×613 | 403 → **52 KB** | **−87 %** | 90 | 44,7 dB | 0,17 / 0,23 / 0,12 | ✔ |
| Anillo Elegante Solitario1 (PROD013) · `1789704551606…` | 800×640 → 800×640 | 74 → **51 KB** | −31 % | 90 | 43,5 dB | 0,13 / 0,09 / 0,05 | ✔ |
| Anillo Elegante Solitario1 (PROD013) · `4b4217bd` | 1393×704 → 1200×606 | 390 → **49 KB** | **−88 %** | 90 | 44,6 dB | 0,19 / 0,14 / 0,02 | ✔ |
| Collar Elena (PROD015) | 1472×696 → 1200×567 | 417 → **52 KB** | **−88 %** | 90 | 44,2 dB | 0,14 / 0,22 / 0,02 | ✔ |
| Brasaletes Diamante (PROD016) | 1600×630 → 1200×473 | 442 → **52 KB** | **−88 %** | 90 | 43,5 dB | 0,04 / 0,19 / −0,14 | ✔ |
| Pulsera de plata (PROD018) | 1632×639 → 1200×470 | 462 → **59 KB** | **−87 %** | 90 | 43,4 dB | 0,01 / 0,22 / −0,12 | ✔ |
| **Total** | | **2723 → 429 KB** | **−84 %** | | | | 8 de 8 |

- **Calidad:** todas acaban en calidad 90. Con 82 quedaban en unos 30–45 KB, y la regla del margen bajo 100 KB sube la calidad para conservar más detalle. Aun así se quedan entre 48 y 66 KB.
- **Tiempo:** 110–141 ms por foto.
- **Color:** el desplazamiento máximo es 0,23 de 255, imperceptible.
- **Diferencia por píxel:** la máxima es 10–16 de 255, solo en bordes finos.

---

## 7. Reducción por imagen

En las 6 fotos grandes subidas como originales de 390–462 KB, la reducción es del **87–89 %**. Las 2 fotos de 74–89 KB, que ya eran de 800 px, se reducen un 26–31 %. Al cargar el catálogo se pasaría de unos 1,86 MB de fotos de Storage a unos 0,3 MB (estimación a partir de las fotos que pide el catálogo; no medido en producción).

---

## 8. Comparaciones visuales

Las 8 láminas están en `evidencias-visual-actuales/optimizacion-imagenes/comparacion-*.png`. Cada una contiene:

- arriba, el original y la versión optimizada completos a la misma escala;
- abajo, un detalle ampliado ×2 sobre la joya (la zona «núcleo» de su encuadre) con la referencia, la optimizada y un mapa de diferencias amplificado ×10.

**Revisión visual hecha por mí:**

- Revisé **5 de las 8**: pulsera tenis, aretes con amatistas, vitrina de anillos sobre fondo oscuro, colgante de diamante y pulsera con placa.
- No vi pérdida de detalles finos (engastes, facetas, filigrana, eslabones), ni de reflejos (placa pulida, brillos de las piedras), ni cambios de color, ni artefactos, ni deformación.
- El mapa de diferencias es casi todo azul (diferencia cero), con algo de ruido fino en la filigrana.
- Las 3 restantes (fotos de PROD013) tienen métricas equivalentes; **conviene que las revises tú**.

**Tipos de foto cubiertos:**

| Tipo | Fotos |
|---|---|
| Pulseras | Brasaletes, Pulsera de plata |
| Aretes | Aretes Diamante |
| Collares | Collar Elena |
| Anillos | Las 4 de PROD013 |
| Panorámicas | 6 |
| Vertical | Caso EXIF (300×600) |
| Fondo claro | Aretes, Collar |
| Fondo oscuro | Vitrina de anillos |

**Encuadre:** la ruta propuesta conserva el nombre base (`<mismo nombre>.webp`). Por tanto `photoKey` y `framingFor` devuelven lo mismo en las 8 fotos (comprobado en el navegador y con un test), y como los encuadres se expresan en fracciones de la foto, el redimensionado no los altera.

**Capturas del formulario:**

- `formulario-optimizando-1280.png`
- `formulario-optimizada-1280.png`
- `formulario-optimizada-390.png`
- `formulario-error-storage-1280.png`
- `ficha-con-foto-optimizada-1280.png`

---

## 9. Pruebas ejecutadas

**Automáticas (Vitest, jsdom, backend y motor simulados):**

- **Última ejecución completa: 544 de 544** (30 archivos), con 27 tests nuevos y 3 nuevos en `productImages`.
- Aviso: el test 3 de `recommendationSections` («búsqueda sin resultados») **falló de forma intermitente en 2 de 5 ejecuciones completas**. Ejecutado solo pasa siempre (20 de 20). Ya fallaba así antes de este cambio y no toca imágenes. No lo modifiqué.
- **TypeScript estricto:** 0 errores.
- **Build** en el scratchpad: correcto; `dist/` sin cambios.

**Funcionales en Chromium real** (entorno simulado, con ganchos del harness para servir lo subido y forzar errores):

| # | Prueba | Resultado |
|---|---|---|
| 1 | Crear con JPG | ✔ WebP 59 KB subido como `image/webp`, fila creada y la imagen se ve |
| 2 | Crear con PNG | ✔ 1,5 MB → 55 KB |
| 3 | Crear con WebP | ✔ 70 → 50 KB, sin ampliar |
| 4 | Editar sin cambiar la foto | ✔ 0 subidas, misma URL, «Producto actualizado» |
| 5 | Reemplazar foto | ✔ Se sube la WebP nueva; la antigua exclusiva se borra **después** del UPDATE; la nueva se ve |
| 6 | Foto grande (4000 px) | ✔ 1,1 MB → 55 KB, 1200 px |
| 7 | Foto pequeña | ✔ Sin ampliar (500×196) |
| 8 | Orientación EXIF | ✔ 600×300 con Orientation=6 → 300×600 |
| 9 | Archivo inválido | ✔ «el contenido no corresponde a una imagen JPG válida», 0 subidas |
| 10 | Error de conexión al subir | ✔ «No se pudo conectar con el servidor al subir la imagen.», 0 filas y 0 objetos, la foto optimizada sigue en el formulario |
| 11 | Error de Storage | ✔ «No se pudo subir la imagen. Inténtalo de nuevo.», 0 filas y 0 objetos |
| 12 | Cancelar durante la optimización | ✔ Se quita la foto y no se añade nada; el botón vuelve a «Crear Producto» |
| 13 | Imagen compartida | ✔ Al reemplazarla en un producto, el objeto se **conserva** porque otro producto la usa |
| 14 | Conserva la imagen | ✔ Tras navegar al catálogo y volver, la ficha muestra la WebP guardada (ver §10) |
| extra | La imagen subida no se puede visualizar (404 forzado) | ✔ «…no se pudo comprobar que se vea correctamente. No se ha guardado ningún cambio», 0 filas y 0 objetos (rollback) |

**Auditoría de referencias:** 30 referencias leídas y 19 URL únicas, todas con respuesta 200 en la validación anterior. Ninguna de Storage está compartida entre productos.

---

## 10. Problemas y limitaciones

1. **Pausas en móviles lentos.** El redimensionado y la medición de PSNR corren en el hilo principal. Con CPU normal no hay bloqueos apreciables (máximo 52 ms con una foto de 4000 px). Con CPU 4× más lenta hay pausas de hasta 248 ms con una foto típica y 647 ms con una de 4000 px. **Mejora posible**, no aplicada: llevar el optimizador a un Web Worker con `OffscreenCanvas`.
2. **Safari y navegadores sin codificador WebP.** La alternativa JPEG está implementada y probada solo con el motor simulado, **no en un Safari real**.
3. **No se probó contra Supabase real**, por las restricciones. La subida real, las políticas de Storage y el borrado se probaron con el backend simulado.
4. **«Conservar la imagen después de recargar» (caso 14):** el entorno simulado pierde los datos al recargar la página. Se comprobó navegando y volviendo a leer el backend, no con un F5 real.
5. **Verificación de la imagen subida:** se hace cargando la URL pública como imagen, con un límite de 15 s. Si la CDN tardara, se mostraría un error y se desharía la subida. Es seguro, pero obligaría a reintentar.
6. **«Subiendo…» es un estado común** a todas las fotos del formulario, sin progreso individual.
7. **PSNR es una aproximación** de la calidad visual. Se complementó con la revisión de las láminas.
8. Los PNG con transparencia conservan el canal alfa en WebP; con la alternativa JPEG se rellenan de blanco. Las imágenes animadas pierden la animación (caso raro en fotos de joyas).
9. Las fotos de **Unsplash no se optimizaron** (§11.2).
10. Test intermitente ya existente en `recommendationSections` (§9).

---

## 11. Propuesta para sustituir las fotografías existentes (NO aplicada)

### 11.1 Fotos de Storage

**Regla:** se sube un objeto nuevo `<mismo nombre base>.webp` junto al original.

- No se sobrescribe nada: la extensión es distinta y se usa `upsert:false`.
- El encuadre se conserva.
- El original **no se borra**.

| Producto (SKU) | Ruta original | Ruta propuesta | Peso | Referencias que cambiarían | Validación |
|---|---|---|---|---|---|
| Aretes Diamante (PROD017) | `products/2b75fb86-4c2f-4875-8204-08e6f6357b7e.jpg` | `products/2b75fb86-4c2f-4875-8204-08e6f6357b7e.webp` | 446 → 48 KB (−89 %) | `image` y `materials[silver][0]` | ✔ |
| Anillo Elegante Solitario1 (PROD013) | `products/1789704548898-photo-1758995116142-c626a962a682.jpg` | `products/1789704548898-photo-1758995116142-c626a962a682.webp` | 89 → 66 KB (−26 %) | `image` y `materials[gold][0]` | ✔ |
| Anillo Elegante Solitario1 (PROD013) | `products/4601d20d-824a-4b22-bd1a-b0ff61886437.jpg` | `products/4601d20d-824a-4b22-bd1a-b0ff61886437.webp` | 403 → 52 KB (−87 %) | `materials[gold][1]` | ✔ |
| Anillo Elegante Solitario1 (PROD013) | `products/1789704551606-photo-1633934542430-0905ccb5f050.jpg` | `products/1789704551606-photo-1633934542430-0905ccb5f050.webp` | 74 → 51 KB (−31 %) | `materials[silver][0]` | ✔ |
| Anillo Elegante Solitario1 (PROD013) | `products/4b4217bd-8fff-4f50-968e-f41fea826734.jpg` | `products/4b4217bd-8fff-4f50-968e-f41fea826734.webp` | 390 → 49 KB (−88 %) | `materials[silver][1]` | ✔ |
| Collar Elena (PROD015) | `products/e27cb693-9663-4ea5-9ae5-feae2e00b733.jpg` | `products/e27cb693-9663-4ea5-9ae5-feae2e00b733.webp` | 417 → 52 KB (−88 %) | `image` y `materials[silver][0]` | ✔ |
| Brasaletes Diamante (PROD016) | `products/e8a0a66b-df63-4557-910b-b8605d2c50dc.jpg` | `products/e8a0a66b-df63-4557-910b-b8605d2c50dc.webp` | 442 → 52 KB (−88 %) | `image` y `materials[silver][0]` | ✔ |
| Pulsera de plata (PROD018) | `products/13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.jpg` | `products/13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.webp` | 462 → 59 KB (−87 %) | `image` y `materials[silver][0]` | ✔ |

- **Referencias compartidas entre productos:** ninguna.
- **Archivos preparados** (fuera del repositorio): carpeta externa `Joyas-Melia-optimizacion-imagenes-prueba`
  - `originales\` (copia de los 8 JPEG, 2,7 MB);
  - `optimizadas\` (8 WebP, 429 KB);
  - `propuesta-migracion.json`;
  - `inventario.json`.

### 11.2 Fotos de Unsplash (no se tocan)

- Se mantienen sus URL. No se descargaron, no se modificaron y no se subieron.
- **Investigación con peticiones `HEAD`:** las URL de `images.unsplash.com` aceptan los parámetros oficiales de transformación (servicio imgix): `w`, `q`, `fm`, `auto=format` y `fit`. Para una foto de 141 KB:
  - `&fm=webp&q=75` → 132 KB en WebP;
  - `&auto=format&q=75` → 80 KB (el servidor elige AVIF si el navegador lo acepta);
  - `w=600&fm=webp&q=75&fit=max` → 86 KB.
- **Estrategia propuesta** (no aplicada): añadir `auto=format&q=75` **al mostrar** la foto, en el componente, sin cambiar las URL guardadas en la base de datos. `photoKey` ignora los parámetros, así que los encuadres se conservan.

---

## 12. Instrucciones para aplicar la migración (requiere tu autorización)

Cada paso es reversible hasta el último, y los originales se conservan siempre.

1. **Revisión visual:** aprobar las 8 láminas, sobre todo las 3 de PROD013 que no revisé.
2. **Requisito previo:** confirmar que las políticas de Storage permiten subir al administrador. El código las describe como «propuesta F1»; las subidas recientes a producción sugieren que ya están aplicadas, pero no lo comprobé.
3. **Subir las 8 WebP** desde `optimizadas\` al bucket `products`, con su **mismo nombre**, `Content-Type: image/webp`, `cache-control` de 31536000 y sin sobrescribir. Puede hacerse desde el panel de Supabase Storage.
4. **Comprobar** que cada URL `…/object/public/products/<nombre>.webp` responde 200 con `image/webp` y se ve.
5. **Actualizar las referencias** de los 7 productos. El formulario no permite escribir una URL a mano, así que hace falta una operación de administrador. Esta es la **SQL propuesta, NO ejecutada**:

   ```sql
   -- Sustituye solo las 8 rutas listadas; idempotente.
   update products set
     image = regexp_replace(image, '/products/(2b75fb86-4c2f-4875-8204-08e6f6357b7e|1789704548898-photo-1758995116142-c626a962a682|4601d20d-824a-4b22-bd1a-b0ff61886437|1789704551606-photo-1633934542430-0905ccb5f050|4b4217bd-8fff-4f50-968e-f41fea826734|e27cb693-9663-4ea5-9ae5-feae2e00b733|e8a0a66b-df63-4557-910b-b8605d2c50dc|13ba5b82-b542-46ea-a9d3-cca0b3f5e11f)\.jpg$', '/products/\1.webp'),
     materials = regexp_replace(materials::text, '/products/(2b75fb86-4c2f-4875-8204-08e6f6357b7e|1789704548898-photo-1758995116142-c626a962a682|4601d20d-824a-4b22-bd1a-b0ff61886437|1789704551606-photo-1633934542430-0905ccb5f050|4b4217bd-8fff-4f50-968e-f41fea826734|e27cb693-9663-4ea5-9ae5-feae2e00b733|e8a0a66b-df63-4557-910b-b8605d2c50dc|13ba5b82-b542-46ea-a9d3-cca0b3f5e11f)\.jpg"', '/products/\1.webp"', 'g')::jsonb
   where product_code in ('PROD013','PROD015','PROD016','PROD017','PROD018');
   ```

   **Reversión:** la misma sentencia cambiando `.webp` por `.jpg`. Los originales siguen en el bucket.
6. **Validar:** el catálogo, la ficha y los encuadres se ven igual (puedo repetir la auditoría real de carga) y el peso descargado baja.
7. **Más adelante, y solo con otra autorización:** borrar los 8 `.jpg` si ningún producto los referencia, con la misma comprobación que `cleanupUnusedImages`, y guardando antes la copia de `originales\`.

**Me detengo aquí.** No se sustituirá ninguna foto real sin tu aprobación.
