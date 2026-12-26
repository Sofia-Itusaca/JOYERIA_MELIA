# Joyas Meliá — Auditoría final de limpieza y Git

**Fecha:** 26-12-2026 · **Rama:** `fase-2-auth` · **HEAD:** `894f3a4e` («merge: integrate main into fase-2-auth», 25-12-2026)

**Fase:** solo auditoría. Durante esta revisión:
- no se borró, movió ni modificó ningún archivo del proyecto (el único archivo nuevo es este informe);
- no se instalaron ni desinstalaron dependencias;
- no se ejecutó SQL;
- no se tocaron Supabase, Vercel ni `dist/`;
- no hubo commits, push, merge ni cambio de rama.

**Cómo se obtuvieron los datos.** Todo sale de comandos de solo lectura:
- `git status`, `git ls-files`, `git log` y `git check-ignore`;
- un análisis de imports desde los puntos de entrada reales (`index.html → src/main.tsx`, incluido el `import()` dinámico, `api/*.ts` y `vite.config.ts`);
- `tsc --strict --noUnusedLocals --noUnusedParameters`;
- búsquedas de patrones de secretos y datos personales. En ellas solo se registraron nombres de archivo; ningún valor se mostró ni se copió aquí.
- No se leyó `.env.local`.

### Clasificación

| Etiqueta | Significado |
|---|---|
| **ELIMINABLE** | Sin uso comprobado. Retirarlo no afecta a la app. Se hará solo cuando lo autorices, en una fase aparte con pruebas y build. |
| **CONSERVAR** | Necesario o útil. No se toca. |
| **REVISAR CON AUTORIZACIÓN** | Hay una decisión tuya de por medio, o el cambio tiene algún riesgo. |
| **SENSIBLE / NO PUBLICAR** | No debe llegar a GitHub. |

---

## 0. Resumen

**Lo más importante antes de publicar:**

1. **`dist/` está versionado aunque figura en `.gitignore`.** Hay 3 archivos de un build de marzo de 2026 (`dist/index.html`, `dist/assets/index-CQxvrGju.js`, `dist/assets/index-XZvTScyC.css`). Se versionaron antes de que existiera la regla, y `.gitignore` no saca del repositorio lo que ya estaba dentro. Se corrige con `git rm -r --cached dist`, que solo lo retira del índice y mantiene la carpeta local. Necesita tu autorización (§4.3).
2. **40 archivos nuevos (sin versionar) son imprescindibles para compilar la app.** Los usan archivos ya versionados y modificados (§4.2). Si se publica solo lo modificado, el build de Vercel falla. Hay que incluirlos en el mismo commit.
3. **`evidencias-visual-actuales/` ocupa 177 MB** en 18 carpetas de capturas. No es código y no debería ir al repositorio (§2.7).
4. **Residuos de Figma:**
   - el nombre del paquete es `@figma/my-make-file`;
   - el README enlaza al archivo de diseño de Figma;
   - `ATTRIBUTIONS.md` habla de «Figma Make file»;
   - `guidelines/Guidelines.md` es la plantilla de Figma Make, sin contenido propio;
   - hay un componente sin uso (`src/app/components/figma/ImageWithFallback.tsx`).

   En el código de la app no hay referencias a Figma: ni `figma:asset`, ni imports, ni URLs (§1).
5. **43 de las 57 dependencias de npm no se usan.** Entre ellas están MUI y Emotion, que pesan mucho, más 34 componentes shadcn/ui sin uso (§2.1 y §2.2).
6. **No se encontraron secretos** en lo que se publicaría (§4.5):
   - ni JWT ni claves `sb_secret_` / `sb_publishable_` con valor;
   - ni claves `sk_` / `pk_` / AWS;
   - ni URL de proyecto Supabase.

   `.env.local` está ignorado, y en el historial solo se versionó `.env.example`.

| Clasificación | Hallazgos |
|---|---|
| ELIMINABLE | 9 grupos |
| CONSERVAR | 20 grupos |
| REVISAR CON AUTORIZACIÓN | 13 grupos |
| SENSIBLE / NO PUBLICAR | 6 grupos |

---

## 1. Figma: residuos en el código, archivos locales y recursos remotos

### 1.1 Residuos o referencias dentro del código y la configuración

