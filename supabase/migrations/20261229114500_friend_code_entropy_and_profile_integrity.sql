-- =============================================================================
-- BiblioLingo — Entropia do código de amigo (M-04) + Integridade de perfil (M-05)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Código de amigo com CSPRNG (extensions.gen_random_bytes) e 8 caracteres
--    Formato novo: BL-XXXX-XXXX (32^8 ≈ 1,1 trilhão de combinações)
--    Compatível com leitura/busca de códigos legados de 4 caracteres (BL-XXXX)
-- -----------------------------------------------------------------------------

create or replace function public.generate_friend_code()
returns text
language plpgsql
set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  raw_bytes bytea;
  code text;
  part1 text;
  part2 text;
  i integer;
  idx integer;
begin
  loop
    raw_bytes := extensions.gen_random_bytes(8);
    part1 := '';
    part2 := '';
    for i in 0..3 loop
      idx := 1 + (get_byte(raw_bytes, i) % 32);
      part1 := part1 || substr(alphabet, idx, 1);
    end loop;
    for i in 4..7 loop
      idx := 1 + (get_byte(raw_bytes, i) % 32);
      part2 := part2 || substr(alphabet, idx, 1);
    end loop;
    code := 'BL-' || part1 || '-' || part2;
    exit when not exists (
      select 1 from public.user_profiles where friend_code = code
    );
  end loop;
  return code;
end;
$$;

create or replace function public.normalize_friend_code(p_code text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_clean text;
begin
  v_clean := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  -- Novo formato: 8 chars (XXXXYYYY ou BLXXXXYYYY)
  if length(v_clean) = 8 then
    return 'BL-' || substr(v_clean, 1, 4) || '-' || substr(v_clean, 5, 4);
  elsif length(v_clean) = 10 and left(v_clean, 2) = 'BL' then
    return 'BL-' || substr(v_clean, 3, 4) || '-' || substr(v_clean, 7, 4);
  -- Legado: 4 chars (XXXX ou BLXXXX)
  elsif length(v_clean) = 4 then
    return 'BL-' || v_clean;
  elsif length(v_clean) = 6 and left(v_clean, 2) = 'BL' then
    return 'BL-' || substr(v_clean, 3, 4);
  end if;
  return upper(trim(coalesce(p_code, '')));
end;
$$;

-- RPC para o usuário rotacionar seu próprio código de amigo (máx. 3x em 24h)
create or replace function public.rotate_my_friend_code()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_new_code text;
begin
  if v_me is null then
    return jsonb_build_object('ok', false, 'error', 'Entre na sua conta para gerar um novo código.');
  end if;

  if not private.consume_rate_limit('rotate_friend_code', 3, interval '24 hours') then
    return jsonb_build_object(
      'ok', false,
      'reason', 'rate_limited',
      'error', 'Você já gerou novos códigos recentemente. Tente novamente amanhã.'
    );
  end if;

  v_new_code := public.generate_friend_code();

  update public.user_profiles
  set friend_code = v_new_code,
      updated_at = now()
  where user_id = v_me;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'error', 'Sincronize seu perfil antes de gerar um novo código.'
    );
  end if;

  return jsonb_build_object('ok', true, 'friend_code', v_new_code);
end;
$$;

revoke all on function public.rotate_my_friend_code() from public, anon;
grant execute on function public.rotate_my_friend_code() to authenticated;

-- -----------------------------------------------------------------------------
-- 2) Constraints de integridade em public.user_profiles (M-05)
-- -----------------------------------------------------------------------------

alter table public.user_profiles
  drop constraint if exists user_profiles_streak_freezes_check,
  add constraint user_profiles_streak_freezes_check check (streak_freezes >= 0 and streak_freezes <= 2),
  add constraint user_profiles_weekly_days_max check (weekly_days_count <= 7),
  add constraint user_profiles_streak_consistency check (current_streak <= longest_streak);

-- -----------------------------------------------------------------------------
-- 3) reconcile_my_duo_streaks: exige conclusão real em lesson_completions (M-05)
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
      ph.display_name as high_name,
      exists (
        select 1
        from public.lesson_completions lc
        where lc.user_id = f.user_low_id
          and lc.completed_local_date >= p_today_date
      ) as low_has_completion,
      exists (
        select 1
        from public.lesson_completions lc
        where lc.user_id = f.user_high_id
          and lc.completed_local_date >= p_today_date
      ) as high_has_completion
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
       and v_rec.low_date >= p_today_date and v_rec.high_date >= p_today_date
       and v_rec.low_has_completion and v_rec.high_has_completion then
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
