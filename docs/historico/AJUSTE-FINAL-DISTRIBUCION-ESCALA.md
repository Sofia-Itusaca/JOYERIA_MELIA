# Ajuste final de distribución desktop y escala móvil — Joyas Meliá

Fecha: 2026-12-25 · Rama `fase-2-auth` · sin commits nuevos.

> **Referencia:** las dos capturas de referencia del propietario no llegaron en este mensaje. Se aplicaron los tres cambios tal como se describen por escrito.

## 1. Cambios realizados

### 1.1 PC y laptop: distribución vertical
**Orden en todos los tamaños:**
1. Encabezado.
2. Banner en su propia fila, a todo el ancho.
3. Buscador debajo del banner, a todo el ancho.
4. Categorías.
5. Catálogo, con la barra lateral de filtros en escritorio.

**Antes,** en ≥1024 px, el banner y un buscador de 384 px compartían fila. **Ahora** el buscador mide 976, 1232 y 1392 px en 1024, 1280 y 1440, respectivamente.

**Adaptación del banner al ancho completo.** No cambian colores, textos, tipografías, el botón ni la fotografía. Solo cambian proporciones:

| Elemento | Valor en escritorio |
|---|---|
| Columnas (texto / foto) | 0,85 / 1,15 |
| Relleno interior | 16 px |
| Sangría del texto | 32 px (48 px en ≥1280) |
| Altura de la foto | 220 px en 1024, 248 px en ≥1280 |

- Sin este ajuste, la foto quedaría como una franja muy alargada.
- La foto se encuadra con el sistema individual ya aprobado (`photoFraming.ts`, sin cambios), que se recalcula solo para el nuevo tamaño del recuadro. La Pulcera de plata llena el recuadro.
- En ≥1280 px el título pasa de 35,2/42,4 px a 41,6/49,6 px («Elegancia» / «atemporal»), y la descripción de 13,5 a 14,5 px. Mismas fuentes, pesos y colores; solo un tamaño proporcional al nuevo espacio.

### 1.2 Móvil: escala más compacta
Aplica solo por debajo de 640 px. En tablet y escritorio no cambia nada (768 px queda idéntico al «antes»).

| Elemento (en 390 px) | Antes | Después |
|---|---|---|
| «NUEVA COLECCIÓN» | 10 px | 9 px (8,5 px en 360) |
| «Elegancia» / «atemporal» | 22,4 / 27,2 px | 20 / 24 px (18,4 / 22,4 en 360; 21,6 / 26,4 en 430) |
| Descripción | 11,5 px | 11 px (10,5 en 360) |
| Botón «Explorar colección» | 36 px de alto, 11,5 px | 32 px de alto, 11 px |
| Foto del banner | 174×156 | 177×132 (124 de alto en 360, 140 en 430) |
| Alto total del banner | 199 px | 171 px |
| Buscador (alto / texto) | 44 px / 15 px | 40 px / 14 px |
| Botón «Filtrar» | 44 px de alto, 14 px | 40 px de alto, 13 px |
| Chips de categorías | 36 px de alto, 13 px | 32 px de alto, 12 px, icono de 14 px |
| Nombre de producto | 13 px, cortado con «…» | 12 px, **hasta 2 líneas, sin cortes** |
| Precio S/ | 15–16 px | 14 px; US$ se mantiene en 11 px |
| Espaciado y márgenes | — | menos separación entre bloques, radios del banner 20 px |
| Inicio de la primera tarjeta | 399 px desde arriba | **349 px** (50 px antes) |

**Se mantiene:**
- 2 columnas y fotos horizontales 4:3;
- favorito (32 px) y carrito (36 px), con tamaño táctil suficiente;
- precios S/ y US$;
- encuadres individuales de las 17 fotos.

### 1.3 Chip «Novedades» eliminado
- La fila de categorías ya no tiene el chip «Novedades».
- Las novedades se abren solo desde «Explorar colección».
- **Se conservan sin cambios:** la regla de 45 días, las etiquetas «Nuevo», el producto más reciente del banner, la vista `?vista=novedades`, los filtros y el estado vacío con «Ver toda la colección».
- **Vuelta al catálogo completo desde la vista de novedades:** el logotipo de la cabecera y el enlace del pie (`FullCatalogLink`, ya existentes) abren el catálogo completo y reinician los filtros. Verificado en el navegador: se pasa de 4 a 17 tarjetas.

## 2. Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/app/pages/CatalogPage.tsx` | Distribución vertical; escala móvil del buscador, «Filtrar», chips, nombres, precios y espaciado; retirada del chip «Novedades». |
| `src/app/components/shop/NoveltyBanner.tsx` | Escala móvil y proporciones del banner a ancho completo. Mismos textos, colores, tipografías y botón. |
| `src/app/pages/catalogNovelties.test.tsx` | Pruebas actualizadas: sin chip, acceso solo por «Explorar colección», regreso como lo hace el logotipo. |

