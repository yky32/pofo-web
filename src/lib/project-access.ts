import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";

type Client = SupabaseClient<Database>;

/**
 * Load a project the current auth user can access.
 * Relies on RLS `is_project_accessible(project_id)` — do NOT filter
 * `.eq("owner_id", user.id)` (team projects store team id in owner_id).
 */
export async function getAccessibleProject<T = Record<string, unknown>>(
  supabase: Client,
  projectId: string,
  columns = "id"
): Promise<T | null> {
  const { data, error } = await supabase
    .from("projects")
    .select(columns)
    .eq("id", projectId)
    .maybeSingle();

  if (error) {
    console.error("getAccessibleProject", error.message);
    return null;
  }
  return (data as T | null) ?? null;
}

/**
 * Load many projects by id that the current user can access (RLS-filtered).
 */
export async function listAccessibleProjectsByIds<T = Record<string, unknown>>(
  supabase: Client,
  projectIds: string[],
  columns = "id"
): Promise<T[]> {
  if (!projectIds.length) return [];
  const { data, error } = await supabase
    .from("projects")
    .select(columns)
    .in("id", projectIds);

  if (error) {
    console.error("listAccessibleProjectsByIds", error.message);
    return [];
  }
  return (data as T[] | null) ?? [];
}