| Ruta | Hallazgo | Referencias | Riesgo de eliminación | Clasificación y recomendación |
|---|---|---|---|---|
| `src/app/components/figma/ImageWithFallback.tsx` | Componente de la plantilla de Figma Make. | Ningún archivo lo importa (comprobado con el análisis de imports). La app usa `shop/ProductPhoto.tsx`. Está en git como modificado (` M`). | Nulo | **ELIMINABLE**, junto con su carpeta `figma/`. |
| `package.json` → `"name": "@figma/my-make-file"` | Nombre heredado de Figma Make. | También en `package-lock.json`, líneas 2 y 8. | Bajo. Cambiar el nombre no afecta al build. | **REVISAR CON AUTORIZACIÓN.** Renombrar a algo como `joyas-melia` (`package-lock.json` se actualiza solo al reinstalar). |
| `package.json` → script `"start": "vite --host 0.0.0.0 --port 3407"` | Script del entorno de Figma Make (puerto 3407). | Ni Vercel (`vercel.json` usa `npm run build`) ni la documentación lo usan. | Bajo | **REVISAR CON AUTORIZACIÓN.** Quitarlo o dejarlo como alternativa local. |
| `package.json` → `"pnpm": { "overrides": { "vite": "6.3.5" } }` | Bloque de pnpm heredado. El proyecto usa npm (`package-lock.json`), así que no tiene efecto. | Ninguna | Nulo | **ELIMINABLE.** `vite` ya está fijado a 6.3.5 en `devDependencies`. |
| `package.json` → `peerDependencies` de `react` y `react-dom`, marcadas `optional` | Patrón de Figma Make: React no figura en `dependencies`. Hoy funciona porque npm 7+ instala las dependencias «peer» (en `package-lock.json` aparece `react 18.3.1` con `peer: true`). | Toda la app | Medio si se toca mal | **REVISAR CON AUTORIZACIÓN.** Pasar `react` y `react-dom` a `dependencies` hace el proyecto más robusto, por ejemplo con `npm ci --legacy-peer-deps` u otros gestores. Requiere reinstalar y volver a probar. |
| `README.md` | Texto de plantilla en inglés: «This is a code bundle… original project is available at https://www.figma.com/design/…». | Ninguna | Nulo | **REVISAR CON AUTORIZACIÓN.** Reescribir con la descripción real, la instalación, las variables (nombres de `.env.example`), las pruebas y el despliegue. Decide tú si se mantiene el enlace a Figma: expone el ID del archivo de diseño. |
| `ATTRIBUTIONS.md` | «This Figma Make file includes components from shadcn/ui (MIT)… photos from Unsplash.» | Ninguna | Las licencias exigen conservar la atribución. | **CONSERVAR** el contenido, quitando la mención a «Figma Make file». Revisa si las fotos de Unsplash siguen en uso: las de producto vienen de Supabase Storage y `mock-data.ts` usa URLs de Unsplash. |
| `guidelines/Guidelines.md` | Plantilla de Figma Make («Add your own guidelines here»), sin contenido propio. | Ninguna | Nulo | **ELIMINABLE**, con su carpeta `guidelines/`. El contexto real del proyecto está en `PRODUCT.md`. |
| `postcss.config.mjs` | Archivo de plantilla que exporta `{}` y solo tiene comentarios. | Vite lo detecta, pero no hace nada. | Bajo | **REVISAR CON AUTORIZACIÓN.** Se puede quitar; el build no cambia con Tailwind 4 y `@tailwindcss/vite`. Dejarlo tampoco molesta. |

### 1.2 Archivos locales exportados desde Figma
- **No hay exportaciones de Figma en el repositorio:** ni `.fig`, ni carpetas `figma-export`, ni `src/imports`, ni `src/assets` con recursos `figma:asset`.
- **Recursos visuales:** el único archivo en `public/` es `public/logo.png` (94 KB), que usa `BrandMark.tsx`. Es un recurso propio de la marca → **CONSERVAR**.

### 1.3 Recursos del espacio de trabajo remoto de Figma
- **Archivo de diseño:** `figma.com/design/GPQKRd4vc4SsHFzQkjqis5/Ecommerce-Joyas-Meliá`. Es externo, no se ha tocado ni se debe tocar desde aquí → **CONSERVAR**.
- **Única referencia local:** está en `README.md` (§1.1).

---

## 2. Archivos innecesarios

### 2.1 Dependencias de npm sin uso

Comprobación: análisis de imports transitivo desde `src/main.tsx`, `api/*.ts` y `vite.config.ts`, más la importación CSS de `tailwind.css`.
- **Dependencias de producción:** 57 en total; la app y la API usan 14.
- **Usadas:** `@radix-ui/react-dialog`, `-label`, `-select`, `-slot`, `-tabs`, `-tooltip`, `@supabase/supabase-js`, `class-variance-authority`, `clsx`, `lucide-react`, `react-router-dom`, `sonner`, `tailwind-merge` y `tw-animate-css`.

