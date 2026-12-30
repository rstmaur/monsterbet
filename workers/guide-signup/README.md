# Guide signup -> CyberImpact (not deployed)

The free PDF guide on `/verify-an-edge/` now sits behind a short form
(first name, email, consent checkbox). The static page POSTs to this
Cloudflare Worker, which adds the contact to the CyberImpact group
**"MonsterBet — Guide NFL" (id 143)** with the API key kept server-side.
Nothing in the browser contains the key.

Status: **not deployed**. Until the Worker is live at the endpoint
configured in `verify-an-edge/index.html`
(`window.MONSTERBET_GUIDE_SIGNUP.endpoint`, currently
`https://signup.monsterbet.ai/`), a valid submit shows an error and the
PDF is not released. Do not merge/deploy the page before the Worker is up.

## Why a Worker

- CyberImpact HTML forms post to `https://app.cyberimpact.com/optin` and
  redirect the visitor to a CyberImpact confirmation page, so the PDF
  cannot be released on the same page right after submit.
- iframe/hosted forms live inside CyberImpact's frame; the parent page
  cannot know when a signup succeeded, so it cannot trigger the download
  or the `generate_lead` event reliably.
- Both need a form/`ci_account` code generated in the CyberImpact web app.
- The API (`POST /members`) needs the bearer API key, which must never be
  in a static page. The Worker keeps it as a secret.

## Deploy (only after Rémi's GO)

```bash
cd workers/guide-signup
cp wrangler.toml.example wrangler.toml   # edit if needed
npx wrangler secret put CYBERIMPACT_API_KEY
npx wrangler deploy
# then attach the custom domain signup.monsterbet.ai (Cloudflare DNS for monsterbet.ai)
```

Vars: `CYBERIMPACT_GROUP_ID` (default `143`), `ALLOWED_ORIGINS`
(extra origins, comma separated), `ALLOW_LOCALHOST=1` (local previews only).

## API contract

`POST /` JSON `{ firstname, email, consent: true, source, website }`
(`website` is a honeypot; if filled the Worker returns ok and stores nothing).

- `200 { ok: true, delivery: "created" | "existing_added_to_group", consent_recorded }`
- `400 { ok: false, error: "firstname_required" | "invalid_email" | "consent_required" | "invalid_json" }`
- `502 { ok: false, error: "provider_error" }`, `503` if the secret is missing.

CyberImpact calls: `POST /members` (no confirmation email, unlike
`POST /members/optins`); if the email already exists, `POST /members/{email}/groups`;
then `PUT /members/{email}/consent` with `relationType: express-consent`.

## Alternative

An endpoint on xenhive-main (nginx + a small service reading the key from
XenVault) can implement the same contract; the page only needs the endpoint URL.
