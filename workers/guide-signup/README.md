# Guide signup stub (not deployed)

monsterbet.ai is a static GitHub Pages site. It has no form backend and no
email service. Rémi does not use Brevo. This folder is a **stub** so the
on-site form can be pointed at an endpoint later. Nothing here is live,
and nothing sends mail.

## What the form does today

`verify-an-edge/index.html` posts only if
`window.MONSTERBET_GUIDE_SIGNUP.endpoint` is set. It is empty on this
branch. A valid submission still **downloads** `/guides/how-to-verify-an-edge.pdf`
immediately, and stores a pending flag in the browser. No email is sent.

## Options when Rémi is ready (do not wire a paid service yet)

1. **Cloudflare Worker + KV (this stub)** on a subdomain such as
   `signup.monsterbet.ai`. The apex site can stay on GitHub Pages. Bind
   a `LEADS` KV namespace (or D1). Add a mailer later — Resend,
   Postmark, or Amazon SES are reasonable; not Brevo.
2. **Cloudflare Pages Functions** if the site is ever moved off GitHub
   Pages onto Cloudflare Pages. Same worker code, same storage choice.
3. **A dedicated list tool** (for example Buttondown, Kit, or MailerLite)
   that hosts the form endpoint and sends the PDF. Only if Rémi chooses
   one; do not sign up from this repo.

## To connect later

1. Deploy this worker to a subdomain (after approval).
2. Set `window.MONSTERBET_GUIDE_SIGNUP.endpoint` in
   `verify-an-edge/index.html` to that URL.
3. Add a mailer that attaches `guides/how-to-verify-an-edge.pdf`.
4. Add a privacy line that states how long addresses are kept.
