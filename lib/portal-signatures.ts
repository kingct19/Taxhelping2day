export const portalLetterStatuses = ["unsigned", "sent", "opened", "signed", "declined"] as const;
export type PortalLetterStatus = (typeof portalLetterStatuses)[number];

export type SignatureSectionInput = {
  letterStatus: PortalLetterStatus;
  hasEngagement: boolean;
  hasCurrentReturn: boolean;
  authorizationCount: number;
  neededAuthorizationCount: number;
  signedAuthorizationCount: number;
  poaVisible: boolean;
  hasPoa: boolean;
  poaReady: boolean;
  openPacketCount: number;
  donePacketCount: number;
};

export type SignatureSections = {
  awaitingLetter: boolean;
  awaitingEfile: boolean;
  awaitingPoa: boolean;
  ready: boolean;
  preparing: boolean;
  completed: boolean;
  empty: boolean;
};

export function signatureSections(input: SignatureSectionInput): SignatureSections {
  const awaitingLetter = input.letterStatus === "unsigned" && !input.hasEngagement;
  const awaitingEfile = input.hasCurrentReturn && input.authorizationCount === 0;
  const awaitingPoa = input.poaVisible && !input.hasPoa && !input.poaReady;
  const openLetter = input.letterStatus === "sent" || input.letterStatus === "opened";
  const finishedLetter = input.letterStatus === "signed" || input.letterStatus === "declined";
  const readyPoa = input.poaVisible && !input.hasPoa && input.poaReady;
  const ready = openLetter || input.neededAuthorizationCount > 0 || readyPoa;
  const preparing = awaitingLetter || awaitingEfile || awaitingPoa || input.openPacketCount > 0;
  const completed =
    input.hasEngagement || finishedLetter || input.signedAuthorizationCount > 0 || input.donePacketCount > 0 || input.hasPoa;
  return {
    awaitingLetter,
    awaitingEfile,
    awaitingPoa,
    ready,
    preparing,
    completed,
    empty: !ready && !preparing && !completed,
  };
}
