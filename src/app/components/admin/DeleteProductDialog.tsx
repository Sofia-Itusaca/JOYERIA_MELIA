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
          <DialogTitle className="flex items-center gap-2.5 !text-jm-danger">
            <span className="grid size-9 place-items-center rounded-full bg-jm-danger-soft"><AlertTriangle className="size-[18px]" aria-hidden /></span>
            Eliminar permanentemente
          </DialogTitle>
          <DialogDescription>
            Esta operación es <strong>irreversible</strong>: el producto se borrará de la base de datos y no podrá recuperarse
            desde la aplicación. Si solo quieres ocultarlo del catálogo, usa «Desactivar».
          </DialogDescription>
        </DialogHeader>

        <dl className="space-y-1 rounded-2xl border border-jm-danger/20 bg-jm-danger-soft p-4 text-sm">
          <div className="flex gap-2">
            <dt className="text-jm-muted-strong">Producto:</dt>
            <dd className="font-semibold" data-testid="delete-product-name">{productName || '(sin nombre)'}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-jm-muted-strong">SKU:</dt>
            <dd className="font-semibold" data-testid="delete-product-sku">{sku ?? '—'}</dd>
          </div>
        </dl>

        <p className="text-sm text-jm-muted-strong">
          Las imágenes que solo usa este producto se borrarán del almacenamiento; las compartidas con otros productos y
          las externas se conservan.
        </p>
        <p className="text-sm text-jm-muted-strong" data-testid="delete-history-note">
          Las ventas registradas no se borran ni se modifican: cada línea de pedido conserva el nombre, el SKU, la cantidad
          y el precio de la venta, y los totales no cambian.
        </p>

        <div className="space-y-2">
          <label htmlFor="delete-confirmation" className="text-sm font-medium text-jm-text">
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
          <p role="alert" className="rounded-xl bg-jm-danger-soft px-3.5 py-2.5 text-sm text-jm-danger">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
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
