"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppUrl, isSupabaseConfigured } from "@/lib/env";
import { clientGalleryPublicUrl } from "@/lib/host";
import {
  clientShareEmailContent,
  isResendConfigured,
  photographerGalleryOpenedEmail,
  photographerProofingCompleteEmail,
  photographerSelectionsChangedEmail,
  sendEmail,
} from "@/lib/mail";
import { signReadUrls, withDisplayUrls } from "@/lib/storage";
import { createShareToken } from "@/lib/tokens";
import {
  hashSharePassword,
  hasShareUnlock,
  setShareUnlockCookie,
  verifySharePassword,
} from "@/lib/share-password";
import type { ClientGalleryPayload, ShareLink } from "@/types/database";

export type ShareActionState = {
  error?: string;
  success?: string;
  token?: string;
  /**
   * One-time client reveal after create (Supabase-secret style).
   * Never persisted — only the hash is stored.
   */
  plain_password?: string;
};

/** Safe for photographer UI — never expose password_hash to the browser. */
export type ShareLinkPublic = Omit<ShareLink, "password_hash"> & {
  password_protected: boolean;
};

export async function listShareLinks(
  projectId: string
): Promise<ShareLinkPublic[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!project) return [];

  const { data, error } = await supabase
    .from("share_links")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("listShareLinks", error.message);
    return [];
  }

  return (data ?? []).map((row) => {
    const { password_hash, ...rest } = row as ShareLink;
    return {
      ...rest,
      password_protected: Boolean(password_hash),
    } as ShareLinkPublic;
  });
}

export async function createShareLink(
  _prev: ShareActionState,
  formData: FormData
): Promise<ShareActionState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured." };
  }

  const projectId = String(formData.get("project_id") ?? "").trim();
  if (!projectId) return { error: "Missing project." };

  const passwordOn = String(formData.get("password_on") ?? "") === "1";
  const password = passwordOn
    ? String(formData.get("password") ?? "").trim()
    : "";

  if (passwordOn) {
    if (password.length < 4) {
      return { error: "Password must be at least 4 characters." };
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be logged in." };

  const { data: project } = await supabase
    .from("projects")
    .select("id, status, owner_id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) return { error: "Project not found." };

  const expiresDaysRaw = String(formData.get("expires_days") ?? "").trim();
  let expires_at: string | null = null;
  if (expiresDaysRaw && expiresDaysRaw !== "0") {
    const days = Math.min(365, Math.max(1, Number(expiresDaysRaw) || 30));
    expires_at = new Date(
      Date.now() + days * 24 * 60 * 60 * 1000
    ).toISOString();
  }

  // URL token stays random & unguessable. Password is stored only as one-way hash.
  const token = createShareToken();
  const password_hash = password ? hashSharePassword(password) : null;

  // P3: original / RAW download window for clients
  const originalsOn =
    String(formData.get("originals_on") ?? "") === "1";
  const originalDaysRaw = String(
    formData.get("original_days") ?? ""
  ).trim();
  let original_expires_at: string | null = null;
  if (originalsOn) {
    const days = Math.min(
      90,
      Math.max(1, Number(originalDaysRaw) || 14)
    );
    original_expires_at = new Date(
      Date.now() + days * 24 * 60 * 60 * 1000
    ).toISOString();
  }

  const shareMessageRaw = String(formData.get("share_message") ?? "").trim();
  const share_message =
    shareMessageRaw.length > 0
      ? shareMessageRaw.slice(0, 1000)
      : null;

  const insertRow: Record<string, unknown> = {
    project_id: projectId,
    token,
    password_hash,
    is_active: true,
    expires_at,
  };
  // Only set if columns exist (features-p3.sql) — insert may fail otherwise with extras
  if (originalsOn) {
    insertRow.allow_original_download = true;
    insertRow.original_expires_at = original_expires_at;
  }
  if (share_message) {
    insertRow.share_message = share_message;
  }

  let { data: link, error } = await supabase
    .from("share_links")
    .insert(insertRow)
    .select("token")
    .single();

  // Fallback without optional columns if schema not migrated
  if (
    error &&
    (error.message.includes("allow_original_download") ||
      error.message.includes("original_expires_at") ||
      error.message.includes("share_message"))
  ) {
    const base: Record<string, unknown> = {
      project_id: projectId,
      token,
      password_hash,
      is_active: true,
      expires_at,
    };
    // Prefer originals without message
    if (originalsOn) {
      base.allow_original_download = true;
      base.original_expires_at = original_expires_at;
    }
    let retry = await supabase
      .from("share_links")
      .insert(base)
      .select("token")
      .single();
    if (
      retry.error &&
      (retry.error.message.includes("allow_original_download") ||
        retry.error.message.includes("original_expires_at"))
    ) {
      retry = await supabase
        .from("share_links")
        .insert({
          project_id: projectId,
          token,
          password_hash,
          is_active: true,
          expires_at,
        })
        .select("token")
        .single();
    }
    link = retry.data;
    error = retry.error;
  }

  if (error || !link) {
    return { error: error?.message ?? "Could not create share link." };
  }

  if (project.status === "draft") {
    await supabase
      .from("projects")
      .update({ status: "shared" })
      .eq("id", projectId);
  }

  revalidatePath(`/dashboard/galleries/${projectId}`);
  revalidatePath("/dashboard");
  return {
    success: password
      ? "Password-protected link created."
      : "Share link created.",
    token: link.token,
    // Echo once for UI copy — not stored in DB
    plain_password: password || undefined,
  };
}

export async function revokeShareLink(
  _prev: ShareActionState,
  formData: FormData
): Promise<ShareActionState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured." };
  }

  const linkId = String(formData.get("link_id") ?? "").trim();
  const projectId = String(formData.get("project_id") ?? "").trim();
  if (!linkId || !projectId) return { error: "Missing link." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be logged in." };

  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!project) return { error: "Project not found." };

  const { error } = await supabase
    .from("share_links")
    .update({ is_active: false })
    .eq("id", linkId)
    .eq("project_id", projectId);

  if (error) return { error: error.message };

  revalidatePath(`/dashboard/galleries/${projectId}`);
  return { success: "Link revoked." };
}

