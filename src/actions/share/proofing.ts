"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import {
  setClientSelectionsSchema,
  submitClientProofingSchema,
  toggleClientSelectionSchema,
} from "@/lib/validation/actions";
import type { ClientSelectionResult } from "./types";
import {
  maybeNotifyPhotographerSelectionsChanged,
  notifyPhotographerProofingComplete,
} from "./notifications";

export async function toggleClientSelection(
  token: string,
  shotId: string
): Promise<ClientSelectionResult> {
  if (!isSupabaseConfigured()) {
    return { error: "not_configured" };
  }
  const parsed = toggleClientSelectionSchema.safeParse({ token, shotId });
  if (!parsed.success) {
    return { error: "invalid" };
  }

  // Token is the secret (RPC is SECURITY DEFINER). Do not re-check the
  // password unlock cookie here — viewing already required unlock; a stale
  // cookie was blocking hearts / “I’m done” after the grid loaded.

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("toggle_client_selection", {
    p_token: parsed.data.token,
    p_shot_id: parsed.data.shotId,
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
  const parsed = setClientSelectionsSchema.safeParse({
    token,
    shotIds,
  });
  if (!parsed.success) {
    return { error: "invalid" };
  }

  // Same as toggle: token authorizes; skip password cookie re-check.

  const unique = [...new Set(parsed.data.shotIds.filter(Boolean))];
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("set_client_selections", {
    p_token: parsed.data.token,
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
  const parsed = submitClientProofingSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "invalid" };
  }

  // Token authorizes completion (viewing already password-gated on page load).

  const admin = createAdminClient();
  const db = admin ?? (await createClient());

  const { data: link } = await db
    .from("share_links")
    .select("id, project_id, is_active, expires_at")
    .eq("token", parsed.data.token)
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

  const via = parsed.data.via ?? "client";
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

