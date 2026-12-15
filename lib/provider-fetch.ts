export const providerTimeoutMs = 10_000;
export const fileTransferTimeoutMs = 60_000;

export function providerFetch(input: string | URL, init: RequestInit = {}, timeoutMs = providerTimeoutMs): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
  return fetch(input, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
}
