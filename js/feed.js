// =================== ЛЕНТА (FEED) ===================
const POST_DATE_KEY = 'sportapp_lastPostDate'; // локальный кэш

/** Сегодняшняя дата в формате YYYY-MM-DD по локальному времени устройства */
function getLocalDateKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/** Проверка: может ли пользователь публиковать сегодня */
/** Проверка: может ли пользователь публиковать сегодня */
async function canPostToday() {
    const user = await getFirebaseUser();
    return user ? { allowed: true } : { allowed: false, reason: 'no-auth' };
}

/** Секунд до полуночи локального времени */
function secondsUntilMidnight() {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setHours(24, 0, 0, 0);
    return Math.floor((tomorrow - now) / 1000);
}

let _feedFilter = 'all';
let _feedPosts = [];
let _feedSearchQuery = '';
let _postImageBlob = null;
let _postShareLink = true; // по умолчанию «Да»

/**
 * Переключение фильтра: Все / Друзья
 */
function setFeedFilter(filter) {
    _feedFilter = filter;
    document.querySelectorAll('#page-feed .tab-btn').forEach((btn) => {
        btn.classList.toggle('tab-btn-active', btn.dataset.feedFilter === filter);
    });
    return loadFeed();
}
window.setFeedFilter = setFeedFilter;

// Вешаем обработчик на кнопки фильтра
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#page-feed .tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => setFeedFilter(btn.dataset.feedFilter));
    });
});

/**
 * Загрузка постов из Firestore
 */
