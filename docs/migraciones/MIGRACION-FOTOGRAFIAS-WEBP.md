# Joyas Meliá — Migración de las fotografías de Storage a WebP

**Fecha:** 26-12-2026 · **Rama:** `fase-2-auth` · **Dominio de Supabase enmascarado:** `<proyecto>.supabase.co`

## Estado: MIGRACIÓN **NO COMPLETADA** (fase 2 terminada: 6 de 6 WebP subidas y verificadas)

**Plan vigente** (decidido el 26-12-2026): migrar **6 fotografías** con nombre UUID, que suman **10 referencias** en 5 productos. Las **2 fotografías de PROD013 con nombre antiguo** (`1789704548898-photo-…` y `1789704551606-photo-…`) **se quedan en JPEG**: no se renombran, no se sube su WebP y no se cambia `photoFraming.ts`. Las secciones 1 a 11 describen la auditoría inicial, planteada para 8 fotos; donde hablan de 8 fotos o 13 referencias, prevalece este plan.

| Fase | Estado |
|---|---|
| 1. Auditoría previa | ✔ **Completada** (§1–§5). |
| 2. Subida de las WebP | ✔ **Completada: 6 de 6 subidas y verificadas** (§12 y §13). Respuesta 200, `image/webp`, hash idéntico al local y se ven. |
| 3. SQL de referencias | ✔ **Ajustado a 6 fotos y 10 referencias**, y probado de nuevo en una copia local (§13.4). **No ejecutado en Supabase.** Espera tu autorización. |
| 4. Eliminación de originales | ⏸ **Pendiente.** Los 8 JPEG siguen en Storage, intactos. En la fase 4 solo se borrarían los 6 migrados; los 2 antiguos se quedan siempre. |

**Situación actual de los productos:** las 13 referencias siguen apuntando a los JPEG originales y la tienda funciona igual que antes. Las 6 WebP ya están en Storage, pero ningún producto las usa todavía.

---

## 13. Subida de las 5 WebP restantes (26-12-2026, 18:45 UTC)

### 13.1 Método

- Mismo procedimiento que en la §12.1:
  - navegador Chromium **visible** con perfil temporal;
  - **inicio de sesión manual** del propietario, sin interceptar `/auth/*`;
  - `current_user_is_admin()` devolvió `true` a las 18:45:55;
  - `upload(<nombre exacto>, …, { contentType: 'image/webp', cacheControl: '31536000', upsert: false })` con la sesión de la app, una foto cada vez, comprobando antes que no existía.
- El script y su filtro de red se limitaron a los **5 nombres** pendientes:
  - **no** incluía `2b75…webp` (ya subida en la §12), así que no se volvió a subir;
  - **no** incluía las 2 fotos con nombre antiguo.
- Antes de abrir el navegador se comprobó el SHA-256 de los 5 archivos locales: los 5 coinciden con la auditoría.
- **Peticiones bloqueadas: 0. Escrituras: 5**, una por archivo y nada más.
- La sesión se cerró solo en el perfil temporal y la ventana se cerró.

**Sin `service_role`, sin tokens privados y sin SQL.**

### 13.2 Resultado de cada subida

| Archivo | ¿Existía antes? | Resultado | Respuesta pública | SHA-256 local = público | Dimensiones | Se ve |
|---|---|---|---|---|---|---|
| `4601d20d-824a-4b22-bd1a-b0ff61886437.webp` | No (400) | ✔ SUBIDO Y VERIFICADO | 200 · `image/webp` · `public, max-age=31536000` · 53 124 B | ✔ `d4aa3c9f…a78c0` | 1200×613 | ✔ |
| `4b4217bd-8fff-4f50-968e-f41fea826734.webp` | No (400) | ✔ SUBIDO Y VERIFICADO | 200 · `image/webp` · 49 802 B | ✔ `2917b3ff…76db3` | 1200×606 | ✔ |
| `e27cb693-9663-4ea5-9ae5-feae2e00b733.webp` | No (400) | ✔ SUBIDO Y VERIFICADO | 200 · `image/webp` · 53 284 B | ✔ `16b292b9…6afb` | 1200×567 | ✔ |
| `e8a0a66b-df63-4557-910b-b8605d2c50dc.webp` | No (400) | ✔ SUBIDO Y VERIFICADO | 200 · `image/webp` · 53 202 B | ✔ `c7ed3097…d85` | 1200×473 | ✔ |
| `13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.webp` | No (400) | ✔ SUBIDO Y VERIFICADO | 200 · `image/webp` · 60 750 B | ✔ `64c5f5ce…d89d` | 1200×470 | ✔ |

