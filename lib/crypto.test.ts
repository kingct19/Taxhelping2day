import { afterEach, describe, expect, it, vi } from "vitest";
import { decryptText, encryptText, hashToken, last4 } from "@/lib/crypto";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("encryptText", () => {
  it("round-trips text and tags it with the key version", () => {
    vi.stubEnv("APP_ENCRYPTION_KEY", "first-key-for-tests-0001");
    const sealed = encryptText("123-45-6789");
    expect(sealed).toMatch(/^k1:[0-9a-f]{8}:/);
    expect(sealed).not.toContain("6789");
    expect(decryptText(sealed)).toBe("123-45-6789");
  });

  it("uses a fresh IV every time", () => {
    vi.stubEnv("APP_ENCRYPTION_KEY", "first-key-for-tests-0001");
    expect(encryptText("same")).not.toBe(encryptText("same"));
  });

  it("opens values saved under the previous key during a rotation", () => {
    vi.stubEnv("APP_ENCRYPTION_KEY", "first-key-for-tests-0001");
    const sealed = encryptText("refresh-token");
    vi.stubEnv("APP_ENCRYPTION_KEY", "second-key-for-tests-002");
    expect(() => decryptText(sealed)).toThrow(/no longer configured/);
    vi.stubEnv("APP_ENCRYPTION_KEY_PREVIOUS", "first-key-for-tests-0001");
    expect(decryptText(sealed)).toBe("refresh-token");
    expect(encryptText("new").split(":")[1]).not.toBe(sealed.split(":")[1]);
  });

  it("still opens untagged values written before key versions", () => {
    vi.stubEnv("APP_ENCRYPTION_KEY", "first-key-for-tests-0001");
    const legacy = encryptText("old value").split(":")[2];
    expect(decryptText(legacy)).toBe("old value");
  });

  it("rejects tampered values", () => {
    vi.stubEnv("APP_ENCRYPTION_KEY", "first-key-for-tests-0001");
    const [version, id, body] = encryptText("secret").split(":");
    const bytes = Buffer.from(body, "base64");
    bytes[bytes.length - 1] ^= 1;
    expect(() => decryptText(`${version}:${id}:${bytes.toString("base64")}`)).toThrow();
  });
});

describe("hashToken and last4", () => {
  it("hashes deterministically and keeps only the last four digits", () => {
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).toHaveLength(64);
    expect(last4("123-45-6789")).toBe("6789");
  });
});
