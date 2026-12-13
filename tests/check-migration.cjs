const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
const db = getFirestore(initializeApp({ projectId: 'demo-sportapp' }));
const run = (...args) =>
    JSON.parse(execFileSync(process.execPath, ['admin/privacy.cjs', ...args], { encoding: 'utf8' }));
(async () => {
    const old = db.doc('users/check'),
        state = db.doc('accountOnboarding/check'),
        post = db.doc('posts/legacy');
    await old.set({
        customWorkouts: [1],
        settings: { theme: 'dark' },
        fcmTokens: ['sample'],
        email: 'test@example.com',
        totalXp: 33
    });
    await state.set({ stage: 'welcome', settings: { theme: 'light' } });
    await post.set({ contentType: 'program', programShareLink: false, programData: { example: 1 } });
    assert.ok(run().profiles >= 1);
    assert.ok((await old.get()).get('email'));
    assert.equal(run('--apply').failed, 0);
    assert.deepEqual((await old.get()).data(), { totalXp: 33 });
    assert.deepEqual((await state.get()).data(), {
        stage: 'welcome',
        settings: { theme: 'light' },
        customWorkouts: [1]
    });
    assert.equal((await post.get()).get('programData'), undefined);
    assert.equal(run().profiles, 0);
    console.log('PASS migration, dry run and repeat run');
})().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
});