Los hashes completos están en la tabla de la §12.2. No hubo errores.

### 13.3 Verificación final de las 6 WebP (solo lectura, tras la subida)

| # | Producto | Ruta en Storage | URL pública | Estado | Hash = local | Original JPEG |
|---|---|---|---|---|---|---|
| 1 | PROD017 Aretes Diamante | `products/2b75fb86-4c2f-4875-8204-08e6f6357b7e.webp` | `https://<proyecto>.supabase.co/storage/v1/object/public/products/2b75fb86-4c2f-4875-8204-08e6f6357b7e.webp` | 200 `image/webp` · 1200×427 · se ve | ✔ | 200, intacto |
| 2 | PROD013 (gold 2.ª) | `products/4601d20d-824a-4b22-bd1a-b0ff61886437.webp` | `…/object/public/products/4601d20d-824a-4b22-bd1a-b0ff61886437.webp` | 200 `image/webp` · 1200×613 · se ve | ✔ | 200, intacto |
| 3 | PROD013 (silver 2.ª) | `products/4b4217bd-8fff-4f50-968e-f41fea826734.webp` | `…/object/public/products/4b4217bd-8fff-4f50-968e-f41fea826734.webp` | 200 `image/webp` · 1200×606 · se ve | ✔ | 200, intacto |
| 4 | PROD015 Collar Elena | `products/e27cb693-9663-4ea5-9ae5-feae2e00b733.webp` | `…/object/public/products/e27cb693-9663-4ea5-9ae5-feae2e00b733.webp` | 200 `image/webp` · 1200×567 · se ve | ✔ | 200, intacto |
| 5 | PROD016 Brasaletes Diamante | `products/e8a0a66b-df63-4557-910b-b8605d2c50dc.webp` | `…/object/public/products/e8a0a66b-df63-4557-910b-b8605d2c50dc.webp` | 200 `image/webp` · 1200×473 · se ve | ✔ | 200, intacto |
| 6 | PROD018 Pulsera de plata | `products/13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.webp` | `…/object/public/products/13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.webp` | 200 `image/webp` · 1200×470 · se ve | ✔ | 200, intacto |

**Fotos que se quedan en JPEG:**

| Archivo | Estado |
|---|---|
| `1789704548898-photo-1758995116142-c626a962a682.jpg` | 200, en uso por PROD013 (`image`, `materials[gold][0]`). Su WebP no existe (400) y no se subirá. |
| `1789704551606-photo-1633934542430-0905ccb5f050.jpg` | 200, en uso por PROD013 (`materials[silver][0]`). Su WebP no existe (400) y no se subirá. |

**Estado general:**

- **Referencias:** 18 productos y 32 referencias, igual que antes. **Las 13 referencias siguen en JPEG** y ningún producto usa aún una WebP de esta migración.
- **SQL:** **no se ha ejecutado ninguno.**
- **JPEG originales:** **los 8 intactos.**

**Peso de las 6 fotografías migradas:**

| Producto | Original | WebP | Ahorro |
|---|---|---|---|
| PROD017 Aretes Diamante | 446,3 KB | 47,8 KB | −89,3 % |
| PROD013 · `4601d20d` | 403,5 KB | 51,9 KB | −87,1 % |
| PROD013 · `4b4217bd` | 390,3 KB | 48,6 KB | −87,5 % |
| PROD015 Collar Elena | 416,6 KB | 52,0 KB | −87,5 % |
| PROD016 Brasaletes Diamante | 441,7 KB | 52,0 KB | −88,2 % |
| PROD018 Pulsera de plata | 462,4 KB | 59,3 KB | −87,2 % |
| **Total** | **2560,8 KB** (2 622 301 B) | **311,6 KB** (319 116 B) | **−2249,2 KB (−87,8 %)** |

**Espacio en Storage de estas 8 fotos:**

| Momento | Contenido | Espacio |
|---|---|---|
| Antes de la migración | 8 JPEG | 2723,2 KB |
| Ahora | 8 JPEG + 6 WebP | 3034,8 KB, temporalmente |
| Tras las fases 3 y 4 | 6 WebP + 2 JPEG antiguos | **474,0 KB (−82,6 %)** |

### 13.4 SQL ajustado (NO ejecutado)

Los tres archivos de `supabase/propuestas/` se han ajustado:

