import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ProductPhoto } from './ProductPhoto';
import { computeLayout, DEFAULT_FRAMING, framingFor, MAX_BAND, photoKey, ZOOM_CAP, type Box } from './photoFraming';

// Fotos reales del catálogo (URL con la forma real; solo importa el nombre de archivo).
const SB = 'https://x.supabase.co/storage/v1/object/public/products/';
const US = 'https://images.unsplash.com/';
const REAL: Array<[name: string, src: string, w: number, h: number]> = [
  ['Brasaletes Diamante', `${SB}e8a0a66b-df63-4557-910b-b8605d2c50dc.jpg`, 1600, 630],
  ['Aretes Diamante', `${SB}2b75fb86-4c2f-4875-8204-08e6f6357b7e.jpg`, 1696, 603],
  ['Collar Elena', `${SB}e27cb693-9663-4ea5-9ae5-feae2e00b733.jpg`, 1472, 696],
  ['Pulcera de plata', `${SB}13ba5b82-b542-46ea-a9d3-cca0b3f5e11f.jpg`, 1632, 639],
  ['Anillo Elegante Solitario1', `${SB}1789704548898-photo-1758995116142-c626a962a682.jpg`, 800, 559],
  ['Anillo Elegante Solitario', `${US}photo-1758995116142-c626a962a682?w=800`, 800, 559],
  ['Aretes Aro Medianos', `${US}photo-1629224316810-9d8805b95e76?w=800`, 800, 533],
  ['Pulsera Eslabones Gruesos', `${US}photo-1744472457504-f99a96ecbd3e?w=800`, 800, 800],
  ['Collar Cadena Oro Delicado', `${US}photo-1772698262286-844f71d1991b?w=800`, 800, 1200],
  ['Collar Perlas Clásico', `${US}photo-1676329945867-01c9975aa9d1?w=800`, 800, 733],
  ['Pulsera Diamantes Premium', `${US}photo-1763029513623-37d488cb97b1?w=800`, 800, 1195],
  ['Cadena Plata Para Él', `${US}photo-1729290252735-ef9824782fcd?w=800`, 800, 1200],
  ['Reloj Clásico Premium', `${US}photo-1723328254549-24bb3deb4a83?w=800`, 800, 533],
  ['Pulsera Baby Premium', `${US}photo-1763368161154-6086e1421130?w=800`, 800, 1000],
  ['Pulsera Cuero Masculina', `${US}photo-1495477413750-0451622f485f?w=800`, 800, 533],
  ['Anillo Oro Rosa Moderno', `${US}photo-1633934542430-0905ccb5f050?w=800`, 800, 640],
];

// Marcos reales medidos: tarjetas 4:3 (360 y 1440 px) y recuadro del banner (móvil, tablet, 1024, 1440).
const FRAMES = {
  'tarjeta-360': { width: 166, height: 125 },
  'tarjeta-1440': { width: 276, height: 207 },
  'banner-390': { width: 174, height: 156 },
  'banner-768': { width: 371, height: 176 },
  'banner-1024': { width: 281, height: 188 },
  'banner-1440': { width: 504, height: 188 },
};

/** Fracción visible de una caja de la foto dentro del marco. */
function visible(box: Box, l: ReturnType<typeof computeLayout>, f: { width: number; height: number }) {
  const [x0, y0, x1, y1] = box;
  const ax0 = Math.max(l.left + x0 * l.width, 0), ax1 = Math.min(l.left + x1 * l.width, f.width);
  const ay0 = Math.max(l.top + y0 * l.height, 0), ay1 = Math.min(l.top + y1 * l.height, f.height);
  return (Math.max(0, ax1 - ax0) * Math.max(0, ay1 - ay0)) / ((x1 - x0) * l.width * (y1 - y0) * l.height);
}

