window.shareProfile = openQRCodeModal;

async function checkFriendInviteLink() {
    const params = new URLSearchParams(window.location.search);
    const friendId = params.get('addFriend');

    if (!friendId) return;

    // Убираем параметр из URL
    window.history.replaceState({}, '', window.location.pathname);

    // ★★★ ВСЕГДА СОХРАНЯЕМ В localStorage — откроем, когда пользователь войдёт в приложение ★★★
    localStorage.setItem('pendingFriendInvite', friendId);

    // ★★★ ЕСЛИ ПОЛЬЗОВАТЕЛЬ УЖЕ В ПРИЛОЖЕНИИ — ОТКРЫВАЕМ СРАЗУ ★★★
    const user = await getFirebaseUser();
    if (user && isInsideApp()) {
        localStorage.removeItem('pendingFriendInvite');
        await openFriendInviteModal(friendId);
    }
}

// ★★★ ПРОВЕРКА: НАХОДИТСЯ ЛИ ПОЛЬЗОВАТЕЛЬ ВНУТРИ ПРИЛОЖЕНИЯ ★★★
function isInsideApp() {
    const appPages = ['page-workouts', 'page-stats', 'page-profile'];
    return appPages.some((id) => {
        const el = document.getElementById(id);
        return el && el.classList.contains('page-active');
    });
}

// ★★★ ОТКРЫВАЕМ ОТЛОЖЕННОЕ ПРИГЛАШЕНИЕ, КОГДА ПОЛЬЗОВАТЕЛЬ В ПРИЛОЖЕНИИ ★★★
function tryOpenPendingInvite() {
    if (FirstRun.blocked) return;
    // Сначала — приглашение в друзья
    const pendingInvite = localStorage.getItem('pendingFriendInvite');
    if (pendingInvite && isInsideApp()) {
        localStorage.removeItem('pendingFriendInvite');

        setTimeout(() => openFriendInviteModal(pendingInvite), 500);
    }

    // ★ Плюс — тренировка из ссылки
    const pendingWorkout = localStorage.getItem('pendingSharedWorkout');
    if (pendingWorkout && isInsideApp()) {
        localStorage.removeItem('pendingSharedWorkout');
        try {
            const payload = JSON.parse(pendingWorkout);

            setTimeout(() => applySharedWorkout(payload), 800);
        } catch (e) {
            console.warn('Ошибка разбора отложенной тренировки:', e);
        }
    }

    // Программа из ссылки
    const pendingProgramPostId = localStorage.getItem('pendingSharedProgramPostId');

    if (pendingProgramPostId && isInsideApp()) {
        localStorage.removeItem('pendingSharedProgramPostId');

        setTimeout(() => {
            addSharedProgramFromPost(pendingProgramPostId);
        }, 900);
    }
}

async function openFriendInviteModal(friendId) {
    try {
        const profileResult = await getUserProfile(friendId);
        if (!profileResult.success) {
            showToast('❌ Пользователь не найден');
            return;
        }

        const profile = profileResult.data;
        const name = profile.displayName || 'Пользователь';
        const xp = profile.totalXp || 0;
        const level = getCurrentLevel(xp);
        const progress = getXpProgress(xp);
        const nextLevel = getNextLevel(xp);
        const xpRounded = Math.round(xp);
        const progressText = nextLevel ? `${xpRounded}/${nextLevel.minXp} XP` : `${xpRounded}+ XP`;

        // ★★★ ЗАПОЛНЯЕМ ТУ ЖЕ МОДАЛКУ ★★★
        document.getElementById('friendProfileAvatar').textContent = name[0].toUpperCase();
        document.getElementById('friendProfileName').textContent = name;
        document.getElementById('friendProfileEmail').textContent = '';

        document.getElementById('friendLevelLvl').textContent = level.id + ' LVL';
        document.getElementById('friendLevelTitle').textContent = level.name;
        document.getElementById('friendLevelProgressText').textContent = progressText;
        document.getElementById('friendLevelFill').style.width = progress + '%';

        const achievements = profile.achievements || {};
        updateAchievementsUI('friendAchievements', achievements);
        const visible = getAchievementsVisibility();
        const achContainer = document.getElementById('friendAchievements');
        if (achContainer) achContainer.classList.toggle('hidden', !visible);

        // Статистика
        let workouts = [];
        let totalSeconds = 0;
        let totalExercises = 0;
        try {
            const workoutsResult = await getUserWorkoutsFromFirestore(friendId);
            if (workoutsResult.success) {
                workouts = workoutsResult.data.filter((w) => !(w.title || '').includes('Зарядка'));
                totalSeconds = workouts.reduce((sum, w) => sum + (w.durationSeconds || 0), 0);
                totalExercises = workouts.reduce((sum, w) => {
                    const completed = w.exercises?.filter((e) => e.completed === true).length || 0;
                    return sum + completed;
                }, 0);
            }
        } catch (e) {}

        document.getElementById('friendTotalWorkouts').textContent = workouts.length;
        document.getElementById('friendTotalMinutes').textContent = Math.floor(totalSeconds / 60);
        document.getElementById('friendTotalExercises').textContent = totalExercises;

        // ★★★ РЕНДЕРИМ КНОПКИ ДЛЯ ПРИГЛАШЕНИЯ ★★★
        const status = await getFriendshipStatus(friendId);
        renderFriendProfileActions('invite', friendId, status);

        openModal('friendProfileModal');
    } catch (error) {
        console.error('❌ Ошибка открытия приглашения:', error);
        showToast('❌ Не удалось загрузить профиль');
    }
}