| Archivo | Cambio |
|---|---|
| `M1-fotos-webp-referencias.PROPUESTA-NO-EJECUTADA.sql` | Lista de 6 fotos; comprobaciones previa y posterior con **10** referencias; nota en la cabecera de que las 2 fotos antiguas se quedan en JPEG. **Comprobación posterior reforzada** (la actualización y la comprobación previa no cambian): compara todas las referencias por producto, ámbito, posición del material, tipo, posición de la foto y URL, y exige que cada foto antigua de PROD013 conserve exactamente sus referencias (2 y 1). La versión anterior comparaba solo producto y URL, y no detectaba ni un cambio de orden de fotos ni un intercambio de materiales del mismo tipo (pruebas 4 y 5). Probada en 13 casos con PGlite. |
| `M1-fotos-webp-referencias.VERIFICACION.sql` | 6 fotos; esperado antes: 10 «jpg (original)»; después: 10 «webp (migrada)» |
| `M1-fotos-webp-referencias.REVERSION-NO-EJECUTADA.sql` | 6 fotos y 10 referencias; lista de las 6 URL originales. **Reforzada** con comprobaciones equivalentes a la propuesta principal: previa (10 `.webp` solo en los 5 SKU, 0 `.jpg` de las 6 fotos, 3 referencias antiguas de PROD013 presentes) y posterior (comparación completa de todas las referencias, y las 3 antiguas idénticas). **Segunda revisión:** cada foto antigua se comprueba por separado (`1789704548898-…` exactamente 2 referencias y `1789704551606-…` exactamente 1, todas en PROD013, con el mismo producto, ámbito, posiciones y URL tras revertir). Cada referencia se identifica por producto, ámbito (`image`/`materials`), **posición del material en el arreglo**, tipo, posición de la foto y URL. La versión anterior no distinguía dos materiales del mismo tipo: un intercambio entre ellos pasaba la comprobación sin detectarse, como demuestra la prueba 7b. Probada en 15 casos con PGlite. |

**Nueva prueba** en la copia local con PGlite (18 filas reales):

| Caso | Resultado |
|---|---|
| Verificación antes | 10 «jpg (original)» |
| Ejecutar M1 | ✔ Cambian solo PROD013, 015, 016, 017 y 018; **solo cambia la extensión de esas 10 rutas** (comparación completa de la tabla). Las 3 referencias de las 2 fotos antiguas de PROD013 y todas las demás quedan idénticas. |
| Verificación después | 10 «webp (migrada)»: PROD013 `materials[gold][1]` y `materials[silver][1]`; PROD015, 016, 017 y 018 `image` y `materials[silver][0]` |
| Segunda ejecución | ✔ Se cancela («encontrado 0 .jpg … y 10 .webp») sin cambios |
| Estado inesperado | ✔ Se cancela sin cambios |
| Reversión | ✔ La tabla queda **idéntica** a la original |

**Me detengo aquí.** La migración **no está completa**: faltan la ejecución del SQL (fase 3), que haces tú tras autorizarla, y la eliminación de los 6 JPEG migrados (fase 4), que requiere confirmación aparte.

---

## 12. Subida con sesión de administrador en un navegador visible (26-12-2026, 18:42 UTC)

### 12.1 Método

1. Antes de abrir el navegador, el script comprobó que los 8 archivos locales existen y que su SHA-256 coincide con la auditoría (8 de 8).
2. Se abrió un Chromium **visible** con un perfil temporal y la app en local (`http://127.0.0.1:4805/#/login`).
3. **El propietario inició sesión a mano.** Las peticiones de inicio de sesión (`/auth/*`) no se interceptaron ni se registraron. El script nunca leyó la contraseña, el token ni el correo: solo recibió el estado «admin».
4. **Comprobación de administrador:** `current_user_is_admin()` devolvió `true` a las 18:42:27, mediante la misma RPC que usa la app.
5. **Subida:** con el cliente de Supabase de la propia app y esa sesión, `upload(<nombre exacto>, …, { contentType: 'image/webp', cacheControl: '31536000', upsert: false })`, una foto cada vez. Antes de cada una se comprobaba que no existía (`HEAD`).
   - No se usó el formulario «Crear producto» porque volvería a convertir la foto y le pondría un nombre nuevo, y no debía tocarse ningún producto.
6. **Filtro de red** durante toda la sesión: solo permitía lecturas, la RPC de administrador y `POST` a los 8 nombres exactos sin `x-upsert: true`. **Peticiones bloqueadas: 0. Escrituras: 2**, las dos subidas intentadas.
7. Al terminar, la sesión se cerró solo en ese perfil temporal y la ventana se cerró.

**Sin `service_role`, sin tokens privados y sin SQL.**

### 12.2 Resultado de cada subida

