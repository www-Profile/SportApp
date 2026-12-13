const project = 'sportapp-f3e54';
const origin = 'https://www-profile.github.io';
const base = 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents/';
const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store'
};
const reply = status => new Response(null, {status, headers});

function subject(auth) {
    try {
        const part = /^Bearer [\w-]+\.([\w-]+)\.[\w-]+$/.exec(auth)?.[1];
        const claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
        if (claims.aud === project && claims.iss === 'https://securetoken.google.com/' + project &&
            claims.email_verified === true && typeof claims.sub === 'string' &&
            /^[\w-]{1,128}$/.test(claims.sub)) return claims.sub;
    } catch { /* malformed bearer */ }
}

async function notify(req, env) {
    const path = new URL(req.url).pathname;
    if (path === '/' && req.method === 'GET') return new Response('SportApp VK Worker');
    const match = /^\/notify\/(supportMessages|premiumRequests)\/([a-zA-Z0-9]{20})$/.exec(path);
    if (!match) return reply(404);
    if (req.headers.get('Origin') !== origin) return reply(403);
    if (req.method === 'OPTIONS') return reply(204);
    if (req.method !== 'POST') return reply(405);
    const authorization = req.headers.get('Authorization');
    const uid = subject(authorization);
    if (!uid) return reply(401);
    if (!env.SPORTAPP_VK_TOKEN || !/^[1-9]\d{0,14}$/.test(env.SPORTAPP_VK_PEER_ID)) return reply(503);

    // Firestore authenticates the original token and enforces owner access on both reads.
    const [, collection, id] = match;
    const support = collection === 'supportMessages';
    const gate = support ? 'supportGate' : 'premiumGate';
    async function read(key, fields) {
        const url = new URL(base + key);
        for (const field of fields) url.searchParams.append('mask.fieldPaths', field);
        const res = await fetch(url, {headers: {authorization}, redirect: 'error', cache: 'no-store'});
        if (res.ok) return res.json();
        if (![401,403,404].includes(res.status)) throw Error('Firestore unavailable');
    }
    const doc = await read(collection + '/' + id, ['userId','createdAt','status']);
    const f = doc?.fields;
    const created = f?.createdAt?.timestampValue;
    const age = Date.now() - Date.parse(created);
    if (f?.userId?.stringValue !== uid || f.status?.stringValue !== (support ? 'new' : 'pending') ||
        !(age >= -5000 && age <= 300000) ||
        !(Math.abs(Date.parse(doc.createTime) - Date.parse(created)) <= 5000)) return reply(403);
    const state = await read('accountOnboarding/' + uid, [gate]);
    const entry = state?.fields?.[gate]?.mapValue?.fields;
    if (entry?.id?.stringValue !== id || entry.at?.timestampValue !== created) return reply(403);

    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path));
    const randomId = (new DataView(hash).getUint32(0) & 0x7fffffff) || 1;
    const res = await fetch('https://api.vk.com/method/messages.send', {
        method: 'POST', redirect: 'error',
        body: new URLSearchParams({
            access_token: env.SPORTAPP_VK_TOKEN, peer_id: env.SPORTAPP_VK_PEER_ID,
            v: '5.199', random_id: String(randomId),
            message: support ? 'SportApp — новое обращение в поддержку.' : 'SportApp — новая заявка на Premium.'
        })
    });
    const data = res.ok && await res.json();
    return reply(Number.isSafeInteger(data.response) && data.response > 0 ? 204 : 502);
}

export default {
    async fetch(req, env) {
        try { return await notify(req, env); }
        catch { return reply(502); }
    }
};
