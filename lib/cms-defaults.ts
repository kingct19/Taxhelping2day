import { richTextFilled } from "@/lib/rich-text";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isRichText(value: unknown): boolean {
  return isRecord(value) && "root" in value;
}

export function withDefaults<T>(fallback: T, value: unknown): T {
  if (fallback === null || isRichText(fallback)) return (richTextFilled(value) ? value : fallback) as T;
  if (Array.isArray(fallback)) return (Array.isArray(value) && value.length ? value : fallback) as T;
  if (isRecord(fallback)) {
    const source = isRecord(value) ? value : {};
    return Object.fromEntries(Object.entries(fallback).map(([key, inner]) => [key, withDefaults(inner, source[key])])) as T;
  }
  if (typeof value === typeof fallback && value !== "") return value as T;
  return fallback;
}
