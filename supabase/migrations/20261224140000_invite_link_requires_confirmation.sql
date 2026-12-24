-- =============================================================================
-- BiblioLingo — Convite de amizade por link exige confirmação do dono do código
-- =============================================================================

create or replace function private.add_friend_from_invite_link(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_me uuid := auth.uid();
  v_code text := public.normalize_friend_code(p_code);
  v_target record;
  v_low uuid;
  v_high uuid;
  v_rel record;
  v_new_id uuid;
begin
  if v_me is null then
    return jsonb_build_object(
      'ok', false,
      'reason', 'not_authenticated',
      'error', 'Entre na sua conta para enviar o pedido de amizade.'
    );
  end if;

  select user_id, display_name, avatar_type, avatar_value, friend_code
  into v_target
  from public.user_profiles
  where friend_code = v_code
  limit 1;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'reason', 'not_found',
      'error', 'Convite inválido ou código não encontrado.'
    );
  end if;

  if v_target.user_id = v_me then
    return jsonb_build_object(
      'ok', false,
      'reason', 'self',
      'error', 'Este é o seu próprio link de convite.'
    );
  end if;

  v_low := least(v_me, v_target.user_id);
  v_high := greatest(v_me, v_target.user_id);

  select * into v_rel
  from public.friendships
  where user_low_id = v_low and user_high_id = v_high
  for update;

  if found then
    if v_rel.status = 'blocked' then
      return jsonb_build_object(
        'ok', false,
        'reason', 'blocked',
        'error', 'Não foi possível concluir este convite.'
      );
    elsif v_rel.status = 'accepted' then
      return jsonb_build_object(
        'ok', true,
        'status', 'already_friends',
        'friendship_id', v_rel.id,
        'friend', jsonb_build_object(
          'user_id', v_target.user_id,
          'display_name', v_target.display_name,
          'avatar_type', v_target.avatar_type,
          'avatar_value', v_target.avatar_value,
          'friend_code', v_target.friend_code
        )
      );
    elsif v_rel.requester_id = v_me then
      return jsonb_build_object(
        'ok', true,
        'status', 'already_pending',
        'friendship_id', v_rel.id,
        'friend', jsonb_build_object(
          'user_id', v_target.user_id,
          'display_name', v_target.display_name,
          'avatar_type', v_target.avatar_type,
          'avatar_value', v_target.avatar_value,
          'friend_code', v_target.friend_code
        )
      );
    else
      -- O dono do link já tinha enviado um pedido pendente para mim: aceita mutuamente
      update public.friendships
      set status = 'accepted', accepted_at = now()
      where id = v_rel.id;

      return jsonb_build_object(
        'ok', true,
        'status', 'accepted',
        'friendship_id', v_rel.id,
        'friend', jsonb_build_object(
          'user_id', v_target.user_id,
          'display_name', v_target.display_name,
          'avatar_type', v_target.avatar_type,
          'avatar_value', v_target.avatar_value,
          'friend_code', v_target.friend_code
        )
      );
    end if;
  end if;

  insert into public.friendships (user_low_id, user_high_id, requester_id, status)
  values (v_low, v_high, v_me, 'pending')
  returning id into v_new_id;

  return jsonb_build_object(
    'ok', true,
    'status', 'pending',
    'friendship_id', v_new_id,
    'friend', jsonb_build_object(
      'user_id', v_target.user_id,
      'display_name', v_target.display_name,
      'avatar_type', v_target.avatar_type,
      'avatar_value', v_target.avatar_value,
      'friend_code', v_target.friend_code
    )
  );
end;
$function$;

revoke all on function private.add_friend_from_invite_link(text) from public, anon, authenticated;
