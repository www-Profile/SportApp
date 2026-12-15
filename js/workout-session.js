// =================== ЗВУКИ ===================
const soundCountdown = new Audio('sounds/3-2-1.mp3');
const soundTimerFinish = new Audio('sounds/timer-finisf.mp3');
const soundSms = new Audio('sounds/sms.mp3');
soundCountdown.preload = 'auto';
soundTimerFinish.preload = 'auto';
soundSms.preload = 'auto';
soundCountdown.volume = 0.5;
soundTimerFinish.volume = 0.5;
soundSms.volume = 0.5;

// =================== ИСПРАВЛЕННЫЙ markCurrentComplete ===================
function markCurrentComplete() {
    const currentEx = sessionExercises[sessionCurrentIndex];
    const repsStr = String(currentEx?.reps || '');
    const isTimed = isTimeBased(repsStr);
    const key = sessionCurrentIndex;

    if (isTimed) {
        const completedSets = sessionCompletedSets[key] || 0;
        const totalSets = parseInt(currentEx?.sets) || 0;

        if (completedSets === 0) {
            showToast('⏱️ Нажмите СТАРТ, чтобы начать упражнение');
            return;
        }

        if (completedSets < totalSets) {
            showToast(`⏱️ Выполнено ${completedSets} из ${totalSets} подходов. Завершите все подходы.`);
            return;
        }

        sessionCompleted.add(sessionCurrentIndex);
        renderSessionProgress(); // ★ обновляем полоски СРАЗУ
        if (currentSessionId && sessionData) {
            updateCoopProgress(sessionCompleted.size, false);
        }
        logCoopState('markCurrentComplete (после завершения упражнения)');

        const isLast = sessionCurrentIndex === sessionExercises.length - 1;
        if (isLast) {
            finishTrainingSession();
        } else {
            startRest();
        }
        return;
    }

    const completedSets = sessionCompletedSets[key] || 0;
    const totalSets = parseInt(currentEx?.sets) || 0;

    if (completedSets > 0 && completedSets < totalSets) {
        showConfirmModal(
            'Упражнение не завершено',
            `Вы выполнили ${completedSets} из ${totalSets} подходов. Засчитать как выполненное?`,
            function () {
                sessionCompletedSets[key] = totalSets;
                sessionCompleted.add(sessionCurrentIndex);
                renderSessionProgress(); // ← ДОБАВИЛИ
                if (currentSessionId && sessionData) {
                    updateCoopProgress(sessionCompleted.size, false);
                }
                logCoopState('markCurrentComplete (после подтверждения)');
                const isLast = sessionCurrentIndex === sessionExercises.length - 1;
                if (isLast) {
                    finishTrainingSession();
                } else {
                    startRest();
                }
            },
            'Засчитать'
        );
        return;
    }

    if (sessionCompletedSets[key] === undefined || sessionCompletedSets[key] === 0) {
        sessionCompletedSets[key] = totalSets;
    }
    sessionCompleted.add(sessionCurrentIndex);
    renderSessionProgress(); // ← ДОБАВИЛИ
    if (currentSessionId && sessionData) {
        updateCoopProgress(sessionCompleted.size, false);
    }
    logCoopState('markCurrentComplete (после завершения упражнения)');

    const isLast = sessionCurrentIndex === sessionExercises.length - 1;
    if (isLast) {
        finishTrainingSession();
    } else {
        startRest();
    }
}

// ========== ДОБАВЛЯЕМ ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ ==========
// (после объявления sessionWorkoutIcon)
let isResting = false;
let restTimerInterval = null;
let restSeconds = 30;

// ========== НОВЫЕ ФУНКЦИИ УПРАВЛЕНИЯ ОТДЫХОМ ==========

function startRest() {
    if (restTimerInterval) {
        clearInterval(restTimerInterval);
        restTimerInterval = null;
    }
    isResting = true;
    restSeconds = sessionRestSeconds || 30; // ← ИСПОЛЬЗУЕМ ГЛОБАЛЬНУЮ ПЕРЕМЕННУЮ
    restEndsAt = Date.now() + restSeconds * 1000;
    updateRestUI();
    savePersonalTrainingSession();
    startRestTimer();
}

function updateRestUI() {
    const exercise = sessionExercises[sessionCurrentIndex];
    if (isTimeBased(exercise?.reps)) {
        renderExerciseGallery(
            exercise,
            'sessionExerciseGallery',
            sessionCompletedSets[sessionCurrentIndex],
            true,
            true
        );
    } else {
        const gallery = document.getElementById('sessionExerciseGallery');
        clearInterval(gallery._galleryTimer);
        gallery.classList.remove('session-gallery-timed');
        gallery._galleryKey = null;
        gallery._galleryRequest = null;
        gallery.replaceChildren();
        gallery.style.display = 'none';
    }

    // Скрываем кнопку редактирования
    document.getElementById('sessionEditBtn').style.display = 'none';

    // Меняем название упражнения на "Отдых"
    document.getElementById('sessionExerciseName').textContent = 'Отдых';
    document.getElementById('sessionExerciseDetails').textContent = '';

    // Меняем текст главной кнопки
    document.getElementById('sessionMainBtn').textContent = 'ПРОПУСТИТЬ';

    // Показываем большой таймер, скрываем фоновый текст
    const bgText = document.querySelector('.session-bg-text');
    const restTimer = document.getElementById('sessionRestTimer');
    const restControls = document.getElementById('sessionRestControls');

    // ★★★ СКРЫВАЕМ СТРОКУ С ВЕСОМ ★★★
    const weightRow = document.getElementById('sessionWeightRow');
    if (weightRow) weightRow.style.display = 'none';

    if (bgText) bgText.style.display = 'none';
    if (restTimer) {
        restTimer.style.display = 'block';
        restTimer.textContent = formatTime(restSeconds);
    }
    if (restControls) {
        restControls.classList.add('visible');
    }

    // Во время отдыха показываем не только название, но и технику следующего упражнения.
    const hint = document.getElementById('sessionNextExerciseHint');
    if (hint) {
        const nextEx = sessionExercises?.[sessionCurrentIndex + 1] || null;
        hint.replaceChildren();

        if (nextEx) {
            const title = document.createElement('div');
            title.textContent = 'Далее: ' + (nextEx.name || 'Следующее упражнение');
            title.style.fontWeight = '600';
            hint.appendChild(title);
        } else {
            hint.textContent = 'Это было последнее упражнение';
        }
        hint.style.display = 'block';
    }
}

