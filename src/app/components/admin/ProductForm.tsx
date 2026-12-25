import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, X, AlertTriangle } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import {
  CATEGORY_OPTIONS,
  GENDER_OPTIONS,
  MATERIAL_OPTIONS,
  isBrokenImageUrl,
  materialLabel,
  nextImageKey,
  parseLength,
  validateProductForm,
  validateSizeValue,
  type FieldErrors,
  type FormImage,
  type ProductFormValues,
} from '../../../lib/products';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, validateImageFile } from '../../../lib/productImages';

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
  'border-input flex h-9 w-full rounded-md border px-3 py-1 text-base bg-input-background outline-none focus-visible:ring-2 focus-visible:ring-[#5b4c9f]/40';

const createPreview = (file: File) =>
  typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';

export function ProductForm({ initialValues, submitLabel, submittingLabel, onSubmit, onCancel, invalidLengths = [] }: Props) {
  const [values, setValues] = useState<ProductFormValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [imageErrors, setImageErrors] = useState<string[]>([]);
  const [newSize, setNewSize] = useState('');
  const [newLength, setNewLength] = useState('');
  const [optionError, setOptionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false); // evita envíos duplicados aunque el estado aún no se haya renderizado
  const previews = useRef<string[]>([]);

  useEffect(
    () => () => {
      previews.current.forEach((u) => u && typeof URL.revokeObjectURL === 'function' && URL.revokeObjectURL(u));
    },
    []
  );

  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const addMaterial = (type: string) => {
    if (values.materials.some((m) => m.type === type)) return;
    set('materials', [...values.materials, { type, images: [] }]);
  };

  const removeMaterial = (type: string) => set('materials', values.materials.filter((m) => m.type !== type));

  const addImages = async (type: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const accepted: FormImage[] = [];
    const rejected: string[] = [];
    for (const file of Array.from(files)) {
      const check = await validateImageFile(file);
      if (!check.ok) {
        rejected.push(check.error);
        continue;
      }
      const previewUrl = createPreview(file);
      previews.current.push(previewUrl);
      accepted.push({ kind: 'new', key: nextImageKey(), file, previewUrl });
    }
    setImageErrors(rejected);
    if (accepted.length > 0) {
      setValues((v) => ({
        ...v,
        materials: v.materials.map((m) => (m.type === type ? { ...m, images: [...m.images, ...accepted] } : m)),
      }));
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
      <p id={`${key}-error`} className="text-sm text-red-600 mt-1">
        {errors[key]}
      </p>
    ) : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6" aria-busy={submitting}>
      <div className="grid lg:grid-cols-2 gap-8">
        <div className="space-y-6">
          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-[#1a1f3a] mb-6">Información Básica</h2>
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
                  <Label htmlFor="price">Precio (S/) *</Label>
                  <Input
                    id="price"
                    inputMode="decimal"
                    value={values.price}
                    onChange={(e) => set('price', e.target.value)}
                    placeholder="0.00"
                    aria-invalid={!!errors.price}
                  />
                  {fieldError('price')}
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

          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-[#1a1f3a] mb-4">Materiales</h2>
            <div className="flex flex-wrap gap-2 mb-4">
              {values.materials.map((m) => (
                <div key={m.type} className="flex items-center gap-2 bg-[#5b4c9f] text-white px-3 py-1.5 rounded-lg">
                  <span className="text-sm">{materialLabel(m.type)}</span>
                  <button
                    type="button"
                    onClick={() => removeMaterial(m.type)}
                    className="hover:bg-white/20 rounded"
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
                    variant={selected ? 'default' : 'outline'}
                    onClick={() => addMaterial(o.value)}
                    disabled={selected}
                    className={selected ? 'bg-[#5b4c9f] hover:bg-[#4a3d85]' : ''}
                  >
                    {o.label}
                  </Button>
                );
              })}
            </div>
            {fieldError('materials')}
          </div>
        </div>

        <div className="space-y-6">
          {showSizes && (
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1a1f3a] mb-4">Tallas</h2>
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
                  <li key={size} className="flex items-center gap-2 bg-[#f5f5f7] px-3 py-1.5 rounded-lg">
                    <span className="text-sm">Talla {size}</span>
                    <button
                      type="button"
                      onClick={() => set('sizes', values.sizes.filter((s) => s !== size))}
                      className="hover:bg-gray-300 rounded"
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
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1a1f3a] mb-4">Largos (cm)</h2>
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
                  <li key={length} className="flex items-center gap-2 bg-[#f5f5f7] px-3 py-1.5 rounded-lg">
                    <span className="text-sm">{length} cm</span>
                    <button
                      type="button"
                      onClick={() => set('lengths', values.lengths.filter((l) => l !== length))}
                      className="hover:bg-gray-300 rounded"
                      aria-label={`Quitar largo ${length}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
              {invalidLengths.length > 0 && (
                <p className="text-sm text-amber-700 mt-2">
                  Valor guardado no reconocido: «{invalidLengths.join(', ')}». Se conservará mientras no modifiques los largos.
                </p>
              )}
              {fieldError('lengths')}
            </div>
          )}

          {optionError && (
            <p role="alert" className="text-sm text-red-600">
              {optionError}
            </p>
          )}

          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-[#1a1f3a] mb-2">Imágenes del Producto</h2>
            <p className="text-sm text-gray-600 mb-4">
              JPG, PNG o WebP, máximo {MAX_IMAGE_BYTES / (1024 * 1024)} MB por imagen. Se suben al guardar.
            </p>
            <div className="space-y-4">
              {values.materials.map((m) => (
                <div key={m.type} className="p-4 bg-[#f5f5f7] rounded-lg">
                  <h3 className="font-semibold text-[#1a1f3a] mb-3">{materialLabel(m.type)}</h3>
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
                    className="w-28 h-28 bg-white border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center hover:border-[#5b4c9f] transition-colors cursor-pointer"
                  >
                    <Plus className="w-6 h-6 text-gray-400" />
                  </label>
                  {m.images.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 mt-3">
                      {m.images.map((img) => {
                        const src = img.kind === 'existing' ? img.url : img.previewUrl;
                        const broken = img.kind === 'existing' && isBrokenImageUrl(img.url);
                        return (
                          <div key={img.key} className="relative">
                            {broken ? (
                              <div className="w-full h-24 rounded-lg bg-amber-50 border border-amber-300 flex flex-col items-center justify-center text-xs text-amber-800 p-1 text-center">
                                <AlertTriangle className="w-4 h-4 mb-1" />
                                Imagen inválida (URL temporal). Elimínala.
                              </div>
                            ) : (
                              <img src={src} alt="" className="w-full h-24 object-cover rounded-lg" />
                            )}
                            {img.kind === 'new' && (
                              <span className="absolute bottom-1 left-1 text-[10px] bg-white/90 rounded px-1">Nueva</span>
                            )}
                            <button
                              type="button"
                              onClick={() => removeImage(m.type, img.key)}
                              className="absolute top-1 right-1 bg-white rounded-full w-6 h-6 shadow"
                              aria-label="Quitar imagen"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
              {imageErrors.length > 0 && (
                <ul role="alert" className="text-sm text-red-600 list-disc pl-5">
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
        <p role="alert" className="text-sm text-red-600 text-right">
          Revisa los campos marcados antes de guardar.
        </p>
      )}

      <div className="flex justify-end gap-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting} className="bg-[#5b4c9f] hover:bg-[#4a3d85] px-8">
          {submitting ? submittingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
