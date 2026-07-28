"use server";

/**
 * Server-side Sharp previews disabled for MVP go-live.
 * Client creates thumbnail_key / preview_key during upload.
 */
export async function processProjectPreviews(_input: {
  projectId: string;
  limit?: number;
}): Promise<{
  ok?: boolean;
  error?: string;
  processed?: number;
  failed?: number;
  skipped?: number;
}> {
  return {
    ok: true,
    processed: 0,
    failed: 0,
    skipped: 0,
    error:
      "Server previews off for go-live. Upload builds thumbs in the browser.",
  };
}
