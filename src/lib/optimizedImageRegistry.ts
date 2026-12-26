/**
 * Registro de los archivos que salieron del optimizador y comprobación de que una
 * imagen subida se puede visualizar.
 *
 * - `uploadProductImages` solo acepta archivos registrados aquí: ninguna ruta de
 *   subida puede saltarse la optimización (un File creado a mano no está en el registro).
 * - El registro es un WeakSet: no retiene archivos que el formulario ya descartó.
 */

import type { ImageEngine } from './imageOptimizer';

const optimizedFiles = new WeakSet<File>();

export function registerOptimizedFile(file: File): File {
  optimizedFiles.add(file);
  return file;
}

export function isOptimizedFile(file: File): boolean {
  return optimizedFiles.has(file);
}

export type PublicImageVerifier = (url: string) => Promise<boolean>;

/** Tiempo máximo para que una imagen recién subida cargue antes de darla por no disponible. */
export const VERIFY_TIMEOUT_MS = 15000;

/** Carga la URL como imagen (sin CORS ni caché especiales): true si el navegador la decodifica. */
const browserVerifier: PublicImageVerifier = (url) =>
  new Promise<boolean>((resolve) => {
    if (typeof Image === 'undefined') return resolve(false);
    const img = new Image();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = img.onerror = null;
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), VERIFY_TIMEOUT_MS);
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.src = url;
  });

let verifier: PublicImageVerifier = browserVerifier;

export function verifyPublicImage(url: string): Promise<boolean> {
  return verifier(url);
}

/** Solo para tests y entornos sin navegador (jsdom no carga imágenes). */
export function setPublicImageVerifier(next: PublicImageVerifier | null): void {
  verifier = next ?? browserVerifier;
}

let engineOverride: ImageEngine | null = null;

/** Motor de imagen sustituto (solo tests: jsdom no tiene canvas). null = motor del navegador. */
export function setImageEngine(engine: ImageEngine | null): void {
  engineOverride = engine;
}

export function imageEngineOverride(): ImageEngine | null {
  return engineOverride;
}
