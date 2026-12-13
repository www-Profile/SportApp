'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = f=>fs.readFileSync(f,'utf8');
const html=read('index.html');
const tags=[...html.matchAll(/<script\b[^>]*><\/script>/g)].map(m=>m[0]);
assert.equal(tags.length, (html.match(/<script\b/g)||[]).length);
const local=[];
for (const tag of tags) {
    const path=tag.match(/src="([^"]+)"/)[1];
    if (path.startsWith('https://')) {
        assert.match(tag,/integrity="sha384-/);
        continue;
    }
    assert.ok(!local.includes(path),path);
    local.push(path);
    assert.ok(read('sw.js').includes('"./'+path+'"'),path);
}
assert.equal(local.at(-1),'app.js');
assert.ok(local.indexOf('js/security.js') < local.indexOf('auth-flow.js'));
assert.ok(local.indexOf('firebase-settings.js') < local.indexOf('firebase-config.js'));
assert.ok(local.includes('js/changelog.js'));
assert.doesNotMatch(html,/const releases\b/);
const secrets = /vk1\.[A-Za-z0-9_-]{20,}|\d{7,}:[\w-]{30,}|BEGIN (?:RSA )?PRIVATE KEY|github_pat_[a-zA-Z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{28,}|api\.vk\.com|api\.qrserver\.com/;
for (const f of [...local,'index.html','sw.js','firebase-messaging-sw.js']) {
    const text=read(f);
    if(f.endsWith('.js')) new vm.Script(text,{filename:f});
    assert.ok(!secrets.test(text),'Review '+f);
}
console.log('PASS client checks for',local.length,'local scripts');
