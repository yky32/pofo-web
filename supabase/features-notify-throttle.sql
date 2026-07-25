-- MVP2 notifications: throttle columns for open + selection emails.
-- Idempotent. App enforces 1 open email / day / link and ~10 min selection debounce.

alter table public.share_links
  add column if not exists last_open_notified_at timestamptz;

alter table public.share_links
  add column if not exists last_notified_selection_at timestamptz;

-- Atomic claim for open-link notify (returns row only if throttle window elapsed).
create or replace function public.claim_share_open_notify(
  p_token text,
  p_cooldown interval default interval '1 day'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.share_links%rowtype;
begin
  if p_token is null or length(trim(p_token)) < 8 then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;

  update public.share_links
  set last_open_notified_at = now()
  where token = p_token
    and is_active = true
    and (expires_at is null or expires_at > now())
    and (
      last_open_notified_at is null
      or last_open_notified_at < now() - p_cooldown
    )
  returning * into v_link;

  if not found then
    return jsonb_build_object('ok', false, 'skipped', true);
  end if;

  return jsonb_build_object(
    'ok', true,
    'share_link_id', v_link.id,
    'project_id', v_link.project_id,
    'view_count', v_link.view_count
  );
end;
$$;

revoke all on function public.claim_share_open_notify(text, interval) from public;
grant execute on function public.claim_share_open_notify(text, interval) to service_role;

-- Atomic claim for selection-changed notify (~10 min quiet window).
create or replace function public.claim_share_selection_notify(
  p_token text,
  p_cooldown interval default interval '10 minutes'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.share_links%rowtype;
begin
  if p_token is null or length(trim(p_token)) < 8 then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;

  update public.share_links
  set last_notified_selection_at = now()
  where token = p_token
    and is_active = true
    and (expires_at is null or expires_at > now())
    and (
      last_notified_selection_at is null
      or last_notified_selection_at < now() - p_cooldown
    )
  returning * into v_link;

  if not found then
    return jsonb_build_object('ok', false, 'skipped', true);
  end if;

  return jsonb_build_object(
    'ok', true,
    'share_link_id', v_link.id,
    'project_id', v_link.project_id
  );
end;
$$;

revoke all on function public.claim_share_selection_notify(text, interval) from public;
grant execute on function public.claim_share_selection_notify(text, interval) to service_role;
