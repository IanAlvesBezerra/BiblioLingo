-- =============================================================================
-- BiblioLingo — Endurecimento de public.user_push_tokens (A-03)
-- 1) Remove privilégios excessivos (TRUNCATE/TRIGGER/REFERENCES/INSERT/UPDATE)
-- 2) Remove escrita direta por REST API para impedir bypass de cota
-- 3) Cria RPCs seguras: register_my_push_token e disable_my_push_token
--    - Desvincula o mesmo aparelho de qualquer conta anterior (anti cross-account leak)
--    - Limita a no máximo 5 tokens por usuário (anti-DoS / proteção de cota gratuita)
-- =============================================================================

-- Limpa eventuais privilégios excessivos e escrita direta
revoke truncate, trigger, references, insert, update on public.user_push_tokens from public, anon, authenticated;

drop policy if exists user_push_tokens_insert_own on public.user_push_tokens;
drop policy if exists user_push_tokens_update_own on public.user_push_tokens;

-- Deduplica eventuais tokens compartilhados mantendo o registro mais recente
delete from public.user_push_tokens a
using public.user_push_tokens b
where a.expo_push_token = b.expo_push_token
  and a.id <> b.id
  and (
    a.updated_at < b.updated_at
    or (a.updated_at = b.updated_at and a.id::text < b.id::text)
  );

create or replace function public.register_my_push_token(
  p_token text,
  p_platform text,
  p_enabled boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_token text := btrim(coalesce(p_token, ''));
  v_platform text := lower(btrim(coalesce(p_platform, '')));
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if v_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9._-]{10,200}\]$' then
    raise exception 'invalid_push_token' using errcode = '22023';
  end if;

  if v_platform not in ('android', 'ios') then
    raise exception 'invalid_platform' using errcode = '22023';
  end if;

  -- Garante que um aparelho físico receba push apenas da última conta logada nele
  delete from public.user_push_tokens
  where expo_push_token = v_token
    and user_id <> v_me;

  insert into public.user_push_tokens (user_id, expo_push_token, platform, enabled, updated_at)
  values (v_me, v_token, v_platform, coalesce(p_enabled, true), now())
  on conflict (user_id, expo_push_token)
  do update set
    platform = excluded.platform,
    enabled = excluded.enabled,
    updated_at = now();

  -- Teto de 5 dispositivos por conta (remove os mais antigos)
  delete from public.user_push_tokens
  where user_id = v_me
    and id not in (
      select id
      from public.user_push_tokens
      where user_id = v_me
      order by updated_at desc
      limit 5
    );
end;
$$;

create or replace function public.disable_my_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_token text := btrim(coalesce(p_token, ''));
begin
  if v_me is null or v_token = '' then
    return;
  end if;

  update public.user_push_tokens
  set enabled = false,
      updated_at = now()
  where user_id = v_me
    and expo_push_token = v_token;
end;
$$;

revoke all on function public.register_my_push_token(text, text, boolean) from public, anon;
revoke all on function public.disable_my_push_token(text) from public, anon;
grant execute on function public.register_my_push_token(text, text, boolean) to authenticated;
grant execute on function public.disable_my_push_token(text) to authenticated;
