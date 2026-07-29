"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import {
  hasShareUnlock,
  setShareUnlockCookie,
  verifySharePassword,
} from "@/lib/share-password";
import { withDisplayUrls } from "@/lib/storage";
import type { ClientGalleryPayload } from "@/types/database";
import type { ShareGateInfo } from "./types";
import { maybeNotifyPhotographerGalleryOpened } from "./notifications";

export function normalizeStudioSlug(slug: string | null | undefined): string | null {
  const s = slug?.trim().toLowerCase();
  return s || null;
}

/** Studio host must match gallery owner when a host slug is present. */
export function assertStudioHost(
  ownerSlug: string | null | undefined,
  expectedSlug: string | null | undefined
): "ok" | "wrong_studio" {
  const expect = normalizeStudioSlug(expectedSlug);
  if (!expect) return "ok";
  const owner = normalizeStudioSlug(ownerSlug);
  if (!owner || owner !== expect) return "wrong_studio";
  return "ok";
}

/**
 * Two checks for `/g/{token}` on a studio host:
 * 1. Host studio exists (slug → real photographer)
 * 2. This share token belongs to that studio
 *
 * On app host (`expectedSlug` empty), only token validity applies later.
 */
export async function verifyClientGalleryStudioAccess(
  token: string,
  expectedSlug: string | null | undefined
): Promise<
  | { ok: true; studioExists: boolean; studio_slug: string | null }
  | { ok: false; error: string }
> {
  const expect = normalizeStudioSlug(expectedSlug);

  // --- Check 1: studio host must be a real studio ---
  if (expect) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_studio_by_slug", {
      p_slug: expect,
    });
    if (error) {
      console.error("verifyClientGalleryStudioAccess studio", error.message);
      return { ok: false, error: "unknown_studio" };
    }
    const studio = data as { error?: string; slug?: string } | null;
    if (!studio || studio.error || !studio.slug) {
      return { ok: false, error: "unknown_studio" };
    }
  }

  // --- Check 2: this /g/token must belong to that studio ---
  const gate = await getShareGate(token, expect);
  if (!gate.ok) return { ok: false, error: gate.error };

  return {
    ok: true,
    studioExists: Boolean(expect),
    studio_slug: gate.studio_slug,
  };
}

/** Resolve owner studio slug for a share token (service role preferred). */
async function resolveShareOwnerSlug(token: string): Promise<string | null> {
  const admin = createAdminClient();
  const db = admin ?? (await createClient());
  const { data: link } = await db
    .from("share_links")
    .select("project_id")
    .eq("token", token)
    .maybeSingle();
  if (!link?.project_id) return null;
  const { data: project } = await db
    .from("projects")
    .select("owner_id")
    .eq("id", link.project_id)
    .maybeSingle();
  if (!project?.owner_id) return null;
  const { data: profile } = await db
    .from("profiles")
    .select("slug")
    .eq("id", project.owner_id)
    .maybeSingle();
  return normalizeStudioSlug(
    (profile as { slug?: string | null } | null)?.slug
  );
}

/**
 * Lightweight gate check — no shots / no password_hash leaked.
 * Pass expectedSlug from the request host (`x-studio-slug`) so a gallery
 * cannot be opened under another photographer’s studio subdomain.
 */
