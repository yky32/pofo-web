import { z } from "zod";

const uuidLike = z.string().uuid();

export const prepareBatchUploadSchema = z.object({
  projectId: uuidLike,
  files: z
    .array(
      z.object({
        clientId: z.string().min(1).max(128),
        filename: z.string().min(1).max(512),
        contentType: z.string().max(128).default(""),
        sizeBytes: z.number().int().nonnegative().max(200 * 1024 * 1024),
        assetRole: z
          .enum(["original", "raw", "preview", "thumb"])
          .optional(),
      })
    )
    .min(1)
    .max(150),
});

export const registerUploadedShotsSchema = z.object({
  projectId: uuidLike,
  files: z
    .array(
      z.object({
        storagePath: z.string().min(1).max(1024),
        previewUrl: z.string().max(2048).default(""),
        filename: z.string().min(1).max(512),
        mimeType: z.string().max(128).default(""),
        sizeBytes: z.number().int().nonnegative().max(200 * 1024 * 1024),
        thumbnailKey: z.string().max(1024).nullable().optional(),
        rawPath: z.string().max(1024).nullable().optional(),
        previewPath: z.string().max(1024).nullable().optional(),
        kind: z.enum(["jpeg", "raw", "paired"]).optional(),
        processingStatus: z.enum(["ready", "pending", "failed"]).optional(),
      })
    )
    .min(1)
    .max(150),
  sortOrderStart: z.number().int().nonnegative().optional(),
});

export const shareTokenSchema = z.string().min(8).max(128);

export const createShareLinkFieldsSchema = z.object({
  projectId: uuidLike,
  passwordOn: z.boolean(),
  password: z.string().max(128).optional(),
  expiresDays: z.string().max(8).optional(),
  originalsOn: z.boolean(),
  originalDays: z.string().max(8).optional(),
  shareMessage: z.string().max(1000).optional(),
});

export const regenerateSharePasswordSchema = z.object({
  projectId: uuidLike,
  linkId: uuidLike,
  password: z.string().min(4).max(128),
});

export const emailClientShareSchema = z.object({
  projectId: uuidLike,
  linkId: uuidLike,
  to: z.string().email().max(320),
  password: z.string().max(128).nullable().optional(),
  message: z.string().max(1000).nullable().optional(),
});

export const submitClientProofingSchema = z.object({
  token: shareTokenSchema,
  via: z.enum(["client", "limit"]).optional(),
});

export const setClientSelectionsSchema = z.object({
  token: shareTokenSchema,
  shotIds: z.array(z.string().uuid()).max(500),
});

export const toggleClientSelectionSchema = z.object({
  token: shareTokenSchema,
  shotId: z.string().uuid(),
});

export const clientDownloadFilesSchema = z.object({
  token: shareTokenSchema,
  shotIds: z.array(z.string().uuid()).min(1).max(500),
  kind: z.enum(["jpeg", "raw", "jpeg_and_raw"]).optional(),
});

export function zodErrorMessage(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Invalid input.";
}
