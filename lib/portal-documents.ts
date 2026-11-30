import type { ReturnWorker } from "@/components/portal/return-worker";
import type { RequirementCardModel, RequirementStatus } from "@/lib/client-home";
import { firm, phoneCallHref } from "@/lib/firm";
import type { Profile } from "@/lib/types";

export type DocumentBucket = "need" | "review" | "complete";

export function documentBucket(status: RequirementStatus): DocumentBucket {
  switch (status) {
    case "needed":
    case "correction":
      return "need";
    case "uploaded":
    case "under_review":
      return "review";
    case "accepted":
    case "not_applicable":
      return "complete";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function returnBucket(cards: RequirementCardModel[]): DocumentBucket {
  if (cards.length === 0 || cards.some((card) => documentBucket(card.status) === "need")) return "need";
  if (cards.some((card) => documentBucket(card.status) === "review")) return "review";
  return "complete";
}

export function workerFor(ownerId: string | null, people: Map<string, Profile>): ReturnWorker {
  const owner = ownerId ? people.get(ownerId) : undefined;
  if (owner?.role === "staff") {
    return {
      id: owner.id,
      name: owner.name || firm.representative,
      email: owner.email,
      avatarPath: owner.avatarPath,
      phoneHref: phoneCallHref(owner.phone) ?? firm.phoneHref,
      assigned: true,
    };
  }
  return {
    id: "firm",
    name: firm.representative,
    email: firm.email,
    avatarPath: null,
    phoneHref: firm.phoneHref,
    assigned: false,
  };
}

export function returnSummary(need: number, review: number, complete: number): string {
  if (need === 0 && review === 0 && complete > 0) return "These records are complete.";
  const parts: string[] = [];
  if (need > 0) parts.push(`${need} ${need === 1 ? "file still needs" : "files still need"} to be sent`);
  if (review > 0) parts.push(`${review} ${review === 1 ? "is" : "are"} under review`);
  if (complete > 0) parts.push(`${complete} ${complete === 1 ? "is" : "are"} complete`);
  if (parts.length === 0) return "No records are on this return yet.";
  return `${parts.join(". ")}.`;
}
