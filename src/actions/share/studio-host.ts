export function normalizeStudioSlug(
  slug: string | null | undefined
): string | null {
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

export function originalWindowOpen(expiresAt: string | null | undefined) {
  if (!expiresAt) return true;
  return new Date(expiresAt) > new Date();
}