/**
 * Compensation: set a new password on an existing locked link (same URL).
 * Photographer types the password (same UX as create with toggle on).
 * Plain password returned once for copy reveal.
 */
export async function regenerateSharePassword(input: {
  projectId: string;
  linkId: string;
  /** Required — same as create-link password field */
  password: string;
}): Promise<ShareActionState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured." };
  }

  const projectId = input.projectId?.trim();
  const linkId = input.linkId?.trim();
  const plain = String(input.password ?? "").trim();
  if (!projectId || !linkId) return { error: "Missing link." };
  if (plain.length < 4) {
    return { error: "Password must be at least 4 characters." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be logged in." };

  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!project) return { error: "Project not found." };

  const { data: link, error: fetchErr } = await supabase
    .from("share_links")
    .select("id, token, is_active, password_hash")
    .eq("id", linkId)
    .eq("project_id", projectId)
    .maybeSingle();

  if (fetchErr || !link) return { error: "Link not found." };
  if (!link.is_active) {
    return { error: "This link is revoked. Create a new link instead." };
  }
  if (!link.password_hash) {
    return { error: "This link is not password protected." };
  }

  const password_hash = hashSharePassword(plain);

  const { error } = await supabase
    .from("share_links")
    .update({ password_hash })
    .eq("id", linkId)
    .eq("project_id", projectId);

  if (error) return { error: error.message };

  revalidatePath(`/dashboard/galleries/${projectId}`);
  return {
    success: "Password updated. Copy it now — it won’t be shown again.",
    token: link.token as string,
    plain_password: plain,
  };
}

export type ShareGateInfo =
  | {
      ok: true;
      requires_password: boolean;
      unlocked: boolean;
      project_title: string | null;
      client_name: string | null;
      studio_name: string | null;
      display_name: string | null;
      avatar_url: string | null;
      /** Owner studio slug — for host binding / redirects */
      studio_slug: string | null;
    }
  | { ok: false; error: string };

