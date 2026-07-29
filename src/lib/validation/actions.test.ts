import { describe, expect, test } from "bun:test";
import {
  prepareBatchUploadSchema,
  registerUploadedShotsSchema,
  setClientSelectionsSchema,
  submitClientProofingSchema,
  zodErrorMessage,
} from "./actions";

const projectId = "11111111-1111-4111-8111-111111111111";
const shotId = "22222222-2222-4222-8222-222222222222";

describe("prepareBatchUploadSchema", () => {
  test("accepts a valid batch", () => {
    const parsed = prepareBatchUploadSchema.safeParse({
      projectId,
      files: [
        {
          clientId: "a",
          filename: "DSC_0001.jpg",
          contentType: "image/jpeg",
          sizeBytes: 1024,
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  test("rejects empty files", () => {
    const parsed = prepareBatchUploadSchema.safeParse({
      projectId,
      files: [],
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(zodErrorMessage(parsed.error).length).toBeGreaterThan(0);
    }
  });
});

describe("registerUploadedShotsSchema", () => {
  test("accepts paired shot registration", () => {
    const parsed = registerUploadedShotsSchema.safeParse({
      projectId,
      files: [
        {
          storagePath: `${projectId}/DSC_0001.jpg`,
          previewUrl: "",
          filename: "DSC_0001.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 2048,
          rawPath: `${projectId}/DSC_0001.CR3`,
          kind: "paired",
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});

describe("proofing schemas", () => {
  test("submitClientProofing requires token length", () => {
    expect(
      submitClientProofingSchema.safeParse({ token: "short" }).success
    ).toBe(false);
    expect(
      submitClientProofingSchema.safeParse({
        token: "abcdefgh",
        via: "client",
      }).success
    ).toBe(true);
  });

  test("setClientSelections caps shot ids", () => {
    const parsed = setClientSelectionsSchema.safeParse({
      token: "abcdefghijklmnop",
      shotIds: [shotId],
    });
    expect(parsed.success).toBe(true);
  });
});