async function loadFeed() {
    const container = document.getElementById('feedContainer');
    if (!container) return;
    const user = firebase.auth().currentUser;
    if (!user) {
        stopPages(container);
        container.textContent = 'Войдите, чтобы увидеть ленту.';
        return;
    }
    const currentUserId = user.uid,
        mine = _feedFilter === 'my',
        term = _feedSearchQuery;
    const posts = firebase.firestore().collection('posts');
    const newest = posts.orderBy('createdAt', 'desc');
    let query = mine ? posts.where('userId', '==', user.uid).orderBy('createdAt', 'desc') : newest;
    const seen = new Set();
    _feedPosts = [];
    const top = document.getElementById('feedScrollTopBtn');
    if (top) top.style.display = 'none';
    async function read(cursor) {
        let page;
        try {
            page = await queryPage(query, cursor, 8);
        } catch (e) {
            if (!mine || cursor || e.code !== 'failed-precondition') throw e;
            query = newest;
            page = await queryPage(query, null, 8);
        }
        const rows = page.rows
            .map((d) => ({ ...d.data(), id: d.id }))
            .filter(
                (p) =>
                    (!mine || p.userId === currentUserId) &&
                    !(p.contentType === 'program' && p.programData && !p.imageData) &&
                    (!term ||
                        [p.workoutTitle, p.userName].some((v) =>
                            String(v || '')
                                .toLowerCase()
                                .includes(term)
                        ))
            );
        return { ...page, rows: uniqueRows(rows, seen) };
    }
    return showPages(
        container,
        read,
        (rows) => {
            const html = rows
                .map((post) => {
                    const isMe = post.userId === currentUserId;
                    const avatarSrc =
                        post.userGender === 'female' ? 'images/avatar-woman.png' : 'images/avatar-men.png';
                    const timeStr = formatRelativeTime(post.createdAt);
                    const s = post.stats || {};
                    const isProgramPost = post.contentType === 'program';

                    // ★ Лайки
                    const likes = Array.isArray(post.likes) ? post.likes : [];
                    const isLiked = currentUserId && likes.includes(currentUserId);
                    const likeCount = likes.length;

                    return `
            <div class="feed-post" style="content-visibility:auto;contain-intrinsic-size:auto 480px" data-post-id="${escapeHtml(post.id)}">
                <div class="feed-post-header"
                     style="cursor:pointer;"
                     onclick="openPostAuthorProfile(${htmlArgument(post.userId)}, event)">
                    <div class="feed-post-avatar">
                        <img src="${escapeHtml(avatarSrc)}" alt="">
                    </div>
                    <div class="feed-post-info">
                        <div class="feed-post-name">${escapeHtml(post.userName || 'Пользователь')}</div>
                        <div class="feed-post-time">${escapeHtml(timeStr)}</div>
                    </div>
${
    isMe
        ? `
    <button class="feed-post-action-btn" title="Удалить"
            onclick="deletePost(${htmlArgument(post.id)}, event)">
        <i class="fa-regular fa-trash-can"></i>
    </button>
`
        : ''
}
                </div>

                <div class="feed-post-content">
                    <div class="feed-post-image">
                        <img src="${safePostImage(post.imageData)}" alt="" loading="lazy">
                    </div>
                    <div class="feed-post-body">
                        <div class="feed-post-title">${escapeHtml(post.workoutTitle || 'Тренировка')}</div>

${
    isProgramPost
        ? `
    <div class="feed-post-stats">
        <div class="feed-post-stat">
            <span class="feed-post-stat-label">Длительность</span>
            <span class="feed-post-stat-value">${escapeHtml(s.durationDays || 0)} дн.</span>
        </div>
        <div class="feed-post-stat">
            <span class="feed-post-stat-label">Тренировок</span>
            <span class="feed-post-stat-value">${escapeHtml(s.totalWorkouts || 0)}</span>
        </div>
        <div class="feed-post-stat">
            <span class="feed-post-stat-label">В неделю</span>
            <span class="feed-post-stat-value">${escapeHtml(s.weeklyWorkouts || 0)}/7</span>
        </div>
    </div>
`
        : `
    <div class="feed-post-stats">
        <div class="feed-post-stat">
            <span class="feed-post-stat-label">Время</span>
            <span class="feed-post-stat-value">${escapeHtml(s.minutes || 0)}</span>
        </div>
        <div class="feed-post-stat">
            <span class="feed-post-stat-label">Упражнений</span>
            <span class="feed-post-stat-value">${escapeHtml(s.completed || 0)}/${escapeHtml(s.total || 0)}</span>
        </div>
        <div class="feed-post-stat">
            <span class="feed-post-stat-label">Прогресс</span>
            <span class="feed-post-stat-value">+${escapeHtml(s.xp || 0)}</span>
        </div>
    </div>
`
}

                    </div>
                </div>

                <!-- ★★★ СКАЧИВАНИЯ + ЛАЙКИ ★★★ -->
                <div class="feed-post-footer">
${
    post.shareLink || post.programShareLink
        ? `
<span class="feed-download-stat ${escapeHtml(isPostDownloaded(post.id) ? 'downloaded' : '')}"
      data-post-id="${escapeHtml(post.id)}"
      title="${escapeHtml(
          post.contentType === 'program'
              ? `Добавить программу. Скачали ${post.downloads || 0} раз`
              : `Скачали тренировку ${post.downloads || 0} раз`
      )}"
      onclick="openPostDownloadModal(${htmlArgument(post.id)}, event)">
    <i class="fa-solid fa-download"></i>
    <span>${escapeHtml(post.downloads || 0)}</span>
</span>
`
        : ''
}
                    <button class="feed-like-btn ${escapeHtml(isLiked ? 'liked' : '')}"
                            data-post-id="${escapeHtml(post.id)}"
                            onclick="toggleFeedLike(${htmlArgument(post.id)}, event)">
                        <i class="${escapeHtml(isLiked ? 'fa-solid' : 'fa-regular')} fa-heart"></i>
                        <span>${escapeHtml(likeCount)}</span>
                    </button>
                </div>
            </div>
        `;
                })
                .join('');
            _feedPosts.push(...rows);
            if (top && !mine && _feedPosts.length) top.style.display = 'flex';
            return html;
        },
        feedEmpty(!term),
        Skeleton.feedPostList(2)
    );
}
window.loadFeed = loadFeed;
function feedEmpty(noPosts) {
    let title,
        text,
        actionHtml = '';

    if (noPosts) {
        if (_feedFilter === 'my') {
            title = 'Пока нет ваших постов';
            text = 'Поделитесь своей тренировкой — покажите прогресс друзьям!';
        } else {
            title = 'Пока нет постов';
            text = 'Станьте первым, кто поделится тренировкой!';
        }
        actionHtml = `
            <button class="btn btn-primary" onclick="tryOpenCreatePostModal()">
                <i class="fa-solid fa-plus"></i> Сделать пост
            </button>`;
    } else {
        title = 'Ничего не найдено';
        text = 'По вашему запросу ничего не найдено';
    }

    return `
        <div class="empty-state">
            <span class="empty-icon">${escapeHtml(noPosts ? '📷' : '🔍')}</span>
            <h3 class="empty-title">${escapeHtml(title)}</h3>
            <p class="empty-text">${escapeHtml(text)}</p>
            ${actionHtml}
        </div>`;
}

