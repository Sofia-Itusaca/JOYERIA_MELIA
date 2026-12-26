/**
 * Traduce errores de PostgREST / Storage / red a mensajes comprensibles.
 * Nunca muestra al usuario detalles internos (consultas, nombres de políticas).
 */
export type SupabaseLikeError = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
  status?: number;
  statusCode?: string | number;
  name?: string;
};

export class ProductOperationError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'ProductOperationError';
  }
}

function isNetworkError(e: SupabaseLikeError): boolean {
  return (
    e.name === 'TypeError' ||
    e.name === 'AuthRetryableFetchError' ||
    (e.name === 'StorageUnknownError' && /fetch/i.test(e.message ?? '')) ||
    /failed to fetch|networkerror|load failed/i.test(e.message ?? '')
  );
}

export function describeDatabaseError(error: unknown): string {
  const e = (error ?? {}) as SupabaseLikeError;
  if (isNetworkError(e)) return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  switch (e.code) {
    case '42501':
      return 'No tienes permisos para realizar esta operación. Comprueba que has iniciado sesión como administrador.';
    case 'PGRST301':
    case 'PGRST303':
      return 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
    case 'PGRST116':
      return 'El producto no existe o no tienes permisos para modificarlo.';
    case 'PGRST204':
    case '42703':
      return 'El formulario envió un campo que no existe en la base de datos. No se guardó nada.';
    case '23514':
      return 'Algún valor no cumple las reglas de la base de datos (por ejemplo, precio o stock negativos).';
    case '23505':
      return 'Ya existe un producto con ese identificador o código.';
    case '23502':
      return 'Falta un dato obligatorio.';
    case '22P02':
    case '22003':
      return 'Algún valor numérico no es válido.';
  }
  if (e.status === 401 || e.status === 403) {
    return 'No tienes permisos para realizar esta operación. Comprueba que has iniciado sesión como administrador.';
  }
  return 'No se pudo completar la operación. Inténtalo de nuevo.';
}

/**
 * Errores de la RPC admin_delete_product (propuesta F1.2). El servidor marca cada
 * caso con un prefijo en el mensaje; aquí se traduce sin mostrar detalles internos.
 */
export function describeDeleteError(error: unknown): string {
  const e = (error ?? {}) as SupabaseLikeError;
  if (isNetworkError(e)) return 'No se pudo conectar con el servidor. No se eliminó nada; inténtalo de nuevo.';
  const msg = e.message ?? '';
  if (/^NOT_ADMIN/.test(msg) || e.code === '42501') {
    return 'Solo un administrador puede eliminar productos. Vuelve a iniciar sesión con una cuenta de administrador.';
  }
  if (/^CONFIRMATION_REQUIRED/.test(msg)) return 'Debes escribir ELIMINAR para confirmar. No se eliminó nada.';
  if (/^PRODUCT_NOT_FOUND/.test(msg)) return 'El producto ya no existe; puede que se haya eliminado en otra sesión.';
  if (/^PRODUCT_HAS_ORDERS/.test(msg)) {
    return 'No se puede eliminar: el producto aparece en pedidos registrados y se perdería el historial de compras. Desactívalo para ocultarlo del catálogo.';
  }
  if (/^PRODUCT_REFERENCED/.test(msg) || e.code === '23503') {
    return 'No se puede eliminar: otros datos dependen de este producto. Desactívalo para ocultarlo del catálogo.';
  }
  if (/^SNAPSHOT_MISSING/.test(msg)) {
    return 'No se eliminó nada: una venta de este producto quedaría sin nombre ni SKU. Revisa el producto antes de eliminarlo.';
  }
  if (/^SKU_GENERATOR_UNSAFE/.test(msg)) {
    return 'La eliminación permanente está bloqueada: el servidor aún no usa el generador de SKU seguro, y borrar provocaría códigos repetidos.';
  }
  if (e.code === 'PGRST202' || e.code === '42883') {
    return 'La eliminación permanente aún no está habilitada en el servidor. No se eliminó nada.';
  }
  return describeDatabaseError(error);
}

export function describeStorageError(error: unknown): string {
  const e = (error ?? {}) as SupabaseLikeError;
  if (isNetworkError(e)) return 'No se pudo conectar con el servidor al subir la imagen.';
  const status = Number(e.statusCode ?? e.status);
  const msg = e.message ?? '';
  if (status === 403 || status === 401 || /row-level security|unauthorized|not authorized/i.test(msg)) {
    return 'No tienes permiso para subir imágenes. Si eres administrador, faltan las políticas de Storage (propuesta SQL pendiente de aplicar).';
  }
  if (status === 413 || /maximum allowed size|too large/i.test(msg)) return 'La imagen supera el tamaño máximo permitido.';
  if (status === 415 || /mime type|invalid_mime/i.test(msg)) return 'El tipo de archivo no está permitido.';
  if (status === 409 || /already exists|duplicate/i.test(msg)) return 'Ya existe un archivo con ese nombre. Vuelve a intentarlo.';
  return 'No se pudo subir la imagen. Inténtalo de nuevo.';
}
