# Guide signup stub (not deployed, not referenced)

This version of monsterbet.ai uses a **direct PDF download** on
`/verify-an-edge/`. There is no email form, and nothing in the site
build points at this worker or at `js/guide-signup.js`. The files are
kept here only if a later version collects addresses.

monsterbet.ai is a static GitHub Pages site. It has no form backend and
no email service. Rémi does not use Brevo. Nothing here is live, and
nothing sends mail.

## Options if a later version collects emails

1. **Cloudflare Worker + KV (this stub)** on a subdomain such as
   `signup.monsterbet.ai`. The apex site can stay on GitHub Pages. Bind
   a `LEADS` KV namespace (or D1). Add a mailer later — Resend,
   Postmark, or Amazon SES are reasonable; not Brevo.
2. **Cloudflare Pages Functions** if the site is ever moved off GitHub
   Pages onto Cloudflare Pages.
3. **A dedicated list tool** (for example Buttondown, Kit, or MailerLite)
   only if Rémi chooses one; do not sign up from this repo.

## To connect later

1. Deploy this worker to a subdomain (after approval).
2. Restore a form on `verify-an-edge/index.html` and set
   `window.MONSTERBET_GUIDE_SIGNUP.endpoint` to that URL. Load
   `/js/guide-signup.js`.
3. Add a mailer that attaches `guides/how-to-verify-an-edge.pdf`.
4. Add a privacy line that states how long addresses are kept.
