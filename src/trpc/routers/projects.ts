import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { listProjects } from "@/actions/projects";
import { updateProjectStatus } from "@/actions/shots";
import { createTRPCRouter, protectedProcedure } from "../init";

const projectStatusSchema = z.enum([
  "draft",
  "shared",
  "proofing",
  "final",
  "archived",
]);

export const projectsRouter = createTRPCRouter({
  list: protectedProcedure.query(async () => {
    return listProjects();
  }),

  updateStatus: protectedProcedure
    .input(
      z.object({
        projectId: z.string().uuid(),
        status: projectStatusSchema,
      })
    )
    .mutation(async ({ input }) => {
      const result = await updateProjectStatus(input);
      if (result.error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: result.error,
        });
      }
      return {
        success: result.success ?? `Status set to ${input.status}.`,
        status: input.status,
      };
    }),
});
