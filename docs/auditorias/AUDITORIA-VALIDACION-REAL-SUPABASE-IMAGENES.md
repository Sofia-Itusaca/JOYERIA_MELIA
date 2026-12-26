# Joyas Meliá — Validación real de la carga de fotografías (Supabase Storage)

**Fecha:** 26-12-2026 · **Rama:** `fase-2-auth` · **Tipo:** auditoría de solo lectura (no se modificó código, datos, Supabase, Storage, variables de entorno, Vercel ni `dist/`).

---

## 1. Resumen

| Prueba pedida | Resultado con datos reales |
|---|---|
| 1. Las imágenes visibles cargan | **Cumple.** En las 7 resoluciones y con las dos redes, el 100 % de las tarjetas visibles terminaron con foto. |
| 2. Las imágenes inferiores no se descargan al entrar | **Cumple.** Al entrar quedan sin pedir entre 8 y 11 de las 22–26 fotos que se pueden mostrar, según el ancho. |
| 3. Se piden de forma progresiva al hacer scroll | **Cumple.** Las fotos restantes se piden en el primer o segundo tramo de scroll (ver §5.3). |
| 4. Al subir y bajar no se vuelve a descargar | **Cumple.** Tras 3 ciclos de scroll rápido arriba/abajo: **0** descargas nuevas en las 28 mediciones. |
| 5. Filtros, búsqueda, favoritos, novedades y recomendados | **Cumple** a 390 y 1280 px (ver §6). |
| 6. No quedan fotos vacías permanentemente | **Cumple.** Ninguna tarjeta visible apareció en blanco: mientras carga siempre muestra el placeholder. |
| 7. URL inválida → «Foto no disponible» | **Cumple.** Probado con un fallo **simulado en el navegador** (ver §7). |
| 8. Sin peticiones duplicadas ni acumulación | **Cumple** en la aplicación. Las repeticiones que apareció al principio eran culpa de la herramienta de medición (ver §8). |

**Hallazgos que no son fallos de la carga progresiva, pero afectan a la experiencia (documentados, no corregidos):**

- **H1 — Las fotos de Storage son originales sin redimensionar.** Pesan 390–460 KB y miden 1379–1696 px de ancho, y se muestran en tarjetas de 177–236 px. Con red lenta tardan una mediana de **5,8 a 13,6 s**, frente a 1,8–3,3 s de las de Unsplash (800 px, 25–141 KB). Es lo que más pesa en el tiempo hasta ver las fotos con red lenta.
- **H2 — Carrera en el tipo de cambio en modo desarrollo.** Con `React.StrictMode` se lanzan 2 peticiones simultáneas a `/api/exchange-rate` y una de ellas suele responder 503. Si el 503 llega el último, aparece «No hay una cotización oficial disponible…», la rejilla baja 75 px y las fotos que estaban empezando a descargarse quedan fuera del margen y se cancelan (1–3 por carga). **En el build de producción no ocurrió**: 0 cancelaciones en 15 mediciones.
- **H3 — «Precio no disponible» mientras carga la cotización.** Mientras se obtiene el tipo de cambio, las tarjetas muestran ese texto en lugar de un estado de carga, y su altura cambia cuando llega el precio. Lo vi con red lenta en el build.
- **H4 (menor)** — `/favicon.ico` responde 404 en `vite preview`.

---

## 2. Origen real de las imágenes

**Cómo se accedió:**

- Con el servidor del propio proyecto (`npx vite`, puerto 4803), que carga `.env.local` sin que yo leyera ese archivo.
- Con un build de producción generado **solo en el scratchpad** y servido con `vite preview` (puerto 4804).
- Navegando como **visitante anónimo**, sin sesión, solo con las lecturas que hace la propia aplicación: `GET /rest/v1/products` y `GET` de las URL públicas.
- Las comprobaciones de cabeceras se hicieron con `HEAD` y `GET` directos a las URL públicas.

**Red de seguridad durante todas las pruebas:**

- Cualquier petición a `*.supabase.co` con un método distinto de GET, HEAD u OPTIONS se abortaba.
- **Bloqueos registrados: 0** en todas las ejecuciones.
- La segunda versión de la guardia (CDP `Fetch`) se comprobó antes de usarla: bloqueó un `POST` de prueba antes de que saliera del navegador.

**Datos reales leídos:**

