import { z } from "zod";
import { createTRPCRouter, publicProcedure } from "../init";

export const healthRouter = createTRPCRouter({
  hello: publicProcedure
    .input(z.object({ text: z.string().max(64).optional() }).optional())
    .query(({ input }) => ({
      ok: true as const,
      greeting: `hello ${input?.text ?? "pofo"}`,
      via: "trpc" as const,
    })),
});
