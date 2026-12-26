# Refinamiento final del encuadre de fotografías — Joyas Meliá

**Fecha:** 2026-12-25
**Rama:** `fase-2-auth`. No hay commits nuevos.

> **Referencia visual:** la imagen de referencia del propietario no llegó en este mensaje. El trabajo se basó en los criterios escritos del encargo y en la revisión individual de las fotos reales.

## 1. Qué se cambió y qué no

**Cambió solo el tratamiento de las imágenes:**
- `src/app/components/shop/photoFraming.ts` (nuevo): encuadre individual por foto y cálculo de tamaño y posición.
- `src/app/components/shop/ProductPhoto.tsx` (reescrito): aplica ese encuadre y retira el fondo difuminado como recurso predeterminado.
- `src/app/components/shop/ProductPhoto.test.tsx` (reescrito): pruebas con las 17 fotos reales.

El banner y las tarjetas ya usaban `ProductPhoto`, así que **no se modificaron**:
- `NoveltyBanner.tsx` ni `CatalogPage.tsx`;
- diseño, colores, textos y tamaño del recuadro del banner;
- navegación, carrito, filtros, pie de página y sistema de novedades;
- precios, productos, datos o URL de imágenes;
- propuestas SQL (hashes G1, G2 y N1 verificados sin cambios) y `dist/` (`git status dist` vacío).

## 2. Método

### 2.1 Revisión de las fotos
Se descargaron en el navegador las 17 fotos reales del catálogo (hay 15 archivos distintos, porque dos parejas comparten foto). Cada una se revisó sobre una cuadrícula del 10 % (`evidencias-visual-actuales/refinamiento-fotografias/revision/`). Para cada foto se definió:

| Dato | Significado |
|---|---|
| `focus` | Composición que se quiere ver entera: la joya y el contexto que la hace reconocible. |
| `core` | La joya en sí; nunca se recorta. |
| `edges` | Color medio de cada borde de la foto, medido sobre sus píxeles. |

La foto se identifica por su nombre de archivo (el id de Unsplash o el UUID de Storage). No se toca ningún dato.

### 2.2 Cálculo del encuadre
Se aplica en el orden de prioridad que pide el encargo:

1. **Recorte horizontal inteligente:** se elige la escala con la que `focus` llena el marco. Si la joya es pequeña dentro de la foto, se acerca hasta ×1,5 sobre `cover`, para no pixelar.
2. **Posición individual:** el encuadre se centra en la composición de cada foto, no en el centro geométrico. Además, se garantiza que el núcleo quede dentro del marco. Hay 15 centros de encuadre distintos; no se usa una sola posición para todas.
3. **Foto completa cuando recortar dañaría la joya:**
   - si el margen resultante supera el 20 %, se acerca hacia el núcleo hasta dejarlo en el 20 %, sin cortar nunca el núcleo;
   - el margen restante se rellena con el **color real del borde de la foto**, y el borde de la imagen se funde con una máscara del 7 %. Así parece la misma superficie fotográfica, no una banda.
4. **Fondo difuminado:** solo queda como último recurso, y muy atenuado (opacidad 0,4), para fotos que se suban en el futuro sin encuadre revisado. Hoy no aparece en ninguna foto.

**Reglas fijas del cálculo**
- La foto se dibuja siempre con su proporción natural (ancho/alto mostrado = ancho/alto real).
- Un margen residual de hasta el 4 % se recorta, porque se vería como una franja.

## 3. Ajustes por producto

Columnas de resultado: tarjeta 4:3 en 1440 px, banner en móvil (174×156) y banner en 1440 (504×188). «Llena» significa que la foto ocupa todo el marco; «completa» significa que la joya se conserva entera y queda un margen fundido.

