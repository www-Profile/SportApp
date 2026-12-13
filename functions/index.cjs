'use strict';
// Запускается только на сервере. В VK отправляется тип обращения без данных пользователя.
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { defineSecret } = require('firebase-functions/params');
const { createHash } = require('node:crypto');
const token = defineSecret('SPORTAPP_VK_TOKEN');
const peer = defineSecret('SPORTAPP_VK_PEER_ID');

function notice(path, message) {
    return onDocumentCreated(
        { document: path, secrets: [token, peer], maxInstances: 2, retry: false },
        async (event) => {
            if (!event.data) return;
            const id = peer.value();
            if (!/^[1-9][0-9]{0,15}$/.test(id)) throw Error('Invalid VK recipient');
            const randomId = createHash('sha256').update(event.id).digest().readUInt32BE(0) & 0x7fffffff;
            const response = await fetch('https://api.vk.com/method/messages.send', {
                method: 'POST',
                redirect: 'error',
                signal: AbortSignal.timeout(8000),
                body: new URLSearchParams({
                    access_token: token.value(),
                    peer_id: id,
                    random_id: String(randomId || 1),
                    message,
                    v: '5.199'
                })
            });
            if (!response.ok || !(await response.json()).response) throw Error('VK notification failed');
        }
    );
}
exports.supportNotice = notice(
    'supportMessages/{id}',
    'SportApp. Новое обращение в поддержку. Откройте Firestore.'
);
exports.premiumNotice = notice('premiumRequests/{id}', 'SportApp. Новая заявка Premium. Проверьте оплату вручную.');