| # | Archivo | ¿Existía antes? | Resultado | URL pública | Comprobación |
|---|---|---|---|---|---|
| 1 | `2b75fb86-4c2f-4875-8204-08e6f6357b7e.webp` | No (400) | ✔ **SUBIDO Y VERIFICADO** | `https://<proyecto>.supabase.co/storage/v1/object/public/products/2b75fb86-4c2f-4875-8204-08e6f6357b7e.webp` | 200 · `image/webp` · `public, max-age=31536000` · 48 954 B · SHA-256 `b4427b46…aea8fb9`, **idéntico** al local · 1200×427 · se ve |
| 2 | `1789704548898-photo-1758995116142-c626a962a682.webp` | No (400) | ✖ **RECHAZADO**: «new row violates row-level security policy» | — | Comprobado después: no existe (400) y no quedó ningún archivo a medias |
| 3 | `4601d20d-824a-4b22-bd1a-b0ff61886437.webp` | No (400) | ⏸ No intentado (la subida se detuvo en el error) | — | — |
| 4 | `1789704551606-photo-1633934542430-0905ccb5f050.webp` | No (400) | ⏸ No intentado | — | — |
| 5 | `4b4217bd-8fff-4f50-968e-f41fea826734.webp` | No (400) | ⏸ No intentado | — | — |
| 6 | `e27cb693-9663-4ea5-9ae5-feae2e00b733.webp` | No (400) | ⏸ No intentado | — | — |
| 7 | `e8a0a66b-df63-4557-910b-b8605d2c50dc.webp` | No (400) | ⏸ No intentado | — | — |
| 8 | `13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.webp` | No (400) | ⏸ No intentado | — | — |

**Hashes locales (SHA-256), idénticos a los de la auditoría:**

| Archivo | SHA-256 | Peso |
|---|---|---|
| `2b75fb86-….webp` | `b4427b46657879519f7c4d6c86cdeea80e2ec64a56dd14bbb420cc2e9aea8fb9` | 48 954 B |
| `1789704548898-….webp` | `d03dcfc1cd3e3e481a561a12f9e8e1fd035e81012ee34a1f641da37aa85dbec6` | 67 594 B |
| `4601d20d-….webp` | `d4aa3c9f8b57f2f46237b217cccedd2414f32866f117a7d14cb1e88ca31a78c0` | 53 124 B |
| `1789704551606-….webp` | `dff3fd09a298b0199360950b8bae407f479e692ac99e5690f09eb9a59dcfb30f` | 51 894 B |
| `4b4217bd-….webp` | `2917b3ff227a449a408e75e393454d5b068befda3f02c65ceb109947e2376db3` | 49 802 B |
| `e27cb693-….webp` | `16b292b97dc21e1a5b6f60452395aa59c57f922fbe694ebb4e4d01b462eb6afb` | 53 284 B |
| `e8a0a66b-….webp` | `c7ed309774bb9b8d9359fd6d345ab6246ee69a4b0b3e73d64e69de7912356d85` | 53 202 B |
| `13ba5b82-….webp` | `64c5f5ce58843eff01fc8bab40a98db2677dcdab3f7cd5f2ed83fadbeacbd89d` | 60 750 B |

Los pesos de los originales están en la §3.

### 12.3 Causa del error

- La política de subida al bucket `products` (propuesta F1, `supabase/propuestas/F1-storage-politicas.PROPUESTA-NO-EJECUTADA.sql`, líneas 84–99) solo admite nombres con este patrón:
  ```
  name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  ```
- El rechazo real coincide con esa propuesta, aunque no he consultado las políticas en producción porque eso requiere SQL.
- **6 de los 8 archivos cumplen el patrón** (nombre UUID) y deberían poder subirse igual que el n.º 1.
- **2 no lo cumplen**, porque conservan un nombre anterior a F1:
  - `1789704548898-photo-1758995116142-c626a962a682.webp` (PROD013, `image` + `materials[gold][0]`): 88,6 → 66,0 KB;
  - `1789704551606-photo-1633934542430-0905ccb5f050.webp` (PROD013, `materials[silver][0]`): 73,7 → 50,7 KB.
- Con su nombre exacto **no se pueden subir sin cambiar la política**, y eso está prohibido. No he buscado ninguna otra vía.

### 12.4 Estado verificado después del error (solo lectura)

- **WebP en Storage:** 1 de 8 (`2b75…webp`, 200, mismo hash, se ve). Las otras 7 responden 400.
- **JPEG originales:** **los 8 intactos** (200).
- **Referencias:** **las 13 sin cambios** y siguen apuntando a los JPEG. 18 productos y 32 referencias, igual que antes. Ninguna referencia usa todavía la WebP subida.
- **SQL:** **no se ha ejecutado ninguno.** Tampoco se han modificado políticas, el bucket, el optimizador ni `dist/`, y no ha habido despliegue ni commit.

