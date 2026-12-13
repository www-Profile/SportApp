// =================== ПОДЕЛИТЬСЯ ТРЕНИРОВКОЙ ПО ССЫЛКЕ ===================

/**
 * Кодирует строку в URL-safe base64
 */
function _encodeShareBase64(str) {
    return btoa(unescape(encodeURIComponent(str)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

/**
 * Декодирует URL-safe base64 в строку
 */
function _decodeShareBase64(str) {
    if (typeof str !== 'string' || str.length > 131072 || !/^[a-zA-Z0-9+/_-]+={0,2}$/.test(str))
        throw new Error('Недопустимый формат ссылки');
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    return decodeURIComponent(escape(atob(padded)));
}

/**
 * Поделиться тренировкой через ссылку
 */
async function shareWorkoutLink(title, exercises, icon, restTime) {
    if (!exercises || exercises.length === 0) {
        showToast('⚠️ Нечего делиться — нет упражнений');
        return;
    }

    // ★ Компактный формат: массив массивов вместо объектов
    // [name, sets, reps, weight, icon]
    const payload = {
        t: title,
        i: icon || null,
        r: parseInt(restTime) || 30,
        e: exercises.map((ex) => [
            String(ex.name || ''),
            parseInt(ex.sets) || 3,
            String(ex.reps || '12'),
            parseFloat(ex.weight) || 0,
            ex.icon || null
        ])
    };

    let encoded;
    try {
        encoded = _encodeShareBase64(JSON.stringify(payload));
    } catch (e) {
        console.error('Ошибка кодирования:', e);
        showToast('❌ Не удалось создать ссылку');
        return;
    }

    const base = window.location.origin + window.location.pathname;
    const url = `${base}?w=${encoded}`;
    const text = `Тренировка "${title}" в SportApp. Открой ссылку, чтобы добавить её себе:`;

    // ★ Если ссылка слишком длинная — предупреждаем
    if (url.length > 1800) {
        showToast('⚠️ Тренировка слишком большая для ссылки');
        return;
    }

    // ★ Пробуем нативное меню «Поделиться»
    if (navigator.share) {
        try {
            await navigator.share({
                title: 'Тренировка в SportApp',
                text: text,
                url: url
            });

            return;
        } catch (err) {
            if (err.name === 'AbortError') {
                // Пользователь сам закрыл меню — выходим тихо
                return;
            }
            console.warn('Share API не сработал:', err);
        }
    }

    // ★ Fallback — копируем в буфер + тост
    const fullText = `${text}\n${url}`;

    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(fullText);
            showToast('✅ Тренировка скопирована!');
            return;
        }

        // Старый способ через textarea
        const ta = document.createElement('textarea');
        ta.value = fullText;
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);

        if (ok) {
            showToast('✅ Тренировка скопирована!');
        } else {
            showShareWorkoutLinkManual(url);
        }
    } catch (err) {
        console.error('Копирование не удалось:', err);
        showShareWorkoutLinkManual(url);
    }
}

/**
 * Резервная модалка со ссылкой для ручного копирования
 */
function showShareWorkoutLinkManual(url) {
    const old = document.getElementById('manualWorkoutLinkModal');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'manualWorkoutLinkModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div class="modal-title">Ссылка на тренировку</div>
            <p class="modal-text" style="margin-bottom:1rem;">
                Выделите ссылку и скопируйте вручную
            </p>
            <input type="text" id="manualWorkoutLinkInput"
                   class="form-input"
                   value="${escapeHtml(url)}"
                   readonly
                   style="margin-bottom:1rem; text-align:center; font-size:0.75rem;"
                   onclick="this.select();" />
            <button class="btn btn-primary" onclick="closeModal('manualWorkoutLinkModal')">
                Понятно
            </button>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    setTimeout(() => {
        const input = document.getElementById('manualWorkoutLinkInput');
        if (input) {
            input.focus();
            input.select();
        }
    }, 100);
}

/**
 * Применяет тренировку из ссылки — добавляет в личные
 */
