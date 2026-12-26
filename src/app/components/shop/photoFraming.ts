/**
 * Encuadre individual de las fotografías de producto (solo presentación).
 *
 * No cambia datos ni URLs: identifica cada foto por su nombre de archivo y describe, en fracciones de la
 * foto (0–1, [x0, y0, x1, y1]):
 *   · focus → la composición que se quiere ver entera (joya + el contexto que la hace reconocible);
 *   · core  → el mínimo que nunca se recorta (la joya en sí); se acerca hasta aquí solo si con `focus`
 *             quedarían bandas grandes;
 *   · edges → color medio de cada borde de la foto, para que, si queda algún margen, se rellene con el
 *             mismo tono del fondo fotográfico (sin difuminados).
 * Revisadas una por una sobre las 17 fotos reales del catálogo (2026-12-25).
 */
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];
export type Edges = { t: string; b: string; l: string; r: string };
export type PhotoFraming = { focus: Box; core: Box; edges?: Edges };

/** Para fotos aún no revisadas: margen moderado alrededor del centro. */
export const DEFAULT_FRAMING: PhotoFraming = { focus: [0.08, 0.08, 0.92, 0.92], core: [0.2, 0.2, 0.8, 0.8] };

/** Clave estable de una foto: id de Unsplash (`photo-…`) o nombre del archivo en Storage, sin extensión. */
export function photoKey(src: string): string {
  const unsplash = src.match(/photo-\d{10,}-[0-9a-f]{6,}/i);
  if (unsplash) return unsplash[0].toLowerCase();
  const file = src.split(/[?#]/)[0].split('/').pop() ?? '';
  return file.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
}

const FRAMINGS: Record<string, PhotoFraming> = {
  // Brasaletes Diamante (1600×630): pulsera tenis completa sobre fondo lavanda.
  'e8a0a66b-df63-4557-910b-b8605d2c50dc': {
    focus: [0.07, 0.2, 0.93, 0.85], core: [0.25, 0.25, 0.75, 0.8],
    edges: { t: '#9d90b0', b: '#cdc6dd', l: '#bcb2cf', r: '#b4a8c6' },
  },
  // Aretes Diamante (1696×603): ambos aretes, de arriba abajo.
  '2b75fb86-4c2f-4875-8204-08e6f6357b7e': {
    focus: [0.3, 0, 0.73, 1], core: [0.33, 0, 0.7, 1],
    edges: { t: '#d2c9d6', b: '#d3ccd1', l: '#d0c8d0', r: '#d6cedb' },
  },
  // Collar Elena (1472×696): colgante y la «V» de la cadena.
  'e27cb693-9663-4ea5-9ae5-feae2e00b733': {
    focus: [0.22, 0, 0.82, 1], core: [0.33, 0.2, 0.6, 1],
    edges: { t: '#d6d1e3', b: '#cfc8de', l: '#dbd8e8', r: '#c9c0d8' },
  },
  // Pulcera de plata (1632×639): pulsera de eslabones con placa; el núcleo es la placa y sus eslabones.
  '13ba5b82-b542-46ea-a9d3-cca0b3f5e11f': {
    focus: [0.06, 0.05, 0.94, 0.88], core: [0.24, 0.1, 0.76, 0.85],
    edges: { t: '#b3b2b7', b: '#abaaaf', l: '#c7c6cb', r: '#b0afb5' },
  },
  // Anillo Elegante Solitario y Solitario1 (misma foto, 800×559): vitrina de anillos (patrón repetido),
  // admite recorte leve; el núcleo conserva los anillos centrales completos.
  'photo-1758995116142-c626a962a682': {
    focus: [0.05, 0.08, 0.95, 0.92], core: [0.2, 0.22, 0.8, 0.8],
    edges: { t: '#745c35', b: '#978658', l: '#6e5935', r: '#644f30' },
  },
  // Aretes Aro Medianos y Aretes Gota Elegantes (misma foto, 800×533): ambos aretes, ampliados.
  'photo-1629224316810-9d8805b95e76': {
    focus: [0.27, 0.22, 0.85, 0.9], core: [0.3, 0.28, 0.82, 0.86],
    edges: { t: '#e9e7e8', b: '#f3f3f3', l: '#efefef', r: '#e9e9e9' },
  },
  // Pulsera Eslabones Gruesos (800×800): pulsera en la muñeca con algo de brazo.
  'photo-1744472457504-f99a96ecbd3e': {
    focus: [0.15, 0.2, 0.85, 0.75], core: [0.25, 0.35, 0.75, 0.6],
    edges: { t: '#ae988a', b: '#a99e8c', l: '#1c2530', r: '#afa795' },
  },
  // Collar Cadena Oro Delicado (800×1200, retrato): rostro y collares sobre el pecho.
  'photo-1772698262286-844f71d1991b': {
    focus: [0.28, 0.14, 0.82, 0.56], core: [0.38, 0.33, 0.72, 0.52],
    edges: { t: '#281c12', b: '#504136', l: '#291d11', r: '#26241c' },
  },
  // Collar Perlas Clásico (800×733): collar completo con sus dijes.
  'photo-1676329945867-01c9975aa9d1': {
    focus: [0.1, 0.05, 0.9, 0.87], core: [0.18, 0.08, 0.82, 0.86],
    edges: { t: '#dee1e5', b: '#ebeef1', l: '#e5e7ea', r: '#e9eaee' },
  },
  // Pulsera Diamantes Premium (800×1195, vertical): muñeca con la pulsera y el antebrazo.
  'photo-1763029513623-37d488cb97b1': {
    focus: [0.15, 0.25, 0.9, 0.72], core: [0.28, 0.4, 0.8, 0.65],
    edges: { t: '#7c5847', b: '#67574c', l: '#30231e', r: '#715a4b' },
  },
  // Cadena Plata Para Él (800×1200, vertical oscura): mano y pulsera, sin el fondo negro sobrante.
  'photo-1729290252735-ef9824782fcd': {
    focus: [0.02, 0.2, 1, 0.55], core: [0.2, 0.25, 0.7, 0.5],
    edges: { t: '#090a06', b: '#0d0706', l: '#1f170b', r: '#090a06' },
  },
  // Reloj Clásico Premium (800×533): esfera completa y parte del brazalete.
  'photo-1723328254549-24bb3deb4a83': {
    focus: [0.15, 0, 0.9, 1], core: [0.22, 0.05, 0.82, 0.95],
    edges: { t: '#584d4a', b: '#453b34', l: '#d9c9be', r: '#201a19' },
  },
  // Pulsera Baby Premium (800×1000, retrato): bebé con su pulsera y la madre.
  'photo-1763368161154-6086e1421130': {
    focus: [0.05, 0.2, 0.95, 0.8], core: [0.08, 0.22, 0.55, 0.8],
    edges: { t: '#f1e5e6', b: '#5f5858', l: '#b2afaf', r: '#9a959f' },
  },
  // Pulsera Cuero Masculina (800×533): pulsera de cuero y el reloj que la acompaña.
  'photo-1495477413750-0451622f485f': {
    focus: [0.15, 0.2, 0.7, 0.95], core: [0.2, 0.25, 0.65, 0.92],
    edges: { t: '#b4abcc', b: '#b0a3ba', l: '#a88e8e', r: '#a88ace' },
  },
  // Anillo Oro Rosa Moderno (800×640): manos con los anillos, pulsera y collar.
  'photo-1633934542430-0905ccb5f050': {
    focus: [0.1, 0.05, 0.92, 0.95], core: [0.2, 0.3, 0.8, 0.9],
    edges: { t: '#735c51', b: '#c1aeac', l: '#e1dce0', r: '#a0999c' },
  },
};

export function framingFor(src: string): PhotoFraming | null {
  return FRAMINGS[photoKey(src)] ?? null;
}

/** Bandas totales máximas deseadas (fracción del marco) antes de acercarse al núcleo. */
export const MAX_BAND = 0.2;
/** Margen residual tan pequeño que se ve como una franja: se recorta a cover en su lugar. */
export const SNAP_BAND = 0.04;
/** Ampliación máxima sobre `cover`, para no pixelar fotos pequeñas. */
export const ZOOM_CAP = 1.5;

export type PhotoLayout = {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Bordes del marco que quedan sin foto (se rellenan con el color del borde de la foto). */
  bands: { top: boolean; bottom: boolean; left: boolean; right: boolean };
  /** Modo resultante, para pruebas y depuración. */
  mode: 'cover' | 'framed';
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Calcula tamaño y posición de la foto dentro del marco, SIEMPRE con su proporción natural
 * (ancho/alto mostrado = ancho/alto real: nunca se deforma).
 */
export function computeLayout(
  frame: { width: number; height: number },
  photo: { width: number; height: number },
  framing: PhotoFraming = DEFAULT_FRAMING
): PhotoLayout {
  const { width: Fw, height: Fh } = frame;
  const { width: Iw, height: Ih } = photo;
  const sContain = Math.min(Fw / Iw, Fh / Ih);
  const sCover = Math.max(Fw / Iw, Fh / Ih);
  const fitScale = ([x0, y0, x1, y1]: Box) => Math.min(Fw / ((x1 - x0) * Iw), Fh / ((y1 - y0) * Ih));

  // 1) Que la composición (focus) quepa entera y llene el marco lo más posible.
  let s = fitScale(framing.focus);
  // 2) Si así quedarían bandas grandes, acercarse hacia el núcleo (la joya) hasta dejarlas en MAX_BAND.
  const band = Math.max(0, 1 - (Iw * s) / Fw, 1 - (Ih * s) / Fh);
  if (band > MAX_BAND) {
    const vertical = (Ih * s) / Fh < (Iw * s) / Fw; // faltan alto → bandas arriba/abajo
    const sNeeded = vertical ? ((1 - MAX_BAND) * Fh) / Ih : ((1 - MAX_BAND) * Fw) / Iw;
    s = Math.max(s, Math.min(sNeeded, fitScale(framing.core)));
  }
  // Un margen mínimo (≤ SNAP_BAND) se ve como una franja: mejor recortar ese poco.
  if (Math.max(0, 1 - (Iw * s) / Fw, 1 - (Ih * s) / Fh) <= SNAP_BAND) s = Math.max(s, sCover);
  // 3) Nunca menos que la foto entera ni más que un acercamiento razonable.
  s = clamp(s, sContain, sCover * ZOOM_CAP);

  const W = Iw * s;
  const H = Ih * s;
  const axis = (frameLen: number, len: number, [a0, a1]: [number, number], [c0, c1]: [number, number]) => {
    if (len <= frameLen) return (frameLen - len) / 2; // centrada en ese eje (con bandas)
    let pos = frameLen / 2 - ((a0 + a1) / 2) * len; // centrar la composición
    // Núcleo visible: left + c0·len ≥ 0 y left + c1·len ≤ frameLen; si no cabe, se centra en él.
    const lo = -c0 * len;
    const hi = frameLen - c1 * len;
    pos = lo <= hi ? clamp(pos, lo, hi) : frameLen / 2 - ((c0 + c1) / 2) * len;
    return clamp(pos, frameLen - len, 0); // sin huecos en ese eje
  };
  const [fx0, fy0, fx1, fy1] = framing.focus;
  const [cx0, cy0, cx1, cy1] = framing.core;
  const left = axis(Fw, W, [fx0, fx1], [cx0, cx1]);
  const top = axis(Fh, H, [fy0, fy1], [cy0, cy1]);
  const eps = 0.5;
  const bands = { top: top > eps, bottom: top + H < Fh - eps, left: left > eps, right: left + W < Fw - eps };
  const mode = bands.top || bands.bottom || bands.left || bands.right ? 'framed' : 'cover';
  return { left, top, width: W, height: H, bands, mode };
}