// Запуск таймера отдыха
function startRestTimer() {
    if (!restEndsAt) restEndsAt = Date.now() + (restSeconds || 1) * 1000;
    if (restTimerInterval) clearInterval(restTimerInterval);
    restTimerInterval = setInterval(() => {
        restSeconds = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
        const restTimer = document.getElementById('sessionRestTimer');
        if (restTimer) {
            restTimer.textContent = formatTime(restSeconds);
        }

        if (restSeconds === 3) {
            soundCountdown.currentTime = 0;
            soundCountdown.play().catch(() => {});
        }

        savePersonalTrainingSession();
        if (restSeconds <= 0) {
            finishRest();
        }
    }, 1000);
}

function finishRest() {
    restEndsAt = null;
    if (restTimerInterval) {
        clearInterval(restTimerInterval);
        restTimerInterval = null;
    }
    isResting = false;

    // Восстанавливаем обычный вид
    const bgText = document.querySelector('.session-bg-text');
    const restTimer = document.getElementById('sessionRestTimer');
    const restControls = document.getElementById('sessionRestControls');
    const weightRow = document.getElementById('sessionWeightRow');

    if (bgText) bgText.style.display = 'block';
    if (restTimer) restTimer.style.display = 'none';
    if (restControls) restControls.classList.remove('visible');

    // ★★★ СКРЫВАЕМ ПОДСКАЗКУ ★★★
    const hint = document.getElementById('sessionNextExerciseHint');
    if (hint) hint.style.display = 'none';

    // ★★★ ВОССТАНАВЛИВАЕМ СТРОКУ С ВЕСОМ ★★★
    const ex = sessionExercises[sessionCurrentIndex];
    if (weightRow && hasWeight(ex)) {
        weightRow.style.display = 'flex';
    } else if (weightRow) {
        weightRow.style.display = 'none';
    }

    sessionCurrentIndex++;
    renderSessionExercise();
    renderSessionProgress();
    updateSessionButtons();
    document.getElementById('sessionEditBtn').style.display = 'block';
    savePersonalTrainingSession();
}

function skipRest() {
    restEndsAt = null;
    if (restTimerInterval) {
        clearInterval(restTimerInterval);
        restTimerInterval = null;
    }
    isResting = false;

    const bgText = document.querySelector('.session-bg-text');
    const restTimer = document.getElementById('sessionRestTimer');
    const restControls = document.getElementById('sessionRestControls');
    const weightRow = document.getElementById('sessionWeightRow');

    if (bgText) bgText.style.display = 'block';
    if (restTimer) restTimer.style.display = 'none';
    if (restControls) restControls.classList.remove('visible');

    // ★★★ СКРЫВАЕМ ПОДСКАЗКУ ★★★
    const hint = document.getElementById('sessionNextExerciseHint');
    if (hint) hint.style.display = 'none';

    // ★★★ ВОССТАНАВЛИВАЕМ СТРОКУ С ВЕСОМ ★★★
    const ex = sessionExercises[sessionCurrentIndex];
    if (weightRow && hasWeight(ex)) {
        weightRow.style.display = 'flex';
    } else if (weightRow) {
        weightRow.style.display = 'none';
    }

    sessionCurrentIndex++;
    renderSessionExercise();
    renderSessionProgress();
    updateSessionButtons();
    document.getElementById('sessionEditBtn').style.display = 'block';
    savePersonalTrainingSession();
}

// ===================СТРАНИЦА ТРЕНИРОВКИ СЕССИЯ ===================
let sessionExercises = [];
let lastPreloadedSession;
let sessionCurrentIndex = 0;
let sessionCompleted = new Set();
let sessionTimerInterval = null;
let sessionSkipped = new Set();
let sessionSeconds = 0;
let isSessionPaused = false;
let sessionWorkoutTitle = '';
let sessionCategory = '';
let sessionWorkoutIcon = null;

/* =================== ВОССТАНОВЛЕНИЕ ЛИЧНОЙ ТРЕНИРОВКИ =================== */
const PERSONAL_TRAINING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
let personalSessionStartedAt = null;
let personalSessionRestoreInProgress = false;
let restEndsAt = null;

function getPersonalTrainingStorageKey() {
    const user = typeof firebase !== 'undefined' && firebase.auth ? firebase.auth().currentUser : null;
    return user ? 'sportapp_active_personal_training_v1_' + user.uid : null;
}

function getStoredPersonalTraining() {
    const key = getPersonalTrainingStorageKey();
    if (!key) return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const data = JSON.parse(raw);
        const startedAt = Number(data.startedAt || 0);
        if (!startedAt || Date.now() - startedAt > PERSONAL_TRAINING_TTL_MS) {
            localStorage.removeItem(key);
            return null;
        }
        return data;
    } catch (error) {
        console.warn('Не удалось прочитать сохранённую тренировку:', error);
        return null;
    }
}

function savePersonalTrainingSession() {
    if (
        personalSessionRestoreInProgress ||
        currentSessionId ||
        !sessionExercises.length ||
        !personalSessionStartedAt
    )
        return false;
    const key = getPersonalTrainingStorageKey();
    if (!key) return false;

    const snapshot = {
        version: 1,
        startedAt: personalSessionStartedAt,
        savedAt: Date.now(),
        title: sessionWorkoutTitle,
        category: sessionCategory,
        workoutIcon: sessionWorkoutIcon,
        exercises: sessionExercises,
        currentIndex: sessionCurrentIndex,
        completed: Array.from(sessionCompleted || []),
        skipped: Array.from(sessionSkipped || []),
        completedSets: sessionCompletedSets || {},
        seconds: sessionSeconds || 0,
        restSeconds: restSeconds || 30,
        sessionRestSeconds: sessionRestSeconds || 30,
        isResting: !!isResting,
        restEndsAt: restEndsAt,
        isSessionPaused: !!isSessionPaused,
        exerciseTimeLeft: exerciseTimeLeft || 0,
        exerciseTotalTime: exerciseTotalTime || 0,
        exerciseCurrentSet: exerciseCurrentSet || 0,
        exerciseTotalSets: exerciseTotalSets || 0,
        isTimedExercise: !!isTimedExercise,
        exerciseTimerWasRunning: !!(isExerciseTimerRunning || window._resumeExerciseTimerAfterPause)
    };

    try {
        localStorage.setItem(key, JSON.stringify(snapshot));
        return true;
    } catch (error) {
        console.warn('Не удалось сохранить прогресс тренировки:', error);
        return false;
    }
}

