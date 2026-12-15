// ===================ОФЛАЙН-ОЧЕРЕДЬ ===================
const PENDING_KEY = 'pendingWorkouts';

function getPendingWorkouts() {
    return JSON.parse(localStorage.getItem(accountKey(PENDING_KEY))) || [];
}

function savePendingWorkouts(workouts) {
    localStorage.setItem(accountKey(PENDING_KEY), JSON.stringify(workouts));
}

function addPendingWorkout(workoutData) {
    const pending = getPendingWorkouts();
    workoutData._localId = Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    if (!workoutData.category) workoutData.category = 'Без категории';
    workoutData.icon = workoutData.icon || null;
    pending.push(workoutData);
    savePendingWorkouts(pending);
}

function removePendingWorkout(localId) {
    let pending = getPendingWorkouts();
    pending = pending.filter((w) => w._localId !== localId);
    savePendingWorkouts(pending);
}

async function syncPendingWorkouts() {
    const owner = firebase.auth().currentUser?.uid;
    const pending = getPendingWorkouts();
    if (pending.length === 0) return;
    const user = await getFirebaseUser();
    if (!user) {
        console.warn('Пользователь не авторизован, синхронизация отложена');
        return;
    }
    let syncedIds = [];

    for (const workout of pending) {
        if (user.uid !== owner || firebase.auth().currentUser?.uid !== owner) return;
        try {
            const result = await saveWorkoutToFirestore(user.uid, {
                title: workout.title,
                date: workout.date,
                durationSeconds: workout.durationSeconds,
                exercises: workout.exercises,
                xpEarned: workout.xpEarned,
                category: workout.category || 'Без категории',
                icon: workout.icon || null
            });
            if (result.success) {
                const profileResult = await getUserProfile(user.uid);
                if (profileResult.success) {
                    const currentXp = profileResult.data.totalXp || 0;
                    await updateUserProfile(user.uid, { totalXp: currentXp + workout.xpEarned });
                }
                syncedIds.push(workout._localId);
            } else {
                console.warn('Ошибка синхронизации тренировки:', result.error);
            }
        } catch (e) {
            console.warn('Ошибка синхронизации, повторим позже:', e);
        }
    }
    if (owner !== firebase.auth().currentUser?.uid) return;
    if (syncedIds.length > 0) {
        let pendingAfter = getPendingWorkouts();
        pendingAfter = pendingAfter.filter((w) => !syncedIds.includes(w._localId));
        savePendingWorkouts(pendingAfter);
        showToast(`✅ Синхронизировано ${syncedIds.length} тренировок`);
    }
}

// ===================FIREBASE ===================
function getFirebaseUser() {
    return new Promise((resolve) => {
        const unsubscribe = firebase.auth().onAuthStateChanged((user) => {
            unsubscribe();
            resolve(user?.emailVerified ? user : null);
        });
    });
}

// =================== СИНХРОНИЗАЦИЯ С FIRESTORE ===================

const privateFields = ['customWorkouts', 'settings', 'myPrograms', 'programProgress', 'supportLastSent'];

async function syncSaveToFirestore(fieldName, value) {
    const user = firebase.auth().currentUser;
    if (!user?.emailVerified) return;
    const collection = privateFields.includes(fieldName) ? 'accountOnboarding' : 'users';
    try {
        await firebase
            .firestore()
            .collection(collection)
            .doc(user.uid)
            .update(fieldName === 'settings' && value && typeof value === 'object'
                ? Object.fromEntries(Object.entries(value).map(([key, item]) => ['settings.' + key, item]))
                : { [fieldName]: value });
    } catch (error) {
        console.warn('Изменения не синхронизированы', error.code);
    }
}

async function syncLoadFromFirestore(fieldName) {
    const user = await getFirebaseUser();
    if (!user) return null;
    if (privateFields.includes(fieldName)) {
        try {
            const doc = await firebase.firestore().collection('accountOnboarding').doc(user.uid).get();
            if (doc.get(fieldName) !== undefined) return doc.get(fieldName);
            // До переноса старых профилей читаем прежнее поле только у владельца.
        } catch (error) {
            console.warn('Личные данные недоступны', error.code);
            return null;
        }
    }
    // ★ Сначала ищем в кэше профиля — если он уже загружен, читаем оттуда
    const cached = Cache.getProfile(user.uid);
    if (cached && cached[fieldName] !== undefined) {
        return cached[fieldName];
    }

    try {
        const doc = await firebase.firestore().collection('users').doc(user.uid).get();
        if (doc.exists) {
            const data = doc.data();
            // ★ Кэшируем весь документ — следующие вызовы пойдут из памяти
            Cache.setProfile(user.uid, data);
            return data[fieldName] !== undefined ? data[fieldName] : null;
        }
        return null;
    } catch (error) {
        console.error(`❌ Ошибка загрузки ${fieldName}:`, error);
        return null;
    }
}

