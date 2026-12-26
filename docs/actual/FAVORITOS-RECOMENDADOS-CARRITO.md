# Joyas Meliá — Favoritos, productos recomendados y orden del carrito

Fecha: 2026-12-25 · Rama `fase-2-auth` (sin commits).

Restricciones cumplidas en esta tarea:
- No se ejecutó SQL, no se desplegó y no se cambiaron variables de entorno.
- No se tocó `dist/`, el checkout, el envío por WhatsApp, la política USD/PEN ni el banner.
- El diseño del header y el footer no cambió; solo se añadió «Me gustan» al menú, como se pidió.

> **Resumen de estado**
> - **Recomendados, vista «Me gustan», menú y orden del carrito:** terminados y verificados.
> - **Favoritos:** funcionan de forma real y persistente; no es un efecto solo visual. Se guardan **en el navegador, con una lista separada por cuenta**.
> - **Favoritos en la cuenta de Supabase** (disponibles desde cualquier dispositivo): **no están activos**. Requieren la propuesta SQL **H1**, preparada y probada en local pero **no aplicada** (sección 4.3).

## 1. Auditoría inicial

| Elemento | Estado encontrado |
|---|---|
| Corazón de las tarjetas | **Solo visual.** Era un `useState` local del catálogo, con el comentario «no se guarda ni sobrevive a una recarga». No existía en la ficha ni en ninguna otra vista |
| Favoritos en Supabase | **No hay infraestructura reutilizable.** Las tablas de producción son `products`, `profiles` (solo se pueden actualizar `name` y `phone`) y `private.admins`. Descarté `user_metadata` de Supabase Auth: inflaría el token de sesión y supondría modificar la autenticación |
| Ficha de producto | El orden ya era: información, opciones, botón, aviso de cotización y mensaje de pago. No había recomendaciones |
| Menú de tres líneas | Para ellas, Para ellos y Babys, sin iconos |
| Carrito | Se guarda en `localStorage` (`joyasMeliaCart`, formato v2: identificadores, cantidades y opciones, sin precios) y se reconstruye con los precios vigentes de la BD. Las líneas nuevas se añadían **al final** y no se guardaba ninguna fecha |
| Fallo previo en el carrito | El botón «−» del panel del carrito **no funcionaba con productos que tienen material** (casi todos): se llamaba sin las opciones de la línea y no la encontraba. Lo corregí porque la tarea pide comprobar la actualización de cantidades |

Comportamiento previo, confirmado en el navegador con el `AppContext` real: tras añadir 4 productos, el carrito mostraba primero el más antiguo, también después de recargar (`antes/carrito-orden-390.png`).

## 2. Archivos modificados

**Nuevos**

| Archivo | Función |
|---|---|
| `src/lib/favorites.ts` | Lógica pura: claves por usuario, lectura y escritura, fusión sin duplicados y alternar |
| `src/app/context/FavoritesContext.tsx` | Estado único de favoritos para toda la app. `AccountFavoritesProvider` lo conecta a la sesión |
| `src/lib/favoritesApi.ts` | Copia en la cuenta (Supabase). **Desactivada** (`FAVORITES_REMOTE_ENABLED = false`) hasta aplicar H1 |
| `src/lib/recommendations.ts` | Selección aleatoria con semilla de sesión, sin el producto actual ni duplicados |
| `src/app/components/shop/ProductCard.tsx` | Tarjeta del catálogo extraída **sin cambiar el marcado**, más el botón de corazón reutilizable |
| `src/app/components/shop/useAddToCartOptions.tsx` | «Añadir al carrito» con el selector de opciones, trasladado sin cambios desde el catálogo |
| `src/app/components/shop/RecommendedProducts.tsx` | Sección «Recomendados» |
| `src/app/pages/FavoritesPage.tsx` | Vista «Me gustan» (`/me-gustan`) |
| `supabase/propuestas/H1-favoritos-cuenta.PROPUESTA-NO-EJECUTADA.sql` y `.REVERSION-NO-EJECUTADA.sql` | Propuesta SQL y su reversión |
| `supabase/propuestas/evidencias/H1-prueba-local-pglite.mjs` y `.salida.txt` | Prueba local de H1 |
| Pruebas | `favorites.test.ts`, `recommendations.test.ts`, `favoritesApi.test.ts`, `pages/favorites.test.tsx` y `context/cartOrder.test.tsx` |

**Modificados**