async function applySharedWorkout(payload) {
    if (
        !payload ||
        !Array.isArray(payload.e) ||
        !payload.e.length ||
        payload.e.length > 200 ||
        !validSharedText(payload.t) ||
        !validSharedIcon(payload.i) ||
        !payload.e.every((row) => Array.isArray(row) && row.length <= 8 && validSharedExercise(...row))
    ) {
        showToast('❌ Проверьте ссылку на тренировку');
        return false;
    }

    const exercises = payload.e.map((arr) => ({
        name: String(arr[0] || 'Упражнение'),
        sets: parseInt(arr[1]) || 3,
        reps: String(arr[2] || '12'),
        weight: parseFloat(arr[3]) || 0,
        icon: arr[4] || null
    }));

    const title = payload.t || 'Тренировка из ссылки';
    const icon = payload.i || null;
    const restTime = Math.min(3600, Math.max(0, parseInt(payload.r) || 30));

    const existing = getMyWorkouts();
    const duplicate = existing.find(
        (w) => w.title === title && Array.isArray(w.exercises) && w.exercises.length === exercises.length
    );

    if (duplicate) {
        showSharedWorkoutAddedModal(duplicate, exercises.length, true);
        return false; // ★ дубликат — не считаем
    }

    const newWorkout = {
        _id: Date.now().toString(),
        title: title,
        icon: icon,
        exercises: exercises,
        restTime: restTime
    };

    existing.push(newWorkout);
    saveMyWorkouts(existing);

    showSharedWorkoutAddedModal(newWorkout, exercises.length, false);
    return true; // ★ реально добавили
}

/**
 * Модалка после добавления тренировки из ссылки
 */
