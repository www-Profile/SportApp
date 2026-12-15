// текущий период

// ===================СОВМЕСТНЫЕ ТРЕНИРОВКИ ===================
let currentSessionId = null;
let isHost = false;
let sessionListener = null;
let inviteListener = null;
let coopExercises = [];
let sessionData = null;
let coopStarted = false;
let finishPageShown = false;
// ===================СОВМЕСТНЫЕ ТРЕНИРОВКИ ===================
const SESSION_MAX_AGE_HOURS = 6; // Максимальное время жизни сессии в часах
const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_HOURS * 60 * 60 * 1000; // в миллисекундах

// =================== ЛОГИРОВАНИЕ ДЛЯ СОВМЕСТНЫХ ТРЕНИРОВОК ===================
function logCoopState(label) {
    const user = firebase.auth().currentUser;
    const currentUserId = user ? user.uid : null;

    if (sessionData && sessionData.participants) {
        sessionData.participants.forEach((p) => {
            const isMe = p.id === currentUserId;
            const progress = sessionData.participantProgress?.[p.id] || 0;
            const finished = sessionData.participantFinished?.[p.id] || false;
            const time = sessionData.participantFinishedSeconds?.[p.id] || 0;
            const xp = sessionData.participantXp?.[p.id] || 0;
            const ready = sessionData.participantReady?.[p.id] || false;
        });
    } else {
        console.warn('  ⚠️ sessionData.participants отсутствует');
    }
    const allFinished =
        sessionData?.participants?.every((p) => sessionData.participantFinished?.[p.id] === true) || false;
}

// =================== ПРОВЕРКА ВРЕМЕНИ СЕССИИ ===================
function isSessionExpired(createdAt) {
    if (!createdAt) return false;
    const createdTime = createdAt.seconds ? createdAt.seconds * 1000 : new Date(createdAt).getTime();
    const now = Date.now();
    const age = now - createdTime;
    const expired = age > SESSION_MAX_AGE_MS;
    if (expired) {
    }
    return expired;
}

async function deleteSessionIfExpired(sessionId, docData) {
    if (!sessionId) return false;
    if (isSessionExpired(docData?.createdAt)) {
        try {
            await firebase.firestore().collection('trainingSessions').doc(sessionId).delete();

            // Удаляем уведомления
            const snapshot = await firebase
                .firestore()
                .collection('notifications')
                .where('from', '==', firebase.auth().currentUser.uid)
                .where('sessionId', '==', sessionId)
                .get();
            const batch = firebase.firestore().batch();
            snapshot.forEach((doc) => batch.delete(doc.ref));
            await batch.commit();

            return true;
        } catch (error) {
            console.error('❌ Ошибка удаления просроченной сессии:', error);
            return false;
        }
    }
    return false;
}

// =================== ФУНКЦИИ ДЛЯ СОВМЕСТНЫХ ТРЕНИРОВОК ===================
window.cancelInvite = async function () {
    if (!currentSessionId) return;
    try {
        await firebase.firestore().collection('trainingSessions').doc(currentSessionId).delete();

        const snapshot = await firebase
            .firestore()
            .collection('notifications')
            .where('from', '==', firebase.auth().currentUser.uid)
            .where('sessionId', '==', currentSessionId)
            .where('type', '==', 'train_invite')
            .get();
        const batch = firebase.firestore().batch();
        snapshot.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();

        if (sessionListener) {
            sessionListener();
            sessionListener = null;
        }
        currentSessionId = null;
        isHost = false;
        showToast('❌ Приглашение отменено');
        window.navigateTo('workouts');
        document.getElementById('bottomNav').style.display = 'block';
    } catch (error) {
        showToast('❌ Не удалось отменить приглашение');
    }
};

function setupInviteListener(user) {
    if (inviteListener) inviteListener();
    inviteListener = null;
    if (!user) return;

    const db = firebase.firestore();
    const modalId = 'incomingWorkoutModal';
    let modal = document.getElementById(modalId);

    // Берём оформление прямо из существующей модалки вызова.
    if (!modal) {
        const original = document.getElementById('incomingChallengeModal');
        modal = original.cloneNode(true);
        modal.id = modalId;

        modal.querySelectorAll('[id]').forEach((el) => {
            el.id = el.id.replace('incomingChallenge', 'incomingWorkout');
        });
        modal.querySelectorAll('[onclick]').forEach((el) => {
            el.removeAttribute('onclick');
        });

        modal.classList.remove('modal-overlay-visible', 'modal-overlay-closing');
        modal.style.display = 'none';
        modal.querySelector('.modal-title').textContent = 'Приглашение на тренировку';
        modal.querySelector('.item-icon span').textContent = '🏋️';
        original.after(modal);
    }

    const yes = modal.querySelector('.btn-primary');
    const no = modal.querySelector('.btn-secondary');
    let pending = [];
    let active = null;
    let timer;
    let stopped = false;

    function dismiss() {
        if (active?.shown) closeModal(modalId);
        active = null;
    }

    async function showNext() {
        clearTimeout(timer);
        if (stopped || active || !pending.length) return;

        // Если открыт вызов или идёт тренировка, приглашение ждёт своей очереди.
        if (!Challenges._canShowChallengeModal()) {
            timer = setTimeout(showNext, 1000);
            return;
        }

        const note = pending[0];
        const data = note.data();
        const item = { id: note.id, shown: false, busy: false };
        active = item;

        try {
            const ref = data.sessionId && db.collection('trainingSessions').doc(data.sessionId);
            const snap = ref ? await ref.get() : null;
            if (active !== item) return;

            const session = snap?.data();
            if (!workoutInviteIsValid(session)) {
                if (!snap?.metadata.fromCache) {
                    const batch = db.batch();
                    batch.delete(note.ref);
                    if (session && isSessionExpired(session.createdAt)) batch.delete(ref);
                    await batch.commit();
                }
            } else if (Challenges._canShowChallengeModal()) {
                const count = session.totalExercises || session.exercises?.length;

                modal.querySelector('#incomingWorkoutText').textContent =
                    `${data.fromName || 'Пользователь'} приглашает вас на совместную тренировку!`;
                modal.querySelector('.item-title').textContent =
                    session.workoutTitle || data.workoutTitle || 'Совместная тренировка';
                modal.querySelector('.item-desc').textContent = count
                    ? `${count} ${declOfNum(count, ['упражнение', 'упражнения', 'упражнений'])}`
                    : 'Тренировка с другом';

                yes.disabled = no.disabled = false;
                yes.onclick = () => respond(true);
                no.onclick = () => respond(false);
                item.shown = true;
                openModal(modalId);
                return;
            }
        } catch (error) {
            console.warn('Не удалось загрузить приглашение', error);
        }

        if (active === item) {
            active = null;
            timer = setTimeout(showNext, 1500);
        }

        async function respond(accept) {
            if (active !== item || item.busy) return;
            item.busy = true;
            yes.disabled = no.disabled = true;

            try {
                const joined = await answerWorkoutInvite(user, note, accept);
                if (stopped || firebase.auth().currentUser?.uid !== user.uid) return;

                pending = pending.filter((doc) => doc.id !== note.id);
                dismiss();

                if (joined) {
                    currentSessionId = data.sessionId;
                    isHost = false;
                    coopStarted = false;
                    finishPageShown = false;
                    sessionData = joined;
                    window.navigateTo('training-waiting');
                    listenSession(data.sessionId);
                    showToast('✅ Вы присоединились к тренировке');
                } else if (accept) {
                    showToast('Приглашение больше не действует');
                }
            } catch (error) {
                if (active !== item) return;
                item.busy = false;
                yes.disabled = no.disabled = false;
                showToast('Не удалось ответить. Попробуйте ещё раз.');
                if (!pending.some((doc) => doc.id === note.id)) dismiss();
            }

            showNext();
        }
    }

    const unsubscribe = db
        .collection('notifications')
        .where('to', '==', user.uid)
        .where('type', '==', 'train_invite')
        .where('read', '==', false)
        .onSnapshot((snapshot) => {
            if (stopped) return;
            pending = snapshot.docs;

            // Отправитель отменил приглашение или пользователь ответил с другого устройства.
            if (active && !active.busy && !pending.some((doc) => doc.id === active.id)) {
                dismiss();
            }
            showNext();
        });

    inviteListener = () => {
        stopped = true;
        unsubscribe();
        clearTimeout(timer);
        dismiss();
    };
}