function clearStoredPersonalTraining() {
    const key = getPersonalTrainingStorageKey();
    if (key) {
        try {
            localStorage.removeItem(key);
        } catch (error) {
            console.warn('Не удалось удалить сохранённую тренировку:', error);
        }
    }
    personalSessionStartedAt = null;
    restEndsAt = null;
}

function showResumePersonalTrainingPrompt() {
    if (FirstRun.blocked) return;
    const saved = getStoredPersonalTraining();
    if (!saved) return;

    const title = document.getElementById('resumePersonalTrainingTitle');
    const details = document.getElementById('resumePersonalTrainingDetails');
    if (title) title.textContent = saved.title || 'Незавершённая тренировка';
    if (details) {
        const completedCount = Array.isArray(saved.completed) ? saved.completed.length : 0;
        const totalCount = Array.isArray(saved.exercises) ? saved.exercises.length : 0;
        const minutes = Math.floor((Number(saved.seconds) || 0) / 60);
        details.textContent = completedCount + ' из ' + totalCount + ' упражнений выполнено · ' + minutes + ' мин';
    }
    openModal('resumePersonalTrainingModal');
}

function cancelStoredPersonalTraining() {
    closeModal('resumePersonalTrainingModal');
    showConfirmModal(
        'Отменить тренировку?',
        'Весь прогресс этой тренировки будет потерян. Она не попадёт в историю, статистику и рейтинг, XP начислены не будут.',
        function () {
            stopSessionTimer();
            clearStoredPersonalTraining();
            sessionExercises = [];
            sessionCurrentIndex = 0;
            sessionCompleted = new Set();
            sessionSkipped = new Set();
            sessionCompletedSets = {};
            sessionSeconds = 0;
            sessionWorkoutTitle = '';
            sessionCategory = '';
            sessionWorkoutIcon = null;
            isResting = false;
            isExerciseTimerRunning = false;
            isSessionPaused = false;
            window._resumeExerciseTimerAfterPause = false;
            showToast('Тренировка отменена');
        },
        'Да, отменить'
    );
}

function restorePersonalTrainingSession(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.exercises) || !snapshot.exercises.length) return;
    personalSessionRestoreInProgress = true;

    try {
        sessionExercises = snapshot.exercises;
        sessionCurrentIndex = Math.max(
            0,
            Math.min(Number(snapshot.currentIndex) || 0, sessionExercises.length - 1)
        );
        sessionCompleted = new Set(snapshot.completed || []);
        sessionSkipped = new Set(snapshot.skipped || []);
        sessionCompletedSets = snapshot.completedSets || {};
        sessionSeconds = Number(snapshot.seconds) || 0;
        sessionWorkoutTitle = snapshot.title || 'Тренировка';
        sessionCategory = snapshot.category || 'Без категории';
        sessionWorkoutIcon = snapshot.workoutIcon || null;
        personalSessionStartedAt = Number(snapshot.startedAt) || Date.now();
        sessionRestSeconds = Number(snapshot.sessionRestSeconds) || 30;
        restSeconds = Number(snapshot.restSeconds) || 30;
        restEndsAt = Number(snapshot.restEndsAt) || null;
        isResting = !!snapshot.isResting;
        isSessionPaused = false;
        isExerciseTimerRunning = false;
        window._resumeExerciseTimerAfterPause = false;
        _isFromSession = false;
        _currentTrainingIndex = null;

        window.navigateTo('training-session');
        renderSessionExercise();

        if (isResting && restEndsAt) {
            restSeconds = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
            if (restSeconds <= 0) {
                finishRest();
            } else {
                updateRestUI();
                startRestTimer();
            }
        } else {
            isResting = false;
            restEndsAt = null;
            if (isTimedExercise) {
                exerciseTimeLeft = Math.max(0, Number(snapshot.exerciseTimeLeft) || 0);
                exerciseTotalTime = Number(snapshot.exerciseTotalTime) || exerciseTotalTime;
                const completed = Number(sessionCompletedSets[sessionCurrentIndex]) || 0;
                const betweenSets =
                    completed > 0 &&
                    !snapshot.exerciseTimerWasRunning &&
                    (exerciseTimeLeft === 0 || exerciseTimeLeft === exerciseTotalTime);
                renderExerciseGallery(
                    sessionExercises[sessionCurrentIndex],
                    'sessionExerciseGallery',
                    completed,
                    true,
                    betweenSets
                );
                exerciseCurrentSet = Number(snapshot.exerciseCurrentSet) || exerciseCurrentSet;
                exerciseTotalSets = Number(snapshot.exerciseTotalSets) || exerciseTotalSets;
                const setCurrent = document.getElementById('sessionSetCurrent');
                if (setCurrent) setCurrent.textContent = exerciseCurrentSet;
                updateExerciseTimerDisplay();
            }
        }

        renderSessionProgress();
        updateSessionButtons();
        updateSessionTimerDisplay();
        startSessionTimer();

        if (snapshot.isSessionPaused) {
            isSessionPaused = true;
            window._resumeExerciseTimerAfterPause = !!snapshot.exerciseTimerWasRunning;
            const overlay = document.getElementById('sessionPauseOverlay');
            if (overlay) overlay.classList.add('visible');
            updatePauseOverlayTime();
        } else if (snapshot.exerciseTimerWasRunning && !isResting && isTimedExercise) {
            isExerciseTimerRunning = true;
            startExerciseTimer();
        }

        savePersonalTrainingSession();
        showToast('Тренировка восстановлена');
    } catch (error) {
        console.error('Ошибка восстановления тренировки:', error);
        showToast('Не удалось восстановить тренировку');
    } finally {
        personalSessionRestoreInProgress = false;
    }
}

document.getElementById('resumePersonalTrainingBtn')?.addEventListener('click', function () {
    const saved = getStoredPersonalTraining();
    closeModal('resumePersonalTrainingModal');
    if (saved) restorePersonalTrainingSession(saved);
});
document.getElementById('cancelPersonalTrainingBtn')?.addEventListener('click', cancelStoredPersonalTraining);