// =================== СЧЁТЧИК СКАЧИВАНИЙ ТРЕНИРОВКИ ===================
async function incrementPostDownloads(postId) {
    if (!postId) return;

    const user = await getFirebaseUser();
    if (!user) return;

    // ★ Уже скачивал на этом устройстве — не увеличиваем повторно
    if (isPostDownloaded(postId)) return;

    try {
        // ★ Пишем ТОЛЬКО downloads — это правило пропустит.
        // increment(1) гарантирует условие «старое + 1».
        await firebase
            .firestore()
            .collection('posts')
            .doc(postId)
            .update({
                downloads: firebase.firestore.FieldValue.increment(1)
            });

        markPostDownloaded(postId);

        const post = _feedPosts.find((p) => p.id === postId);
        if (post) {
            post.downloads = (post.downloads || 0) + 1;
            updateFeedDownloadCount(postId, post.downloads);
        }
    } catch (error) {
        console.error('❌ Не удалось увеличить счётчик:', error);
        if (error.code === 'permission-denied') {
            showToast('⚠️ Нет прав на обновление счётчика');
        } else {
            showToast('⚠️ Не удалось обновить счётчик скачиваний');
        }
    }
}

const DOWNLOADED_POSTS_KEY = 'downloadedPostIds';

function getDownloadedPosts() {
    try {
        const raw = JSON.parse(localStorage.getItem(accountKey(DOWNLOADED_POSTS_KEY)) || '[]');
        return Array.isArray(raw) ? raw : [];
    } catch {
        return [];
    }
}
function isPostDownloaded(postId) {
    return getDownloadedPosts().includes(postId);
}
function markPostDownloaded(postId) {
    const list = getDownloadedPosts();
    if (!list.includes(postId)) {
        list.push(postId);
        localStorage.setItem(accountKey(DOWNLOADED_POSTS_KEY), JSON.stringify(list));
    }
}

function updateFeedDownloadCount(postId, count) {
    const el = document.querySelector(`.feed-download-stat[data-post-id="${postId}"]`);
    if (!el) return;

    const span = el.querySelector('span');
    if (span) span.textContent = count;

    if (isPostDownloaded(postId)) {
        el.classList.add('downloaded');
    }
}

// =================== ЛАЙКИ В ЛЕНТЕ ===================
window.toggleFeedLike = async function (postId, event) {
    if (event) event.stopPropagation();

    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Войдите, чтобы ставить лайки');
        return;
    }

    const post = _feedPosts.find((p) => p.id === postId);
    if (!post) return;

    const likes = Array.isArray(post.likes) ? post.likes : [];
    const isLiked = likes.includes(user.uid);

    // ★ Оптимистичное обновление + пульс (только при постановке лайка)
    if (isLiked) {
        post.likes = likes.filter((id) => id !== user.uid);
    } else {
        post.likes = [...likes, user.uid];
    }
    updateFeedLikeButton(postId, post.likes, user.uid, true);

    try {
        await firebase
            .firestore()
            .collection('posts')
            .doc(postId)
            .update({
                likes: isLiked
                    ? firebase.firestore.FieldValue.arrayRemove(user.uid)
                    : firebase.firestore.FieldValue.arrayUnion(user.uid)
            });
    } catch (error) {
        console.error('❌ Ошибка лайка:', error);
        // ★ Откат без анимации
        post.likes = likes;
        updateFeedLikeButton(postId, likes, user.uid, false);
        showToast('❌ Не удалось поставить лайк');
    }
};