### 12.5 Decisión (resuelta: ver §13)

Elegiste subir las 5 WebP con nombre UUID que faltaban y dejar en JPEG las 2 fotos con nombre antiguo. Opciones que se plantearon:

1. **Las 6 fotos con nombre UUID:** hace falta volver a abrir el navegador visible y que inicies sesión otra vez, para subir las 5 que faltan con el mismo procedimiento. El script, sin cambios, salta la que ya existe y se detiene si alguna existe o falla.
2. **Las 2 fotos con nombre antiguo.** Opciones:
   - **a) (recomendada) Dejarlas en JPEG.** Son las más pequeñas y la migración solo ahorraría 45,6 KB en total. No hay que tocar políticas, nombres ni código. El SQL se ajustaría a 6 fotos y 10 referencias en los mismos 5 productos.
   - **b) Subirlas con un nombre UUID nuevo.** Obliga a cambiar el SQL para esas 2 rutas. Además, su encuadre (`photoKey` `photo-1758995116142-c626a962a682` y `photo-1633934542430-0905ccb5f050`) dejaría de aplicarse salvo que se añadan las claves nuevas en `photoFraming.ts`, lo que supone un cambio de código.
   - Cambiar la política para admitir esos nombres **no es una opción**: está prohibido.

---

## 1. Inventario de las fotografías originales

Datos leídos de producción el 26-12-2026 a las 13:30 (solo lectura). El filtro de seguridad no bloqueó ninguna petición porque no hubo ninguna escritura.

| # | Objeto en el bucket `products` | Producto (SKU) | Referencias | Formato | Dimensiones | Peso |
|---|---|---|---|---|---|---|
| 1 | `2b75fb86-4c2f-4875-8204-08e6f6357b7e.jpg` | Aretes Diamante (PROD017) | `image`, `materials[silver][0]` | JPEG | 1696×603 | 456 962 B |
| 2 | `1789704548898-photo-1758995116142-c626a962a682.jpg` | Anillo Elegante Solitario1 (PROD013) | `image`, `materials[gold][0]` | JPEG | 800×559 | 90 771 B |
| 3 | `4601d20d-824a-4b22-bd1a-b0ff61886437.jpg` | Anillo Elegante Solitario1 (PROD013) | `materials[gold][1]` | JPEG | 1379×704 | 413 182 B |
| 4 | `1789704551606-photo-1633934542430-0905ccb5f050.jpg` | Anillo Elegante Solitario1 (PROD013) | `materials[silver][0]` | JPEG | 800×640 | 75 436 B |
| 5 | `4b4217bd-8fff-4f50-968e-f41fea826734.jpg` | Anillo Elegante Solitario1 (PROD013) | `materials[silver][1]` | JPEG | 1393×704 | 399 681 B |
| 6 | `e27cb693-9663-4ea5-9ae5-feae2e00b733.jpg` | Collar Elena (PROD015) | `image`, `materials[silver][0]` | JPEG | 1472×696 | 426 601 B |
| 7 | `e8a0a66b-df63-4557-910b-b8605d2c50dc.jpg` | Brasaletes Diamante (PROD016) | `image`, `materials[silver][0]` | JPEG | 1600×630 | 452 327 B |
| 8 | `13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.jpg` | Pulsera de plata (PROD018) | `image`, `materials[silver][0]` | JPEG | 1632×639 | 473 548 B |

- **13 referencias en 5 productos.** Ninguna de estas fotos la usa otro producto.
- Todas las URL guardadas coinciden exactamente con `https://<proyecto>.supabase.co/storage/v1/object/public/products/<archivo>` (comprobado).

**Cambio respecto a la auditoría anterior:** ahora hay **18 productos y 32 referencias** (antes 17 y 30). El producto nuevo es **PROD019 «doble»**, creado el 26-12-2026 a las 18:28, con la foto `4ef8b695-8d82-40bc-b844-502224f4522e.webp`. Ya está en WebP: se subió con el optimizador nuevo. **No forma parte de esta migración** y el SQL no lo toca.

## 2. Correspondencia entre originales y WebP

