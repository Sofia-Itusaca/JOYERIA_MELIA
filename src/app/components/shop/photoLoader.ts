/**
 * Carga progresiva de fotografías de producto (solo navegador, sin dependencias).
 *
 * - Un único IntersectionObserver por margen, compartido por todas las fotos: detecta las tarjetas que
 *   están a menos de `margin` del área visible y les da turno para descargar.
 * - Cola con un máximo de descargas simultáneas: aunque se desplace rápido por cien tarjetas, nunca se
 *   lanzan cien solicitudes a la vez. Si una foto en cola se aleja antes de su turno, sale de la cola.
 * - Recuerda las URL ya cargadas (o fallidas) durante la sesión: al volver a montar una tarjeta por un
 *   filtro, una búsqueda o la navegación, la foto se muestra al instante y no se vuelve a pedir.
 */

/** Distancia por delante (y por detrás) del área visible a la que empieza la descarga. */
export const PHOTO_LOAD_MARGIN = '800px 0px';
/** Descargas de fotos en curso a la vez (el resto espera turno en orden de llegada). */
export const MAX_CONCURRENT_PHOTOS = 8;
/** Si una foto no termina en este tiempo, libera su turno (la descarga sigue en segundo plano). */
const SLOT_TIMEOUT_MS = 15_000;

const loaded = new Set<string>();
const failed = new Set<string>();

export const photoStatus = (src: string): 'loaded' | 'failed' | 'unknown' =>
  loaded.has(src) ? 'loaded' : failed.has(src) ? 'failed' : 'unknown';
export const markPhotoLoaded = (src: string) => {
  loaded.add(src);
  failed.delete(src);
};
export const markPhotoFailed = (src: string) => {
  failed.add(src);
};

export const canObserve = () => typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function';

/* ---------- Observadores compartidos ---------- */

type NearCallback = (near: boolean) => void;
const observers = new Map<string, { io: IntersectionObserver; callbacks: Map<Element, NearCallback> }>();

/** Avisa cuando `el` entra o sale de la franja «visible + margin». Devuelve la función para dejar de observar. */
export function observeNear(el: Element, margin: string, cb: NearCallback): () => void {
  let entry = observers.get(margin);
  if (!entry) {
    const callbacks = new Map<Element, NearCallback>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) callbacks.get(e.target)?.(e.isIntersecting);
      },
      { rootMargin: margin }
    );
    entry = { io, callbacks };
    observers.set(margin, entry);
  }
  entry.callbacks.set(el, cb);
  entry.io.observe(el);
  const current = entry;
  return () => {
    current.callbacks.delete(el);
    current.io.unobserve(el);
    if (current.callbacks.size === 0) {
      current.io.disconnect();
      observers.delete(margin);
    }
  };
}

/* ---------- Turnos de descarga ---------- */

type Waiter = { grant: (release: () => void) => void };
let active = 0;
const queue: Waiter[] = [];

function makeRelease(): () => void {
  let released = false;
  const timer = setTimeout(() => release(), SLOT_TIMEOUT_MS);
  function release() {
    if (released) return;
    released = true;
    clearTimeout(timer);
    active--;
    pump();
  }
  return release;
}

function pump() {
  while (active < MAX_CONCURRENT_PHOTOS && queue.length > 0) {
    const next = queue.shift()!;
    active++;
    next.grant(makeRelease());
  }
}

/**
 * Pide turno para descargar. `onGrant` recibe la función que libera el turno (al cargar, fallar o
 * desmontar). Devuelve una función que cancela la petición si aún no se ha concedido.
 */
export function requestPhotoSlot(onGrant: (release: () => void) => void): () => void {
  const waiter: Waiter = { grant: onGrant };
  queue.push(waiter);
  pump();
  return () => {
    const i = queue.indexOf(waiter);
    if (i >= 0) queue.splice(i, 1);
  };
}

/** Solo pruebas: estado interno y reinicio. */
export const __photoLoaderState = () => ({ active, queued: queue.length, observers: observers.size });
export function __resetPhotoLoader() {
  loaded.clear();
  failed.clear();
  queue.length = 0;
  active = 0;
  for (const { io } of observers.values()) io.disconnect();
  observers.clear();
}