| Producto (tamaño real) | Ajuste | Tarjeta | Banner móvil | Banner 1440 |
|---|---|---|---|---|
| **Brasaletes Diamante** (1600×630, panorámica) | Pulsera tenis centrada; núcleo: tramo central de piedras. | completa · 20 % | completa · 20 % | llena ×1,16 |
| **Aretes Diamante** (1696×603, panorámica) | Ventana sobre los **dos aretes** completos, de arriba abajo. | llena | completa · 8 % | llena |
| **Collar Elena** (1472×696) | Colgante y la «V» de la cadena. | llena | completa · 12 % | completa · 20 % |
| **Pulcera de plata** (1632×639, panorámica; producto del banner) | Placa y eslabones a ambos lados; en marcos estrechos se recortan los extremos de la pulsera. | completa · 20 % | completa · 20 % | llena ×1,14 |
| **Anillo Elegante Solitario / Solitario1** (misma foto, 800×559) | Vitrina de anillos (patrón repetido): recorte leve; los anillos centrales se ven completos. | llena ×1,04 | completa · 13 % | completa · 20 % |
| **Aretes Aro Medianos / Aretes Gota Elegantes** (misma foto, 800×533) | Ambos aretes **ampliados** (antes eran pequeños en un fondo blanco). | llena ×1,47 | llena ×1,28 | completa · 18 % |
| **Pulsera Eslabones Gruesos** (800×800) | Pulsera en la muñeca, ampliada, con parte del brazo. | llena ×1,36 | llena ×1,43 | completa · 20 % |
| **Collar Cadena Oro Delicado** (800×1200, retrato) | Rostro y collares sobre el pecho; se descartan las escaleras. | llena ×1,19 | llena ×1,42 | completa · 20 % |
| **Collar Perlas Clásico** (800×733) | Collar completo con todos sus dijes, con aire debajo del dije inferior. | llena | llena ×1,19 | completa · 48 % |
| **Pulsera Diamantes Premium** (800×1195, vertical) | Muñeca con la pulsera y el antebrazo. | llena ×1,07 | llena ×1,28 | completa · 20 % |
| **Cadena Plata Para Él** (800×1200, vertical oscura) | Mano y pulsera; se elimina el fondo negro sobrante (antes, foto vertical con bandas difuminadas). | llena | llena | completa · 20 % |
| **Reloj Clásico Premium** (800×533) | Esfera completa y parte del brazalete. | llena | llena | completa · 38 % |
| **Pulsera Baby Premium** (800×1000, retrato) | Bebé con su pulsera, la madre y la muñeca del bebé. | llena | llena ×1,11 | completa · 49 % |
| **Pulsera Cuero Masculina** (800×533) | Pulsera de cuero y reloj, ampliados. | llena ×1,33 | llena ×1,33 | completa · 20 % |
| **Anillo Oro Rosa Moderno** (800×640) | Manos con los anillos, pulsera y collar. | llena ×1,04 | llena ×1,09 | completa · 22 % |

La tabla completa se genera con `scripts/layout-table.mts` (salida en `layout-table.md`).

## 4. Casos donde se conservó la joya completa
- **En tarjetas:** solo **Brasaletes Diamante** y **Pulcera de plata**. Son panorámicas de casi 2,5:1, y llenar un marco 4:3 obligaría a cortar más de la mitad de la pulsera. Se acercan hasta dejar un margen del 20 % (10 % arriba y 10 % abajo), relleno con el lavanda o el gris del propio fondo de estudio y fundido con la foto. En las capturas no se percibe como banda. Las otras 15 fotos llenan la tarjeta.
- **En el banner (marco de 2,7:1 en escritorio):** las fotos verticales o cuadradas no pueden llenarlo sin cortar la joya, así que se conservan completas con margen fundido. Solo afecta al banner cuando el producto más reciente tenga una foto así. El producto actual, Pulcera de plata, **llena** el banner en 1440 y conserva un margen del 20 % en móvil, 768 y 1024.

## 5. Capturas antes y después
Carpeta `evidencias-visual-actuales/refinamiento-fotografias/`:
- `antes/` y `despues/`: `catalogo-{360,390,430,768,1024,1440}.png` (pantalla) y `…-completo.png` (página completa con las 17 tarjetas).
- `revision/`: las fotos originales con cuadrícula, usadas para definir las áreas.
- `scripts/`: los scripts de QA y su salida completa.

**Diferencias visibles**

