'use strict';
// Только для доверенного окружения администратора. Без --apply ничего не изменяет.
const { initializeApp } = require(require.resolve('firebase-admin/app', { paths: [__dirname + '/../functions'] }));
const { getFirestore, FieldValue, FieldPath } = require(
    require.resolve('firebase-admin/firestore', { paths: [__dirname + '/../functions'] })
);
const testing = !!process.env.FIRESTORE_EMULATOR_HOST;
const projectId = testing ? 'demo-sportapp' : 'sportapp-f3e54';
const apply = process.argv.includes('--apply');
const db = getFirestore(initializeApp({ projectId }));
const privateFields = ['settings', 'customWorkouts', 'programProgress', 'myPrograms', 'supportLastSent'];
const legacy = [...privateFields, 'email', 'fcmToken', 'fcmTokens'];
const stats = { profiles: 0, programPosts: 0, skippedProfiles: 0, failed: 0 };
const has = (d, k) => Object.hasOwn(d, k);
const oldProfile = (d) => legacy.some((k) => has(d, k));
const privateProgram = (d) => d.contentType === 'program' && d.programShareLink === false && has(d, 'programData');

async function transfer(tx, snapshot) {
    const uid = snapshot.id;
    const dest = db.collection('accountOnboarding').doc(uid);
    const existing = await tx.get(dest);
    const old = snapshot.data(),
        copy = {},
        remove = {};
    if (!oldProfile(old)) return;
    if (!existing.exists) {
        // Не создаём вымышленное состояние регистрации для незавершённых профилей.
        if (old.profileSetupPending) {
            stats.skippedProfiles++;
            return;
        }
        copy.stage = 'rules';
    }
    for (const key of legacy) {
        if (!has(old, key)) continue;
        if (privateFields.includes(key) && existing.get(key) === undefined) copy[key] = old[key];
        remove[key] = FieldValue.delete();
    }
    if (Object.keys(copy).length) tx.set(dest, copy, { merge: true });
    tx.update(snapshot.ref, remove);
}
async function scan(name, needsUpdate, counter) {
    let cursor = null;
    while (true) {
        let q = db.collection(name).orderBy(FieldPath.documentId()).limit(50);
        if (cursor) q = q.startAfter(cursor);
        const page = await q.get();
        for (const item of page.docs) {
            if (!needsUpdate(item.data())) continue;
            stats[counter]++;
            if (!apply) continue;
            try {
                await db.runTransaction(async (tx) => {
                    const current = await tx.get(item.ref);
                    if (!current.exists || !needsUpdate(current.data())) return;
                    if (name === 'users') return transfer(tx, current);
                    tx.update(current.ref, { programData: FieldValue.delete(), programId: FieldValue.delete() });
                });
            } catch {
                stats.failed++;
            }
        }
        if (page.size < 50) break;
        cursor = page.docs[page.size - 1];
    }
}
(async () => {
    await scan('users', oldProfile, 'profiles');
    await scan('posts', privateProgram, 'programPosts');
    console.log(JSON.stringify({ projectId, apply, ...stats }));
    if (stats.failed || stats.skippedProfiles) process.exitCode = 1;
})().catch((error) => {
    console.error('Ошибка проверки Firestore', error.code || error.name);
    process.exitCode = 1;
});
