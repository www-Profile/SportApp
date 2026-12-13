'use strict';
// Проверка серверных обработчиков без внешних запросов и настоящих ключей.
const assert = require('node:assert/strict');
const notices = require('../functions/index.cjs');
process.env.SPORTAPP_VK_TOKEN = 'local-test-value';
process.env.SPORTAPP_VK_PEER_ID = '12345';
let sent = 0;
global.fetch = async (target, options) => {
    assert.equal(target, 'https://api.vk.com/method/messages.send');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(options.body.get('access_token'), process.env.SPORTAPP_VK_TOKEN);
    assert.equal(options.body.get('peer_id'), '12345');
    assert.ok(!options.body.toString().includes('user-content'));
    sent++;
    return {ok:true, json:async () => ({response:1})};
};
(async () => {
    for (const fn of Object.values(notices)) {
        await fn.run({id:'local-event',data:{data:() => ({message:'user-content'})}});
    }
    assert.equal(sent,2);
    console.log('PASS two server notifications without user content');
})().catch(err => {console.error(err.message);process.exitCode=1;});