| Archivo | Cambio |
|---|---|
| `src/app/pages/CatalogPage.tsx` | Usa `ProductCard` y `useAddToCartOptions`; se quitó el estado de favoritos que era solo visual. La cuadrícula y las tarjetas son las mismas |
| `src/app/pages/ProductPage.tsx` | Mensaje de pago justo debajo del botón; corazón en la galería; sección de recomendados |
| `src/app/components/Header.tsx` | «Me gustan» como primer elemento del menú, con icono de corazón y contador |
| `src/app/routes.tsx` y `src/app/App.tsx` | Ruta `/me-gustan` y provider de favoritos |
| `src/app/context/AppContext.tsx` | Orden por última adición, formato v3 con fecha y lectura de los formatos anteriores. Quitar, actualizar y añadir identifican la línea por producto más opciones |
| `src/app/components/CartSidebar.tsx` | «−» envía las opciones de la línea; «+» del carrito no mueve la línea |
| `src/app/types.ts` | `CartItem.addedAt?` (opcional) |
| `src/test/fakeProductsBackend.ts` | Admite el filtro `.in()`, que el carrito y «Me gustan» usan |
| 5 pruebas existentes | Envueltas con `FavoritesProvider`. `headerAccess.test.tsx` ahora espera «Me gustan» como primer elemento del menú |

## 3. Recomendaciones

**Orden de la ficha:**
1. Información del producto.
2. Opciones y variantes.
3. «Añadir al carrito».
4. «Pagas al momento de la entrega.», inmediatamente debajo del botón (la prueba exige que sea el elemento siguiente).
5. «Recomendados».
6. Productos recomendados.

El aviso de la cotización, cuando aparece, va después del mensaje de pago.

**Origen de los productos:**
- Solo productos reales del catálogo (`products` de Supabase), activos.
- Se excluye el producto que se está viendo y no hay duplicados, aunque la consulta devuelva filas repetidas.
- No se inventan productos ni fotos.

**Aleatoriedad estable:**
- Se baraja con una semilla que dura la sesión de navegación (`sessionStorage.joyasMeliaRecSeed`).
- Volver a renderizar o regresar a la misma ficha no cambia la selección.
- Una visita nueva (otra pestaña u otra sesión) sí la cambia. En el navegador, dos sesiones distintas mostraron selecciones diferentes.
- El resultado no depende del orden en que la BD devuelve las filas.

**Cantidad según el ancho:**

| Ancho | Tarjetas | Distribución |
|---|---|---|
| Móvil (< 768 px) | 4 | 2 × 2 |
| 768 a 1279 px | 6 | 3 × 2 |
| Desde 1280 px | 8 | 4 × 2 |

Si hay menos productos, se muestran los que existan; sin ninguno, la sección no aparece.

**Tarjetas:** usan el mismo componente del catálogo: foto, nombre, S/ y US$ (misma cotización), corazón y carrito. Cada una abre su ficha.

## 4. Persistencia de favoritos

### 4.1 Funcionamiento actual (activo)

- Un único estado (`FavoritesContext`) alimenta catálogo, ficha, recomendados, «Me gustan» y el contador del menú. Quitar un favorito en cualquier sitio lo actualiza en todos.
- **Visitante:** se guardan en `localStorage` con la clave `joyasMeliaFavorites:guest`.
- **Con sesión:** clave propia por cuenta, `joyasMeliaFavorites:user:<id>`. Dos cuentas en el mismo navegador nunca comparten favoritos, y el visitante no ve los de ninguna cuenta.
- **Al iniciar sesión:** los favoritos de invitado se **fusionan** con los de la cuenta, sin duplicados ni pérdidas, y la lista de invitado se vacía para que no pase a otra cuenta.
- **Al cerrar sesión:** se vuelve a la lista de invitado, que está vacía. Los de la cuenta se conservan para su próximo inicio de sesión.
- **Durante la recuperación de la sesión** no se carga ninguna lista. Así no aparecen por un instante los favoritos de otro dueño.
- Si se cambia en otra pestaña, se sincroniza mediante el evento `storage`.
- **Datos guardados:** solo el identificador de producto y la fecha (`{v:1, items:[{id, addedAt}]}`). No se guardan precios, nombres ni datos personales.
- «Me gustan» lee la foto, el nombre y el precio de la BD; un favorito retirado del catálogo no se muestra y se avisa.

### 4.2 Límite actual

