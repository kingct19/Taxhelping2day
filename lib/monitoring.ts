import * as Sentry from "@sentry/nextjs";

/** Request bodies, headers and query strings can carry tax data, so none of it leaves the app. */
export const privateDataCollection: Sentry.NodeOptions["dataCollection"] = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
};

export function reportError(message: string, error: unknown) {
  console.error(message, error);
  Sentry.captureException(error, { extra: { message } });
}
