import { describe, expect, it } from "vitest";
import {
  clientActions,
  clientProgress,
  clientStageDetail,
  deriveClientStage,
  documentsForReturn,
  firmRequestedPoa,
  pickReturn,
  requirementCards,
  returnClientStatus,
  showPoa,
  statusFromRequest,
  unreadFromStaff,
} from "@/lib/client-home";
import { requestThreads } from "@/lib/request-thread";
import type {
  DocumentRecord,
  EfileAuthorization,
  FilingRecord,
  FilingStatus,
  Invoice,
  Message,
  Profile,
  RequestState,
  SignatureRecord,
} from "@/lib/types";
import type { Stage } from "@/lib/return-workflow";

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "profile-1",
    email: "ada@example.com",
    role: "client",
    staffRank: "staff",
    staffStatus: "active",
    name: "Ada Client",
    phone: "2545550100",
    address: "1 Main St",
    city: "Hamilton",
    state: "TX",
    zip: "76531",
    taxpayerType: "individual",
    taxIdLast4: "1234",
    spouseName: "",
    taxYears: "2024",
    createdAt: "2026-01-01T00:00:00.000Z",
    starred: false,
    snoozedUntil: null,
    avatarPath: null,
    portalAcceptedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  };
}

function message(overrides: Partial<Message> & Pick<Message, "id" | "body">): Message {
  return {
    profileId: "profile-1",
    authorId: "staff-1",
    authorRole: "staff",
    kind: "message",
    createdAt: "2026-01-01T00:00:00.000Z",
    conversationId: null,
    delivery: "sent",
    attachments: [],
    ...overrides,
  };
}

