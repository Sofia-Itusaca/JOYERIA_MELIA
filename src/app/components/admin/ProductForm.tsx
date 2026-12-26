import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, X, AlertTriangle, ImagePlus, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import {
  CATEGORY_OPTIONS,
  formatPEN,
  GENDER_OPTIONS,
  MATERIAL_OPTIONS,
  isBrokenImageUrl,
  materialLabel,
  nextImageKey,
  parseLength,
  validateProductForm,
  validateSizeValue,
  type FieldErrors,
  type ProductFormValues,
} from '../../../lib/products';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, validateImageFile } from '../../../lib/productImages';
import { formatBytes, IMAGE_OPTIMIZATION, ImageOptimizationError, optimizeImage, type OptimizedImage } from '../../../lib/imageOptimizer';
import { formatUsdInput, parseUsdInput, penToBaseUsd, REFERENCE_QUOTE, referencePen, usdToPen, usdUnits } from '../../../lib/pricing';
import { detectProductSchema } from '../../../lib/productApi';
import { useExchangeRate } from '../../context/ExchangeRateContext';

type Props = {
  initialValues: ProductFormValues;
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (values: ProductFormValues) => Promise<void>;
  onCancel: () => void;
  /** Valores de largo guardados que no se pueden interpretar (se conservan si no se tocan). */
  invalidLengths?: string[];
};

const selectClass =
  'flex h-11 w-full rounded-xl border border-jm-border bg-input-background px-3.5 py-1 text-base text-jm-text shadow-jm-xs outline-none transition-[border-color,box-shadow] hover:border-jm-accent focus-visible:border-jm-secondary focus-visible:ring-[3px] focus-visible:ring-jm-accent/35';

const sectionClass = 'jm-card p-5 md:p-6';
const sectionTitle = 'text-lg font-semibold text-jm-text';

const createPreview = (file: File) =>
  typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';

/** Foto seleccionada que aún no está lista para subir (optimizándose o con error). */
type PendingImage = {
  key: string;
  material: string;
  file: File;
  status: 'optimizing' | 'error';
  error?: string;
  controller: AbortController;
};

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

function OptimizationCaption({ o, uploading }: { o: OptimizedImage; uploading: boolean }) {
  const pct = Math.round(o.reduction * 100);
  return (
    <div className="mt-1 space-y-0.5 text-[11px] leading-tight text-jm-muted-strong" data-testid="image-optimization">
      <p>
        <span className="line-through decoration-jm-muted/60">{formatBytes(o.originalBytes)}</span> →{' '}
        <span className="font-semibold text-jm-text">{formatBytes(o.bytes)}</span>{' '}
        {o.keptOriginal ? '(ya optimizada)' : `(${pct >= 0 ? '−' : '+'}${Math.abs(pct)} %)`}
      </p>
      <p>
        {o.usedFallback ? 'JPEG (este navegador no genera WebP)' : o.type === 'image/webp' ? 'WebP' : o.type} · {o.width}×{o.height}
      </p>
      <p role="status" className={uploading ? 'font-medium text-jm-primary' : 'text-jm-vibrant-ink'}>
        {uploading ? 'Subiendo…' : 'Optimizada · se sube al guardar'}
      </p>
    </div>
  );
}

