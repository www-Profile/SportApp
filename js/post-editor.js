// =================== СОЗДАНИЕ ПОСТА ===================
/** Обёртка: проверяет лимит, потом открывает модалку создания */
async function tryOpenCreatePostModal() {
    const check = await canPostToday();

    if (check.allowed) {
        openCreatePostModal();
        return;
    }

    if (check.reason === 'no-auth') {
        showToast('❌ Вы не авторизованы');
        return;
    }

    // Лимит — показываем модалку с таймером
    openPostLimitModal();
}
window.tryOpenCreatePostModal = tryOpenCreatePostModal;

/**
 * Плавно прокручивает страницу ленты к самому верху.
 */
function scrollFeedToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.scrollFeedToTop = scrollFeedToTop;

/**
 * Получить упражнения готовой тренировки
 * по точным parent, category и level из каталога.
 */
function getPostReadyWorkoutExercises(option) {
    const levelData = exercisesData?.[option.parent]?.[option.category]?.[option.level];

    if (!levelData) return [];

    // Старый формат - массив упражнений
    if (Array.isArray(levelData)) {
        return JSON.parse(JSON.stringify(levelData));
    }

    // Формат с пользовательским переопределением
    if (Array.isArray(levelData._exercises)) {
        return JSON.parse(JSON.stringify(levelData._exercises));
    }

    // Адаптивный формат
    if (typeof levelData === 'object') {
        const exercises = buildWorkoutForUser(levelData, getUserInventoryFromStorage());

        return Array.isArray(exercises) ? JSON.parse(JSON.stringify(exercises)) : [];
    }

    return [];
}

/**
 * Сформировать список тренировок:
 * сначала готовые, затем личные.
 * Premium-фильтрация готовых тренировок
 * выполняется существующей getProgramWorkoutOptions().
 */
function getPostWorkoutItems() {
    const options = getProgramWorkoutOptions();

    const readyWorkouts = options
        .filter((option) => option.source === 'ready')
        .map((option) => {
            const exercises = getPostReadyWorkoutExercises(option);

            if (!exercises.length) return null;

            return {
                _postType: 'workout',
                _postSource: 'ready',
                title: option.title,
                icon: null,
                exercises,
                restTime: 30,
                category: option.category,
                parentCategory: option.parent,
                level: option.level
            };
        })
        .filter(Boolean);

    const personalWorkouts = getMyWorkouts()
        .filter(
            (workout) => workout && workout._id && Array.isArray(workout.exercises) && workout.exercises.length > 0
        )
        .map((workout) => ({
            ...workout,
            _postType: 'workout',
            _postSource: 'personal'
        }));

    return [...readyWorkouts, ...personalWorkouts];
}

/**
 * Переключение между тренировками и программами.
 */
function handlePostTypeChange() {
    const typeSelect = document.getElementById('postTypeSelect');
    const itemLabel = document.getElementById('postItemLabel');
    const itemSelect = document.getElementById('postWorkoutSelect');
    const previewBody = document.getElementById('postPreviewBody');
    const linkBlock = document.getElementById('postShareLinkBlock');

    if (!typeSelect || !itemSelect || !itemLabel) return;

    const type = typeSelect.value;

    itemSelect.innerHTML = '';
    itemSelect._items = [];
    itemSelect._workouts = [];

    previewBody.style.display = 'none';

    if (linkBlock) {
        linkBlock.style.display = 'none';
    }

    if (type === 'program') {
        itemLabel.textContent = 'Выберите программу';

        _postShareLink = false;

        // Готовые программы - сначала
        const readyPrograms = PRESET_PROGRAMS.filter((program) => !program.isPremium || hasPremium()).map(
            (program) => ({
                ...program,
                _postType: 'program',
                _postSource: 'ready'
            })
        );

        // Личные программы - после готовых
        const personalPrograms = getMyPrograms().map((program) => ({
            ...program,
            _postType: 'program',
            _postSource: 'personal'
        }));

        itemSelect._items = [...readyPrograms, ...personalPrograms];
    } else {
        itemLabel.textContent = 'Выберите тренировку';

        _postShareLink = true;

        itemSelect._items = getPostWorkoutItems();
    }

    // Сохраняем совместимость со старым кодом
    itemSelect._workouts = itemSelect._items;

    const items = itemSelect._items;

    if (!items.length) {
        const option = document.createElement('option');
        option.value = '';

        option.textContent = type === 'program' ? 'Нет доступных программ' : 'Нет доступных тренировок';

        itemSelect.appendChild(option);
        return;
    }

    // Заполняем список в исходном порядке:
    // готовые элементы, затем личные.
    items.forEach((item, index) => {
        const option = document.createElement('option');

        option.value = String(index);
        option.textContent = item.subtitle
            ? `${item.title} ${item.subtitle}`
            : item.title || (type === 'program' ? 'Программа' : 'Тренировка');

        itemSelect.appendChild(option);
    });

    // По умолчанию выбираем самый верхний элемент
    itemSelect.selectedIndex = 0;

    handlePostWorkoutChange();
}

