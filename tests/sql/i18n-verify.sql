-- Traducciones de la interfaz (migración 20261223180000): permisos por rol, fecha y firma de cada
-- cambio, y borrado en cascada. Transaccional: crea sus usuarios y termina con ROLLBACK.
--   docker exec -i supabase_db_<project_id> psql -U postgres -v ON_ERROR_STOP=1 < tests/sql/i18n-verify.sql
-- Imprime "i18n verify: OK (n comprobaciones)" o aborta con "I18N FAIL: …".
begin;

create temp table i18n_checks (n serial, label text);

create function pg_temp.ok(p_condition boolean, p_label text) returns void language plpgsql as $$
begin
  if p_condition is not true then raise exception 'I18N FAIL: %', p_label; end if;
  insert into i18n_checks (label) values (p_label);
end $$;

-- Ejecuta p_sql como p_user (null = anon) y devuelve las filas afectadas o 'SQLSTATE mensaje'.
create function pg_temp.attempt(p_user uuid, p_sql text) returns text language plpgsql as $$
declare v text; n bigint;
begin
  if p_user is null then
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
  else
    perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
  end if;
  begin
    execute p_sql;
    get diagnostics n = row_count;
    v := n::text;
  exception when others then v := sqlstate;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  return v;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('18180000-0000-4000-8000-000000000001', 'i18n-admin@example.test', '{"username":"i18n_admin"}'),
  ('18180000-0000-4000-8000-000000000002', 'i18n-colab@example.test', '{"username":"i18n_colab"}'),
  ('18180000-0000-4000-8000-000000000003', 'i18n-persona@example.test', '{"username":"i18n_persona"}');
insert into public.profiles (id, username, role) values
  ('18180000-0000-4000-8000-000000000001', 'i18n_admin', 'admin'),
  ('18180000-0000-4000-8000-000000000002', 'i18n_colab', 'colaborador'),
  ('18180000-0000-4000-8000-000000000003', 'i18n_persona', 'comunidad')
on conflict (id) do update set role = excluded.role;

insert into public.traducciones_fuente (clave, texto_es, hash, superficie) values
  ('i18nverify.uno', 'Uno', 'aaaaaaaaaaaa', 'i18nverify'),
  ('i18nverify.dos#other', '{n} cosas', 'bbbbbbbbbbbb', 'i18nverify');
insert into public.traducciones (clave, idioma, texto, hash_fuente, texto_es_fuente, actualizada) values
  ('i18nverify.uno', 'pt-BR', 'Um', 'aaaaaaaaaaaa', 'Uno', '2026-01-01T00:00:00Z');

select pg_temp.ok((select actualizada = '2026-01-01T00:00:00Z' and estado = 'maquina' and actualizada_por is null
  from public.traducciones where clave = 'i18nverify.uno'), 'al sembrar, la fecha es la de la copia y queda como máquina');

-- Lectura
select pg_temp.ok(pg_temp.attempt(null, $q$select * from public.traducciones where clave = 'i18nverify.uno'$q$) = '1', 'anon lee traducciones');
select pg_temp.ok(pg_temp.attempt(null, $q$select * from public.traducciones_fuente where superficie = 'i18nverify'$q$) = '2', 'anon lee la fuente');

-- Escritura: solo administración
select pg_temp.ok(pg_temp.attempt(null, $q$update public.traducciones set texto = 'X' where clave = 'i18nverify.uno'$q$) = '42501', 'anon no escribe');
select pg_temp.ok(pg_temp.attempt(u, $q$update public.traducciones set texto = 'X' where clave = 'i18nverify.uno'$q$) = '0', 'ni comunidad ni colaborador corrigen')
  from unnest(array['18180000-0000-4000-8000-000000000002', '18180000-0000-4000-8000-000000000003']::uuid[]) u;
