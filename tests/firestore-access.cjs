// Проверки разрешений только в локальном эмуляторе и только для demo-sportapp.
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const {
    doc,
    setDoc,
    getDoc,
    getDocs,
    collection,
    query,
    where,
    deleteDoc,
    updateDoc,
    writeBatch,
    serverTimestamp: now,
    arrayUnion,
    arrayRemove,
    deleteField,
    setLogLevel
} = require('firebase/firestore');
const fs = require('node:fs');
setLogLevel('silent');
async function main() {
    const env = await initializeTestEnvironment({
        projectId: 'demo-sportapp',
        firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync('firestore.rules', 'utf8') }
    });
    const user = (uid, verified = true) =>
        env.authenticatedContext(uid, { email_verified: verified, email: uid + '@example.com' }).firestore();
    const a = user('alice'),
        b = user('bob'),
        c = user('chris'),
        guest = env.unauthenticatedContext().firestore();
    let count = 0;
    async function check(allow, name, promise) {
        try {
            await (allow ? assertSucceeds : assertFails)(promise);
            count++;
        } catch (error) {
            console.error('Failed:', name);
            throw error;
        }
    }
    const mine = doc(a, 'users/alice'),
        other = doc(b, 'users/alice'),
        state = doc(a, 'accountOnboarding/alice');
    const profile = { displayName: 'Тест', totalXp: 0, premium: false, lastSeenAt: now(), inventory: ['none'] };
    const send = (path, gate, fields) => {
        const batch = writeBatch(a);
        batch.set(doc(a, path), { userId: 'alice', createdAt: now(), ...fields });
        batch.update(state, { [gate]: { id: path.split('/')[1], at: now() } });
        return batch.commit();
    };
    try {
        await env.clearFirestore();
        await check(false, 'anon', getDoc(doc(guest, 'users/alice')));
        await check(false, 'unverified', getDoc(doc(user('new', false), 'users/alice')));
        await check(
            true,
            'signup',
            setDoc(doc(user('alice', false), 'accountOnboarding/alice'), { stage: 'welcome', signupName: 'Тест' })
        );
        await check(false, 'new premium', setDoc(mine, { ...profile, premium: true }));
        await check(false, 'new public email', setDoc(mine, { ...profile, email: 'alice@example.com' }));
        await check(true, 'public profile', setDoc(mine, profile));
        await check(true, 'second user', setDoc(doc(b, 'users/bob'), profile));
        await check(true, 'second onboarding', setDoc(doc(b, 'accountOnboarding/bob'), { stage: 'rules' }));
        await check(true, 'public read', getDoc(other));
        await check(false, 'foreign profile update', updateDoc(other, { displayName: 'Изменено' }));
        await check(false, 'self premium', updateDoc(mine, { premium: true }));
        await check(false, 'public token', updateDoc(mine, { fcmTokens: ['sample'] }));
        await check(
            true,
            'private data',
            updateDoc(state, {
                deviceSessions: { example: {} },
                fcmTokens: ['sample'],
                settings: {},
                customWorkouts: []
            })
        );
        await check(false, 'private read', getDoc(doc(b, 'accountOnboarding/alice')));
        await check(false, 'private update', updateDoc(doc(b, 'accountOnboarding/alice'), { fcmTokens: [] }));
        await check(false, 'private list', getDocs(collection(a, 'accountOnboarding')));
        await check(true, 'accept terms', updateDoc(state, { stage: 'done', rulesVersion: 1, acceptedAt: now() }));
        await env.withSecurityRulesDisabled(async (context) =>
            updateDoc(doc(context.firestore(), 'users/alice'), {
                email: 'alice@example.com',
                fcmTokens: [],
                customWorkouts: []
            })
        );
        await check(
            true,
            'remove legacy fields',
            updateDoc(mine, { email: deleteField(), fcmTokens: deleteField(), customWorkouts: deleteField() })
        );
        const measurement = { userId: 'alice', weight: 71 };
        await check(true, 'measurement', setDoc(doc(a, 'measurements/one'), measurement));
        await check(false, 'foreign measurement', getDoc(doc(b, 'measurements/one')));
        await check(false, 'transfer measurement', updateDoc(doc(a, 'measurements/one'), { userId: 'bob' }));
        const support = {
            userName: 'Тест',
            userEmail: 'alice@example.com',
            userContact: '—',
            subject: 'bug',
            message: 'Тест обращения',
            status: 'new'
        };
        await check(
            false,
            'no gate',
            setDoc(doc(a, 'supportMessages/xx'), { ...support, userId: 'alice', createdAt: now() })
        );
        await check(
            false,
            'oversize',
            send('supportMessages/xx', 'supportGate', { ...support, message: '1'.repeat(1001) })
        );
        await check(true, 'support', send('supportMessages/ok', 'supportGate', support));
        await check(false, 'support repeat', send('supportMessages/again', 'supportGate', support));
        await check(false, 'gate cleared', updateDoc(state, { supportGate: deleteField() }));
        await check(false, 'private contacts', getDoc(doc(b, 'supportMessages/ok')));
        const premium = {
            email: 'alice@example.com',
            displayName: 'Тест',
            tariff: 'monthly',
            tariffLabel: 'Месяц',
            price: 190,
            status: 'pending'
        };
        await check(false, 'price', send('premiumRequests/invalid', 'premiumGate', { ...premium, price: 0 }));
        await check(true, 'premium request', send('premiumRequests/ok', 'premiumGate', premium));
        await check(false, 'premium repeat', send('premiumRequests/again', 'premiumGate', premium));
        await check(false, 'request hidden', getDoc(doc(b, 'premiumRequests/ok')));
        const post = {
            userName: 'Тест',
            workoutTitle: 'Программа',
            imageData: 'data:image/jpeg;base64,QQ==',
            likes: [],
            downloads: 0,
            contentType: 'program',
            programShareLink: false
        };
        await check(false, 'unshared program', send('posts/bad', 'postGate', { ...post, programData: {} }));
        await check(true, 'post', send('posts/one', 'postGate', post));
        await check(false, 'post flood', send('posts/two', 'postGate', post));
        await check(true, 'self like', updateDoc(doc(b, 'posts/one'), { likes: arrayUnion('bob') }));
        await check(false, 'foreign like', updateDoc(doc(a, 'posts/one'), { likes: arrayRemove('bob') }));
        await check(false, 'foreign post', updateDoc(doc(b, 'posts/one'), { userId: 'bob' }));
        await check(true, 'own friends init', updateDoc(mine, { friends: [] }));
        await check(false, 'append without acceptance', updateDoc(other, { friends: ['bob'] }));
        await check(
            true,
            'friend request',
            setDoc(doc(a, 'friendRequests/test'), { from: 'alice', to: 'bob', createdAt: now(), status: 'pending' })
        );
        await check(false, 'redirect request', updateDoc(doc(b, 'friendRequests/test'), { to: 'chris' }));
        const batch = writeBatch(b);
        batch.update(doc(b, 'friendRequests/test'), {
            acceptedAt: now(),
            status: 'accepted',
            senderGoal: 'first',
            newFriend: true
        });
        batch.update(other, { friendReceipt: 'test', friends: arrayUnion('bob') });
        batch.update(doc(b, 'users/bob'), { friends: arrayUnion('alice'), totalXp: 10 });
        batch.set(doc(b, 'notifications/friend'), {
            type: 'friend_accepted',
            requestId: 'test',
            from: 'bob',
            to: 'alice',
            message: 'Новый друг',
            createdAt: now(),
            read: false
        });
        await check(true, 'friend acceptance', batch.commit());
        await check(false, 'notice redirect', updateDoc(doc(a, 'notifications/friend'), { to: 'chris' }));
        await check(true, 'notice read', updateDoc(doc(a, 'notifications/friend'), { read: true }));
        await check(true, 'history event', setDoc(doc(a, 'userEvents/one'), { userId: 'alice' }));
        await check(
            true,
            'history visible',
            getDocs(query(collection(b, 'userEvents'), where('userId', 'in', ['alice'])))
        );
        await check(false, 'history unrelated', getDoc(doc(c, 'userEvents/one')));
        await check(true, 'unfriend', updateDoc(other, { friends: arrayRemove('bob') }));
        const members = { participantIds: ['alice', 'bob'], participants: [{ id: 'alice' }, { id: 'bob' }] };
        await check(
            true,
            'challenge',
            setDoc(doc(a, 'challenges/one'), {
                ...members,
                type: 'count',
                target: 10,
                status: 'pending',
                createdAt: now()
            })
        );
        await check(
            true,
            'challenge invite',
            setDoc(doc(a, 'notifications/invite'), {
                from: 'alice',
                to: 'bob',
                message: 'Вызов',
                type: 'challenge_invite',
                challengeId: 'one',
                createdAt: now(),
                read: false
            })
        );
        await check(false, 'change target', updateDoc(doc(b, 'challenges/one'), { target: 1 }));
        await check(true, 'activate', updateDoc(doc(b, 'challenges/one'), { status: 'active', startedAt: now() }));
        await check(
            true,
            'session',
            setDoc(doc(a, 'trainingSessions/one'), {
                ...members,
                hostId: 'alice',
                status: 'waiting',
                createdAt: now()
            })
        );
        await check(false, 'session outsider', getDoc(doc(c, 'trainingSessions/one')));
        await check(false, 'session host change', updateDoc(doc(b, 'trainingSessions/one'), { hostId: 'bob' }));
        await check(
            true,
            'decline',
            updateDoc(doc(b, 'trainingSessions/one'), { participantIds: ['alice'], status: 'cancelled' })
        );
        await check(false, 'unknown collection', setDoc(doc(a, 'communityGoals/test'), { value: 1 }));
        console.log('PASS:', count, 'Firestore access checks');
    } finally {
        await env.cleanup();
    }
}
main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
});
