# Corrección del foco del logo y de la visibilidad de Perfil en el encabezado — Joyas Meliá

Fecha: 2026-12-25 · Rama `fase-2-auth` · sin commits nuevos.

## 1. Logo «Joyas Meliá»: resaltado persistente

### Causa
1. El logo es un enlace (`FullCatalogLink`) que navega por programa (`preventDefault` + `navigate`). La cabecera **no se vuelve a montar** al cambiar de ruta, así que, tras tocarlo o hacer clic, **el logo conserva el foco**.
   - Reproducido en el navegador: `document.activeElement === logo` después del toque (390 y 768, contexto táctil real) y del clic (1024, 1280 y 1440).
2. La regla global de `src/styles/theme.css` dibuja `:focus-visible { outline: 2px solid var(--jm-secondary) }`: el contorno morado `rgb(112, 69, 197)`.
3. Cualquier circunstancia que active `:focus-visible` sobre ese elemento enfocado muestra el contorno, y este **permanece** mientras el logo tenga el foco. Ocurre con navegadores móviles cuyas reglas lo activan con el toque, y con cualquier pulsación de tecla posterior (teclado externo, lector de pantalla, algunas acciones del teclado virtual).
   - Reproducido: tras tocar el logo y pulsar una tecla, `:focus-visible = true` y aparece el contorno de 2 px (captura `logo-antes/logo-toque-tras-tecla-390.png`).

No había `ring` ni `box-shadow` en el logo: el contorno venía solo de `outline`. El resaltado táctil (`-webkit-tap-highlight-color`) ya era transparente.

### Corrección aplicada
- **`src/app/navigation/fullCatalog.tsx`:** nueva opción `blurOnPointer` (desactivada por defecto).
  - Si el enlace se activa con ratón o toque (`event.detail > 0`), suelta el foco antes de navegar. Con teclado (Enter, `detail === 0`) **conserva el foco**.
  - El enlace del pie no la usa, así que su comportamiento no cambia.
- **`src/app/components/Header.tsx`:** el logo activa `blurOnPointer` y declara su foco de forma explícita:
  - `focus:outline-none`: sin contorno si el foco no es de teclado;
  - `focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-jm-secondary`: contorno visible con teclado;
  - `[-webkit-tap-highlight-color:transparent]`.
- **Se mantiene:** el efecto `hover:opacity-80`, la navegación al catálogo completo y la limpieza de filtros (`FullCatalogLink` → `useOpenFullCatalog`).
- **Fallo detectado y corregido durante la verificación:** en Tailwind 4, `focus:outline-none` fija `outline-style: none`. Sin `focus-visible:outline-solid`, el anillo de teclado quedaba invisible. Se añadió, y la prueba automatizada ahora lo exige.

## 2. Perfil invisible para administradores

### Causa
En `Header.tsx`, el botón Perfil y el botón del menú hamburguesa estaban envueltos en `{!isAdmin && (…)}`. Con la sesión de administrador solo quedaba el carrito.

Verificado en el «antes» en 390, 768, 1024, 1280 y 1440: administrador = `Abrir carrito`; visitante y cliente = `Iniciar sesión / Mi perfil · Abrir carrito · Abrir menú`.

### Corrección aplicada
- Se quitaron las dos condiciones `!isAdmin` y el uso de `useAuth` en el encabezado.
- Ahora se muestran siempre, una sola vez y en este orden: **Logo · Perfil · Carrito (con contador) · Menú**, igual para visitante, cliente y administrador. No hay botones duplicados y el diseño no cambia.

**Permisos sin cambios:**
- Perfil solo navega: `/perfil` con sesión y `/login` sin ella, exactamente como antes para el cliente.
- La página `/perfil` ya decide qué mostrar según el rol: el botón del panel aparece **solo** para el administrador.
- El menú hamburguesa muestra solo las colecciones públicas (Para ellas, Para ellos, Babys).
- El encabezado no contiene ningún enlace a `/admin`.
- `RequireAdmin.tsx`, `routes.tsx`, `AuthContext.tsx` y `ProfilePage.tsx` no se modificaron.

## 3. Archivos

| Archivo | Cambio |
|---|---|
| `src/app/components/Header.tsx` | Foco del logo; Perfil y menú visibles para todas las sesiones. |
| `src/app/navigation/fullCatalog.tsx` | Opción `blurOnPointer` (por defecto, desactivada). |
| `src/app/components/headerAccess.test.tsx` | Nueva: 14 pruebas. |

**Sin cambios:**
- banner, catálogo, fotografías y encuadres;
- productos y datos, precios y lógica USD/PEN;
- novedades, filtros, carrito, navegación inferior y pie;
- estilos globales;
- propuestas SQL: hashes G1, G2 y N1 sin cambios;
- `dist/` (`git status dist` vacío).

## 4. Pruebas ejecutadas

