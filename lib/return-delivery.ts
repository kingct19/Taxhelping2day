import { firm } from "@/lib/firm";

export const returnDeliveryMessage =
  `Please review and sign your return. If you have questions, or want to set up a call to go over it, message us here or email ${firm.email}.`;

const earlierDeliveryMessage =
  "Please review and sign return, if you have any questions or would like to set an appointment for a call to go over your return to message us @ taxhelping2day@gmail.com";

export function isDeliveryMessage(body: string): boolean {
  return body === returnDeliveryMessage || body === earlierDeliveryMessage;
}

type DeliveryMessage = {
  returnId?: string | null;
  documentId?: string | null;
  body: string;
  kind: string;
  createdAt: string;
};

export function deliveredReturn<T extends DeliveryMessage>(messages: T[], returnId: string): T | null {
  const matches = messages.filter(
    (message) =>
      message.returnId === returnId &&
      message.kind === "message" &&
      Boolean(message.documentId) &&
      isDeliveryMessage(message.body),
  );
  matches.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return matches[0] ?? null;
}
