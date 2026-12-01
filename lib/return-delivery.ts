export const returnDeliveryMessage =
  "Please review and sign return, if you have any questions or would like to set an appointment for a call to go over your return to message us @ taxhelping2day@gmail.com";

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
      message.body === returnDeliveryMessage,
  );
  matches.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return matches[0] ?? null;
}
