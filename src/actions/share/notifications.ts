"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/env";
import {
  isResendConfigured,
  photographerGalleryOpenedEmail,
  photographerProofingCompleteEmail,
  photographerSelectionsChangedEmail,
  sendEmail,
} from "@/lib/mail";

export async function notifyPhotographerProofingComplete(input: {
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
export async function maybeNotifyPhotographerGalleryOpened(token: string) {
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
    // Race: try simple update only if still null / same timestamp
    const retryQ = admin
      .from("share_links")
      .update({ last_open_notified_at: now })
      .eq("id", link.id);
    const retry = await (last == null
      ? retryQ.is("last_open_notified_at", null)
      : retryQ.eq("last_open_notified_at", last)
    )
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
export async function maybeNotifyPhotographerSelectionsChanged(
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
