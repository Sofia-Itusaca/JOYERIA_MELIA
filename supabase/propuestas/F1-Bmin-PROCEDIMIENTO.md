# F1 · B-mínima en producción — procedimiento manual

> **Estado: PREPARADO, NO AUTORIZADO.** Nada de este documento se ha ejecutado en
> producción. El paso 5 (aplicar B-mínima) exige una autorización expresa posterior.

Proyecto Supabase: `tisxmsuntkzwgamiupex`. Todas las consultas se ejecutan en
**Dashboard → SQL Editor** (rol `postgres`). Las instantáneas se descargan como CSV y
se guardan en `supabase/backup/F1.1/` (carpeta ignorada por git).

## Archivos

| Archivo | Uso | SHA-256 |
|---|---|---|
| `F1-Bmin-PREVALIDACION.sql` | Paso 1 · solo lectura | ver tabla de la entrega |
| `F1.1-respaldo-snapshot.sql` | Pasos 2 y 6 · solo lectura (sin cambios desde S0/S1) | `ef7f53a59d0adf754ed98318c46e7a8348f1c1c17f60646ff949a6727179954f` |
| `F1-products-B-minima.PROPUESTA-NO-EJECUTADA.sql` | Paso 5 · **modifica producción** | `68a3c00281f22d7756da4ddca9ec1b175721c7d20dbdf6b4d8b21aac10c5d248` |
| `F1-Bmin-VERIFICACION-POSTERIOR.sql` | Paso 7 · solo lectura | ver tabla de la entrega |
| `F1-products-B-minima.REVERSION.PROPUESTA-NO-EJECUTADA.sql` | **Excepcional**, solo con autorización | `05806033db83013144971ffcb2007caa746b28df1efe44a33b60c2b0b1b0f075` |

Comprobar un hash (PowerShell, desde la raíz del repositorio):

```powershell
Get-FileHash supabase\propuestas\F1-products-B-minima.PROPUESTA-NO-EJECUTADA.sql
```

## Pasos

### 1. Prevalidación (solo lectura)
1. Pegar `F1-Bmin-PREVALIDACION.sql` completo y ejecutar.
2. Resultado: 34 filas. **Todas deben ser `OK` o `INFO`.**
3. Exportar el resultado como CSV: `supabase/backup/F1.1/S2-prevalidacion.csv`.
4. Anotar los valores INFO (28–33): se comparan en el paso 7.
5. **Cualquier `DETENER` → parar.** Enviar el CSV para revisión. No corregir nada a mano.

### 2. Instantánea anterior a B (solo lectura)
1. Pegar `F1.1-respaldo-snapshot.sql` completo y ejecutar (una fila, columna `snapshot`).
2. Descargar CSV → `supabase/backup/F1.1/S2-pre-Bmin.csv`.
3. Comprobación (la hago yo, en local, sin acceso a producción):
   ```
   node supabase/herramientas/snapshot.mjs verificar supabase/backup/F1.1/S2-pre-Bmin.csv
   node supabase/herramientas/snapshot.mjs comparar supabase/backup/F1.1/S1-storage.csv supabase/backup/F1.1/S2-pre-Bmin.csv
   ```
   - `verificar`: VÁLIDA, sin errores (incluye `executed_by_bypassrls = true`).
   - `comparar S1 S2`: solo `productos (filas)` (+PROD014) y, si PROD014 subió imágenes,
     `storage: objetos de products`. Los 13 originales **INTACTOS**. Políticas, ACL,
     privilegios, funciones, triggers y restricciones **sin cambios**. Si no → parar.

### 3. Comparación con el estado esperado
Usar la tabla «Resultados esperados» de abajo. Cualquier diferencia → parar.

### 4. Revisión del SQL exacto
1. Comprobar el SHA-256 de `F1-products-B-minima.PROPUESTA-NO-EJECUTADA.sql`
   (`68a3c002…d248`). Si no coincide → parar y pedir nueva auditoría.
2. Leer el archivo: solo contiene `drop policy products_delete_admin` y
   `revoke delete, truncate … from authenticated, anon`, con comprobación previa y
   autocomprobación dentro de la transacción.

### 5. Aplicar B-mínima — **SOLO tras autorización expresa**
1. Pegar el archivo **completo** (de `-- ===` a la última línea) y ejecutar una sola vez.
2. Resultado esperado: «Success. No rows returned».
3. Si aparece `ABORTADO: …` → **no se aplicó nada** (la transacción se deshace). Copiar el
   mensaje y parar. No reintentar ni modificar el SQL.
4. Si aparece cualquier otro error → parar y enviar el mensaje.

