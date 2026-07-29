/**
 * Supabase `Database` schema for typed clients.
 * Keep in sync with `supabase/*.sql`. Prefer regenerating via `bun run db:types`
 * when the Supabase CLI is linked; merge Row shapes into this file.
 *
 * Insert/Update are intentionally loose (`Record<string, unknown>`) so gradual
 * schema migrations and Record-based patches keep compiling. Row types stay strict.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProjectStatus =
  | "draft"
  | "shared"
  | "proofing"
  | "final"
  | "archived";

export type ShotKind = "preview" | "jpeg" | "raw" | "paired" | "final";
export type ProcessingStatus = "pending" | "ready" | "failed";
export type ProjectOwnerType = "user" | "team";
export type TeamMemberRole = "owner" | "admin" | "member";
export type TeamMemberStatus = "active" | "invited";
export type PlanId = "free" | "solo" | "pro";
export type BillingInterval = "monthly" | "annual";
export type ProofingCompletedVia = "client" | "limit";

type Table<Row> = {
  Row: Row;
  Insert: Record<string, unknown>;
  Update: Record<string, unknown>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<{
        id: string;
        display_name: string | null;
        studio_name: string | null;
        slug: string | null;
        avatar_url: string | null;
        providers: string[] | null;
        plan: PlanId | null;
        billing_interval: BillingInterval | null;
        custom_project_tags: string[] | null;
        portfolio_page: Json | null;
        stripe_customer_id: string | null;
        stripe_subscription_id: string | null;
        stripe_price_id: string | null;
        created_at: string;
        updated_at: string;
      }>;
      teams: Table<{
        id: string;
        name: string;
        slug: string;
        logo_url: string | null;
        created_by: string;
        created_at: string;
        updated_at: string;
      }>;
      team_members: Table<{
        id: string;
        team_id: string;
        user_id: string;
        role: TeamMemberRole;
        status: TeamMemberStatus;
        created_at: string;
      }>;
      projects: Table<{
        id: string;
        owner_id: string;
        owner_type: ProjectOwnerType | null;
        title: string;
        client_name: string | null;
        description: string | null;
        event_date: string | null;
        location: string | null;
        tags: string[] | null;
        status: ProjectStatus;
        selection_limit: number;
        proofing_completed_at: string | null;
        proofing_completed_count: number | null;
        proofing_completed_via: ProofingCompletedVia | null;
        created_at: string;
        updated_at: string;
      }>;
      containers: Table<{
        id: string;
        project_id: string;
        name: string;
        sort_order: number;
        is_client_visible_default: boolean;
        created_at: string;
        updated_at: string;
      }>;
      shots: Table<{
        id: string;
        project_id: string;
        container_id: string;
        owner_id: string;
        kind: ShotKind;
        storage_key: string | null;
        raw_key: string | null;
        preview_key: string | null;
        thumbnail_key: string | null;
        processing_status: ProcessingStatus | null;
        processing_error: string | null;
        preview_url: string | null;
        filename: string | null;
        mime_type: string | null;
        size_bytes: number | null;
        width: number | null;
        height: number | null;
        sort_order: number;
        studio_note: string | null;
        studio_flag: string | null;
        created_at: string;
      }>;
      share_links: Table<{
        id: string;
        project_id: string;
        token: string;
        password_hash: string | null;
        expires_at: string | null;
        is_active: boolean;
        created_at: string;
        view_count: number | null;
        last_viewed_at: string | null;
        last_email_to: string | null;
        last_email_at: string | null;
        allow_original_download: boolean | null;
        original_expires_at: string | null;
        share_message: string | null;
        last_open_notified_at: string | null;
        last_notified_selection_at: string | null;
      }>;
      shot_selections: Table<{
        id: string;
        project_id: string;
        share_link_id: string;
        shot_id: string;
        created_at: string;
      }>;
      portfolio_items: Table<{
        id: string;
        owner_id: string;
        shot_id: string;
        project_id: string | null;
        title: string | null;
        caption: string | null;
        is_published: boolean;
        sort_order: number;
        created_at: string;
      }>;
    };
    Views: Record<string, never>;
    Functions: {
      is_project_accessible: {
        Args: { p_project_id: string };
        Returns: boolean;
      };
      is_active_team_member: {
        Args: { p_team_id: string };
        Returns: boolean;
      };
      can_manage_team: {
        Args: { p_team_id: string };
        Returns: boolean;
      };
      get_client_gallery: {
        Args: { p_token: string; p_expected_slug?: string | null };
        Returns: Json;
      };
      get_share_gate: {
        Args: { p_token: string };
        Returns: Json;
      };
      get_studio_by_slug: {
        Args: { p_slug: string };
        Returns: Json;
      };
      get_public_portfolio: {
        Args: { p_slug: string };
        Returns: Json;
      };
      toggle_client_selection: {
        Args: { p_token: string; p_shot_id: string };
        Returns: Json;
      };
      set_client_selections: {
        Args: { p_token: string; p_shot_ids: string[] };
        Returns: Json;
      };
      record_share_view: {
        Args: { p_token: string };
        Returns: undefined;
      };
      claim_share_open_notify: {
        Args: { p_token: string };
        Returns: Json;
      };
      claim_share_selection_notify: {
        Args: { p_token: string };
        Returns: Json;
      };
      sync_profile_providers: {
        Args: { p_user_id?: string };
        Returns: undefined;
      };
    };
    Enums: {
      project_status: ProjectStatus;
      shot_kind: ShotKind;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