Los favoritos de una cuenta viven en el navegador donde se marcaron. No se ven desde otro dispositivo y se pierden si se borran los datos del navegador.

### 4.3 Propuesta H1: favoritos en la cuenta (no aplicada)

**Por qué es necesaria:** para lo anterior no existe ninguna tabla reutilizable (sección 1).

**Qué contiene** (`supabase/propuestas/H1-favoritos-cuenta.PROPUESTA-NO-EJECUTADA.sql`):
- Tabla `public.user_favorites (user_id, product_id, created_at)`, con clave primaria `(user_id, product_id)` para que no haya duplicados.
- RLS: cada cliente solo ve, añade y quita los suyos. `anon` no tiene acceso y no existe permiso de UPDATE.
- `ON DELETE CASCADE` desde la cuenta y desde el producto: un favorito no es historial de ventas y no debe bloquear la eliminación F2.
- Límite de 500 favoritos por usuario.
- Comprobación previa que aborta si se ejecuta dos veces.
- No modifica `products`, `profiles`, Auth ni Storage.

**Reversión:** `H1-favoritos-cuenta.REVERSION-NO-EJECUTADA.sql`. Antes hay que desactivar el uso desde el frontend.

**Prueba local en PGlite:** sobre la réplica de producción (E2.1 + E2.2), **26/26 correctas**. Cubre:
- aislamiento entre clientes;
- falsificación de `user_id` rechazada;
- `anon` sin acceso;
- duplicados y `ON CONFLICT DO NOTHING`;
- FK y cascadas;
- límite de favoritos;
- reversión y nueva aplicación.

**Activación:** tras aplicar y verificar H1, cambiar `FAVORITES_REMOTE_ENABLED` a `true`. El código ya está escrito:
- al iniciar sesión une la lista local con la de la cuenta y sube las que falten;
- cada toque añade o quita la fila correspondiente.

Ese código está probado contra un cliente simulado (`favoritesApi.test.ts`), **no contra Supabase**.

## 5. Vista «Me gustan»

- **Acceso:** primer elemento del menú de tres líneas, con icono de corazón y contador de guardados. Mismo estilo del menú. Ruta `/me-gustan`.
- **Contenido:**
  - título «Me gustan» y número de productos;
  - tarjetas idénticas a las del catálogo (foto, nombre, S/, US$, corazón y carrito), del favorito más reciente al más antiguo.
- **Quitar:** pulsar el corazón retira la tarjeta al instante y actualiza el resto de vistas.
- **Añadir al carrito:** directo, o con el selector si el producto tiene opciones.
- **Estado vacío:** «Aún no tienes productos favoritos» y «Pulsa el corazón de tus productos preferidos para guardarlos aquí.», con el botón «Volver al catálogo». Con favoritos aparece el acceso «Seguir explorando».
- Los favoritos se mantienen al cerrar el menú, cambiar de página o recargar (comprobado en el navegador).

## 6. Nuevo orden del carrito

**Regla general:** se ordena por **fecha de la última adición**, de la más reciente a la más antigua.
- Cada línea guarda `addedAt`; el formato pasa a **v3** y sigue sin precios.
- La marca de tiempo es estrictamente creciente, de modo que dos adiciones en el mismo milisegundo no empatan.

| Situación | Regla definida |
|---|---|
| Añadir desde catálogo, ficha, recomendados o «Me gustan» | La línea va **arriba** |
| Volver a añadir un producto con las mismas opciones | Suma 1 a la cantidad **y sube arriba** (es su última adición). No se duplica |
| Mismo producto con otra talla, material o largo | Es otra línea y entra arriba |
| «+» dentro del panel del carrito | Suma la unidad **sin mover la línea**, para que no salte bajo el dedo |
| «−» y eliminar | No reordenan. Con 0 unidades la línea se elimina y el resto conserva su orden |
| Recargar la página | Se conserva el orden (se lee `addedAt`) |
| Carrito guardado antes del cambio (v2, sin fecha) | Se sigue leyendo. Como v2 guardaba del más antiguo al más reciente, la posición se usa como fecha relativa y se muestra con el más reciente primero. Nada se pierde |

- Se aplica en todas las vistas que leen el carrito: panel lateral, contador y checkout. **El código del checkout no se tocó**, pero su resumen y el mensaje de WhatsApp listan ahora los productos en este mismo orden.
- Subtotal, envío y total no cambian. `computeTotals` da el mismo resultado con el carrito en cualquier orden (comprobado). Total de la captura: S/ 8,195.00 = 2,499 + 2 × 1,599 + 599 + 1,899.

