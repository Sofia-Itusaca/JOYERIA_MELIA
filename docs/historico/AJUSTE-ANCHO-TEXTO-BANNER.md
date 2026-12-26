# Ajuste del ancho del texto del banner en desktop — Joyas Meliá

**Fecha:** 2026-12-25
**Rama:** `fase-2-auth` (sin commits nuevos)

> La captura de referencia con el espacio señalado no llegó en este mensaje. El ajuste se hizo a partir de la descripción y de mediciones en el navegador.

## 1. Causa
La columna de texto del banner ya disponía de 390, 499 y 567 px (en 1024, 1280 y 1440). Sin embargo, la descripción estaba limitada a `max-w-[32ch]` (291 px), así que:
- se partía en dos líneas aunque cupiera en una;
- el bloque de texto quedaba estrecho;
- quedaba un hueco hasta la fotografía de 114 px (1024), 207 px (1280) y 275 px (1440).

## 2. Cambio realizado
Solo en `src/app/components/shop/NoveltyBanner.tsx`, y solo desde 1024 px (`lg:`):

| Cambio | Antes | Después |
|---|---|---|
| Ancho máximo de la descripción | 32ch (291 px) | `lg:max-w-[52ch]` (474 px), limitado por la columna |
| Corte de líneas de la descripción | normal | `lg:text-pretty`: evita una última línea con una sola palabra |
| Sangría izquierda del texto en ≥1280 | 48 px (`xl:pl-12`) | 32 px, la misma que ya tenía 1024 (`lg:pl-8`) |

**Por qué no se tocaron las columnas ni el espacio entre ellas:** cambiar la proporción de la rejilla o su separación habría alterado el tamaño de la foto. Se mantienen igual, así que la foto conserva **exactamente** su tamaño y su posición.

**No cambian:** tamaños de letra, tipografías, colores, textos, botón, altura del banner ni fotografía. Tampoco cambian el móvil ni la tableta (768): las medidas de 360, 390, 430 y 768 son idénticas a las del «antes».

## 3. Resultado medido (navegador, build local, datos reales)

| Ancho | Columna de texto | Descripción: ancho / líneas (antes → después) | Hueco texto → foto (antes → después) | Foto (antes = después) | Fuentes y botón | Solape |
|---|---|---|---|---|---|---|
| 1024 | 390 | 291 px / 2 → 358 px / 2 (primera línea mucho más larga) | 114 → **32 px** | 528×220, x = 455 | sin cambios | no |
| 1280 | 499 | 291 px / 2 → 467 px / **1** | 207 → **32 px** | 675×248, x = 564 | sin cambios | no |
| 1440 | 567 | 291 px / 2 → 474 px / **1** | 275 → **100 px** | 767×248, x = 632 | sin cambios | no |
| 360–768 | igual | igual | igual | igual | igual | no |

**Separación con la foto:** el texto nunca se acerca a menos de 32 px de la fotografía (24 px del espacio entre columnas y al menos 8 px de holgura en la columna). No hay superposición ni desbordamiento horizontal en ningún ancho.

**Valores que se mantienen idénticos en todos los anchos:**
- fuentes: «NUEVA COLECCIÓN» 11 px, «Elegancia» 35,2/41,6 px, «atemporal» 42,4/49,6 px, descripción 14,5 px;
- botón: 192×40;
- altura del banner: 254 px en 1024 y 282 px en 1280 y 1440.

## 4. Pruebas
| Prueba | Resultado |
|---|---|
| Vitest (suite completa) | 18 archivos, **424/424 aprobadas** |
| TypeScript estricto | exit 0 |
| Build de Vite (al scratchpad, no a `dist/`) | correcto |
| Medición del banner en navegador (360, 390, 430, 768, 1024, 1280, 1440) | ver tabla |
| Consola del navegador | sin errores |
| Revisión visual de las capturas antes/después en 1024, 1280 y 1440 | hecha |

## 5. Capturas
Carpeta `evidencias-visual-actuales/ajuste-ancho-texto-banner/`:
- `comparacion-1024-1280-1440.png`: antes y después en una sola imagen.
- `antes/` y `despues/`: `banner-{360,390,430,768,1024,1280,1440}.png`.
- `scripts/`: el script de medición y sus salidas.

## 6. Observaciones
- **1024 px:** la descripción sigue en dos líneas, porque en una necesita 459 px y la columna ofrece 358 sin reducir la foto. Ahora la primera línea llega a «…hacen especiales» y la segunda es «tus momentos».
- **1280 y 1440:** el bloque de texto empieza 16 px más a la izquierda (32 px en lugar de 48), igual que en 1024. Así la descripción cabe en una línea en 1280 con holgura y queda alineado en todos los anchos de escritorio.
- **Archivo modificado:** solo `NoveltyBanner.tsx`.
- **Sin cambios:** catálogo, tarjetas, fotografías y encuadres, carrito, perfil, filtros, precios y novedades.
- **Verificado:** `dist/` sin cambios y hashes de las propuestas SQL (G1, G2, N1) intactos.
- No se ejecutó SQL, no se modificó Supabase, no se desplegó ni se hizo commit o push. El preview local se detuvo.

## 7. Veredicto

**APROBADO PARA REVISIÓN VISUAL**