function workoutInviteIsValid(session) {
    return (
        session &&
        !isSessionExpired(session.createdAt) &&
        !['completed', 'cancelled'].includes(session.status) &&
        (session.participants || []).some((p) => !session.participantFinished?.[p.id])
    );
}

async function answerWorkoutInvite(user, note, accept) {
    const db = firebase.firestore();
    const ref = db.collection('trainingSessions').doc(note.data().sessionId);

    return db.runTransaction(async (tx) => {
        const invite = (await tx.get(note.ref)).data();
        if (!invite || invite.read || invite.to !== user.uid || invite.sessionId !== ref.id) {
            return null;
        }

        const session = (await tx.get(ref)).data();
        tx.update(note.ref, { read: true });
        if (!workoutInviteIsValid(session)) return null;

        const members = session.participants || [];

        if (!accept) {
            const rest = members.filter((p) => p.id !== user.uid);
            if (rest.length === members.length) return null;

            const update = {
                participants: rest,
                participantIds: rest.map((p) => p.id)
            };
            if (rest.every((p) => p.id === session.hostId)) update.status = 'cancelled';
            tx.update(ref, update);
            return null;
        }

        const me = { id: user.uid, name: user.displayName || 'Пользователь' };
        const participants = members.some((p) => p.id === me.id)
            ? members.map((p) => (p.id === me.id ? { ...p, name: me.name } : p))
            : [...members, me];

        tx.update(ref, {
            participants,
            participantIds: firebase.firestore.FieldValue.arrayUnion(user.uid),
            [`participantReady.${user.uid}`]: true,
            [`participantProgress.${user.uid}`]: session.participantProgress?.[user.uid] ?? 0,
            [`participantFinished.${user.uid}`]: session.participantFinished?.[user.uid] ?? false,
            [`participantFinishedSeconds.${user.uid}`]: session.participantFinishedSeconds?.[user.uid] ?? null,
            [`participantXp.${user.uid}`]: session.participantXp?.[user.uid] ?? 0
        });

        return { ...session, participants };
    });
}

// =================== ИСПРАВЛЕННАЯ ФУНКЦИЯ СЛУШАТЕЛЯ СЕССИИ ===================
function listenSession(sessionId) {
    if (sessionListener) {
        sessionListener();
        sessionListener = null;
    }

    firebase
        .firestore()
        .collection('trainingSessions')
        .doc(sessionId)
        .get()
        .then((doc) => {
            if (!doc.exists) return;
            sessionListener = firebase
                .firestore()
                .collection('trainingSessions')
                .doc(sessionId)
                .onSnapshot(
                    { includeMetadataChanges: true },
                    (doc) => handleSessionSnapshot(doc),
                    (error) => {
                        if (error.code === 'unavailable' || error.code === 'deadline-exceeded') {
                            setTimeout(() => {
                                if (currentSessionId) listenSession(currentSessionId);
                            }, 2000);
                        }
                    }
                );
        })
        .catch(() => {});
}

