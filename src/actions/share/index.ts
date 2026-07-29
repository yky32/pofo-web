"use server";

export type {
  ShareActionState,
  ShareLinkPublic,
  ShareGateInfo,
  ClientSelectionResult,
  ClientDownloadKind,
} from "./types";

export {
  listShareLinks,
  createShareLink,
  revokeShareLink,
  regenerateSharePassword,
  emailClientShare,
} from "./share-links";

export {
  verifyClientGalleryStudioAccess,
  getShareGate,
  unlockShareLink,
  getClientGalleryByToken,
  recordShareView,
} from "./client-gallery";

export {
  toggleClientSelection,
  setClientSelections,
  submitClientProofing,
} from "./proofing";

export { getClientDownloadFiles } from "./downloads";