| Dato | Valor real |
|---|---|
| Bucket | `products` (público) |
| Ruta pública | `https://<proyecto>.supabase.co/storage/v1/object/public/products/<archivo>` (referencia del proyecto enmascarada) |
| Productos devueltos al visitante | **17**, todos activos |
| Fotos únicas referenciadas | **19**: **8 en Supabase Storage** (bucket `products`) y **11 URL de Unsplash** guardadas en la propia base de datos real |
| Foto principal (`image` o `materials[0].images[0]`) | 17 productos, 0 vacías, 16 URL distintas |
| Fotos adicionales (resto de `materials[].images`) | 13 (distribución por producto: 4, 2, 2, 1 ×9, 2, 5, 2, 2, 2) |
| Fotos que se ven en el catálogo | 16 distintas (las otras 3 solo aparecen en la ficha de producto) |

**Estado de las 19 fotos (petición directa, una a una):**

- **Todas responden 200.**
- **Storage:** JPEG de 74–462 KB (las 6 subidas con UUID pesan 390–462 KB). En un `GET` real se sirven con `cache-control: public, max-age=31536000` (las más antiguas, con `max-age=3600`), `cf-cache-status: HIT` y `access-control-allow-origin: *`.
  - Nota: la respuesta a `HEAD` devuelve `private, no-cache`, pero eso no es lo que recibe el navegador con `GET`.
- **Unsplash:** JPEG de 25–141 KB con `?w=800` y `max-age=31536000`.

---

## 3. Método y condiciones

- **Navegador:** Chromium (patchright) sin interfaz, con un perfil nuevo en cada ejecución, es decir, con la caché vacía. Escala del dispositivo 1×.
- **Resoluciones:**
  - 360×780, 390×844 y 430×932 (móvil);
  - 768×1024 (tablet);
  - 1024×768, 1280×800 y 1440×900 (escritorio).
- **Redes:**
  - **Normal:** sin limitar, la conexión real del equipo.
  - **Lenta:** emulada por CDP con 150 ms de latencia, 200 KB/s (≈1,6 Mbit/s) de bajada y 90 KB/s de subida.
- **Recorrido en cada medición:**
  1. entrada sin tocar nada;
  2. scroll progresivo de 400 px cada 600 ms hasta el final;
  3. pausa de 3 s;
  4. 3 ciclos de scroll rápido (arriba y abajo cada 250 ms);
  5. vuelta arriba y pausa de 3 s.
- **Qué se registró:**
  - peticiones (CDP `requestWillBeSent`), servidas desde caché, terminadas, fallidas o canceladas;
  - estado de cada marco de foto (`data-photo-state` = `idle`, `loading`, `loaded` o `error`) y si se ve en pantalla;
  - tiempos medidos con un sondeo cada 100 ms.
- **Medición en modo desarrollo y en build:**
  - El modo desarrollo (`npx vite`) sirve cientos de módulos sin empaquetar. Con la red lenta emulada eso retrasa unos **30 s** la respuesta de productos, por la latencia de cada módulo, y eso no viene de Supabase.
  - Por eso las cifras de referencia son las del **build de producción local** (§5.1 y §5.2). Las de desarrollo están en el §5.4.
- **Totales:** 28 mediciones de rendimiento válidas (14 en desarrollo y 14 en build) y 3 de confirmación con la guardia CDP. Se descartó una medición por una suspensión de red del equipo (`ERR_NETWORK_IO_SUSPENDED`) y se repitió.

---

## 4. Términos de las tablas

- **Visibles al entrar:** marcos de foto dentro de la ventana en el primer momento.
- **Pedidas al entrar:** fotos pedidas sin hacer scroll. Incluye las que están hasta 800 px por debajo, el margen de precarga, y la foto del banner.
- **No pedidas al entrar:** marcos que se pueden mostrar y siguen en espera. El total excluye las tarjetas recomendadas que se ocultan en móvil: son 28 marcos = banner + 17 de la rejilla + 10 recomendados, de los que se ocultan 6 en móvil, 4 en tablet y 2 en escritorio.
- **Máx. simultáneas:** descargas en curso a la vez, contadas por eventos CDP (ver la nota del §5.3).

---

## 5. Resultados por resolución

### 5.1 Build de producción local — red normal (medido)