| Dependencias | Motivo | Riesgo | Clasificación y recomendación |
|---|---|---|---|
| `@mui/material`, `@mui/icons-material`, `@emotion/react`, `@emotion/styled` | Ningún archivo las importa, ni siquiera los componentes de plantilla. Son las más pesadas de instalar. | Nulo para el build (no entran en el bundle porque no se importan). | **ELIMINABLE** con `npm uninstall`, en la fase de limpieza. |
| `canvas-confetti`, `date-fns`, `motion`, `next-themes`, `react-dnd`, `react-dnd-html5-backend`, `react-popper`, `@popperjs/core`, `react-responsive-masonry`, `react-slick` | Ningún archivo las importa. | Nulo | **ELIMINABLE.** |
| `@types/react-router-dom` (v5) | Tipos de React Router 5. El proyecto usa React Router 7, que trae sus propios tipos. | Nulo. Si acaso, puede crear conflictos de tipos. | **ELIMINABLE.** |
| `react-router` (7.13.0, declarada aparte) | La app importa solo `react-router-dom`, que ya incluye `react-router` como dependencia propia. | Bajo, aunque podría dejar dos versiones si no coinciden. | **REVISAR CON AUTORIZACIÓN.** Quitar la declaración directa y dejar que la resuelva `react-router-dom`. |
| `@radix-ui/react-accordion`, `-alert-dialog`, `-aspect-ratio`, `-avatar`, `-checkbox`, `-collapsible`, `-context-menu`, `-dropdown-menu`, `-hover-card`, `-menubar`, `-navigation-menu`, `-popover`, `-progress`, `-radio-group`, `-scroll-area`, `-separator`, `-slider`, `-switch`, `-toggle`, `-toggle-group`, `cmdk`, `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-hook-form`, `react-resizable-panels`, `recharts`, `vaul` | Solo las importan componentes shadcn/ui que la app no usa (§2.2). | Nulo si se retiran **junto con** esos componentes; si no, rompen la compilación de TypeScript. | **ELIMINABLE en bloque con §2.2.** Si prefieres conservar la biblioteca para el futuro, quedan como están. |
| `typescript`, `@types/react`, `@types/react-dom`, `@testing-library/dom` (desarrollo) | No se importan, pero son herramientas: TypeScript estricto, tipos y dependencia «peer» de `@testing-library/react`. | Alto: se rompen la comprobación de tipos y las pruebas. | **CONSERVAR.** |

### 2.2 Componentes sin uso

**De la plantilla shadcn/ui (34 archivos).** Están en `src/app/components/ui/` y no se pueden alcanzar desde la app ni desde la API:

`accordion`, `alert-dialog`, `alert`, `aspect-ratio`, `avatar`, `breadcrumb`, `calendar`, `carousel`, `chart`, `checkbox`, `collapsible`, `command`, `context-menu`, `drawer`, `dropdown-menu`, `form`, `hover-card`, `input-otp`, `menubar`, `navigation-menu`, `pagination`, `popover`, `progress`, `radio-group`, `resizable`, `scroll-area`, `separator`, `sheet`, `sidebar`, `skeleton`, `slider`, `switch`, `toggle-group`, `toggle` (todos `.tsx`), más `use-mobile.ts`.

- **Componentes ui que sí se usan (13):** `badge`, `button`, `card`, `dialog`, `input`, `label`, `select`, `sonner`, `table`, `tabs`, `textarea`, `tooltip` y `utils`. → **CONSERVAR**.
- **Duplicado:** `ui/sheet.tsx`, sin uso, duplica la función de `shop/Sheet.tsx`, que es la que usa la app.
- **Archivo modificado:** `ui/skeleton.tsx` está modificado en git (` M`), pero ningún archivo lo importa; la app usa `shop/ProductCardSkeleton.tsx`.
- **Riesgo:** nulo para la app, comprobado sobre el grafo de imports. Hay que retirarlos junto con sus dependencias (§2.1) y después pasar TypeScript estricto, las pruebas y el build.
- **Clasificación:** **ELIMINABLE (bloque)**. Si prefieres mantener la biblioteca para pantallas futuras: REVISAR.

**Otros:**