| # | Original en Storage | WebP local (`S:\PROYECTOS\Joyas-Melia-optimizacion-imagenes-prueba\optimizadas\`) | ¿Mismo original? | WebP válida |
|---|---|---|---|---|
| 1 | `2b75fb86-….jpg` | `2b75fb86-4c2f-4875-8204-08e6f6357b7e.webp` | ✔ SHA-256 idéntico | RIFF/WEBP · decodifica · 1200×427 · proporción 2,8126 → 2,8103 |
| 2 | `1789704548898-….jpg` | `1789704548898-photo-1758995116142-c626a962a682.webp` | ✔ | RIFF/WEBP · decodifica · 800×559 · 1,4311 → 1,4311 |
| 3 | `4601d20d-….jpg` | `4601d20d-824a-4b22-bd1a-b0ff61886437.webp` | ✔ | RIFF/WEBP · decodifica · 1200×613 · 1,9588 → 1,9576 |
| 4 | `1789704551606-….jpg` | `1789704551606-photo-1633934542430-0905ccb5f050.webp` | ✔ | RIFF/WEBP · decodifica · 800×640 · 1,25 → 1,25 |
| 5 | `4b4217bd-….jpg` | `4b4217bd-8fff-4f50-968e-f41fea826734.webp` | ✔ | RIFF/WEBP · decodifica · 1200×606 · 1,9787 → 1,9802 |
| 6 | `e27cb693-….jpg` | `e27cb693-9663-4ea5-9ae5-feae2e00b733.webp` | ✔ | RIFF/WEBP · decodifica · 1200×567 · 2,1149 → 2,1164 |
| 7 | `e8a0a66b-….jpg` | `e8a0a66b-df63-4557-910b-b8605d2c50dc.webp` | ✔ | RIFF/WEBP · decodifica · 1200×473 · 2,5397 → 2,5370 |
| 8 | `13ba5b82-….jpg` | `13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.webp` | ✔ | RIFF/WEBP · decodifica · 1200×470 · 2,5540 → 2,5532 |

**Cómo se comprobó:**