/**
 * Универсальный хелпер: загрузить с fallback на localStorage
 * @param {string} firestoreField — имя поля в Firestore
 * @param {string} localStorageKey — ключ в localStorage
 * @param {*} defaultValue — что вернуть, если нигде нет
 */
async function syncLoadWithFallback(firestoreField, localStorageKey, defaultValue = null) {
    const owner = firebase.auth().currentUser?.uid;
    // 1. Пробуем из Firestore
    const fromFirestore = await syncLoadFromFirestore(firestoreField);
    if (!owner || owner !== firebase.auth().currentUser?.uid) return defaultValue;
    if (fromFirestore !== null) {
        // Обновляем localStorage как кэш
        if (typeof fromFirestore === 'object') {
            localStorage.setItem(localStorageKey, JSON.stringify(fromFirestore));
        } else {
            localStorage.setItem(localStorageKey, String(fromFirestore));
        }
        return fromFirestore;
    }

    // 2. Fallback на localStorage
    const fromLocal = localStorage.getItem(localStorageKey);
    if (fromLocal !== null) {
        // ★★★ ПЕРЕНОСИМ В FIRESTORE — но НЕ ЖДЁМ завершения ★★★
        // Пожарная запись: главное — вернуть данные сейчас, синхронизация не критична
        (async () => {
            try {
                let parsed = fromLocal;
                if (fromLocal.startsWith('{') || fromLocal.startsWith('[')) {
                    parsed = JSON.parse(fromLocal);
                } else if (fromLocal === 'true' || fromLocal === 'false') {
                    parsed = fromLocal === 'true';
                }
                await syncSaveToFirestore(firestoreField, parsed);
            } catch (e) {}
        })();

        return fromLocal;
    }

    return defaultValue;
}

// ===================ПРОФИЛЬ ===================
async function getUserProfile(userId, options = {}) {
    // 1. Кэш
    if (!options.force) {
        const cached = Cache.getProfile(userId);
        if (cached) return { success: true, data: cached };
    }

    // ★ ДЕДУПЛИКАЦИЯ: если запрос уже летит — ждём его
    if (Cache.inflightProfiles.has(userId)) {
        return Cache.inflightProfiles.get(userId);
    }

    const promise = (async () => {
        try {
            const doc = await firebase.firestore().collection('users').doc(userId).get();
            if (doc.exists) {
                const data = doc.data();
                Cache.setProfile(userId, data);
                return { success: true, data };
            }
            return { success: false, error: 'Профиль не найден' };
        } catch (error) {
            console.error('Ошибка получения профиля:', error);
            showToast('❌ Не удалось загрузить профиль. Проверьте интернет.');
            return { success: false, error: error.message };
        } finally {
            // ★ ВСЕГДА очищаем — даже при ошибке
            Cache.inflightProfiles.delete(userId);
        }
    })();

    Cache.inflightProfiles.set(userId, promise);
    return promise;
}

async function getProfilesBatch(userIds) {
    const result = {};
    const missing = [];

    for (const id of userIds) {
        const cached = Cache.getProfile(id);
        if (cached) result[id] = cached;
        else missing.push(id);
    }

    if (missing.length === 0) return result;

    try {
        const db = firebase.firestore();
        const CHUNK = 10;

        for (let i = 0; i < missing.length; i += CHUNK) {
            const chunk = missing.slice(i, i + CHUNK);

            // Firestore supports document ID queries for a batch of profiles.
            const snaps = (
                await db.collection('users').where(firebase.firestore.FieldPath.documentId(), 'in', chunk).get()
            ).docs;

            snaps.forEach((snap) => {
                if (snap.exists) {
                    const data = snap.data();
                    result[snap.id] = data;
                    Cache.setProfile(snap.id, data);
                }
            });
        }
    } catch (e) {
        console.warn('⚠️ getProfilesBatch:', e);
    }

    return result;
}

async function updateUserProfile(userId, updates) {
    const before = Number.isFinite(updates.totalXp) ? Cache.getProfile(userId) : null;
    try {
        await firebase.firestore().collection('users').doc(userId).update(updates);
        Cache.clearProfile(userId); // ← инвалидация
        if (before) {
            const level = getCurrentLevel(updates.totalXp);
            if (level.id > getCurrentLevel(before.totalXp || 0).id) {
                queueMicrotask(() => onLevelEarned(userId, level));
            }
        }
        return { success: true };
    } catch (error) {
        console.error('Ошибка обновления профиля:', error);
        showToast('❌ Не удалось обновить профиль. Попробуйте позже.');
        return { success: false, error: error.message };
    }
}

