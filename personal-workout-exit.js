// Выбор между сохранённой и новой личной тренировкой.
(() => {
    let nextWorkout = null;
    const start = startTrainingSession;
    const prompt = showResumePersonalTrainingPrompt;
    startTrainingSession = function (...args) {
        if (!getStoredPersonalTraining() || personalSessionRestoreInProgress) return start(...args);
        nextWorkout = args;
        showResumePersonalTrainingPrompt();
    };
    showResumePersonalTrainingPrompt = function () {
        if (!nextWorkout) return;
        prompt();
        const title = document.getElementById('resumePersonalTrainingTitle');
        title.textContent = 'Вы не закончили прошлую тренировку ' + title.textContent;
    };
    document.getElementById('resumePersonalTrainingBtn').addEventListener('click', () => {
        nextWorkout = null;
        _pendingProgramDay = null;
    }, true);
    document.getElementById('cancelPersonalTrainingBtn').addEventListener('click', event => {
        event.stopImmediatePropagation();
        closeModal('resumePersonalTrainingModal');
        stopSessionTimer();
        clearStoredPersonalTraining();
        const selected = nextWorkout;
        nextWorkout = null;
        if (selected) start(...selected);
    }, true);
    document.getElementById('exitFinishBtn').addEventListener('click', event => {
        if (currentSessionId && sessionData) return;
        event.stopImmediatePropagation();
        closeModal('sessionExitModal');
        openModal('personalExitChoiceModal');
    }, true);
    document.getElementById('personalExitCancel').onclick = () => closeModal('personalExitChoiceModal');
function leavePersonalWorkout(save) {
    if (save && !savePersonalTrainingSession()) {
        showToast('Не удалось сохранить прогресс');
        return;
    }
    if (!save) clearStoredPersonalTraining();
    personalSessionStartedAt = null;
    stopSessionTimer();
    closeModal('personalExitChoiceModal');
    window.navigateTo('workouts');
    if (save) showToast('Прогресс тренировки сохранён');
}

document.getElementById('personalExitDiscard').onclick = () => leavePersonalWorkout(false);
document.getElementById('personalExitSave').onclick = () => leavePersonalWorkout(true);


})();

// Keep the screen awake only while a workout or daily task is visible.
(() => {
    if (!navigator.wakeLock?.request) return;
    const workout = document.getElementById('page-training-session');
    const task = document.getElementById('page-task-session');
    const pause = document.getElementById('sessionPauseOverlay');
    let lock = null;
    let requesting = false;
    let hidden = false;
    function wanted() {
        return !hidden && document.visibilityState === 'visible' &&
            (task?.classList.contains('page-active') ||
             (workout?.classList.contains('page-active') && !pause?.classList.contains('visible')));
    }

    async function sync() {
        if (!wanted()) {
            const previous = lock;
            lock = null;
            if (previous && !previous.released) await previous.release().catch(() => {});
            return;
        }
        if (requesting || (lock && !lock.released)) return;
        requesting = true;
        try {
            const current = await navigator.wakeLock.request('screen');
            lock = current;
            current.addEventListener('release', () => {
                if (lock === current) lock = null;
            }, { once: true });
            if (!wanted()) void sync();
        } catch {
            // Low power mode or browser policy can deny the request.
        } finally {
            requesting = false;
        }
    }

    const observer = new MutationObserver(sync);
    for (const element of [workout, task, pause]) {
        if (element) observer.observe(element, { attributeFilter: ['class'] });
    }
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', () => { hidden = true; sync(); });
    window.addEventListener('pageshow', () => { hidden = false; sync(); });
    window.addEventListener('focus', sync);
    document.addEventListener('click', sync, { passive: true });
    sync();
})();
