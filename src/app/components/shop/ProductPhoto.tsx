import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Gem, ImageOff } from 'lucide-react';
import { cn } from '../ui/utils';
import { computeLayout, DEFAULT_FRAMING, framingFor, type PhotoLayout } from './photoFraming';
import {
  canObserve,
  markPhotoFailed,
  markPhotoLoaded,
  observeNear,
  PHOTO_LOAD_MARGIN,
  photoStatus,
  requestPhotoSlot,
} from './photoLoader';

/**
 * Fotografía de producto en un marco de proporción fija, encuadrada foto a foto y sin deformar nunca.
 *
 * Prioridades (ver `photoFraming.ts`):
 *   1. recorte inteligente: la composición de la joya llena el marco (con acercamiento moderado si es pequeña);
 *   2. posición individual: se centra en la joya, no en el centro geométrico de la foto;
 *   3. foto completa si recortar dañaría la joya: el margen restante se rellena con el color real del borde
 *      de la foto y el borde se funde suavemente, de modo que parece la misma superficie fotográfica.
 * El fondo difuminado solo queda como último recurso discreto para fotos aún no revisadas.
 *
 * Carga progresiva (ver `photoLoader.ts`): la foto no se pide hasta que su tarjeta está a menos de
 * `loadMargin` del área visible, y espera turno si ya hay varias descargas en curso. Mientras tanto se
 * ve un marcador de Joyas Meliá del mismo tamaño (sin saltos); si la foto falla, un aviso discreto.
 *   · idle    → aún no solicitada (lejos del área visible).
 *   · loading → solicitada; se ve el marcador hasta que llega.
 *   · loaded  → visible.
 *   · error   → la URL no carga (rota o inaccesible): aviso «Foto no disponible».
 */
type Phase = 'idle' | 'loading' | 'loaded' | 'error';
type Props = {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  /** 'eager': se pide al montar, sin esperar a estar cerca del área visible. */
  loading?: 'lazy' | 'eager';
  /** Foto principal y visible al cargar la página (p. ej. el banner): se pide de inmediato y con prioridad alta. */
  priority?: boolean;
  /** Distancia por delante del área visible a la que empieza la descarga. */
  loadMargin?: string;
  'data-testid'?: string;
};

const initialPhase = (src: string, immediate: boolean): Phase => {
  const status = photoStatus(src);
  if (status === 'loaded') return 'loaded';
  if (status === 'failed') return 'error';
  // Sin IntersectionObserver (navegadores muy antiguos, pruebas): se pide al montar con loading="lazy" nativo.
  return immediate || !canObserve() ? 'loading' : 'idle';
};

const FADE = '7%';

function edgeMask(b: PhotoLayout['bands']): string | undefined {
  const parts: string[] = [];
  if (b.top || b.bottom) parts.push(`linear-gradient(to bottom, ${b.top ? 'transparent' : '#000'} 0, #000 ${FADE}, #000 calc(100% - ${FADE}), ${b.bottom ? 'transparent' : '#000'} 100%)`);
  if (b.left || b.right) parts.push(`linear-gradient(to right, ${b.left ? 'transparent' : '#000'} 0, #000 ${FADE}, #000 calc(100% - ${FADE}), ${b.right ? 'transparent' : '#000'} 100%)`);
  return parts.length ? parts.join(', ') : undefined;
}

