import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { DELETE_CONFIRMATION_WORD } from '../../../lib/productApi';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productName: string;
  sku: string | null;
  busy: boolean;
  error: string | null;
  onConfirm: (confirmation: string) => void;
};

/**
 * Confirmación de la eliminación permanente. Exige escribir ELIMINAR (el servidor
 * lo vuelve a comprobar). Mientras se procesa no se puede cerrar ni repetir.
 */
export function DeleteProductDialog({ open, onOpenChange, productName, sku, busy, error, onConfirm }: Props) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (!open) setText('');
  }, [open]);

  const matches = text === DELETE_CONFIRMATION_WORD;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        onInteractOutside={(e) => busy && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-700">
            <AlertTriangle className="w-5 h-5" aria-hidden />
            Eliminar permanentemente
          </DialogTitle>
          <DialogDescription>
            Esta operación es <strong>irreversible</strong>: el producto se borrará de la base de datos y no podrá recuperarse
            desde la aplicación. Si solo quieres ocultarlo del catálogo, usa «Desactivar».
          </DialogDescription>
        </DialogHeader>

        <dl className="rounded-md border border-red-200 bg-red-50 p-3 text-sm">
          <div className="flex gap-2">
            <dt className="text-gray-600">Producto:</dt>
            <dd className="font-semibold" data-testid="delete-product-name">{productName || '(sin nombre)'}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-gray-600">SKU:</dt>
            <dd className="font-semibold" data-testid="delete-product-sku">{sku ?? '—'}</dd>
          </div>
        </dl>

        <p className="text-sm text-gray-700">
          Las imágenes que solo usa este producto se borrarán del almacenamiento; las compartidas con otros productos y
          las externas se conservan. No se puede eliminar un producto que aparece en pedidos.
        </p>

        <div className="space-y-2">
          <label htmlFor="delete-confirmation" className="text-sm font-medium">
            Escribe <strong>{DELETE_CONFIRMATION_WORD}</strong> para confirmar
          </label>
          <Input
            id="delete-confirmation"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            disabled={busy}
            aria-invalid={text !== '' && !matches}
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancelar
          </Button>
          <Button
            className="bg-red-600 text-white hover:bg-red-700"
            disabled={!matches || busy}
            onClick={() => matches && !busy && onConfirm(text)}
          >
            {busy ? 'Eliminando…' : 'Eliminar permanentemente'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
