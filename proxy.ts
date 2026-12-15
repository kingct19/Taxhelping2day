import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtectedRoute = createRouteMatcher([
  "/inbox(.*)",
  "/tasks(.*)",
  "/returns(.*)",
  "/contacts(.*)",
  "/smartdocs(.*)",
  "/library(.*)",
  "/dashboard(.*)",
  "/reports(.*)",
  "/assistant(.*)",
  "/settings(.*)",
  "/portal(.*)",
  "/files(.*)",
]);

export default clerkMiddleware(async (auth, request) => {
  if (isProtectedRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|admin(?:/|$)|cms-api(?:/|$)|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