function updateFeedLikeButton(postId, likes, userId, animate = false) {
    const btn = document.querySelector(`.feed-like-btn[data-post-id="${postId}"]`);
    if (!btn) return;
    const isLiked = likes.includes(userId);
    btn.classList.toggle('liked', isLiked);
    const icon = btn.querySelector('i');
    if (icon) icon.className = isLiked ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
    const span = btn.querySelector('span');
    if (span) span.textContent = likes.length;

    // ★ Пульс — только если явно попросили (при клике)
    if (animate && isLiked) {
        btn.classList.remove('like-pulse');
        void btn.offsetWidth; // ★ force reflow, чтобы animation перезапустилась
        btn.classList.add('like-pulse');
        setTimeout(() => btn.classList.remove('like-pulse'), 450);
    }
}

// =================== УМНЫЙ ПОИСК ПО ЛЕНТЕ ===================
function initFeedSearch() {
    const input = document.getElementById('feedSearchInput');
    const btn = document.getElementById('feedSearchBtn');
    if (!input || !btn || input._paged) return;
    input._paged = true;

    let timer = null;
    input.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            _feedSearchQuery = input.value.trim().toLowerCase();
            loadFeed();
        }, 200);
    });

    const submit = () => {
        clearTimeout(timer);
        _feedSearchQuery = input.value.trim().toLowerCase();
        loadFeed();
    };
    btn.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            submit();
        }
    });
}

async function openPostAuthorProfile(userId, event) {
    if (event) event.stopPropagation();

    if (!userId) {
        showToast('❌ Автор не найден');
        return;
    }

    // ★ Всегда открываем модалку профиля с одной кнопкой «Готово»
    await openProfileFromPost(userId);
}
window.openPostAuthorProfile = openPostAuthorProfile;

/**
 * Открывает модалку профиля по userId (для постов).
 * Всегда с одной кнопкой «Готово» — независимо от того, чей это профиль.
 */
async function openProfileFromPost(userId) {
    try {
        const result = await getUserProfile(userId);
        if (!result.success) {
            showToast('❌ Не удалось загрузить профиль');
            return;
        }

        const profile = result.data;
        const name = profile.displayName || 'Пользователь';

        // ★ Шапка
        document.getElementById('friendProfileAvatar').textContent = name[0].toUpperCase();
        document.getElementById('friendProfileName').textContent = name;
        document.getElementById('friendProfileEmail').textContent = '';

        // ★ Уровень
        const xp = profile.totalXp || 0;
        const currentLevel = getCurrentLevel(xp);
        const progress = getXpProgress(xp);
        const nextLevel = getNextLevel(xp);
        const xpRounded = Math.round(xp);
        const progressText = nextLevel ? `${xpRounded}/${nextLevel.minXp} XP` : `${xpRounded}+ XP`;

        document.getElementById('friendLevelLvl').textContent = currentLevel.id + ' LVL';
        document.getElementById('friendLevelTitle').textContent = currentLevel.name;
        document.getElementById('friendLevelProgressText').textContent = progressText;
        document.getElementById('friendLevelFill').style.width = progress + '%';

        // ★ Достижения
        const achievements = profile.achievements || {};
        updateAchievementsUI('friendAchievements', achievements);
        const visible = getAchievementsVisibility();
        const achContainer = document.getElementById('friendAchievements');
        if (achContainer) achContainer.classList.toggle('hidden', !visible);

        // ★ Статистика
        let workouts = [];
        let totalSeconds = 0;
        let totalExercises = 0;

        try {
            const workoutsResult = await getUserWorkoutsFromFirestore(userId);
            if (workoutsResult.success) {
                workouts = workoutsResult.data.filter((w) => !(w.title || '').includes('Зарядка'));
                totalSeconds = workouts.reduce((sum, w) => sum + (w.durationSeconds || 0), 0);
                totalExercises = workouts.reduce((sum, w) => {
                    const completed = w.exercises?.filter((e) => e.completed === true).length || 0;
                    return sum + completed;
                }, 0);
            }
        } catch (e) {
            console.warn('⚠️ Ошибка загрузки тренировок:', e);
        }

        document.getElementById('friendTotalWorkouts').textContent = workouts.length;
        document.getElementById('friendTotalMinutes').textContent = Math.floor(totalSeconds / 60);
        document.getElementById('friendTotalExercises').textContent = totalExercises;

        // ★ Кнопки: ВСЕГДА только «Готово»
        const container = document.getElementById('friendProfileActions');
        if (container) {
            container.innerHTML = `
                <button class="btn btn-primary" id="profileFromPostCloseBtn" style="flex:1;">
                    Готово
                </button>
            `;
            document.getElementById('profileFromPostCloseBtn').addEventListener('click', function () {
                closeModal('friendProfileModal');
            });
        }

        openModal('friendProfileModal');

        // ★ Ежедневные задания: посмотреть профиль друга
        const currentUser = firebase.auth().currentUser;
        if (currentUser && currentUser.uid !== userId) {
            checkDailyTasksAfterFriendProfile(userId);
        }
    } catch (error) {
        console.error('❌ Ошибка открытия профиля:', error);
        showToast('❌ Не удалось открыть профиль');
    }
}
window.openProfileFromPost = openProfileFromPost;

