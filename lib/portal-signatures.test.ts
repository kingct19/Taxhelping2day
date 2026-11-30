import { describe, expect, it } from "vitest";
import { signatureSections, type SignatureSectionInput } from "@/lib/portal-signatures";

function input(overrides: Partial<SignatureSectionInput> = {}): SignatureSectionInput {
  return {
    letterStatus: "unsigned",
    hasEngagement: false,
    hasCurrentReturn: false,
    authorizationCount: 0,
    neededAuthorizationCount: 0,
    signedAuthorizationCount: 0,
    poaVisible: false,
    hasPoa: false,
    poaReady: false,
    openPacketCount: 0,
    donePacketCount: 0,
    ...overrides,
  };
}

describe("signatureSections", () => {
  it("is empty only when nothing is ready, awaiting, or completed", () => {
    const fresh = signatureSections(input());
    expect(fresh.empty).toBe(!fresh.ready && !fresh.preparing && !fresh.completed);
    expect(fresh).toMatchObject({ awaitingLetter: true, preparing: true, ready: false, completed: false, empty: false });
  });

  it("is ready when the engagement letter is out for signature", () => {
    expect(signatureSections(input({ letterStatus: "sent" }))).toMatchObject({
      ready: true,
      preparing: false,
      completed: false,
      empty: false,
    });
    expect(signatureSections(input({ letterStatus: "opened", neededAuthorizationCount: 1, hasCurrentReturn: true, authorizationCount: 1 }))).toMatchObject({
      ready: true,
      awaitingEfile: false,
    });
  });

  it("is awaiting preparation for the letter, e-file, and Form 2848", () => {
    const awaiting = signatureSections(input({
      hasCurrentReturn: true,
      poaVisible: true,
      poaReady: false,
    }));
    expect(awaiting).toMatchObject({
      awaitingLetter: true,
      awaitingEfile: true,
      awaitingPoa: true,
      preparing: true,
      ready: false,
      completed: false,
    });
    expect(signatureSections(input({ letterStatus: "signed", hasEngagement: true, openPacketCount: 2 })).preparing).toBe(true);
  });

  it("is completed when the letter, e-file, or power of attorney is signed", () => {
    expect(signatureSections(input({ letterStatus: "signed", hasEngagement: true, hasCurrentReturn: true, authorizationCount: 1, signedAuthorizationCount: 1, hasPoa: true, donePacketCount: 1 }))).toMatchObject({
      completed: true,
      ready: false,
      preparing: false,
      awaitingLetter: false,
      awaitingEfile: false,
      awaitingPoa: false,
      empty: false,
    });
    expect(signatureSections(input({ letterStatus: "declined" })).completed).toBe(true);
  });
});
