# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Principal: clientes locales en Perú que navegan sobre todo desde el celular. Exploran el catálogo, eligen una pieza y su material, y muchas veces confirman la compra por WhatsApp. Pagan contra entrega.

Secundario: la persona dueña o administradora de la tienda. Gestiona el catálogo (productos, materiales, imágenes, stock, activo/inactivo) y atiende los pedidos que llegan y cambia su estado.

## Product Purpose

La tienda online de joyería de Joyas Meliá. Permite a clientes locales ver toda la colección, elegir material y talla, y hacer un pedido sin ir a una tienda. También le da a quien administra un solo panel para productos y pedidos. El éxito es que quien compra desde el celular termine su pedido sin fricción y que quien administra mantenga el catálogo y los pedidos al día sin ayuda.

## Positioning

Una joyería local peruana, cercana y accesible: compras desde el celular, confirmas por WhatsApp y pagas cuando la pieza llega. Cada pieza se ofrece en varios materiales reales, y las fotos cambian según el material elegido.

## Operating Context

- La compra ocurre sobre todo en móvil (hay una barra de navegación inferior dedicada).
- El pago es contra entrega. No hay pasarela de pago online.
- WhatsApp es un canal central para consultas y para cerrar ventas.
- Los precios se guardan y muestran en soles (S/). Al lado se muestra una referencia en USD, convertida con el tipo de cambio del día (guardado en localStorage, con un valor fijo de respaldo si no se puede obtener).

## Capabilities and Constraints

- Stack: React 18 + Vite + Tailwind 4, componentes shadcn/Radix, React Router (hash router), Supabase para productos, imágenes y datos. Despliegue en Vercel.
- Categorías: anillos, collares, pulseras, aretes, relojes, para él, babys. Público: ella, ellos, babys, unisex.
- Variantes: material (cada material tiene su propio set de imágenes), tallas de anillo, largos de collar en cm.
- Flujos de cliente: catálogo con búsqueda y filtros, página de producto, carrito (panel lateral), checkout con pago contra entrega, registro e inicio de sesión, perfil.
- Admin: dashboard, crear y editar productos, pedidos con estados (pendiente, en proceso, enviado, entregado, cancelado).
- Idioma de la interfaz: español.
- Confirmado: Joyas Meliá cuenta con tienda física. Horario: lunes a sábado, de 10:00 a 20:00.
- Por decidir: la dirección, teléfono, WhatsApp y redes sociales reales (los datos actuales son de ejemplo).

## Brand Commitments

- Nombre: Joyas Meliá (con tilde).
- Materiales que realmente se venden: oro 18k, plata 925, oro rosa y acero inoxidable. Son las únicas afirmaciones sobre materiales confirmadas.
- Recursos de marca existentes: `public/logo.png` y la tipografía Poppins, autoalojada en `src/styles/fonts/poppins/` (WOFF2, pesos 400 a 700) y declarada en `src/styles/fonts.css`. Los archivos `Brilyan-Rogale.ttf` y `Nicholas.ttf` de `src/styles/fonts/` están vacíos (0 bytes) y no forman parte de la tipografía activa.

## Evidence on Hand

- Contenido real confirmado: la lista de materiales, la existencia de tienda física y el horario (lunes a sábado, de 10:00 a 20:00).
- **No presentar como hechos:** "desde 1985", "40+ años de experiencia", "10K+ clientes felices", "piedras preciosas certificadas", la dirección en Madrid y los teléfonos españoles. Son datos de ejemplo en `src/app/data/mock-data.ts` y no deben aparecer como afirmaciones reales hasta que la tienda los confirme.
- Imágenes de producto: algunas vienen de Supabase, los datos de ejemplo usan fotos de Unsplash. No hay testimonios ni reseñas reales.

## Product Principles

1. Primero el móvil: quien compra está en el celular; cada flujo debe ser rápido y cómodo con una sola mano.
2. El material y la variante van primero en la decisión de compra; la foto debe coincidir con lo elegido.
3. Cercanía antes que grandilocuencia: una joyería local accesible, con WhatsApp y el pago contra entrega como señales de confianza.
4. Honestidad en lo que se afirma: nunca inventar historia, cifras, certificaciones ni testimonios.
5. Un panel de administración que alguien sin conocimientos técnicos pueda usar sin ayuda.