function handleSessionSnapshot(doc) {
    if (!doc.exists) {
        console.warn('⚠️ Документ сессии не существует');
        if (sessionListener) {
            sessionListener();
            sessionListener = null;
        }
        const coopFinishPage = document.getElementById('page-coop-finish');
        if (coopFinishPage && coopFinishPage.classList.contains('page-active')) {
            window.navigateTo('workouts');
            document.getElementById('bottomNav').style.display = 'block';
        }
        return;
    }

    const data = doc.data();
    if (data.status === 'cancelled' && doc.id === currentSessionId) {
        if (sessionListener) sessionListener();
        sessionListener = null;

        if (isHost) doc.ref.delete().catch(console.warn);

        currentSessionId = null;
        sessionData = null;
        isHost = false;
        window.navigateTo('workouts');
        showToast('Приглашение на тренировку отклонено');
        return;
    }

    if (isSessionExpired(data.createdAt)) {
        console.warn('⏰ Сессия истекла');
        deleteSessionIfExpired(currentSessionId, data);
        const isOnTrainingPage = document.getElementById('page-training-session').classList.contains('page-active');
        const isOnWaitingPage = document.getElementById('page-training-waiting').classList.contains('page-active');
        const isOnFinishPage = document.getElementById('page-coop-finish').classList.contains('page-active');
        if (isOnTrainingPage || isOnWaitingPage || isOnFinishPage) {
            showToast('⏰ Время сессии истекло');
            window.navigateTo('workouts');
            document.getElementById('bottomNav').style.display = 'block';
        }
        return;
    }

    // ★★★ ОБНОВЛЯЕМ ЛОКАЛЬНЫЕ ДАННЫЕ ★★★
    if (!sessionData) {
        sessionData = {
            hostId: data.hostId,
            workoutTitle: data.workoutTitle,
            exercises: data.exercises || [],
            totalExercises: data.totalExercises || 0,
            participants: data.participants || [],
            participantProgress: data.participantProgress || {},
            participantFinished: data.participantFinished || {},
            participantFinishedSeconds: data.participantFinishedSeconds || {},
            participantXp: data.participantXp || {},
            participantReady: data.participantReady || {},
            status: data.status || 'waiting'
        };
    } else {
        sessionData.participants = data.participants || [];
        sessionData.participantProgress = data.participantProgress || {};
        sessionData.participantFinished = data.participantFinished || {};
        sessionData.participantFinishedSeconds = data.participantFinishedSeconds || {};
        sessionData.participantXp = data.participantXp || {};
        sessionData.participantReady = data.participantReady || {};
        sessionData.status = data.status || sessionData.status;
    }

    if (data.exercises && data.exercises.length > 0) {
        coopExercises = data.exercises;
    }

    // ★★★ ОБНОВЛЯЕМ UI ★★★
    updateCoopUI();
    logCoopState('handleSessionSnapshot (после обновления)');

    // ★★★ ЕСЛИ МЫ НА СТРАНИЦЕ ОЖИДАНИЯ — ОБНОВЛЯЕМ СТАТУСЫ ДРУЗЕЙ ★★★
    const isWaitingPageActive = document.getElementById('page-coop-waiting')?.classList.contains('page-active');
    if (isWaitingPageActive) {
        renderCoopFriendsStatus();
    }

    // ★★★ ПРОВЕРЯЕМ, ВСЕ ЛИ УЧАСТНИКИ ЗАВЕРШИЛИ ★★★
    const participants = sessionData.participants || [];
    const participantFinished = sessionData.participantFinished || {};
    const allFinished = participants.length > 0 && participants.every((p) => participantFinished[p.id] === true);

    if (allFinished) {
        stopSessionTimer();

        // ★★★ ВСЕГДА ОБНОВЛЯЕМ ДАННЫЕ НА СТРАНИЦЕ ФИНИША ★★★
        renderFinishPageData(sessionData);

        // ★★★ ПОКАЗЫВАЕМ СТРАНИЦУ ФИНИША, ЕСЛИ ОНА ЕЩЁ НЕ ПОКАЗАНА ★★★
        if (!finishPageShown) {
            finishPageShown = true;
            document.querySelectorAll('.page').forEach((p) => {
                p.classList.remove('page-active');
                p.style.display = 'none';
            });
            const target = document.getElementById('page-coop-finish');
            if (target) {
                target.classList.add('page-active');
                target.style.display = 'block';
            }
            document.getElementById('bottomNav').style.display = 'none';
        }
        return;
    }

    // ★★★ ПРОВЕРЯЕМ, НЕ ЗАПУЩЕНА ЛИ ТРЕНИРОВКА ★★★
    const participantReady = data.participantReady || {};
    const allReady = participants.every((p) => participantReady[p.id] === true);

    if (data.status === 'waiting' && allReady && !coopStarted) {
        firebase.firestore().collection('trainingSessions').doc(currentSessionId).update({
            status: 'active',
            startedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        coopStarted = true;
        finishPageShown = false;
        startCoopTraining(data);
        return;
    }

    if (data.status === 'active' && !coopStarted) {
        coopStarted = true;
        finishPageShown = false;
        startCoopTraining(data);
        return;
    }
}

// =================== ИСПРАВЛЕННАЯ ФУНКЦИЯ СТАРТА ТРЕНИРОВКИ ===================
function startCoopTraining(data) {
    finishPageShown = false;
    coopStarted = true;

    // ★★★ ОБНОВЛЯЕМ ВИД ПЛАШКИ ★★★
    updateMusclesHintState();

    const user = firebase.auth().currentUser;
    const currentUserId = user ? user.uid : null;

    coopExercises = data.exercises || [];

    sessionData = data;
    sessionData.participants = data.participants || [];
    sessionData.participantProgress = data.participantProgress || {};
    sessionData.participantFinished = data.participantFinished || {};
    sessionData.participantFinishedSeconds = data.participantFinishedSeconds || {};
    sessionData.participantXp = data.participantXp || {};
    sessionData.status = data.status || 'waiting';

    const title = data.workoutTitle || 'Совместная тренировка';
    const category = 'Совместная';

    const myProgress = currentUserId ? data.participantProgress[currentUserId] || 0 : 0;

    const exercises = coopExercises.map((ex, index) => ({
        ...ex,
        completed: index < myProgress
    }));

    sessionExercises = exercises.map((ex) => ({
        ...ex,
        icon: ex.icon || getExerciseIcon(ex.name)
    }));
    sessionCurrentIndex = myProgress;
    sessionCompleted = new Set();
    sessionSkipped = new Set();
    sessionCompletedSets = {};
    for (let i = 0; i < myProgress; i++) {
        sessionCompleted.add(i);
    }
    sessionSeconds = 0;
    sessionWorkoutTitle = title + ' (совместно)';
    sessionCategory = category;
    sessionWorkoutIcon = null;

    closeModal('sessionExitModal');
    window.navigateTo('training-session');

    renderSessionExercise();
    renderSessionProgress();
    updateSessionButtons();
    startSessionTimer();

    logCoopState('startCoopTraining');
    setTimeout(updateCoopUI, 500);
}

// =================== ИСПРАВЛЕННАЯ ФУНКЦИЯ ОБНОВЛЕНИЯ UI ===================
function updateCoopUI() {
    const total = coopExercises.length || 0;
    const participants = sessionData?.participants || [];
    const participantProgress = sessionData?.participantProgress || {};
    const participantFinished = sessionData?.participantFinished || {};
    const participantFinishedSeconds = sessionData?.participantFinishedSeconds || {};
    const participantXp = sessionData?.participantXp || {};

    const existingContainer = document.getElementById('participantsContainer');
    if (existingContainer) existingContainer.remove();

    const progressRow = document.querySelector('.session-progress-row');
    if (!progressRow) return;

    const container = document.createElement('div');
    container.id = 'participantsContainer';
    container.style.cssText = `
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        margin-top: 0.3rem;
        width: 100%;
    `;

    const user = firebase.auth().currentUser;
    const currentUserId = user ? user.uid : null;
    const otherParticipants = participants.filter((p) => p.id !== currentUserId);

    otherParticipants.sort((a, b) => {
        const aFinished = participantFinished[a.id] || false;
        const bFinished = participantFinished[b.id] || false;
        if (aFinished && !bFinished) return -1;
        if (!aFinished && bFinished) return 1;
        const aProg = participantProgress[a.id] || 0;
        const bProg = participantProgress[b.id] || 0;
        return bProg - aProg;
    });

    function formatTime(seconds) {
        if (!seconds) return '00:00';
        const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
        const secs = String(seconds % 60).padStart(2, '0');
        return `${mins}:${secs}`;
    }

    otherParticipants.forEach((p) => {
        const progress = participantProgress[p.id] || 0;
        const isComplete = participantFinished[p.id] || false;
        const timeText =
            isComplete && participantFinishedSeconds[p.id] ? formatTime(participantFinishedSeconds[p.id]) : null;
        const progressText = `${progress}/${total}`;

        const item = document.createElement('div');
        item.className = 'coop-participant-item';

        const leftPart = document.createElement('span');
        leftPart.style.cssText = 'display: flex; align-items: center; gap: 0.3rem;';
        let leftHtml = `
            <span style="font-size: 0.9rem;">👤</span>
            <span style="font-weight: 500; color: var(--slate);">${escapeHtml(p.name)}</span>
        `;
        if (timeText) {
            leftHtml += `
                <span style="color: var(--slate);">·</span>
                <span style="font-weight: 500; color: var(--slate);">${escapeHtml(timeText)}</span>
            `;
        }
        leftPart.innerHTML = leftHtml;
        item.appendChild(leftPart);

        const rightPart = document.createElement('span');
        rightPart.style.cssText = `font-weight: 600; color: var(--slate);`;
        rightPart.textContent = progressText;
        item.appendChild(rightPart);

        container.appendChild(item);
    });

    progressRow.appendChild(container);
}

function showCoopFinishPage() {
    // ★★★ ВСЕГДА ОБНОВЛЯЕМ ДАННЫЕ ★★★
    if (sessionData) {
        renderFinishPageData(sessionData);
    } else {
        console.warn('⚠️ [showCoopFinishPage] sessionData пуст');
    }

    // ★★★ ПОКАЗЫВАЕМ СТРАНИЦУ, ЕСЛИ ОНА ЕЩЁ НЕ ПОКАЗАНА ★★★
    if (!finishPageShown) {
        finishPageShown = true;
        document.querySelectorAll('.page').forEach((p) => {
            p.classList.remove('page-active');
            p.style.display = 'none';
        });

        const target = document.getElementById('page-coop-finish');
        if (target) {
            target.classList.add('page-active');
            target.style.display = 'block';
        }
        document.getElementById('bottomNav').style.display = 'none';
    }

    // ★★★ ПРОВЕРЯЕМ ЕЖЕДНЕВНЫЕ ЗАДАНИЯ (СОВМЕСТНАЯ ТРЕНИРОВКА) ★★★
    if (sessionData && sessionData.exercises) {
        const completedCount = sessionCompleted ? sessionCompleted.size : 0;
        if (completedCount > 0) {
            const workoutData = {
                exercises: sessionData.exercises.map((ex, index) => ({
                    ...ex,
                    completed: sessionCompleted ? sessionCompleted.has(index) : false
                })),
                durationSeconds: sessionSeconds || 0,
                category: sessionCategory || 'Совместная'
            };
            checkDailyTasksAfterCoopWorkout(workoutData);
        }
    }
}

function renderFinishPageData(data) {
    logCoopState('renderFinishPageData (перед рендером)');

    // ★★★ ПРОВЕРКА НА НАЛИЧИЕ ДАННЫХ ★★★
    if (!data || Object.keys(data).length === 0) {
        console.warn('⚠️ [renderFinishPageData] data пустая, используем sessionData');
        data = sessionData;
        if (!data) {
            console.error('❌ [renderFinishPageData] Нет данных для отображения!');
            const container = document.getElementById('coopAllParticipants');
            if (container) {
                container.innerHTML =
                    '<div style="text-align:center;color:var(--slate);padding:1rem;">Нет данных для отображения</div>';
            }
            return;
        }
    }

    const total = data?.totalExercises || 0;
    const participants = data?.participants || [];

    // ★★★ ПРОВЕРКА НА УЧАСТНИКОВ ★★★
    if (!participants || participants.length === 0) {
        console.warn('⚠️ [renderFinishPageData] Нет участников!');
        const container = document.getElementById('coopAllParticipants');
        if (container) {
            container.innerHTML =
                '<div style="text-align:center;color:var(--slate);padding:1rem;">Нет участников в тренировке</div>';
        }
        return;
    }

    const participantProgress = data?.participantProgress || {};
    const participantFinished = data?.participantFinished || {};
    const participantFinishedSeconds = data?.participantFinishedSeconds || {};
    const participantXp = data?.participantXp || {};

    const user = firebase.auth().currentUser;
    const currentUserId = user ? user.uid : null;

    const sortedParticipants = [...participants].sort((a, b) => {
        if (a.id === currentUserId) return -1;
        if (b.id === currentUserId) return 1;
        return 0;
    });

    // ★★★ ПОЛУЧАЕМ ИЛИ СОЗДАЁМ КОНТЕЙНЕР (ТОЛЬКО ОДИН РАЗ) ★★★
    let container = document.getElementById('coopAllParticipants');
    if (!container) {
        container = document.createElement('div');
        container.id = 'coopAllParticipants';
        container.style.cssText = 'width:100%; display:flex; flex-direction:column; gap:0.5rem;';
        const finishContent = document.querySelector('.finish-content');
        if (finishContent) {
            const btnWrapper = document.getElementById('coopFinishButtons');
            if (btnWrapper) {
                finishContent.insertBefore(container, btnWrapper);
            } else {
                finishContent.appendChild(container);
            }
        } else {
            console.error('❌ [renderFinishPageData] Не найден контейнер .finish-content');
            return;
        }
    } else {
        // ★★★ ОЧИЩАЕМ СОДЕРЖИМОЕ, НО НЕ УДАЛЯЕМ САМ КОНТЕЙНЕР ★★★
        container.innerHTML = '';
    }

    let html = '';
    sortedParticipants.forEach((p) => {
        const isMe = p.id === currentUserId;
        const progress = participantProgress[p.id] || 0;
        const time = participantFinishedSeconds[p.id] || 0;
        const xp = participantXp[p.id] || 0;
        const name = p.name || 'Пользователь';
        const icon = isMe ? 'fa-solid fa-user' : 'fa-solid fa-user';
        const xpDisplay = (isNaN(xp) ? 0 : xp).toFixed(1);

        html += `
    <div style="width:100%;">
        <div class="item-title" style="color:var(--slate); margin-left: 1rem; margin-bottom: 0.5rem;">
            <i class="${escapeHtml(icon)}"></i> ${escapeHtml(isMe ? 'Вы' : name)}
        </div>
        <div class="finish-stats" style="margin-bottom: 0rem;">
            <div class="finish-stat-item">
                <span class="finish-stat-label">Время</span>
                <span class="finish-stat-value">${escapeHtml(formatTime(time))}</span>
            </div>
            <div class="finish-stat-item">
                <span class="finish-stat-label">Упражнений</span>
                <span class="finish-stat-value">${escapeHtml(progress)}/${escapeHtml(total)}</span>
            </div>
            <div class="finish-stat-item">
                <span class="finish-stat-label">XP</span>
                <span class="finish-stat-value">+${escapeHtml(xpDisplay)}</span>
            </div>
        </div>
    </div>
`;
    });

    container.innerHTML = html;
}

// Вспомогательная функция для форматирования времени
function formatTime(seconds) {
    const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
    const secs = String(seconds % 60).padStart(2, '0');
    return `${mins}:${secs}`;
}

async function updateCoopProgress(completedCount, isFinishing = false) {
    if (!currentSessionId) return;

    try {
        const user = firebase.auth().currentUser;
        if (!user) return;
        const userId = user.uid;
        const total = coopExercises.length || 0;
        const currentTime = sessionSeconds;

        // ★★★ XP ВЫЧИСЛЯЕМ ПРАВИЛЬНО ★★★
        const xpEarned = calculateWorkoutXp(coopExercises, sessionCompletedSets);

        const update = {};
        update[`participantProgress.${userId}`] = completedCount;

        // ★★★ XP ОБНОВЛЯЕМ ВСЕГДА ★★★
        update[`participantXp.${userId}`] = xpEarned;

        if (isFinishing || completedCount >= total) {
            update[`participantFinished.${userId}`] = true;
            update[`participantFinishedSeconds.${userId}`] = currentTime;
        }

        await firebase.firestore().collection('trainingSessions').doc(currentSessionId).update(update);

        // ★★★ ЛОКАЛЬНЫЕ ДАННЫЕ ОБНОВЛЯЕМ ВСЕГДА ★★★
        if (sessionData) {
            sessionData.participantProgress[userId] = completedCount;
            sessionData.participantXp[userId] = xpEarned;
            if (isFinishing || completedCount >= total) {
                sessionData.participantFinished[userId] = true;
                sessionData.participantFinishedSeconds[userId] = currentTime;
            }
        }

        updateCoopUI();
        logCoopState('updateCoopProgress (после обновления)');
    } catch (error) {
        console.error('❌ [updateCoopProgress] ОШИБКА:', error);
        showToast('❌ Ошибка сохранения прогресса');
    }
}

function showFriendSelectModal(friends) {
    const oldModal = document.getElementById('friendSelectModal');
    if (oldModal) oldModal.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'friendSelectModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width: 400px;">
                <div class="modal-title">Выберите друга</div>
                <div class="scroll-wrapper-modal" style=" margin-bottom: 0.5rem;">
${friends
    .map((f) => {
        const level = getCurrentLevel(f.totalXp || 0).id;
        const xp = Math.round(f.totalXp || 0); // ← ИСПРАВЛЕНО: используем f.totalXp
        return `
<div class="friend-itemMOD" data-friend-id="${escapeHtml(f.id)}" onclick="selectFriendForCoop(${htmlArgument(f.id)})">
    <div class="friend-avatar">${escapeHtml((f.displayName || 'П')[0].toUpperCase())}</div>
    <div class="friend-info">
        <strong>${escapeHtml(f.displayName || 'Пользователь')}</strong>
        <span>Уровень ${escapeHtml(level)} · ${escapeHtml(xp)} XP</span>
    </div>
    <span class="challenge-friend-mark">
        <i class="fa-solid fa-check"></i>
    </span>
</div>
    `;
    })
    .join('')}
                </div>
                <div style="display: flex; gap: 0.5rem;">
                    <button class="btn btn-secondary" onclick="closeModal('friendSelectModal')" style="flex: 1;">Закрыть</button>
                    <button class="btn btn-primary" id="sendInviteBtn" style="flex: 1;">Отправить</button>
                </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    // Массив выбранных друзей
    window._selectedFriends = [];

    document.getElementById('sendInviteBtn').addEventListener('click', function () {
        const selectedFriends = window._selectedFriends || [];
        const count = selectedFriends.length;

        if (count === 0) {
            showToast('⚠️ Выберите друга');
            return;
        }

        if (count === 1) {
            const friendId = selectedFriends[0];
            closeModal('friendSelectModal');
            getUserProfile(friendId).then((result) => {
                if (result.success) {
                    const friendName = result.data.displayName || 'Пользователь';
                    sendCoopInvite(friendId, friendName);
                } else {
                    showToast('❌ Не удалось загрузить данные друга');
                }
            });
            return;
        }

        if (count >= 2) {
            if (hasPremium()) {
                if (count <= 3) {
                    closeModal('friendSelectModal');
                    const friendId = selectedFriends[0];
                    getUserProfile(friendId).then((result) => {
                        if (result.success) {
                            const friendName = result.data.displayName || 'Пользователь';
                            sendCoopInvite(friendId, friendName);
                        } else {
                            showToast('❌ Не удалось загрузить данные друга');
                        }
                    });
                } else {
                    showToast(`⚠️ Можно выбрать не более 3 друзей`);
                }
            } else {
                closeModal('friendSelectModal');
                openModal('premiumModal');
            }
        }
    });
}

window.selectFriendForCoop = function (friendId) {
    if (!window._selectedFriends) window._selectedFriends = [];

    const currentSelected = window._selectedFriends;
    const index = currentSelected.indexOf(friendId);

    // ★★★ ИЩЕМ ТОЛЬКО ВНУТРИ НУЖНОЙ МОДАЛКИ ★★★
    const el = document.querySelector(`#friendSelectModal .friend-itemMOD[data-friend-id="${friendId}"]`);

    if (index !== -1) {
        currentSelected.splice(index, 1);
        if (el) el.classList.remove('selected');
    } else {
        currentSelected.push(friendId);
        if (el) el.classList.add('selected');
    }

    window._selectedFriends = currentSelected;
};

async function sendCoopInvite(friendId, friendName) {
    const workoutData = window._currentWorkoutForInvite;
    if (!workoutData || !workoutData.exercises || workoutData.exercises.length === 0) {
        showToast('❌ Сначала выберите тренировку');
        return;
    }
    try {
        const user = await getFirebaseUser();
        if (!user) {
            showToast('❌ Вы не авторизованы');
            return;
        }

        const selectedFriends = window._selectedFriends || [];

        const maxFriends = hasPremium() ? 3 : 1;
        if (selectedFriends.length > maxFriends) {
            if (!hasPremium()) {
                showToast('⚠️ Без Premium можно пригласить только 1 друга');
                openModal('premiumModal');
                return;
            } else {
                showToast(`⚠️ Можно пригласить не более ${maxFriends} друзей`);
                return;
            }
        }

        const friendsWithNames = [];
        for (const id of selectedFriends) {
            const result = await getUserProfile(id);
            const name = result.success ? result.data.displayName : 'Пользователь';
            friendsWithNames.push({ id, name });
        }

        // Формируем участников: хост + все друзья
        const allParticipants = [{ id: user.uid, name: user.displayName || 'Пользователь' }, ...friendsWithNames];

        // ★★★ СОЗДАЁМ ОБЪЕКТЫ ДЛЯ ВСЕХ УЧАСТНИКОВ ★★★
        const progressMap = {};
        const finishedMap = {};
        const secondsMap = {};
        const xpMap = {};
        const readyMap = {};

        allParticipants.forEach((p) => {
            progressMap[p.id] = 0;
            finishedMap[p.id] = false;
            secondsMap[p.id] = null;
            xpMap[p.id] = 0;
            readyMap[p.id] = false;
        });

        // Хост готов сразу
        readyMap[user.uid] = true;

        // Создаём сессию
        const sessionRef = await firebase
            .firestore()
            .collection('trainingSessions')
            .add({
                hostId: user.uid,
                workoutTitle: workoutData.title,
                exercises: workoutData.exercises.map((ex) => ({ ...ex, completed: false })),
                status: 'waiting',
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                totalExercises: workoutData.exercises.length,
                participants: allParticipants,
                participantIds: allParticipants.map((p) => p.id), // ★★★ НОВОЕ ПОЛЕ ★★★
                participantProgress: progressMap,
                participantFinished: finishedMap,
                participantFinishedSeconds: secondsMap,
                participantXp: xpMap,
                participantReady: readyMap,
                closedFinish: {}
            });

        currentSessionId = sessionRef.id;
        isHost = true;

        // ★★★ ОБНОВЛЯЕМ ЛОКАЛЬНЫЕ ДАННЫЕ ★★★
        sessionData = {
            hostId: user.uid,
            workoutTitle: workoutData.title,
            exercises: workoutData.exercises,
            totalExercises: workoutData.exercises.length,
            participants: allParticipants,
            participantProgress: progressMap,
            participantFinished: finishedMap,
            participantFinishedSeconds: secondsMap,
            participantXp: xpMap,
            participantReady: readyMap
        };

        coopExercises = workoutData.exercises;
        finishPageShown = false;

        // Отправляем приглашения
        for (const friend of friendsWithNames) {
            await firebase
                .firestore()
                .collection('notifications')
                .add({
                    to: friend.id,
                    from: user.uid,
                    fromName: user.displayName || 'Пользователь',
                    type: 'train_invite',
                    sessionId: sessionRef.id,
                    workoutTitle: workoutData.title,
                    message: `${user.displayName || 'Пользователь'} приглашает вас на совместную тренировку!`,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    read: false
                });
        }

        showToast(`✅ Приглашения отправлены ${friendsWithNames.length} друзьям`);

        window.navigateTo('training-waiting');
        document.getElementById('bottomNav').style.display = 'none';

        setTimeout(() => {
            listenSession(currentSessionId);
        }, 500);
    } catch (error) {
        console.error('❌ [sendCoopInvite] ОШИБКА:', error);
        showToast('❌ Не удалось отправить приглашение');
    }
}

async function finishTrainingSession() {
    soundTimerFinish.currentTime = 0;
    soundTimerFinish.play().catch(() => {});

    if (isResting) {
        if (restTimerInterval) {
            clearInterval(restTimerInterval);
            restTimerInterval = null;
        }
        isResting = false;
    }

    // ЛОГ: проверяем все ключевые переменные

    // Если нет совместной сессии — обрабатываем как обычную тренировку
    if (!currentSessionId || !sessionData) {
        stopSessionTimer();
        const total = sessionExercises.length;
        const completed = sessionCompleted.size;
        const completedExercises = sessionExercises.filter((_, index) => sessionCompleted.has(index));
        const xpEarned = calculateWorkoutXp(sessionExercises, sessionCompletedSets);

        // ★★★ ВСЕГДА ПОКАЗЫВАЕМ СТРАНИЦУ ФИНИША, ДАЖЕ ПРИ 0 УПРАЖНЕНИЙ ★★★
        clearStoredPersonalTraining();
        showFinishPage(total, completed, sessionSeconds, xpEarned);

        refreshFriendsHistory();

        // ЗАДАНИЕ 1: ПЕРВЫЙ ШАГ
        if (completed > 0 && !tasks[1]) {
            tasks[1] = true;
            saveTasks();
            updateTasksUI();
            showToast('✅ Задание "Первый шаг" выполнено!');
            addTaskXp();
        }

        // ПРОВЕРЯЕМ ЕЖЕДНЕВНЫЕ ЗАДАНИЯ
        if (completed > 0) {
            const workoutData = {
                exercises: sessionExercises.map((ex, index) => ({
                    ...ex,
                    completed: sessionCompleted.has(index)
                })),
                durationSeconds: sessionSeconds,
                category: sessionCategory || ''
            };
            checkDailyTasksAfterWorkout(workoutData);
        }

        // ★★★ ТРИГГЕР ПЕРЕСЧЁТА ВЫЗОВОВ ★★★
        if (completed > 0) {
            const user = await getFirebaseUser();
            if (user && typeof Challenges !== 'undefined') {
                await Challenges.onWorkoutFinished(user.uid);
            }
        }

        return;
    }

    // Совместная тренировка

    const completedCount = sessionCompleted.size;
    const total = sessionData.totalExercises || coopExercises.length || 0;

    // ★★★ ВЫЧИСЛЯЕМ XP ПРАВИЛЬНО ★★★
    const xpEarned = calculateWorkoutXp(coopExercises, sessionCompletedSets);

    // ОБНОВЛЯЕМ ПРОГРЕСС

    await updateCoopProgress(completedCount, true);

    // ПРИНУДИТЕЛЬНО ОБНОВЛЯЕМ ЛОКАЛЬНЫЕ ДАННЫЕ
    const user = firebase.auth().currentUser;

    if (user) {
        const userId = user.uid;

        if (sessionData) {
            sessionData.participantProgress[userId] = completedCount;
            sessionData.participantFinished[userId] = true;
            sessionData.participantFinishedSeconds[userId] = sessionSeconds;
            // ★★★ СОХРАНЯЕМ ПРАВИЛЬНЫЙ XP ★★★
            sessionData.participantXp[userId] = xpEarned;
        }
    }

    // ПРОВЕРЯЕМ, ВСЕ ЛИ ЗАВЕРШИЛИ
    const participants = sessionData.participants || [];
    const participantFinished = sessionData.participantFinished || {};

    participants.forEach((p) => {});

    const allFinished = participants.every((p) => participantFinished[p.id] === true);

    if (!allFinished) {
        stopSessionTimer();
        showCoopWaitingPage();

        return;
    }

    stopSessionTimer();

    showCoopFinishPage();

    refreshFriendsHistory();

    // ЗАДАНИЕ 1: ПЕРВЫЙ ШАГ
    if (completedCount > 0 && !tasks[1]) {
        tasks[1] = true;
        saveTasks();
        updateTasksUI();
        showToast('✅ Задание "Первый шаг" выполнено!');
        addTaskXp();
    }

    // ПРОВЕРЯЕМ ЕЖЕДНЕВНЫЕ ЗАДАНИЯ (СОВМЕСТНАЯ)
    if (completedCount > 0) {
        const workoutData = {
            exercises: coopExercises.map((ex, index) => ({
                ...ex,
                completed: index < completedCount
            })),
            durationSeconds: sessionSeconds,
            category: sessionCategory || ''
        };
        checkDailyTasksAfterCoopWorkout(workoutData);
    }
}

// =================== СТРАНИЦА ОЖИДАНИЯ ОСТАЛЬНЫХ ===================
function showCoopWaitingPage() {
    logCoopState('showCoopWaitingPage (перед отображением)');

    const total = coopExercises.length || 0;
    const myExercises = sessionCompleted.size;

    // ★★★ ВЫЧИСЛЯЕМ XP ПРАВИЛЬНО ★★★
    const user = firebase.auth().currentUser;
    const userId = user ? user.uid : null;
    let myXpValue = 0;

    // Сначала проверяем sessionData
    if (sessionData && userId && sessionData.participantXp && sessionData.participantXp[userId] !== undefined) {
        myXpValue = sessionData.participantXp[userId];
    } else {
        // Вычисляем XP на основе выполненных упражнений и подходов
        myXpValue = calculateWorkoutXp(coopExercises, sessionCompletedSets);

        // Обновляем sessionData, чтобы следующие вызовы использовали его
        if (sessionData && userId) {
            sessionData.participantXp[userId] = myXpValue;
        }
    }
    const myTime = sessionSeconds;

    document.getElementById('coopMyExercises').textContent = `${myExercises}/${total}`;
    document.getElementById('coopMyTime').textContent = formatTime(myTime);
    document.getElementById('coopMyXp').textContent = `+${(isNaN(myXpValue) ? 0 : myXpValue).toFixed(1)}`;

    renderCoopFriendsStatus();

    document.querySelectorAll('.page').forEach((p) => {
        p.classList.remove('page-active');
        p.style.display = 'none';
    });
    const target = document.getElementById('page-coop-waiting');
    if (target) {
        target.classList.add('page-active');
        target.style.display = 'block';
    }
    document.getElementById('bottomNav').style.display = 'none';
}

function renderCoopFriendsStatus() {
    const container = document.getElementById('coopFriendsStatus');
    if (!container) {
        console.error('❌ [renderCoopFriendsStatus] Контейнер coopFriendsStatus не найден');
        return;
    }

    const participants = sessionData?.participants || [];
    const participantProgress = sessionData?.participantProgress || {};
    const total = coopExercises.length || 0;

    const user = firebase.auth().currentUser;
    const currentUserId = user ? user.uid : null;

    const friends = participants.filter((p) => p.id !== currentUserId);

    if (friends.length === 0) {
        container.innerHTML = `<div style="text-align:center;color:var(--slate);padding:1rem;">Нет других участников</div>`;
        return;
    }

    let html = '';
    friends.forEach((p) => {
        const progress = participantProgress[p.id] || 0;
        const name = p.name || 'Пользователь';
        html += `
            <div class="coop-friend-status-item">
                <span class="coop-friend-status-name">
                    👤 ${escapeHtml(name)}
                </span>
                <span class="coop-friend-status-progress">
                    ${escapeHtml(progress)}/${escapeHtml(total)}
                </span>
            </div>
        `;
    });

    container.innerHTML = html;
}

document.getElementById('coopFinishShareBtn')?.addEventListener('click', function () {
    // Кликаем по кнопке «Закончить» — она сохраняет и переходит в ленту.
    // Но нам нужно открыть модалку поста. Поэтому делаем то же самое, но
    // с флагом _openCreatePostAfterSave = true.

    if (!preventDoubleClick('coopFinishShareBtn', 3000)) {
        showToast('⏳ Подождите, тренировка уже сохраняется...');
        return;
    }

    window._openCreatePostAfterSave = true;

    // Программно кликаем по «Закончить»
    document.getElementById('coopFinishDoneBtn')?.click();
});
document.getElementById('coopFinishDoneBtn')?.addEventListener('click', async function () {
    if (!preventDoubleClick('coopFinishDoneBtn', 3000)) {
        showToast('⏳ Подождите, тренировка уже сохраняется...');
        return;
    }

    const btn = this;
    btn.disabled = true;

    try {
        // 1. Подготовка данных тренировки из глобальных переменных

        const workoutExercises = sessionExercises.map((ex, index) => ({
            ...ex,
            icon: ex.icon || null,
            completed: sessionCompleted.has(index)
        }));

        const workoutIcon = sessionWorkoutIcon || null;
        const finalCategory = sessionCategory || 'Без категории';
        const xpEarned = calculateWorkoutXp(workoutExercises.filter((_, index) => sessionCompleted.has(index)));

        const workoutData = {
            title: sessionWorkoutTitle || 'Совместная тренировка',
            date: new Date().toISOString(),
            durationSeconds: sessionSeconds,
            exercises: workoutExercises,
            xpEarned: xpEarned,
            category: finalCategory,
            icon: workoutIcon
        };

        const user = await getFirebaseUser();

        // 2. Сохранение тренировки (в Firestore или локально)
        if (user) {
            const result = await saveWorkoutToFirestore(user.uid, workoutData);

            if (result.success) {
                const profileResult = await getUserProfile(user.uid);
                if (profileResult.success) {
                    const currentXp = profileResult.data.totalXp || 0;

                    await updateUserProfile(user.uid, { totalXp: currentXp + xpEarned });
                    if (typeof refreshAutoCarousel === 'function') refreshAutoCarousel(); // ★
                }
                showToast('💾 Тренировка сохранена');
                // После сохранения или добавления в офлайн-очередь
                await updateAchievementsAfterWorkout();
            } else {
                addPendingWorkout(workoutData);
                showToast('⚠️ Тренировка сохранена локально, синхронизация позже');
            }
        } else {
            addPendingWorkout(workoutData);
            showToast('⚠️ Тренировка сохранена локально');
        }

        // 3. Помечаем, что этот участник закрыл страницу финиша
        if (currentSessionId) {
            const user = firebase.auth().currentUser;
            if (user) {
                await firebase
                    .firestore()
                    .collection('trainingSessions')
                    .doc(currentSessionId)
                    .update({
                        [`closedFinish.${user.uid}`]: true
                    });

                // 4. Проверяем, все ли закрыли финиш → удаляем сессию
                const doc = await firebase.firestore().collection('trainingSessions').doc(currentSessionId).get();
                if (doc.exists) {
                    const data = doc.data();
                    const participants = data.participants || [];
                    const closedFinish = data.closedFinish || {};
                    const allClosed = participants.every((p) => closedFinish[p.id] === true);
                    if (allClosed) {
                        await firebase.firestore().collection('trainingSessions').doc(currentSessionId).delete();
                    } else {
                    }
                }
            }
        }

        // 5. Сбрасываем все глобальные переменные

        sessionExercises = [];
        sessionCompleted = new Set();
        sessionSkipped = new Set();
        sessionCompletedSets = {}; // ★★★ СБРАСЫВАЕМ ★★★
        sessionSeconds = 0;
        sessionWorkoutTitle = '';
        sessionCategory = '';
        sessionWorkoutIcon = null;
        currentSessionId = null;
        isHost = false;
        sessionData = null;
        coopExercises = [];
        coopStarted = false;
        finishPageShown = false;

        // 6. Отключаем слушатель, если есть
        if (sessionListener) {
            sessionListener();
            sessionListener = null;
        }

        if (showPendingLevel()) {
            incrementWorkoutsCount();
            window._openCreatePostAfterSave = false;
            window.navigateTo('workouts');
            document.getElementById('bottomNav').style.display = 'block';
            return;
        }

        // 7. Переход: либо в ленту с открытой модалкой поста (если нажали «Поделиться»),
        //    либо на страницу тренировок (обычное «Закончить»)
        if (window._openCreatePostAfterSave) {
            window._openCreatePostAfterSave = false;

            window.navigateTo('feed');
            document.getElementById('bottomNav').style.display = 'block';

            setTimeout(() => {
                setFeedFilter('my');
                openCreatePostModal({ autoSelectLatest: true });
            }, 500);
        } else {
            window.navigateTo('workouts');
            document.getElementById('bottomNav').style.display = 'block';
        }

        // ★★★ УВЕЛИЧИВАЕМ СЧЁТЧИК ТРЕНИРОВОК ★★★
        incrementWorkoutsCount();
        const showPremiumCoop = shouldShowPremiumOffer();

        // ★★★ ПОКАЗЫВАЕМ PREMIUM ЧЕРЕЗ НЕКОТОРОЕ ВРЕМЯ ★★★
        if (showPremiumCoop) {
            schedulePremiumOffer(800);
        }
    } catch (error) {
        console.error('❌ [coopFinishDoneBtn] ОШИБКА:', error);
        console.error('❌ [coopFinishDoneBtn] stack:', error.stack);
        showToast('❌ Ошибка сохранения тренировки');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Закончить';
    }
});