async function saveUserProfile(userId, data) {
    try {
        await firebase.firestore().collection('users').doc(userId).set(data, { merge: true });
        Cache.clearProfile(userId); // ← инвалидация
        return { success: true };
    } catch (error) {
        console.error('Ошибка сохранения профиля:', error);
        showToast('❌ Не удалось сохранить профиль. Попробуйте позже.');
        return { success: false, error: error.message };
    }
}

async function syncUserProfile() {
    const user = await getFirebaseUser();
    if (!user) return { success: false, error: 'Пользователь не авторизован' };
    const profileResult = await getUserProfile(user.uid);
    if (!profileResult.success) {
        const newProfile = {
            displayName: user.displayName || 'Пользователь',
            avatar: 'bodybuilding',
            level: 1,
            totalXp: 0,
            createdAt: new Date().toISOString(), // ← ЗАПЯТАЯ!
            tutorialCompleted: false
        };
        await saveUserProfile(user.uid, newProfile);
        return { success: true, data: newProfile, isNew: true };
    }
    return { success: true, data: profileResult.data, isNew: false };
}

// ===================ТРЕНИРОВКИ В FIRESTORE ===================
async function saveWorkoutToFirestore(userId, workoutData) {
    try {
        const docRef = await firebase
            .firestore()
            .collection('workouts')
            .add({
                userId,
                title: workoutData.title,
                date: workoutData.date || new Date().toISOString(),
                durationSeconds: workoutData.durationSeconds || 0,
                exercises: workoutData.exercises || [],
                xpEarned: workoutData.xpEarned || 0,
                category: workoutData.category || 'Без категории',
                icon: workoutData.icon || null,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
        Cache.clearWorkouts(userId); // ← инвалидация
        window.dispatchEvent(new CustomEvent('weekly-saved', { detail: { uid: userId, workout: { ...workoutData, id: docRef.id } } }));
        return { success: true, id: docRef.id };
    } catch (error) {
        console.error('Ошибка сохранения тренировки:', error);
        showToast('❌ Не удалось сохранить тренировку. Проверьте интернет.');
        return { success: false, error: error.message };
    }
}

async function deleteWorkoutFromFirestore(workoutId) {
    try {
        await firebase.firestore().collection('workouts').doc(workoutId).delete();
        // userId неизвестен — сбросим кэш для текущего пользователя
        const user = await getFirebaseUser();
        if (user) Cache.clearWorkouts(user.uid);
        return { success: true };
    } catch (error) {
        console.error('Ошибка удаления тренировки:', error);
        showToast('❌ Не удалось удалить тренировку. Попробуйте позже.');
        return { success: false, error: error.message };
    }
}

async function getUserWorkoutsFromFirestore(userId, options = {}) {
    // 1. Кэш
    if (!options.force) {
        const cached = Cache.getWorkouts(userId);
        if (cached) return { success: true, data: cached };
    }

    // ★ ДЕДУПЛИКАЦИЯ: если запрос уже летит — ждём его
    if (Cache.inflightWorkouts.has(userId)) {
        return Cache.inflightWorkouts.get(userId);
    }

    const promise = (async () => {
        // 2. Сеть
        try {
            const workouts = [];
            const query = firebase.firestore().collection('workouts').where('userId', '==', userId);
            await scanPages(query.orderBy('date', 'desc'), (doc) => workouts.push({ ...doc.data(), id: doc.id }));
            Cache.setWorkouts(userId, workouts);
            window.dispatchEvent(new CustomEvent('weekly-history', { detail: { uid: userId, data: workouts } }));
            return { success: true, data: workouts };
        } catch (error) {
            console.error('Ошибка получения тренировок:', error);

            // Fallback — без orderBy (нет индекса)
            if (error.code === 'failed-precondition' && error.message.includes('index')) {
                console.warn('⚠️ Нет индекса — запрос без сортировки');
                try {
                    const arr = [];
                    const query = firebase.firestore().collection('workouts').where('userId', '==', userId);
                    await scanPages(query, (doc) => arr.push({ ...doc.data(), id: doc.id }));
                    arr.sort((a, b) => new Date(b.date) - new Date(a.date));
                    Cache.setWorkouts(userId, arr);
                window.dispatchEvent(new CustomEvent('weekly-history', { detail: { uid: userId, data: arr } }));
                    return { success: true, data: arr };
                } catch (e2) {
                    console.error('❌ Fallback тоже упал:', e2);
                    return { success: false, error: e2.message };
                }
            }

            showToast('❌ Не удалось загрузить тренировки. Проверьте интернет.');
            return { success: false, error: error.message };
        } finally {
            // ★ ВСЕГДА очищаем — даже при ошибке
            Cache.inflightWorkouts.delete(userId);
        }
    })();

    Cache.inflightWorkouts.set(userId, promise);
    return promise;
}

// ===================ОФЛАЙН МОДАЛКА ===================
function showOfflineModal() {
    openModal('offlineModal');
}

function closeOfflineModal() {
    closeModal('offlineModal');
    const loadingPage = document.getElementById('page-loading');
    if (loadingPage && loadingPage.classList.contains('page-active')) {
        enterApp();
    }
}

window.addEventListener('offline', function () {
    const loadingPage = document.getElementById('page-loading');
    if (loadingPage && loadingPage.classList.contains('page-active')) return;
    const isInApp =
        document.getElementById('page-workouts').classList.contains('page-active') ||
        document.getElementById('page-stats').classList.contains('page-active') ||
        document.getElementById('page-profile').classList.contains('page-active');
    if (!isInApp) return;
    if (!isOfflineModalShown) {
        showOfflineModal();
        isOfflineModalShown = true;
    }
});

window.addEventListener('online', function () {
    closeOfflineModal();
    isOfflineModalShown = false;
    if (typeof syncPendingWorkouts === 'function') syncPendingWorkouts();
});

// Область данных конкретного аккаунта на общем устройстве.
const legacyWorkoutOwner = (() => {
    try {
        return JSON.parse(localStorage.getItem('sportapp.deviceSession.v1'))?.uid;
    } catch {
        return null;
    }
})();
function accountKey(key, uid = firebase.auth().currentUser?.uid) {
    return 'sportapp.user.' + (uid || 'guest') + '.' + key;
}
function adoptLocalWorkouts(uid) {
    if (!uid || legacyWorkoutOwner !== uid) return;
    for (const key of ['myCustomWorkouts', MY_PROGRAMS_KEY, PROGRAM_PROGRESS_KEY, PENDING_KEY]) {
        const previous = localStorage.getItem(key);
        if (previous != null && !localStorage.getItem(accountKey(key, uid))) {
            localStorage.setItem(accountKey(key, uid), previous);
            localStorage.removeItem(key);
        }
    }
}
function clearAccountCache(uid, deleting) {
    const prefix = accountKey('', uid);
    const progressKeys = new Set([
        'statsLayout',
        'workoutsLayout',
        'worldStatsLayout',
        'blocksState',
        'userXp',
        'sportapp_daily_progress',
        'sportapp_daily_tasks',
        'sportapp_daily_date',
        'sportapp_tasks',
        'sportapp_monthly_badges',
        'notificationsSeen',
        'lastVisitDate',
        'lastWorldRank',
        'lastFriendsRank',
        'sportapp_workouts_count',
        'sportapp_premium_offer_shown'
    ]);
    for (const key of Object.keys(localStorage)) {
        if (
            progressKeys.has(key) ||
            (key.startsWith(prefix) &&
                (deleting ||
                    [PROGRAM_PROGRESS_KEY, PENDING_KEY, DOWNLOADED_POSTS_KEY].includes(key.slice(prefix.length))))
        ) {
            localStorage.removeItem(key);
        }
    }
    for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
    if (deleting) localStorage.removeItem('sportapp.deviceSession.v1');
}

// При старых правилах перенос может быть отклонён. Операция атомарная и не блокирует вход.
// Токен регистрируется самим устройством заново. Почта остаётся в Firebase Auth.
async function migratePrivateProfile(uid) {
    if (!(await hasPrivacyRules())) return;
    const db = firebase.firestore();
    const profile = db.collection('users').doc(uid),
        personal = db.collection('accountOnboarding').doc(uid);
    const keys = [...privateFields, 'email', 'fcmToken', 'fcmTokens'];
    await db.runTransaction(async (tx) => {
        const doc = await tx.get(profile);
        if (!doc.exists || !keys.some((key) => doc.get(key) !== undefined)) return;
        const state = await tx.get(personal);
        if (!state.exists || firebase.auth().currentUser?.uid !== uid) return;
        const copy = {},
            remove = {};
        for (const key of keys) {
            if (doc.get(key) === undefined) continue;
            if (privateFields.includes(key) && state.get(key) === undefined) copy[key] = doc.get(key);
            remove[key] = firebase.firestore.FieldValue.delete();
        }
        if (Object.keys(copy).length) tx.update(personal, copy);
        tx.update(profile, remove);
    });
    Cache.clearProfile(uid);
}
