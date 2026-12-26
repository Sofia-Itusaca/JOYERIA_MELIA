# Joyas Meliá — Optimización móvil del footer, el perfil y el proceso de compra

Fecha: 2026-12-25 · Rama `fase-2-auth` (sin commits).

Restricciones cumplidas en esta tarea:
- No se ejecutó SQL, no se desplegó, no se enviaron mensajes reales de WhatsApp y no se cambiaron variables de entorno.
- No se tocó `dist/`, el catálogo, el banner, las tarjetas ni la política de precios USD/PEN.
- No se inventó ningún número de teléfono.

> **El botón de WhatsApp está implementado, pero hoy queda deshabilitado:** el proyecto no tiene el número del dueño (sección 7). Basta con completar `STORE_WHATSAPP` en `src/app/config/storeContact.ts`.

## 1. Componentes modificados

| Archivo | Cambio |
|---|---|
| `src/app/components/Footer.tsx` | Espaciados y tamaños más compactos por debajo de 640 px. Desde `md`, igual que antes |
| `src/app/pages/ProfilePage.tsx` | Encabezado compacto; cierre de sesión con solo icono; datos en cuadrícula compacta; «Editar» pequeño |
| `src/app/pages/CheckoutPage.tsx` | Nuevo orden; sin método de pago; envío del pedido por WhatsApp |
| `src/app/config/storeContact.ts` (nuevo) | `STORE_WHATSAPP`: única fuente del número, marcada como **PENDIENTE** |
| `src/lib/whatsappOrder.ts` (nuevo) | Normaliza el número, arma el mensaje y genera el enlace `wa.me` |
| `src/lib/orderApi.ts` (nuevo) | Lógica de `create_order` extraída del checkout y conservada (sección 8) |
| `src/app/data/mock-data.ts` | `storeInfo.whatsapp` toma el valor de `STORE_WHATSAPP` (sigue vacío) |
| Pruebas | `priceCoherence.test.tsx` (actualizada), `whatsappOrder.test.ts` y `profileFooterMobile.test.tsx` (nuevas) |

## 2. Footer

Cambios solo en móvil (las clases `sm:` y `md:` conservan el diseño de tablet y escritorio):
- menos espacio superior, inferior y entre elementos;
- descripción y copyright con un tamaño ligeramente menor;
- la separación entre el contenido y el footer baja de 40 a 24 px.

Se mantienen:
- el fondo morado, el logotipo y el nombre;
- el texto «Oro 18k, plata 925, oro rosa y acero inoxidable»;
- el copyright;
- el espacio seguro de la barra inferior (`jm-safe-bottom`, 5rem + safe area), que no se tocó.

| Medida a 360–430 px | Antes | Después |
|---|---|---|
| Altura visible del footer | 154 px | **112 px** (−27 %) |
| Altura total, incluido el espacio de la barra inferior | 234 px | 192 px |
| Margen superior del footer | 40 px | 24 px |

De 768 a 1440 px las alturas son idénticas a las de antes (178 y 157 px).

## 3. Perfil

**Encabezado:**
- altura de 172 a **72 px** en móvil;
- avatar de 64 a 44 px; «Mi Perfil» de 24 a 18 px; correo de 14 a 12 px;
- menos relleno interior.

**Cerrar sesión:**
- botón redondo de **solo icono** en la esquina superior derecha;
- 44 × 44 px de zona táctil;
- `aria-label="Cerrar sesión"` y tooltip;
- ejecuta la misma función (`logout()` y vuelta al inicio). No había ninguna confirmación previa que conservar.
- El cambio se aplica en todos los tamaños, porque el pedido era «mostrar únicamente el icono».

**Información personal:**
- título de 18 a 16 px; «Editar» pequeño (32 px de alto) alineado con el título;
- en móvil los datos van en una cuadrícula de 2 columnas: Nombre y Teléfono lado a lado, Email a todo el ancho y Tipo de cuenta debajo;
- etiquetas de 10,5 px y valores de 14 px, con menos relleno;
- desde 768 px, el orden y los tamaños de siempre;
- la pestaña Dirección recibió el mismo tratamiento.
- No se quitó ningún dato ni función: editar nombre y teléfono, pestañas, acceso al panel para admin.

| Medida a 390 px (pantalla de 800 px) | Antes | Después |
|---|---|---|
| Inicio del botón «Editar» | y = 370 | **y = 240** |
| Final del último dato | y = 774 (al borde) | **y = 463** (todo visible sin desplazarse) |