function showSharedWorkoutAddedModal(workout, exercisesCount, isDuplicate) {
    const old = document.getElementById('sharedWorkoutModal');
    if (old) old.remove();

    const exercisesWord = declOfNum(exercisesCount, ['упражнение', 'упражнения', 'упражнений']);
    const titleText = isDuplicate ? 'Тренировка уже у вас' : 'Тренировка добавлена!';
    const messageText = isDuplicate
        ? `Тренировка "${workout.title}" уже есть в ваших личных.`
        : `Тренировка "${workout.title}" (${exercisesCount} ${exercisesWord}) добавлена в ваши личные тренировки.`;
    const iconClass = isDuplicate ? 'fa-solid fa-circle-info' : 'fa-solid fa-circle-check';

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'sharedWorkoutModal';
    overlay.innerHTML = `
        <div class="modal-content" style="max-width: 400px;">
            <div class="modal-title">${escapeHtml(titleText)}</div>
            <div style="text-align:center; font-size:3rem; color: var(--accent); margin: 0.5rem 0;">
                <i class="${escapeHtml(iconClass)}"></i>
            </div>
            <p class="modal-text">${escapeHtml(messageText)}</p>
            <div style="display: flex; gap: 0.5rem; width: 100%;">
                <button class="btn btn-secondary" id="sharedWorkoutCloseBtn" style="flex: 1;">
                    Позже
                </button>
                <button class="btn btn-primary" id="sharedWorkoutOpenBtn" style="flex: 1;">
                    Открыть
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('sharedWorkoutOpenBtn').addEventListener('click', () => {
        closeModal('sharedWorkoutModal');
        window.navigateTo('workout-detail', {
            category: workout.title,
            isCustom: true,
            id: workout._id
        });
    });

    document.getElementById('sharedWorkoutCloseBtn').addEventListener('click', () => {
        closeModal('sharedWorkoutModal');
    });
}

/**
 * Обработка ссылки на программу:
 * SportApp/?p=ID_ПОСТА
 */
async function checkProgramShareLink() {
    const params = new URLSearchParams(window.location.search);
    const postId = params.get('p');

    if (!postId || !/^[a-zA-Z0-9_-]{1,128}$/.test(postId)) return;

    // Убираем параметр из адресной строки
    window.history.replaceState({}, '', window.location.pathname);

    // Сохраняем ссылку, если пользователь ещё не вошёл
    localStorage.setItem('pendingSharedProgramPostId', postId);

    const user = await getFirebaseUser();

    if (user && isInsideApp()) {
        localStorage.removeItem('pendingSharedProgramPostId');

        await addSharedProgramFromPost(postId);
    }
}

window.checkProgramShareLink = checkProgramShareLink;

/**
 * Проверка ссылки ?w=... при загрузке страницы
 */
async function checkWorkoutShareLink() {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('w');
    if (!encoded) return;

    // Убираем параметр из URL, чтобы не залипал
    window.history.replaceState({}, '', window.location.pathname);

    // Декодируем
    let payload;
    try {
        payload = JSON.parse(_decodeShareBase64(encoded));
    } catch (e) {
        console.warn('Не удалось разобрать ссылку на тренировку:', e);
        showToast('❌ Ссылка повреждена или устарела');
        return;
    }

    // ★ Сохраняем на случай, если пользователь ещё не залогинен
    localStorage.setItem('pendingSharedWorkout', JSON.stringify(payload));

    // Если уже в приложении — применяем сразу
    const user = await getFirebaseUser();
    if (user && isInsideApp()) {
        localStorage.removeItem('pendingSharedWorkout');
        await applySharedWorkout(payload);
    }
}

// Экспорт
window.shareWorkoutLink = shareWorkoutLink;
window.applySharedWorkout = applySharedWorkout;
window.checkWorkoutShareLink = checkWorkoutShareLink;

/**
 * Добавляет полученную программу в личные программы.
 */
async function applySharedProgramData(programData, postId) {
    if (!programData || !Array.isArray(programData.dayWorkouts) || !programData.dayWorkouts.some(Boolean)) {
        showToast('❌ Данные программы повреждены');
        return false;
    }

    if (programData.isPremium && !hasPremium()) {
        openModal('premiumModal');
        return false;
    }

    const existingPrograms = getMyPrograms();

    // Не добавляем одну и ту же программу из одного поста повторно
    const duplicate = existingPrograms.find((p) => p.sharedFromPostId === postId);

    if (duplicate) {
        showSharedProgramAddedModal(duplicate, true);
        return false;
    }

    const durationDays = Number(programData.durationDays) || 0;

    if (
        !Number.isInteger(durationDays) ||
        durationDays < 1 ||
        durationDays > 366 ||
        !validSharedIcon(programData.icon) ||
        ![programData.title, programData.category, programData.difficulty].every(validSharedText) ||
        (programData.description != null &&
            (typeof programData.description !== 'string' || programData.description.length > 4000)) ||
        programData.dayWorkouts.length !== durationDays
    ) {
        showToast('❌ Неверное расписание программы');
        return false;
    }

    // Проверяем, что все тренировочные дни содержат упражнения
    const dayWorkouts = programData.dayWorkouts.map((day) => {
        if (!day) return null;

        if (
            day.source !== 'shared' ||
            !Array.isArray(day.exercises) ||
            !day.exercises.length ||
            day.exercises.length > 200 ||
            !validSharedText(day.title) ||
            !validSharedIcon(day.icon) ||
            !day.exercises.every((ex) => ex && validSharedExercise(ex.name, ex.sets, ex.reps, ex.weight, ex.icon))
        ) {
            return null;
        }

        return {
            source: 'shared',
            title: day.title || 'Тренировка',
            icon: day.icon || null,
            exercises: JSON.parse(JSON.stringify(day.exercises))
        };
    });

    if (!dayWorkouts.some(Boolean)) {
        showToast('❌ В программе нет доступных тренировок');
        return false;
    }

    const weekPattern = Array.from({ length: 7 }, (_, index) => Boolean(dayWorkouts[index]));

    const program = {
        id: 'myprog_shared_' + Date.now(),

        title: programData.title || 'Программа',
        icon: programData.icon || 'WholeBody',
        category: programData.category || 'Всё тело',

        durationDays,
        dayWorkouts,

        workoutsPerWeek: weekPattern.filter(Boolean).length,
        weekPattern,

        difficulty: programData.difficulty || 'Средний',
        description: programData.description || '',

        isCustom: true,
        sharedFromPostId: postId,
        createdAt: Date.now()
    };

    existingPrograms.push(program);
    saveMyPrograms(existingPrograms);

    showSharedProgramAddedModal(program, false);

    return true;
}

/**
 * Получает программу из опубликованного поста.
 */
async function addSharedProgramFromPost(postId) {
    if (!postId) {
        showToast('❌ Ссылка на программу повреждена');
        return false;
    }

    try {
        const user = await getFirebaseUser();

        if (!user) {
            showToast('🔒 Войдите в SportApp, чтобы добавить программу');
            return false;
        }

        const doc = await firebase.firestore().collection('posts').doc(postId).get();

        if (!doc.exists) {
            showToast('❌ Пост с программой не найден');
            return false;
        }

        const post = doc.data();

        if (post.contentType !== 'program' || post.programShareLink !== true || !post.programData) {
            showToast('❌ Ссылка на программу недоступна');
            return false;
        }

        const result = await applySharedProgramData(post.programData, postId);

        if (result) {
            incrementPostDownloads(postId);
        }

        return result;
    } catch (error) {
        console.error('Ошибка добавления программы:', error);
        showToast('❌ Не удалось добавить программу');
        return false;
    }
}

window.addSharedProgramFromPost = addSharedProgramFromPost;

/**
 * Модалка после добавления программы.
 */
function showSharedProgramAddedModal(program, isDuplicate) {
    const old = document.getElementById('sharedProgramModal');
    if (old) old.remove();

    const titleText = isDuplicate ? 'Программа уже у вас' : 'Программа добавлена!';

    const messageText = isDuplicate
        ? `Программа «${program.title}» уже есть в ваших личных программах.`
        : `Программа «${program.title}» добавлена в ваши личные программы.`;

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'sharedProgramModal';

    overlay.innerHTML = `
        <div class="modal-content" style="max-width:400px;">
            <div class="modal-title">${escapeHtml(titleText)}</div>

            <div style="text-align:center; font-size:3rem; color:var(--accent); margin:0.5rem 0;">
                <i class="fa-solid fa-circle-check"></i>
            </div>

            <p class="modal-text">${escapeHtml(messageText)}</p>

            <div style="display:flex; gap:0.5rem; width:100%;">
                <button class="btn btn-secondary" id="sharedProgramCloseBtn" style="flex:1;">
                    Позже
                </button>

                <button class="btn btn-primary" id="sharedProgramOpenBtn" style="flex:1;">
                    Открыть
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    document.getElementById('sharedProgramCloseBtn').addEventListener('click', () => {
        closeModal('sharedProgramModal');
    });

    document.getElementById('sharedProgramOpenBtn').addEventListener('click', () => {
        closeModal('sharedProgramModal');
        openProgramDetail(program.id);
    });
}