## 7. Pruebas

| Prueba | Resultado |
|---|---|
| Suite completa (Vitest) | **26 archivos · 479/479** (antes 451) |
| `tsc --strict` | exit 0 |
| Build (en el scratchpad) | OK. `dist/` sin cambios |
| PGlite H1 | 26/26 |
| `pages/favorites.test.tsx` (8 casos) | El corazón se comparte entre catálogo, ficha, recomendados y «Me gustan»; persiste tras recargar; separación entre cuentas, invitado y fusión al iniciar sesión; vista «Me gustan» (orden, foto, S/, US$, carrito, quitar); estado vacío y volver al catálogo; favorito retirado; orden botón, mensaje y recomendados; recomendados reales, sin el actual, sin inactivos ni duplicados; estables en la misma sesión |
| `context/cartOrder.test.tsx` (6, con el `AppContext` real) | Ejemplo del pedido en orden inverso; persistencia v3 al recargar; volver a añadir sube la línea con cantidad 2; «+» y «−» no reordenan; «−» funciona con material; eliminar; migración desde v2; totales iguales en cualquier orden |
| `favorites.test.ts` (5), `recommendations.test.ts` (5), `favoritesApi.test.ts` (4) | Lógica pura y forma de las consultas de H1 |

**Mutaciones** (cambié el código adrede para comprobar que las pruebas fallan; después lo restauré y lo verifiqué). Detectadas:
- lectura del carrito sin ordenar por fecha;
- nuevo producto al final;
- «+» del carrito que mueve la línea;
- lista de invitado que no se vacía;
- una sola clave para todas las cuentas;
- recomendados que no excluyen el producto actual;
- recomendados con duplicados;
- favoritos que no se guardan.

Una variante («nuevo al final, pero reordenado») resultó equivalente al código correcto, porque el orden posterior la corrige. La sustituí por la mutación real, que sí falla.

**Navegador** (arnés local con el `AppContext` y el `FavoritesContext` reales sobre el Supabase simulado; sesión simulada):
- **Flujo completo a 390 y 1366 px:**
  - marcar en el catálogo y recargar: siguen marcados;
  - en la ficha: corazón marcado y recomendados con foto, S/ y US$;
  - menú: «Me gustan» es el primer elemento;
  - vista «Me gustan»: quitar un favorito lo retira y el catálogo se actualiza;
  - estado vacío correcto;
  - el visitante no ve los favoritos de la cuenta.
- **8 anchos** (360, 375, 390, 430, 768, 1024, 1366 y 1440): sin desbordamiento horizontal; mensaje de pago 58 px bajo el botón; recomendados: 4 en móvil, 6 en 768 y 1024, y 7 en 1366 y 1440 (el arnés solo tiene 7 candidatos activos).
- **Carrito:** el orden se invierte y se conserva al recargar; un carrito v2 se abre con el más reciente primero.

## 8. Capturas antes y después

En `evidencias-visual-actuales/favoritos-recomendados-carrito/`:

**`antes/`**
- `detalle-*.png`, `menu-*.png` y `carrito-*.png` en los 8 anchos;
- `carrito-orden-390.png`;
- `metricas.json`.

**`despues/`**
- las mismas, más `me-gustan-*.png`;
- `catalogo-corazones-{390,1366}.png`, `menu-abierto-{390,1366}.png`, `me-gustan-lleno-{390,1366}.png` y `me-gustan-vacio-{390,1366}.png`;
- `recomendados-1366-en-pantalla.png`.

En las capturas de página completa en escritorio, la segunda fila de recomendados puede salir en blanco porque la animación de entrada no llega a pintarse fuera de la pantalla. `recomendados-1366-en-pantalla.png` muestra las dos filas tal como se ven al desplazarse.

## 9. Limitaciones y pendientes

1. **Favoritos entre dispositivos:** requieren aplicar **H1** (SQL no ejecutado) y activar `FAVORITES_REMOTE_ENABLED`. Mientras tanto se guardan en el navegador, por cuenta.
2. **Favoritos de invitado en un equipo compartido:** pasan a la cuenta que inicie sesión primero en ese navegador. Es el comportamiento habitual, pero conviene confirmarlo.
3. **Mensaje de pago:** «Pagas al momento de la entrega» se conservó porque así se pidió. Sin embargo, en la tarea anterior se quitaron del checkout las afirmaciones sobre el método de pago, porque el pago se coordina por WhatsApp. Conviene confirmar que este texto sigue siendo correcto para el negocio.
4. **Orden en el checkout:** el resumen y el mensaje de WhatsApp siguen ahora el orden del carrito (más reciente primero), sin cambios en su código. Si se prefiere otro orden ahí, habría que decidirlo aparte.
5. **Arnés:** la verificación en el navegador usa Supabase y la sesión simulados (datos de demostración). Falta probar con la base real, que tiene más productos y por tanto 8 recomendados en escritorio.