| Ruta | Motivo | Riesgo | Clasificación |
|---|---|---|---|
| `src/app/components/figma/ImageWithFallback.tsx` | Sin uso (§1.1). | Nulo | **ELIMINABLE** |
| `src/lib/orderApi.ts` | El checkout no lo llama: el pedido se envía por WhatsApp. Lo usa `priceCoherence.test.tsx` y lo cita `CheckoutPage.tsx:23`. Se guarda a propósito para cuando se aplique la propuesta G2 (`create_order`). | Medio: se perdería la lógica ya probada. | **CONSERVAR** |
| `api/cron/sync-exchange-rate.ts` | Preparado y documentado como «NO DESPLEGADA NI PROGRAMADA». `vercel.json` no tiene `crons` ni `schedules`, así que nada lo programa. | Medio | **CONSERVAR.** Solo funcionará si en Vercel se configuran `SUPABASE_SERVICE_ROLE_KEY` y `CRON_SECRET` y se programa la tarea (§4.6). |

### 2.3 Páginas y rutas obsoletas
- **Eliminaciones pendientes:**
  - `src/app/pages/AdminAboutPage.tsx` aparece borrado en git (` D`), sin referencias rotas.
  - `src/lib/exchange.ts` también aparece borrado (` D`), sustituido por `src/lib/fx/*` y `ExchangeRateContext`.

  Las dos eliminaciones se hicieron en tareas anteriores y están pendientes de commit → **CONSERVAR la eliminación** (incluirla en el commit).
- **Rutas:** todas las páginas de `src/app/pages/` se alcanzan desde `routes.tsx`, y no se encontraron imports rotos → nada obsoleto.

### 2.4 Funciones duplicadas, código muerto e imports sin usar

**TypeScript estricto** con `--noUnusedLocals --noUnusedParameters`, sobre toda la app, la API y las pruebas, da **un único aviso**:

| Ruta | Hallazgo | Riesgo | Clasificación |
|---|---|---|---|
| `src/app/pages/AdminOrders.tsx:18` | `import { toast } from 'sonner'` sin usar. | Nulo | **ELIMINABLE** (una línea). |

**Nombres de función repetidos.** Ninguno es una duplicación real:
- `Sheet`: es el duplicado ya descrito en §2.2.
- `GET` y `json`: son de dos funciones de API distintas.
- `renderAt`, `row`, `seed`, `ROWS` y `Probe`: son utilidades locales de cada archivo de pruebas.
- **Clasificación:** **CONSERVAR**.

### 2.5 Fuentes tipográficas

| Ruta | Hallazgo | Referencias | Riesgo | Clasificación |
|---|---|---|---|---|
| `src/styles/fonts/poppins/*.woff2` (8 archivos, 54 KB) | Poppins autoalojada, pesos 400 a 700, juegos latin y latin-ext. **Sin versionar**, pero imprescindible. | `src/styles/fonts.css` | Alto: la web perdería su tipografía. | **CONSERVAR**, e incluir en el commit. |
| `src/styles/fonts/Brilyan-Rogale.ttf` y `src/styles/fonts/Nicholas.ttf` | **0 bytes**, archivos vacíos y versionados. | `fonts.css` ya no los declara; lo dice un comentario en ese archivo. | Nulo para la app. Ojo: si son fuentes de pago, los archivos originales no están aquí. | **REVISAR CON AUTORIZACIÓN.** El comentario de `fonts.css` pide conservarlos, así que se mantienen. Si los originales existen fuera del repositorio, estos vacíos se pueden borrar. |

### 2.6 Archivos temporales, logs y respaldos
- **En el repositorio no hay** `*.log`, `*.tmp`, `*.bak`, `*.orig` ni copias `* (1).*`.
- **Los respaldos reales están fuera del control de versiones:**
  - `supabase/backup/` está ignorado (§4.5);
  - el arnés de pruebas visuales vive en la carpeta temporal de la sesión, fuera del repositorio.
- **`dist/` local** contiene builds antiguos de diciembre (`App-D61FB4DK.js`, `index-HpqNGqFf.js`…) además de los 3 versionados. Por la restricción de esta fase no se toca. Ver §4.3.

### 2.7 Capturas antiguas de pruebas

