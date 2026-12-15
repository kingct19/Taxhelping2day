const labels: Record<string, string> = {
  pending: "Not opened yet",
  awaiting: "Waiting on another signer",
  sent: "Sent",
  opened: "Opened",
  finishing: "Saving the signed copy",
  completed: "Signed",
  declined: "Declined",
  expired: "Expired",
};

export function signingStatusLabel(status: string | null | undefined): string {
  const key = String(status ?? "").trim().toLowerCase();
  if (labels[key]) return labels[key];
  if (!key) return "Not sent";
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/[_-]+/g, " ");
}