- Se descargó cada JPEG público de Storage y su SHA-256 coincidió con la copia local `originales\` de la que salió cada WebP.
- Cada WebP se decodificó en Chromium.
- Las diferencias de proporción (≤ 0,003) se deben al redondeo de píxeles.
- Cada WebP conserva el nombre base de su original, así que el encuadre (`photoKey`) es el mismo.

No falta ninguna correspondencia.

## 3. Peso original y optimizado

| # | Producto | Original | WebP | Ahorro |
|---|---|---|---|---|
| 1 | PROD017 Aretes Diamante | 446,3 KB | 47,8 KB | −89,3 % |
| 2 | PROD013 · `1789704548898` | 88,6 KB | 66,0 KB | −25,5 % |
| 3 | PROD013 · `4601d20d` | 403,5 KB | 51,9 KB | −87,1 % |
| 4 | PROD013 · `1789704551606` | 73,7 KB | 50,7 KB | −31,2 % |
| 5 | PROD013 · `4b4217bd` | 390,3 KB | 48,6 KB | −87,5 % |
| 6 | PROD015 Collar Elena | 416,6 KB | 52,0 KB | −87,5 % |
| 7 | PROD016 Brasaletes Diamante | 441,7 KB | 52,0 KB | −88,2 % |
| 8 | PROD018 Pulsera de plata | 462,4 KB | 59,3 KB | −87,2 % |
| | **Total** | **2723,2 KB** (2 788 508 B) | **428,3 KB** (438 604 B) | **−2294,8 KB (−84,3 %)** |

Una vez completadas las fases 2 a 4, el espacio de estas fotos en Storage bajará de 2,72 MB a 0,43 MB.

## 4. Rutas nuevas en Storage (por subir)

Mismo bucket y mismo nombre base, con extensión `.webp`. Son objetos nuevos, así que no sobrescriben nada:

```
products/2b75fb86-4c2f-4875-8204-08e6f6357b7e.webp
products/1789704548898-photo-1758995116142-c626a962a682.webp
products/4601d20d-824a-4b22-bd1a-b0ff61886437.webp
products/1789704551606-photo-1633934542430-0905ccb5f050.webp
products/4b4217bd-8fff-4f50-968e-f41fea826734.webp
products/e27cb693-9663-4ea5-9ae5-feae2e00b733.webp
products/e8a0a66b-df63-4557-910b-b8605d2c50dc.webp
products/13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.webp
```

Antes de subir comprobé que no existen: la URL pública de cada una responde **400 (objeto no encontrado)** y la del JPEG responde 200.

## 5. URL verificadas

| Comprobación | Resultado |
|---|---|
| 8 JPEG originales (`…/object/public/products/<nombre>.jpg`) | ✔ 200 `image/jpeg`, mismo archivo que la copia local |
| 8 WebP (`…/object/public/products/<nombre>.webp`) | ⏸ **Aún no existen** (400). Se verificarán tras la subida. |

## 6. Por qué no se ha hecho la subida (fase 2)

- Según las migraciones y propuestas del repositorio (E1b, F0 y su sustituta F1), las políticas de `storage.objects` solo permiten subir al bucket `products` a **sesiones autenticadas cuyo usuario sea administrador**. No he consultado las políticas en producción porque eso requiere SQL.
- La configuración del proyecto solo contiene la clave pública (anon), que no tiene permiso de subida. Las restricciones me impiden usar o pedir tus credenciales, usar `service_role` o modificar las políticas.
- **No he intentado subir nada** con la clave pública: si lo consiguiera, sería un fallo de seguridad y no una vía autorizada.
- La subida con una sesión de administrador sí funciona: hoy se creó PROD019 con su WebP desde la app.

## 7. Qué tienes que hacer tú (fase 2, unos 2 minutos)

1. Supabase Dashboard → **Storage** → bucket **`products`**, en la raíz (donde están los JPEG).
2. **Upload files** → selecciona los **8 archivos** de `S:\PROYECTOS\Joyas-Melia-optimizacion-imagenes-prueba\optimizadas\`.
   - **No cambies los nombres.**
   - Si el panel avisa de que ya existe alguno, **no lo sobrescribas** y dímelo.
3. Avísame. Ejecutaré la verificación en solo lectura (`mig-verify.mjs`, ya probada) para comprobar en cada WebP pública:
   - que responde 200 con `image/webp`;
   - que su **SHA-256 es idéntico** al de la copia local (es exactamente el archivo aprobado);
   - que decodifica y tiene las dimensiones correctas;
   - que se muestra como imagen.
4. Solo si las 8 pasan, ejecutas el SQL de la §8 en el SQL Editor.

Si alguna falla, no se ejecuta el SQL y esa foto conserva su JPEG.

**Alternativa:** si prefieres no usar el panel, puedo preparar un script que abra un navegador **visible** con la app en local, donde entrarías tú como administrador. El script subiría solo esos 8 archivos con `upsert: false` y `contentType: image/webp`, sin que yo vea tus credenciales. Requiere que lo autorices expresamente.

## 8. SQL preparado (NO ejecutado)

> **Actualizado:** el SQL vigente cubre **6 fotos y 10 referencias** (§13.4). Las cifras de 8 fotos y 13 referencias de esta sección corresponden a la primera versión.

Archivos en `supabase/propuestas/`, fuera de `migrations/` para que no se apliquen por accidente:

| Archivo | Qué hace |
|---|---|
| `M1-fotos-webp-referencias.PROPUESTA-NO-EJECUTADA.sql` | Actualización en una transacción con comprobaciones previas y posteriores |
| `M1-fotos-webp-referencias.VERIFICACION.sql` | Solo `SELECT`: lista las 13 referencias con su estado y el total por estado |
| `M1-fotos-webp-referencias.REVERSION-NO-EJECUTADA.sql` | Vuelve a los JPEG originales; lista las URL originales en la cabecera |

**Qué hace la actualización:**

- Solo afecta a PROD013, PROD015, PROD016, PROD017 y PROD018.
- En `image` (text) y en `materials[].images[]` (jsonb), cambia **solo** las rutas que terminan en uno de los 8 nombres `.jpg` por el mismo nombre `.webp`. Respeta el orden de las fotos y las demás claves. No usa el dominio del proyecto.
- **Comprobación previa:** exige exactamente 13 referencias `.jpg` en esos 5 SKU y 0 `.webp`. Si no es así, cancela.
- **Comprobación posterior:** compara **todas** las referencias de **todos** los productos con las de antes. Deben ser idénticas salvo esas 13 rutas `.jpg` → `.webp`, con 0 `.jpg` restantes, 13 `.webp` y el mismo total. Si algo no cuadra, se revierte todo.
- No toca Unsplash, PROD019, precios ni ninguna otra columna. El único trigger de `products` actúa al insertar, no al actualizar.

**Prueba realizada** en una copia local con PGlite (Postgres 17 en WebAssembly, instalado solo en el scratchpad) y las 18 filas públicas reales:

| Caso | Resultado |
|---|---|
| Verificación antes | 13 «jpg (original)» |
| Ejecutar M1 | ✔ Cambian solo PROD013, 015, 016, 017 y 018; **solo cambia la extensión** de las 13 rutas (comparación completa de la tabla) |
| Verificación después | 13 «webp (migrada)», con las rutas `products/<nombre>.webp` esperadas |
| Ejecutar M1 por segunda vez | ✔ Se cancela en la comprobación previa sin cambios |
| Estado inesperado (una referencia alterada) | ✔ Se cancela sin cambios |
| Reversión | ✔ La tabla queda **idéntica** a la original |

**Estado de ejecución:** **no ejecutado en Supabase.** Lo ejecutas tú en el SQL Editor solo después de verificar la fase 2. Después ejecutas `VERIFICACION.sql`: el resultado esperado son 13 filas «webp (migrada)» con `total_en_este_estado` = 13.

## 9. Eliminación de originales (fase 4) — pendiente

**Estado:** no iniciada. Los 8 JPEG siguen en Storage y siguen en uso. Según el plan vigente, **solo se borrarán los 6 JPEG migrados**. Los 2 JPEG antiguos de PROD013 (`1789704548898-photo-…` y `1789704551606-photo-…`) **no se borran nunca**.

**Cuando confirmes** que el SQL se ejecutó y que las fotos se ven en la tienda:

1. Volveré a comprobar en solo lectura que **ninguna** referencia de ningún producto usa los 6 `.jpg` migrados y que las 6 `.webp` responden.
2. El borrado también requiere una sesión de administrador. Podrás hacerlo tú en Storage → `products` → seleccionar **exactamente** los 6 `.jpg` migrados → Delete, o con el navegador visible como en la §13.
3. Comprobaré que los `.jpg` responden 400 y que las `.webp` siguen respondiendo 200.

La copia de seguridad de los 8 JPEG está en `S:\PROYECTOS\Joyas-Melia-optimizacion-imagenes-prueba\originales\`. Si algún día hiciera falta revertir después de borrarlos, se vuelven a subir desde ahí con el mismo nombre y se ejecuta la reversión.

## 10. Evidencia de las comprobaciones

| Comprobación | Herramienta | Resultado |
|---|---|---|
| Lectura real de productos y referencias | App en local (Vite 4805) + Chromium, con un filtro que bloquea cualquier escritura | 18 productos, 32 referencias, 0 peticiones bloqueadas |
| JPEG de Storage = copia local | SHA-256 de cada original descargado | 8 de 8 idénticos, 200 `image/jpeg` |
| Las WebP no existen aún en Storage | `HEAD` de cada URL `.webp` | 8 de 8 responden 400 |
| WebP locales válidas | Firma RIFF/WEBP + decodificación en Chromium | 8 de 8 |
| URL exactas de las referencias | Comparación literal con `…/object/public/products/<nombre>.jpg` | 13 de 13 |
| SQL de migración, verificación y reversión | PGlite con copia de las filas reales | Ver §8 |
| Script de verificación posterior (`mig-verify.mjs`) | Ejecución de prueba antes de la subida | 8 WebP con 400 y 8 JPEG con 200, como se esperaba |

Scripts (scratchpad, solo lectura): `mig-audit.mjs`, `mig-rows.mjs`, `mig-verify.mjs` y `sqltest/test.mjs`, en la carpeta temporal local de la sesión (fuera del repositorio).

No se modificó ningún archivo de código, ni el optimizador, ni `dist/`. Tampoco hubo commit ni despliegue.

## 11. Incidencias y limitaciones

1. **La subida necesita un administrador** (§6). Es el motivo de la parada; no es un error.
2. **Datos cambiados desde la auditoría anterior:** apareció PROD019. El SQL está acotado a 5 SKU y 8 nombres exactos, y comprueba el estado antes de cambiar nada, así que nuevos productos no le afectan.
3. **El SQL se probó en PGlite (Postgres 17), no en Supabase.** Usa solo funciones estándar de Postgres (`jsonb_array_elements`, `jsonb_set`, `jsonb_agg`, tablas temporales y bloques `DO`), disponibles en Supabase.
4. **Caché del navegador y de la CDN:** al cambiar a `.webp`, la URL es nueva, así que se descarga al momento. Los JPEG antiguos pueden seguir en la caché de algún visitante, pero no se volverán a pedir.
5. La subida se hizo con el cliente de la app y `contentType: 'image/webp'`. La verificación confirma `Content-Type: image/webp` en las 6.
6. **La política de Storage solo admite nombres UUID** (§12.3). Por eso las 2 fotos con nombre antiguo se quedan en JPEG.

---

**Me detengo aquí.** La migración **no está completa**: faltan la actualización de 10 referencias (fase 3) y la eliminación de los 6 JPEG migrados (fase 4).