### Automatizadas
| Prueba | Resultado |
|---|---|
| Vitest (suite completa) | **18 archivos, 424/424 aprobadas** |
| `headerAccess.test.tsx` | 14/14 (detalle abajo) |
| `cartAccess.test.tsx` | 5/5, sin cambios: carrito y navegación inferior de cliente y administrador |
| TypeScript estricto | exit 0 |
| Build de Vite (al scratchpad) | correcto |

**Detalle de `headerAccess.test.tsx`:**
- **Por cada sesión** (visitante, cliente, administrador):
  - logo, Perfil, carrito con contador turquesa y menú, una vez cada uno y en orden;
  - Perfil navega a `/login` (visitante) o a `/perfil` (cliente, administrador), y no hay enlaces `/admin`;
  - el menú abre las 3 colecciones públicas y se cierra;
  - el carrito se abre.
- **Logo con ratón o toque:** navega a `/catalogo` y suelta el foco.
  - Comprobado que esta prueba **falla sin la corrección** y pasa con ella.
- **Logo con teclado** (Tab + Enter): navega y conserva el foco, con indicador visible (`outline-solid`).

### En navegador

**Logo** (build de producción local, datos reales, entrando desde la vista de novedades):

| Caso | ¿Navega al catálogo completo? | ¿El logo queda enfocado? | `:focus-visible` | Contorno |
|---|---|---|---|---|
| Antes · toque 390 y 768 + tecla | sí | sí | **sí** | **2 px morado persistente** |
| Después · toque 390 y 768 | sí (17 tarjetas) | no | no | ninguno |
| Después · toque + tecla | — | no | no | ninguno |
| Después · clic 1024, 1280 y 1440 | sí | no | no | ninguno |
| Después · teclado (Tab) | sí con Enter (17 tarjetas) | sí | sí | **2 px sólido morado (accesible)** |

**Sesiones:** arnés local con sesiones **simuladas**, sin credenciales ni Supabase, que renderiza la cabecera real del repositorio. El «antes» usa una copia de la cabecera anterior (`scripts/HeaderBefore.tsx`).

| Sesión | Antes (390 a 1440) | Después (390, 768, 1024, 1280 y 1440) |
|---|---|---|
| Visitante | Iniciar sesión · Carrito · Menú | Iniciar sesión · Carrito · Menú |
| Cliente | Mi perfil · Carrito · Menú | Mi perfil · Carrito · Menú |
| Administrador | **solo Carrito** | **Mi perfil · Carrito · Menú** |

**En todos los anchos y estados del «después»:**
- contador «3» blanco sobre turquesa `rgb(15, 127, 113)`;
- sin desborde horizontal.

**Funcional en 1440:**
- el menú muestra Para ellas, Para ellos y Babys en los tres estados;
- Perfil lleva al visitante a `#/login`;
- el cliente llega a `#/perfil` con la etiqueta «Cliente» y sin botón de panel;
- el administrador llega a `#/perfil` con la etiqueta «Administrador» y con botón de panel.

**Consola:** sin errores en el build local (el 404 del favicon solo aparece en el arnés).

## 5. Capturas
Carpeta `evidencias-visual-actuales/correccion-logo-perfil/`:
- `resumen-antes-despues.png`: comparación en una sola imagen.
- `logo-antes/` y `logo-despues/`:
  - `logo-toque-{390,768}`;
  - `logo-toque-tras-tecla-{390,768}`;
  - `logo-clic-1440`;
  - `logo-teclado-1440`.
- `sesiones-antes/`: `encabezado-{visitor,client,admin}-{390,1440}`.
- `sesiones-despues/`:
  - lo mismo que `sesiones-antes/`;
  - `menu-{visitor,client,admin}-1440`;
  - `perfil-{client,admin}-1440`.
- `scripts/`: los scripts de QA, sus salidas completas y la copia de la cabecera anterior que se usó en el arnés.

## 6. Limitaciones y estados no verificados
1. **Sesiones reales no probadas en el navegador:** cliente y administrador se verificaron con sesiones simuladas, en el arnés local y en pruebas automatizadas, sin iniciar sesión real, para no usar credenciales. La cabecera renderizada es la del repositorio.
2. **Dispositivos físicos:** el contorno persistente en un dispositivo concreto (Safari de iOS, Chrome o Samsung Internet en Android) no se pudo observar en un equipo real. Se reprodujo el mecanismo en Chromium con toque real y una pulsación de tecla posterior. La corrección elimina la causa de raíz (el logo ya no conserva el foco tras tocarlo), por lo que no depende de las reglas de cada navegador.
3. **Otros controles:** el resto de botones mantiene el foco global de `theme.css`, sin cambios, como pide el encargo.

## 7. Confirmaciones
- No se ejecutó SQL ni se modificaron datos.
- No se desplegó ni se tocó producción ni las variables de entorno.
- No se hicieron commits ni push y no se tocó `dist/`.
- Los servidores locales (preview y arnés) se detuvieron al terminar.

## 8. Veredicto

**APROBADO PARA REVISIÓN VISUAL**
