# Launch checklist

These are the steps only the firm can do. The code is ready for them. Work top to bottom; later steps depend on earlier ones.

## 1. Supabase

1. **Turn on backups.** Upgrade the project to Pro, then open Database > Backups. Daily backups come with Pro. Turn on point-in-time recovery as well if the budget allows; it lets you restore to a minute instead of a day.
2. **Apply the migrations.** Run every file in `supabase/migrations` that the project does not have yet, in number order. At minimum that is `0036` through `0042`:
   - `0036_staff_access.sql`: per-person staff access.
   - `0037_stripe_integration.sql`: Stripe links and webhook events.
   - `0038_client_records_backfill.sql`: fills client records.
   - `0039_spouse_efile_docuseal.sql`: spouse Form 8879 by DocuSeal.
   - `0040_contact_archive_document_delete.sql`: archiving contacts and deleting documents.
   - `0041_store_consistency.sql`: one conversation per client, plus consistency fixes.
   - `0042_saved_replies.sql`: saved replies for the inbox.
   - `0043_subscriptions.sql`: monthly bookkeeping subscriptions billed through Stripe.

   With the Supabase CLI linked to the project, `supabase db push` applies them. Every policy statement now drops before it creates, so a file can be run again safely.
3. **Restoring.** `docs/restore.md` walks through a restore. Read it once now, not during an outage.

## 2. Vercel environment variables

Set these for **Production** in Vercel > Settings > Environment Variables. The app refuses to start in production if any in the first group is missing or wrong, and the error names the variable.

**Required**

| Variable | Value |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | From Supabase > Project Settings > API. |
| `APP_ENCRYPTION_KEY` | A long random value, at least 16 characters (`openssl rand -base64 48`). Never change it casually: tax IDs and integration tokens are encrypted with it. |
| `CRON_SECRET` | A long random value. Vercel sends it to the cron routes. |
| `STAFF_EMAILS` | Comma-separated sign-in emails allowed onto the desk. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | The Clerk **production** instance keys. |
| `EMAIL_FROM` | For example `TaxHelping2Day <hello@taxhelping2day.com>`. It must be on the domain verified in Resend (step 3). `resend.dev` is refused. |

**Strongly recommended**

| Variable | Why |
| --- | --- |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | Without them, errors are not reported anywhere. |
| `GOVINFO_API_KEY` | Free from api.data.gov. Without it the Library shares a rate-limited demo key. |
| `GOOGLE_REDIRECT_URI` | `https://taxhelping2day.com/api/integrations/google/callback` |
| `INTUIT_REDIRECT_URI` | `https://taxhelping2day.com/api/integrations/quickbooks/callback` |
| `RESEND_REDIRECT_URI` | `https://taxhelping2day.com/api/integrations/resend/callback` |
| `MONDAY_REDIRECT_URI` | `https://taxhelping2day.com/api/integrations/monday/callback` |
| `STRIPE_CONNECT_REDIRECT_URI` | `https://taxhelping2day.com/api/integrations/stripe/callback` |
| `INTUIT_ENVIRONMENT` | `sandbox` until Intuit clears the app, then `production`. Required whenever QuickBooks is configured. |

Each redirect URI must also be registered, character for character, on that provider's OAuth app.

**Key rotation.** To change `APP_ENCRYPTION_KEY`, set the old value as `APP_ENCRYPTION_KEY_PREVIOUS` and the new one as `APP_ENCRYPTION_KEY`. Values saved under either key still open, and new values use the new key. Keep the previous key set until every client's tax ID and every integration has been saved again.

## 3. Email (Resend)

1. In Resend, add and verify the firm's sending domain (the DNS records Resend lists go in the domain's DNS).
2. Set `EMAIL_FROM` to an address on that domain.
3. In the desk, Settings > Integrations > Resend, connect the firm's Resend account.

## 4. DocuSeal

1. In DocuSeal > Settings > Webhooks, add `https://taxhelping2day.com/api/docuseal`.
2. Add a custom header `X-Portal-Secret` whose value equals `DOCUSEAL_WEBHOOK_SECRET`.
3. Subscribe to form and submission events.
4. **Spouse Form 8879.** The spouse now signs through their own DocuSeal link sent to their own email. Ask married-filing-jointly clients for the spouse's email on the data form. Without it, staff see "Add the spouse's email…" and cannot send the link.

## 5. Google Drive

The app asks for full Drive access so it can file into an existing client folder tree. Google requires app verification for that permission before outside users can connect.

- **Option A:** finish Google's OAuth verification for the app (Google Cloud > APIs & Services > OAuth consent screen > Publish, then submit for verification).
- **Option B:** keep the app in testing with the firm's own Google account added as a test user. That works only for that account, and Google expires the connection every 7 days.

## 6. Live payment keys

- **Stripe:** production refuses an `sk_test_` key. Until Stripe clears live mode, set `STRIPE_ALLOW_TEST_KEYS=1` on purpose. When cleared, put in the live `STRIPE_SECRET_KEY` and `STRIPE_CONNECT_CLIENT_ID`, remove `STRIPE_ALLOW_TEST_KEYS`, then disconnect and reconnect Stripe in Settings > Integrations. Connecting registers the webhook automatically; leave `STRIPE_WEBHOOK_SECRET` empty in production.
- **QuickBooks:** when Intuit approves the app, switch to the production keys, set `INTUIT_ENVIRONMENT=production`, and reconnect QuickBooks. Links made in the sandbox company are kept separate and are not reused.

## 7. Firm review

- Have the firm review `/disclaimer`, `/privacy` and `/terms`. Add Circular 230 language to the disclaimer if the firm wants it. The site has none today.
- Read the engagement letter text in Settings > SmartDocs before the first client signs it.

## 8. Things that behave differently now

Tell the team about these:

- **Automations** run once a day from the cron job at 13:00 UTC (7 or 8 AM Central), not when a page loads. Backups run at 06:00 and 18:00 UTC.
- **Backup failures** email every active owner and admin, and go to Sentry.
- **Email templates** moved to Settings > Email templates. **Saved replies** are new, at Settings > Saved replies, and show in the inbox composer.
- **Disconnecting an integration** now revokes its tokens at Google, Intuit and Resend. Monday has no revoke API, so remove the app in Monday as well. A connection whose token expires shows "Reconnect" instead of failing silently.
- **Team photos and names** from Clerk are cached for 5 minutes, so a new photo can take that long to appear.
- **Assistant and Copilot** are hidden.

## 9. Testing and CI

- GitHub Actions runs lint, type checks and unit tests on every pull request and every push to `main` (`.github/workflows/ci.yml`). Make it a required check on the main branch.
- The end-to-end client tests need a Clerk test user. In the Clerk **development** instance, create a user such as `client+clerk_test@example.com`, invite the same email as a client in the desk, then set `E2E_CLERK_USER_EMAIL` to it locally. `npx playwright test` then also runs the portal and client-journey tests.