## 10. Ampliación: «También te puede gustar» en «Me gustan» y «Novedades»

### 10.1 Qué se añadió

Debajo de la lista principal de «Me gustan» y de «Novedades» aparece una sección discreta, **«También te puede gustar»**. Muestra productos reales del catálogo al azar y usa las mismas tarjetas de siempre: foto, nombre, S/ y US$, corazón y botón de carrito. No se rehízo nada de lo ya aprobado. La sección reutiliza el componente de recomendados del detalle, la misma semilla de sesión y el mismo `ProductCard`.

### 10.2 Archivos

| Archivo | Cambio |
|---|---|
| `src/lib/recommendations.ts` | Nueva función `pickRecommendationsExcluding`. `pickRecommendations` (detalle) no cambia. |
| `src/app/components/shop/RecommendedProducts.tsx` | Admite dos modos. El modo detalle (`currentId`) se comporta exactamente igual que antes. El modo listado (`excludeIds` + `context`) usa el título «También te puede gustar». |
| `src/app/components/shop/ProductCard.tsx` | Nueva prop opcional `showNewBadge` (por defecto `true`, así que nada cambia donde ya se usaba). |
| `src/app/pages/CatalogPage.tsx` | La sección aparece solo en la vista «Novedades», debajo de la cuadrícula. |
| `src/app/pages/FavoritesPage.tsx` | La sección aparece debajo de la lista de favoritos. |
| `src/lib/recommendations.test.ts` | 3 pruebas nuevas, 8 en total. |
| `src/app/pages/recommendationSections.test.tsx` | Nuevo archivo, 10 pruebas. |
| `src/app/pages/favorites.test.tsx`, `catalogNovelties.test.tsx` | Ahora hay dos listas en la página, así que las consultas se limitan a la lista principal. Lo que se comprueba no cambia. |

### 10.3 Reglas de selección

- **Solo productos activos y sin repetidos.** Primero se eliminan los ids duplicados y los productos inactivos.
- **Selección estable.** Se baraja todo el catálogo activo con la semilla de la sesión (`sessionStorage.joyasMeliaRecSeed`) combinada con el contexto (`me-gustan` o `novedades`). Después se quitan los excluidos.
  - Por eso, marcar un recomendado como favorito solo lo saca de la sección. Los demás conservan su orden y no hay reordenamientos bruscos.
  - Los nuevos renders de React no cambian nada.
  - En una visita nueva (otra sesión del navegador) la selección puede ser distinta.
- **Máximo 10 recomendados.** Se ven 4 en móvil, 6 desde 768 px, 8 desde 1280 px y 10 desde 1536 px.
- **Pocos productos.** Si hay menos candidatos, se muestran los que haya. Si no queda ninguno, la sección no aparece.

**«Me gustan»**
- Excluye todos los favoritos.
- Si el usuario no tiene favoritos, la sección aparece también debajo del estado vacío.
- Al marcar un recomendado, el producto pasa a la lista principal sin que la sección se desmonte ni parpadee. Este fallo se detectó y se corrigió durante la tarea.
- Al desmarcarlo, vuelve a su sitio en la sección.

**«Novedades»**
- Excluye **todas** las novedades vigentes, incluidas las que un filtro esté ocultando en ese momento. Así ningún producto que sea novedad acaba en la sección.
- La regla de los 45 días no se tocó.
- Las tarjetas de la sección no llevan la insignia «Nuevo» (`hideNewBadge`).
- En el catálogo completo la sección no aparece.

### 10.4 Diseño

- Se mantienen la identidad morada/lavanda, Poppins y las tarjetas actuales.
- La sección se separa con un filete fino (`border-jm-border`) y un margen superior proporcionado: `mt-7` en móvil y `lg:mt-12` en escritorio.
- El título es discreto: 15 px en móvil y 18 px en escritorio, seminegrita, color `jm-muted-strong`. Es más pequeño que el título de la página.
- La cuadrícula es la misma del listado principal. Las tarjetas de la sección miden exactamente lo mismo que las principales en los 7 anchos medidos, así que no se agrandaron ni tarjetas ni textos.