window.handlePostTypeChange = handlePostTypeChange;

/**
 * Открыть модалку создания поста.
 */
async function openCreatePostModal(options = {}) {
    _postImageDataUrl = null;
    _postShareLink = true;

    const previewImage = document.getElementById('postPreviewImage');
    const previewBody = document.getElementById('postPreviewBody');
    const photoInput = document.getElementById('postPhotoInput');
    const typeSelect = document.getElementById('postTypeSelect');
    const itemSelect = document.getElementById('postWorkoutSelect');
    const linkBlock = document.getElementById('postShareLinkBlock');

    // Сбрасываем фото
    previewImage.innerHTML = `
        <div class="upload-zone-placeholder">
            <i class="fa-solid fa-camera upload-zone-icon"></i>
            <div class="upload-zone-text">Нажмите, чтобы загрузить фото</div>
        </div>
    `;

    previewBody.style.display = 'none';
    photoInput.value = '';

    if (linkBlock) {
        linkBlock.style.display = 'none';
    }

    // Каждый раз начинаем с выбора тренировки
    typeSelect.value = 'workout';

    itemSelect.innerHTML = '<option value="">Загрузка...</option>';
    itemSelect._items = [];
    itemSelect._workouts = [];

    openModal('createPostModal');

    try {
        // Наполняем селекторы из существующих данных SportApp
        handlePostTypeChange();
    } catch (error) {
        console.error('Ошибка загрузки элементов поста:', error);

        itemSelect.innerHTML = '<option value="">Ошибка загрузки</option>';
    }
}

window.openCreatePostModal = openCreatePostModal;

let _postImageDataUrl = null; // ← переименовали переменную

function handlePostPhotoSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    // ★ Мгновенное превью из файла
    const reader = new FileReader();
    reader.onload = (e) => {
        const previewImage = document.getElementById('postPreviewImage');
        previewImage.innerHTML = `<img src="${escapeHtml(e.target.result)}" alt="preview">`;
    };
    reader.readAsDataURL(file);

    // ★ Сжатие в base64 для отправки в Firestore
    compressImageToDataURL(file, 600, 180000)
        .then((dataUrl) => {
            _postImageDataUrl = dataUrl;

            if (dataUrl.length > 900000) {
                showToast('⚠️ Фото слишком большое, попробуйте другое');
                _postImageDataUrl = null;
            }
        })
        .catch((err) => {
            console.error('Сжатие не удалось:', err);
            showToast('❌ Не удалось обработать фото');
            _postImageDataUrl = null;
        });
}
window.handlePostPhotoSelect = handlePostPhotoSelect;

/**
 * Сжатие картинки под Firestore (лимит 1 МБ на документ).
 * Возвращает data-URL (base64), готовый к записи в поле.
 * @param {File} file
 * @param {number} maxSize  — максимальная сторона (px)
 * @param {number} maxBytes — целевой размер base64-строки
 */
function compressImageToDataURL(file, maxSize = 600, maxBytes = 180000) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                // Пробуем сжимать с уменьшающимся качеством, пока не влезем
                let size = maxSize;
                let quality = 0.85;
                let attempts = 0;

                const tryCompress = () => {
                    attempts++;
                    const canvas = document.createElement('canvas');
                    let w = img.width,
                        h = img.height;
                    if (w > h) {
                        if (w > size) {
                            h *= size / w;
                            w = size;
                        }
                    } else {
                        if (h > size) {
                            w *= size / h;
                            h = size;
                        }
                    }
                    canvas.width = w;
                    canvas.height = h;
                    canvas.getContext('2d').drawImage(img, 0, 0, w, h);

                    const dataUrl = canvas.toDataURL('image/jpeg', quality);

                    if (dataUrl.length <= maxBytes) {
                        resolve(dataUrl);
                        return;
                    }

                    // Ещё не влезли — уменьшаем
                    if (quality > 0.5) {
                        quality -= 0.1;
                    } else if (size > 300) {
                        size -= 100;
                        quality = 0.7;
                    } else {
                        // Совсем не влезает — отдаём что есть
                        resolve(dataUrl);
                        return;
                    }

                    if (attempts > 10) {
                        resolve(dataUrl);
                        return;
                    }
                    tryCompress();
                };

                tryCompress();
            };
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

/**
 * Статистика программы для превью и публикации.
 * Число тренировок берётся из реального расписания.
 */
