"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getAppUrl } from "@/lib/env";
import { clientGalleryPublicUrl } from "@/lib/host";
import {
  clientShareEmailContent,
  isResendConfigured,
  sendEmail,
} from "@/lib/mail";
import { createShareToken } from "@/lib/tokens";
import { hashSharePassword } from "@/lib/share-password";
import type { ShareLink } from "@/types/database";
import { getAccessibleProject } from "@/lib/project-access";
import {
  createShareLinkFieldsSchema,
  emailClientShareSchema,
  regenerateSharePasswordSchema,
  zodErrorMessage,
} from "@/lib/validation/actions";
import type { ShareActionState, ShareLinkPublic } from "./types";

export async function listShareLinks(
  projectId: string
): Promise<ShareLinkPublic[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const project = await getAccessibleProject(supabase, projectId, "id");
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

  const fields = createShareLinkFieldsSchema.safeParse({
    projectId: String(formData.get("project_id") ?? "").trim(),
    passwordOn: String(formData.get("password_on") ?? "") === "1",
    password: String(formData.get("password") ?? "").trim() || undefined,
    expiresDays: String(formData.get("expires_days") ?? "").trim() || undefined,
    originalsOn: String(formData.get("originals_on") ?? "") === "1",
    originalDays: String(formData.get("original_days") ?? "").trim() || undefined,
    shareMessage: String(formData.get("share_message") ?? "").trim() || undefined,
  });
  if (!fields.success) {
    return { error: zodErrorMessage(fields.error) };
  }

  const projectId = fields.data.projectId;
  const passwordOn = fields.data.passwordOn;
  const password = passwordOn ? (fields.data.password ?? "").trim() : "";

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

  const project = await getAccessibleProject<{
    id: string;
    status: string;
    owner_id: string;
  }>(supabase, projectId, "id, status, owner_id");

  if (!project) return { error: "Project not found." };

  const expiresDaysRaw = fields.data.expiresDays ?? "";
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
  const originalsOn = fields.data.originalsOn;
  const originalDaysRaw = fields.data.originalDays ?? "";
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

  const shareMessageRaw = fields.data.shareMessage ?? "";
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

  const project = await getAccessibleProject(supabase, projectId, "id");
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

  const parsed = regenerateSharePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { error: zodErrorMessage(parsed.error) };
  }
  const projectId = parsed.data.projectId;
  const linkId = parsed.data.linkId;
  const plain = parsed.data.password;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be logged in." };

  const project = await getAccessibleProject(supabase, projectId, "id");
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

  const parsed = emailClientShareSchema.safeParse({
    projectId: input.projectId,
    linkId: input.linkId,
    to: input.to?.trim().toLowerCase(),
    password: input.password,
    message: input.message,
  });
  if (!parsed.success) {
    return { error: zodErrorMessage(parsed.error) };
  }

  const projectId = parsed.data.projectId;
  const linkId = parsed.data.linkId;
  const to = parsed.data.to;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be logged in." };

  const project = await getAccessibleProject<{
    id: string;
    title: string;
    client_name: string | null;
    owner_id: string;
  }>(supabase, projectId, "id, title, client_name, owner_id");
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
    parsed.data.password?.trim() && link.password_hash
      ? parsed.data.password.trim()
      : null;

  const customMessage =
    parsed.data.message?.trim() ||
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

