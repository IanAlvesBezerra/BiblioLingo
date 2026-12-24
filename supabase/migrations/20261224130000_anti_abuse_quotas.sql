-- =============================================================================
-- BiblioLingo — Proteção anti-abuso de cotas gratuitas (P0)
-- Objetivo: impedir que uma conta (legítima ou falsa) lote o banco (500 MB),
-- o Storage (1 GB) ou abuse das RPCs sociais.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1) Limites de tamanho e formato (CHECK)
-- -----------------------------------------------------------------------------

alter table public.lesson_completions
  add constraint lc_trail_id_fmt  check (trail_id  ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  add constraint lc_lesson_id_fmt check (lesson_id ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  add constraint lc_date_fmt      check (completed_local_date ~ '^\d{4}-\d{2}-\d{2}$'),
  add constraint lc_xp_max        check (xp_earned <= 1000);

alter table public.streak_events
  add constraint se_date_fmt check (event_date ~ '^\d{4}-\d{2}-\d{2}$');

alter table public.friend_milestones
  add constraint fm_key_len      check (char_length(milestone_key) <= 120),
  add constraint fm_payload_size check (octet_length(payload::text) <= 2048);

alter table public.friend_interactions
  add constraint fi_date_fmt check (local_date ~ '^\d{4}-\d{2}-\d{2}$');

alter table public.user_profiles
  add constraint up_friend_code_fmt check (friend_code ~ '^BL-[A-Z0-9-]{4,16}$'),
  add constraint up_last_date_fmt   check (last_completed_local_date is null or last_completed_local_date ~ '^\d{4}-\d{2}-\d{2}$'),
  add constraint up_anchor_date_fmt check (streak_anchor_local_date  is null or streak_anchor_local_date  ~ '^\d{4}-\d{2}-\d{2}$'),
  add constraint up_weekly_key_fmt  check (weekly_key is null or weekly_key ~ '^\d{4}-W\d{2}$'),
  add constraint up_trail_title_len check (current_trail_title  is null or char_length(current_trail_title)  <= 200),
  add constraint up_lesson_lbl_len  check (current_lesson_label is null or char_length(current_lesson_label) <= 120),
  add constraint up_dates_size      check (
    completed_dates is null
    or (cardinality(completed_dates) <= 5000
        and octet_length(array_to_string(completed_dates, '')) <= 50000)
  ),
  add constraint up_badges_size     check (
    earned_badge_ids is null
    or (cardinality(earned_badge_ids) <= 100
        and octet_length(array_to_string(earned_badge_ids, '')) <= 4000)
  ),
  -- Impede URLs arbitrárias (rastreamento de IP dos amigos) e valores gigantes em avatar_value
  add constraint up_avatar_value_by_type check (
    case avatar_type
      when 'initials' then avatar_value is null
        or (char_length(avatar_value) <= 16 and position('://' in avatar_value) = 0)
      when 'preset' then avatar_value in ('flame','book','olive','cross','crown','mountain','dove','star')
      when 'google' then avatar_value is not null
        and char_length(avatar_value) <= 500
        and avatar_value ~ '^https://[a-z0-9-]+\.googleusercontent\.com/[A-Za-z0-9_/=.?&%+~:-]+$'
      when 'uploaded' then
        avatar_value is not null
        and split_part(avatar_value, '?', 1) =
          'https://snzgjvscashqddfhguhb.supabase.co/storage/v1/object/public/avatars/'
          || user_id::text || '/avatar.jpg'
        and (position('?' in avatar_value) = 0
             or split_part(avatar_value, '?', 2) ~ '^v=\d{1,16}$')
      else false
    end
  );

-- -----------------------------------------------------------------------------
-- 2) Cota de linhas por usuário (BEFORE INSERT)
-- -----------------------------------------------------------------------------

create or replace function private.enforce_user_row_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max   integer := tg_argv[0]::integer;
  v_count integer;
begin
  execute format(
    'select count(*) from (select 1 from %I.%I where user_id = $1 limit %s) s',
    tg_table_schema, tg_table_name, v_max
  ) into v_count using new.user_id;

  if v_count >= v_max then
    raise exception 'quota_exceeded: limite de registros atingido em %', tg_table_name
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger lesson_completions_row_quota
  before insert on public.lesson_completions
  for each row execute function private.enforce_user_row_quota('20000');

create trigger streak_events_row_quota
  before insert on public.streak_events
  for each row execute function private.enforce_user_row_quota('20000');

create trigger friend_milestones_row_quota
  before insert on public.friend_milestones
  for each row execute function private.enforce_user_row_quota('500');

-- Teto de relações de amizade (pendentes + aceitas + bloqueios) iniciadas por quem está logado
create or replace function private.enforce_friendship_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me    uuid := auth.uid();
  v_count integer;
begin
  if v_me is null then
    return new; -- service_role / manutenção
  end if;

  select count(*) into v_count
  from public.friendships f
  where f.user_low_id = v_me or f.user_high_id = v_me;

  if v_count >= 300 then
    raise exception 'quota_exceeded: limite de amizades atingido'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger friendships_quota
  before insert on public.friendships
  for each row execute function private.enforce_friendship_quota();

-- Teto diário de interações enviadas (lembretes) por remetente
create or replace function private.enforce_interaction_daily_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.friend_interactions fi
  where fi.sender_id = new.sender_id
    and fi.created_at > now() - interval '24 hours';

  if v_count >= 50 then
    raise exception 'quota_exceeded: limite diário de interações atingido'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger friend_interactions_daily_quota
  before insert on public.friend_interactions
  for each row execute function private.enforce_interaction_daily_quota();

revoke all on function private.enforce_user_row_quota()          from public, anon, authenticated;
revoke all on function private.enforce_friendship_quota()        from public, anon, authenticated;
revoke all on function private.enforce_interaction_daily_quota() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3) Políticas sociais: sem atalhos diretos pela REST API
-- -----------------------------------------------------------------------------