export async function getShareGate(
  token: string,
  expectedSlug?: string | null
): Promise<ShareGateInfo> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "not_configured" };
  }
  if (!token || token.length < 8) {
    return { ok: false, error: "invalid_token" };
  }

  const supabase = await createClient();

  // Prefer public SECURITY DEFINER RPC (works with anon; no hash returned)
  const { data: rpcData, error: rpcErr } = await supabase.rpc(
    "get_share_gate",
    { p_token: token }
  );

  if (!rpcErr && rpcData) {
    const row = rpcData as {
      error?: string;
      requires_password?: boolean;
      project_title?: string | null;
      client_name?: string | null;
      studio_name?: string | null;
      display_name?: string | null;
      avatar_url?: string | null;
      studio_slug?: string | null;
    };
    if (row.error) return { ok: false, error: row.error };

    const studio_slug =
      normalizeStudioSlug(row.studio_slug) ??
      (await resolveShareOwnerSlug(token));

    if (assertStudioHost(studio_slug, expectedSlug) === "wrong_studio") {
      return { ok: false, error: "wrong_studio" };
    }

    const requires = Boolean(row.requires_password);
    let unlocked = true;
    if (requires) {
      // Need current password_hash so regen invalidates old unlock cookies
      const admin = createAdminClient();
      const { data: secret } = admin
        ? await admin
            .from("share_links")
            .select("password_hash")
            .eq("token", token)
            .maybeSingle()
        : { data: null };
      unlocked = await hasShareUnlock(token, secret?.password_hash ?? null);
    }
    return {
      ok: true,
      requires_password: requires,
      unlocked,
      project_title: row.project_title ?? null,
      client_name: row.client_name ?? null,
      studio_name: row.studio_name ?? null,
      display_name: row.display_name ?? null,
      avatar_url: row.avatar_url ?? null,
      studio_slug,
    };
  }

  // Fallback: admin / session reads (older DBs without get_share_gate)
  const admin = createAdminClient();
  const db = admin ?? supabase;

  const { data: link, error } = await db
    .from("share_links")
    .select("id, token, password_hash, is_active, expires_at, project_id")
    .eq("token", token)
    .maybeSingle();

  if (error || !link) return { ok: false, error: "not_found" };
  if (!link.is_active) return { ok: false, error: "revoked" };
  if (link.expires_at && new Date(link.expires_at as string) < new Date()) {
    return { ok: false, error: "expired" };
  }

  const { data: project } = await db
    .from("projects")
    .select("title, client_name, owner_id")
    .eq("id", link.project_id)
    .maybeSingle();

  let studio_name: string | null = null;
  let display_name: string | null = null;
  let avatar_url: string | null = null;
  let studio_slug: string | null = null;
  if (project?.owner_id) {
    const { data: profile } = await db
      .from("profiles")
      .select("slug, studio_name, display_name, avatar_url")
      .eq("id", project.owner_id)
      .maybeSingle();
    studio_name = profile?.studio_name || profile?.display_name || null;
    display_name = profile?.display_name ?? null;
    avatar_url = profile?.avatar_url ?? null;
    studio_slug = normalizeStudioSlug(profile?.slug);
  }

  if (assertStudioHost(studio_slug, expectedSlug) === "wrong_studio") {
    return { ok: false, error: "wrong_studio" };
  }

  const requires = Boolean(link.password_hash);
  const unlocked = requires
    ? await hasShareUnlock(token, link.password_hash)
    : true;
  return {
    ok: true,
    requires_password: requires,
    unlocked,
    project_title: project?.title ?? null,
    client_name: project?.client_name ?? null,
    studio_name,
    display_name,
    avatar_url,
    studio_slug,
  };
}

/** Client submits password → set unlock cookie. */
export async function unlockShareLink(
  token: string,
  password: string
): Promise<{ ok?: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { error: "Gallery is not available." };
  }
  if (!token || !password.trim()) {
    return { error: "Enter the password." };
  }

  const admin = createAdminClient();
  if (!admin) {
    return {
      error:
        "This gallery can’t unlock right now. Please try again later.",
    };
  }

  const { data: link, error } = await admin
    .from("share_links")
    .select("password_hash, is_active, expires_at")
    .eq("token", token)
    .maybeSingle();

  if (error || !link) return { error: "Link not found." };
  if (!link.is_active) return { error: "This link was revoked." };
  if (link.expires_at && new Date(link.expires_at) < new Date()) {
    return { error: "This link has expired." };
  }
  if (!link.password_hash) {
    // No password — treat as open
    await setShareUnlockCookie(token, null);
    return { ok: true };
  }

  if (!verifySharePassword(password, link.password_hash)) {
    return { error: "Incorrect password. Try again." };
  }

  await setShareUnlockCookie(token, link.password_hash);
  return { ok: true };
}

