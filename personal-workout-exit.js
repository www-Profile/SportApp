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