describe('Encuadre individual de las fotos reales', () => {
  it('cada foto real tiene un encuadre revisado (también las que se repiten con otra URL)', () => {
    for (const [name, src] of REAL) expect(framingFor(src), name).not.toBeNull();
    expect(photoKey(REAL[4][1])).toBe(photoKey(REAL[5][1]));
  });

  it('no usa una única posición: los centros de encuadre difieren entre fotos', () => {
    const centers = new Set(REAL.map(([, src]) => { const f = framingFor(src)!.focus; return `${(f[0] + f[2]) / 2}|${(f[1] + f[3]) / 2}`; }));
    expect(centers.size).toBeGreaterThan(8);
  });

  for (const [frameName, frame] of Object.entries(FRAMES)) {
    describe(frameName, () => {
      it.each(REAL)('%s: sin deformar, núcleo de la joya visible y sin huecos innecesarios', (name, src, w, h) => {
        const framing = framingFor(src)!;
        const l = computeLayout(frame, { width: w, height: h }, framing);
        // Proporción natural intacta.
        expect(l.width / l.height).toBeCloseTo(w / h, 6);
        // La joya (núcleo) nunca se recorta.
        expect(visible(framing.core, l, frame), name).toBeGreaterThan(0.98);
        // Si la foto es más grande que el marco en un eje, no deja huecos en ese eje.
        if (l.width >= frame.width) { expect(l.left).toBeLessThanOrEqual(0.001); expect(l.left + l.width).toBeGreaterThanOrEqual(frame.width - 0.001); }
        if (l.height >= frame.height) { expect(l.top).toBeLessThanOrEqual(0.001); expect(l.top + l.height).toBeGreaterThanOrEqual(frame.height - 0.001); }
        // Acercamiento acotado.
        expect(l.width / w).toBeLessThanOrEqual(Math.max(frame.width / w, frame.height / h) * ZOOM_CAP + 1e-9);
      });
    });
  }

  it('las tarjetas no quedan con bandas grandes: como máximo MAX_BAND salvo que recortar dañe la joya', () => {
    for (const frame of [FRAMES['tarjeta-360'], FRAMES['tarjeta-1440']]) {
      for (const [name, src, w, h] of REAL) {
        const framing = framingFor(src)!;
        const l = computeLayout(frame, { width: w, height: h }, framing);
        const band = Math.max(0, 1 - l.width / frame.width, 1 - l.height / frame.height);
        // Excepción documentada: si el núcleo no cabe con menos banda, se conserva la joya completa.
        const [cx0, cy0, cx1, cy1] = framing.core;
        const coreLimited = Math.min(frame.width / ((cx1 - cx0) * w), frame.height / ((cy1 - cy0) * h)) * Math.max(w / frame.width, h / frame.height);
        if (coreLimited >= 1 - MAX_BAND) expect(band, name).toBeLessThanOrEqual(MAX_BAND + 1e-6);
      }
    }
  });

  it('Aretes Diamante (panorámica) en tarjeta: ambos aretes enteros y la foto llena el marco', () => {
    const [, src, w, h] = REAL[1];
    const frame = FRAMES['tarjeta-1440'];
    const l = computeLayout(frame, { width: w, height: h }, framingFor(src)!);
    expect(l.mode).toBe('cover');
    expect(visible(framingFor(src)!.focus, l, frame)).toBeGreaterThan(0.98);
  });

  it('una joya pequeña en una foto grande se acerca (aretes): más grande que con cover', () => {
    const [, src, w, h] = REAL[6];
    const frame = FRAMES['tarjeta-1440'];
    const l = computeLayout(frame, { width: w, height: h }, framingFor(src)!);
    expect(l.width).toBeGreaterThan(Math.max(frame.width / w, frame.height / h) * w * 1.2);
  });

  it('foto sin revisar: encuadre general, sin deformar', () => {
    expect(framingFor('https://ejemplo.test/nueva.jpg')).toBeNull();
    const l = computeLayout({ width: 200, height: 150 }, { width: 1000, height: 400 }, DEFAULT_FRAMING);
    expect(l.width / l.height).toBeCloseTo(2.5, 6);
  });
});

describe('ProductPhoto (componente)', () => {
  const mockSizes = (nw: number, nh: number, fw: number, fh: number) => [
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true),
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(nw),
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(nh),
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: fw, height: fh } as DOMRect),
  ];

  it('foto ya cargada desde caché (onLoad antes del efecto): se encuadra con su proporción real', () => {
    const spies = mockSizes(1696, 603, 276, 207);
    try {
      const { container } = render(<ProductPhoto src={REAL[1][1]} alt="Aretes" />);
      const frame = container.firstElementChild as HTMLElement;
      expect(frame.dataset.framing).toBe('individual');
      expect(frame.dataset.fit).toBe('cover');
      const img = screen.getByRole('img', { name: 'Aretes' });
      // Tamaño explícito con la proporción natural (1696×603 a 207 px de alto).
      expect(parseFloat(img.style.height)).toBeCloseTo(207, 0);
      expect(parseFloat(img.style.width) / parseFloat(img.style.height)).toBeCloseTo(1696 / 603, 3);
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });

  it('con margen: se rellena con los colores reales del borde, sin fondo difuminado', () => {
    const spies = mockSizes(1632, 639, 174, 156); // Pulcera de plata en el banner móvil
    try {
      const { container } = render(<ProductPhoto src={REAL[3][1]} alt="Pulcera" />);
      const frame = container.firstElementChild as HTMLElement;
      expect(frame.dataset.fit).toBe('framed');
      expect(frame.style.backgroundImage).toContain('linear-gradient');
      expect(container.querySelector('img[aria-hidden]')).toBeNull();
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });

  it('antes de medir, la foto llena el marco sin deformarse (object-cover)', () => {
    render(<ProductPhoto src="https://ejemplo.test/p.jpg" alt="Pulsera" />);
    const img = screen.getByRole('img', { name: 'Pulsera' });
    expect(img.className).toMatch(/object-cover/);
    expect(img.className).not.toMatch(/object-fill/);
    fireEvent.load(img);
  });
});
