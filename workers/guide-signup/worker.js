/* Stub Cloudflare Worker for the monsterbet.ai guide signup.
   Intentionally does not send email and does not call any paid ESP
   (Rémi does not use Brevo). Wire a provider later (for example
   Resend, Postmark, or Amazon SES) only after approval.
*/
export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || 'https://monsterbet.ai',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') {
      return json({ ok: false, error: 'method_not_allowed' }, 405, cors);
    }

    let body;
    try { body = await request.json(); } catch (e) {
      return json({ ok: false, error: 'invalid_json' }, 400, cors);
    }
    const email = String(body && body.email || '').trim().toLowerCase();
    const consent = !!(body && body.consent);
    const ageConfirmed = !!(body && body.ageConfirmed);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return json({ ok: false, error: 'invalid_email' }, 400, cors);
    }
    if (!consent) return json({ ok: false, error: 'consent_required' }, 400, cors);
    if (!ageConfirmed) return json({ ok: false, error: 'age_confirmation_required' }, 400, cors);

    const record = {
      email: email,
      source: String((body && body.source) || 'verify-an-edge'),
      ts: new Date().toISOString(),
      consent: true,
      ageConfirmed: true
    };

    if (env.LEADS) {
      const key = record.ts + ':' + email;
      await env.LEADS.put(key, JSON.stringify(record));
      return json({ ok: true, delivery: 'stored' }, 200, cors);
    }

    /* No KV binding and no mailer: advertise the gap honestly. */
    return json({
      ok: true,
      delivery: 'not_configured',
      message: 'Lead accepted in this stub only. Bind a KV or D1 namespace named LEADS, then add a mailer. Email is not sent.'
    }, 200, cors);
  }
};

function json(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: Object.assign({ 'Content-Type': 'application/json' }, cors)
  });
}