function getPostProgramStats(program) {
    if (!program) {
        return {
            durationDays: 0,
            totalWorkouts: 0,
            weeklyWorkouts: 0
        };
    }

    const durationDays = Number(program.durationDays) || 0;

    const totalWorkouts = typeof getProgramWorkoutCount === 'function' ? getProgramWorkoutCount(program) : 0;

    const pattern = Array.isArray(program.weekPattern)
        ? program.weekPattern
        : PROGRAM_WORKOUTS[program.id]?.weekPattern;

    const weeklyWorkouts = Array.isArray(pattern)
        ? pattern.filter(Boolean).length
        : Number(program.workoutsPerWeek) || 0;

    return {
        durationDays,
        totalWorkouts,
        weeklyWorkouts
    };
}

function handlePostWorkoutChange() {
    const typeSelect = document.getElementById('postTypeSelect');
    const itemSelect = document.getElementById('postWorkoutSelect');

    const previewBody = document.getElementById('postPreviewBody');
    const previewTitle = document.getElementById('postPreviewTitle');
    const statsBlock = previewBody.querySelector('.feed-post-stats');

    const linkBlock = document.getElementById('postShareLinkBlock');
    const linkLabel = document.getElementById('postShareLinkLabel');
    const checkbox = document.getElementById('postShareLinkCheckbox');

    const type = typeSelect?.value || 'workout';
    const index = itemSelect.value;
    const items = itemSelect._items || [];

    if (index === '' || !items[index]) {
        previewBody.style.display = 'none';

        if (linkBlock) linkBlock.style.display = 'none';

        return;
    }

    const item = items[index];

    if (type === 'program') {
        const stats = getPostProgramStats(item);

        previewTitle.textContent = item.title || 'Программа';

        statsBlock.innerHTML = `
            <div class="feed-post-stat">
                <span class="feed-post-stat-label">Длительность</span>
                <span class="feed-post-stat-value">
                    ${escapeHtml(stats.durationDays)} дн.
                </span>
            </div>
            <div class="feed-post-stat">
                <span class="feed-post-stat-label">Тренировок</span>
                <span class="feed-post-stat-value">
                    ${escapeHtml(stats.totalWorkouts)}
                </span>
            </div>
            <div class="feed-post-stat">
                <span class="feed-post-stat-label">В неделю</span>
                <span class="feed-post-stat-value">
                    ${escapeHtml(stats.weeklyWorkouts)}/7
                </span>
            </div>
        `;

        _postShareLink = true;

        if (linkLabel) {
            linkLabel.textContent = 'Добавить ссылку на программу?';
        }
    } else {
        const totalEx = item.exercises?.length || 0;

        const completedEx = item.exercises?.filter((ex) => ex.completed === true).length || 0;

        const minutes = Math.floor((item.durationSeconds || 0) / 60);

        const xp = Math.round(item.xpEarned || 0);

        previewTitle.textContent = item.title || 'Тренировка';

        statsBlock.innerHTML = `
            <div class="feed-post-stat">
                <span class="feed-post-stat-label">Время</span>
                <span class="feed-post-stat-value" id="postPreviewMinutes">
                    ${escapeHtml(minutes)}
                </span>
            </div>
            <div class="feed-post-stat">
                <span class="feed-post-stat-label">Упражнений</span>
                <span class="feed-post-stat-value" id="postPreviewExercises">
                    ${escapeHtml(completedEx)}/${escapeHtml(totalEx)}
                </span>
            </div>
            <div class="feed-post-stat">
                <span class="feed-post-stat-label">Прогресс</span>
                <span class="feed-post-stat-value" id="postPreviewXp">
                    +${escapeHtml(xp)}
                </span>
            </div>
        `;

        _postShareLink = true;

        if (linkLabel) {
            linkLabel.textContent = 'Добавить ссылку на тренировку?';
        }
    }

    if (checkbox) {
        checkbox.checked = true;
    }

    if (linkBlock) {
        linkBlock.style.display = 'flex';
    }

    previewBody.style.display = 'block';
}

window.handlePostWorkoutChange = handlePostWorkoutChange;

function setPostShareLink(value) {
    _postShareLink = value;
    document.querySelectorAll('#postShareLinkBlock .post-toggle-btn').forEach((btn) => {
        const isYes = btn.dataset.share === 'yes';
        btn.classList.toggle('post-toggle-btn-active', (value && isYes) || (!value && !isYes));
    });
}
window.setPostShareLink = setPostShareLink;

