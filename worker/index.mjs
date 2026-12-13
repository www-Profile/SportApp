const project = 'sportapp-f3e54';
const origin = 'https://www-profile.github.io';
const base = 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents/';
const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Cache-Control': 'no-store'
};
const reply = (status, code = null) => new Response(code, {status, headers});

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
    const check = path.startsWith('/check/');
    const match = /^\/(?:notify|check)\/(supportMessages|premiumRequests)\/([a-zA-Z0-9]{20})$/.exec(path);
    if (!match) return reply(404);
    if (req.headers.get('Origin') !== origin) return reply(403);
    if (req.method === 'OPTIONS') return reply(204);
    if (req.method !== (check ? 'GET' : 'POST')) return reply(405);
    const authorization = req.headers.get('Authorization');
    const uid = subject(authorization);
    if (!uid) return reply(401, "AUTH");
    if (!env.SPORTAPP_VK_TOKEN || !/^[1-9]\d{0,14}$/.test(env.SPORTAPP_VK_PEER_ID)) return reply(503, "CONFIG");

    // Firestore authenticates the original token and enforces owner access on both reads.
    const [, collection, id] = match;
    const support = collection === 'supportMessages';
    const gate = support ? 'supportGate' : 'premiumGate';
    async function read(key, fields) {
        const url = new URL(base + key);
        for (const field of fields) url.searchParams.append('mask.fieldPaths', field);
        const stage = key.startsWith('accountOnboarding/') ? 'GATE_' : 'DOCUMENT_';
        let res;
        try {
            res = await fetch(url.href, {headers: {authorization}, redirect: 'manual'});
        } catch { throw reply(502, stage + 'CONNECTION'); }
        // Reject redirects without forwarding the bearer to another URL.
        if (!res.ok) throw reply(502, stage + res.status);
        try { return await res.json(); }
        catch { throw reply(502, stage + 'JSON'); }
    }
    const doc = await read(collection + '/' + id, ['userId','createdAt','status']);
    const f = doc?.fields;
    const created = f?.createdAt?.timestampValue;
    const age = Date.now() - Date.parse(created);
    if (f?.userId?.stringValue !== uid || f.status?.stringValue !== (support ? 'new' : 'pending') ||
        !(age >= -5000 && age <= (check ? 86400000 : 300000)) ||
        !(Math.abs(Date.parse(doc.createTime) - Date.parse(created)) <= 5000)) return reply(403, 'DOCUMENT_STATE');
    const state = await read('accountOnboarding/' + uid, [gate]);
    const entry = state?.fields?.[gate]?.mapValue?.fields;
    if (entry?.id?.stringValue !== id || entry.at?.timestampValue !== created) return reply(403, 'GATE_MISMATCH');

    // Read-only diagnostic. Never return the conversation, tokens or VK error parameters.
    async function vk(method, params) {
        try {
            const res = await fetch('https://api.vk.com/method/' + method, {
                method: 'POST', redirect: 'manual',
                body: new URLSearchParams({access_token: env.SPORTAPP_VK_TOKEN.trim(), v: '5.199', ...params})
            });
            if (!res.ok) throw reply(502, 'VK_HTTP_' + res.status);
            const data = await res.json();
            if (Number.isInteger(data?.error?.error_code)) throw reply(502, 'VK_' + data.error.error_code);
            return data?.response;
        } catch (e) {
            throw e instanceof Response ? e : reply(502, 'VK_CONNECTION');
        }
    }
    if (check) {
        const result = await vk('messages.getConversationsById', {peer_ids: env.SPORTAPP_VK_PEER_ID});
        const item = result?.items?.[0];
        if (!item) return reply(200, 'VK_NO_DIALOG');
        const allowed = item.can_write?.allowed;
        return reply(200, allowed === true || allowed === 1 ? 'VK_WRITE_ALLOWED' :
            allowed === false || allowed === 0 ? 'VK_WRITE_DENIED' : 'VK_WRITE_UNKNOWN');
    }

    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path));
    const randomId = (new DataView(hash).getUint32(0) & 0x7fffffff) || 1;
    const result = await vk('messages.send', {
        peer_id: env.SPORTAPP_VK_PEER_ID, random_id: String(randomId),
        message: support ? 'SportApp — новое обращение в поддержку.' : 'SportApp — новая заявка на Premium.'
    });
    return Number.isSafeInteger(result) && result > 0 ? reply(204) : reply(502, 'VK_RESPONSE');
}

export default {
    async fetch(req, env) {
        try { return await notify(req, env); }
        catch (e) { return e instanceof Response ? e : reply(502, 'WORKER_ERROR'); }
    }
};