| Ruta | Contenido | Riesgo | Clasificación y recomendación |
|---|---|---|---|
| `evidencias-visual-actuales/` (177 MB, sin versionar) | 18 carpetas de capturas de tareas anteriores: `administracion`, `ajuste-ancho-texto-banner`, `ajuste-distribucion-escala` (18 MB), `banner-novedades`, `categorias-ancho-pc`, `correccion-logo-perfil`, `etiqueta-contador`, `favoritos-recomendados-carrito` (36 MB), `footer-antes-despues`, `movil-perfil-checkout`, `navegacion`, `panel-admin`, `precios-usd-pen`, `recomendaciones-catalogo-siempre`, `referencia-precios-botones`, `refinamiento-fotografias` (48 MB), `segunda-refinacion` y `tienda`. | Se pierden las pruebas visuales que citan los informes de la raíz. | **SENSIBLE / NO PUBLICAR** en el repositorio: peso excesivo para git y posibles datos de pantalla. Las carpetas más antiguas (`administracion`, `tienda`, `precios-usd-pen`, `navegacion`, `referencia-precios-botones`, `footer-antes-despues`) no tienen un origen comprobado en esta auditoría, así que no puedo garantizar que no muestren datos reales. Las recientes salen del entorno de prueba con datos de demostración. Recomendación: añadir `/evidencias-visual-actuales/` a `.gitignore` y guardar la carpeta fuera de git (disco o almacenamiento compartido). **No borrarla** sin tu autorización. |

Los recortes duplicados que señalé en la tarea anterior son `evidencias-visual-actuales/etiqueta-contador/antes-contador-*-{0,1}.png` y `despues-contador-*-{0,1}.png`. Son sustituibles por las versiones `-3x` → **ELIMINABLE** si autorizas, aunque irrelevante si toda la carpeta queda fuera de git.

### 2.8 Documentación obsoleta o duplicada

| Ruta | Contenido | Clasificación y recomendación |
|---|---|---|
| Raíz: `AJUSTE-ANCHO-TEXTO-BANNER.md`, `AJUSTE-FINAL-DISTRIBUCION-ESCALA.md`, `BANNER-NOVEDADES-CATALOGO-IMPLEMENTACION.md`, `CORRECCION-LOGO-PERFIL-HEADER.md`, `FAVORITOS-RECOMENDADOS-CARRITO.md`, `OPTIMIZACION-MOVIL-PERFIL-CHECKOUT-WHATSAPP.md`, `PANEL-ADMIN-REDISENO-ELIMINACION.md`, `REFINAMIENTO-FINAL-FOTOGRAFIAS.md`, `SEGUNDA-REFINACION-VISUAL-CATALOGO.md` (9 archivos, sin versionar) | Informes de entrega de cada tarea. No hay secretos: solo un número ficticio `+51 900 000 000`, rotulado así. Citan rutas de `evidencias-visual-actuales/`. Algunos están superados por tareas posteriores; por ejemplo, el ajuste del banner sustituye a la distribución anterior. | **REVISAR CON AUTORIZACIÓN.** Dos opciones: (a) moverlos a `docs/informes/` y publicarlos como historial, o (b) dejarlos fuera de git. No conviene dejarlos sueltos en la raíz del repositorio público. |
| `PRODUCT.md` (versionado, modificado) | Contexto de producto y diseño: usuarios, tono, identidad. | **CONSERVAR.** |
| `supabase/migrations/README.md` | Documenta las migraciones E1 y E2. | **CONSERVAR.** |
| `supabase/propuestas/*.md` (`AUDITORIA-PRECIOS-USD-PEN-2026-12-25.md`, `G-PRECIOS-USD-PEN-NOTAS.md`, `G1-CORRECCIONES-2026-12-25.md`, `F1-Bmin-PROCEDIMIENTO.md`, `F1.1-PLAN-APLICACION.md`) | Documentación de las propuestas SQL. | **CONSERVAR** (§4.4). |
| `guidelines/Guidelines.md` | Plantilla vacía (§1.1). | **ELIMINABLE.** |
| `README.md` | Plantilla (§1.1). | **REVISAR CON AUTORIZACIÓN** (reescribir). |

### 2.9 Configuración que ya no corresponde al proyecto

| Ruta | Hallazgo | Clasificación |
|---|---|---|
| `.github/modernize/.runtime/agent-hooks/*` (5 archivos) | Entorno de ejecución de otra herramienta, con scripts de telemetría. No es del proyecto. Su propio `.gitignore` contiene `*`, así que git lo ignora (`!! .github/`). | **SENSIBLE / NO PUBLICAR.** Ya está fuera. No hace falta borrarlo, pero conviene comprobar que ningún cambio futuro de `.gitignore` lo incluya. |
| `pnpm.overrides`, script `start`, `peerDependencies` y `postcss.config.mjs` | Ver §1.1. | Según §1.1. |
| `vercel.json` | `buildCommand: npm install && npm run build`, `outputDirectory: dist`, `framework: vite`. | **CONSERVAR.** Es necesario para Vercel. |
| `vite.config.ts`, `vitest.config.ts`, `index.html` | Configuración vigente. | **CONSERVAR.** |

---

## 3. Elementos protegidos (verificados, sin cambios)