window.addEventListener('pagehide', savePersonalTrainingSession);
document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') savePersonalTrainingSession();
});
/* =================== /ВОССТАНОВЛЕНИЕ ЛИЧНОЙ ТРЕНИРОВКИ =================== */

function startTrainingSession(exercises, title, category, workoutIcon) {
    const existingPersonalSession = getStoredPersonalTraining();
    if (existingPersonalSession && !personalSessionRestoreInProgress) {
        showResumePersonalTrainingPrompt();
        showToast('Сначала продолжите или отмените предыдущую тренировку');
        return;
    }
    // ★ Если программа была выбрана, но категория не та — сбрасываем
    if (_pendingProgramDay && _pendingProgramDay.category !== category) {
        _pendingProgramDay = null;
    }
    // Сброс совместных данных
    if (sessionListener) {
        sessionListener();
        sessionListener = null;
    }
    currentSessionId = null;
    isHost = false;
    sessionData = null;
    coopExercises = [];
    coopStarted = false;
    finishPageShown = false;

    const participantsContainer = document.getElementById('participantsContainer');
    if (participantsContainer) {
        participantsContainer.remove();
    }

    if (!exercises || exercises.length === 0) {
        showToast('⚠️ Нет упражнений для тренировки');
        return;
    }

    // ★★★ ОБНОВЛЯЕМ ВИД ПЛАШКИ ★★★
    updateMusclesHintState();

    sessionExercises = exercises.map((ex) => ({
        ...ex,
        icon: ex.icon || getExerciseIcon(ex.name)
    }));
    sessionCurrentIndex = 0;
    sessionCompleted = new Set();
    sessionSkipped = new Set();
    sessionCompletedSets = {};
    sessionSeconds = 0;
    personalSessionStartedAt = Date.now();
    restEndsAt = null;
    sessionWorkoutTitle = title;
    sessionCategory = category || 'Без категории';
    sessionWorkoutIcon = workoutIcon || null;

    // Загружаем время отдыха
    let savedRestTime = 30;
    if (currentWorkoutId && currentIsCustom) {
        const workout = getWorkoutById(currentWorkoutId);
        if (workout && workout.restTime) {
            savedRestTime = workout.restTime;
        }
    } else {
        let found = false;
        for (const parent in exercisesData) {
            if (exercisesData[parent] && exercisesData[parent][currentCategory]) {
                const levelData = exercisesData[parent][currentCategory][currentLevel];
                if (levelData && levelData._restTime) {
                    savedRestTime = levelData._restTime;
                    found = true;
                    break;
                }
            }
        }
        if (!found && exercisesData[currentCategory] && exercisesData[currentCategory][currentLevel]) {
            const levelData = exercisesData[currentCategory][currentLevel];
            if (levelData && levelData._restTime) {
                savedRestTime = levelData._restTime;
            }
        }
    }

    sessionRestSeconds = savedRestTime;

    _isFromSession = false;
    _currentTrainingIndex = null;

    closeModal('sessionExitModal');
    window.navigateTo('training-session');

    renderSessionExercise();
    renderSessionProgress();
    updateSessionButtons();
    savePersonalTrainingSession();
    startSessionTimer();
}

const exerciseGalleryFrames = new Map();

function loadExerciseGalleryFrame(src) {
    if (exerciseGalleryFrames.has(src)) return exerciseGalleryFrames.get(src);
    const promise = new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(src);
        image.onerror = () => {
            exerciseGalleryFrames.delete(src);
            resolve(null);
        };
        image.src = src;
    });
    if (exerciseGalleryFrames.size >= 48) {
        exerciseGalleryFrames.delete(exerciseGalleryFrames.keys().next().value);
    }
    exerciseGalleryFrames.set(src, promise);
    return promise;
}

function exerciseHoldSeconds(exercise) {
    const name = exerciseNameKey(exercise?.name);
    if (!/с паузой|с задержкой|холд|подъем на носки|подъём на носки/.test(name)) return 0;
    const duration = name.match(/(\d+)\s*сек/);
    return duration ? Number(duration[1]) : 2;
}

async function renderExerciseGallery(
    exercise,
    containerId,
    completedSets = 0,
    timed = isTimeBased(exercise?.reps),
    betweenSets = false
) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.style.display = 'flex';

    const request = {};
    container._galleryRequest = request;
    container.classList.toggle('session-gallery-timed', timed);
    if (timed && !betweenSets) clearInterval(container._galleryTimer);
    const sources = await exercisePhotos.gallery(exercise, timed, completedSets, betweenSets);
    if (container._galleryRequest !== request) return;
    const key = JSON.stringify([exercise?.name, timed, betweenSets, sources]);
    if (container._galleryKey === key) return;
    const holdSeconds = exerciseHoldSeconds(exercise);
    const sequence = holdSeconds ? sources.filter((src, i) => src !== sources[i - 1]) : sources;
    const frames = (await Promise.all(sequence.map(loadExerciseGalleryFrame))).filter(Boolean);
    if (container._galleryRequest !== request) return;
    clearInterval(container._galleryTimer);
    container._galleryKey = key;
    if (!frames.length) {
        const placeholder = document.createElement('span');
        placeholder.className = 'session-bg-text';
        placeholder.textContent = 'Фото будет добавлено позже';
        container.replaceChildren(placeholder);
        return;
    }

    const image = document.createElement('img');
    image.className = 'exercise-gallery-image';
    image.alt = exercise?.name || 'Техника выполнения упражнения';
    image.draggable = false;
    let frame = 0;
    image.src = frames[frame];
    container.replaceChildren(image);
    if ((!timed || betweenSets) && frames.length > 1) {
        const allPhasesHeld = /y-t-w|кошка-корова/i.test(exercise?.name);
        const cue = document.createElement('span');
        cue.className = 'exercise-hold-cue';
        if (holdSeconds) container.append(cue);
        function showFrame() {
            const hold = holdSeconds && (allPhasesHeld || frame === frames.length - 1);
            image.src = frames[frame];
            cue.hidden = !hold;
            if (hold) cue.textContent = `Удерживай · ${holdSeconds} с`;
            container._galleryTimer = setTimeout(
                () => {
                    frame = (frame + 1) % frames.length;
                    showFrame();
                },
                hold ? holdSeconds * 1000 : 1000
            );
        }
        showFrame();
    }
}

