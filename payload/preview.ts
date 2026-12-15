export function previewUrl(path: string): string {
  return `/cms-preview?path=${encodeURIComponent(path)}`;
}

export const draftVersions = { drafts: { autosave: { interval: 375 } } };
