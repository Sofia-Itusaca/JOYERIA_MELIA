# Migraciones de Supabase

Scripts SQL y registro de los controles de seguridad de Joyas Meliá.

- Formato de nombre: `AAAAMMDDHHMMSS_descripcion.sql`.
- Las migraciones se ejecutan manualmente desde el SQL Editor de Supabase. No hay ejecución automática.
- **E2.1 y E2.2 ya fueron aplicadas en producción. Sus archivos reconstruyen el SQL ejecutado manualmente y no deben ejecutarse nuevamente.**

## Estado

| Archivo | Etapa | Estado |
|---|---|---|
| `20261222120000_e1a_contencion_tablas.sql` | E1a | Controles de contención aplicados y verificados en producción. El archivo es el plan original y se conserva como referencia histórica. |
| `20261222120100_e1b_contencion_storage.sql` | E1b | Restricciones de Storage aplicadas y verificadas en producción. El archivo es el plan original y se conserva como referencia histórica. |
| `20261222130000_e21_auth_profiles_admins.sql` | E2.1 | Aplicada en producción. Tablas, RLS, políticas, funciones y trigger verificados. **No volver a ejecutar.** |
| `20261222130100_e22_products_admin_policies.sql` | E2.2 | Aplicada en producción. Permisos y cinco políticas de `products` verificados. **No volver a ejecutar.** |

### Controles aplicados y archivos del plan

- **E1a y E1b:** lo que está verificado en producción son los **controles** (estado de políticas y privilegios). Los archivos conservan su cabecera original "PREPARADA, NO EJECUTADA", porque se redactaron antes de la ejecución. Esa cabecera es histórica, y no debe entenderse que el contenido exacto de estos archivos fue el que se ejecutó.
- **E2.1 y E2.2:** los archivos son una reconstrucción del SQL que se ejecutó manualmente y quedó documentado.

## Verificaciones de E2

Comprobaciones estructurales realizadas en producción:

- `public.profiles` y `private.admins` existen y tienen RLS habilitado.
- Las políticas `profiles_select_own` y `profiles_update_own` están presentes.
- Las cinco políticas de `products` están presentes.
- Existen `private.is_admin()`, `private.handle_new_auth_user()` y `public.current_user_is_admin()`.
- Se conserva el trigger `joyas_melia_handle_new_auth_user` en `auth.users`.
- Se conserva el trigger `product_code_trigger` en `public.products`.
- Los privilegios SQL de `products` y `profiles` coinciden con el diseño.
- Existe un administrador registrado y un perfil.

### Limitaciones

La verificación es estructural y no sustituye las pruebas funcionales. **Están pendientes las pruebas con sesiones JWT reales de administrador y de cliente**, que deben confirmar que:

- un cliente no puede crear, modificar ni eliminar productos;
- un cliente solo puede leer y modificar su propio perfil;
- el administrador puede gestionar productos;
- un visitante anónimo solo ve los productos activos.

## Reversiones y documentación interna

Los procedimientos de reversión y la documentación de la auditoría (planes, consultas de diagnóstico y resultados) se mantienen fuera de este repositorio y no forman parte de su contenido versionado.

Algunas reversiones pueden reabrir permisos públicos sobre datos sensibles, por lo que no se publican.

Cualquier reversión requiere autorización expresa y una evaluación previa del impacto.
