-- MVP2: client gallery + public portfolio return preview/thumb keys for signed display URLs.
-- Fixes RAW-only (and worker-preview) shots that had storage_key=RAW but preview_key set:
-- older get_client_gallery omitted preview_key → app refused to sign RAW → "Preview pending".
-- Idempotent. Run after features-raw-pipeline.sql (+ slug.sql when using studio hosts).

-- ---------------------------------------------------------------------------
-- get_client_gallery (studio-host overload)
-- ---------------------------------------------------------------------------
create or replace function public.get_client_gallery(
  p_token text,
  p_expected_slug text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.share_links%rowtype;
  v_project public.projects%rowtype;
  v_owner public.profiles%rowtype;
  v_limit int;
  v_shots jsonb;
  v_selected uuid[];
  v_expect text;
begin
  if p_token is null or length(trim(p_token)) < 8 then
    return jsonb_build_object('error', 'invalid_token');
  end if;

  select * into v_link
  from public.share_links
  where token = p_token
  limit 1;

  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  if not v_link.is_active then
    return jsonb_build_object('error', 'revoked');
  end if;

  if v_link.expires_at is not null and v_link.expires_at < now() then
    return jsonb_build_object('error', 'expired');
  end if;

  -- Password links load only via app service-role after unlock cookie
  if v_link.password_hash is not null and length(trim(v_link.password_hash)) > 0 then
    return jsonb_build_object('error', 'password_required');
  end if;

  select * into v_project from public.projects where id = v_link.project_id;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  select * into v_owner from public.profiles where id = v_project.owner_id;

  v_expect := nullif(lower(trim(coalesce(p_expected_slug, ''))), '');
  if v_expect is not null then
    if v_owner.slug is null or v_owner.slug <> v_expect then
      return jsonb_build_object('error', 'wrong_studio');
    end if;
  end if;

  v_limit := v_project.selection_limit;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'storage_key', s.storage_key,
      'preview_url', s.preview_url,
      'preview_key', s.preview_key,
      'thumbnail_key', s.thumbnail_key,
      'mime_type', s.mime_type,
      'kind', s.kind,
      'processing_status', s.processing_status,
      'filename', s.filename,
      'sort_order', s.sort_order,
      'width', s.width,
      'height', s.height
    ) order by s.sort_order, s.created_at
  ), '[]'::jsonb)
  into v_shots
  from public.shots s
  join public.containers c on c.id = s.container_id
  where s.project_id = v_project.id
    and c.is_client_visible_default = true
    and (
      s.preview_url is not null
      or s.storage_key is not null
      or s.preview_key is not null
      or s.thumbnail_key is not null
    );

  select coalesce(array_agg(ss.shot_id), array[]::uuid[])
  into v_selected
  from public.shot_selections ss
  where ss.share_link_id = v_link.id;

  return jsonb_build_object(
    'token', v_link.token,
    'share_link_id', v_link.id,
    'project', jsonb_build_object(
      'id', v_project.id,
      'title', v_project.title,
      'client_name', v_project.client_name,
      'description', v_project.description,
      'status', v_project.status,
      'selection_limit', v_limit
    ),
    'studio', jsonb_build_object(
      'slug', v_owner.slug,
      'studio_name', v_owner.studio_name,
      'display_name', v_owner.display_name,
      'avatar_url', v_owner.avatar_url
    ),
    'shots', v_shots,
    'selected_shot_ids', to_jsonb(v_selected)
  );
end;
$$;

revoke all on function public.get_client_gallery(text, text) from public;
grant execute on function public.get_client_gallery(text, text) to anon, authenticated;

-- Single-arg overload for older callers
create or replace function public.get_client_gallery(p_token text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public.get_client_gallery(p_token, null::text);
$$;

revoke all on function public.get_client_gallery(text) from public;
grant execute on function public.get_client_gallery(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- get_public_portfolio — include preview/thumb keys for web-safe display
-- ---------------------------------------------------------------------------
create or replace function public.get_public_portfolio(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_items jsonb;
begin
  if p_slug is null or length(trim(p_slug)) < 2 then
    return jsonb_build_object('error', 'invalid_slug');
  end if;

  select * into v_profile
  from public.profiles
  where slug = lower(trim(p_slug))
  limit 1;

  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', pi.id,
      'title', coalesce(nullif(pi.title, ''), s.filename, p.title),
      'caption', pi.caption,
      'shot_id', s.id,
      'storage_key', s.storage_key,
      'preview_url', s.preview_url,
      'preview_key', s.preview_key,
      'thumbnail_key', s.thumbnail_key,
      'mime_type', s.mime_type,
      'kind', s.kind,
      'filename', s.filename,
      'width', s.width,
      'height', s.height,
      'project_title', p.title,
      'sort_order', pi.sort_order,
      'created_at', pi.created_at
    )
    order by pi.sort_order asc, pi.created_at desc
  ), '[]'::jsonb)
  into v_items
  from public.portfolio_items pi
  join public.shots s on s.id = pi.shot_id
  left join public.projects p on p.id = pi.project_id
  where pi.owner_id = v_profile.id
    and pi.is_published = true;

  return jsonb_build_object(
    'ok', true,
    'studio', jsonb_build_object(
      'slug', v_profile.slug,
      'studio_name', v_profile.studio_name,
      'display_name', v_profile.display_name,
      'avatar_url', v_profile.avatar_url
    ),
    'items', v_items
  );
end;
$$;

revoke all on function public.get_public_portfolio(text) from public;
grant execute on function public.get_public_portfolio(text) to anon, authenticated;