async function addSharedWorkoutFromPost(encoded, event, postId = null) {
    if (event) event.stopPropagation();

    if (!encoded) {
        showToast('❌ Ссылка повреждена');
        return;
    }

    let payload;
    try {
        payload = JSON.parse(_decodeShareBase64(encoded));
    } catch (e) {
        console.error('Ошибка декодирования:', e);
        showToast('❌ Ссылка повреждена');
        return;
    }

    // ★ Сразу применяем — без промежуточной модалки «Добавить тренировку?»
    // applySharedWorkout сам покажет showSharedWorkoutAddedModal
    // (и учтёт случай, когда такая тренировка уже есть)
    const ok = await applySharedWorkout(payload);
    if (ok && postId) {
        incrementPostDownloads(postId);
    }
}
window.addSharedWorkoutFromPost = addSharedWorkoutFromPost;

/**
 * Создаёт самостоятельную копию программы для передачи другому пользователю.
 * Упражнения каждого тренировочного дня встраиваются в программу.
 * Поэтому копия не зависит от личных тренировок автора.
 */
function createShareableProgramData(program) {
    if (!program) {
        throw new Error('Программа не найдена');
    }

    const durationDays = Number(program.durationDays) || 0;

    const schedule = generateProgramSchedule(
        durationDays,
        program.workoutsPerWeek,
        program.category,
        program.weekPattern,
        program.id
    );

    const isCustom = getMyPrograms().some((p) => p.id === program.id);

    const dayWorkouts = Array.from({ length: durationDays }, (_, index) => {
        const day = index + 1;
        const scheduleDay = schedule.find((d) => d.day === day);

        if (!scheduleDay || scheduleDay.type !== 'workout') {
            return null;
        }

        let workout = null;

        if (isCustom) {
            const assignment = program.dayWorkouts?.[index];

            if (!assignment) return null;

            if (assignment.source === 'personal') {
                const personalWorkout = getWorkoutById(assignment.workoutId);

                if (personalWorkout) {
                    workout = {
                        title: personalWorkout.title,
                        icon: personalWorkout.icon || null,
                        exercises: personalWorkout.exercises
                    };
                }
            } else if (assignment.source === 'ready') {
                const exercises = getExercisesForEdit(assignment.category, assignment.level, false);

                workout = {
                    title: assignment.title || scheduleDay.category,
                    icon: null,
                    exercises
                };
            } else if (assignment.source === 'shared') {
                workout = assignment;
            }
        } else {
            // Для готовых программ используем их настоящий план.
            workout = buildProgramWorkout(program.id, day);
        }

        if (!workout || !Array.isArray(workout.exercises) || !workout.exercises.length) {
            throw new Error(`Не удалось подготовить тренировку для дня ${day}`);
        }

        return {
            source: 'shared',
            title: workout.title || scheduleDay.category || 'Тренировка',
            icon: workout.icon || null,
            exercises: JSON.parse(JSON.stringify(workout.exercises))
        };
    });

    if (!dayWorkouts.some(Boolean)) {
        throw new Error('В программе нет тренировок для передачи');
    }

    return {
        title: program.title || 'Программа',
        icon: program.icon || null,
        category: program.category || 'Всё тело',
        durationDays,
        workoutsPerWeek: program.workoutsPerWeek || 0,
        weekPattern: program.weekPattern || null,
        difficulty: program.difficulty || null,
        description: program.description || '',
        isPremium: program.isPremium === true,
        dayWorkouts,
        isCustom: true
    };
}

