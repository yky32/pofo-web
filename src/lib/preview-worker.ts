/**
 * Server preview worker — intentionally disabled for MVP go-live.
 *
 * Uploads already create thumbs/previews in the browser
 * (`makeClientThumbnail` / `makeClientPreview` in photo-upload).
 * Gallery display signs those keys or falls back to the original JPEG.
 *
 * Sharp (native linux binary) was crashing Vercel server actions; we do
 * not need it until server-side RAW → JPEG or bulk re-encode.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type PreviewWorkerResult = {
  processed: number;
  failed: number;
  skipped: number;
  errors: string[];
};

/**
 * No-op for go-live. Client derivatives cover the contact sheet.
 */
export async function processPendingPreviews(
  _supabase: SupabaseClient,
  _opts: {
    projectId?: string;
    ownerId?: string;
    limit?: number;
  } = {}
): Promise<PreviewWorkerResult> {
  return {
    processed: 0,
    failed: 0,
    skipped: 0,
    errors: [
      "Server previews off for go-live — thumbs are built in the browser on upload.",
    ],
  };
}
