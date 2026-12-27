-- ════════════════════════════════════════════════════════════════════════════
-- Respaldo de la cotización oficial USD/PEN: public.exchange_rates
-- ════════════════════════════════════════════════════════════════════════════
-- Estado: APLICADA en producción (manualmente, desde el SQL Editor). NO volver a ejecutar.
--
-- Guarda las cotizaciones válidas del BCRP (serie PD04640PD) para que la tienda siga
-- mostrando precios cuando el BCRP no responde (src/server/exchangeRate.ts).
--
-- Es solo la parte de exchange_rates de la propuesta G1, con la misma definición. NO toca
-- products, precios, pedidos, usuarios, Auth ni Storage, y no inserta ninguna cotización:
-- la primera la guarda el servidor cuando el BCRP responda.
-- Al aplicar G1 más adelante habrá que retirar de ella la creación de esta tabla (G1 se
-- detiene sola, sin cambiar nada, si la tabla ya existe).
--
-- Permisos: lectura pública (dato oficial público); escritura solo desde el servidor
-- (service_role), sin DELETE ni TRUNCATE. anon y authenticated no pueden escribir.
-- Si algo no coincide con lo previsto, se deshace todo.
-- ════════════════════════════════════════════════════════════════════════════

begin;

create table public.exchange_rates (
  series     text        not null check (series = 'PD04640PD'),
  rate_date  date        not null,
  rate       numeric     not null check (rate >= 1 and rate <= 10 and scale(rate) <= 4),
  source     text        not null default 'BCRP' check (source = 'BCRP'),
  fetched_at timestamptz not null default now(),
  primary key (series, rate_date)
);

comment on table public.exchange_rates is
  'Tipo de cambio oficial USD/PEN, BCRP serie PD04640PD (venta bancaria SBS), S/ por US$. '
  'Lo escribe solo el servidor (service_role). Sin valores inventados.';

alter table public.exchange_rates enable row level security;

create policy exchange_rates_select_public on public.exchange_rates
  for select to anon, authenticated
  using (true);

-- Supabase concede ALL por defecto a estos roles en las tablas nuevas: se retira y se da lo mínimo.
revoke all on table public.exchange_rates from public, anon, authenticated, service_role;
grant select                 on table public.exchange_rates to anon, authenticated;
grant select, insert, update on table public.exchange_rates to service_role;

do $$
declare
  r record;
begin
  for r in
    select role, priv,
           priv = 'SELECT' or (role = 'service_role' and priv in ('INSERT', 'UPDATE')) as expected
      from unnest(array['anon', 'authenticated', 'service_role']) as role
     cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) as priv
  loop
    if has_table_privilege(r.role, 'public.exchange_rates', r.priv) <> r.expected then
      raise exception 'Abortada: % tiene un privilegio % distinto del previsto. No se ha cambiado nada.', r.role, r.priv;
    end if;
  end loop;
end $$;

commit;

-- La API de Supabase recarga su esquema para ver la tabla nueva.
notify pgrst, 'reload schema';

-- Verificación (solo lectura): debe devolver 0 filas recién aplicada.
-- select * from public.exchange_rates order by rate_date desc;
-- Reversión (borra el historial guardado): drop table public.exchange_rates;
