import { createTRPCRouter } from "../init";
import { healthRouter } from "./health";
import { projectsRouter } from "./projects";
import { shareRouter } from "./share";

export const appRouter = createTRPCRouter({
  health: healthRouter,
  projects: projectsRouter,
  share: shareRouter,
});

export type AppRouter = typeof appRouter;