-- Pedidos de amizade só via RPC (que exige o código do amigo)
drop policy if exists friendships_insert_pending on public.friendships;

-- Lembretes: apenas 'gentle_nudge', sem milestone, data local ±1 dia em relação ao UTC
drop policy if exists friend_interactions_insert_friends on public.friend_interactions;
create policy friend_interactions_insert_nudge
  on public.friend_interactions
  for insert
  to authenticated
  with check (
    (select auth.uid()) = sender_id
    and kind = 'gentle_nudge'
    and milestone_id is null
    and local_date in (
      to_char((now() at time zone 'utc')::date - 1, 'YYYY-MM-DD'),
      to_char((now() at time zone 'utc')::date,     'YYYY-MM-DD'),
      to_char((now() at time zone 'utc')::date + 1, 'YYYY-MM-DD')
    )
    and public.are_accepted_friends((select auth.uid()), recipient_id)
  );

-- Destinatário só pode alterar read_at (não kind, sender, datas etc.)
revoke update on public.friend_interactions from authenticated;
grant update (read_at) on public.friend_interactions to authenticated;

-- Privilégios que a API nunca usa
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4) are_accepted_friends: deixa de ser oráculo sobre terceiros
-- -----------------------------------------------------------------------------

create or replace function public.are_accepted_friends(p_user_a uuid, p_user_b uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select (select auth.uid()) in (p_user_a, p_user_b)
     and exists (
       select 1
       from public.friendships f
       where f.user_low_id  = least(p_user_a, p_user_b)
         and f.user_high_id = greatest(p_user_a, p_user_b)
         and f.status = 'accepted'
     );
$$;

-- -----------------------------------------------------------------------------
-- 5) reconcile_my_duo_streaks: aceita só "hoje" (±1 dia por fuso horário)
-- -----------------------------------------------------------------------------

create or replace function public.reconcile_my_duo_streaks(p_today_date text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_me uuid := auth.uid();
  v_today date;
  v_utc_today date := (now() at time zone 'utc')::date;
  v_yesterday text;
  v_rec record;
  v_new_streak integer;
  v_partner_name text;
begin
  if v_me is null or p_today_date !~ '^\d{4}-\d{2}-\d{2}$' then
    return;
  end if;

  begin
    v_today := p_today_date::date;
  exception when others then
    return;
  end;

  if v_today < v_utc_today - 1 or v_today > v_utc_today + 1 then
    return;
  end if;

  v_yesterday := to_char(v_today - 1, 'YYYY-MM-DD');

  for v_rec in
    select
      d.id,
      d.current_streak,
      d.longest_streak,
      d.last_both_completed_date,
      f.user_low_id,
      f.user_high_id,
      pl.last_completed_local_date as low_date,
      ph.last_completed_local_date as high_date,
      pl.display_name as low_name,
      ph.display_name as high_name
    from public.duo_streaks d
    join public.friendships f on f.id = d.friendship_id
    join public.user_profiles pl on pl.user_id = f.user_low_id
    join public.user_profiles ph on ph.user_id = f.user_high_id
    where d.status = 'active'
      and f.status = 'accepted'
      and (f.user_low_id = v_me or f.user_high_id = v_me)
    for update of d
  loop
    if v_rec.low_date is not null and v_rec.high_date is not null
       and v_rec.low_date >= p_today_date and v_rec.high_date >= p_today_date then
      if v_rec.last_both_completed_date is null or v_rec.last_both_completed_date < p_today_date then
        if v_rec.last_both_completed_date = v_yesterday then
          v_new_streak := v_rec.current_streak + 1;
        else
          v_new_streak := 1;
        end if;

        update public.duo_streaks
        set current_streak = v_new_streak,
            longest_streak = greatest(v_rec.longest_streak, v_new_streak),
            last_both_completed_date = p_today_date,
            updated_at = now()
        where id = v_rec.id;

        if v_new_streak in (3, 7, 14, 30, 60, 100) then
          v_partner_name := case
            when v_rec.user_low_id = v_me then coalesce(v_rec.high_name, 'seu amigo')
            else coalesce(v_rec.low_name, 'seu amigo')
          end;
          insert into public.friend_milestones (user_id, milestone_key, milestone_type, payload)
          values (
            v_me,
            'duo:' || v_rec.id::text || ':' || v_new_streak::text,
            'duo_milestone',
            jsonb_build_object('days', v_new_streak, 'partner_name', v_partner_name)
          )
          on conflict (user_id, milestone_key) do nothing;
        end if;
      end if;
    elsif v_rec.last_both_completed_date is not null
          and v_rec.last_both_completed_date < v_yesterday
          and v_rec.current_streak > 0 then
      update public.duo_streaks
      set current_streak = 0, updated_at = now()
      where id = v_rec.id;
    end if;
  end loop;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 6) Rate limit nas RPCs que consultam códigos de amigo (anti-enumeração)
