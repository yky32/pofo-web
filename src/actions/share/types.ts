import type { ShareLink } from "@/types/database";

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

export type ClientSelectionResult = {
  ok?: boolean;
  error?: string;
  selected_shot_ids?: string[];
  selected_count?: number;
  selection_limit?: number;
};

export type ClientDownloadKind = "jpeg" | "raw" | "jpeg_and_raw";