## 4. Nuevo orden del checkout

1. **Resumen del pedido**, justo después de «Finalizar Compra»:
   - foto, nombre, material, talla o largo, cantidad (y «× precio unitario» si hay más de una) y subtotal por línea;
   - subtotal, envío, aviso de envío gratis cuando corresponde, y total;
   - en móvil: fotos de 48 px (64 desde sm), nombres de 13 px y títulos de 16 px.
2. **Forma de entrega**: Recojo en tienda y Delivery, con el mismo comportamiento. El envío se recalcula en el resumen al cambiar de opción.
3. **Confirmación del pedido**: total y botón «Enviar pedido por WhatsApp».

En escritorio se conservan las dos columnas: resumen y entrega a la izquierda, confirmación fija a la derecha.

A 390 px el botón pasa de y = 1190 a **y = 898** y la página de 1668 a 1287 px. Sin desbordamiento horizontal en ningún ancho.

## 5. Sección de método de pago

**Eliminada por completo**:
- el bloque verde;
- «El pago se realizará al momento de la entrega»;
- «Aceptamos efectivo y tarjetas»;
- los iconos `HandCoins` y `BadgeCheck`.

El único texto sobre el pago dice que se coordina con la tienda por WhatsApp. Las pruebas verifican que no aparezcan «Método de Pago», «efectivo», «tarjetas» ni «al momento de la entrega».

## 6. Enlace de WhatsApp

**Flujo:** «Enviar pedido por WhatsApp» → hoja «Confirmar datos del pedido» (la confirmación de datos que ya existía: nombre, teléfono, entrega, dirección si es delivery, total) → «Abrir WhatsApp».

Al tocar «Abrir WhatsApp» se valida que:
1. hay sesión iniciada; si no, va al inicio de sesión, como antes;
2. el carrito no está vacío;
3. hay precios vigentes: carrito releído (`refreshCartProducts`) y cotización oficial disponible;
4. el número de la tienda es válido.

Después:
- arma el mensaje con `computeTotals`: precios por línea, subtotal, envío y total. Nada se escribe a mano;
- abre `https://wa.me/<número>?text=<mensaje codificado con encodeURIComponent>` en el mismo toque, para que el navegador no lo bloquee. Si el navegador impide la ventana nueva, navega a la misma URL.

**Mensaje:**
- sigue la estructura pedida: PRODUCTOS (con variantes), RESUMEN, ENTREGA y el cierre «Quedo atento/a…»;
- añade DATOS DE CONTACTO (nombre y teléfono del perfil, si existen);
- la dirección se incluye solo en delivery. Como hoy no existe ninguna dirección guardada, dice «Dirección: por coordinar»;
- en recojo, el envío dice «No aplica (recojo en tienda)».

**Seguridad y consistencia:**
- Nada se envía sin que el cliente toque el botón, y WhatsApp exige que pulse «Enviar».
- **No se vacía el carrito.** El aviso final dice «Se abrió WhatsApp… Envía el mensaje para que la tienda lo confirme. Tu carrito se conserva.»; nunca dice «confirmado» ni «pagado».
- Un segundo toque en menos de 4 s no abre otra conversación.
- No se crea ningún pedido en la base de datos, así que no puede haber duplicados.

**Verificado en el navegador** (arnés con número ficticio `+51 900 000 000`, `window.open` interceptado, nada abierto ni enviado):
- una sola apertura a `https://wa.me/51900000000`;
- el texto con los importes reales del carrito (S/ 2,499.00, 2 × S/ 3,299.00, total S/ 9,097.00), Delivery y la dirección;
- el carrito sigue con 3 artículos.

## 7. Origen del número de WhatsApp

**No existe un número verificable en el proyecto.** Revisé:
- el código: `mockStoreInfo.whatsapp` es `''`, con el comentario «vacíos hasta disponer de los reales»;
- `.env.example`: solo variables de Supabase. No leí `.env.local`;
- `PRODUCT.md`: «Por decidir: … teléfono, WhatsApp …»;
- la documentación del repositorio.

Lo que hice:
- Creé `src/app/config/storeContact.ts` con `STORE_WHATSAPP = ''`, marcado como **PENDIENTE** e instrucciones de formato. Es la única fuente: también alimenta `storeInfo.whatsapp` de la página de bienvenida.
- Mientras esté vacío, el botón queda deshabilitado y el checkout dice «El número de WhatsApp de la tienda aún no está configurado. Por ahora no se puede enviar el pedido.» (comprobado en el navegador y en las pruebas).

