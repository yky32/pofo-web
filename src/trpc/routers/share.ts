import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getShareGate } from "@/actions/share/client-gallery";
import { shareTokenSchema } from "@/lib/validation/actions";
import { createTRPCRouter, publicProcedure } from "../init";

export const shareRouter = createTRPCRouter({
  /** Lightweight public gate check for `/g/{token}` (no shot payload). */
  getGate: publicProcedure
    .input(
      z.object({
        token: shareTokenSchema,
        expectedSlug: z.string().max(64).nullable().optional(),
      })
    )
    .query(async ({ input }) => {
      const gate = await getShareGate(input.token, input.expectedSlug);
      if (!gate.ok) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: gate.error,
        });
      }
      return gate;
    }),
});