export function ProductForm({ initialValues, submitLabel, submittingLabel, onSubmit, onCancel, invalidLengths = [] }: Props) {
  const fx = useExchangeRate();
  // ¿Existe ya la columna price_usd (migración G1)? Sin ella el precio se guarda en S/ de referencia.
  const [hasPriceUsd, setHasPriceUsd] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    detectProductSchema().then((s) => alive && setHasPriceUsd(s.hasPriceUsd)).catch(() => alive && setHasPriceUsd(false));
    return () => {
      alive = false;
    };
  }, []);
  const [values, setValues] = useState<ProductFormValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [imageErrors, setImageErrors] = useState<string[]>([]);
  const [newSize, setNewSize] = useState('');
  const [newLength, setNewLength] = useState('');
  const [optionError, setOptionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false); // evita envíos duplicados aunque el estado aún no se haya renderizado
  const previews = useRef<string[]>([]);
  const [pending, setPending] = useState<PendingImage[]>([]);
  const pendingRef = useRef<PendingImage[]>([]);
  pendingRef.current = pending;
  // Las fotos se optimizan de una en una (memoria acotada) y sin bloquear la interfaz.
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(
    () => () => {
      pendingRef.current.forEach((p) => p.controller.abort());
      previews.current.forEach((u) => u && typeof URL.revokeObjectURL === 'function' && URL.revokeObjectURL(u));
    },
    []
  );

  const runOptimization = (item: PendingImage) => {
    const job = async () => {
      if (item.controller.signal.aborted) return;
      try {
        const result = await optimizeImage(item.file, { signal: item.controller.signal });
        if (item.controller.signal.aborted) return;
        const previewUrl = createPreview(result.file);
        previews.current.push(previewUrl);
        setPending((list) => list.filter((p) => p.key !== item.key));
        setValues((v) => ({
          ...v,
          materials: v.materials.map((m) =>
            m.type === item.material
              ? { ...m, images: [...m.images, { kind: 'new', key: item.key, file: result.file, previewUrl, optimization: result }] }
              : m
          ),
        }));
      } catch (e) {
        if (isAbort(e) || item.controller.signal.aborted) return;
        const message =
          e instanceof ImageOptimizationError ? e.message : `${item.file.name}: no se pudo optimizar la imagen. Inténtalo de nuevo.`;
        // Nunca se sube el original sin optimizar: queda marcada con error hasta reintentar o quitarla.
        setPending((list) => list.map((p) => (p.key === item.key ? { ...p, status: 'error', error: message } : p)));
      }
    };
    queue.current = queue.current.then(job, job);
  };

  const retryPending = (key: string) => {
    const item = pendingRef.current.find((p) => p.key === key);
    if (!item) return;
    const next: PendingImage = { ...item, status: 'optimizing', error: undefined, controller: new AbortController() };
    setPending((list) => list.map((p) => (p.key === key ? next : p)));
    runOptimization(next);
  };

  const removePending = (key: string) => {
    pendingRef.current.find((p) => p.key === key)?.controller.abort();
    setPending((list) => list.filter((p) => p.key !== key));
  };

  const optimizing = pending.some((p) => p.status === 'optimizing');

  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const addMaterial = (type: string) => {
    if (values.materials.some((m) => m.type === type)) return;
    set('materials', [...values.materials, { type, images: [] }]);
  };

  const removeMaterial = (type: string) => {
    pendingRef.current.filter((p) => p.material === type).forEach((p) => p.controller.abort());
    setPending((list) => list.filter((p) => p.material !== type));
    set('materials', values.materials.filter((m) => m.type !== type));
  };

  const addImages = async (type: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const accepted: PendingImage[] = [];
    const rejected: string[] = [];
    for (const file of Array.from(files)) {
      const check = await validateImageFile(file);
      if (!check.ok) {
        rejected.push(check.error);
        continue;
      }
      accepted.push({ key: nextImageKey(), material: type, file, status: 'optimizing', controller: new AbortController() });
    }
    setImageErrors(rejected);
    if (accepted.length > 0) {
      setPending((list) => [...list, ...accepted]);
      accepted.forEach(runOptimization);
    }
  };

  const removeImage = (type: string, key: string) =>
    setValues((v) => ({
      ...v,
      materials: v.materials.map((m) => (m.type === type ? { ...m, images: m.images.filter((i) => i.key !== key) } : m)),
    }));

  const addSize = () => {
    const error = validateSizeValue(newSize);
    if (error) return setOptionError(error);
    const value = newSize.trim();
    if (!values.sizes.includes(value)) set('sizes', [...values.sizes, value]);
    setNewSize('');
    setOptionError(null);
  };

  const addLength = () => {
    const n = parseLength(newLength);
    if (n === null) return setOptionError('Escribe un largo válido en cm (número mayor que 0).');
    if (!values.lengths.includes(n)) set('lengths', [...values.lengths, n].sort((a, b) => a - b));
    setNewLength('');
    setOptionError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const found = validateProductForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (pendingRef.current.length > 0) {
      setImageErrors([
        pendingRef.current.some((p) => p.status === 'error')
          ? 'Hay imágenes que no se pudieron optimizar: reinténtalo o quítalas antes de guardar.'
          : 'Espera a que terminen de optimizarse las imágenes antes de guardar.',
      ]);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit(values);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const showSizes = values.category === 'rings' || values.sizes.length > 0;
  const showLengths = values.category === 'necklaces' || values.lengths.length > 0 || invalidLengths.length > 0;
  const fieldError = (key: keyof FieldErrors) =>
    errors[key] ? (
      <p id={`${key}-error`} className="mt-1.5 text-sm text-jm-danger">
        {errors[key]}
      </p>
    ) : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5 [&_[data-slot=label]]:mb-2" aria-busy={submitting}>
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-5 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] xl:gap-6">
        <div className="space-y-5">
          <div className={sectionClass}>
            <h2 className={`${sectionTitle} mb-5`}>Información Básica</h2>
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Nombre del producto *</Label>
                <Input
                  id="name"
                  value={values.name}
                  onChange={(e) => set('name', e.target.value)}
                  placeholder="Ej: Anillo Elegante Solitario"
                  aria-invalid={!!errors.name}
                />
                {fieldError('name')}
              </div>

              <div>
                <Label htmlFor="description">Descripción *</Label>
                <Textarea
                  id="description"
                  value={values.description}
                  onChange={(e) => set('description', e.target.value)}
                  placeholder="Describe el producto detalladamente..."
                  rows={5}
                  aria-invalid={!!errors.description}
                />
                {fieldError('description')}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="priceUsd">Precio base (US$) *</Label>
                  <Input
                    id="priceUsd"
                    inputMode="decimal"
                    value={values.priceUsd}
                    onChange={(e) => set('priceUsd', e.target.value)}
                    placeholder="0.00"
                    aria-invalid={!!errors.priceUsd}
                    aria-describedby="priceUsd-help"
                  />
                  {fieldError('priceUsd')}
                  <div id="priceUsd-help" className="mt-1.5 space-y-1 text-xs leading-relaxed text-jm-muted-strong">
                    {(() => {
                      const parsed = parseUsdInput(values.priceUsd);
                      if (!parsed.ok) return <p>Hasta 4 decimales. El precio en soles se calcula con el tipo de cambio oficial.</p>;
                      const usd = parsed.value;
                      // Antes de G1 solo existe la columna en soles: el USD guardado es el equivalente exacto más cercano.
                      const storedUsd = penToBaseUsd(referencePen(usd));
                      const inexact = hasPriceUsd === false && usdUnits(storedUsd) !== usdUnits(usd);
                      return (
                        <>
                          <p data-testid="sale-pen">
                            {fx.quote
                              ? `Precio de venta hoy: ${formatPEN(usdToPen(usd, fx.quote.rate))} (TC BCRP ${fx.quote.date.split('-').reverse().join('/')}: ${fx.quote.rate.toFixed(3)})`
                              : 'Precio de venta en soles no disponible: no hay una cotización oficial vigente.'}
                          </p>
                          {inexact && (
                            <p role="status" className="text-jm-text">
                              Mientras no se aplique la migración G1 se guardará como US$ {formatUsdInput(storedUsd)} (precio de referencia {formatPEN(referencePen(usd))} a {REFERENCE_QUOTE.rate}).
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
                <div>
                  <Label htmlFor="stock">Stock *</Label>
                  <Input
                    id="stock"
                    inputMode="numeric"
                    value={values.stock}
                    onChange={(e) => set('stock', e.target.value)}
                    placeholder="0"
                    aria-invalid={!!errors.stock}
                  />
                  {fieldError('stock')}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="category">Categoría *</Label>
                  <select
                    id="category"
                    className={selectClass}
                    value={values.category}
                    onChange={(e) => set('category', e.target.value)}
                  >
                    {!CATEGORY_OPTIONS.some((c) => c.value === values.category) && (
                      <option value={values.category}>{values.category || 'Selecciona…'}</option>
                    )}
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  {fieldError('category')}
                </div>
                <div>
                  <Label htmlFor="targetGender">Para quién *</Label>
                  <select
                    id="targetGender"
                    className={selectClass}
                    value={values.targetGender}
                    onChange={(e) => set('targetGender', e.target.value)}
                  >
                    {!GENDER_OPTIONS.some((g) => g.value === values.targetGender) && (
                      <option value={values.targetGender}>{values.targetGender || 'Selecciona…'}</option>
                    )}
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                  {fieldError('targetGender')}
                </div>
              </div>
            </div>
          </div>

          <div className={sectionClass}>
            <h2 className={`${sectionTitle} mb-4`}>Materiales</h2>
            <div className="flex flex-wrap gap-2 mb-4">
              {values.materials.map((m) => (
                <div key={m.type} className="flex h-9 items-center gap-1.5 rounded-full bg-jm-primary pl-3.5 pr-1.5 text-white shadow-jm-xs">
                  <span className="text-sm">{materialLabel(m.type)}</span>
                  <button
                    type="button"
                    onClick={() => removeMaterial(m.type)}
                    className="grid size-6 place-items-center rounded-full hover:bg-white/20"
                    aria-label={`Quitar material ${materialLabel(m.type)}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MATERIAL_OPTIONS.map((o) => {
                const selected = values.materials.some((m) => m.type === o.value);
                return (
                  <Button
                    key={o.value}
                    type="button"
                    variant="outline"
                    onClick={() => addMaterial(o.value)}
                    disabled={selected}
                    className="justify-start disabled:opacity-100 data-[selected=true]:bg-jm-lavender data-[selected=true]:text-jm-primary data-[selected=true]:shadow-none"
                    data-selected={selected}
                  >
                    {o.label}
                  </Button>
                );
              })}
            </div>
            {fieldError('materials')}
          </div>
        </div>

        <div className="space-y-5">
          {showSizes && (
            <div className={sectionClass}>
              <h2 className={`${sectionTitle} mb-4`}>Tallas</h2>
              <div className="flex gap-2">
                <Input
                  aria-label="Nueva talla"
                  value={newSize}
                  onChange={(e) => setNewSize(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSize();
                    }
                  }}
                  placeholder="Ej: 7"
                  className="flex-1"
                />
                <Button type="button" onClick={addSize} variant="outline" aria-label="Añadir talla">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <ul className="flex flex-wrap gap-2 mt-3" aria-label="Tallas del producto">
                {values.sizes.map((size) => (
                  <li key={size} className="flex h-9 items-center gap-1.5 rounded-full bg-jm-lavender pl-3.5 pr-1.5 text-jm-primary">
                    <span className="text-sm">Talla {size}</span>
                    <button
                      type="button"
                      onClick={() => set('sizes', values.sizes.filter((s) => s !== size))}
                      className="grid size-6 place-items-center rounded-full hover:bg-white"
                      aria-label={`Quitar talla ${size}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
              {fieldError('sizes')}
            </div>
          )}

          {showLengths && (
            <div className={sectionClass}>
              <h2 className={`${sectionTitle} mb-4`}>Largos (cm)</h2>
              <div className="flex gap-2">
                <Input
                  aria-label="Nuevo largo"
                  inputMode="decimal"
                  value={newLength}
                  onChange={(e) => setNewLength(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addLength();
                    }
                  }}
                  placeholder="Ej: 45"
                  className="flex-1"
                />
                <Button type="button" onClick={addLength} variant="outline" aria-label="Añadir largo">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <ul className="flex flex-wrap gap-2 mt-3" aria-label="Largos del producto">
                {values.lengths.map((length) => (
                  <li key={length} className="flex h-9 items-center gap-1.5 rounded-full bg-jm-lavender pl-3.5 pr-1.5 text-jm-primary">
                    <span className="text-sm">{length} cm</span>
                    <button
                      type="button"
                      onClick={() => set('lengths', values.lengths.filter((l) => l !== length))}
                      className="grid size-6 place-items-center rounded-full hover:bg-white"
                      aria-label={`Quitar largo ${length}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
              {invalidLengths.length > 0 && (
                <p className="mt-2 rounded-xl bg-jm-warning-soft px-3 py-2 text-sm text-jm-warning">
                  Valor guardado no reconocido: «{invalidLengths.join(', ')}». Se conservará mientras no modifiques los largos.
                </p>
              )}
              {fieldError('lengths')}
            </div>
          )}

          {optionError && (
            <p role="alert" className="rounded-xl bg-jm-danger-soft px-3.5 py-2.5 text-sm text-jm-danger">
              {optionError}
            </p>
          )}

          <div className={sectionClass}>
            <h2 className={`${sectionTitle} mb-1`}>Imágenes del Producto</h2>
            <p className="mb-4 text-sm text-jm-muted-strong">
              JPG, PNG o WebP, máximo {MAX_IMAGE_BYTES / (1024 * 1024)} MB por imagen. Se optimizan automáticamente (WebP, máximo{' '}
              {IMAGE_OPTIMIZATION.maxWidth} px) y se suben al guardar.
            </p>
            <div className="space-y-4">
              {values.materials.map((m) => (
                <div key={m.type} className="rounded-2xl border border-jm-border bg-jm-lavender-soft/60 p-4">
                  <h3 className="mb-3 text-sm font-semibold text-jm-text">{materialLabel(m.type)}</h3>
                  <input
                    type="file"
                    accept={Object.keys(ALLOWED_IMAGE_TYPES).join(',')}
                    multiple
                    id={`upload-${m.type}`}
                    aria-label={`Añadir imágenes de ${materialLabel(m.type)}`}
                    className="sr-only"
                    onChange={(e) => {
                      void addImages(m.type, e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <label
                    htmlFor={`upload-${m.type}`}
                    className="flex size-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-jm-accent/70 bg-white text-xs font-medium text-jm-primary transition-colors hover:border-jm-primary hover:bg-jm-lavender-soft"
                  >
                    <ImagePlus className="size-6" aria-hidden />
                    Añadir
                  </label>
                  {(m.images.length > 0 || pending.some((p) => p.material === m.type)) && (
                    <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                      {m.images.map((img) => {
                        const src = img.kind === 'existing' ? img.url : img.previewUrl;
                        const broken = img.kind === 'existing' && isBrokenImageUrl(img.url);
                        return (
                          <div key={img.key} className="relative">
                            {broken ? (
                              <div className="flex aspect-square w-full flex-col items-center justify-center rounded-xl border border-jm-warning/40 bg-jm-warning-soft p-1 text-center text-xs text-jm-warning">
                                <AlertTriangle className="w-4 h-4 mb-1" />
                                Imagen inválida (URL temporal). Elimínala.
                              </div>
                            ) : (
                              <img src={src} alt="" className="aspect-square w-full rounded-xl bg-jm-lavender-soft object-cover" />
                            )}
                            {img.kind === 'new' && (
                              <span className="absolute left-1.5 top-1.5 rounded-full bg-jm-vibrant px-2 py-0.5 text-[10px] font-semibold text-jm-text">Nueva</span>
                            )}
                            <button
                              type="button"
                              onClick={() => removeImage(m.type, img.key)}
                              disabled={submitting}
                              className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-white/95 text-jm-text shadow-jm-sm transition-colors hover:bg-jm-danger hover:text-white disabled:opacity-50"
                              aria-label="Quitar imagen"
                            >
                              <X className="size-3.5" />
                            </button>
                            {img.kind === 'new' && <OptimizationCaption o={img.optimization} uploading={submitting} />}
                          </div>
                        );
                      })}
                      {pending
                        .filter((p) => p.material === m.type)
                        .map((p) => (
                          <div key={p.key} className="relative" data-testid="pending-image">
                            {p.status === 'optimizing' ? (
                              <div className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border border-jm-border bg-white p-1 text-center text-[11px] text-jm-muted-strong" role="status">
                                <Loader2 className="size-5 animate-spin text-jm-primary motion-reduce:animate-none" aria-hidden />
                                Optimizando…
                              </div>
                            ) : (
                              <div className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-jm-danger/40 bg-jm-danger-soft p-1 text-center text-[11px] text-jm-danger">
                                <AlertTriangle className="size-4" aria-hidden />
                                Error al optimizar
                                <button
                                  type="button"
                                  onClick={() => retryPending(p.key)}
                                  className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-semibold text-jm-primary shadow-jm-xs hover:bg-jm-lavender-soft"
                                >
                                  <RotateCcw className="size-3" aria-hidden /> Reintentar
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => removePending(p.key)}
                              className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-white/95 text-jm-text shadow-jm-sm transition-colors hover:bg-jm-danger hover:text-white"
                              aria-label={p.status === 'optimizing' ? 'Cancelar optimización' : 'Quitar imagen'}
                            >
                              <X className="size-3.5" />
                            </button>
                            <p className="mt-1 truncate text-[11px] text-jm-muted-strong" title={p.file.name}>
                              {p.file.name} · {formatBytes(p.file.size)}
                            </p>
                            {p.error && (
                              <p className="mt-0.5 text-[11px] leading-tight text-jm-danger" role="alert">
                                {p.error}
                              </p>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              ))}
              {imageErrors.length > 0 && (
                <ul role="alert" className="list-disc rounded-xl bg-jm-danger-soft py-2.5 pl-8 pr-3 text-sm text-jm-danger">
                  {imageErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      {Object.keys(errors).length > 0 && (
        <p role="alert" className="text-right text-sm text-jm-danger">
          Revisa los campos marcados antes de guardar.
        </p>
      )}

      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex justify-end gap-3 rounded-2xl border border-jm-border bg-white/90 p-3 shadow-jm-md backdrop-blur-md md:bottom-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting || optimizing} className="px-8">
          {submitting ? submittingLabel : optimizing ? 'Optimizando imágenes…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