/**
 * Поделиться личной программой через ссылку.
 * Программа сохраняется в Firestore и передаётся целиком.
 */
async function shareProgramLink(programId) {
    const program = getMyPrograms().find((p) => p.id === programId);

    if (!program) {
        showToast('❌ Программа не найдена');
        return;
    }

    try {
        const user = await getFirebaseUser();

        if (!user) {
            showToast('🔒 Войдите в SportApp');
            return;
        }

        showToast('Подготавливаем программу...');

        // Создаём независимую копию расписания и упражнений
        const programData = createShareableProgramData(program);
        const profileResult = await getUserProfile(user.uid);
        const profile = profileResult.success ? profileResult.data : {};

        const stats = getPostProgramStats(program);

        // Сохраняем скрытую запись для передачи программы.
        // Пустое imageData отличает её от обычных постов.
        const shareRef = await firebase
            .firestore()
            .collection('posts')
            .add({
                userId: user.uid,
                userName: profile.displayName || 'Пользователь',
                userGender: normalizeGender(profile.gender),

                contentType: 'program',
                workoutTitle: program.title || 'Программа',
                workoutIcon: program.icon || null,

                imageData: '',
                programData: programData,
                programId: program.id,
                programTitle: program.title || 'Программа',
                programShareLink: true,

                stats: {
                    durationDays: stats.durationDays,
                    totalWorkouts: stats.totalWorkouts,
                    weeklyWorkouts: stats.weeklyWorkouts
                },

                likes: [],
                downloads: 0,

                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });

        const url = `${window.location.origin}${window.location.pathname}?p=${shareRef.id}`;

        const shareText = `Программа «${program.title}» в SportApp. Открой ссылку, чтобы добавить её себе:`;

        // Сначала пробуем системное меню «Поделиться»
        if (navigator.share) {
            try {
                await navigator.share({
                    title: 'Программа в SportApp',
                    text: shareText,
                    url: url
                });

                return;
            } catch (error) {
                if (error.name === 'AbortError') return;

                console.warn('Меню «Поделиться» недоступно:', error);
            }
        }

        // Если системное меню недоступно - копируем ссылку
        const fullText = `${shareText}\n${url}`;

        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(fullText);
            showToast('✅ Ссылка на программу скопирована!');
            return;
        }

        // Резервное копирование
        const textarea = document.createElement('textarea');
        textarea.value = fullText;
        textarea.style.position = 'fixed';
        textarea.style.top = '-1000px';

        document.body.appendChild(textarea);
        textarea.select();

        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);

        if (copied) {
            showToast('✅ Ссылка на программу скопирована!');
        } else {
            showShareProgramLinkManual(url);
        }
    } catch (error) {
        console.error('Ошибка передачи программы:', error);
        showToast('❌ Не удалось создать ссылку на программу');
    }
}

/**
 * Резервная модалка со ссылкой на программу.
 */
function showShareProgramLinkManual(url) {
    const old = document.getElementById('manualProgramLinkModal');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'manualProgramLinkModal';

    overlay.innerHTML = `
        <div class="modal-content" style="max-width:420px; width:95%;">
            <div class="modal-title">Ссылка на программу</div>

            <p class="modal-text" style="margin-bottom:1rem;">
                Выделите ссылку и скопируйте вручную
            </p>

            <input type="text"
                   id="manualProgramLinkInput"
                   class="form-input"
                   value="${escapeHtml(url)}"
                   readonly
                   style="margin-bottom:1rem; text-align:center; font-size:0.75rem;"
                   onclick="this.select();" />

            <button class="btn btn-primary"
                    onclick="closeModal('manualProgramLinkModal')">
                Понятно
            </button>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    setTimeout(() => {
        const input = document.getElementById('manualProgramLinkInput');

        if (input) {
            input.focus();
            input.select();
        }
    }, 100);
}

function validSharedText(value) {
    return value == null || (typeof value === 'string' && value.length <= 300);
}
function validSharedIcon(value) {
    return value == null || (typeof value === 'string' && /^[a-zA-Z0-9 _-]{0,100}$/.test(value));
}
function validSharedExercise(name, sets, reps, weight, icon) {
    return (
        typeof name === 'string' &&
        name.trim() &&
        validSharedText(name) &&
        Number.isInteger(Number(sets)) &&
        Number(sets) >= 1 &&
        Number(sets) <= 100 &&
        ['string', 'number'].includes(typeof reps) &&
        String(reps).length <= 80 &&
        (weight == null || Number.isFinite(Number(weight))) &&
        validSharedIcon(icon)
    );
}