function document(overrides: Partial<DocumentRecord> & Pick<DocumentRecord, "id">): DocumentRecord {
  return {
    profileId: "profile-1",
    returnId: "return-1",
    kind: "other",
    filename: "file.pdf",
    contentType: "application/pdf",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function filing(status: FilingStatus, id = "filing-1"): FilingRecord {
  return {
    id,
    returnId: "return-1",
    jurisdiction: "federal",
    region: "",
    status,
    note: "",
    rejectionCode: "",
    rejectionOwner: "",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function signature(kind: SignatureRecord["kind"], id = kind): SignatureRecord {
  return {
    id,
    profileId: "profile-1",
    kind,
    signedAt: "2026-02-01T00:00:00.000Z",
    ip: "",
    userAgent: "",
  };
}

function openReturn(taxYear: number, stage: Stage = "documents", archivedAt: string | null = null) {
  return { id: `${taxYear}-${stage}`, taxYear, stage, archivedAt };
}

describe("deriveClientStage", () => {
  it("maps return stages and seasons onto the client stages", () => {
    expect(deriveClientStage({ returnStage: null, filings: [], season: null })).toBe("getting_started");
    expect(deriveClientStage({ returnStage: "documents", filings: [], season: "documents" })).toBe("upload_documents");
    expect(deriveClientStage({ returnStage: "documents", filings: [], season: "letter" })).toBe("sign_agreement");
    expect(deriveClientStage({ returnStage: "documents", filings: [], season: "ready" })).toBe("preparation");
    expect(deriveClientStage({ returnStage: "preparation", filings: [], season: "ready" })).toBe("preparation");
    expect(deriveClientStage({ returnStage: "preparation", filings: [filing("draft")], season: "ready" })).toBe("review_sign");
    expect(deriveClientStage({ returnStage: "review", filings: [], season: "ready" })).toBe("review_sign");
    expect(deriveClientStage({ returnStage: "approval", filings: [], season: "ready" })).toBe("review_sign");
    expect(deriveClientStage({ returnStage: "filing", filings: [], season: "ready" })).toBe("review_sign");
    expect(deriveClientStage({ returnStage: "delivery", filings: [], season: "ready" })).toBe("completed");
    expect(deriveClientStage({ returnStage: "delivery", filings: [filing("signature")], season: "ready" })).toBe("review_sign");
    expect(deriveClientStage({ returnStage: "renewal", filings: [], season: "ready" })).toBe("completed");
    expect(deriveClientStage({ returnStage: "preparation", filings: [filing("accepted"), filing("accepted", "filing-2")], season: "ready" })).toBe("completed");
  });
});

describe("clientProgress", () => {
  it("keeps a sent invoice in progress while later steps use the team statuses", () => {
    const progress = clientProgress({
      returnStage: "review",
      filings: [],
      season: "ready",
      invoiceStatus: "sent",
    });
    expect(progress.focus).toBe("review_sign");
    expect(progress.steps.map((step) => [step.id, step.readiness])).toEqual([
      ["getting_started", "complete"],
      ["sign_agreement", "complete"],
      ["upload_documents", "complete"],
      ["payment", "in_progress"],
      ["preparation", "complete"],
      ["review_sign", "needs_attention"],
      ["completed", "not_started"],
    ]);
  });

  it("marks review and sign complete once this version is signed", () => {
    const progress = clientProgress({
      returnStage: "approval",
      filings: [],
      season: "ready",
      invoiceStatus: "sent",
      signed: true,
    });
    expect(progress.focus).toBe("completed");
    expect(progress.steps.find((step) => step.id === "review_sign")?.readiness).toBe("complete");
    expect(progress.steps.find((step) => step.id === "completed")?.readiness).toBe("not_started");
    expect(clientStageDetail("review_sign", true)).toMatch(/You approved this return/);
  });
});

describe("returnClientStatus", () => {
  it("names canceled, document, and later stages", () => {
    expect(returnClientStatus("documents", "canceled", [])).toBe("Canceled");
    expect(returnClientStatus("documents", "documents", [])).toBe("Documents needed");
    expect(returnClientStatus("letter", "documents", [])).toBe("Intake forms");
    expect(returnClientStatus("ready", "lead", [])).toBe("Documents received");
    expect(returnClientStatus("ready", "preparation", [])).toBe("Tax preparation");
    expect(returnClientStatus("ready", "preparation", [filing("changes")])).toBe("Review & sign");
  });
});

describe("pickReturn", () => {
  it("prefers an open return, then the newer year", () => {
    expect(pickReturn([])).toBeNull();
    const older = openReturn(2023, "documents");
    const newer = openReturn(2025, "preparation");
    const archived = openReturn(2026, "documents", "2026-01-01T00:00:00.000Z");
    const canceled = openReturn(2026, "canceled");
    const renewal = openReturn(2024, "renewal");
    expect(pickReturn([archived, older, canceled])).toBe(older);
    expect(pickReturn([older, newer])).toBe(newer);
    expect(pickReturn([renewal, canceled])).toBe(canceled);
  });
});

describe("unreadFromStaff", () => {
  it("counts staff messages the client has not seen", () => {
    const messages = [
      message({ id: "1", body: "Hello", delivery: "sent" }),
      message({ id: "2", body: "Seen", delivery: "seen" }),
      message({ id: "3", body: "Unread", delivery: "not-seen" }),
      message({ id: "4", body: "No receipt", delivery: null }),
      message({ id: "5", body: "Private", kind: "note", delivery: "sent" }),
      message({ id: "6", body: "From me", authorRole: "client", delivery: "sent" }),
    ];
    expect(unreadFromStaff(messages)).toBe(3);
  });
});

describe("showPoa", () => {
  it("shows Form 2848 after a staff request or a signed copy", () => {
    const asked = message({ id: "1", body: "Please sign Form 2848." });
    const spelledOut = message({ id: "2", body: "We need a power of attorney." });
    const fromClient = message({ id: "3", body: "What is Form 2848?", authorRole: "client" });
    const note = message({ id: "4", body: "Remind them about Form 2848", kind: "note" });
    expect(firmRequestedPoa([asked])).toBe(true);
    expect(firmRequestedPoa([spelledOut])).toBe(true);
    expect(firmRequestedPoa([fromClient, note])).toBe(false);
    expect(showPoa([fromClient], [])).toBe(false);
    expect(showPoa([asked], [])).toBe(true);
    expect(showPoa([], [signature("poa")])).toBe(true);
  });
});

describe("documentsForReturn", () => {
  it("keeps files on the return and files linked only through a message", () => {
    const direct = document({ id: "direct" });
    const linked = document({ id: "linked", returnId: null });
    const other = document({ id: "other", returnId: "return-2" });
    const loose = document({ id: "loose", returnId: null });
    const messages = [message({ id: "m1", body: "Attached", returnId: "return-1", documentId: "linked" })];
    expect(documentsForReturn("return-1", [direct, linked, other, loose], messages).map((item) => item.id)).toEqual(["direct", "linked"]);
  });
});

describe("clientActions", () => {
  const file = {
    id: "return-1",
    label: "2024 Individual",
    threads: [] as ReturnType<typeof requestThreads>,
    authorizations: [] as EfileAuthorization[],
    filings: [] as FilingRecord[],
    invoice: null as Invoice | null,
    paymentUrl: null as string | null,
    returnVersion: 2,
    returnCopy: false,
  };

  it("asks for personal information when the profile is incomplete", () => {
    const actions = clientActions({
      profile: profile({ name: "" }),
      signatures: [],
      letter: null,
      poaAsked: false,
      files: [],
    });
    expect(actions.map((action) => action.title)).toContain("Complete your personal information");
    expect(actions[0]?.href).toBe("/portal/profile");
  });

  it("points at an outstanding engagement letter", () => {
    const sent = clientActions({ profile: profile(), signatures: [], letter: "sent", poaAsked: false, files: [] });
    const opened = clientActions({ profile: profile(), signatures: [], letter: "opened", poaAsked: false, files: [] });
    const declined = clientActions({ profile: profile(), signatures: [], letter: "declined", poaAsked: false, files: [] });
    const signed = clientActions({ profile: profile(), signatures: [signature("engagement")], letter: "sent", poaAsked: false, files: [] });
    expect(sent[0]).toMatchObject({ title: "Open your engagement letter", href: "/portal/documents" });
    expect(opened[0]?.title).toBe("Finish signing your engagement letter");
    expect(declined[0]?.title).toBe("The engagement letter was declined");
    expect(signed.map((action) => action.title)).toEqual([
      "Sign Form 2848",
      "Sign the credit and bank authorization",
    ]);
  });

  it("lists a document request, Form 8879, a draft, an invoice, and Form 2848", () => {
    const root = message({ id: "req-1", body: "W-2s", requestState: "open" });
    const authorization: EfileAuthorization = {
      id: "auth-1",
      returnId: "return-1",
      signer: "taxpayer",
      returnVersion: 2,
      method: null,
      status: "needed",
      signedAt: null,
      evidence: "",
    };
    const invoice: Invoice = {
      id: "inv-1",
      returnId: "return-1",
      amountCents: 25000,
      lines: [],
      status: "sent",
      instructions: "Mail a check.",
      updatedAt: "2026-03-01T00:00:00.000Z",
    };
    const actions = clientActions({
      profile: profile(),
      signatures: [],
      letter: null,
      poaAsked: true,
      files: [
        {
          ...file,
          threads: [{ root, latest: root }],
          authorizations: [authorization],
          filings: [{ ...filing("draft"), note: "Check the wages." }],
          invoice,
        },
      ],
    });
    expect(actions.map((action) => action.href)).toEqual([
      "/portal/documents?return=return-1#request-req-1",
      "/portal/documents?return=return-1#finished-return",
      "/portal/messages",
      "/portal#invoice",
      "/portal/poa#poa",
      "/portal/signatures#bank",
    ]);
    expect(actions[0]?.title).toBe("2024 Individual · W-2s");
    expect(actions[1]?.title).toBe("2024 Individual · Sign Form 8879");
    expect(actions[2]?.title).toBe("2024 Individual · Review your draft return");
    expect(actions[3]?.title).toBe("2024 Individual · Pay invoice");
    expect(actions[3]?.label).toBe("Open");
    const payable = clientActions({
      profile: profile(),
      signatures: [],
      letter: null,
      poaAsked: false,
      files: [{ ...file, invoice, paymentUrl: "https://connect.intuit.com/portal/app/invoice" }],
    });
    expect(payable[0]).toMatchObject({ label: "Pay", href: "https://connect.intuit.com/portal/app/invoice" });
    expect(actions[4]?.title).toBe("Sign Form 2848");
  });

  it("sends the client to the finished return instead of a draft note", () => {
    const actions = clientActions({
      profile: profile(),
      signatures: [],
      letter: null,
      poaAsked: false,
      files: [
        {
          ...file,
          returnCopy: true,
          authorizations: [{
            id: "auth-1",
            returnId: "return-1",
            signer: "taxpayer",
            returnVersion: 2,
            method: null,
            status: "needed",
            signedAt: null,
            evidence: "",
          }],
          filings: [{ ...filing("draft"), note: "Check the wages." }],
        },
      ],
    });
    expect(actions.map((action) => action.title)).toEqual([
      "2024 Individual · Review and sign your return",
      "Sign Form 2848",
      "Sign the credit and bank authorization",
    ]);
    expect(actions[0]?.href).toBe("/portal/documents?return=return-1#finished-return");
  });
});

describe("requirementCards", () => {
  it("maps each request state", () => {
    const states: RequestState[] = ["open", "responded", "unavailable", "replacement", "accepted", "waived"];
    expect(states.map(statusFromRequest)).toEqual(["needed", "under_review", "under_review", "correction", "accepted", "not_applicable"]);
  });

  it("builds needed, uploaded, review, correction, accepted, and waived cards", () => {
    const person = profile();
    const cardsFor = (documents: DocumentRecord[], messages: Message[]) =>
      requirementCards({ profile: person, documents, threads: requestThreads(messages), returnId: "return-1" });
    const photo = (cards: ReturnType<typeof cardsFor>) => cards.find((card) => card.title === "Photo ID");

    expect(photo(cardsFor([], []))?.status).toBe("needed");
    expect(photo(cardsFor([document({ id: "id-1", kind: "photo_id", filename: "id.jpg", contentType: "image/jpeg" })], []))?.status).toBe("uploaded");

    const replied = (state: RequestState, body: string) => [
      message({ id: "root", body: "Photo ID", requestState: "open" }),
      message({ id: "latest", body, requestState: state, previousId: "root" }),
    ];
    expect(photo(cardsFor([], replied("responded", "Sent")))?.status).toBe("under_review");
    const correction = photo(cardsFor([], replied("replacement", "The scan is cut off.")));
    expect(correction?.status).toBe("correction");
    expect(correction?.correction).toBe("The scan is cut off.");
    expect(photo(cardsFor([], replied("accepted", "Good")))?.status).toBe("accepted");
    expect(photo(cardsFor([], replied("waived", "Not needed")))?.status).toBe("not_applicable");
  });
});