| Ancho | Respuesta de productos (ms) | Fotos visibles listas (ms desde la navegación) | Visibles al entrar | Pedidas al entrar (Storage/Unsplash) | No pedidas al entrar | Pedidas tras scroll completo | Máx. simultáneas | Repetidas | Canceladas | Visibles en blanco | HTTP | Storage mediana / máx. (ms) | Unsplash mediana (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 360 | 169 | **1354** | 5 | 12 (4/8) | 9 de 22 | 16 | 9 | 0 | 0 | 0 | 200×16 | 277 / 359 | 125 |
| 390 | 160 | **1310** | 7 | 12 (5/7) | 9 de 22 | 16 | 9 | 0 | 0 | 0 | 200×16 | 841 / 849 | 48 |
| 430 | 174 | **1494** | 7 | 11 (3/8) | 9 de 22 | 16 | 9 | 0 | 0 | 0 | 200×16 | 517 / 571 | 112 |
| 768 | 158 | **1472** | 10 | 15 (5/10) | 8 de 24 | 16 | 8 | 0 | 0 | 0 | 200×16 | 432 / 457 | 115 |
| 1024 | 161 | **1059** | 4 | 12 (4/8) | 11 de 24 | 16 | 9 | 0 | 0 | 0 | 200×16 | 410 / 444 | 83 |
| 1280 | 160 | **1396** | 5 | 16 (5/11) | 9 de 26 | 16 | 8 | 0 | 0 | 0 | 200×16 | 444 / 556 | 152 |
| 1440 | 165 | **1696** | 9 | 15 (5/10) | 9 de 26 | 16 | 8 | 0 | 0 | 0 | 200×16 | 816 / 839 | 51 |

### 5.2 Build de producción local — red lenta emulada (medido)

| Ancho | Respuesta de productos (ms) | Fotos visibles listas (ms) | Visibles al entrar | Pedidas al entrar (S/U) | No pedidas al entrar | Pedidas tras scroll | Máx. simultáneas | Repetidas | Canceladas | Visibles en blanco | HTTP | Storage mediana / máx. (ms) | Unsplash mediana (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 360 | 2151 | **12882** | 5 | 11 (4/7) | 9 de 22 | 16 | 9 | 0 | 0 | 0 | 200×16 | 9881 / 10234 | 1830 |
| 390 | 2165 | **14680** | 7 | 12 (4/8) | 9 de 22 | 16 | 9 | 0 | 0 | 0 | 200×16 | 10489 / 11967 | 2056 |
| 430 | 2143 | **13895** | 7 | 13 (4/9) | 9 de 22 | 16 | 9 | 0 | 0 | 0 | 200×16 | 10813 / 11191 | 2981 |
| 768 | 2129 | **13944** | 10 | 14 (4/10) | 8 de 24 | 16 | 9 | 0 | 0 | 0 | 200×16 | 7985 / 10957 | 2964 |
| 1024 | 2165 | **11306** | 4 | 12 (3/9) | 11 de 24 | 16 | 8 | 0 | 0 | 0 | 200×16 | 5820 / 8641 | 2740 |
| 1280 | 2056 | **14603** | 5 | 15 (4/11) | 9 de 26 | 16 | 9 | 0 | 0 | 0 | 200×16 | 9070 / 11889 | 3251 |
| 1440 | 1928 | **16534** | 9 | 15 (4/11) | 9 de 26 | 16 | 8 | 0 | 0 | 0 | 200×16 | 13634 / 13821 | 2971 |

**Lectura de la red lenta:**

- Las tarjetas aparecen a los 2,7–3,3 s con su placeholder. Las fotos de Unsplash llegan en 2–3 s y las de Storage tardan 6–14 s (H1).
- En todos los pasos de scroll, las tarjetas visibles sin foto estaban **en estado de carga con placeholder**, nunca en blanco.
  - Evidencia: [`lenta-390-placeholders-2551ms.png`](../../evidencias-visual-actuales/validacion-real-imagenes/lenta-390-placeholders-2551ms.png) muestra los 6 marcos visibles en `loading` con placeholder.
  - [`lenta-390-parcial-6601ms.png`](../../evidencias-visual-actuales/validacion-real-imagenes/lenta-390-parcial-6601ms.png) muestra las fotos de Unsplash ya cargadas y las de Storage aún con el diamante.

### 5.3 Scroll progresivo, scroll rápido y concurrencia

- **Progresivo:**
  - Con 17 productos el catálogo mide 2,8–3,4k px. El margen de 800 px cubre gran parte del documento, así que las fotos restantes se piden en el **primer o segundo tramo** de scroll y no en cada tramo.
  - Ejemplo a 390 px con red normal (build): 12 fotos al entrar, 16 al llegar a 400 px y ninguna más hasta el final.
  - Con un catálogo más grande, el escalonamiento sería mayor. Esto se midió en la auditoría anterior con 60 productos de demostración y no se puede comprobar con datos reales porque solo hay 17.
- **Rápido arriba y abajo:**
  - 0 descargas nuevas.
  - Al volver arriba, todas las visibles ya tenían foto en el acto, en las 28 mediciones. Ejemplo a 390 px: 7 de 7 cargadas y 0 en blanco.
- **Concurrencia:**
  - El límite del código es 8 descargas en cola más la foto del banner, que lleva `priority` y no pasa por la cola (`ProductPhoto.tsx`, `immediate = priority || loading === 'eager'`). El máximo real esperado es, por tanto, **9**, que es lo que se midió en el build.
  - En desarrollo el conteo llegó a 10–11. Esos picos coinciden con cancelaciones: la descarga nueva empieza en el mismo milisegundo en que termina la cancelada (31132–31139 ms) y CDP notifica el inicio antes que la cancelación. Sin esos solapamientos de 1–2 ms el máximo es 9.
- **Errores HTTP en fotos:** ninguno. Todas las respuestas fueron 200.

### 5.4 Modo desarrollo (`npx vite`) — red normal y lenta (medido)

Mismas conclusiones de carga, con dos diferencias que solo aparecen en desarrollo:

1. **Cancelaciones de 1–3 descargas al entrar** a 360, 390, 1024 y 1440 px, causadas por la carrera del tipo de cambio (H2).
   - Registro con la API estándar `layout-shift`: la rejilla pasa de 349 a 424 px a los 1,4–2,0 s, justo después de recibir el 503 de `/api/exchange-rate`.
   - Registro de estados: a los 1402 ms las tarjetas 13–16 estaban en `loading` dentro del margen (`top` de unos 1490–1730 px con un límite de 1644). A los 1788 ms el documento crece de 3163 a 3395 px, quedan en `top` 1907–2152 px y el componente aborta su descarga, que es el comportamiento previsto.
   - Esas fotos se descargaron después, una sola vez, al acercarse con el scroll.
2. **Respuesta de productos a los ~30 s con red lenta**, por el servidor de desarrollo (ver §3).

| Ancho | Red normal: fotos visibles listas (ms) | Normal: canceladas | Lenta: fotos visibles listas (ms) | Lenta: canceladas | Visibles en blanco (ambas) | Repetidas (ambas) |
|---|---|---|---|---|---|---|
| 360 | 1521 | 1 | 41600 | 3 | 0 | 0 |
| 390 | 2421 | 2 | 42861 | 2 | 0 | 0 |
| 430 | 1502 | 0 | 41044 | 0 | 0 | 0 |
| 768 | 1643 | 0 | 42529 | 0 | 0 | 0 |
| 1024 | 1588 | 0 | 43791 | 2 | 0 | 0 |
| 1280 | 1954 | 0 | 44123 | 0 | 0 | 0 |
| 1440 | 2590 | 0 | 44527 | 1 | 0 | 0 |

**Prueba de la causa de H2:**

- 6 peticiones seguidas al endpoint local dieron 6 respuestas 200 (`origin: "bcrp-directo"`).
- En 3 pares de peticiones simultáneas, 2 pares tuvieron una respuesta 503.
- En el contexto (`ExchangeRateContext.tsx`), si falla la petición, el estado pasa a «sin cotización» aunque otra petición ya haya tenido éxito, porque `stored` se lee antes de pedir.

---

## 6. Funcionalidad con datos reales (build, red normal)

| Vista | 390 px | 1280 px |
|---|---|---|
| Catálogo | 17 productos; 7 de 7 visibles con foto | 17 productos; 9 de 9 |
| Búsqueda «anillo» | 3 resultados; 4 de 4 visibles; recomendados presentes (10); scroll completo 8 de 8 | 3 resultados; 4 de 4; scroll completo 12 de 12 |
| Categoría «Collares» | 4 resultados; 5 de 5; scroll completo 9 de 9 | 4 resultados; 5 de 5; scroll completo 13 de 13 |
| Me gustan (favorito local del visitante) | 1 de 1; con recomendados, scroll completo 5 de 5 | 1 de 1; scroll completo 9 de 9 |
| Novedades (`?vista=novedades`) | 4 resultados; 5 de 5; recomendados presentes (10); scroll completo 9 de 9 | 4; 5 de 5; scroll completo 13 de 13 |
| «También te puede gustar» en el catálogo | 7 de 7 | 13 de 13 |
| Ficha del producto con más fotos (4, todas de Storage) | 11 imágenes cargadas; miniaturas 1 y 2 cambian la principal (cargada) | 11 de 11; miniaturas 3 y 4 cargadas |
| **Recorrido completo** | 16 descargas de red, 0 desde caché, **0 repetidas**, 200×16 | 16 de red, 7 desde caché, **0 repetidas**, 200×23 |

- En ninguna vista quedó una foto visible en blanco ni en error, y no hubo ningún bloqueo de la guardia.
- Marcar «me gusta» como visitante solo escribe en `localStorage`: no hubo ningún método de escritura hacia Supabase.

---

## 7. URL inválida → «Foto no disponible» (fallo simulado en el cliente)

**Fallo simulado, no real.**

- No hay ninguna foto rota en los datos reales: las 19 responden 200. Para probar el estado de error, en el navegador de pruebas se interceptó **una** URL real de Storage (`…/products/13ba5b82-….jpg`, foto de «Pulsera de plata») y se respondió 404.
- **Supabase no se tocó.**

**Resultado a 390 y 1280 px:**

- Los 2 marcos que usan esa foto (el banner y la tarjeta de la rejilla) muestran el icono y «Foto no disponible», con `role="img"` y `aria-label="Pulsera de plata"`.
- Las dimensiones se mantienen (177×132 en el banner y 181×136 en la tarjeta a 390 px).
- El resto del catálogo cargó con normalidad: 20 a 24 fotos cargadas.
- **Peticiones a la URL fallida: 2**, una por marco, porque se piden en paralelo antes de que falle la primera. Tras un scroll completo y la vuelta arriba siguen siendo 2: no hay reintentos en bucle.

**Evidencia:**

- [`error-simulado-390.png`](../../evidencias-visual-actuales/validacion-real-imagenes/error-simulado-390.png)
- [`error-simulado-1280.png`](../../evidencias-visual-actuales/validacion-real-imagenes/error-simulado-1280.png)

El aviso `console.warn` que emite el componente no se puede capturar con esta herramienta (limitación ya comprobada antes). Lo cubre la prueba unitaria `photoLoading.test.tsx`.

---

## 8. Duplicados y caché

Al principio, el recorrido funcional a 1280 px registró 24 descargas con 7–8 URL repetidas, todas en pasos posteriores a un `page.goto`.

**Causa:** la red de seguridad original usaba `page.route` de Playwright, y **activar `page.route` desactiva la caché HTTP** de la página. Comprobado:

| Fase (1280 px, build) | Con `page.route` | Con la guardia CDP, que no intercepta las fotos públicas |
|---|---|---|
| Carga inicial | 16 de red (2730 KB) | 16 de red (2730 KB) |
| Navegación interna (hash), mismo documento | 0 peticiones | 0 peticiones |
| Recarga (F5) | **16 de red** | **0 de red, 16 desde memoria** |
| Nueva visita (about:blank → catálogo) | **16 de red** | **0 de red, 16 desde disco** |
| Recorrido funcional completo | 24–25 de red, 7–8 repetidas | **16 de red, 7 desde caché, 0 repetidas** |

**Consecuencias para las mediciones:**

- La aplicación no genera descargas duplicadas.
- Las mediciones de §5 hechas con `page.route` equivalen a una primera visita sin caché, así que su «0 repetidas» durante el scroll es una prueba **más exigente**.
- Se repitieron 3 mediciones con la guardia CDP y los resultados coinciden:
  - 390 px, red normal: 1069 ms, 12 pedidas, máximo 8, 0 repetidas;
  - 1280 px, red normal: 1330 ms, 15 pedidas, máximo 8, 0 repetidas;
  - 390 px, red lenta: 13706 ms, 12 pedidas, máximo 8, 0 repetidas.

---

## 9. Comparación con la auditoría anterior

La auditoría anterior usó el harness con Supabase simulado y **60 productos con fotos de demostración** de Unsplash. Esta usa **17 productos reales y Supabase Storage real**.

| Aspecto | Anterior (demostración) | Ahora (real) |
|---|---|---|
| Pedidas al entrar (390 px) | 11–13 de 60 | 11–14, con 9 de 22 sin pedir |
| Máx. simultáneas | 8–10 | 8–9 en build; los picos de 10–11 en desarrollo son un artefacto del conteo (§5.3) |
| Repetidas al subir y bajar | 0 | 0 |
| URL rota | «Foto no disponible» (URL rota a propósito en el harness) | «Foto no disponible» (404 simulado en una URL real) |
| Visibles en blanco | 0 | 0 |
| Peso por foto | Unsplash, unos 25–140 KB | **Storage 390–462 KB** (H1, no visible con datos de demostración) |
| Cancelaciones al entrar | No observadas | 1–3 solo en desarrollo, por H2 |

La validación real confirma el comportamiento del componente. Además saca a la luz dos problemas que no podían verse con datos de demostración: H1 y H2.

---

## 10. Limitaciones del acceso

- **Solo hay 17 productos reales**, por lo que no se puede probar con datos reales un catálogo largo. El margen de 800 px cubre casi todo el documento y el escalonamiento durante el scroll es corto.
- **No se probó la producción desplegada en Vercel** (el ámbito es el repositorio local) ni un navegador o dispositivo físico. Las cifras son de Chromium sin interfaz, con escala 1× y desde la red de este equipo. La red lenta es una **emulación** por CDP.
- **No se listó el bucket.** Listarlo exige permisos de API de Storage que no se usaron; se validaron las 19 URL que referencian los productos. Puede haber objetos en el bucket que ningún producto use (no auditado).
- Como visitante solo se ven productos activos. Los inactivos, si existen, no se comprobaron.
- El `console.warn` del componente no se puede capturar con la herramienta (lo cubre la prueba unitaria).
- **Tiempos:** son de una sola ejecución por combinación, no promedios. La red real varía entre ejecuciones; por ejemplo, a 390 px con red normal: 1310 ms en el build y 1069 ms en la repetición.
- **Capturas:** las de página completa pueden mostrar la barra de navegación inferior fija superpuesta. Son de la ventana visible en cada momento.

---

## 11. Evidencias

En la carpeta [`evidencias-visual-actuales/validacion-real-imagenes/`](../../evidencias-visual-actuales/validacion-real-imagenes/) hay 111 capturas (48 MB):

- `{ancho}-{normal|slow}[-build][-g2]-1-entrada.png`, `-2-final-progresivo.png` y `-3-tras-rapido-arriba.png`: los 3 momentos de cada medición (7 anchos × 2 redes × desarrollo/build, más las 3 repeticiones con la guardia CDP).
- `func-{390|1280}-{busqueda|categoria|me-gustan|novedades|recomendados}.png`: pruebas funcionales.
- `ficha-{390|1280}-{inicial|tras-miniaturas}.png`: ficha con fotos adicionales.
- `error-simulado-{390|1280}.png`: «Foto no disponible».
- `lenta-390-placeholders-2551ms.png` y `lenta-390-parcial-6601ms.png`: placeholders con red lenta.

Los datos brutos (JSON por medición) y los scripts quedaron en el scratchpad de la sesión (carpeta temporal local, fuera del repositorio), subcarpeta `redesign` (`real-*.json`, `real-measure*.mjs`, `real-func*.mjs`, `real-product*.mjs`, `real-error.mjs`, `real-guard*.mjs`, `cache-check*.mjs`, `real-cls.mjs`). El scratchpad se puede borrar al reiniciar.

---

## 12. Causas y recomendaciones (pendientes de autorización, no aplicadas)

| # | Problema | Causa demostrada | Opción para revisar |
|---|---|---|---|
| H1 | Fotos de Storage lentas con red lenta | Originales de 1379–1696 px y unos 400 KB servidos tal cual en tarjetas de unos 200 px | Redimensionar al subir (p. ej. 800–1000 px, WebP/JPEG de calidad 80) o usar las transformaciones de imagen de Supabase (dependen del plan). Requiere decidir sobre Storage y producción. |
| H2 | Cancelaciones y aviso falso de «sin cotización» en desarrollo | Doble petición por StrictMode más 503 ante peticiones simultáneas; el contexto da por bueno el último fallo aunque otra petición haya tenido éxito | Ignorar un fallo si ya hay una cotización válida, o evitar la doble petición. Es un cambio de código fuera de este ámbito. |
| H3 | Salto de altura al llegar el precio | Mientras carga la cotización, `usePricing` devuelve `pen = null` y la tarjeta muestra «Precio no disponible» | Mostrar un estado de carga de la misma altura |
| H4 | `favicon.ico` 404 | El navegador pide `/favicon.ico` por defecto | Añadir el archivo o declararlo explícitamente |

No se aplicó ninguna corrección. Durante esta auditoría no se modificó ningún archivo de `src/`, `api/` ni de configuración: los últimos cambios de código son de las 11:20 y la auditoría empezó a las 11:26. `git status --short dist` sigue vacío.