function normalizeStudioSlug(slug: string | null | undefined): string | null {
  const s = slug?.trim().toLowerCase();
  return s || null;
}

/** Studio host must match gallery owner when a host slug is present. */
function assertStudioHost(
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

function originalWindowOpen(expiresAt: string | null | undefined) {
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
    const loose = data2 as ClientGalleryPayload & { error?: string };
    if (loose?.error) return { error: loose.error };
    void recordShareView(token);
    const attached = await attachDisplayUrls(loose);
    return withOriginalDownloadFlags(token, attached);
  }

  const payload = data as ClientGalleryPayload & { error?: string };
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

export type ClientSelectionResult = {
  ok?: boolean;
  error?: string;
  selected_shot_ids?: string[];
  selected_count?: number;
  selection_limit?: number;
};

export async function toggleClientSelection(
  token: string,
  shotId: string
): Promise<ClientSelectionResult> {
  if (!isSupabaseConfigured()) {
    return { error: "not_configured" };
  }
  if (!token || token.length < 8 || !shotId) {
    return { error: "invalid" };
  }

  // Token is the secret (RPC is SECURITY DEFINER). Do not re-check the
  // password unlock cookie here — viewing already required unlock; a stale
  // cookie was blocking hearts / “I’m done” after the grid loaded.

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("toggle_client_selection", {
    p_token: token,
    p_shot_id: shotId,
  });

  if (error) {
    console.error("toggleClientSelection", error.message);
    return { error: "failed" };
  }

  const result = (typeof data === "string" ? JSON.parse(data) : data) as
    | ClientSelectionResult
    | null;
  if (!result) return { error: "failed" };
  if (!result.error) {
    void maybeNotifyPhotographerSelectionsChanged(token, {
      selectedCount: result.selected_count,
      selectionLimit: result.selection_limit,
    });
  }
  return result;
}

/**
 * Replace the client proofing set with the given shot IDs (bulk select).
 * Server caps to selection_limit and drops IDs not in the project.
 * Falls back to sequential toggles if the bulk RPC is missing.
 */
export async function setClientSelections(
  token: string,
  shotIds: string[]
): Promise<ClientSelectionResult> {
  if (!isSupabaseConfigured()) {
    return { error: "not_configured" };
  }
  if (!token || token.length < 8) {
    return { error: "invalid" };
  }

  // Same as toggle: token authorizes; skip password cookie re-check.

  const unique = [...new Set(shotIds.filter(Boolean))];
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("set_client_selections", {
    p_token: token,
    p_shot_ids: unique,
  });

  if (error) {
    // Older DB without bulk RPC — sequential toggle fallback is slow; surface setup hint
    if (
      error.message.includes("function") ||
      error.code === "PGRST202"
    ) {
      return {
        error: "schema_missing",
      };
    }
    console.error("setClientSelections", error.message);
    return { error: "failed" };
  }

  const result = (typeof data === "string" ? JSON.parse(data) : data) as
    | ClientSelectionResult
    | null;
  if (!result) return { error: "failed" };
  if (!result.error) {
    void maybeNotifyPhotographerSelectionsChanged(token, {
      selectedCount: result.selected_count,
      selectionLimit: result.selection_limit,
    });
  }
  return result;
}

/**
 * Increment share_link view_count (best-effort). Call once per successful open.
 * Also may email photographer (max 1/day/link) when Resend is configured.
 */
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
export async function emailClientShare(input: {
  projectId: string;
  linkId: string;
  to: string;
  /** Optional one-time password to include (only if photographer still has it) */
  password?: string | null;
  /** Override share_message on the link for this send */
  message?: string | null;
}): Promise<{
  ok?: boolean;
  error?: string;
  /** When Resend is not set — open this in the browser */
  mailto?: string;
  sent_via?: "resend" | "mailto";
}> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured." };
  }

  const projectId = input.projectId?.trim();
  const linkId = input.linkId?.trim();
  const to = input.to?.trim().toLowerCase();
  if (!projectId || !linkId) return { error: "Missing link." };
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { error: "Enter a valid email address." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be logged in." };

  const { data: project } = await supabase
    .from("projects")
    .select("id, title, client_name, owner_id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!project) return { error: "Project not found." };

  const { data: link } = await supabase
    .from("share_links")
    .select(
      "id, token, is_active, expires_at, password_hash, share_message"
    )
    .eq("id", linkId)
    .eq("project_id", projectId)
    .maybeSingle();

  if (!link || !link.is_active) return { error: "Link not found or revoked." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("slug, studio_name, display_name")
    .eq("id", user.id)
    .maybeSingle();

  const studioName =
    profile?.studio_name || profile?.display_name || "Your photographer";
  // Client delivery lives on the studio host, not the app host
  const galleryUrl = clientGalleryPublicUrl(
    link.token as string,
    (profile as { slug?: string | null } | null)?.slug,
    getAppUrl()
  );
  const expiresLabel = link.expires_at
    ? new Date(link.expires_at as string).toLocaleDateString()
    : null;

  // Only include password if photographer explicitly passes it (one-time reveal flow)
  const password =
    input.password?.trim() && link.password_hash
      ? input.password.trim()
      : null;

  const customMessage =
    input.message?.trim() ||
    ((link as { share_message?: string | null }).share_message ?? null);

  const content = clientShareEmailContent({
    studioName,
    projectTitle: project.title as string,
    galleryUrl,
    password,
    expiresLabel,
    customMessage,
  });

  if (isResendConfigured()) {
    const sent = await sendEmail({
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
    if (!sent.ok) {
      return {
        error:
          sent.error === "email_not_configured"
            ? "Email is not configured."
            : "Could not send email. Try again or use your mail app.",
      };
    }

    await supabase
      .from("share_links")
      .update({
        last_email_to: to,
        last_email_at: new Date().toISOString(),
      })
      .eq("id", linkId)
      .eq("project_id", projectId);

    revalidatePath(`/dashboard/galleries/${projectId}`);
    return { ok: true, sent_via: "resend" };
  }

  const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(content.subject)}&body=${encodeURIComponent(content.text)}`;

  // Still track intent when falling back to mailto
  await supabase
    .from("share_links")
    .update({
      last_email_to: to,
      last_email_at: new Date().toISOString(),
    })
    .eq("id", linkId)
    .eq("project_id", projectId);

  revalidatePath(`/dashboard/galleries/${projectId}`);
  return { ok: true, sent_via: "mailto", mailto };
}

export type ClientDownloadKind = "jpeg" | "raw" | "jpeg_and_raw";

/**
 * Short-lived signed download URLs for the client (token-gated).
 * Re-checks allow_original_download + original_expires_at + link active/expiry.
 * Never returns RAW when only preview is allowed.
 */
export async function getClientDownloadFiles(input: {
  token: string;
  shotIds: string[];
  kind?: ClientDownloadKind;
}): Promise<{ files: { filename: string; url: string }[]; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { files: [], error: "not_configured" };
  }

  const gate = await getShareGate(input.token);
  if (!gate.ok) return { files: [], error: gate.error };
  if (gate.requires_password && !gate.unlocked) {
    return { files: [], error: "password_required" };
  }

  const admin = createAdminClient();
  if (!admin) {
    return {
      files: [],
      error: "Download requires server signing. Ask your photographer to retry later.",
    };
  }

  const { data: link } = await admin
    .from("share_links")
    .select(
      "id, project_id, is_active, expires_at, allow_original_download, original_expires_at"
    )
    .eq("token", input.token)
    .maybeSingle();

  if (!link || !link.is_active) {
    return { files: [], error: "not_found" };
  }
  if (link.expires_at && new Date(link.expires_at as string) < new Date()) {
    return { files: [], error: "expired" };
  }

  const allow = Boolean(link.allow_original_download);
  const origExp = (link.original_expires_at as string | null) ?? null;
  if (!allow || !originalWindowOpen(origExp)) {
    return {
      files: [],
      error: "originals_closed",
    };
  }

  const ids = [...new Set(input.shotIds.filter(Boolean))];
  if (!ids.length) return { files: [], error: "no_selection" };

  // Only allow selected proofing shots for this link
  const { data: sels } = await admin
    .from("shot_selections")
    .select("shot_id")
    .eq("share_link_id", link.id)
    .in("shot_id", ids);

  const allowed = new Set((sels ?? []).map((s) => s.shot_id as string));
  const filteredIds = ids.filter((id) => allowed.has(id));
  if (!filteredIds.length) {
    return { files: [], error: "no_selection" };
  }

  const { data: rows, error } = await admin
    .from("shots")
    .select("id, filename, storage_key, raw_key, mime_type, kind")
    .eq("project_id", link.project_id)
    .in("id", filteredIds);

  if (error) return { files: [], error: error.message };
  if (!rows?.length) return { files: [], error: "no_files" };

  type Row = {
    id: string;
    filename: string | null;
    storage_key: string | null;
    raw_key?: string | null;
    mime_type?: string | null;
    kind?: string | null;
  };

  const shots = rows as Row[];
  const kind: ClientDownloadKind = input.kind ?? "jpeg_and_raw";
  const keys: string[] = [];

  for (const s of shots) {
    if (kind === "jpeg" || kind === "jpeg_and_raw") {
      const sk = s.storage_key?.trim();
      if (sk && s.kind !== "raw") keys.push(sk);
    }
    if (kind === "raw" || kind === "jpeg_and_raw") {
      const rk = s.raw_key?.trim();
      if (rk) keys.push(rk);
      else if (s.kind === "raw" && s.storage_key?.trim()) {
        keys.push(s.storage_key.trim());
      }
    }
  }

  const signed = await signReadUrls(admin, keys, 60 * 30);
  const files: { filename: string; url: string }[] = [];
  const used = new Set<string>();

  function push(filename: string, url: string) {
    let final = filename || "file";
    let n = 1;
    while (used.has(final.toLowerCase())) {
      const dot = final.lastIndexOf(".");
      final =
        dot > 0
          ? `${filename.slice(0, dot)}_${n}${filename.slice(dot)}`
          : `${filename}_${n}`;
      n += 1;
    }
    used.add(final.toLowerCase());
    files.push({ filename: final, url });
  }

  for (const s of shots) {
    const base =
      (s.filename || "photo").replace(/\.[^.]+$/, "") || s.id.slice(0, 8);

    if (kind === "jpeg" || kind === "jpeg_and_raw") {
      const sk = s.storage_key?.trim();
      if (sk && s.kind !== "raw" && signed.has(sk)) {
        push(s.filename || `${base}.jpg`, signed.get(sk)!);
      }
    }
    if (kind === "raw" || kind === "jpeg_and_raw") {
      const rk = s.raw_key?.trim();
      if (rk && signed.has(rk)) {
        const rawName =
          s.filename &&
          /\.(cr2|cr3|nef|arw|dng|raf|orf|rw2|pef|srw)$/i.test(s.filename)
            ? s.filename
            : `${base}${rk.match(/(\.[a-z0-9]{2,5})$/i)?.[1] ?? ".raw"}`;
        push(rawName, signed.get(rk)!);
      } else if (
        s.kind === "raw" &&
        s.storage_key?.trim() &&
        signed.has(s.storage_key.trim())
      ) {
        push(
          s.filename ||
            `${base}${s.storage_key.match(/(\.[a-z0-9]{2,5})$/i)?.[1] ?? ".raw"}`,
          signed.get(s.storage_key.trim())!
        );
      }
    }
  }

  if (!files.length) {
    return {
      files: [],
      error:
        kind === "raw"
          ? "No RAW files available for your selection."
          : "No original files available for download.",
    };
  }

  return { files };
}

/**
 * Client marks proofing complete (or auto when at limit).
 * Notifies photographer by email when Resend is configured (never blocks on mail failure).
 */
export async function submitClientProofing(input: {
  token: string;
  /** client = manual button · limit = hit selection cap */
  via?: "client" | "limit";
}): Promise<{
  ok?: boolean;
  error?: string;
  already?: boolean;
  selected_count?: number;
}> {
  if (!isSupabaseConfigured()) return { error: "not_configured" };
  if (!input.token || input.token.length < 8) {
    return { error: "invalid" };
  }

  // Token authorizes completion (viewing already password-gated on page load).

  const admin = createAdminClient();
  const db = admin ?? (await createClient());

  const { data: link } = await db
    .from("share_links")
    .select("id, project_id, is_active, expires_at")
    .eq("token", input.token)
    .maybeSingle();

  if (!link || !link.is_active) return { error: "not_found" };
  if (link.expires_at && new Date(link.expires_at as string) < new Date()) {
    return { error: "expired" };
  }

  const { data: project } = await db
    .from("projects")
    .select(
      "id, title, client_name, owner_id, selection_limit, status, proofing_completed_at"
    )
    .eq("id", link.project_id)
    .maybeSingle();

  if (!project) return { error: "not_found" };
  if (project.status === "final" || project.status === "archived") {
    return { error: "locked" };
  }

  const { count } = await db
    .from("shot_selections")
    .select("id", { count: "exact", head: true })
    .eq("share_link_id", link.id);

  const selectedCount = count ?? 0;
  if (selectedCount === 0) {
    return { error: "empty" };
  }

  if (project.proofing_completed_at) {
    return {
      ok: true,
      already: true,
      selected_count: selectedCount,
    };
  }

  const via = input.via ?? "client";
  const now = new Date().toISOString();

  const { error: upErr } = await db
    .from("projects")
    .update({
      proofing_completed_at: now,
      proofing_completed_count: selectedCount,
      proofing_completed_via: via,
      status:
        project.status === "draft" || project.status === "shared"
          ? "proofing"
          : project.status,
      updated_at: now,
    })
    .eq("id", project.id);

  if (upErr) {
    // Column missing — still OK for UX; surface soft error for photographer SQL
    if (upErr.message.includes("proofing_completed") || upErr.code === "42703") {
      return {
        error: "schema_missing",
      };
    }
    return { error: upErr.message };
  }

  // Best-effort email — never fail the client action
  void notifyPhotographerProofingComplete({
    projectId: project.id as string,
    ownerId: project.owner_id as string,
    title: project.title as string,
    clientName: (project.client_name as string | null) ?? null,
    selectedCount,
    selectionLimit: (project.selection_limit as number) ?? 40,
    via,
  });

  revalidatePath(`/dashboard/galleries/${project.id}`);
  revalidatePath("/dashboard/galleries");
  revalidatePath("/dashboard");

  return { ok: true, selected_count: selectedCount };
}

async function notifyPhotographerProofingComplete(input: {
  projectId: string;
  ownerId: string;
  title: string;
  clientName: string | null;
  selectedCount: number;
  selectionLimit: number;
  via: "client" | "limit";
}) {
  try {
    if (!isResendConfigured()) return;
    const admin = createAdminClient();
    if (!admin) return;

    const { data: profile } = await admin
      .from("profiles")
      .select("display_name, studio_name")
      .eq("id", input.ownerId)
      .maybeSingle();

    // Auth admin API for email
    const { data: userData } = await admin.auth.admin.getUserById(
      input.ownerId
    );
    const email = userData.user?.email;
    if (!email) return;

    const content = photographerProofingCompleteEmail({
      photographerName:
        profile?.display_name || profile?.studio_name || null,
      studioName: profile?.studio_name || profile?.display_name || null,
      projectTitle: input.title,
      clientName: input.clientName,
      selectedCount: input.selectedCount,
      selectionLimit: input.selectionLimit,
      via: input.via,
      dashboardUrl: `${getAppUrl()}/dashboard/galleries/${input.projectId}`,
    });

    await sendEmail({
      to: email,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
  } catch (e) {
    console.error("notifyPhotographerProofingComplete", e);
  }
}

/**
 * Email photographer when client opens gallery — max once per link per day.
 * Best-effort; never blocks gallery load.
 */
async function maybeNotifyPhotographerGalleryOpened(token: string) {
  try {
    if (!isResendConfigured()) return;
    const admin = createAdminClient();
    if (!admin) return;

    // Atomic throttle claim (features-notify-throttle.sql)
    const { data: claim, error: claimErr } = await admin.rpc(
      "claim_share_open_notify",
      { p_token: token }
    );

    let projectId: string | null = null;
    let viewCount: number | null = null;

    if (claimErr) {
      // Fallback without RPC: check timestamp + update
      if (
        !claimErr.message.includes("function") &&
        claimErr.code !== "PGRST202"
      ) {
        console.error("claim_share_open_notify", claimErr.message);
        return;
      }
      const claimed = await claimOpenNotifyFallback(admin, token);
      if (!claimed) return;
      projectId = claimed.projectId;
      viewCount = claimed.viewCount;
    } else {
      const row = claim as {
        ok?: boolean;
        skipped?: boolean;
        project_id?: string;
        view_count?: number;
      };
      if (!row?.ok || row.skipped) return;
      projectId = row.project_id ?? null;
      viewCount =
        typeof row.view_count === "number" ? row.view_count : null;
    }

    if (!projectId) return;

    const { data: project } = await admin
      .from("projects")
      .select("id, title, client_name, owner_id")
      .eq("id", projectId)
      .maybeSingle();
    if (!project) return;

    const ownerId = project.owner_id as string;
    const { data: profile } = await admin
      .from("profiles")
      .select("display_name, studio_name")
      .eq("id", ownerId)
      .maybeSingle();

    const { data: userData } = await admin.auth.admin.getUserById(ownerId);
    const email = userData.user?.email;
    if (!email) return;

    const content = photographerGalleryOpenedEmail({
      photographerName:
        profile?.display_name || profile?.studio_name || null,
      studioName: profile?.studio_name || profile?.display_name || null,
      projectTitle: project.title as string,
      clientName: (project.client_name as string | null) ?? null,
      viewCount,
      dashboardUrl: `${getAppUrl()}/dashboard/galleries/${projectId}`,
    });

    await sendEmail({
      to: email,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
  } catch (e) {
    console.error("maybeNotifyPhotographerGalleryOpened", e);
  }
}

async function claimOpenNotifyFallback(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  token: string
): Promise<{ projectId: string; viewCount: number | null } | null> {
  const { data: link } = await admin
    .from("share_links")
    .select("id, project_id, view_count, last_open_notified_at, is_active, expires_at")
    .eq("token", token)
    .maybeSingle();

  if (!link || !link.is_active) return null;
  if (link.expires_at && new Date(link.expires_at as string) < new Date()) {
    return null;
  }

  const last = link.last_open_notified_at as string | null;
  if (last) {
    const age = Date.now() - new Date(last).getTime();
    if (age < 24 * 60 * 60 * 1000) return null;
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await admin
    .from("share_links")
    .update({ last_open_notified_at: now })
    .eq("id", link.id)
    .or(
      `last_open_notified_at.is.null,last_open_notified_at.lt.${new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()}`
    )
    .select("project_id, view_count")
    .maybeSingle();

  if (error) {
    // Column missing
    if (error.message.includes("last_open_notified") || error.code === "42703") {
      return null;
    }
    // Race: try simple update only if still null
    const retry = await admin
      .from("share_links")
      .update({ last_open_notified_at: now })
      .eq("id", link.id)
      .is("last_open_notified_at", last)
      .select("project_id, view_count")
      .maybeSingle();
    if (!retry.data) return null;
    return {
      projectId: retry.data.project_id as string,
      viewCount:
        typeof retry.data.view_count === "number"
          ? (retry.data.view_count as number)
          : null,
    };
  }

  if (!updated) return null;
  return {
    projectId: updated.project_id as string,
    viewCount:
      typeof updated.view_count === "number"
        ? (updated.view_count as number)
        : null,
  };
}

/**
 * Debounced selection-changed email (~10 min between sends per link).
 * Skips when count is 0. Proof-complete uses a separate high-priority email.
 */
async function maybeNotifyPhotographerSelectionsChanged(
  token: string,
  hint?: { selectedCount?: number; selectionLimit?: number }
) {
  try {
    if (!isResendConfigured()) return;
    const admin = createAdminClient();
    if (!admin) return;

    const selectedHint = hint?.selectedCount;
    if (selectedHint === 0) return;

    const { data: claim, error: claimErr } = await admin.rpc(
      "claim_share_selection_notify",
      { p_token: token }
    );

    let projectId: string | null = null;

    if (claimErr) {
      if (
        !claimErr.message.includes("function") &&
        claimErr.code !== "PGRST202"
      ) {
        console.error("claim_share_selection_notify", claimErr.message);
        return;
      }
      const claimed = await claimSelectionNotifyFallback(admin, token);
      if (!claimed) return;
      projectId = claimed;
    } else {
      const row = claim as {
        ok?: boolean;
        skipped?: boolean;
        project_id?: string;
      };
      if (!row?.ok || row.skipped) return;
      projectId = row.project_id ?? null;
    }

    if (!projectId) return;

    const { data: project } = await admin
      .from("projects")
      .select(
        "id, title, client_name, owner_id, selection_limit, proofing_completed_at"
      )
      .eq("id", projectId)
      .maybeSingle();
    if (!project) return;

    // If proofing just completed, the complete email is enough
    if (project.proofing_completed_at) {
      const completedAt = new Date(
        project.proofing_completed_at as string
      ).getTime();
      if (Date.now() - completedAt < 2 * 60 * 1000) return;
    }

    const { data: link } = await admin
      .from("share_links")
      .select("id")
      .eq("token", token)
      .maybeSingle();

    let selectedCount = selectedHint ?? 0;
    if (link?.id) {
      const { count } = await admin
        .from("shot_selections")
        .select("id", { count: "exact", head: true })
        .eq("share_link_id", link.id);
      selectedCount = count ?? selectedCount;
    }
    if (selectedCount <= 0) return;

    const ownerId = project.owner_id as string;
    const { data: profile } = await admin
      .from("profiles")
      .select("display_name, studio_name")
      .eq("id", ownerId)
      .maybeSingle();

    const { data: userData } = await admin.auth.admin.getUserById(ownerId);
    const email = userData.user?.email;
    if (!email) return;

    const content = photographerSelectionsChangedEmail({
      photographerName:
        profile?.display_name || profile?.studio_name || null,
      studioName: profile?.studio_name || profile?.display_name || null,
      projectTitle: project.title as string,
      clientName: (project.client_name as string | null) ?? null,
      selectedCount,
      selectionLimit: (project.selection_limit as number) ?? 40,
      dashboardUrl: `${getAppUrl()}/dashboard/galleries/${projectId}`,
    });

    await sendEmail({
      to: email,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
  } catch (e) {
    console.error("maybeNotifyPhotographerSelectionsChanged", e);
  }
}

async function claimSelectionNotifyFallback(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  token: string
): Promise<string | null> {
  const { data: link } = await admin
    .from("share_links")
    .select(
      "id, project_id, last_notified_selection_at, is_active, expires_at"
    )
    .eq("token", token)
    .maybeSingle();

  if (!link || !link.is_active) return null;
  if (link.expires_at && new Date(link.expires_at as string) < new Date()) {
    return null;
  }

  const last = link.last_notified_selection_at as string | null;
  if (last) {
    const age = Date.now() - new Date(last).getTime();
    if (age < 10 * 60 * 1000) return null;
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await admin
    .from("share_links")
    .update({ last_notified_selection_at: now })
    .eq("id", link.id)
    .select("project_id")
    .maybeSingle();

  if (error) {
    if (
      error.message.includes("last_notified_selection") ||
      error.code === "42703"
    ) {
      return null;
    }
    return null;
  }

  // Re-check race: if last was set by concurrent request within window, still send once
  if (!updated) return null;
  return updated.project_id as string;
}