**Sin cambios:**
- encuadres (`photoFraming.ts`, `ProductPhoto.tsx`);
- cabecera, iconos del carrito, contador turquesa, navegación inferior, filtros y pie;
- `novelty.ts` (45 días), precios y lógica USD/PEN;
- datos y Supabase;
- propuestas SQL: hashes G1, G2 y N1 sin cambios;
- `dist/` (`git status dist` vacío).

## 3. Pruebas ejecutadas

| Prueba | Resultado |
|---|---|
| Vitest (suite completa) | **17 archivos, 410/410 aprobadas** |
| TypeScript estricto (`tsc --strict`) | exit 0 |
| Build de Vite (al scratchpad, no a `dist/`) | correcto |

### QA en navegador (preview local, datos reales, 17 productos)

| Ancho | Banner | Buscador | ¿Buscador debajo del banner? | Chip «Novedades» | Columnas | Tarjeta | Nombres o precios cortados | Desborde X |
|---|---|---|---|---|---|---|---|---|
| 360 | 344×165 | 253×40 | sí | no | 2 | 168×212 | 0 (antes 6 nombres) | 0 |
| 390 | 374×171 | 283×40 | sí | no | 2 | 183×223 | 0 (antes 3 nombres) | 0 |
| 430 | 414×160 | 323×40 | sí | no | 2 | 203×238 | 0 | 0 |
| 768 | 736×227 | 634×44 | sí | no | 3 | 237×268 | 0 | 0 |
| 1024 | 976×254 | 976×44 | **sí** (antes, misma fila) | no | 3 | 236×267 | 0 | 0 |
| 1280 | 1232×282 | 1232×44 | **sí** (antes, misma fila) | no | 4 | 238×268 | 0 | 0 |
| 1440 | 1392×282 | 1392×44 | **sí** (antes, misma fila) | no | 4 | 278×298 | 0 | 0 |

En todos los anchos, las categorías quedan debajo del buscador.

**Pruebas funcionales (390 y 1440):**
- «Explorar colección» abre `#/catalogo?vista=novedades` con las 4 novedades reales: Pulcera de plata, Aretes Diamante, Brasaletes Diamante y Collar Elena.
- El logotipo devuelve a `#/catalogo` con los 17 productos.
- El favorito cambia de `false` a `true`.
- **Carrito:**
  - en 1440, «Abrir carrito (2 productos)»;
  - en 390, «Abrir carrito (1 productos)», con la barra inferior Inicio · Perfil · Carrito con contador.
  - En 390 la segunda tarjeta era un producto con 2 materiales: abre la hoja de elección de material, que la QA cerró sin confirmar. Es el comportamiento existente, no un fallo.
- **Consola:** solo el 404 preexistente del favicon.

**Revisión visual:** abrí y revisé las capturas de 360, 390, 1024, 1440 y `carrito-390`. El resto se verificó con mediciones del DOM.

## 4. Capturas
Carpeta `evidencias-visual-actuales/ajuste-distribucion-escala/`:
- `antes/`:
  - `catalogo-{360,390,430,768,1024,1280,1440}.png`;
  - `catalogo-{390,1024,1440}-completo.png`.
- `despues/`:
  - las mismas capturas que en `antes/`;
  - `novedades-{390,1440}.png`;
  - `carrito-{390,1440}.png`.
- `scripts/`: `qa-dist.mjs`, `sum.cjs` y las salidas completas de antes y después.

**Comparación rápida**
- **Escritorio:** antes, banner y buscador compartían fila, con el buscador de 384 px a la derecha. Ahora el banner tiene fila propia y el buscador ocupa todo el ancho debajo.
- **Móvil:** el banner baja de 199 a 171 px de alto, la cabecera del catálogo es unos 50 px más corta, los textos son algo menores y los nombres ya no se cortan.
- **Categorías:** sin «Novedades».

## 5. Problemas pendientes
1. **Zoom en iOS:** el texto del buscador en móvil es de 14 px. iOS Safari amplía la página al enfocar campos de menos de 16 px; ya ocurría antes, con 15 px. Si molesta, la solución es dejarlo en 16 px, a costa de algo de compacidad.
2. **Indicador de la vista de novedades:** sin el chip, la vista ya no tiene un indicador visible. Se reconoce por las 4 tarjetas «Nuevo» y por el título oculto para lectores de pantalla. Para volver se usa el logotipo o el pie. Si el propietario quiere un indicador discreto (por ejemplo, un enlace «Ver todo»), habría que definirlo.
3. **Altura de las tarjetas en móvil:** reservar 2 líneas para el nombre las hace unos 11 px más altas, pero la página en conjunto empieza 50 px antes.
4. **Imágenes de referencia:** no se recibieron. Pueden afinarse los tamaños contra ellas si se comparten.

## 6. Confirmaciones
- No se ejecutó SQL ni se modificaron productos ni datos de Supabase.
- No cambiaron precios, la lógica USD/PEN ni la regla de 45 días.
- No se tocaron las propuestas SQL ni las variables de entorno.
- No se desplegó ni se hicieron commits, push o merge, y no se tocó `dist/`.
- El servidor de preview local se detuvo al terminar.

## 7. Veredicto

**APROBADO PARA REVISIÓN VISUAL**