-- -----------------------------------------------------------------------------

create table if not exists private.rate_limits (
  user_id      uuid        not null references auth.users (id) on delete cascade,
  bucket       text        not null,
  window_start timestamptz not null default now(),
  hits         integer     not null default 0,
  primary key (user_id, bucket)
);
alter table private.rate_limits enable row level security;
revoke all on private.rate_limits from public, anon, authenticated;

create or replace function private.consume_rate_limit(
  p_bucket text,
  p_max    integer,
  p_window interval
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_hits integer;
begin
  if v_me is null then
    return false;
  end if;

  insert into private.rate_limits as rl (user_id, bucket, window_start, hits)
  values (v_me, p_bucket, now(), 1)
  on conflict (user_id, bucket) do update
    set hits = case when rl.window_start < now() - p_window then 1 else rl.hits + 1 end,
        window_start = case when rl.window_start < now() - p_window then now() else rl.window_start end
  returning hits into v_hits;

  return v_hits <= p_max;
end;
$$;
revoke all on function private.consume_rate_limit(text, integer, interval) from public, anon, authenticated;

-- Move as implementações originais para o schema privado (não exposto pelo PostgREST)
alter function public.lookup_user_by_friend_code(text)  set schema private;
alter function public.send_friend_request_by_code(text) set schema private;
alter function public.add_friend_from_invite_link(text) set schema private;
revoke all on function private.lookup_user_by_friend_code(text)  from public, anon, authenticated;
revoke all on function private.send_friend_request_by_code(text) from public, anon, authenticated;
revoke all on function private.add_friend_from_invite_link(text) from public, anon, authenticated;

-- Wrappers públicos com a mesma assinatura usada pelo app (30 tentativas/hora, compartilhadas)
create function public.lookup_user_by_friend_code(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not private.consume_rate_limit('friend_code', 30, interval '1 hour') then
    return jsonb_build_object('found', false, 'reason', 'rate_limited');
  end if;
  return private.lookup_user_by_friend_code(p_code);
end;
$$;

create function public.send_friend_request_by_code(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not private.consume_rate_limit('friend_code', 30, interval '1 hour') then
    return jsonb_build_object(
      'ok', false,
      'reason', 'rate_limited',
      'error', 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.'
    );
  end if;
  return private.send_friend_request_by_code(p_code);
end;
$$;

create function public.add_friend_from_invite_link(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not private.consume_rate_limit('friend_code', 30, interval '1 hour') then
    return jsonb_build_object(
      'ok', false,
      'reason', 'rate_limited',
      'error', 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.'
    );
  end if;
  return private.add_friend_from_invite_link(p_code);
end;
$$;

revoke all on function public.lookup_user_by_friend_code(text)  from public, anon;
revoke all on function public.send_friend_request_by_code(text) from public, anon;
revoke all on function public.add_friend_from_invite_link(text) from public, anon;
grant execute on function public.lookup_user_by_friend_code(text)  to authenticated;
grant execute on function public.send_friend_request_by_code(text) to authenticated;
grant execute on function public.add_friend_from_invite_link(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 7) Storage: um único arquivo por usuário e sem listagem do bucket
-- -----------------------------------------------------------------------------

drop policy if exists avatars_select_authenticated on storage.objects;
drop policy if exists avatars_insert_own_folder    on storage.objects;
drop policy if exists avatars_update_own_folder    on storage.objects;
drop policy if exists avatars_delete_own_folder    on storage.objects;

-- SELECT só do próprio arquivo (necessário para upsert). A URL pública continua funcionando.
create policy avatars_select_own_file on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');

create policy avatars_insert_own_file on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');

create policy avatars_update_own_file on storage.objects
  for update to authenticated
  using      (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg')
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');

create policy avatars_delete_own_file on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
