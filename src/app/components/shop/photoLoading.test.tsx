import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ProductPhoto } from './ProductPhoto';
import { __photoLoaderState, __resetPhotoLoader, MAX_CONCURRENT_PHOTOS, PHOTO_LOAD_MARGIN } from './photoLoader';

// IntersectionObserver SIMULADO: la prueba decide qué tarjetas están «cerca» del área visible.
class FakeIO {
  static instances: FakeIO[] = [];
  observed = new Set<Element>();
  constructor(public cb: IntersectionObserverCallback, public options: IntersectionObserverInit = {}) {
    FakeIO.instances.push(this);
  }
  observe = (el: Element) => void this.observed.add(el);
  unobserve = (el: Element) => void this.observed.delete(el);
  disconnect = () => this.observed.clear();
  takeRecords = () => [];
}
const observedCount = () => FakeIO.instances.reduce((n, io) => n + io.observed.size, 0);
/** Marca como cerca (o lejos) la foto cuyo marco contiene la imagen/marcador indicado. */
function setNear(frame: Element, near: boolean) {
  act(() => {
    for (const io of FakeIO.instances)
      if (io.observed.has(frame))
        io.cb([{ target: frame, isIntersecting: near } as IntersectionObserverEntry], io as unknown as IntersectionObserver);
  });
}
const frameOf = (testId: string) => screen.getByTestId(testId);
const imgIn = (frame: HTMLElement) => frame.querySelector('img:not([aria-hidden])') as HTMLImageElement | null;
/** Límite de descargas simultáneas configurado (las pruebas no dependen de su valor concreto). */
const M = MAX_CONCURRENT_PHOTOS;
const url = (i: number) => `https://cdn.ejemplo.test/fotos/joya-${i}.jpg`;

function Photo({ i, ...props }: { i: number; priority?: boolean; loading?: 'lazy' | 'eager' }) {
  return (
    <div data-testid={`f${i}`} style={{ width: 200, height: 150 }}>
      <ProductPhoto src={url(i)} alt={`Joya ${i}`} className="h-full w-full" {...props} />
    </div>
  );
}
// El marco observado es el primer hijo del contenedor de la prueba.
const frame = (i: number) => frameOf(`f${i}`).firstElementChild as HTMLElement;

