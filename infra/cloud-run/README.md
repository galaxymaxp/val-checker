# VAL Checker on Cloud Run

The whole Next.js app (site, sign-in, extension hand-off, and the daily
storefront cron route) runs as one Cloud Run service. It moved here from Vercel
on 2026-11-28, after every deployment in the Vercel team returned
`402 DEPLOYMENT_DISABLED`.

| Item | Value |
| --- | --- |
| Project | `stay-focus-492811` (shared with Stay Focused) |
| Region | `asia-southeast1` (Singapore) |
| Service | `val-checker`, public ingress, min 0 / max 2 instances, 1 vCPU, 1 GiB, 600 s request timeout |
| URL | `https://val-checker-167076683333.asia-southeast1.run.app` |
| Runtime identity | `val-checker-run@stay-focus-492811.iam.gserviceaccount.com`, `roles/secretmanager.secretAccessor` on its own secrets only |
| Images | Artifact Registry `asia-southeast1-docker.pkg.dev/stay-focus-492811/val-checker/web` |
| Scheduler | `val-checker-storefront`, `5 0 * * *` `Etc/UTC`, `GET /api/cron/storefront` |
| Database | Supabase project `gltmpeochmxhfemtfdte` (org "hobbies", Tokyo) |

The image is built from `infra/cloud-run/Dockerfile`. It installs and builds
only the root package `valorant-store-checker` and copies the Next.js
`standalone` output. `desktop/` and `cloud-browser/` are not part of it. The
`Dockerfile.dockerignore` beside it keeps `.env*` files, keys, `node_modules`,
tests and other workspace packages out of the build context. The container
runs as `node` with `NODE_ENV=production`, so the development preview gate in
`src/lib/dev/preview.ts` stays closed.

## Configuration

`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are build
arguments, because Next.js inlines them into the client bundle. The Dockerfile
refuses anything that is not a bare https origin and a publishable or anon key.

Server values are Secret Manager references on the service. Each secret is
replicated only in `asia-southeast1`:

| Environment variable | Secret |
| --- | --- |
| `SUPABASE_SECRET_KEY` | `val-checker-supabase-secret-key` |
| `CRON_SECRET` | `val-checker-cron-secret` (also in the Scheduler job header) |
| `SESSION_ENCRYPTION_KEY_V1` | `val-checker-session-encryption-key-v1` |
| `RESEND_API_KEY` | `val-checker-resend-api-key` |

Plain environment values: `SESSION_ENCRYPTION_CURRENT_VERSION=1`,
`RESEND_FROM_EMAIL`, `VAL_CHECKER_OWNER_EMAIL`, and
`RIOT_CLOUD_CONNECT_ENABLED=false`. The cloud browser stays disabled.

Never rotate `SESSION_ENCRYPTION_KEY_V1` in place. Stored Riot jars are
encrypted with it; add a `V2` key and raise the current version instead.

## Release

Run from the root of a clean checkout of `main`. Set the two public values in
the shell first.

```powershell
$project = 'stay-focus-492811'
$region = 'asia-southeast1'
$image = "$region-docker.pkg.dev/$project/val-checker/web"
$source = (git rev-parse --short=12 HEAD).Trim()

gcloud auth configure-docker "$region-docker.pkg.dev"
docker buildx build --platform linux/amd64 --file infra/cloud-run/Dockerfile `
  --build-arg NEXT_PUBLIC_SUPABASE_URL --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY `
  --tag "${image}:$source" --push .
if ($LASTEXITCODE -ne 0) { throw 'Image build or upload failed.' }

$digest = gcloud artifacts docker images describe "${image}:$source" --project=$project --format='value(image_summary.digest)'
if ($digest -notmatch '^sha256:[0-9a-f]{64}$') { throw 'Registry digest required.' }

gcloud run deploy val-checker --project=$project --region=$region --image="${image}@$digest" `
  --revision-suffix="src-$source"
```

`gcloud run deploy` keeps the existing secrets, environment, limits and
identity. After a release, check that `GET /api/health` returns 200 and that
`GET /api/cron/storefront` without the header returns 401.

Roll back by sending traffic to the previous revision:

```powershell
gcloud run revisions list --service=val-checker --project=stay-focus-492811 --region=asia-southeast1
gcloud run services update-traffic val-checker --project=stay-focus-492811 --region=asia-southeast1 --to-revisions=<revision>=100
```

## Daily storefront check

Cloud Scheduler sends the request with `Authorization: Bearer <CRON_SECRET>`.
The route waits for the whole run before it replies, so the job has a
10-minute attempt deadline and the service a 600 s request timeout. The job
retries once after 10 minutes. A retry is safe because the database claims
allow one storefront check per account per UTC day.

Run it by hand with:

```powershell
gcloud scheduler jobs run val-checker-storefront --project=stay-focus-492811 --location=asia-southeast1
```

Every run writes rows to `riot_run_logs`.

## Monitoring

The uptime check "VAL Checker Cloud Run public health" requests `/api/health`
every five minutes from three regions and expects `"status":"ok"`. The alert
"VAL Checker public site unavailable" emails the owner when two locations fail.
"VAL Checker scheduled storefront check failed" emails the owner when a Cloud
Scheduler request to `/api/cron/storefront` gets an HTTP error, at most once
every 30 minutes. Both use the existing project email channel.

## Email

The Resend account behind `val-checker-resend-api-key` has no verified domain,
so `RESEND_FROM_EMAIL` is `onboarding@resend.dev`. Resend then delivers only to
the Resend account's own address. Verify a domain in Resend and switch
`RESEND_FROM_EMAIL` to an address on it before other users need storefront
emails.

## Cost

The project budget "Stay Focused Cloud Run 5 USD monthly cap" covers Cloud Run
across the whole project, so this service counts toward it. It sends alerts
at 50, 80 and 100 percent and does not stop the service. Cloud Scheduler,
Artifact Registry storage and Secret Manager are outside that budget. The
billing-account-wide "$5 Monthly Budget Alert" covers them.

## Riot and Cloudflare

Riot's auth host is behind Cloudflare, which fingerprints TLS
(`src/lib/riot/tls-fetch.ts`). Requests now come from Google's address ranges
instead of AWS's. If a run starts returning Riot 403s or challenges, try a
different `RIOT_TLS_CIPHERS` order. The manual-cookie path is the fallback.