**Dato que falta:** el número móvil de WhatsApp del dueño. Se acepta «+51 9XX XXX XXX»; un celular peruano de 9 dígitos también vale, se le antepone 51. No es un secreto: termina visible en el enlace.

## 8. Registro de pedidos existente

**Auditoría:**
- El checkout llamaba a `supabase.rpc('create_order')`. Esa función (propuesta G2) **no existe en producción**: la llamada responde «El registro de pedidos aún no está habilitado» y conserva el carrito.
- Hoy no se registra ningún pedido en Supabase; los pedidos del perfil y del panel son datos ficticios.

**Decisión:**
- El flujo de WhatsApp no llama a `create_order`. Llamarla siempre fallaría y, cuando exista, abrir WhatsApp después de esperar a la base de datos haría que el navegador bloquee la ventana.
- La lógica no se eliminó: se movió a `src/lib/orderApi.ts` (`registerOrder`) con sus pruebas (solo productos, cantidades y opciones, más el total esperado; traducción de errores).
- La propuesta G2 no se tocó.

**Incompatibilidad a resolver cuando se aplique G2:** si se quiere registrar el pedido y además enviarlo por WhatsApp, habrá que:
- registrarlo primero, con idempotencia;
- luego mostrar un botón «Abrir WhatsApp» con el número de pedido.

Además, G2 descuenta stock al crear el pedido, algo que hoy no ocurre con WhatsApp. Es una decisión de negocio pendiente.

## 9. Pruebas y resultados

| Prueba | Resultado |
|---|---|
| Vitest, suite completa | **21 archivos · 451/451** (antes 435) |
| Checkout (`priceCoherence.test.tsx`, 11 casos) | Orden de secciones; sin método de pago; enlace `wa.me` con el número; mensaje con importes calculados; delivery con S/ 200 y dirección; doble toque; sin número → deshabilitado; sin cotización → deshabilitado; `registerOrder` (2) |
| `whatsappOrder.test.ts` (9) | Normalización del número; el número del proyecto sigue vacío; mensaje exacto; envío gratis o no aplica; dirección solo si existe; sin métodos de pago; codificación de la URL |
| `profileFooterMobile.test.tsx` (3) | Cierre de sesión de solo icono que ejecuta `logout`; datos y «Editar» junto al título; el footer conserva el texto, el copyright y el espacio seguro |
| Mutación: quitar la protección contra el doble toque | La prueba falla (código restaurado) |
| `tsc --strict` | exit 0 |
| Build (en el scratchpad) | OK. `dist/` sin cambios |
| Navegador (360, 375, 390, 430, 768, 1024, 1366 y 1440 px) | Sin desbordamiento horizontal; la barra inferior no tapa botones; flujo de WhatsApp comprobado; estado sin número comprobado |

## 10. Capturas antes y después

En `evidencias-visual-actuales/movil-perfil-checkout/`:
- `antes/` y `despues/`: `perfil-<ancho>.png` (en móvil también `-completo`), `footer-<ancho>.png` (móvil) y `checkout-<ancho>.png`, con `metricas.json`.
- `despues/confirmar-datos-390.png`, `despues/tras-abrir-whatsapp-390.png` y `despues/checkout-390-sin-numero.png`.

Todas se tomaron con el arnés local (sesión simulada, cotización de prueba de 3.497 y datos de demostración). Las capturas «después» con el botón habilitado usan un número ficticio, solo del arnés.

## 11. Pendientes y limitaciones

1. **Falta el número de WhatsApp del dueño**: sin él no se puede enviar ningún pedido.
2. **No hay direcciones guardadas** (no existe esa columna en `profiles`): en delivery el mensaje dice «Dirección: por coordinar». No añadí ninguna validación nueva que bloquee el delivery.
3. Abrir WhatsApp no garantiza el envío: el cliente debe pulsar «Enviar». La app no sabe si lo hizo, y el pedido no queda registrado en la base de datos (sección 8).
4. El tooltip del cierre de sesión aparece con el ratón y con el foco del teclado. En pantallas táctiles queda el nombre accesible para lectores de pantalla.
5. El texto «Al confirmar tu pedido, aceptas nuestros términos y condiciones» se quitó porque no existe esa página; si se crea, puede volver junto a un enlace.

---

**Veredicto: APROBADO PARA REVISIÓN VISUAL**

El footer, el perfil y el checkout están listos para revisar en el móvil. El envío por WhatsApp funciona en cuanto se configure el número del dueño.
