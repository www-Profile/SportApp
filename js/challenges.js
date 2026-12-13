// =================== ВЫЗОВЫ ДРУЗЬЯМ (новая схема) ===================
const Challenges = {
    list: [],
    unsubscribe: null,

    // Очередь входящих приглашений
    _incomingQueue: [],
    _currentIncoming: null,
    _incomingModalOpen: false,
    _incomingRetryTimer: null,

    // Текущий вызов в модалке деталей
    _detailId: null,

    // Состояние загрузки
    _loading: true,
    _loaded: false,

    // Троттлинг пересчёта прогресса
    _statusRefreshing: false,
    _lastStatusCheck: 0,
    _STATUS_CHECK_COOLDOWN: 30_000,

    // Дебаунс рендера
    _renderScheduled: false,

    // Выбранные друзья в модалке создания
    _selectedFriends: new Set(),

    // ─────────────────────────────────────────
    // КОНСТАНТЫ
    // ─────────────────────────────────────────
    PENDING_TIMEOUT_MS: 24 * 60 * 60 * 1000, // 24 часа

    _TITLES: {
        workouts: 'Кто больше тренировок',
        minutes: 'Кто больше минут',
        pushups: 'Кто больше отжиманий',
        pullups: 'Кто больше подтягиваний',
        squats: 'Кто больше приседаний'
    },

    _UNITS: {
        workouts: { one: 'тренировка', few: 'тренировки', many: 'тренировок' },
        minutes: { one: 'минута', few: 'минуты', many: 'минут' },
        pushups: { one: 'отжимание', few: 'отжимания', many: 'отжиманий' },
        pullups: { one: 'подтягивание', few: 'подтягивания', many: 'подтягиваний' },
        squats: { one: 'приседание', few: 'приседания', many: 'приседаний' }
    },

    // ─────────────────────────────────────────
    // ЛИМИТЫ
    // ─────────────────────────────────────────
    getMaxActiveChallenges() {
        return hasPremium() ? 5 : 3;
    },

    getMaxParticipants() {
        return hasPremium() ? 4 : 2;
    },

    _getActiveCount() {
        return this.list.filter((c) => c.status === 'pending' || c.status === 'active').length;
    },

    // ─────────────────────────────────────────
    // АЛИАСЫ ДЛЯ СОВМЕСТИМОСТИ
    // (используются в closeModal и др. местах)
    // ─────────────────────────────────────────
    checkIncoming() {
        this._checkIncomingQueue();
    },

    _tryShowNextResult() {
        this._tryShowNextIncoming();
    },

    // ─────────────────────────────────────────
    // СЛУШАТЕЛЬ FIRESTORE
    // ─────────────────────────────────────────
    subscribe() {
        const user = firebase.auth().currentUser;
        if (!user) return;

        // Отписываемся от старого слушателя
        if (this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = null;
        }

        // Сброс защёлки рендера (из правки №2)
        if (this._renderScheduleTimer) {
            clearTimeout(this._renderScheduleTimer);
            this._renderScheduleTimer = null;
        }
        this._renderScheduled = false;

        // ★ Сбрасываем старый таймер-страховку, если он висел с прошлого раза
        if (this._loadingTimeout) {
            clearTimeout(this._loadingTimeout);
            this._loadingTimeout = null;
        }

        this._loading = true;
        this._loaded = false;
        this.render();

        // Заводим новый таймер-страховку
        this._loadingTimeout = setTimeout(() => {
            this._loadingTimeout = null; // ★ не забываем обнулить ссылку
            if (this._loading && !this._loaded) {
                this._loading = false;
                this._loaded = true;
                this.render();
            }
        }, 3000);

        this.unsubscribe = firebase
            .firestore()
            .collection('challenges')
            .where('participantIds', 'array-contains', user.uid)
            .onSnapshot(
                (snapshot) => {
                    // ★★★ УСПЕХ — отменяем страховочный таймер ★★★
                    if (this._loadingTimeout) {
                        clearTimeout(this._loadingTimeout);
                        this._loadingTimeout = null;
                    }

                    const list = [];
                    snapshot.forEach((doc) => list.push({ id: doc.id, ...doc.data() }));
                    this.list = list;
                    this._loading = false;
                    this._loaded = true;
                    this._scheduleRender();
                    this._checkIncomingQueue();
                    this._maybeRefreshStatuses();
                },
                (err) => {
                    // ★★★ ОШИБКА — тоже отменяем ★★★
                    if (this._loadingTimeout) {
                        clearTimeout(this._loadingTimeout);
                        this._loadingTimeout = null;
                    }

                    console.error('❌ Challenges listener error:', err);
                    this._loading = false;
                    this._loaded = true;
                    this._scheduleRender();
                }
            );
    },

    unsubscribeAll() {
        if (this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = null;
        }
        this._incomingQueue = [];
        this._currentIncoming = null;
        this._incomingModalOpen = false;
    },

    _renderScheduled: false,
    _renderScheduleTimer: null,

    _scheduleRender() {
        // Если уже запланировано — не дублируем
        if (this._renderScheduled) return;
        this._renderScheduled = true;

        // Чистим предыдущий таймер, если висел
        if (this._renderScheduleTimer) {
            clearTimeout(this._renderScheduleTimer);
        }

        // setTimeout работает и в фоне, и при скрытой вкладке
        this._renderScheduleTimer = setTimeout(() => {
            this._renderScheduleTimer = null;
            this._renderScheduled = false;
            try {
                this.render();
                if (this._detailId) this._renderDetail();
            } catch (err) {
                console.error('Challenges.render error:', err);
            }
        }, 16);
    },

    // ─────────────────────────────────────────
    // ХЕЛПЕРЫ
    // ─────────────────────────────────────────
    _getMyId() {
        const u = firebase.auth().currentUser;
        return u ? u.uid : null;
    },

    _getMe(challenge) {
        const myId = this._getMyId();
        if (!myId) return null;

        // 1. Сначала ищем в participants
        const p = (challenge.participants || []).find((p) => p.id === myId);
        if (p) return p;

        // 2. Фолбэк — если есть только participantIds
        if ((challenge.participantIds || []).includes(myId)) {
            return { id: myId, name: 'Вы', accepted: true, surrendered: false, progress: 0 };
        }

        return null;
    },

    /**
     * Возвращает статус вызова С ТОЧКИ ЗРЕНИЯ ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ.
     * Если я сдался в активном вызове — для меня он «completed».
     */
    _getEffectiveStatus(c) {
        const myId = this._getMyId();
        if (!myId) return c.status;

        // Я сдался, а вызов всё ещё active для остальных —
        // для меня он завершён
        if (c.status === 'active' && c.surrenderedAt && c.surrenderedAt[myId]) {
            return 'completed';
        }

        return c.status;
    },

    _isMyChallenge(challenge) {
        return !!this._getMe(challenge);
    },

    _getAcceptedCount(challenge) {
        return (challenge.participants || []).filter((p) => p.accepted === true && !p.surrendered).length;
    },

    _getActiveParticipants(challenge) {
        return (challenge.participants || []).filter((p) => p.accepted === true && !p.surrendered);
    },

    _formatUnit(type, count) {
        const u = this._UNITS[type] || this._UNITS.workouts;
        return declOfNum(count, [u.one, u.few, u.many]);
    },

    _formatDate(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}.${month}.${year}`;
    },

    _formatTs(ts) {
        if (!ts) return '—';
        const ms = ts.seconds ? ts.seconds * 1000 : new Date(ts).getTime();
        return this._formatDate(new Date(ms).toISOString());
    },

    _isChallengeHidden(challenge) {
        const myId = this._getMyId();
        if (!myId) return false;
        return (challenge.hiddenFor || []).includes(myId);
    },

    // ─────────────────────────────────────────
    // СОЗДАНИЕ ВЫЗОВА
    // ─────────────────────────────────────────
    async openCreate() {
        const container = document.getElementById('challengeFriendSelect');
        if (!container) return;

        // Сброс
        this._selectedFriends = new Set();
        this._updateFriendsCounter();

        container.innerHTML = '<div class="challenge-friends-loading">Загрузка...</div>';

        const user = firebase.auth().currentUser;
        if (!user) {
            container.innerHTML = '<div class="challenge-friends-loading">Не авторизован</div>';
            openModal('createChallengeModal');
            return;
        }

        // Проверка лимита активных
        const activeCount = this._getActiveCount();
        const maxActive = this.getMaxActiveChallenges();
        if (activeCount >= maxActive) {
            if (!hasPremium()) {
                openModal('premiumModal');
                showToast(`⚠️ Максимум ${maxActive} активных вызовов. С Premium — 5.`);
            } else {
                showToast(`⚠️ Максимум ${maxActive} активных вызовов`);
            }
            return;
        }

        const result = await getFriendsList();
        if (!result.success || result.data.length === 0) {
            container.innerHTML = '<div class="challenge-friends-loading">Нет друзей</div>';
            openModal('createChallengeModal');
            return;
        }

        // Собираем ID друзей, с которыми уже есть pending/active вызов
        const busyIds = new Set();
        this.list.forEach((c) => {
            if (c.status === 'pending' || c.status === 'active') {
                (c.participants || []).forEach((p) => {
                    if (p.id !== user.uid) busyIds.add(p.id);
                });
            }
        });

        const friends = result.data;
        const maxParticipants = this.getMaxParticipants();

        container.innerHTML = friends
            .map((f) => {
                const initial = (f.displayName || 'П')[0].toUpperCase();
                const level = getCurrentLevel(f.totalXp || 0).id;
                const xp = Math.round(f.totalXp || 0);
                return `
        <div class="friend-itemMOD" data-uid="${escapeHtml(f.id)}" onclick="Challenges._toggleFriend(${htmlArgument(f.id)})">
            <div class="friend-avatar">${escapeHtml(initial)}</div>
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
            .join('');

        // Ограничение по умолчанию
        this._updateFriendsCounter();

        document.getElementById('challengeTypeSelect').value = 'workouts';
        document.getElementById('challengeDurationSelect').value = '7';
        document.getElementById('challengeTargetInput').value = '10';
        updateChallengeHint();

        openModal('createChallengeModal');
    },

    _toggleFriend(uid) {
        const maxFriends = this.getMaxParticipants() - 1; // я уже участвую

        if (this._selectedFriends.has(uid)) {
            this._selectedFriends.delete(uid);
        } else {
            if (this._selectedFriends.size >= maxFriends) {
                if (!hasPremium() && maxFriends === 1) {
                    openModal('premiumModal');
                    showToast('⚠️ С Premium можно пригласить до 3 друзей');
                } else {
                    showToast(`⚠️ Максимум ${maxFriends} друзей`);
                }
                return;
            }
            this._selectedFriends.add(uid);
        }

        // Обновляем визуал
        document.querySelectorAll('#challengeFriendSelect .friend-itemMOD').forEach((el) => {
            const isSel = this._selectedFriends.has(el.dataset.uid);
            el.classList.toggle('selected', isSel);
        });

        this._updateFriendsCounter();
    },

    _updateFriendsCounter() {
        const el = document.getElementById('challengeFriendsCounter');
        if (!el) return;
        const maxFriends = this.getMaxParticipants() - 1;
        const premium = hasPremium() ? ' (Premium)' : '';
        el.textContent = `Выбрано: ${this._selectedFriends.size} из ${maxFriends}${premium}`;
    },

    async send() {
        const user = firebase.auth().currentUser;
        if (!user) {
            showToast('❌ Не авторизован');
            return;
        }

        const selectedFriends = Array.from(this._selectedFriends);
        if (selectedFriends.length === 0) {
            showToast('⚠️ Выберите хотя бы одного друга');
            return;
        }

        const maxFriends = this.getMaxParticipants() - 1;
        if (selectedFriends.length > maxFriends) {
            if (!hasPremium()) {
                openModal('premiumModal');
            } else {
                showToast(`⚠️ Максимум ${maxFriends} друзей`);
            }
            return;
        }

        // Проверка лимита активных ещё раз
        if (this._getActiveCount() >= this.getMaxActiveChallenges()) {
            showToast(`⚠️ Максимум ${this.getMaxActiveChallenges()} активных вызовов`);
            return;
        }

        const type = document.getElementById('challengeTypeSelect').value;
        const duration = parseInt(document.getElementById('challengeDurationSelect').value);
        const target = parseInt(document.getElementById('challengeTargetInput').value);

        if (!target || target < 1) {
            showToast('⚠️ Укажите цель');
            return;
        }

        const btn = document.getElementById('challengeSendBtn');
        btn.disabled = true;
        btn.textContent = 'Отправка...';

        try {
            // Мой профиль
            const ownProfile = await getUserProfile(user.uid);
            const myName = ownProfile.success
                ? ownProfile.data.displayName || 'Пользователь'
                : user.displayName || 'Пользователь';

            // Профили друзей (батч)
            const profilesMap = await getProfilesBatch(selectedFriends);

            // Формируем участников
            const participants = [
                {
                    id: user.uid,
                    name: myName,
                    accepted: true, // я сразу принял
                    surrendered: false,
                    progress: 0
                }
            ];

            selectedFriends.forEach((fid) => {
                const p = profilesMap[fid] || {};
                participants.push({
                    id: fid,
                    name: p.displayName || 'Пользователь',
                    accepted: null, // ждём ответа
                    surrendered: false,
                    progress: 0
                });
            });

            const participantIds = participants.map((p) => p.id);

            const docRef = await firebase.firestore().collection('challenges').add({
                participants,
                participantIds,
                type,
                target,
                duration,
                status: 'pending',
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                startedAt: null,
                endDate: null,
                completedAt: null,
                winners: [],
                completedReason: null,
                hiddenFor: []
            });

            // Уведомления друзьям (не ждём завершения)
            const notifPromises = selectedFriends.map((fid) =>
                firebase
                    .firestore()
                    .collection('notifications')
                    .add({
                        to: fid,
                        from: user.uid,
                        fromName: myName,
                        type: 'challenge_invite',
                        challengeId: docRef.id,
                        message: `${myName} бросает вам вызов!`,
                        read: false,
                        createdAt: firebase.firestore.FieldValue.serverTimestamp()
                    })
                    .catch(() => {})
            );
            Promise.all(notifPromises);

            closeModal('createChallengeModal');
            showToast(
                `✅ Вызов отправлен ${selectedFriends.length} ${declOfNum(selectedFriends.length, ['другу', 'друзьям', 'друзьям'])}`
            );
        } catch (err) {
            console.error('Challenge send error:', err);
            showToast('❌ Не удалось отправить вызов');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Отправить';
        }
    },

    // ─────────────────────────────────────────
    // ВХОДЯЩИЕ ПРИГЛАШЕНИЯ (очередь)
    // ─────────────────────────────────────────
    _checkIncomingQueue() {
        const user = firebase.auth().currentUser;
        if (!user) return;

        // Ищем pending, где я не ответил
        const pendingForMe = this.list.filter(
            (c) =>
                c.status === 'pending' &&
                (c.participants || []).some((p) => p.id === user.uid && p.accepted === null)
        );

        // Добавляем новые в очередь, не дублируя
        pendingForMe.forEach((c) => {
            const alreadyQueued = this._incomingQueue.some((x) => x.id === c.id);
            const isCurrent = this._currentIncoming && this._currentIncoming.id === c.id;
            if (!alreadyQueued && !isCurrent) {
                this._incomingQueue.push(c);
            }
        });

        this._tryShowNextIncoming();
    },

    _tryShowNextIncoming() {
        if (this._incomingModalOpen) return;
        if (!this._currentIncoming && this._incomingQueue.length === 0) return;

        // Проверяем, можно ли сейчас показывать
        if (!this._canShowChallengeModal()) {
            if (this._incomingRetryTimer) clearTimeout(this._incomingRetryTimer);
            this._incomingRetryTimer = setTimeout(() => {
                this._tryShowNextIncoming();
            }, 1500);
            return;
        }

        // Если текущий уже показан — выходим
        if (this._currentIncoming && this._incomingModalOpen) return;

        // Берём следующий
        if (!this._currentIncoming) {
            this._currentIncoming = this._incomingQueue.shift();
        }
        if (!this._currentIncoming) return;

        // Обновляем данные из свежего snapshot
        const fresh = this.list.find((c) => c.id === this._currentIncoming.id);
        if (!fresh || fresh.status !== 'pending') {
            // Уже неактуально — берём следующий
            this._currentIncoming = null;
            this._tryShowNextIncoming();
            return;
        }
        this._currentIncoming = fresh;

        this._showIncomingModal(fresh);
    },

    _showIncomingModal(challenge) {
        const user = firebase.auth().currentUser;
        if (!user) return;

        const me = (challenge.participants || []).find((p) => p.id === user.uid);
        if (!me || me.accepted !== null) return; // уже ответил

        const textEl = document.getElementById('incomingChallengeText');
        const taskEl = document.getElementById('incomingChallengeTask');
        const durationEl = document.getElementById('incomingChallengeDuration');

        // Кто пригласил? Первый принявший не я = автор
        const other = (challenge.participants || []).find((p) => p.id !== user.uid);
        const fromName = other ? other.name : 'Пользователь';

        if (textEl) textEl.textContent = `${fromName} бросает вам вызов!`;

        const u = this._UNITS[challenge.type] || this._UNITS.workouts;
        const targetWord = declOfNum(challenge.target, [u.one, u.few, u.many]);
        const durationWord = declOfNum(challenge.duration, ['день', 'дня', 'дней']);

        if (taskEl) taskEl.textContent = `Выполнить ${challenge.target} ${targetWord}`;
        if (durationEl) durationEl.textContent = `за ${challenge.duration} ${durationWord}`;

        this._incomingModalOpen = true;
        openModal('incomingChallengeModal');
    },

    async acceptIncoming() {
        const c = this._currentIncoming;
        if (!c) return;

        const user = firebase.auth().currentUser;
        if (!user) return;

        try {
            const updatedParticipants = (c.participants || []).map((p) =>
                p.id === user.uid ? { ...p, accepted: true } : p
            );

            const updateData = { participants: updatedParticipants };
            const transition = this._computePendingTransition({
                ...c,
                participants: updatedParticipants
            });
            Object.assign(updateData, transition || {});

            await firebase.firestore().collection('challenges').doc(c.id).update(updateData);

            showToast('✅ Вызов принят!');
        } catch (err) {
            console.error('Challenge accept error:', err);
            showToast('❌ Не удалось принять вызов');
        }

        this._incomingModalOpen = false;
        this._currentIncoming = null;
        closeModal('incomingChallengeModal');
        setTimeout(() => this._tryShowNextIncoming(), 400);
    },

    async declineIncoming() {
        const c = this._currentIncoming;
        if (!c) return;

        const user = firebase.auth().currentUser;
        if (!user) return;

        try {
            const updatedParticipants = (c.participants || []).map((p) =>
                p.id === user.uid ? { ...p, accepted: false } : p
            );

            const updateData = { participants: updatedParticipants };
            const transition = this._computePendingTransition({
                ...c,
                participants: updatedParticipants
            });
            Object.assign(updateData, transition || {});

            await firebase.firestore().collection('challenges').doc(c.id).update(updateData);

            showToast('❌ Вызов отклонён');
        } catch (err) {
            console.error('Challenge decline error:', err);
        }

        this._incomingModalOpen = false;
        this._currentIncoming = null;
        closeModal('incomingChallengeModal');
        setTimeout(() => this._tryShowNextIncoming(), 400);
    },

    // ─────────────────────────────────────────
    // ЛОГИКА ПЕРЕХОДА pending → active/cancelled
    // ─────────────────────────────────────────
    /**
     * Проверяет: все ли определились? Возвращает объект с полями,
     * которые нужно записать в Firestore, или null если ещё ждём.
     */
    _computePendingTransition(challenge) {
        const participants = challenge.participants || [];
        const allAnswered = participants.every((p) => p.accepted !== null);

        if (!allAnswered) return null;

        const acceptedCount = participants.filter((p) => p.accepted === true).length;

        if (acceptedCount >= 2) {
            const now = new Date();
            const endDate = new Date(now);
            endDate.setDate(endDate.getDate() + challenge.duration);

            return {
                status: 'active',
                startedAt: firebase.firestore.FieldValue.serverTimestamp(),
                endDate: endDate.toISOString()
            };
        } else {
            return {
                status: 'cancelled'
            };
        }
    },

    // ─────────────────────────────────────────
    // ПРОВЕРКА ТАЙМАУТА pending (24 часа)
    // ─────────────────────────────────────────
    _checkPendingTimeout(challenge) {
        if (challenge.status !== 'pending') return null;
        const createdAt = challenge.createdAt?.seconds
            ? challenge.createdAt.seconds * 1000
            : challenge.createdAt
              ? new Date(challenge.createdAt).getTime()
              : 0;
        if (!createdAt) return null;
        if (Date.now() - createdAt < this.PENDING_TIMEOUT_MS) return null;

        // Все не ответившие = отклонившие
        const updatedParticipants = (challenge.participants || []).map((p) => ({
            ...p,
            accepted: p.accepted === null ? false : p.accepted
        }));

        return updatedParticipants;
    },

    // ─────────────────────────────────────────
    // МОДАЛКА ДЕТАЛЕЙ
    // ─────────────────────────────────────────
    openDetail(challengeId) {
        const user = firebase.auth().currentUser;
        if (!user) {
            showToast('❌ Не авторизован');
            return;
        }

        const c = this.list.find((x) => x.id === challengeId);
        if (!c) {
            showToast('❌ Вызов не найден');
            console.warn('[Challenge] нет в списке:', challengeId);
            return;
        }

        const me = this._getMe(c);
        if (!me) {
            showToast('❌ Вы не участник вызова');
            console.warn('[Challenge] _getMe вернул null', {
                myId: user.uid,
                participants: c.participants,
                participantIds: c.participantIds
            });
            return;
        }

        // Если я ещё не ответил — показываем старую incomingChallengeModal
        if (c.status === 'pending' && me.accepted === null) {
            this._currentIncoming = c;
            this._incomingModalOpen = false;
            this._showIncomingModal(c);
            return;
        }

        this._detailId = challengeId;
        this._renderDetail();
        openModal('challengeDetailModal');
    },

    _renderDetail() {
        const c = this.list.find((x) => x.id === this._detailId);
        if (!c) {
            closeModal('challengeDetailModal');
            return;
        }

        const myId = this._getMyId();
        const me = this._getMe(c);

        // Заголовок
        document.getElementById('challengeDetailTitle').textContent = this._TITLES[c.type] || 'Вызов';

        // Subtitle
        const subEl = document.getElementById('challengeDetailSubtitle');
        subEl.textContent = this._getSubtitle(c);

        // Инфо
        document.getElementById('challengeDetailTarget').textContent =
            `${c.target} ${this._formatUnit(c.type, c.target)}`;
        document.getElementById('challengeDetailStart').textContent = this._formatTs(c.startedAt);
        const endDateToShow = c.status === 'completed' ? c.completedAt : c.endDate;

        document.getElementById('challengeDetailEnd').textContent = endDateToShow
            ? c.status === 'completed'
                ? this._formatTs(endDateToShow) // completedAt — Timestamp
                : this._formatDate(endDateToShow) // endDate — ISO-строка
            : '—';
        document.getElementById('challengeDetailParticipants').textContent = (c.participants || []).length;

        // Лидерборд
        this._renderLeaderboard(c);

        // Кнопка действия
        const finishBtn = document.getElementById('challengeDetailFinishBtn');
        const action = this._getFinishAction(c, me);
        if (action) {
            finishBtn.style.display = '';
            finishBtn.textContent = action.text;
            finishBtn.className = 'btn ' + (action.variant === 'danger' ? 'btn-danger' : 'btn-secondary');
            finishBtn.onclick = () => action.handler();
        } else {
            finishBtn.style.display = 'none';
        }
    },

    _renderLeaderboard(c) {
        const container = document.getElementById('challengeLeaderboard');
        if (!container) return;

        const myId = this._getMyId();
        const participants = c.participants || [];

        if (participants.length === 0) {
            container.innerHTML = `
            <div style="text-align:center; color:var(--slate); padding:1rem; font-size:0.8rem;">
                Нет участников
            </div>`;
            return;
        }

        // Сортируем: активные по прогрессу desc, сдавшиеся — в конец
        const sorted = [...participants].sort((a, b) => {
            // сдавшиеся в конец
            if (a.surrendered && !b.surrendered) return 1;
            if (!a.surrendered && b.surrendered) return -1;
            // ожидающие ответа — в конец
            if (a.accepted === null && b.accepted !== null) return 1;
            if (a.accepted !== null && b.accepted === null) return -1;
            // иначе — по прогрессу
            return (b.progress || 0) - (a.progress || 0);
        });

        const isCompleted = c.status === 'completed';
        const winners = c.winners || [];

        container.innerHTML = sorted
            .map((p, i) => {
                const isMe = p.id === myId;
                const isWinner = winners.includes(p.id);
                const place = i + 1;

                // Процент прогресса
                const pct = c.target > 0 ? Math.min(100, Math.round(((p.progress || 0) / c.target) * 100)) : 0;

                // Статус-метка
                let status = '';
                if (p.surrendered) {
                    status = ' · сдался';
                } else if (p.accepted === null) {
                    status = ' · ждём ответа';
                } else if (p.accepted === false) {
                    status = ' · отклонил';
                }

                return `
            <div class="challenge-lb-row">
                <div class="challenge-lb-place">${escapeHtml(place)}</div>
                <div class="challenge-lb-body">
                    <div class="challenge-lb-name-row">
                        <span class="challenge-lb-name">
                            ${escapeHtml(isMe ? 'Вы' : p.name || 'Пользователь')}${escapeHtml(status)}
                        </span>
                        <span class="challenge-lb-value">
                            ${escapeHtml(p.progress || 0)}/${escapeHtml(c.target)}
                        </span>
                    </div>
                    <div class="challenge-lb-bar">
                        <div class="challenge-lb-fill" style="width:${escapeHtml(pct)}%;"></div>
                    </div>
                </div>
            </div>
        `;
            })
            .join('');
    },

    _getSubtitle(c) {
        if (c.status === 'pending') {
            const total = (c.participants || []).length;
            const answered = (c.participants || []).filter((p) => p.accepted !== null).length;
            return `Ожидаем ответов · ${answered} из ${total}`;
        }
        if (c.status === 'active') {
            const days = Math.max(0, Math.ceil((new Date(c.endDate).getTime() - Date.now()) / 86400000));
            return `Активный · ${days} ${declOfNum(days, ['день', 'дня', 'дней'])} осталось`;
        }
        if (c.status === 'completed') {
            const myId = this._getMyId();
            const winners = c.winners || [];

            // Победа / Проигрыш / Ничья
            if (winners.length === 0) {
                return 'Ничья';
            }
            if (winners.length > 1 && winners.includes(myId)) {
                return 'Ничья (лидеры)';
            }
            if (winners.includes(myId)) {
                return 'Победа!';
            }
            return 'Проигрыш';
        }
        if (c.status === 'cancelled') {
            return 'Отменён';
        }
        return '';
    },

    _getFinishAction(c, me) {
        const myId = this._getMyId();
        if (!me) return null;

        // Сдаться (pending, я принял, но не могу ждать / active)
        if ((c.status === 'pending' || c.status === 'active') && !me.surrendered && me.accepted === true) {
            return {
                text: 'Сдаться',
                variant: 'danger',
                handler: () => this._confirmSurrender(c)
            };
        }

        // Скрыть из истории (completed)
        if (c.status === 'completed' && !this._isChallengeHidden(c)) {
            return {
                text: 'Скрыть из истории',
                variant: 'danger',
                handler: () => this._confirmHideFromHistory(c)
            };
        }

        return null;
    },

    // ─────────────────────────────────────────
    // ДЕЙСТВИЯ ИЗ МОДАЛКИ
    // ─────────────────────────────────────────
    _confirmSurrender(c) {
        showConfirmModal(
            'Сдаться?',
            'Вы выйдете из вызова. Остальные продолжат соревноваться. Отменить действие нельзя.',
            () => this._surrender(c),
            'Сдаться'
        );
    },

    _confirmHideFromHistory(c) {
        showConfirmModal(
            'Скрыть из истории?',
            'Вызов исчезнет из вашего списка. Если его скроют все участники — он удалится навсегда.',
            () => this._hideFromHistory(c),
            'Скрыть'
        );
    },

    async _surrender(c) {
        const myId = this._getMyId();
        if (!myId) return;

        try {
            const updatedParticipants = (c.participants || []).map((p) =>
                p.id === myId ? { ...p, surrendered: true } : p
            );

            const updateData = { participants: updatedParticipants };

            // Активные после моей сдачи (приняли и не сдались)
            const activeList = updatedParticipants.filter((p) => p.accepted === true && !p.surrendered);

            // Активные с прогрессом > 0 — кандидаты в победители
            const withProgress = activeList.filter((p) => (p.progress || 0) > 0);

            if (activeList.length >= 2) {
                // ★ Есть 2+ активных — соревнование продолжается.
                // Статус НЕ меняем. Я просто выхожу.
                // Помечаем, что вызов для меня «завершён» — через поле.
                updateData[`surrenderedAt.${myId}`] = firebase.firestore.FieldValue.serverTimestamp();
            } else {
                // 0 или 1 активных — соревнование не может продолжаться.
                if (withProgress.length > 0) {
                    // ★ Есть кто-то с прогрессом → он побеждает
                    const maxProg = Math.max(...withProgress.map((p) => p.progress || 0));
                    const winners = withProgress.filter((p) => (p.progress || 0) === maxProg).map((p) => p.id);

                    updateData.status = 'completed';
                    updateData.winners = winners;
                    updateData.completedReason = 'surrender';
                    updateData.completedAt = firebase.firestore.FieldValue.serverTimestamp();
                } else {
                    // ★ Никто не имеет прогресса → удаляем вызов
                    await firebase.firestore().collection('challenges').doc(c.id).delete();
                    showToast('🏳️ Вызов отменён');
                    this._detailId = null;
                    closeModal('challengeDetailModal');
                    return;
                }
            }

            await firebase.firestore().collection('challenges').doc(c.id).update(updateData);

            showToast('🏳️ Вы сдались');
        } catch (err) {
            console.error('Surrender error:', err);
            showToast('❌ Не удалось сдаться');
        }

        this._detailId = null;
        closeModal('challengeDetailModal');
    },

    async _hideFromHistory(c) {
        const myId = this._getMyId();
        if (!myId) return;

        try {
            const hiddenFor = Array.from(new Set([...(c.hiddenFor || []), myId]));
            const allHidden = (c.participants || []).every((p) => hiddenFor.includes(p.id));

            if (allHidden) {
                // Все скрыли — удаляем документ
                await firebase.firestore().collection('challenges').doc(c.id).delete();
            } else {
                await firebase.firestore().collection('challenges').doc(c.id).update({
                    hiddenFor
                });
            }

            showToast('✅ Скрыто из истории');
        } catch (err) {
            console.error('Hide error:', err);
        }

        this._detailId = null;
        closeModal('challengeDetailModal');
    },

    // ─────────────────────────────────────────
    // ПЕРЕСЧЁТ ПРОГРЕССА
    // ─────────────────────────────────────────
    _maybeRefreshStatuses() {
        const now = Date.now();
        if (now - this._lastStatusCheck < this._STATUS_CHECK_COOLDOWN) return;
        if (this._statusRefreshing) return;

        this._lastStatusCheck = now;
        this.refreshStatuses();
    },

    async refreshStatuses() {
        if (this._statusRefreshing) return;
        this._statusRefreshing = true;

        try {
            const user = firebase.auth().currentUser;
            if (!user) return;

            // 1. Таймауты pending
            for (const c of this.list) {
                if (c.status !== 'pending') continue;
                const timeout = this._checkPendingTimeout(c);
                if (timeout) {
                    const transition = this._computePendingTransition({
                        ...c,
                        participants: timeout
                    });
                    const updateData = { participants: timeout };
                    Object.assign(updateData, transition || {});
                    try {
                        await firebase.firestore().collection('challenges').doc(c.id).update(updateData);
                    } catch (e) {}
                }
            }

            // 2. Пересчёт активных
            const activeList = this.list.filter((c) => c.status === 'active');
            for (const c of activeList) {
                await this._refreshActiveChallenge(c);
            }
        } finally {
            this._statusRefreshing = false;
        }
    },

    async _refreshActiveChallenge(c) {
        const participants = c.participants || [];
        const accepted = participants.filter((p) => p.accepted === true && !p.surrendered);

        if (accepted.length === 0) return;

        let changed = false;
        const updated = [...participants];

        // Пересчёт прогресса для каждого
        for (let i = 0; i < updated.length; i++) {
            const p = updated[i];
            if (p.accepted !== true || p.surrendered) continue;
            try {
                const newProg = await this.calcProgress(p.id, c.type, c.startedAt, c.endDate);
                if (newProg !== p.progress) {
                    updated[i] = { ...p, progress: newProg };
                    changed = true;
                }
            } catch (e) {}
        }

        // Проверяем условия завершения
        const now = Date.now();
        const endMs = new Date(c.endDate).getTime();
        const timeExpired = now >= endMs;

        const reached = updated.filter((p) => p.accepted === true && !p.surrendered && p.progress >= c.target);

        let finalize = null;

        if (reached.length > 0) {
            // Кто-то достиг цели
            const maxProg = Math.max(...reached.map((p) => p.progress));
            const winners = reached.filter((p) => p.progress === maxProg).map((p) => p.id);
            finalize = {
                status: 'completed',
                winners,
                completedReason: 'target',
                completedAt: firebase.firestore.FieldValue.serverTimestamp()
            };
        } else if (timeExpired) {
            // Время истекло
            const activeP = updated.filter((p) => p.accepted === true && !p.surrendered);
            if (activeP.length === 0) {
                finalize = { status: 'cancelled' };
            } else {
                const maxProg = Math.max(...activeP.map((p) => p.progress));
                const winners = activeP.filter((p) => p.progress === maxProg).map((p) => p.id);
                finalize = {
                    status: 'completed',
                    winners,
                    completedReason: 'time',
                    completedAt: firebase.firestore.FieldValue.serverTimestamp()
                };
            }
        }

        const updateData = {};
        if (changed) updateData.participants = updated;
        if (finalize) Object.assign(updateData, finalize);

        if (Object.keys(updateData).length > 0) {
            try {
                await firebase.firestore().collection('challenges').doc(c.id).update(updateData);
            } catch (e) {}
        }
    },

    async calcProgress(userId, type, startDate, endDate) {
        try {
            const result = await getUserWorkoutsFromFirestore(userId);
            if (!result.success) return 0;

            const start = startDate
                ? startDate.seconds
                    ? startDate.seconds * 1000
                    : new Date(startDate).getTime()
                : 0;
            const end = endDate ? new Date(endDate).getTime() : Date.now();

            const filtered = result.data.filter((w) => {
                const t = new Date(w.date).getTime();
                return t >= start && t <= end && !w.isSingle && getWorkoutIcon(w) !== 'charging';
            });

            if (type === 'workouts') return filtered.length;

            if (type === 'minutes') {
                const sec = filtered.reduce((sum, w) => sum + (w.durationSeconds || 0), 0);
                return Math.floor(sec / 60);
            }

            const keywordMap = {
                pushups: ['отжимани'],
                pullups: ['подтягивани'],
                squats: ['приседани']
            };
            const keywords = keywordMap[type];
            if (!keywords) return 0;

            let total = 0;
            filtered.forEach((w) => {
                (w.exercises || []).forEach((ex) => {
                    if (!ex.completed) return;
                    const name = String(ex.name || '').toLowerCase();
                    if (!keywords.some((k) => name.includes(k))) return;
                    const sets = parseInt(ex.sets) || 0;
                    const repsStr = String(ex.reps || '');
                    const repsValue = parseFloat(repsStr.replace(/[^0-9.]/g, '')) || 0;
                    total += sets * repsValue;
                });
            });
            return total;
        } catch (e) {
            return 0;
        }
    },

    // Триггер мгновенного обновления после тренировки
    async onWorkoutFinished(userId) {
        const myActive = this.list.filter(
            (c) =>
                c.status === 'active' &&
                (c.participants || []).some((p) => p.id === userId && p.accepted === true && !p.surrendered)
        );
        for (const c of myActive) {
            await this._refreshActiveChallenge(c);
        }
    },

    // ─────────────────────────────────────────
    // ПРОВЕРКА: МОЖНО ЛИ ПОКАЗАТЬ МОДАЛКУ
    // ─────────────────────────────────────────
    _canShowChallengeModal() {
        const user = firebase.auth().currentUser;
        if (!user) return false;

        const FORBIDDEN = [
            'page-hero',
            'page-loading',
            'page-login',
            'page-login-password',
            'page-register',
            'page-register-email',
            'page-register-password',
            'page-register-verify',
            'page-training-session',
            'page-task-session',
            'page-training-waiting',
            'page-coop-waiting',
            'page-finish',
            'page-coop-finish'
        ];
        for (const id of FORBIDDEN) {
            const el = document.getElementById(id);
            if (el && el.classList.contains('page-active')) return false;
        }

        const ALLOWED = ['page-workouts', 'page-stats', 'page-profile', 'page-feed'];
        const isInside = ALLOWED.some((id) => {
            const el = document.getElementById(id);
            return el && el.classList.contains('page-active');
        });
        if (!isInside) return false;

        const busy = document.querySelector(
            '.modal-overlay.modal-overlay-visible, .modal-overlay.modal-overlay-closing'
        );
        if (busy) return false;

        if (document.getElementById('tutorialOverlay')) return false;
        if (typeof tutorialActive !== 'undefined' && tutorialActive) return false;

        if (typeof modalQueue !== 'undefined' && modalQueue.length > 0) return false;
        if (typeof isModalQueueProcessing !== 'undefined' && isModalQueueProcessing) return false;

        if (window.CHANGELOG && typeof CHANGELOG.canShow === 'function') {
            try {
                if (CHANGELOG.canShow()) return false;
            } catch (e) {}
        }

        return true;
    },

    // ─────────────────────────────────────────
    // РЕНДЕР СПИСКА
    // ─────────────────────────────────────────

    render() {
        const container = document.getElementById('challengesContainer');
        if (!container) return;

        const user = firebase.auth().currentUser;

        if (!user) {
            container.innerHTML = '';
            return;
        }

        if (this._loading && !this._loaded) {
            container.innerHTML = Skeleton.itemCardList(3);
            return;
        }

        const myId = user.uid;

        // Только незавершённые и видимые вызовы.
        const current = this.list.filter(
            (c) =>
                !this._isChallengeHidden(c) &&
                c.status !== 'cancelled' &&
                this._getEffectiveStatus(c) !== 'completed'
        );

        const pending = current.filter((c) => this._getEffectiveStatus(c) === 'pending');

        const active = current.filter((c) => this._getEffectiveStatus(c) === 'active');

        // Сортировка от новых к старым.
        const sortNewest = (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);

        pending.sort(sortNewest);
        active.sort(sortNewest);

        // Входящие приглашения.
        const incoming = pending.filter((c) => {
            const me = (c.participants || []).find((p) => p.id === myId);
            return me && me.accepted === null;
        });

        // Мои отправленные приглашения.
        const outgoing = pending.filter((c) => (c.participants || [])[0]?.id === myId);

        // Уже принятые входящие, которые ждут ответа остальных.
        const waiting = pending.filter((c) => {
            const me = (c.participants || []).find((p) => p.id === myId);

            return me && me.accepted === true && (c.participants || [])[0]?.id !== myId;
        });

        const renderGroup = (title, items) => {
            if (!items.length) return '';

            return `
            <div class="challenge-list-group">
                <div class="challenge-list-heading">${escapeHtml(title)}</div>
                ${items.map((c) => this._renderCard(c, myId)).join('')}
            </div>
        `;
        };

        let html = '';

        if (incoming.length || outgoing.length || waiting.length) {
            html += `
            <div class="challenge-attention-section">
                <div class="challenge-section-heading">
                    Требуют внимания
                </div>

                ${renderGroup('Входящие приглашения', incoming)}
                ${renderGroup('Мои приглашения', outgoing)}
                ${renderGroup('Ожидают ответа', waiting)}
            </div>
        `;
        }

        // Активные соревнования выводятся сразу, без дополнительного заголовка.
        html += active.map((c) => this._renderCard(c, myId)).join('');

        if (!html) {
            container.innerHTML = `
            <div class="empty-state"
                 style="box-shadow:none; padding:1rem; margin-bottom:0.5rem">
                <span class="empty-icon">🎯</span>
                <h3 class="empty-title">Пока нет вызовов</h3>
                <p class="empty-text">
                    Брось другу вызов и узнай, кто добьётся большего результата.
                </p>
            </div>
        `;
            return;
        }

        container.innerHTML = html;
    },

    openHistory() {
        this.renderHistory();
        openModal('challengeHistoryModal');
    },

    renderHistory() {
        const container = document.getElementById('challengeHistoryContainer');
        const count = document.getElementById('challengeHistoryCount');

        if (!container || !count) return;

        const user = firebase.auth().currentUser;

        if (!user) return;

        if (this._loading && !this._loaded) {
            count.textContent = 'Всего вызовов: 0';
            container.innerHTML = Skeleton.itemCardList(3);
            return;
        }

        const myId = user.uid;

        const history = this.list.filter(
            (c) =>
                !this._isChallengeHidden(c) &&
                c.status !== 'cancelled' &&
                this._getEffectiveStatus(c) === 'completed'
        );

        const getTimestamp = (value) => {
            if (!value) return 0;
            if (value.seconds) return value.seconds;

            const time = new Date(value).getTime();
            return Number.isFinite(time) ? time / 1000 : 0;
        };

        history.sort(
            (a, b) => getTimestamp(b.completedAt || b.createdAt) - getTimestamp(a.completedAt || a.createdAt)
        );

        count.textContent = `Всего вызовов: ${history.length}`;

        if (!history.length) {
            container.innerHTML = `
            <div class="empty-state"
                 style="box-shadow:none; padding:1rem;">
                <span class="empty-icon">🏆</span>
                <h3 class="empty-title">История пока пуста</h3>
                <p class="empty-text">
                    Здесь появятся завершённые вызовы.
                </p>
            </div>
        `;
            return;
        }

        localPages(container, history, 12, (c) => this._renderCard(c, myId, true));
    },

    openHistoryDetail(challengeId) {
        closeModal('challengeHistoryModal');

        setTimeout(() => {
            this.openDetail(challengeId);
        }, 650);
    },

    _renderCard(c, myId, fromHistory = false) {
        const title = this._TITLES[c.type] || 'Вызов';
        const participants = c.participants || [];
        const me = participants.find((p) => p.id === myId);
        const eff = this._getEffectiveStatus(c);

        let statusHtml = '';
        let bodyHtml = '';

        // ── PENDING ──
        if (eff === 'pending') {
            const answered = participants.filter((p) => p.accepted !== null).length;
            const total = participants.length;

            statusHtml = `<span class="challenge-lb-badge">Ждём</span>`;
            bodyHtml = `
            <div class="challenge-participants-line">
                ${escapeHtml(participants.map((p) => p.name).join(' · '))}
            </div>
            <div class="challenge-participants-line">
                ${escapeHtml(
                    me && me.accepted === null ? 'Ожидает вашего ответа' : `Приняли ${answered} из ${total}`
                )}
            </div>
        `;
        }

        // ── ACTIVE ──
        else if (eff === 'active') {
            const days = Math.max(0, Math.ceil((new Date(c.endDate).getTime() - Date.now()) / 86400000));
            statusHtml = `<span class="challenge-lb-badge">${escapeHtml(days)} ${escapeHtml(declOfNum(days, ['день', 'дня', 'дней']))}</span>`;

            const sorted = [...participants]
                .filter((p) => p.accepted === true)
                .sort((a, b) => (b.progress || 0) - (a.progress || 0));

            const top = sorted.slice(0, 3);
            bodyHtml =
                this._renderMiniBoard(top, c, myId, false) +
                (sorted.length > 3
                    ? `<div style="color:var(--slate);font-style:italic;font-size:0.7rem;margin-top:0.2rem;">
                       … и ещё ${escapeHtml(sorted.length - 3)}
                   </div>`
                    : '');
        }

        // ── COMPLETED (включая случай, когда я сдался, а вызов ещё active) ──
        else if (eff === 'completed') {
            const iSurrendered = c.status === 'active' && c.surrenderedAt && c.surrenderedAt[myId];

            let resultText = '';
            if (iSurrendered) {
                resultText = 'Вы сдались';
            } else {
                const iWon = (c.winners || []).includes(myId);
                if (c.completedReason === 'lastStanding') {
                    resultText = iWon ? 'Победа (соперники сдались)' : 'Проигрыш';
                } else if (c.completedReason === 'surrender') {
                    resultText = iWon ? 'Победа' : 'Проигрыш';
                } else if ((c.winners || []).length === 0) {
                    resultText = 'Ничья';
                } else if (iWon && (c.winners || []).length > 1) {
                    resultText = 'Ничья';
                } else if (iWon) {
                    resultText = 'Победа!';
                } else {
                    resultText = 'Проигрыш';
                }
            }

            statusHtml = iSurrendered
                ? `<span class="challenge-lb-badge">Сдался</span>`
                : `<span class="challenge-lb-badge">${escapeHtml(this._formatTs(c.completedAt))}</span>`;

            const sorted = [...participants].sort((a, b) => (b.progress || 0) - (a.progress || 0));

            bodyHtml =
                this._renderMiniBoard(sorted, c, myId, true) +
                `<div class="challenge-result-text">${escapeHtml(resultText)}</div>`;
        }

        return `
<div class="challenge-card" onclick="${escapeHtml(
            fromHistory
                ? `Challenges.openHistoryDetail(${JSON.stringify(String(c.id))})`
                : `Challenges.openDetail(${JSON.stringify(String(c.id))})`
        )}">
            <div class="challenge-header">
                <div class="challenge-title">🎯 ${escapeHtml(title)}</div>
                ${statusHtml}
            </div>
            ${bodyHtml}
        </div>
    `;
    },

    /**
     * Универсальный рендер мини-лидерборда.
     * @param {Array} rows — список участников
     * @param {Object} c — сам вызов
     * @param {string} myId — мой uid
     * @param {boolean} showWinner — рисовать ли «👑» у победителей (по умолчанию выключено)
     */
    _renderMiniBoard(rows, c, myId, showWinner) {
        const winners = c.winners || [];

        return `<div class="challenge-mini-board">
        ${rows
            .map((p, i) => {
                const isMe = p.id === myId;
                const isWinner = showWinner && winners.includes(p.id);
                const cls = i === 0 && !p.surrendered ? 'leader' : '';
                const pct = c.target > 0 ? Math.min(100, Math.round(((p.progress || 0) / c.target) * 100)) : 0;

                // ★ Сдался — пишем «сдался» по центру бара, из имени убираем
                const barLabel = p.surrendered ? `<span class="challenge-mini-bar-label">сдался</span>` : '';

                return `
                <div class="challenge-mini-row ${escapeHtml(cls)}">
                    <span class="challenge-mini-name">
                        ${escapeHtml(isMe ? 'Вы' : p.name)}
                    </span>
                    <div class="challenge-mini-bar">
                        <div class="challenge-mini-fill" style="width:${escapeHtml(pct)}%;"></div>
                        ${escapeHtml(barLabel)}
                    </div>
                    <span class="challenge-mini-value">${escapeHtml(p.progress || 0)}/${escapeHtml(c.target)}</span>
                </div>
            `;
            })
            .join('')}
    </div>`;
    }
};

