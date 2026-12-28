-- Traducciones de la interfaz (spec-traduccion-pt §5.2). El español vive en el código (es.ts) y en
-- los diccionarios; aquí están su copia, con la que se compara, y las traducciones.
--
--   - traducciones_fuente: el español vigente de cada clave. La escribe scripts/i18n-traducir.mjs.
--   - traducciones: el texto en otro idioma. La máquina la llena con el script; el equipo la corrige
--     en /estudio/traducciones. «Desactualizada» no se guarda: es hash_fuente distinto del de la fuente.
--   - traducciones_estudio: vista de las dos, con el estado calculado.
--
-- Cualquiera lee: son los textos del sitio. Escribe administración (y service_role, desde el script).

create table public.traducciones_fuente (
  clave text primary key check (clave ~ '^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9-]+)+(#(one|other))?$'),
  texto_es text not null check (texto_es <> ''),
  hash text not null check (hash ~ '^[0-9a-f]{12}$'),
  superficie text not null check (superficie <> ''),
  actualizada timestamptz not null default now()
);

create table public.traducciones (
  clave text not null references public.traducciones_fuente (clave) on update cascade on delete cascade,
  idioma text not null check (idioma in ('pt-BR')),
  texto text not null check (btrim(texto) <> ''),
  estado text not null default 'maquina' check (estado in ('maquina', 'revisada')),
  hash_fuente text not null check (hash_fuente ~ '^[0-9a-f]{12}$'),
  texto_es_fuente text not null,
  propuesta text check (btrim(propuesta) <> ''),
  actualizada timestamptz not null default now(),
  actualizada_por uuid references auth.users (id) on delete set null,
  primary key (clave, idioma)
);

comment on table public.traducciones_fuente is 'Español vigente de cada texto de la interfaz, con su hash.';
comment on table public.traducciones is 'Traducciones de la interfaz. El sitio pide las posteriores a su copia horneada.';
comment on column public.traducciones.texto_es_fuente is 'El español del que salió la traducción.';
comment on column public.traducciones.propuesta is 'Traducción nueva de máquina para una fila revisada que quedó desactualizada.';

-- El sitio pide `actualizada > la de su copia`.
create index traducciones_idioma_actualizada_idx on public.traducciones (idioma, actualizada);
create index traducciones_actualizada_por_idx on public.traducciones (actualizada_por);

-- `actualizada` solo cambia con el texto: es lo que hace que el sitio lo vuelva a pedir.
create or replace function private.touch_traduccion()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.texto is distinct from old.texto then
    new.actualizada := now();
  else
    new.actualizada := old.actualizada;
  end if;
  return new;
end;
$$;

-- Quién fue la última persona. El script no tiene usuario: queda vacío.
create or replace function private.sign_traduccion()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.actualizada_por := (select auth.uid());
  return new;
end;
$$;

revoke all on function private.touch_traduccion(), private.sign_traduccion() from public;

create trigger traducciones_touch before update on public.traducciones
  for each row execute function private.touch_traduccion();
create trigger traducciones_sign before insert or update on public.traducciones
  for each row execute function private.sign_traduccion();

alter table public.traducciones_fuente enable row level security;
alter table public.traducciones enable row level security;

revoke all on public.traducciones_fuente, public.traducciones from anon, authenticated;
grant select on public.traducciones_fuente, public.traducciones to anon, authenticated;
grant insert, update, delete on public.traducciones_fuente, public.traducciones to authenticated;
grant all on public.traducciones_fuente, public.traducciones to service_role;

create policy traducciones_fuente_select on public.traducciones_fuente for select to anon, authenticated using (true);
create policy traducciones_fuente_insert on public.traducciones_fuente for insert to authenticated with check ((select private.is_admin()));
create policy traducciones_fuente_update on public.traducciones_fuente for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy traducciones_fuente_delete on public.traducciones_fuente for delete to authenticated using ((select private.is_admin()));

create policy traducciones_select on public.traducciones for select to anon, authenticated using (true);
create policy traducciones_insert on public.traducciones for insert to authenticated with check ((select private.is_admin()));
create policy traducciones_update on public.traducciones for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy traducciones_delete on public.traducciones for delete to authenticated using ((select private.is_admin()));

-- Lo que lee el Estudio: cada texto con su traducción y su estado ya calculado. Con los permisos de
-- quien consulta (security_invoker), que son los de las dos tablas.
create view public.traducciones_estudio with (security_invoker = true) as
  select f.clave, f.superficie, f.texto_es, f.hash, i.idioma,
    t.texto, t.texto_es_fuente, t.propuesta, t.actualizada,
    case
      when t.clave is null then 'falta'
      when t.hash_fuente <> f.hash then 'desactualizada'
      else t.estado
    end as estado
  from public.traducciones_fuente f
  cross join (values ('pt-BR')) i(idioma)
  left join public.traducciones t on t.clave = f.clave and t.idioma = i.idioma;

revoke all on public.traducciones_estudio from anon, authenticated;
grant select on public.traducciones_estudio to authenticated, service_role;