// =================== РЕНДЕР КНОПОК В ПРОФИЛЕ ДРУГА ===================
function renderFriendProfileActions(mode, friendId, status) {
    const container = document.getElementById('friendProfileActions');
    if (!container) return;
    container.dataset.mode = mode;
    container.dataset.friendId = friendId;

    container.innerHTML = '';

    // ★★★ РЕЖИМ 1: ОБЫЧНЫЙ ПРОСМОТР ДРУГА ★★★
    if (mode === 'friend') {
        const removeBtn = document.createElement('button');
        removeBtn.className = 'btn btn-danger';
        removeBtn.style.flex = '1';
        removeBtn.id = 'friendRemoveBtn';
        removeBtn.textContent = 'Удалить';
        removeBtn.onclick = function () {
            if (!currentFriendId || !currentFriendData) {
                showToast('❌ Данные друга не загружены');
                return;
            }
            const friendName = currentFriendData.displayName || 'Пользователь';
            showConfirmModal(
                'Удалить друга?',
                `Вы уверены, что хотите удалить ${friendName} из друзей?`,
                async function () {
                    const result = await removeFriendFromList(currentFriendId);
                    if (result.success) {
                        closeModal('friendProfileModal');
                        currentFriendId = null;
                        currentFriendData = null;
                        await renderFriendsInProfile();
                        showToast(`✅ ${result.friendName || friendName} удалён из друзей`);
                    }
                },
                'Удалить'
            );
        };

        const closeBtn = document.createElement('button');
        closeBtn.className = 'btn btn-primary';
        closeBtn.style.flex = '1';
        closeBtn.textContent = 'Готово';
        closeBtn.onclick = function () {
            closeModal('friendProfileModal');
            currentFriendId = null;
            currentFriendData = null;
        };

        container.appendChild(removeBtn);
        container.appendChild(closeBtn);
        return;
    }

    // ★★★ РЕЖИМ 2: ПРИГЛАШЕНИЕ ПО ССЫЛКЕ ★★★
    if (mode === 'invite') {
        const closeBtn = document.createElement('button');
        closeBtn.className = 'btn btn-secondary';
        closeBtn.style.flex = '1';
        closeBtn.textContent = 'Закрыть';
        closeBtn.onclick = function () {
            closeModal('friendProfileModal');
        };

        const actionBtn = document.createElement('button');
        actionBtn.className = 'btn btn-primary';
        actionBtn.style.flex = '1';

        if (status === 'friends') {
            actionBtn.textContent = 'Уже в друзьях';
            actionBtn.disabled = true;
            actionBtn.style.opacity = '0.6';
            actionBtn.onclick = null;
        } else if (status === 'pending_sent') {
            actionBtn.textContent = 'Заявка отправлена';
            actionBtn.disabled = true;
            actionBtn.style.opacity = '0.6';
            actionBtn.onclick = null;
        } else if (status === 'pending_received') {
            actionBtn.textContent = 'Принять заявку';
            actionBtn.onclick = async function () {
                actionBtn.disabled = true;
                actionBtn.textContent = 'Принятие...';
                const requests = await getFriendRequests(friendId);
                if (requests.success) {
                    const req = requests.data.find((r) => r.from === friendId);
                    if (req) {
                        await acceptFriendRequest(req.id, friendId);
                        closeModal('friendProfileModal');
                    } else {
                        showToast('❌ Заявка не найдена');
                        actionBtn.disabled = false;
                        actionBtn.textContent = 'Принять заявку';
                    }
                }
            };
        } else {
            actionBtn.textContent = 'Добавить в друзья';
            actionBtn.onclick = async function () {
                actionBtn.disabled = true;
                actionBtn.textContent = 'Отправка...';
                const result = await sendFriendRequest(friendId);
                if (result.success) {
                    actionBtn.textContent = 'Заявка отправлена';
                    actionBtn.style.opacity = '0.6';
                    showToast('✅ Заявка отправлена!');
                } else {
                    actionBtn.disabled = false;
                    actionBtn.textContent = 'Добавить в друзья';
                    showToast('❌ ' + (result.error || 'Ошибка'));
                }
            };
        }

        container.appendChild(closeBtn);
        container.appendChild(actionBtn);
        return;
    }
}

// ★★★ ЗАПУСКАЕМ ПРИ ЗАГРУЗКЕ СТРАНИЦЫ ★★★
document.addEventListener('DOMContentLoaded', () => {
    checkFriendInviteLink();
    checkWorkoutShareLink();
    checkProgramShareLink();
});