// ═══════════════════════════════════════════════════════════
// ГЛОБАЛЬНЫЕ ОБЁРТКИ ДЛЯ HTML
// ═══════════════════════════════════════════════════════════
window.openCreateChallengeModal = function () {
    if (typeof Challenges !== 'undefined') Challenges.openCreate();
};
window.sendChallenge = function () {
    if (typeof Challenges !== 'undefined') Challenges.send();
};
window.acceptIncomingChallenge = function () {
    if (typeof Challenges !== 'undefined') Challenges.acceptIncoming();
};
window.declineIncomingChallenge = function () {
    if (typeof Challenges !== 'undefined') Challenges.declineIncoming();
};
window.closeChallengeResult = function () {
    if (typeof Challenges !== 'undefined') Challenges.closeResult?.();
};

window.updateChallengeHint = function () {
    const type = document.getElementById('challengeTypeSelect')?.value;
    const input = document.getElementById('challengeTargetInput');
    if (!input) return;
    const defaults = {
        workouts: 10,
        minutes: 100,
        pushups: 100,
        pullups: 50,
        squats: 150
    };
    input.value = defaults[type] || 10;
};

window.startChallengesListener = function () {
    if (typeof Challenges !== 'undefined') Challenges.subscribe();
};
window.stopChallengesListener = function () {
    if (typeof Challenges !== 'undefined') Challenges.unsubscribeAll();
};

window.Challenges = Challenges;