select pg_temp.ok(pg_temp.attempt(u, $q$insert into public.traducciones (clave, idioma, texto, hash_fuente, texto_es_fuente) values ('i18nverify.dos#other', 'pt-BR', 'X', 'bbbbbbbbbbbb', 'x')$q$) = '42501', 'ni comunidad ni colaborador añaden')
  from unnest(array['18180000-0000-4000-8000-000000000002', '18180000-0000-4000-8000-000000000003']::uuid[]) u;
select pg_temp.ok(pg_temp.attempt('18180000-0000-4000-8000-000000000003', $q$delete from public.traducciones where clave = 'i18nverify.uno'$q$) = '0', 'comunidad no borra');
select pg_temp.ok(pg_temp.attempt('18180000-0000-4000-8000-000000000003', $q$update public.traducciones_fuente set texto_es = 'X' where clave = 'i18nverify.uno'$q$) = '0', 'comunidad no toca la fuente');
select pg_temp.ok((select texto = 'Um' from public.traducciones where clave = 'i18nverify.uno'), 'el texto sigue igual');

-- Fecha y firma
select pg_temp.ok(pg_temp.attempt('18180000-0000-4000-8000-000000000001', $q$update public.traducciones set estado = 'revisada', actualizada = now(), actualizada_por = null where clave = 'i18nverify.uno'$q$) = '1', 'admin marca como revisada');
select pg_temp.ok((select actualizada = '2026-01-01T00:00:00Z' and actualizada_por = '18180000-0000-4000-8000-000000000001'
  from public.traducciones where clave = 'i18nverify.uno'), 'sin cambio de texto, la fecha no se mueve y queda la firma');
select pg_temp.ok(pg_temp.attempt('18180000-0000-4000-8000-000000000001', $q$update public.traducciones set texto = 'Hum' where clave = 'i18nverify.uno'$q$) = '1', 'admin corrige');
select pg_temp.ok((select actualizada = now() from public.traducciones where clave = 'i18nverify.uno'), 'con texto nuevo, la fecha avanza');
select pg_temp.ok(pg_temp.attempt('18180000-0000-4000-8000-000000000001', $q$insert into public.traducciones (clave, idioma, texto, estado, hash_fuente, texto_es_fuente) values ('i18nverify.dos#other', 'pt-BR', '{n} coisas', 'revisada', 'bbbbbbbbbbbb', '{n} cosas')$q$) = '1', 'admin añade la que falta');

-- Validaciones
select pg_temp.ok(pg_temp.attempt('18180000-0000-4000-8000-000000000001', $q$update public.traducciones set texto = '  ' where clave = 'i18nverify.uno'$q$) = '23514', 'el texto no queda vacío');
select pg_temp.ok(pg_temp.attempt('18180000-0000-4000-8000-000000000001', $q$update public.traducciones set estado = 'otra' where clave = 'i18nverify.uno'$q$) = '23514', 'el estado es de la lista');

-- Vista del Estudio
create function pg_temp.estado(p_clave text) returns text language sql as $$ select estado from public.traducciones_estudio where clave = p_clave $$;
select pg_temp.ok(pg_temp.estado('i18nverify.uno') = 'revisada', 'vista: revisada y vigente');
update public.traducciones_fuente set texto_es = 'Uno solo', hash = 'cccccccccccc' where clave = 'i18nverify.uno';
select pg_temp.ok(pg_temp.estado('i18nverify.uno') = 'desactualizada', 'vista: con otro español queda desactualizada');
delete from public.traducciones where clave = 'i18nverify.dos#other';
select pg_temp.ok(pg_temp.estado('i18nverify.dos#other') = 'falta', 'vista: sin fila, falta');
select pg_temp.ok(pg_temp.attempt(null, 'select * from public.traducciones_estudio') = '42501', 'anon no lee la vista');

delete from public.traducciones_fuente where clave = 'i18nverify.uno';
select pg_temp.ok(not exists (select 1 from public.traducciones where clave = 'i18nverify.uno'), 'quitar la clave quita su traducción');

select 'i18n verify: OK (' || count(*) || ' comprobaciones)' from i18n_checks;
rollback;