// =================== QR-КОД ПРОФИЛЯ (ТОЛЬКО ЧЕРЕЗ API) ===================
async function openQRCodeModal() {
    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Вы не авторизованы');
        return;
    }

    const profileResult = await getUserProfile(user.uid);
    const profile = profileResult.success ? profileResult.data : {};
    const name = profile.displayName || 'Пользователь';

    const url = `${window.location.origin}${window.location.pathname}?addFriend=${user.uid}`;
    window._currentQRLink = url;

    document.getElementById('qrCodeUserName').textContent = name;

    const container = document.getElementById('qrCodeContainer');
    container.innerHTML = '';

    const img = document.createElement('img');
    img.src = localQRCode(url);
    img.width = 240;
    img.height = 240;
    img.alt = 'QR-код профиля';
    img.style.display = 'block';
    img.style.borderRadius = '8px';

    img.onerror = function () {
        container.innerHTML = `
            <div style="color:var(--slate);padding:1.5rem;text-align:center;font-size:0.85rem;">
                <i class="fa-solid fa-wifi" style="font-size:2rem;margin-bottom:0.5rem;display:block;"></i>
                Не удалось загрузить QR.<br>
                Проверьте интернет или скопируйте ссылку.
            </div>
        `;
    };

    container.appendChild(img);

    window._currentQRImageUrl = img.src;

    openModal('qrCodeModal');
}

// ★★★ СКАЧАТЬ ★★★
function downloadQRCode() {
    const name = document.getElementById('qrCodeUserName').textContent;
    const safeName = name.replace(/\s+/g, '-').replace(/[^\w\-]/g, '') || 'profile';

    if (!window._currentQRImageUrl) {
        showToast('❌ QR не сгенерирован');
        return;
    }

    fetch(window._currentQRImageUrl)
        .then((r) => r.blob())
        .then((blob) => {
            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.download = `sportapp-qr-${safeName}.png`;
            link.href = blobUrl;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
            showToast('✅ QR-код сохранён');
        })
        .catch(() => {
            window.open(window._currentQRImageUrl, '_blank');
            showToast('⚠️ Скачайте картинку вручную');
        });
}

// ★★★ СКОПИРОВАТЬ ССЫЛКУ ★★★
async function copyProfileShareLink() {
    if (!window._currentQRLink) {
        showToast('❌ Ссылка не готова');
        return;
    }

    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Вы не авторизованы');
        return;
    }

    const profileResult = await getUserProfile(user.uid);
    const name = profileResult.success ? profileResult.data.displayName || 'Пользователь' : 'Пользователь';

    const url = window._currentQRLink;
    const text = `${name} приглашает тебя в SportApp! Открой ссылку, чтобы добавить в друзья:`;

    // ★★★ ПРОБУЕМ НАТИВНОЕ МЕНЮ "ПОДЕЛИТЬСЯ" ★★★
    if (navigator.share) {
        try {
            await navigator.share({
                title: 'SportApp',
                text: text,
                url: url
            });

            return;
        } catch (error) {
            if (error.name === 'AbortError') {
                // Пользователь сам закрыл меню — ничего не делаем
                return;
            }
            // Реальная ошибка — идём в fallback
            console.warn('Web Share API не сработал:', error);
        }
    }

    // ★★★ FALLBACK — КОПИРУЕМ В БУФЕР ★★★
    const fullText = `${text}\n${url}`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(fullText);
            showToast('✅ Ссылка скопирована');
            return;
        } catch (err) {
            /* идём дальше */
        }
    }

    // Старый способ через textarea
    try {
        const textarea = document.createElement('textarea');
        textarea.value = fullText;
        textarea.style.position = 'fixed';
        textarea.style.top = '-1000px';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);

        if (ok) {
            showToast('✅ Ссылка скопирована');
        } else {
            showLinkForManualCopy(url);
        }
    } catch (err) {
        showLinkForManualCopy(url);
    }
}

// ★★★ РЕЗЕРВ — МОДАЛКА С ПОЛЕМ ДЛЯ КОПИРОВАНИЯ ★★★
function showLinkForManualCopy(url) {
    const old = document.getElementById('manualCopyModal');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'manualCopyModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div class="modal-title">Ваша ссылка</div>
            <p class="modal-text" style="margin-bottom:1rem;">
                Выделите ссылку и скопируйте вручную
            </p>
            <input
                type="text"
                id="manualCopyInput"
                class="form-input"
                value="${escapeHtml(url)}"
                readonly
                style="margin-bottom:1rem; text-align:center; font-size:0.8rem;"
                onclick="this.select();"
            />
            <button class="btn btn-primary" onclick="closeModal('manualCopyModal')">
                Понятно
            </button>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    setTimeout(() => {
        const input = document.getElementById('manualCopyInput');
        if (input) {
            input.focus();
            input.select();
        }
    }, 100);
}

// Привязка кнопок
document.getElementById('shareProfileBtn')?.addEventListener('click', openQRCodeModal);
document.getElementById('qrCodeCopyBtn')?.addEventListener('click', copyProfileShareLink);
document.getElementById('qrCodeDownloadBtn')?.addEventListener('click', downloadQRCode);