### 10.5 Pruebas y resultados reales

| Verificación | Resultado |
|---|---|
| Suite completa (`vitest run`) | **27 archivos, 492/492 aprobadas** |
| TypeScript estricto (`tsc --strict`, todo `src` y `api`) | **exit 0** |
| Build (`vite build` a una carpeta temporal) | **OK**. `dist/` sin cambios (`git status dist` vacío). |

**Pruebas nuevas**
- Las dos secciones aparecen debajo de la lista principal.
- Excluyen los productos ya mostrados.
- No hay duplicados ni productos inactivos.
- No aparece la insignia «Nuevo» en la sección de Novedades. Con un filtro activo, las novedades ocultas siguen excluidas.
- Corazón y carrito funcionan en las dos secciones.
- Marcar o desmarcar un recomendado lo mueve correctamente y los demás conservan su orden.
- La selección es estable al volver a montar la página.
- Con pocos productos se muestran los disponibles. Sin candidatos, la sección no aparece.

**Pruebas de mutación** (se rompió el código a propósito y luego se restauró). Cada una hizo fallar las pruebas:

| Mutación | Pruebas fallidas |
|---|---|
| Sin exclusión | 8 |
| Incluir inactivos | 4 |
| Rebarajar al cambiar la exclusión | 2 |
| Excluir solo las novedades visibles | 1 |
| Desmontar la sección al marcar un favorito | 1 |
| Ignorar `hideNewBadge` | 1 |

**Navegador** (arnés con la app real y Supabase simulado; anchos 360, 390, 430, 768, 1024, 1366 y 1440). Las métricas están en `metricas.json`:
- La sección está presente en las 3 ubicaciones. En «Me gustan» y «Novedades» queda debajo de la lista principal.
- Ningún favorito ni ninguna novedad aparece en su sección. Las tarjetas de la sección de Novedades no llevan «Nuevo».
- Las tarjetas recomendadas tienen el mismo ancho que las principales en cada ancho.
- La selección es la misma en todos los anchos dentro de la sesión.
- No hay desbordamiento horizontal.
- **Flujo interactivo a 390 px** (`rec-flow`):
  - con 1 favorito, se marcó «Pulsera Baby Premium» desde la sección: pasó a la lista principal y los otros 6 recomendados conservaron su orden;
  - se añadió un recomendado al carrito: el contador pasó a 1;
  - tras recargar la página, favoritos y recomendados siguieron iguales.

### 10.6 Capturas

En `evidencias-visual-actuales/favoritos-recomendados-carrito/ampliacion-tambien-te-puede-gustar/`:
- `1-detalle-<ancho>.png`
- `2-me-gustan-<ancho>.png`
- `3-novedades-<ancho>.png`
- `2-me-gustan-tras-marcar-recomendado-390.png`

Hay una captura por cada uno de los 7 anchos en las tres primeras series. Revisé a ojo `2-me-gustan-390`, `3-novedades-390` y `3-novedades-1366`: la sección se ve discreta, alineada y con las tarjetas del mismo tamaño.

### 10.7 Limitaciones

1. En el arnés, 3 productos de demostración llevan una fecha reciente **solo en el mock** (`scratchpad`), para que «Novedades» tenga contenido. Los datos del proyecto no se tocaron.
2. En «Me gustan», un recomendado que sea realmente nuevo sí muestra «Nuevo», porque solo se pidió quitarlo en «Novedades».
3. En las capturas de página completa puede verse la barra inferior fija superpuesta, o tarjetas fuera de pantalla sin pintar por la animación de entrada. Es un efecto de la captura, no de la página.
4. Falta verlo con la base real. Tiene más productos, así que la sección mostrará más tarjetas en escritorio.

---

**Veredicto: APROBADO PARA REVISIÓN VISUAL**

Recomendados en el detalle, «Me gustan», menú y orden del carrito están completos y verificados en móvil y escritorio. La ampliación «También te puede gustar» en «Me gustan» y «Novedades» también: 492/492 pruebas, TypeScript estricto y build correctos, y comprobación en el navegador en 7 anchos. Los favoritos son reales y persistentes en cada navegador. Su copia en la cuenta depende de aplicar la propuesta H1, que sigue pendiente de autorización.