function openPostDownloadModal(postId, event) {
    if (event) event.stopPropagation();

    const post = _feedPosts.find((p) => p.id === postId);

    if (!post) {
        showToast('❌ Пост не найден');
        return;
    }

    const currentUser = firebase.auth().currentUser;
    const currentUserId = currentUser ? currentUser.uid : null;
    const isMe = post.userId === currentUserId;

    const isProgram = post.contentType === 'program';
    const hasShareLink = isProgram ? post.programShareLink === true : !!post.shareLink;

    const old = document.getElementById('postDownloadModal');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'postDownloadModal';

    const titleText = isMe ? 'Ваш пост' : 'Пост пользователя';

    const messageText = isMe
        ? 'Скачать фото из этого поста?'
        : isProgram
          ? `Скачать фото или добавить программу «${post.workoutTitle || 'Программа'}» себе?`
          : `Скачать фото или добавить тренировку «${post.workoutTitle || 'Тренировка'}» себе?`;

    let buttonsHtml = '';

    if (isMe) {
        buttonsHtml = `
        <div style="display:flex; gap:0.5rem; width:100%;">
            <button class="btn btn-secondary" id="postDlCancelBtn" style="flex:1;">
                Отмена
            </button>
            <button class="btn btn-primary" id="postDlPhotoBtn" style="flex:1;">
                Скачать фото
            </button>
        </div>
    `;
    } else {
        buttonsHtml = `
            <div style="display:flex; gap:0.5rem; width:100%;">
                <button class="btn btn-primary" id="postDlPhotoBtn" style="flex:1;">
                    Скачать фото
                </button>

                ${
                    hasShareLink
                        ? `
                    <button class="btn btn-primary" id="postDlShareBtn" style="flex:1;">
                        ${escapeHtml(isProgram ? 'Добавить программу' : 'Загрузить тренировку')}
                    </button>
                `
                        : ''
                }
            </div>

            <button class="btn btn-secondary" id="postDlCancelBtn" style="width:100%;">
                Отмена
            </button>
        `;
    }

    overlay.innerHTML = `
        <div class="modal-content" style="max-width:440px; width:95%;">
            <div class="modal-title">${escapeHtml(titleText)}</div>
            <p class="modal-text" style="margin-bottom:1rem;">
                ${escapeHtml(messageText)}
            </p>
            <div style="display:flex; flex-direction:column; gap:0.5rem; width:100%;">
                ${buttonsHtml}
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('postDlCancelBtn').addEventListener('click', () => {
        closeModal('postDownloadModal');
    });

    document.getElementById('postDlPhotoBtn').addEventListener('click', () => {
        closeModal('postDownloadModal');
        downloadPostImage(post);
    });

    const shareBtn = document.getElementById('postDlShareBtn');

    if (shareBtn) {
        shareBtn.addEventListener('click', () => {
            closeModal('postDownloadModal');

            if (isProgram) {
                addSharedProgramFromPost(post.id);
            } else {
                addSharedWorkoutFromPost(post.shareLink, null, post.id);
            }
        });
    }
}

window.openPostDownloadModal = openPostDownloadModal;

/**
 * Скачивает готовое изображение поста (фото + статистика),
 * отрисованное на canvas — точно такое же, как в ленте.
 * @param {Object} post — объект поста
 */
async function downloadPostImage(post) {
    if (!post || !post.imageData) {
        showToast('❌ Фото не найдено');
        return;
    }

    showToast('⏳ Готовим изображение...');

    try {
        // ★ 1. Загружаем оригинальное фото
        const img = await loadImageFromDataUrl(safePostImage(post.imageData));

        // ★ 2. Готовим canvas (квадрат)
        const SIZE = 1080;
        const canvas = document.createElement('canvas');
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

        // ★ 3. Рисуем фото с обрезкой по центру (object-fit: cover)
        drawImageCover(ctx, img, 0, 0, SIZE, SIZE);

        // ★ 4. Градиент снизу (как в CSS: 55% высоты)
        const gradientHeight = SIZE * 0.55;
        const gradient = ctx.createLinearGradient(0, SIZE - gradientHeight, 0, SIZE);
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
        gradient.addColorStop(0.45, 'rgba(0, 0, 0, 0.35)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0.75)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, SIZE - gradientHeight, SIZE, gradientHeight);

        // ★ 5. Заголовок тренировки
        const title = post.workoutTitle || 'Тренировка';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 34px ${SANS}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;

        // Обрезаем длинный заголовок
        const maxTitleWidth = SIZE - 80;
        const truncatedTitle = truncateText(ctx, title, maxTitleWidth);
        ctx.fillText(truncatedTitle, 40, SIZE - 170);

        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        // ★ 6. Три плитки со статистикой
        const s = post.stats || {};
        const stats =
            post.contentType === 'program'
                ? [
                      {
                          label: 'ДЛИТЕЛЬНОСТЬ',
                          value: `${s.durationDays || 0} дн.`
                      },
                      {
                          label: 'ТРЕНИРОВОК',
                          value: String(s.totalWorkouts || 0)
                      },
                      {
                          label: 'В НЕДЕЛЮ',
                          value: `${s.weeklyWorkouts || 0}/7`
                      }
                  ]
                : [
                      { label: 'ВРЕМЯ', value: String(s.minutes || 0) },
                      { label: 'УПРАЖНЕНИЙ', value: `${s.completed || 0}/${s.total || 0}` },
                      { label: 'ПРОГРЕСС', value: `+${s.xp || 0}` }
                  ];

        const padding = 40;
        const gap = 16;
        const totalWidth = SIZE - padding * 2;
        const tileWidth = (totalWidth - gap * 2) / 3;
        const tileHeight = 110;
        const tileY = SIZE - padding - tileHeight;
        const radius = 20;

        stats.forEach((stat, i) => {
            const x = padding + i * (tileWidth + gap);

            // Фон плитки: полупрозрачный белый
            ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
            roundRect(ctx, x, tileY, tileWidth, tileHeight, radius);
            ctx.fill();

            // Тонкая белая обводка
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 2;
            roundRect(ctx, x, tileY, tileWidth, tileHeight, radius);
            ctx.stroke();

            // Лейбл (мелкий, сверху плитки)
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.font = `600 20px ${SANS}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(stat.label, x + tileWidth / 2, tileY + 32);

            // Значение (крупное, снизу плитки)
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `700 40px ${SANS}`;
            ctx.fillText(stat.value, x + tileWidth / 2, tileY + 76);
        });

        // ★ 7. Отдаём готовый PNG на скачивание
        const fileName = `sportapp-${sanitizeFileName(post.workoutTitle || 'post')}-${Date.now()}.png`;

        canvas.toBlob(function (blob) {
            if (!blob) {
                showToast('❌ Не удалось создать изображение');
                return;
            }

            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.download = fileName;
            link.href = blobUrl;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();

            setTimeout(() => {
                document.body.removeChild(link);
                URL.revokeObjectURL(blobUrl);
            }, 500);

            showToast('✅ Изображение сохранено');
        }, 'image/png');
    } catch (error) {
        console.error('❌ Ошибка генерации:', error);
        showToast('❌ Не удалось сохранить изображение');
    }
}

