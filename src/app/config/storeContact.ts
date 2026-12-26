/**
 * Datos de contacto de la tienda (única fuente para el checkout y la página de bienvenida).
 *
 * PENDIENTE — NÚMERO DE WHATSAPP DEL DUEÑO.
 * No se encontró ningún número verificable en el proyecto (código, .env.example, PRODUCT.md:
 * «Por decidir: … teléfono, WhatsApp …»). No se inventa ni se usa un número de ejemplo.
 * Mientras esté vacío, el checkout no abre WhatsApp y avisa de que falta configurarlo.
 *
 * Al completarlo: número móvil con código de país, solo dígitos o con espacios/«+»
 * (p. ej. «+51 9XX XXX XXX»). Un celular peruano de 9 dígitos sin código también se acepta:
 * se le antepone 51 (ver normalizeWhatsappNumber).
 */
export const STORE_WHATSAPP = '';