function renderSessionExercise() {
    if (sessionExercises !== lastPreloadedSession) {
        lastPreloadedSession = sessionExercises;
        exercisePhotos.workout(sessionExercises);
    }
    if (isResting) {
        updateRestUI();
        return;
    }
    const ex = sessionExercises[sessionCurrentIndex];
    if (!ex) return;

    document.getElementById('sessionExerciseName').textContent = ex.name;
    const completedSets = Number(sessionCompletedSets[sessionCurrentIndex]) || 0;
    renderExerciseGallery(ex, 'sessionExerciseGallery', completedSets, isTimeBased(ex.reps), completedSets > 0);

    const repsStr = String(ex.reps || '');
    const isSeconds = isTimeBased(repsStr);
    const repsValue = parseInt(repsStr.replace(/[^0-9.]/g, '')) || 0;

    isTimedExercise = isSeconds;

    let details = '';
    let timerDisplay = '';

    if (isSeconds) {
        const mins = String(Math.floor(repsValue / 60)).padStart(2, '0');
        const secs = String(repsValue % 60).padStart(2, '0');
        details = `${ex.sets} × ${mins}:${secs}`;
        timerDisplay = `${mins}:${secs}`;

        exerciseTotalSets = parseInt(ex.sets) || 1;

        // ★★★ ВОССТАНАВЛИВАЕМ КОЛИЧЕСТВО ВЫПОЛНЕННЫХ ПОДХОДОВ ★★★
        const key = sessionCurrentIndex;
        const completedSets = sessionCompletedSets[key] || 0;
        exerciseCurrentSet = exerciseTotalSets - completedSets;

        exerciseTotalTime = repsValue;
        exerciseTimeLeft = repsValue;
        isExerciseTimerRunning = false;

        if (exerciseTimerInterval) {
            clearInterval(exerciseTimerInterval);
            exerciseTimerInterval = null;
        }

        const timerEl = document.getElementById('sessionExerciseTimer');
        if (timerEl) {
            timerEl.style.display = 'block';
            timerEl.textContent = timerDisplay;
        }

        const setCounter = document.getElementById('sessionSetCounter');
        const setCurrent = document.getElementById('sessionSetCurrent');
        const setTotal = document.getElementById('sessionSetTotal');
        if (setCounter) {
            setCounter.style.display = 'block';
        }
        if (setCurrent) {
            setCurrent.textContent = exerciseCurrentSet;
        }
        if (setTotal) {
            setTotal.textContent = exerciseTotalSets;
        }

        document.getElementById('sessionMainBtn').textContent = 'СТАРТ';
    } else {
        details = `${ex.sets} × ${repsValue}`;

        const timerEl = document.getElementById('sessionExerciseTimer');
        if (timerEl) {
            timerEl.style.display = 'none';
        }

        const setCounter = document.getElementById('sessionSetCounter');
        if (setCounter) {
            setCounter.style.display = 'none';
        }

        const total = sessionExercises.length;
        const isLast = sessionCurrentIndex === total - 1;
        document.getElementById('sessionMainBtn').textContent = isLast ? 'ФИНИШ' : 'ГОТОВО';
    }

    if (hasWeight(ex)) {
        details += ` · ${ex.weight || 0} кг`;
    }

    document.getElementById('sessionExerciseDetails').textContent = details;

    const editBtn = document.getElementById('sessionEditBtn');
    if (editBtn) {
        editBtn.style.display = 'block';
        editBtn.onclick = function () {
            openSessionEditExerciseModal(sessionCurrentIndex);
        };
    }

    const restControls = document.getElementById('sessionRestControls');
    if (restControls) {
        restControls.classList.remove('visible');
    }
}

// ★★★ КОРРЕКТИРОВКА ВЕСА В МОДАЛКЕ РЕДАКТИРОВАНИЯ ★★★
function adjustModalWeight(delta) {
    const display = document.getElementById('modalExerciseWeightDisplay');
    let val = parseFloat(display.textContent.replace(' кг', '')) || 0;
    val = val + delta;
    if (val < 0) val = 0;
    if (val > 100) val = 100;
    display.textContent = val + ' кг';
}

function renderSessionProgress() {
    const container = document.getElementById('sessionProgress');
    const total = sessionExercises.length;
    const current = sessionCurrentIndex;

    container.innerHTML = '';
    for (let i = 0; i < total; i++) {
        const dash = document.createElement('div');
        dash.className = 'progress-dash';

        if (sessionCompleted.has(i) || sessionSkipped.has(i)) {
            dash.classList.add('progress-dash-active');
        } else if (i === current) {
            dash.classList.add('progress-dash-current');
        }
        container.appendChild(dash);
    }
    savePersonalTrainingSession();
}

function updateSessionButtons() {
    const total = sessionExercises.length;
    const isFirst = sessionCurrentIndex === 0;
    const isLast = sessionCurrentIndex === total - 1;
    const prevBtn = document.getElementById('sessionPrevBtn');
    const nextBtn = document.getElementById('sessionNextBtn');
    const mainBtn = document.getElementById('sessionMainBtn');

    // ★★★ УБРАЛИ БЛОК, СКРЫВАЮЩИЙ КНОПКИ ★★★
    // Всегда показываем кнопки навигации (они могут быть скрыты только если нет соседних упражнений)
    prevBtn.style.visibility = 'visible';
    prevBtn.style.pointerEvents = 'auto';
    nextBtn.style.visibility = 'visible';
    nextBtn.style.pointerEvents = 'auto';

    if (isResting) {
        prevBtn.style.pointerEvents = isFirst ? 'none' : 'auto';
        nextBtn.style.pointerEvents = 'auto';
        mainBtn.textContent = 'ПРОПУСТИТЬ';
        return;
    }

    prevBtn.style.pointerEvents = isFirst ? 'none' : 'auto';
    nextBtn.style.pointerEvents = 'auto';

    if (!isTimedExercise) {
        mainBtn.textContent = isLast ? 'ФИНИШ' : 'ГОТОВО';
    }
}

function goToPrevExercise() {
    if (isResting) {
        if (restTimerInterval) {
            clearInterval(restTimerInterval);
            restTimerInterval = null;
        }
        isResting = false;
        if (sessionCurrentIndex > 0) {
            sessionCurrentIndex--;
        }
        renderSessionExercise();
        renderSessionProgress();
        updateSessionButtons();
        document.getElementById('sessionEditBtn').style.display = 'block';
        return;
    }

    // ★★★ ЕСЛИ ТАЙМЕР ЗАПУЩЕН - ОСТАНАВЛИВАЕМ ★★★
    if (isExerciseTimerRunning) {
        clearInterval(exerciseTimerInterval);
        exerciseTimerInterval = null;
        isExerciseTimerRunning = false;
        document.getElementById('sessionMainBtn').textContent = 'СТАРТ';
    }

    if (sessionCurrentIndex > 0) {
        sessionCurrentIndex--;
        renderSessionExercise();
        renderSessionProgress();
        updateSessionButtons();
    }
}