| Antes | Después |
|---|---|
| 52 apariciones con fondo difuminado en los 6 anchos (aretes panorámicos, collares, pulseras verticales, banner). | 0 apariciones con difuminado. |
| Aretes Aro y Gota pequeños sobre un fondo blanco grande. | Aretes ampliados. |
| Cadena Plata Para Él como una franja central entre bandas oscuras difuminadas. | Mano y pulsera llenan la tarjeta. |
| Pulsera del banner pequeña, con bandas grises arriba y abajo. | La pulsera ocupa el recuadro. |

## 6. Pruebas ejecutadas

| Prueba | Resultado |
|---|---|
| Vitest, suite completa | **17 archivos, 410/410 aprobadas** |
| `ProductPhoto.test.tsx` | 105 pruebas (detalle abajo) |
| TypeScript estricto | exit 0 |
| Build de Vite (al scratchpad, no a `dist/`) | correcto |
| QA en navegador, 6 anchos, datos reales (detalle abajo) | ver tabla |

**Detalle de `ProductPhoto.test.tsx`** (cada foto real × 6 marcos reales):
- proporción natural intacta;
- núcleo de la joya visible en más del 98 %;
- sin huecos en el eje en que la foto sobra;
- acercamiento acotado;
- margen de tarjeta ≤ 20 % salvo excepción justificada;
- ambos aretes de Aretes Diamante visibles y llenando la tarjeta;
- acercamiento de joyas pequeñas;
- foto en caché encuadrada correctamente;
- margen relleno con los colores del borde y sin `img` difuminada;
- encuadre general para fotos sin revisar.

**QA en navegador:**
- **Desbordamiento:** `overflowX` es 0 en todos los anchos.
- **Fotos:** 18 de 18 usan encuadre individual (17 tarjetas y el banner), sin difuminado.
- **Deformación:** desviación máxima de proporción del 0,55 %, atribuible al redondeo a píxeles enteros de `offsetWidth`.
- **Tarjetas:** mantienen la proporción 4:3 (marcos de 166×125 a 276×207).
- **Precios y carrito:** S/, US$ y botón de carrito activo en 17/17 tarjetas.
- **Banner:** diseño sin cambios.
- **Consola:** solo el 404 preexistente del favicon.

**Revisión visual:** se abrieron y revisaron las capturas de 390 (completa), 768, 1024 y 1440 (completa). Las de 360 y 430 se verificaron con las mediciones del DOM.

## 7. Limitaciones restantes
1. **Fotos nuevas:**
   - una foto que se suba más adelante no tendrá encuadre revisado: usará el encuadre general (margen moderado alrededor del centro) y, si queda margen, el fondo difuminado atenuado;
   - para que encaje como las demás, hay que añadir su entrada en `photoFraming.ts`. No se automatizó la detección de la joya, porque leer píxeles exige CORS en las imágenes y no se quiso cambiar cómo se cargan.
2. **Panorámicas en tarjeta:** Brasaletes Diamante y Pulcera de plata recortan ligeramente los extremos de la pulsera y conservan un margen fundido del 20 %. Es el compromiso elegido entre presencia y conservar la joya. Si se prefiere la pulsera 100 % completa, basta ampliar su `core`.
3. **Banner muy ancho (2,7:1, escritorio):** con fotos verticales o cuadradas queda margen fundido (hasta 49 % en Pulsera Baby). No afecta al producto actual del banner.
4. **Fotos de mayor resolución:** las de Unsplash pesan 800 px; los acercamientos de hasta ×1,5 en tarjetas de escritorio pueden verse algo suaves en pantallas de alta densidad. Subir fotos más grandes lo resolvería.
5. **Imagen de referencia:** no se recibió. Si se comparte, se pueden afinar las posiciones contra ella.

## 8. Confirmaciones
- No se ejecutó SQL ni se modificaron productos, datos ni URL de imágenes.
- No se desplegó ni se tocó producción ni las variables de entorno.
- No se hicieron commits ni push, no se tocó `dist/` y no se añadieron dependencias.
- El servidor de preview local se detuvo al terminar.

## 9. Veredicto

**APROBADO PARA REVISIÓN VISUAL**
