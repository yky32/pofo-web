import { initTRPC, TRPCError } from "@trpc/server";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

export type TRPCContext = {
  headers: Headers;
  supabase: SupabaseClient<Database>;
  user: User | null;
};

/**
 * Context for both the `/api/trpc` fetch adapter and the RSC server caller.
 * Uses the cookie-based Supabase server client (session from Next cookies).
 */
export async function createTRPCContext(opts: {
  headers: Headers;
}): Promise<TRPCContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return {
    headers: opts.headers,
    supabase,
    user,
  };
}

const t = initTRPC.context<TRPCContext>().create({
  errorFormatter({ shape }) {
    return shape;
  },
});

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const baseProcedure = t.procedure;

export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in required." });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});