### 6. Instantánea posterior (solo lectura)
1. Ejecutar de nuevo `F1.1-respaldo-snapshot.sql` → `supabase/backup/F1.1/S3-post-Bmin.csv`.
2. Comprobación:
   ```
   node supabase/herramientas/snapshot.mjs verificar supabase/backup/F1.1/S3-post-Bmin.csv
   node supabase/herramientas/snapshot.mjs comparar supabase/backup/F1.1/S2-pre-Bmin.csv supabase/backup/F1.1/S3-post-Bmin.csv
   ```
   Debe mostrar **exactamente** estas 3 líneas y nada más:
   ```
   [products: políticas]              − política: products_delete_admin
   [products: ACL tabla]              − privilegio: authenticated DELETE
   [products: privilegios efectivos]  ~ efectivo: authenticated DELETE (cambia: table_level)
   ```
   y los 14 productos INTACTOS.

### 7. Verificación posterior (solo lectura)
1. Pegar `F1-Bmin-VERIFICACION-POSTERIOR.sql` y ejecutar → CSV
   `supabase/backup/F1.1/S3-verificacion.csv`.
2. **Todas `OK` o `INFO`.** Las filas INFO 28–33 deben ser **idénticas** a las del paso 1.
3. Comprobación funcional sin modificar datos: abrir el catálogo público y comprobar que
   se ven 13 productos. No crear, editar ni desactivar productos para probar.

### 8. Documentar
Guardar en `supabase/backup/F1.1/` los CSV de los pasos 1, 2, 6 y 7. Enviarlos para el
informe final de la etapa. Solo con todo en orden se pasa, con nueva autorización, a C.

## Resultados esperados

| # | Comprobación | Antes (paso 1) | Después (paso 7) |
|---|---|---|---|
| 1 | Ejecutor | postgres | postgres |
| 2 | Propietario / RLS / forzada | postgres / true / false | igual |
| 3 | Columnas | 16 (sin sizes/lengths) | igual |
| 4–5 | Productos totales / activos | 14 / 13 | igual |
| 6–7 | PROD001–013 activos / PROD014 | 13 / existe, inactivo | igual |
| 8–11 | SKU extra / duplicados / nulos / mayor sufijo | 0 / 0 / 0 / 14 | igual |
| 12 | Políticas de products | 5 (texto de S1) | **4** (sin products_delete_admin) |
| 13 | products_delete_admin | presente | **no existe** |
| 14 | Privilegios efectivos | authenticated DELETE=true | **authenticated DELETE=false**; resto igual |
| 15–16 | PUBLIC / otorgantes / ACL por columna | 0 / 0 / 0 | igual |
| 17–18 | Restricciones / triggers | pkey + unique_product_code / product_code_trigger | igual |
| 19–20 | C aplicada / F1.2 aplicada | no / no | igual |
| 21–23 | current_user_is_admin / is_admin / admins | DEFINER, search_path "" / sí / 1 | igual |
| 24–25 | Bucket products / 4 políticas Storage | público / 4 | igual |
| 26 | FK hacia products | pedidos_producto.order_items_product_id_fkey (NO ACTION) | igual |
| 27 | Vistas dependientes | 0 | igual |
| 28–33 | Recuentos y huellas (INFO) | valor X | **mismo valor X** |
| 34 | ACL authenticated / anon | DELETE,INSERT,SELECT,UPDATE / SELECT | **INSERT,SELECT,UPDATE** / SELECT |

## Condiciones de parada

Parar (no aplicar, o no continuar) si:
- Cualquier fila `DETENER` en el paso 1 o en el paso 7.
- `verificar` no da VÁLIDA, o `comparar S1 S2` muestra cambios fuera de filas/objetos.
- PROD014 no existe o está activo; hay SKU duplicados, nulos o fuera de PROD001–PROD014.
- Políticas, privilegios, ACL, columnas, restricciones, triggers o FK distintos de lo esperado.
- El SHA-256 del SQL no coincide.
- B-mínima devuelve `ABORTADO` o cualquier error.
- `comparar S2 S3` muestra algo más que las 3 líneas esperadas, o las filas INFO cambian.

En ninguno de esos casos se modifica el SQL ni se improvisa una corrección.

## Reversión (operación EXCEPCIONAL)

`F1-products-B-minima.REVERSION.PROPUESTA-NO-EJECUTADA.sql` solo se ejecuta con una
autorización expresa e independiente. Devuelve DELETE a `authenticated` y recrea
`products_delete_admin` (texto literal de E2.2), es decir, **vuelve a permitir el borrado
directo por REST**. Aborta si F1.2 está instalada (orden de reversión: F1.2 → C → B-mínima).
Tras ejecutarla: instantánea y `comparar S2 <nueva>` → sin diferencias en
`products_security`.