function goToNextExercise() {
    if (isExerciseTimerRunning) {
        clearInterval(exerciseTimerInterval);
        exerciseTimerInterval = null;
        isExerciseTimerRunning = false;
        document.getElementById('sessionMainBtn').textContent = 'СТАРТ';
    }

    if (isResting) {
        skipRest();
        return;
    }

    const currentEx = sessionExercises[sessionCurrentIndex];
    const repsStr = String(currentEx?.reps || '');
    const isTimed = isTimeBased(repsStr);
    const hasNext = sessionCurrentIndex < sessionExercises.length - 1;
    const exerciseName = currentEx?.name || 'Упражнение';
    const key = sessionCurrentIndex;
    const completedSets = sessionCompletedSets[key] || 0;
    const totalSets = parseInt(currentEx?.sets) || 0;

    if (isTimed) {
        showConfirmModal(
            'Упражнение не завершено',
            `Вы выполнили ${completedSets} из ${totalSets} подходов. Пропустить остальные подходы?`,
            function () {
                sessionCompletedSets[key] = completedSets;
                sessionSkipped.add(sessionCurrentIndex); // ← добавили
                if (hasNext) {
                    sessionCurrentIndex++;
                    renderSessionExercise();
                    renderSessionProgress();
                    updateSessionButtons();
                } else {
                    finishTrainingSession();
                }
            },
            'Пропустить'
        );
        return;
    }

    showConfirmModal(
        'Пропустить упражнение?',
        `Вы уверены, что хотите пропустить "${exerciseName}"? Оно не будет засчитано.`,
        function () {
            sessionSkipped.add(sessionCurrentIndex); // ← добавили
            if (hasNext) {
                sessionCurrentIndex++;
                renderSessionExercise();
                renderSessionProgress();
                updateSessionButtons();
            } else {
                finishTrainingSession();
            }
        },
        'Пропустить'
    );
}

// ===================ТАЙМЕР ===================
function startSessionTimer() {
    if (sessionTimerInterval) return;
    preloadPremiumOffer();
    const sessionUid = firebase.auth().currentUser?.uid;
    if (sessionUid) getUserProfile(sessionUid).then(result => {
        if (result.success && sessionUid === firebase.auth().currentUser?.uid)
            preloadNextLevel(result.data.totalXp || 0);
    });
    isSessionPaused = false;
    sessionTimerInterval = setInterval(() => {
        if (isSessionPaused) return; // ← не считаем, пока пауза
        sessionSeconds++;
        updateSessionTimerDisplay();
        savePersonalTrainingSession();
    }, 1000);
}

function stopSessionTimer() {
    if (sessionTimerInterval) {
        clearInterval(sessionTimerInterval);
        sessionTimerInterval = null;
    }
    if (restTimerInterval) {
        clearInterval(restTimerInterval);
        restTimerInterval = null;
        isResting = false;
        // Восстанавливаем вид
        const bgText = document.querySelector('.session-bg-text');
        const restTimer = document.getElementById('sessionRestTimer');
        const restControls = document.getElementById('sessionRestControls');

        if (bgText) bgText.style.display = 'block';
        if (restTimer) restTimer.style.display = 'none';
        // ★★★ СКРЫВАЕМ КНОПКИ УПРАВЛЕНИЯ (УБИРАЕМ КЛАСС visible) ★★★
        if (restControls) {
            restControls.classList.remove('visible');
            // ★★★ СКРЫВАЕМ ПОДСКАЗКУ ★★★
            const hint = document.getElementById('sessionNextExerciseHint');
            if (hint) hint.style.display = 'none';
        }
    }

    // ★★★ СБРАСЫВАЕМ ПАУЗУ ★★★
    isSessionPaused = false;
    window._resumeExerciseTimerAfterPause = false;

    // Скрываем оверлей паузы, если он был открыт
    const pauseOverlay = document.getElementById('sessionPauseOverlay');
    if (pauseOverlay) pauseOverlay.classList.remove('visible');

    // Останавливаем таймер упражнения, если он вдруг ещё крутится
    if (exerciseTimerInterval) {
        clearInterval(exerciseTimerInterval);
        exerciseTimerInterval = null;
    }
    isExerciseTimerRunning = false;

    // в конце stopSessionTimer()
    const pauseTime = document.getElementById('sessionPauseTime');
    if (pauseTime) pauseTime.textContent = '00:00';
}

function updateSessionTimerDisplay() {
    const mins = String(Math.floor(sessionSeconds / 60)).padStart(2, '0');
    const secs = String(sessionSeconds % 60).padStart(2, '0');
    document.getElementById('sessionTimer').textContent = `${mins}:${secs}`;
}

function updatePauseOverlayTime() {
    const el = document.getElementById('sessionPauseTime');
    if (!el) return;
    const mins = String(Math.floor(sessionSeconds / 60)).padStart(2, '0');
    const secs = String(sessionSeconds % 60).padStart(2, '0');
    el.textContent = `${mins}:${secs}`;
}

// ===================КНОПКИ СЕССИИ ===================
document.getElementById('sessionPrevBtn')?.addEventListener('click', goToPrevExercise);
document.getElementById('sessionNextBtn')?.addEventListener('click', goToNextExercise);
document.getElementById('sessionMainBtn')?.addEventListener('click', function () {
    if (isResting) {
        skipRest();
        return;
    }

    // ★★★ ЕСЛИ ВРЕМЕННОЕ УПРАЖНЕНИЕ ★★★
    if (isTimedExercise) {
        handleTimedExerciseClick();
        return;
    }

    // ★★★ ОБЫЧНОЕ УПРАЖНЕНИЕ (ПОВТОРЕНИЯ) ★★★
    markCurrentComplete();
});

// ★★★ ПАУЗА ★★★
document.getElementById('sessionPauseBtn')?.addEventListener('click', pauseSession);
document.getElementById('sessionPauseResumeBtn')?.addEventListener('click', resumeSession);