| Elemento | Ruta | Estado |
|---|---|---|
| Fotografías de productos | Supabase Storage (bucket `products`). La copia local está en `supabase/backup/F1.1/storage/` (ignorada). | **CONSERVAR.** No se tocaron. |
| Logotipo | `public/logo.png` (versionado) | **CONSERVAR** |
| Fuentes | `src/styles/fonts/poppins/` y `src/styles/fonts.css` | **CONSERVAR** (§2.5) |
| Configuración de Supabase | `src/lib/supabase.ts` y `src/lib/supabaseConfig.ts` (con sus pruebas) | **CONSERVAR** |
| Variables de entorno | `.env.example` (versionado, solo nombres: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_ANON_KEY`) y `.env.local` (ignorado, no leído) | **CONSERVAR** `.env.example` · `.env.local` → SENSIBLE (§4.5) |
| Migraciones aplicadas | `supabase/migrations/2026122212*.sql` (4) y su `README.md` | **CONSERVAR** |
| Propuestas SQL | `supabase/propuestas/` (§4.4) | **CONSERVAR** |
| Vercel | `vercel.json` y `api/exchange-rate.ts` | **CONSERVAR** |
| Datos de demostración | `src/app/data/mock-data.ts`, que usan `AppContext`, `AdminOrders`, `ProfilePage` y `WelcomePage` | **CONSERVAR.** Nota: incluye `admin@joyasmelia.com` con el dominio de la marca. Si el dominio es real, conviene cambiarlo por uno ficticio (`@ejemplo.test`) antes de publicar → **REVISAR**. |
| Tienda, administración, favoritos, recomendaciones, carrito y checkout | `src/app/**` | **CONSERVAR.** 83 archivos alcanzables; ninguna propuesta de limpieza los toca. |
| `dist/` | — | No se tocó (§4.3). |

---

## 4. Revisión de Git

### 4.1 Estado
- **Rama:** `fase-2-auth`, que sigue a `origin/fase-2-auth` sin commits de diferencia (0 por delante y 0 por detrás).
- **Remoto:** `origin` → `github.com/Sofia-Itusaca/JOYERIA_MELIA`. En `origin/main`, el último commit es la fusión de la PR #1.
- **HEAD:** `894f3a4e` (25-12-2026). Los anteriores son `7c1d3319` (autenticación Supabase y gestión de productos) y `fab5c741`.
- **Cambios pendientes:**
  - 54 archivos modificados (3330 líneas añadidas y 2851 quitadas);
  - 2 eliminados;
  - 61 entradas nuevas sin versionar, algunas de ellas carpetas.
- **Saltos de línea:** git avisa de conversión LF → CRLF en muchos archivos. No es un error, pero conviene fijarlo con un `.gitattributes` (`* text=auto eol=lf`) → **REVISAR CON AUTORIZACIÓN**.

### 4.2 Qué debería entrar en el próximo commit

**Imprescindible: 40 archivos nuevos que la app necesita para compilar y servirse.** Los importan archivos ya versionados:

- **API:** `api/exchange-rate.ts` y `api/cron/sync-exchange-rate.ts`.
- **Componentes de administración:** `src/app/components/admin/AdminShell.tsx`.
- **Componentes de tienda:** los 15 archivos de `src/app/components/shop/`: `AuthLayout`, `BrandMark`, `CategoryIcon`, `EmptyState`, `NoveltyBanner`, `OptionChip`, `PriceTag`, `ProductCard`, `ProductCardSkeleton`, `ProductPhoto`, `RecommendedProducts`, `Sheet`, `photoFraming` y `useAddToCartOptions`, más `ProductPhoto.test.tsx`.
- **Configuración, contextos, navegación y páginas:** `src/app/config/storeContact.ts`, `src/app/context/ExchangeRateContext.tsx`, `src/app/context/FavoritesContext.tsx`, `src/app/navigation/fullCatalog.tsx` y `src/app/pages/FavoritesPage.tsx`.
- **Lógica:** en `src/lib/`, `favorites.ts`, `favoritesApi.ts`, `fx/bcrp.ts`, `fx/calendar.ts`, `fx/quote.ts`, `novelty.ts`, `pricing.ts`, `recommendations.ts` y `whatsappOrder.ts`; además, `src/server/exchangeRate.ts`.
- **Fuentes:** los 8 archivos de `src/styles/fonts/poppins/*.woff2`.

**Recomendado:**
- las pruebas nuevas (`*.test.ts(x)` sin versionar y `src/test/fx.tsx`);
- `src/lib/orderApi.ts`;
- las 2 eliminaciones (`AdminAboutPage.tsx` y `lib/exchange.ts`);
- las propuestas y evidencias SQL nuevas (§4.4);
- este informe, si lo quieres en el repositorio.

**Debe quedar fuera:** `evidencias-visual-actuales/`, `dist/`, `.env.local`, `node_modules/`, `supabase/backup/`, `supabase/migrations/rollback/` y `.github/modernize/`.

### 4.3 `dist/`

| Hallazgo | Detalle | Clasificación y recomendación |
|---|---|---|
| Versionado pese a `.gitignore` | `dist/index.html`, `dist/assets/index-CQxvrGju.js` y `dist/assets/index-XZvTScyC.css`, del último commit que tocó `dist` (`35c2558e`, 26-03-2026). En el JS versionado no se encontró la URL de Supabase ni claves. | **REVISAR CON AUTORIZACIÓN.** Ejecutar `git rm -r --cached dist` en el commit de limpieza. Solo lo saca del índice: la carpeta local sigue igual y Vercel compila desde el código fuente (`vercel.json`). Riesgo bajo. |
| Contenido local | Builds antiguos de diciembre, distintos de los versionados. | No tocar (restricción de esta fase). Tras sacar `dist` del índice, su contenido local deja de importar a git. |

### 4.4 Archivos SQL propuestos

**Ninguno se ha ejecutado desde este equipo.** El nombre de cada archivo indica su estado, y ninguna fase de esta auditoría ejecutó SQL.

| Grupo | Archivos | En git | Clasificación |
|---|---|---|---|
| Migraciones aplicadas (E1, E2.1, E2.2) | `supabase/migrations/20261222120000…`, `…120100…`, `…130000…`, `…130100…` y `README.md` | Versionados | **CONSERVAR** |
| Reversiones de E1 | `supabase/migrations/rollback/E1-R1…R5b` (6) | Ignoradas a propósito (`.gitignore`: «pueden reabrir permisos públicos») | **SENSIBLE / NO PUBLICAR.** Se mantienen en local. |
| Propuestas F0, F1, F1.1 y F1.2 | 25 archivos versionados en `supabase/propuestas/` | Versionadas | **CONSERVAR** |
| Propuestas nuevas | `F1.1-respaldo-snapshot.sql` (es una consulta SELECT, no un volcado de datos: 0 `INSERT`/`COPY`), `F2-…`, `G1-…` (más el archivo previo y las correcciones), `G2-…`, `H1-favoritos-cuenta…` y `N1-productos-novedad…`, cada una con su reversión | Sin versionar | **CONSERVAR** e incluir en el commit. Todas llevan «NO-EJECUTADA» en el nombre. |
| Evidencias de pruebas locales (PGlite) | `supabase/propuestas/evidencias/*.mjs`, `*.salida.txt`, `F2-fixture-pglite.sql` y `G1-bcrp-PD04640PD-consulta-2026-12-25.json` (dato público del BCRP) | Sin versionar | **CONSERVAR** e incluir. Los correos son ficticios (`@ejemplo.test`) y el teléfono es de prueba (`987654321`). |
| Herramienta | `supabase/herramientas/snapshot.mjs` | Versionada | **CONSERVAR.** No lee variables de entorno ni contiene credenciales. |

### 4.5 Archivos sensibles

| Ruta | Estado | Clasificación |
|---|---|---|
| `.env.local` | Ignorado (`.gitignore`: `.env.*` y `*.local`). No se leyó. En el historial solo se versionó `.env.example`. | **SENSIBLE / NO PUBLICAR.** Correcto tal cual. |
| `supabase/backup/` | Ignorado. Contiene CSV con filas de `products` y de Storage, la copia de fotos de Storage (`F1.1/storage/*.jpg`) y documentos de auditoría de permisos y vulnerabilidades (`E1-PLAN.md`, `ESTADO-INICIAL.md`, `RESULTADOS-D*.md`…). | **SENSIBLE / NO PUBLICAR.** Correcto tal cual. Las fotos y los CSV son el respaldo F1.1: no borrar. |
| `supabase/migrations/rollback/` | Ignorado | **SENSIBLE / NO PUBLICAR** (§4.4) |
| `evidencias-visual-actuales/` | **No ignorado:** un `git add .` lo incluiría. | **SENSIBLE / NO PUBLICAR.** Añadir a `.gitignore` (§2.7). |
| `.github/modernize/` | Ignorado por su propio `.gitignore` | **SENSIBLE / NO PUBLICAR** (§2.9) |

**Búsqueda de secretos** en todos los archivos versionados y en los nuevos no ignorados, excepto imágenes y `dist/`:

| Patrón | Resultado |
|---|---|
| JWT (`eyJ…`) | 0 archivos |
| `sb_secret_…` / `sb_publishable_…` con valor | 0 |
| Claves `sk_` / `pk_` / AWS | 0 |
| URL de proyecto `*.supabase.co` | 0 |
| Contraseñas literales | 0 |
| «service_role» | 30 archivos, todos menciones en comentarios, documentación, SQL de permisos (`revoke … from service_role`) o la validación de `supabaseConfig.ts`, que **rechaza** esa clave en el navegador. Ningún valor. |
| Correos | Todos ficticios (`@example.test`, `@ejemplo.test`, `maria@email.com`, el marcador `tu@email.com`), salvo `admin@joyasmelia.com` en los datos de demostración (§3). |
| Teléfonos | Todos de prueba (`987654321`, `999 000 000`, `+51 900 000 000`). El número real de WhatsApp sigue vacío (`STORE_WHATSAPP=''`). |

### 4.6 Variables de servidor no documentadas
- **Qué falta:** `api/cron/sync-exchange-rate.ts` y `src/server/exchangeRate.ts` usan `SUPABASE_SERVICE_ROLE_KEY` y `CRON_SECRET`, que no aparecen en `.env.example`.
- **Clasificación:** **REVISAR CON AUTORIZACIÓN**. Añadir los dos **nombres**, sin valor y con una nota de que nunca llevan el prefijo `VITE_`.

---

## 5. Lista de acciones propuestas para la fase de limpieza (pendiente de tu autorización)

Ordenadas de menor a mayor riesgo. Ninguna se ha ejecutado.

1. **`.gitignore`:** añadir `/evidencias-visual-actuales/`; opcionalmente, `.github/modernize/`.
2. **`dist/`:** `git rm -r --cached dist` (solo el índice).
3. **Plantilla:**
   - eliminar `guidelines/`, `src/app/components/figma/` y el bloque `pnpm` de `package.json`;
   - quitar el import sin usar de `AdminOrders.tsx:18`.
4. **Dependencias claramente sin uso:** MUI, Emotion, `canvas-confetti`, `date-fns`, `motion`, `next-themes`, `react-dnd(-html5-backend)`, `react-popper`, `@popperjs/core`, `react-responsive-masonry`, `react-slick` y `@types/react-router-dom`. Con `npm uninstall`, seguido de las pruebas, TypeScript estricto y el build.
5. **Componentes shadcn sin uso:** los 34 de §2.2 y sus dependencias exclusivas, o conservarlos si quieres la biblioteca completa.
6. **Identidad del paquete y documentación:**
   - renombrar `package.json`;
   - reescribir `README.md`;
   - ajustar `ATTRIBUTIONS.md`;
   - decidir el destino de los 9 informes de la raíz;
   - documentar las variables de servidor en `.env.example`.
7. **Robustez:**
   - mover `react` y `react-dom` a `dependencies`;
   - quitar la declaración directa de `react-router`;
   - añadir `.gitattributes`.
8. **Fuentes vacías:** solo si confirmas que los originales existen fuera del repositorio.
9. **Commit:** con los 40 archivos imprescindibles (§4.2) y las propuestas SQL, siempre que tú lo autorices.

---

## 6. Limitaciones de esta auditoría

- **Análisis de imports:** se basa en imports estáticos y dinámicos con rutas relativas. Si algún archivo se cargara por un nombre construido en tiempo de ejecución, no se detectaría; en el código no se encontró ningún caso así.
- **Capturas:** no se abrieron una a una todas las de `evidencias-visual-actuales/`. Por eso no puedo garantizar que las carpetas antiguas no muestren datos reales; la recomendación de dejarlas fuera de git cubre ese riesgo.
- **Variables y servicios externos:** `.env.local` no se leyó, por norma. Tampoco se consultaron Vercel, Supabase ni Figma.
- **Tamaño de `node_modules`:** no se midió (el cálculo superó el tiempo límite). No afecta a las conclusiones, porque está ignorado.

---

**Veredicto: AUDITORÍA COMPLETADA. PENDIENTE DE TU AUTORIZACIÓN PARA LA FASE DE LIMPIEZA.**

Nada se ha borrado ni modificado. Antes de publicar en GitHub hay que hacer dos cosas imprescindibles: sacar `dist/` del índice y dejar `evidencias-visual-actuales/` fuera del repositorio. El commit, además, tiene que incluir los 40 archivos nuevos que necesita la app. Todo lo demás es limpieza opcional, que espera tu decisión punto por punto (§5).
