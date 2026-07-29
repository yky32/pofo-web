"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { signReadUrls } from "@/lib/storage";
import {
  clientDownloadFilesSchema,
  zodErrorMessage,
} from "@/lib/validation/actions";
import type { ClientDownloadKind } from "./types";
import { getShareGate } from "./client-gallery";
import { originalWindowOpen } from "./studio-host";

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

  const parsed = clientDownloadFilesSchema.safeParse(input);
  if (!parsed.success) {
    return { files: [], error: zodErrorMessage(parsed.error) };
  }

  const gate = await getShareGate(parsed.data.token);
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
    .eq("token", parsed.data.token)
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

  const ids = [...new Set(parsed.data.shotIds.filter(Boolean))];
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
  const kind: ClientDownloadKind = parsed.data.kind ?? "jpeg_and_raw";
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