beforeEach(() => {
  __resetPhotoLoader();
  FakeIO.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIO);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Carga progresiva de fotos de producto', () => {
  it('una foto lejos del área visible no se solicita: solo marcador, sin <img>', () => {
    render(<Photo i={1} />);
    expect(frame(1)).toHaveAttribute('data-photo-state', 'idle');
    expect(imgIn(frame(1))).toBeNull();
    expect(frame(1).querySelector('.jm-skeleton')).not.toBeNull();
    // Se observa con el margen de carga anticipada configurado.
    expect(FakeIO.instances[0].options.rootMargin).toBe(PHOTO_LOAD_MARGIN);
  });

  it('al acercarse se solicita (asíncrona, prioridad normal) y el marcador se mantiene hasta que llega', () => {
    render(<Photo i={1} />);
    setNear(frame(1), true);
    const img = imgIn(frame(1))!;
    expect(img).toHaveAttribute('src', url(1));
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('fetchpriority', 'auto');
    expect(img.className).toContain('opacity-0');
    expect(frame(1)).toHaveAttribute('data-photo-state', 'loading');
    expect(frame(1).querySelector('.jm-skeleton')).not.toBeNull();
    // Se sigue observando mientras descarga, por si se aleja antes de llegar.
    expect(observedCount()).toBe(1);

    fireEvent.load(img);
    expect(frame(1)).toHaveAttribute('data-photo-state', 'loaded');
    expect(observedCount()).toBe(0); // cargada: ya no se observa
    expect(img.className).toContain('opacity-100');
    expect(frame(1).querySelector('.jm-skeleton')).toBeNull();
  });

  it(`nunca hay más de ${MAX_CONCURRENT_PHOTOS} descargas a la vez: el resto espera turno`, () => {
    render(<>{Array.from({ length: M + 4 }, (_, i) => <Photo key={i} i={i} />)}</>);
    for (let i = 0; i < M + 4; i++) setNear(frame(i), true);
    const requested = () => Array.from({ length: M + 4 }, (_, i) => imgIn(frame(i))).filter(Boolean).length;
    expect(requested()).toBe(MAX_CONCURRENT_PHOTOS);
    expect(__photoLoaderState()).toMatchObject({ active: MAX_CONCURRENT_PHOTOS, queued: 4 });

    fireEvent.load(imgIn(frame(0))!);
    expect(requested()).toBe(MAX_CONCURRENT_PHOTOS + 1);
    expect(imgIn(frame(M))).not.toBeNull(); // la siguiente en orden de llegada
  });

  it('si una foto en cola se aleja antes de su turno, sale de la cola y el turno pasa a otra cercana', () => {
    render(<>{Array.from({ length: M + 2 }, (_, i) => <Photo key={i} i={i} />)}</>);
    for (let i = 0; i < M; i++) setNear(frame(i), true);
    setNear(frame(M), true);
    setNear(frame(M + 1), true);
    setNear(frame(M), false); // pasó de largo con un desplazamiento rápido
    fireEvent.load(imgIn(frame(0))!);
    expect(imgIn(frame(M))).toBeNull();
    expect(frame(M)).toHaveAttribute('data-photo-state', 'idle');
    expect(imgIn(frame(M + 1))).not.toBeNull();
  });

  it('si una foto se aleja mientras descarga, se cancela y su turno pasa a una tarjeta cercana (sin marcarla rota)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<>{Array.from({ length: M + 1 }, (_, i) => <Photo key={i} i={i} />)}</>);
    for (let i = 0; i < M + 1; i++) setNear(frame(i), true);
    expect(imgIn(frame(M))).toBeNull(); // en cola
    setNear(frame(0), false); // la primera se quedó atrás antes de terminar
    expect(frame(0)).toHaveAttribute('data-photo-state', 'idle');
    expect(imgIn(frame(0))).toBeNull();
    expect(imgIn(frame(M))).toHaveAttribute('src', url(M)); // el turno pasó a la cercana
    expect(warn).not.toHaveBeenCalled();
    // Al volver a acercarse, se pide de nuevo (espera turno como las demás).
    setNear(frame(0), true);
    expect(__photoLoaderState().queued).toBe(1);
  });

  it('una URL que falla muestra «Foto no disponible», registra el error y libera el turno', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<>{Array.from({ length: M + 1 }, (_, i) => <Photo key={i} i={i} />)}</>);
    for (let i = 0; i < M + 1; i++) setNear(frame(i), true);
    fireEvent.error(imgIn(frame(0))!);
    expect(frame(0)).toHaveAttribute('data-photo-state', 'error');
    expect(screen.getByText('Foto no disponible')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Joya 0' })).toBeInTheDocument(); // la tarjeta sigue nombrando la joya
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(url(0)));
    expect(imgIn(frame(M))).not.toBeNull(); // el turno pasó a la siguiente
  });

  it('una foto ya cargada no se vuelve a pedir al volver a montar la tarjeta (filtro, búsqueda, navegación)', () => {
    const first = render(<Photo i={1} />);
    setNear(frame(1), true);
    fireEvent.load(imgIn(frame(1))!);
    first.unmount();

    render(<Photo i={1} />);
    expect(frame(1)).toHaveAttribute('data-photo-state', 'loaded');
    expect(imgIn(frame(1))).toHaveAttribute('src', url(1));
    expect(frame(1).querySelector('.jm-skeleton')).toBeNull();
    expect(observedCount()).toBe(0); // ni observador ni turno
    expect(__photoLoaderState().active).toBe(0);
  });

  it('una URL que ya falló muestra el aviso directamente, sin reintentar en bucle', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const first = render(<Photo i={2} />);
    setNear(frame(2), true);
    fireEvent.error(imgIn(frame(2))!);
    first.unmount();
    render(<Photo i={2} />);
    expect(frame(2)).toHaveAttribute('data-photo-state', 'error');
    expect(imgIn(frame(2))).toBeNull();
  });

  it('prioridad alta solo para la foto principal visible (banner): se pide al montar, sin cola ni observador', () => {
    render(<Photo i={3} priority />);
    const img = imgIn(frame(3))!;
    expect(img).toHaveAttribute('fetchpriority', 'high');
    expect(img).toHaveAttribute('loading', 'eager');
    expect(observedCount()).toBe(0);
    expect(__photoLoaderState().active).toBe(0);
  });

  it('al cambiar el listado se observan las tarjetas nuevas y se dejan de observar las que salen', () => {
    const view = render(<>{[1, 2, 3].map((i) => <Photo key={i} i={i} />)}</>);
    expect(observedCount()).toBe(3);
    view.rerender(<>{[3, 4, 5, 6].map((i) => <Photo key={i} i={i} />)}</>);
    expect(observedCount()).toBe(4);
    setNear(frame(5), true);
    expect(imgIn(frame(5))).toHaveAttribute('src', url(5));
  });

  it('al desmontar una tarjeta que estaba descargando, su turno se libera', () => {
    const view = render(<Photo i={1} />);
    setNear(frame(1), true);
    expect(__photoLoaderState().active).toBe(1);
    view.unmount();
    expect(__photoLoaderState().active).toBe(0);
  });

  it('sin IntersectionObserver (navegador antiguo), la foto se pide con loading="lazy" nativo', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    render(<Photo i={9} />);
    expect(imgIn(frame(9))).toHaveAttribute('loading', 'lazy');
  });
});