/**
 * Загружает картинку из data URL.
 */
function loadImageFromDataUrl(dataUrl) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Image load error'));
        img.src = dataUrl;
    });
}

/**
 * Рисует картинку с обрезкой по центру (аналог CSS object-fit: cover).
 */
function drawImageCover(ctx, img, dx, dy, dWidth, dHeight) {
    const imgRatio = img.width / img.height;
    const targetRatio = dWidth / dHeight;

    let sx, sy, sWidth, sHeight;

    if (imgRatio > targetRatio) {
        // Картинка шире — обрезаем по бокам
        sHeight = img.height;
        sWidth = sHeight * targetRatio;
        sx = (img.width - sWidth) / 2;
        sy = 0;
    } else {
        // Картинка выше — обрезаем сверху/снизу
        sWidth = img.width;
        sHeight = sWidth / targetRatio;
        sx = 0;
        sy = (img.height - sHeight) / 2;
    }

    ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
}

/**
 * Рисует закруглённый прямоугольник.
 */
function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

/**
 * Обрезает текст, если он не влезает, добавляя «…».
 */
function truncateText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;

    let truncated = text;
    while (truncated.length > 0 && ctx.measureText(truncated + '…').width > maxWidth) {
        truncated = truncated.slice(0, -1);
    }
    return truncated + '…';
}