function handleTimedExerciseClick() {
    const timerEl = document.getElementById('sessionExerciseTimer');
    const mainBtn = document.getElementById('sessionMainBtn');

    if (!isExerciseTimerRunning) {
        // ЗАПУСКАЕМ ТАЙМЕР
        if (exerciseTimeLeft <= 0) {
            exerciseTimeLeft = exerciseTotalTime;
        }
        isExerciseTimerRunning = true;
        mainBtn.textContent = 'СТОП';
        startExerciseTimer();
    } else {
        // ОСТАНАВЛИВАЕМ ТАЙМЕР
        isExerciseTimerRunning = false;
        mainBtn.textContent = 'СТАРТ';
        if (exerciseTimerInterval) {
            clearInterval(exerciseTimerInterval);
            exerciseTimerInterval = null;
        }
    }
}

// Добавьте в консоль браузера для проверки
function debugXP() {
    // Рассчитать XP
    const xp = calculateWorkoutXp(sessionExercises, sessionCompletedSets);

    return xp;
}

function startExerciseTimer() {
    renderExerciseGallery(
        sessionExercises[sessionCurrentIndex],
        'sessionExerciseGallery',
        sessionCompletedSets[sessionCurrentIndex],
        true
    );
    if (exerciseTimerInterval) {
        clearInterval(exerciseTimerInterval);
        exerciseTimerInterval = null;
    }

    exerciseTimerInterval = setInterval(() => {
        exerciseTimeLeft--;
        updateExerciseTimerDisplay();
        savePersonalTrainingSession();

        if (exerciseTimeLeft === 3) {
            soundCountdown.currentTime = 0;
            soundCountdown.play().catch(() => {});
        }

        if (exerciseTimeLeft <= 0) {
            // ★★★ ПОДХОД ЗАВЕРШЁН ★★★
            clearInterval(exerciseTimerInterval);
            exerciseTimerInterval = null;
            isExerciseTimerRunning = false;

            // Уменьшаем количество подходов
            exerciseCurrentSet--;

            // ★★★ СОХРАНЯЕМ КОЛИЧЕСТВО ВЫПОЛНЕННЫХ ПОДХОДОВ ★★★
            const key = sessionCurrentIndex;
            if (!sessionCompletedSets[key]) {
                sessionCompletedSets[key] = 0;
            }
            sessionCompletedSets[key] = Number(sessionCompletedSets[key]) + 1;
            if (exerciseCurrentSet > 0) {
                renderExerciseGallery(
                    sessionExercises[key],
                    'sessionExerciseGallery',
                    sessionCompletedSets[key],
                    true,
                    true
                );
            }
            savePersonalTrainingSession();

            const setCurrent = document.getElementById('sessionSetCurrent');
            if (setCurrent) {
                setCurrent.textContent = exerciseCurrentSet;
            }

            if (exerciseCurrentSet > 0) {
                // Ещё есть подходы
                exerciseTimeLeft = exerciseTotalTime;
                document.getElementById('sessionMainBtn').textContent = 'СТАРТ';
                updateExerciseTimerDisplay();
            } else {
                // ★★★ ВСЕ ПОДХОДЫ ВЫПОЛНЕНЫ ★★★
                sessionCompleted.add(sessionCurrentIndex);
                renderSessionProgress();

                const timerEl = document.getElementById('sessionExerciseTimer');
                if (timerEl) {
                    timerEl.style.display = 'none';
                }

                const setCounter = document.getElementById('sessionSetCounter');
                if (setCounter) {
                    setCounter.style.display = 'none';
                }

                const isLast = sessionCurrentIndex === sessionExercises.length - 1;
                if (isLast) {
                    finishTrainingSession();
                } else {
                    startRest();
                }
            }
        }
    }, 1000);
}

function updateExerciseTimerDisplay() {
    const timerEl = document.getElementById('sessionExerciseTimer');
    if (!timerEl) return;

    const mins = String(Math.floor(exerciseTimeLeft / 60)).padStart(2, '0');
    const secs = String(exerciseTimeLeft % 60).padStart(2, '0');
    timerEl.textContent = `${mins}:${secs}`;
}

// ★★★ КОРРЕКТИРОВКА ВРЕМЕНИ ОТДЫХА ★★★
function adjustRestTime(seconds) {
    if (!isResting) {
        showToast('⏳ Отдых не активен');
        return;
    }

    // Вычисляем новое время
    let newTime = restSeconds + seconds;

    // Ограничиваем минимальное и максимальное время
    if (newTime < 5) {
        newTime = 5;
        return;
    }
    if (newTime > 300) {
        newTime = 300;
        showToast('⏳ Максимум 5 минут');
        return;
    }

    // Обновляем время
    restSeconds = newTime;
    restEndsAt = Date.now() + restSeconds * 1000;
    savePersonalTrainingSession();

    // Обновляем отображение таймера
    const restTimer = document.getElementById('sessionRestTimer');
    if (restTimer) {
        restTimer.textContent = formatTime(restSeconds);
    }

    // Показываем тост с новым временем
}

// ===================КРЕСТИК СЕССИИ ===================
document.getElementById('sessionCloseBtn')?.addEventListener('click', function () {
    const total = sessionExercises.length;
    const completed = sessionCompleted.size;
    const mins = String(Math.floor(sessionSeconds / 60)).padStart(2, '0');
    const secs = String(sessionSeconds % 60).padStart(2, '0');

    // ★★★ РАССЧИТЫВАЕМ XP НА ОСНОВЕ ВСЕХ ВЫПОЛНЕННЫХ ПОДХОДОВ ★★★
    let xpDisplay = '0 XP';

    // Проверяем, есть ли хоть один выполненный подход
    let hasAnyCompletedSets = false;
    for (const key in sessionCompletedSets) {
        if (sessionCompletedSets[key] > 0) {
            hasAnyCompletedSets = true;
            break;
        }
    }

    if (hasAnyCompletedSets) {
        const xpEarned = calculateWorkoutXp(sessionExercises, sessionCompletedSets);
        xpDisplay = (isNaN(xpEarned) ? 0 : xpEarned).toFixed(1) + ' XP';
    }

    document.getElementById('sessionExitTitle').textContent = 'ТРЕНИРОВКА';
    document.getElementById('exitExercises').textContent = `${completed}/${total}`;
    document.getElementById('exitMinutes').textContent = `${mins}:${secs}`;
    document.getElementById('exitXp').textContent = `+${xpDisplay}`;

    openModal('sessionExitModal');
});

