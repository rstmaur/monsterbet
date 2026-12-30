/* MonsterBet guide signup -> CyberImpact.
   NOT DEPLOYED. The CyberImpact API key lives only in the Worker secret
   CYBERIMPACT_API_KEY (wrangler secret put CYBERIMPACT_API_KEY) and is never
   sent to the browser. The static site POSTs { firstname, email, consent }.

   Flow: validate -> create the member in group CYBERIMPACT_GROUP_ID
   (POST /members) -> if the email already exists, add that member to the
   group instead (POST /members/{email}/groups) -> record express consent
   (PUT /members/{email}/consent). Uses POST /members, not /members/optins,
   so no confirmation email is sent by this endpoint.
*/
const CI_API = 'https://api.cyberimpact.com';
const DEFAULT_GROUP_ID = '143'; /* CyberImpact group "MonsterBet — Guide NFL" */
const PROD_ORIGINS = ['https://monsterbet.ai', 'https://www.monsterbet.ai'];

function allowedOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  const extra = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const list = PROD_ORIGINS.concat(extra);
  if (list.includes(origin)) return origin;
  /* Local previews only when explicitly enabled on the Worker. */
  if (env.ALLOW_LOCALHOST === '1' && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return origin;
  return PROD_ORIGINS[0];
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': origin,
      'Vary': 'Origin',
      'Cache-Control': 'no-store'
    }
  });
}

function validEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254;
}

async function ci(env, method, path, body) {
  const res = await fetch(CI_API + path, {
    method,
    headers: {
      'Authorization': 'Bearer ' + env.CYBERIMPACT_API_KEY,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return { status: res.status, ok: res.ok, data };
}

export default {
  async fetch(request, env) {
    const origin = allowedOrigin(request, env);
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405, origin);

    if (!env.CYBERIMPACT_API_KEY) return json({ ok: false, error: 'not_configured' }, 503, origin);
    const groupId = String(env.CYBERIMPACT_GROUP_ID || DEFAULT_GROUP_ID);

    let body;
    try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'invalid_json' }, 400, origin); }

    /* Honeypot: bots fill the hidden field. Pretend success, store nothing. */
    if (body && String(body.website || '').trim() !== '') return json({ ok: true, delivery: 'ignored' }, 200, origin);

    const email = String((body && body.email) || '').trim().toLowerCase();
    const firstname = String((body && body.firstname) || '').trim().slice(0, 255);
    const consent = !!(body && body.consent === true);
    const source = String((body && body.source) || 'guide').slice(0, 60);

    if (!firstname) return json({ ok: false, error: 'firstname_required' }, 400, origin);
    if (!validEmail(email)) return json({ ok: false, error: 'invalid_email' }, 400, origin);
    if (!consent) return json({ ok: false, error: 'consent_required' }, 400, origin);

    const key = encodeURIComponent(email);
    let delivery = 'created';

    const created = await ci(env, 'POST', '/members', {
      email,
      firstname,
      groups: groupId,
      language: 'en_ca',
      note: 'MonsterBet guide signup (' + source + '), consent checkbox ticked ' + new Date().toISOString()
    });

    if (created.status === 201 || created.status === 200) {
      delivery = 'created';
    } else {
      /* Most likely the email already exists. Add it to the group instead. */
      const existing = await ci(env, 'GET', '/members/' + key);
      if (existing.status !== 200) {
        return json({ ok: false, error: 'provider_error', provider_status: created.status }, 502, origin);
      }
      const added = await ci(env, 'POST', '/members/' + key + '/groups', { groups: groupId });
      if (!added.ok) return json({ ok: false, error: 'provider_error', provider_status: added.status }, 502, origin);
      delivery = 'existing_added_to_group';
    }

    /* Record express consent (CASL). Best effort: a 422 means the existing
       consent cannot be overridden, which is not a failure for the visitor. */
    const consentRes = await ci(env, 'PUT', '/members/' + key + '/consent', {
      relationType: 'express-consent',
      consentDate: new Date().toISOString().slice(0, 10),
      consentProof: 'monsterbet.ai guide form, consent checkbox, ' + source + ', ' + new Date().toISOString()
    });

    return json({ ok: true, delivery, consent_recorded: consentRes.ok }, 200, origin);
  }
};
