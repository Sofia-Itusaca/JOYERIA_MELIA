#!/usr/bin/env node
/**
 * Herramienta local para las instantáneas de F1.1 (supabase/propuestas/F1.1-respaldo-snapshot.sql).
 * No se conecta a la base de datos. Solo el comando `imagenes` hace peticiones GET
 * a las URL PÚBLICAS del bucket (lectura).
 *
 *   node supabase/herramientas/snapshot.mjs verificar <instantanea>
 *   node supabase/herramientas/snapshot.mjs comparar <antes> <despues>
 *   node supabase/herramientas/snapshot.mjs sql-privilegios <instantanea>     (reversión de B)
 *   node supabase/herramientas/snapshot.mjs sql-funcion <instantanea> public.generate_product_code  (reversión de C)
 *   node supabase/herramientas/snapshot.mjs imagenes <instantanea> <carpeta-destino>
 *
 * <instantanea> admite: el JSON tal cual, el CSV descargado del SQL Editor
 * (columna `snapshot`) o el "Copy as JSON" del editor ([{"snapshot": "..."}]).
 * Códigos de salida: 0 = correcto / sin diferencias inesperadas; 1 = problemas.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const FORMAT = 'joyas-melia/F1.1/v1';
export const CORE_COLUMNS = [
  'id', 'name', 'price', 'image', 'category', 'material', 'sixe', 'length', 'stock',
  'created_at', 'product_code', 'active', 'targetGender', 'description', 'size', 'materials',
];

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

function parseCsvSingleField(text) {
  // CSV de una columna: cabecera + un campo entre comillas con "" escapadas.
  const nl = text.indexOf('\n');
  const header = text.slice(0, nl).replace(/\r$/, '').trim().replace(/^"|"$/g, '');
  if (header !== 'snapshot') return null;
  let body = text.slice(nl + 1).trim();
  if (body.startsWith('"') && body.endsWith('"')) body = body.slice(1, -1).replace(/""/g, '"');
  return body;
}

export function parseSnapshot(text) {
  let raw = text.replace(/^\uFEFF/, '').trim();
  if (!raw.startsWith('{') && !raw.startsWith('[')) {
    const csv = parseCsvSingleField(raw);
    if (csv === null) throw new Error('Formato no reconocido: se esperaba JSON o CSV con columna "snapshot".');
    raw = csv;
  }
  let value = JSON.parse(raw);
  if (Array.isArray(value)) {
    if (value.length !== 1) throw new Error(`Se esperaba 1 fila y hay ${value.length}.`);
    value = value[0];
  }
  if (value && typeof value === 'object' && 'snapshot' in value) value = value.snapshot;
  if (typeof value === 'string') value = JSON.parse(value);
  return value;
}

export function loadSnapshot(path) {
  const text = readFileSync(path, 'utf8');
  return { snapshot: parseSnapshot(text), sha256: createHash('sha256').update(text).digest('hex') };
}

// ---------------------------------------------------------------------------
// Verificación de una instantánea
// ---------------------------------------------------------------------------

const SECRET_PATTERNS = [
  [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'token JWT'],
  [/sb_secret_[A-Za-z0-9_-]{8,}/, 'clave sb_secret_'],
  [/sb_publishable_[A-Za-z0-9_-]{8,}/, 'clave sb_publishable_'],
  [/postgres(ql)?:\/\/[^\s"']+:[^\s"'@]+@/, 'cadena de conexión con contraseña'],
  [/"(encrypted_)?password"\s*:/i, 'campo password'],
];

export function verify(s) {
  const errors = [];
  const warnings = [];
  const info = {};
  const need = (cond, msg) => { if (!cond) errors.push(msg); };

  need(s?.meta?.snapshot_format === FORMAT, `meta.snapshot_format debe ser ${FORMAT}`);
  for (const k of ['products', 'products_security', 'storage', 'functions', 'sequences', 'checksums']) {
    need(s && k in s, `falta la sección ${k}`);
  }
  if (errors.length) return { errors, warnings, info };

  if (s.meta.executed_by_bypassrls !== true) {
    const msg = `el rol ${s.meta.executed_by} no tiene BYPASSRLS: storage.objects${s.meta.products_owner_is_executor ? '' : ' y products'} pueden estar incompletos`;
    if (s.meta.executed_by_bypassrls === false) errors.push(msg + '. Ejecutar la instantánea en el SQL Editor (rol postgres).');
    else warnings.push('la instantánea no indica si el rol salta la RLS (formato antiguo)');
  }

  const p = s.products;
  const rows = Array.isArray(p.rows) ? p.rows : [];
  const hashes = Array.isArray(p.row_hashes) ? p.row_hashes : [];
  info.productos = Number(p.count);
  need(Number(p.count) === rows.length, `products.count (${p.count}) ≠ filas guardadas (${rows.length})`);
  need(hashes.length === rows.length, `row_hashes (${hashes.length}) ≠ filas (${rows.length})`);

  const colNames = (p.columns ?? []).map((c) => c.name);
  const missingCore = CORE_COLUMNS.filter((c) => !colNames.includes(c));
  need(missingCore.length === 0, `faltan columnas esperadas: ${missingCore.join(', ')}`);
  rows.forEach((r, i) => {
    const missing = colNames.filter((c) => !(c in r));
    if (missing.length) errors.push(`fila ${i + 1} sin columnas: ${missing.join(', ')}`);
  });
  const ids = rows.map((r) => r.id);
  need(new Set(ids).size === ids.length, 'hay ids repetidos');
  const codes = rows.map((r) => r.product_code).filter((c) => c != null);
  const dupCodes = codes.filter((c, i) => codes.indexOf(c) !== i);
  if (dupCodes.length) warnings.push(`SKU duplicados: ${[...new Set(dupCodes)].join(', ')}`);
  info.activos = rows.filter((r) => r.active === true).length;
  info.inactivos = rows.filter((r) => r.active === false).length;
  info.sku = codes.length ? `${codes.slice().sort()[0]} … ${codes.slice().sort().at(-1)}` : '—';
  need(rows.every((r) => hashes.some((h) => h.id === r.id && /^[0-9a-f]{32}$/.test(h.md5_core))),
    'alguna fila no tiene md5_core');

  const sec = s.products_security;
  info.politicas_products = (sec.policies ?? []).map((x) => x.policy).join(', ') || '—';
  info.politicas_storage = (s.storage.policies ?? []).length;
  info.objetos_bucket_products = (s.storage.products_objects ?? []).length;
  info.funciones = (s.functions ?? []).map((f) => `${f.schema}.${f.name}`).join(', ') || '—';
  info.admins = s.admins_count;
  need(sec.rls && typeof sec.rls.rls_enabled === 'boolean', 'falta products_security.rls');
  need((s.storage.buckets ?? []).some((b) => b.id === 'products'), 'no aparece el bucket products');
  if (!(s.functions ?? []).some((f) => f.name === 'generate_product_code')) warnings.push('no aparece generate_product_code');
  if (!(s.functions ?? []).some((f) => f.name === 'current_user_is_admin')) warnings.push('no aparece current_user_is_admin');

  for (const key of Object.keys(s.checksums ?? {})) {
    need(/^[0-9a-f]{32}$/.test(s.checksums[key]), `checksum ${key} no válido`);
  }

  const text = JSON.stringify(s);
  for (const [re, label] of SECRET_PATTERNS) {
    if (re.test(text)) errors.push(`contiene algo con forma de secreto: ${label}. NO guardar ni compartir.`);
  }

  // Referencias de imágenes (informativo)
  const objectNames = new Set((s.storage.products_objects ?? []).map((o) => o.name));
  const refs = new Set();
  for (const r of rows) {
    if (r.image) refs.add(r.image);
    if (Array.isArray(r.materials)) r.materials.forEach((m) => (m?.images ?? []).forEach((u) => refs.add(u)));
  }
  const marker = '/storage/v1/object/public/products/';
  const bucketRefs = [...refs].filter((u) => u.includes(marker)).map((u) => decodeURIComponent(u.split(marker)[1].split('?')[0]));
  info.imagenes_referenciadas = refs.size;
  info.referencias_a_objetos_inexistentes = bucketRefs.filter((n) => !objectNames.has(n)).length;
  info.objetos_sin_referencia = [...objectNames].filter((n) => !bucketRefs.includes(n)).length;
  info.urls_blob_rotas = [...refs].filter((u) => u.startsWith('blob:')).length;

  return { errors, warnings, info };
}

// ---------------------------------------------------------------------------
// Comparación
// ---------------------------------------------------------------------------

const stable = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));

function diffKeyed(label, before = [], after = [], keyFn) {
  const out = [];
  const a = new Map(before.map((x) => [keyFn(x), x]));
  const b = new Map(after.map((x) => [keyFn(x), x]));
  for (const [k, v] of a) if (!b.has(k)) out.push(`  − ${label}: ${k}`);
  for (const [k, v] of b) if (!a.has(k)) out.push(`  + ${label}: ${k}`);
  for (const [k, v] of a) {
    if (b.has(k) && stable(v) !== stable(b.get(k))) {
      const fields = Object.keys({ ...v, ...b.get(k) }).filter((f) => stable(v[f]) !== stable(b.get(k)[f]));
      out.push(`  ~ ${label}: ${k} (cambia: ${fields.join(', ')})`);
    }
  }
  return out;
}

export function compare(before, after) {
  const sections = {};
  const rowKey = (r) => `${r.product_code ?? '∅'} ${r.id}`;

  // 1. Productos originales: huella sobre las 16 columnas
  const afterHash = new Map((after.products.row_hashes ?? []).map((h) => [h.id, h.md5_core]));
  const originals = (before.products.row_hashes ?? []).map((h) => ({
    id: h.id, sku: h.product_code,
    estado: !afterHash.has(h.id) ? 'DESAPARECIDO' : afterHash.get(h.id) === h.md5_core ? 'INTACTO' : 'MODIFICADO',
  }));
  const beforeIds = new Set((before.products.rows ?? []).map((r) => r.id));
  const added = (after.products.rows ?? []).filter((r) => !beforeIds.has(r.id));

  sections['productos (filas)'] = diffKeyed('producto', before.products.rows, after.products.rows, rowKey);
  sections['productos (columnas)'] = diffKeyed('columna', before.products.columns, after.products.columns, (c) => c.name);
  const bs = before.products_security, as = after.products_security;
  sections['products: RLS'] = stable(bs.rls) === stable(as.rls) ? [] : [`  ~ rls: ${stable(bs.rls)} → ${stable(as.rls)}`];
  sections['products: políticas'] = diffKeyed('política', bs.policies, as.policies, (x) => x.policy);
  sections['products: ACL tabla'] = diffKeyed('privilegio', bs.table_acl, as.table_acl, (x) => `${x.grantee} ${x.privilege}`);
  sections['products: ACL columnas'] = diffKeyed('privilegio', bs.column_acl, as.column_acl, (x) => `${x.grantee} ${x.privilege} (${x.column})`);
  sections['products: privilegios efectivos'] = diffKeyed('efectivo', bs.effective_privileges, as.effective_privileges, (x) => `${x.role} ${x.privilege}`);
  sections['products: restricciones'] = diffKeyed('restricción', bs.constraints, as.constraints, (x) => x.name);
  sections['products: índices'] = diffKeyed('índice', bs.indexes, as.indexes, (x) => x.name);
  sections['products: triggers'] = diffKeyed('trigger', bs.triggers, as.triggers, (x) => x.name);
  sections['storage: RLS'] = stable(before.storage.rls) === stable(after.storage.rls) ? [] : ['  ~ rls cambió'];
  sections['storage: políticas'] = diffKeyed('política', before.storage.policies, after.storage.policies, (x) => `${x.table}.${x.policy}`);
  sections['storage: buckets'] = diffKeyed('bucket', before.storage.buckets, after.storage.buckets, (x) => x.id);
  sections['storage: objetos de products'] = diffKeyed('objeto', before.storage.products_objects, after.storage.products_objects, (x) => x.name);
  sections['funciones'] = diffKeyed('función', before.functions, after.functions, (x) => `${x.schema}.${x.name}(${x.args})`);
  sections['secuencias'] = diffKeyed('secuencia', before.sequences, after.sequences, (x) => `${x.schema}.${x.name}`);
  if (before.admins_count !== after.admins_count) sections['private.admins'] = [`  ~ filas: ${before.admins_count} → ${after.admins_count}`];

  return { sections, originals, added };
}

// ---------------------------------------------------------------------------
// SQL de restauración de privilegios (para revertir B)
// ---------------------------------------------------------------------------

const q = (id) => (/^[a-z_][a-z0-9_]*$/.test(id) ? id : `"${id.replace(/"/g, '""')}"`);

export function privilegesSql(s, roles = ['anon', 'authenticated']) {
  const sec = s.products_security;
  const lines = [
    `-- Restaura literalmente los privilegios de public.products de la instantánea ${s.meta.generated_at}`,
    `-- para los roles: ${roles.join(', ')}. Generado por supabase/herramientas/snapshot.mjs. Revisar antes de ejecutar.`,
    'begin;',
    `revoke all on public.products from ${roles.join(', ')};`,
  ];
  const byRole = {};
  for (const g of sec.table_acl ?? []) {
    if (!roles.includes(g.grantee)) continue;
    const key = `${g.grantee}|${g.grantable ? 1 : 0}`;
    (byRole[key] ??= []).push(g.privilege);
  }
  for (const [key, privs] of Object.entries(byRole)) {
    const [role, grantable] = key.split('|');
    lines.push(`grant ${privs.sort().join(', ')} on public.products to ${role}${grantable === '1' ? ' with grant option' : ''};`);
  }
  const cols = {};
  for (const c of sec.column_acl ?? []) {
    if (!roles.includes(c.grantee)) continue;
    const key = `${c.grantee}|${c.privilege}|${c.grantable ? 1 : 0}`;
    (cols[key] ??= []).push(c.column);
  }
  for (const [key, list] of Object.entries(cols)) {
    const [role, priv, grantable] = key.split('|');
    lines.push(`grant ${priv} (${list.sort().map(q).join(', ')}) on public.products to ${role}${grantable === '1' ? ' with grant option' : ''};`);
  }
  lines.push('commit;');
  return lines.join('\n');
}

/** CREATE OR REPLACE literal (pg_get_functiondef) de una función guardada en la instantánea. */
export function functionSql(s, qualified) {
  const [schema, name] = qualified.includes('.') ? qualified.split('.') : ['public', qualified];
  const matches = (s.functions ?? []).filter((f) => f.schema === schema && f.name === name);
  if (matches.length !== 1) {
    throw new Error(`Se esperaba 1 función ${schema}.${name} en la instantánea y hay ${matches.length}.`);
  }
  const f = matches[0];
  return [
    `-- Definición literal de ${schema}.${name}(${f.args}) en la instantánea ${s.meta.generated_at}`,
    `-- (security_definer=${f.security_definer}, config=${JSON.stringify(f.config)}, acl=${f.acl}).`,
    '-- CREATE OR REPLACE conserva propietario y ACL; restablece SECURITY y SET a lo que diga la definición.',
    'begin;',
    `${f.definition.trimEnd()};`,
    'commit;',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Descarga de imágenes públicas (lectura)
// ---------------------------------------------------------------------------

export function publicBase(s) {
  const marker = '/storage/v1/object/public/products/';
  for (const r of s.products.rows ?? []) {
    const urls = [r.image, ...(Array.isArray(r.materials) ? r.materials.flatMap((m) => m?.images ?? []) : [])];
    const hit = urls.find((u) => typeof u === 'string' && u.includes(marker));
    if (hit) return hit.slice(0, hit.indexOf(marker) + marker.length);
  }
  return null;
}

async function downloadImages(s, dest, base) {
  if (!base) throw new Error('No se pudo deducir la URL pública del bucket. Pasa --base https://<ref>.supabase.co/storage/v1/object/public/products/');
  const parsed = new URL(base);
  const local = ['127.0.0.1', 'localhost'].includes(parsed.hostname);
  if ((parsed.protocol !== 'https:' && !local) || !parsed.pathname.endsWith('/storage/v1/object/public/products/')) {
    throw new Error(`URL base no válida (se espera https://…/storage/v1/object/public/products/): ${base}`);
  }
  mkdirSync(dest, { recursive: true });
  const manifest = [];
  const usedFiles = new Set();
  let failures = 0;
  // Solo GET a URL públicas, sin cabeceras de autenticación.
  for (const o of s.storage.products_objects ?? []) {
    const url = base + o.name.split('/').map(encodeURIComponent).join('/');
    const entry = { name: o.name, url, metadata_size: o.metadata?.size ?? null, etag: o.metadata?.eTag ?? null };
    let res;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    } catch (e) {
      failures++;
      manifest.push({ ...entry, result: 'error_red', error: String(e?.cause?.code ?? e?.name ?? e) });
      continue;
    }
    if (!res.ok) {
      failures++;
      manifest.push({ ...entry, result: 'error_http', http_status: res.status });
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    let safe = o.name.replace(/[^A-Za-z0-9._-]/g, '_');
    for (let i = 2; usedFiles.has(safe.toLowerCase()); i++) safe = `${i}_${o.name.replace(/[^A-Za-z0-9._-]/g, '_')}`;
    usedFiles.add(safe.toLowerCase());
    writeFileSync(join(dest, safe), buf);
    const expected = Number(o.metadata?.size);
    const sizeOk = Number.isFinite(expected) ? expected === buf.length : null;
    if (sizeOk === false) failures++;
    manifest.push({ ...entry, result: sizeOk === false ? 'descargado_tamano_distinto' : 'ok',
      http_status: res.status, content_type: res.headers.get('content-type'), file: safe,
      bytes: buf.length, size_matches_metadata: sizeOk, sha256: createHash('sha256').update(buf).digest('hex') });
  }
  const ok = manifest.filter((m) => m.result === 'ok').length;
  writeFileSync(join(dest, 'MANIFIESTO.json'), JSON.stringify({
    generated_at: new Date().toISOString(), snapshot_generated_at: s.meta?.generated_at ?? null, base,
    total: manifest.length, ok, failures, objects: manifest }, null, 2));
  return { total: manifest.length, ok, failures };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

async function main(argv) {
  const [cmd, a, b, ...rest] = argv;
  if (cmd === 'verificar' && a) {
    const { snapshot, sha256 } = loadSnapshot(a);
    const r = verify(snapshot);
    console.log(`Archivo: ${a}\nSHA-256: ${sha256}\nGenerada: ${snapshot?.meta?.generated_at}`);
    for (const [k, v] of Object.entries(r.info)) console.log(`  ${k}: ${v}`);
    r.warnings.forEach((w) => console.log(`  AVISO: ${w}`));
    r.errors.forEach((e) => console.log(`  ERROR: ${e}`));
    console.log(r.errors.length ? 'RESULTADO: NO VÁLIDA' : 'RESULTADO: VÁLIDA');
    return r.errors.length ? 1 : 0;
  }
  if (cmd === 'comparar' && a && b) {
    const before = loadSnapshot(a).snapshot;
    const after = loadSnapshot(b).snapshot;
    for (const [label, s] of [['antes', before], ['después', after]]) {
      const v = verify(s);
      if (v.errors.length) {
        console.log(`Instantánea "${label}" no válida:\n  ${v.errors.join('\n  ')}`);
        return 1;
      }
    }
    const r = compare(before, after);
    console.log(`Antes:   ${before.meta.generated_at}\nDespués: ${after.meta.generated_at}\n`);
    let total = 0;
    for (const [label, lines] of Object.entries(r.sections)) {
      if (!lines.length) continue;
      total += lines.length;
      console.log(`[${label}]`);
      lines.forEach((l) => console.log(l));
    }
    if (!total) console.log('Sin diferencias (aparte de la fecha de generación).');
    const bad = r.originals.filter((o) => o.estado !== 'INTACTO');
    console.log(`\nProductos de la instantánea "antes": ${r.originals.length} · intactos: ${r.originals.length - bad.length}`);
    bad.forEach((o) => console.log(`  ${o.estado}: ${o.sku} ${o.id}`));
    if (r.added.length) console.log(`Productos nuevos: ${r.added.map((x) => `${x.product_code} "${x.name}"`).join(', ')}`);
    return bad.length ? 1 : 0;
  }
  if (cmd === 'sql-privilegios' && a) {
    console.log(privilegesSql(loadSnapshot(a).snapshot));
    return 0;
  }
  if (cmd === 'sql-funcion' && a && b) {
    console.log(functionSql(loadSnapshot(a).snapshot, b));
    return 0;
  }
  if (cmd === 'imagenes' && a && b) {
    const s = loadSnapshot(a).snapshot;
    const baseIdx = rest.indexOf('--base');
    const base = baseIdx >= 0 ? rest[baseIdx + 1] : publicBase(s);
    const r = await downloadImages(s, b, base);
    console.log(`Objetos: ${r.total} · correctos: ${r.ok} · fallos: ${r.failures} · manifiesto: ${join(b, 'MANIFIESTO.json')}`);
    return r.failures ? 1 : 0;
  }
  console.log('Uso:\n  verificar <instantanea>\n  comparar <antes> <despues>\n  sql-privilegios <instantanea>\n  sql-funcion <instantanea> <esquema.funcion>\n  imagenes <instantanea> <carpeta> [--base <url-publica-del-bucket>]');
  return 1;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain && existsSync(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => {
    console.error(`ERROR: ${e.message}`);
    process.exit(1);
  });
}