document.getElementById('exitContinueBtn')?.addEventListener('click', function () {
    closeModal('sessionExitModal');
});

document.getElementById('exitFinishBtn')?.addEventListener('click', function () {
    closeModal('sessionExitModal');

    // Для совместной тренировки оставляем прежнюю логику.
    if (currentSessionId && sessionData) {
        stopSessionTimer();
        finishTrainingSession();
        return;
    }

    // Личная тренировка сохраняется, но не засчитывается как завершённая.
    savePersonalTrainingSession();
    if (sessionTimerInterval) {
        clearInterval(sessionTimerInterval);
        sessionTimerInterval = null;
    }
    if (restTimerInterval) {
        clearInterval(restTimerInterval);
        restTimerInterval = null;
    }
    if (exerciseTimerInterval) {
        clearInterval(exerciseTimerInterval);
        exerciseTimerInterval = null;
    }
    window.navigateTo('workouts');
    showToast('Прогресс тренировки сохранён');
});

// =================== ПАУЗА ТРЕНИРОВКИ ===================
function pauseSession() {
    if (isResting) {
        showToast('⏸️ Сначала дождитесь конца отдыха');
        return;
    }
    if (isSessionPaused) return;

    isSessionPaused = true;

    if (isExerciseTimerRunning && exerciseTimerInterval) {
        clearInterval(exerciseTimerInterval);
        exerciseTimerInterval = null;
        window._resumeExerciseTimerAfterPause = true;
    }

    // ★ Заполняем время актуальным значением секундомера
    updatePauseOverlayTime();

    const overlay = document.getElementById('sessionPauseOverlay');
    if (overlay) overlay.classList.add('visible');
}

function resumeSession() {
    if (!isSessionPaused) return;

    isSessionPaused = false;

    // Возобновляем таймер упражнения, если он был активен
    if (window._resumeExerciseTimerAfterPause) {
        window._resumeExerciseTimerAfterPause = false;
        isExerciseTimerRunning = true;
        startExerciseTimer();
    }

    // Скрываем оверлей
    const overlay = document.getElementById('sessionPauseOverlay');
    if (overlay) overlay.classList.remove('visible');
}

/**
 * Завершает тренировку так же, как кнопка "Закончить", но после сохранения
 * открывает модалку создания поста в ленте с уже выбранной тренировкой.
 */
function finishWorkoutAndShare(completedCount, xpEarned, exercisesCount, seconds) {
    if (!currentSessionId) clearStoredPersonalTraining();
    if (completedCount === 0) {
        showToast('⚠️ Выполнено 0 упражнений.');
        sessionExercises = [];
        sessionCompleted = new Set();
        sessionSkipped = new Set();
        sessionCompletedSets = {};
        sessionSeconds = 0;
        sessionWorkoutTitle = '';
        sessionCategory = '';
        sessionWorkoutIcon = null;
        window.navigateTo('workouts');
        return;
    }

    if (!preventDoubleClick('finishShareBtn', 3000)) {
        showToast('⏳ Подождите, тренировка уже сохраняется...');
        return;
    }

    // Определяем категорию (та же логика, что и в «Закончить»)
    let finalCategory = sessionCategory;
    if (!finalCategory || finalCategory === 'Без категории') {
        const title = sessionWorkoutTitle || '';
        if (title.includes('Руки')) finalCategory = 'Руки';
        else if (title.includes('Плечи')) finalCategory = 'Плечи';
        else if (title.includes('Пресс')) finalCategory = 'Пресс';
        else if (title.includes('Грудь')) finalCategory = 'Грудь';
        else if (title.includes('Спина')) finalCategory = 'Спина';
        else if (title.includes('Ноги')) finalCategory = 'Ноги';
        else if (title.includes('Кардио')) finalCategory = 'Кардио';
        else if (title.includes('Растяжка')) finalCategory = 'Гибкость';
        else if (title.includes('Пилатес') || title.includes('Кроссфит') || title.includes('Всё тело'))
            finalCategory = 'Всё тело';
        else if (title.includes('Мужская сила') || title.includes('Женское счастье')) finalCategory = 'Ягодицы';
        else finalCategory = 'Без категории';
    }

    const workoutExercises = sessionExercises.map((ex, index) => ({
        ...ex,
        icon: ex.icon || null,
        completed: sessionCompleted.has(index)
    }));

    const workoutIcon = sessionWorkoutIcon || null;

    const workoutData = {
        title: sessionWorkoutTitle || 'Тренировка',
        date: new Date().toISOString(),
        durationSeconds: seconds,
        exercises: workoutExercises,
        xpEarned: xpEarned,
        category: finalCategory,
        icon: workoutIcon
    };

    (async function () {
        try {
            const user = await getFirebaseUser();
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
                    await updateAchievementsAfterWorkout();
                    await updateProfileStreak();
                    // ★ Триггер пересчёта вызовов
                    if (typeof Challenges !== 'undefined') {
                        Challenges.onWorkoutFinished(user.uid);
                    }
                } else {
                    addPendingWorkout(workoutData);
                    showToast('⚠️ Тренировка сохранена локально, синхронизация позже');
                }
            } else {
                addPendingWorkout(workoutData);
                showToast('⚠️ Тренировка сохранена локально');
            }

            // Сбрасываем переменные
            sessionExercises = [];
            sessionCompleted = new Set();
            sessionSkipped = new Set();
            sessionCompletedSets = {};
            sessionSeconds = 0;
            sessionWorkoutTitle = '';
            sessionCategory = '';
            sessionWorkoutIcon = null;

            if (showPendingLevel()) {
                incrementWorkoutsCount();
                window.navigateTo('workouts');
                return;
            }
            // Переходим в ленту → вкладка «Моя» → открываем модалку поста
            window.navigateTo('feed');
            setTimeout(() => {
                setFeedFilter('my');
                openCreatePostModal({ autoSelectLatest: true });
            }, 500);

            // Счётчик тренировок и PREMIUM
            incrementWorkoutsCount();
            const showPremium = shouldShowPremiumOffer();
            if (showPremium) {
                schedulePremiumOffer(550);
            }
        } catch (error) {
            console.error('❌ Ошибка сохранения тренировки:', error);
            showToast('❌ Ошибка сохранения тренировки');
        }
    })();
}
