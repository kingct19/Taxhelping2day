# Restoring from backup

There are three backups, and each one covers something different.

| What | Where | Covers |
| --- | --- | --- |
| Database | Supabase daily backups or point-in-time recovery (Pro plan) | Clients, returns, messages, requests, invoices, settings |
| Portal files | Google Drive backup folder, `portal-files` subfolder | Every object in the Supabase `portal-files` bucket: uploads, signed PDFs, signature images, firm files |
| Drive client folders | Google Drive backup folder, one dated folder per run (`2026-12-14`, `2026-12-14-noon`) | A copy of the "Tax Helping 2Day Clients" Drive tree, plus `monday-<date>.json` when Monday is connected |

The backup job runs nightly at midnight Central and again at noon from January 15 on. If it is skipped, runs out of time or fails, owners and admins get a "Backup needs attention" email and the error goes to Sentry. A run that runs out of time picks up the remaining portal files on the next run.

## Database

1. In Supabase, open **Database > Backups**.
2. Restore to a new project when you can, so the live data stays untouched while you check the restore. Otherwise restore in place to a time just before the problem.
3. If you restored to a new project, point `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and the Supabase keys in Vercel at it, then redeploy.

Keep `APP_ENCRYPTION_KEY` the same. Tax IDs and integration tokens are encrypted with it, and a restore cannot read them under a different key. If the key was rotated after the backup, set the old key as `APP_ENCRYPTION_KEY_PREVIOUS`.

## Portal files

Each file in `portal-files` is named `<encoded storage path>~<last-modified digits>`. A file that changed has more than one copy; restore the one with the largest digits.

1. Download the `portal-files` folder from Drive. Drive zips it.
2. Unzip it into a folder such as `./portal-files-backup`.
3. Run this from the repo with the Supabase settings in your shell:

```bash
node --env-file=.env.local -e '
const { createClient } = require("@supabase/supabase-js");
const { readdirSync, readFileSync } = require("node:fs");
const dir = process.argv[1];
const db = createClient(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const latest = new Map();
for (const name of readdirSync(dir)) {
  const split = name.lastIndexOf("~");
  if (split <= 0) continue;
  const path = decodeURIComponent(name.slice(0, split));
  const stamp = name.slice(split + 1);
  if (!latest.has(path) || latest.get(path).stamp < stamp) latest.set(path, { name, stamp });
}
(async () => {
  for (const [path, { name }] of latest) {
    const { error } = await db.storage.from("portal-files").upload(path, readFileSync(`${dir}/${name}`), { upsert: true });
    console.log(error ? `failed ${path}: ${error.message}` : `restored ${path}`);
  }
})();
' ./portal-files-backup
```

The upload does not keep the original content type. Downloads still work, because the portal works out each file's type from its contents and name.

Files deleted in the portal stay in the Drive backup. Delete them from Drive by hand if a client asks for their data to be removed.

## Drive client folders

Open the dated folder from before the problem and move or copy what you need back into "Tax Helping 2Day Clients". Each run makes a new full copy, so delete old dated folders now and then to save Drive space.