async function loadGalleryWithAdmin(
  token: string
): Promise<ClientGalleryPayload | { error: string }> {
  const admin = createAdminClient();
  if (!admin) return { error: "failed" };

  const { data: link } = await admin
    .from("share_links")
    .select("*")
    .eq("token", token)
    .maybeSingle();

  if (!link) return { error: "not_found" };
  if (!link.is_active) return { error: "revoked" };
  if (link.expires_at && new Date(link.expires_at) < new Date()) {
    return { error: "expired" };
  }

  const { data: project } = await admin
    .from("projects")
    .select("*")
    .eq("id", link.project_id)
    .maybeSingle();
  if (!project) return { error: "not_found" };

  const { data: profile } = await admin
    .from("profiles")
    .select("slug, studio_name, display_name, avatar_url")
    .eq("id", project.owner_id)
    .maybeSingle();

  const limit = project.selection_limit ?? 40;

  const { data: containers } = await admin
    .from("containers")
    .select("id")
    .eq("project_id", project.id)
    .eq("is_client_visible_default", true);

  const visibleContainerIds = new Set(
    (containers ?? []).map((c) => c.id as string)
  );

  const { data: shotsRaw } = await admin
    .from("shots")
    .select(
      "id, storage_key, preview_url, preview_key, thumbnail_key, mime_type, kind, processing_status, filename, sort_order, width, height, created_at, container_id"
    )
    .eq("project_id", project.id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  type ShotRow = {
    id: string;
    storage_key: string | null;
    preview_url: string | null;
    preview_key?: string | null;
    thumbnail_key?: string | null;
    mime_type?: string | null;
    kind?: string | null;
    processing_status?: string | null;
    filename: string | null;
    sort_order: number;
    width: number | null;
    height: number | null;
    container_id: string;
  };

  // Include RAW-only / pending — client shows placeholder when no display_url
  const visible = ((shotsRaw ?? []) as ShotRow[]).filter(
    (s) =>
      visibleContainerIds.has(s.container_id) &&
      (s.preview_url ||
        s.storage_key ||
        s.preview_key ||
        s.thumbnail_key)
  );

  const withUrls = await withDisplayUrls(admin, visible);

  const { data: sels } = await admin
    .from("shot_selections")
    .select("shot_id")
    .eq("share_link_id", link.id);

  const allowOriginal = Boolean(
    (link as { allow_original_download?: boolean }).allow_original_download
  );
  const originalExpires =
    ((link as { original_expires_at?: string | null }).original_expires_at as
      | string
      | null) ?? null;

  return {
    token: link.token,
    share_link_id: link.id,
    project: {
      id: project.id,
      title: project.title,
      client_name: project.client_name,
      description: project.description,
      status: project.status,
      selection_limit: limit,
      proofing_completed_at:
        (project.proofing_completed_at as string | null) ?? null,
    },
    studio: {
      slug: profile?.slug ?? null,
      studio_name: profile?.studio_name ?? null,
      display_name: profile?.display_name ?? null,
      avatar_url: profile?.avatar_url ?? null,
    },
    shots: withUrls.map((s) => ({
      id: s.id,
      storage_key: s.storage_key ?? null,
      preview_url: s.preview_url ?? null,
      preview_key: s.preview_key ?? null,
      thumbnail_key: s.thumbnail_key ?? null,
      mime_type: s.mime_type ?? null,
      kind: s.kind ?? null,
      processing_status: s.processing_status ?? null,
      display_url: s.display_url,
      thumb_url: s.thumb_url ?? null,
      filename: s.filename ?? null,
      sort_order: s.sort_order,
      width: s.width ?? null,
      height: s.height ?? null,
    })),
    selected_shot_ids: (sels ?? []).map((s) => s.shot_id as string),
    allow_original_download: allowOriginal && originalWindowOpen(originalExpires),
    original_expires_at: originalExpires,
  };
}

export function originalWindowOpen(expiresAt: string | null | undefined) {
  if (!expiresAt) return true;
  return new Date(expiresAt) > new Date();
}

async function withOriginalDownloadFlags(
  token: string,
  payload: ClientGalleryPayload
): Promise<ClientGalleryPayload> {
  try {
    const admin = createAdminClient();
    const db = admin ?? (await createClient());
    const { data: link } = await db
      .from("share_links")
      .select("allow_original_download, original_expires_at")
      .eq("token", token)
      .maybeSingle();

    const allow = Boolean(link?.allow_original_download);
    const exp = (link?.original_expires_at as string | null) ?? null;
    return {
      ...payload,
      allow_original_download: allow && originalWindowOpen(exp),
      original_expires_at: exp,
    };
  } catch {
    return payload;
  }
}

/** Public client gallery — password links require unlock cookie first. */
export async function getClientGalleryByToken(
  token: string,
  expectedSlug?: string | null
): Promise<ClientGalleryPayload | { error: string }> {
  if (!isSupabaseConfigured()) {
    return { error: "not_configured" };
  }

  // Gate enforces host↔owner binding early (no metadata leak on wrong studio)
  const gate = await getShareGate(token, expectedSlug);
  if (!gate.ok) return { error: gate.error };
  if (gate.requires_password && !gate.unlocked) {
    return { error: "password_required" };
  }

  // Password-protected: only serve via service role after cookie unlock
  // (anon RPC intentionally rejects passworded links — see schema).
  if (gate.requires_password) {
    const payload = await loadGalleryWithAdmin(token);
    if ("error" in payload) return payload;
    if (
      assertStudioHost(payload.studio?.slug, expectedSlug) === "wrong_studio"
    ) {
      return { error: "wrong_studio" };
    }
    void recordShareView(token);
    return payload;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_client_gallery", {
    p_token: token,
    p_expected_slug: expectedSlug ?? null,
  });

  if (error) {
    console.error("getClientGalleryByToken", error.message);
    if (error.message.includes("function") || error.code === "PGRST202") {
      return { error: "schema_missing" };
    }
    // Fallback single-arg RPC ONLY when no studio host is binding the request.
    // Never drop expected_slug — that would allow cross-studio access.
    if (normalizeStudioSlug(expectedSlug)) {
      return { error: "failed" };
    }
    const { data: data2, error: e2 } = await supabase.rpc("get_client_gallery", {
      p_token: token,
    });
    if (e2 || !data2) return { error: "failed" };
    const loose = data2 as unknown as ClientGalleryPayload & { error?: string };
    if (loose?.error) return { error: loose.error };
    void recordShareView(token);
    const attached = await attachDisplayUrls(loose);
    return withOriginalDownloadFlags(token, attached);
  }

  const payload = data as unknown as ClientGalleryPayload & { error?: string };
  if (payload?.error) {
    if (payload.error === "password_required") {
      return { error: "password_required" };
    }
    return { error: payload.error };
  }

  // Defense in depth (RPC + app-layer)
  if (assertStudioHost(payload.studio?.slug, expectedSlug) === "wrong_studio") {
    return { error: "wrong_studio" };
  }

  void recordShareView(token);
  const attached = await attachDisplayUrls(payload);
  return withOriginalDownloadFlags(token, attached);
}

