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

export type {
  ShareActionState,
  ShareLinkPublic,
  ShareGateInfo,
  ClientSelectionResult,
  ClientDownloadKind,
} from "./types";