/**
 * Очищает строку для использования в имени файла.
 */
function sanitizeFileName(str) {
    return (
        String(str)
            .replace(/\s+/g, '-')
            .replace(/[^\w\-]/g, '')
            .slice(0, 30) || 'post'
    );
}

window.downloadPostImage = downloadPostImage;

/**
 * Форматирование времени: «только что», «5 мин назад», «2 часа назад», «3 дня назад», «12.08»
 */
function formatRelativeTime(timestamp) {
    if (!timestamp) return 'только что';
    const ms = timestamp.seconds ? timestamp.seconds * 1000 : new Date(timestamp).getTime();
    const diff = Date.now() - ms;
    const min = Math.floor(diff / 60000);
    const hr = Math.floor(diff / 3600000);
    const day = Math.floor(diff / 86400000);

    if (min < 1) return 'только что';
    if (min < 60) return `${min} ${declOfNum(min, ['минуту', 'минуты', 'минут'])} назад`;
    if (hr < 24) return `${hr} ${declOfNum(hr, ['час', 'часа', 'часов'])} назад`;
    if (day < 7) return `${day} ${declOfNum(day, ['день', 'дня', 'дней'])} назад`;

    const d = new Date(ms);
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

/**
 * Удаление поста
 */
async function deletePost(postId, event) {
    if (event) event.stopPropagation();
    showConfirmModal(
        'Удалить пост?',
        'Это действие нельзя отменить.',
        async function () {
            try {
                await firebase.firestore().collection('posts').doc(postId).delete();
                _feedPosts = _feedPosts.filter((p) => p.id !== postId);
                const feed = document.getElementById('feedContainer');
                feed?.querySelectorAll('.feed-post').forEach((node) => {
                    if (node.dataset.postId === postId) node.remove();
                });
                if (!_feedPosts.length) loadFeed();
                showToast('🗑️ Пост удалён');
            } catch (error) {
                console.error('Ошибка удаления:', error);
                showToast('❌ Не удалось удалить');
            }
        },
        'Удалить'
    );
}
window.deletePost = deletePost;