async function attachDisplayUrls(
  payload: ClientGalleryPayload
): Promise<ClientGalleryPayload> {
  const supabase = await createClient();
  const signer = createAdminClient() ?? supabase;
  const shots = await withDisplayUrls(signer, payload.shots ?? []);
  // Enrich project with proofing complete if RPC omitted it
  let project = payload.project;
  try {
    const admin = createAdminClient();
    if (admin && project?.id) {
      const { data: p } = await admin
        .from("projects")
        .select("proofing_completed_at")
        .eq("id", project.id)
        .maybeSingle();
      if (p) {
        project = {
          ...project,
          proofing_completed_at:
            (p.proofing_completed_at as string | null) ?? null,
        };
      }
    }
  } catch {
    /* optional column */
  }
  return {
    ...payload,
    project,
    studio: payload.studio
      ? {
          ...payload.studio,
          avatar_url: payload.studio.avatar_url ?? null,
        }
      : payload.studio,
    shots: shots.map((s) => ({
      id: s.id,
      storage_key: s.storage_key ?? null,
      preview_url: s.preview_url ?? null,
      preview_key: s.preview_key ?? null,
      thumbnail_key: s.thumbnail_key ?? null,
      mime_type: s.mime_type ?? null,
      kind: s.kind ?? null,
      processing_status: s.processing_status ?? null,
      display_url: s.display_url,
      thumb_url: s.thumb_url ?? null,
      filename: s.filename ?? null,
      sort_order: s.sort_order,
      width: s.width ?? null,
      height: s.height ?? null,
    })),
  };
}


export async function recordShareView(token: string): Promise<void> {
  if (!isSupabaseConfigured() || !token || token.length < 8) return;

  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("record_share_view", {
      p_token: token,
    });
    if (error) {
      // Older DBs without the RPC — ignore
      if (
        !error.message.includes("function") &&
        error.code !== "PGRST202"
      ) {
        console.error("recordShareView", error.message);
      }
    }
  } catch (e) {
    console.error("recordShareView", e);
  }

  void maybeNotifyPhotographerGalleryOpened(token);
}

/**
 * Email the client a gallery link.
 * Uses Resend when configured; otherwise returns a mailto: URL for the browser.
 */