export function ProductPhoto({
  src,
  alt,
  className,
  imgClassName,
  loading = 'lazy',
  priority = false,
  loadMargin = PHOTO_LOAD_MARGIN,
  ...rest
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const immediate = priority || loading === 'eager';
  const [state, setState] = useState(() => ({ src, phase: initialPhase(src, immediate) }));
  // Otra foto en la misma tarjeta (cambio de producto o de material): se reinicia su estado.
  const current = state.src === src ? state : { src, phase: initialPhase(src, immediate) };
  if (current !== state) setState(current);
  const phase = current.phase;
  const setPhase = (next: Phase) => setState((s) => (s.src === src ? { ...s, phase: next } : s));
  const releaseRef = useRef<(() => void) | null>(null);
  const release = () => {
    releaseRef.current?.();
    releaseRef.current = null;
  };

  // Descarga cancelada a propósito: el `error` que provoca no es una URL rota.
  const abortingRef = useRef(false);

  // Turno de descarga: se pide cuando la tarjeta está cerca del área visible y se cede si se aleja antes.
  // Si se aleja mientras descarga (desplazamiento rápido), se cancela y su turno pasa a una tarjeta cercana.
  useEffect(() => {
    const downloadingWithSlot = phase === 'loading' && releaseRef.current !== null;
    if (phase !== 'idle' && !downloadingWithSlot) return;
    const el = frameRef.current;
    if (!el) return;
    let cancelQueue: (() => void) | null = null;
    const stopObserving = observeNear(el, loadMargin, (near) => {
      if (downloadingWithSlot) {
        if (near) return;
        abortingRef.current = true;
        imgRef.current?.removeAttribute('src'); // el navegador cancela la descarga en curso
        release();
        setPhase('idle');
        return;
      }
      if (near && !cancelQueue) {
        cancelQueue = requestPhotoSlot((rel) => {
          cancelQueue = null;
          releaseRef.current = rel;
          abortingRef.current = false;
          setPhase('loading');
        });
      } else if (!near && cancelQueue) {
        cancelQueue();
        cancelQueue = null;
      }
    });
    return () => {
      stopObserving();
      cancelQueue?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, src, loadMargin]);

  // Al desmontar (o cambiar de foto) se libera el turno si aún lo tenía.
  useEffect(() => release, [src]);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [frame, setFrame] = useState<{ width: number; height: number } | null>(null);

  // El marco cambia de tamaño según la pantalla: se vuelve a medir al redimensionar.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0) setFrame((p) => (p && p.width === width && p.height === height ? p : { width, height }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Al cambiar `src` o al aparecer la <img>: si la foto ya está cargada (caché), `onLoad` pudo dispararse
  // antes de este efecto.
  const imgMounted = phase === 'loading' || phase === 'loaded';
  useEffect(() => {
    const img = imgRef.current;
    const ready = !!img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0;
    setNatural(ready ? { width: img.naturalWidth, height: img.naturalHeight } : null);
    if (ready && phase === 'loading') handleLoad(img);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, imgMounted]);

  const handleLoad = (img: HTMLImageElement) => {
    if (abortingRef.current) return;
    const { naturalWidth, naturalHeight } = img;
    if (naturalWidth > 0 && naturalHeight > 0) setNatural({ width: naturalWidth, height: naturalHeight });
    markPhotoLoaded(src);
    release();
    setPhase('loaded');
  };

  const handleError = () => {
    if (abortingRef.current) return; // cancelada por alejarse, no rota
    // No se confunde con una foto aún no solicitada: solo llega aquí una URL que se pidió y falló.
    console.warn(`[Joyas Meliá] No se pudo cargar la foto «${alt}»: ${src}`);
    markPhotoFailed(src);
    release();
    setPhase('error');
  };

  const showImg = phase === 'loading' || phase === 'loaded';
  const framing = framingFor(src);
  const layout = natural && frame ? computeLayout(frame, natural, framing ?? DEFAULT_FRAMING) : null;
  const banded = !!layout && layout.mode === 'framed';

  // Relleno de márgenes con los colores reales de los bordes de la foto (foto revisada).
  const frameStyle: CSSProperties | undefined =
    banded && framing?.edges
      ? {
          backgroundImage:
            layout.bands.top || layout.bands.bottom
              ? `linear-gradient(to bottom, ${framing.edges.t} 0 50%, ${framing.edges.b} 50% 100%)`
              : `linear-gradient(to right, ${framing.edges.l} 0 50%, ${framing.edges.r} 50% 100%)`,
        }
      : undefined;

  const mask = layout ? edgeMask(layout.bands) : undefined;
  const imgStyle: CSSProperties = layout
    ? {
        position: 'absolute',
        left: layout.left,
        top: layout.top,
        width: layout.width,
        height: layout.height,
        maxWidth: 'none',
        WebkitMaskImage: mask,
        maskImage: mask,
      }
    : // Antes de medir: cover centrado en la composición de la foto.
      { objectPosition: framing ? `${((framing.focus[0] + framing.focus[2]) / 2) * 100}% ${((framing.focus[1] + framing.focus[3]) / 2) * 100}%` : 'center' };

  return (
    <div
      ref={frameRef}
      className={cn('relative overflow-hidden', className)}
      style={frameStyle}
      data-fit={layout ? layout.mode : 'cover'}
      data-framing={framing ? 'individual' : 'general'}
      data-photo-state={phase}
    >
      {phase !== 'loaded' && phase !== 'error' && (
        // Marcador de Joyas Meliá con el tamaño final de la foto: sin saltos mientras carga.
        <div aria-hidden className="jm-skeleton absolute inset-0 grid place-items-center !rounded-none">
          <Gem className="size-6 text-jm-accent/70 sm:size-7" strokeWidth={1.5} />
        </div>
      )}
      {phase === 'error' && (
        <div
          role="img"
          aria-label={alt}
          className="absolute inset-0 grid place-items-center bg-jm-lavender-soft text-jm-muted-strong"
        >
          <span className="flex flex-col items-center gap-1 text-[11px] font-medium">
            <ImageOff className="size-5 text-jm-accent" strokeWidth={1.75} aria-hidden />
            Foto no disponible
          </span>
        </div>
      )}
      {phase === 'loaded' && banded && !framing?.edges && (
        // Último recurso (foto sin revisar): fondo de la misma foto, muy suave.
        <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-2xl saturate-50" />
      )}
      {showImg && (
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          // Ya se decidió el momento de pedirla (cerca del área visible): sin retrasos nativos añadidos.
          // Sin IntersectionObserver, el loading="lazy" nativo hace de respaldo.
          loading={immediate || canObserve() ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          // React 18 no reconoce fetchPriority: se pasa el atributo HTML en minúsculas.
          {...{ fetchpriority: priority ? 'high' : 'auto' }}
          onLoad={(e) => handleLoad(e.currentTarget)}
          onError={handleError}
          data-testid={rest['data-testid']}
          style={imgStyle}
          className={cn(
            layout ? 'object-cover' : 'relative h-full w-full object-cover',
            'transition-opacity duration-300 ease-jm-out',
            phase === 'loaded' ? 'opacity-100' : 'opacity-0',
            imgClassName
          )}
        />
      )}
    </div>
  );
}