async function publishPost() {
    const btn = document.getElementById('postPublishBtn');

    if (btn.disabled) return;

    if (!_postImageDataUrl) {
        showToast('⚠️ Загрузите фото');
        return;
    }

    const typeSelect = document.getElementById('postTypeSelect');
    const select = document.getElementById('postWorkoutSelect');
    const checkbox = document.getElementById('postShareLinkCheckbox');

    const type = typeSelect?.value || 'workout';
    const index = select.value;
    const items = select._items || [];

    if (index === '' || !items[index]) {
        showToast(type === 'program' ? '⚠️ Выберите программу' : '⚠️ Выберите тренировку');
        return;
    }

    const item = items[index];
    const shouldShareLink = checkbox ? checkbox.checked : _postShareLink;

    btn.disabled = true;
    btn.textContent = 'Публикация...';

    try {
        const user = await getFirebaseUser();

        if (!user) {
            throw new Error('Не авторизован');
        }

        const profileResult = await getUserProfile(user.uid);
        const profile = profileResult.success ? profileResult.data : {};

        const isProgram = type === 'program';

        const postData = {
            userId: user.uid,
            userName: profile.displayName || 'Пользователь',
            userGender: normalizeGender(profile.gender),

            contentType: type,

            workoutTitle: item.title || (isProgram ? 'Программа' : 'Тренировка'),

            workoutIcon: item.icon || null,
            imageData: _postImageDataUrl,

            stats: {
                completed: 0,
                total: 0,
                minutes: 0,
                xp: 0
            },

            likes: [],
            downloads: 0,

            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        if (isProgram) {
            const programStats = getPostProgramStats(item);

            if (shouldShareLink) {
                postData.programData = createShareableProgramData(item);
                postData.programId = item.id || null;
            }
            postData.programTitle = item.title || 'Программа';

            postData.stats = {
                durationDays: programStats.durationDays,
                totalWorkouts: programStats.totalWorkouts,
                weeklyWorkouts: programStats.weeklyWorkouts
            };

            // Ссылка будет доступна только при включённом переключателе
            postData.programShareLink = shouldShareLink === true;
        } else {
            const exercises = item.exercises || [];

            const totalEx = exercises.length;
            const completedEx = exercises.filter((ex) => ex.completed === true).length;

            const minutes = Math.floor((item.durationSeconds || 0) / 60);

            const xp = Math.round(item.xpEarned || 0);

            postData.stats = {
                completed: completedEx,
                total: totalEx,
                minutes,
                xp
            };

            if (shouldShareLink && exercises.length > 0) {
                const linkPayload = {
                    t: item.title || 'Тренировка',
                    i: item.icon || null,
                    r: parseInt(item.restTime) || 30,

                    e: exercises.map((ex) => [
                        String(ex.name || ''),
                        parseInt(ex.sets) || 3,
                        String(ex.reps || '12'),
                        parseFloat(ex.weight) || 0,
                        ex.icon || null
                    ])
                };

                postData.shareLink = _encodeShareBase64(JSON.stringify(linkPayload));
            }
        }

        const postRef = await submitLimitedRequest('posts', postData);

        // Создаём настоящий адрес программы после получения ID поста
        if (isProgram && shouldShareLink) {
            const programShareUrl = `${window.location.origin}${window.location.pathname}?p=${postRef.id}`;

            await postRef.update({
                programShareUrl: programShareUrl
            });
        }

        const todayKey = getLocalDateKey();

        localStorage.setItem(accountKey(POST_DATE_KEY), todayKey);

        try {
            await updateUserProfile(user.uid, {
                lastPostDate: todayKey
            });
        } catch (error) {
            console.warn('Не удалось сохранить lastPostDate:', error);
        }

        _postImageDataUrl = null;

        closeModal('createPostModal');

        showToast('✅ Пост опубликован!');

        setTimeout(() => loadFeed(), 400);
    } catch (error) {
        console.error('Ошибка публикации:', error);

        if (error.code === 'cooldown') {
            showToast('Подождите 30 секунд перед следующей публикацией.');
        } else if (error.message && error.message.includes('exceeds the maximum')) {
            showToast('❌ Данные программы или фото слишком большие');
        } else {
            showToast('❌ Не удалось опубликовать');
        }
    } finally {
        btn.disabled = false;
        btn.textContent = 'Опубликовать';
    }
}

window.publishPost = publishPost;

let _postLimitTimerInterval = null;

function openPostLimitModal() {
    // Останавливаем старый, если висел
    if (_postLimitTimerInterval) {
        clearInterval(_postLimitTimerInterval);
        _postLimitTimerInterval = null;
    }

    updatePostLimitTimer(); // сразу отрисовать
    _postLimitTimerInterval = setInterval(updatePostLimitTimer, 1000);

    openModal('postLimitModal');
}
window.openPostLimitModal = openPostLimitModal;

function updatePostLimitTimer() {
    const el = document.getElementById('postLimitTimer');
    if (!el) {
        if (_postLimitTimerInterval) {
            clearInterval(_postLimitTimerInterval);
            _postLimitTimerInterval = null;
        }
        return;
    }

    const total = secondsUntilMidnight();
    const h = String(Math.floor(total / 3600)).padStart(2, '0');
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    el.textContent = `${h}:${m}:${s}`;
}
