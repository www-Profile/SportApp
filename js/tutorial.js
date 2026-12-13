// ===================ТУТОРИАЛ ===================
const TUTORIAL_KEY = 'tutorialCompleted';

function isTutorialCompleted() {
    return localStorage.getItem(TUTORIAL_KEY) === 'true';
}

function setTutorialCompleted() {
    localStorage.setItem(TUTORIAL_KEY, 'true');
}

let currentTutorialStep = 0;
let tutorialActive = false;

let _savedEditPagesState = true;
let _savedEditWorkoutState = true;

function startTutorial() {
    if (isTutorialCompleted()) {
        return;
    }

    if (document.getElementById('tutorialOverlay')) return;

    // ★★★ ВОТ ЭТА СТРОКА — помечаем, что в сессии был туториал ★★★
    sessionStorage.setItem('tutorialRanThisSession', 'true');

    tutorialActive = true;

    _savedEditPagesState = localStorage.getItem(EDIT_PAGES_KEY) !== 'false';
    _savedEditWorkoutState = localStorage.getItem(EDIT_WORKOUT_KEY) !== 'false';

    localStorage.setItem(EDIT_PAGES_KEY, 'true');
    localStorage.setItem(EDIT_WORKOUT_KEY, 'true');
    updateEditPagesUI(true);
    updateEditWorkoutUI(true);

    tutorialActive = true;
    document.addEventListener('click', blockClicksDuringTutorial, true);
    showTutorialStep(0);
}

// ★★★ НОВАЯ ФУНКЦИЯ ДЛЯ КНОПКИ ОБУЧЕНИЯ ★★★
function restartTutorial() {
    // Сбрасываем флаг завершения
    localStorage.removeItem(TUTORIAL_KEY);

    // Сбрасываем в Firestore
    const user = firebase.auth().currentUser;
    if (user) {
        firebase
            .firestore()
            .collection('users')
            .doc(user.uid)
            .update({
                tutorialCompleted: false
            })
            .catch(() => {});
    }

    // Запускаем туториал
    startTutorial();
}

function blockClicksDuringTutorial(e) {
    if (!tutorialActive) return;
    const tooltip = document.querySelector('.tutorial-tooltip');
    if (tooltip && tooltip.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    return false;
}

function createTutorialOverlay(step) {
    const overlay = document.createElement('div');
    overlay.id = 'tutorialOverlay';
    overlay.className = 'tutorial-overlay';
    document.body.appendChild(overlay);
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('modal-overlay-visible');

    // ★★★ УПРАВЛЯЕМ ПУЗЫРЬКОМ НАВИГАЦИИ ★★★
    const nav = document.getElementById('bottomNav');
    if (nav) {
        if (step.id === 1) {
            nav.classList.add('tutorial-hide-bubble'); // ← шаг 1: прячем
        } else {
            nav.classList.remove('tutorial-hide-bubble'); // ← остальные: показываем
        }
    }

    let highlightElements = [];
    if (step.highlight) {
        if (Array.isArray(step.highlight)) {
            const elements = [];
            step.highlight.forEach((sel) => {
                if (sel.startsWith('.')) {
                    document.querySelectorAll(sel).forEach((el) => elements.push(el));
                } else {
                    const el = document.querySelector(sel);
                    if (el) elements.push(el);
                }
            });
            highlightElements = [...new Set(elements)];
        } else {
            const elements = document.querySelectorAll(step.highlight);
            highlightElements = Array.from(elements);
        }

        highlightElements.forEach((el) => {
            el.classList.add('tutorial-highlight');

            // ★★★ ПРОХОДИМ ПО ВСЕМ РОДИТЕЛЯМ И УБИРАЕМ ОБРЕЗАНИЕ ★★★
            let parent = el.parentElement;
            while (parent && parent !== document.body) {
                parent.classList.add('tutorial-parent-visible');
                parent = parent.parentElement;
            }
        });

        setTimeout(() => {
            highlightElements.forEach((el) => {
                el.classList.add('tutorial-highlight-active');
                setTimeout(() => el.classList.add('pulsing'), 100);
            });
        }, 50);
        overlay._highlightElements = highlightElements;
    }

    let dotsHtml = '';
    for (let i = 0; i < tutorialSteps.length; i++) {
        let dotClass = 'tutorial-dot';
        if (i < currentTutorialStep) {
            dotClass += ' tutorial-dot-active';
        } else if (i === currentTutorialStep) {
            dotClass += ' tutorial-dot-active';
        }
        dotsHtml += `<div class="${escapeHtml(dotClass)}"></div>`;
    }
    const isLast = step.isLast || false;
    const buttonText = isLast ? 'Начать тренироваться' : 'Понятно';

    const tooltip = document.createElement('div');
    tooltip.className = 'tutorial-tooltip';
    tooltip.id = 'tutorialTooltip';

    tooltip.style.position = 'fixed';
    tooltip.style.left = '50%';
    tooltip.style.transform = 'translateX(-50%)';
    tooltip.style.zIndex = '10001';
    tooltip.style.maxWidth = '500px';
    tooltip.style.width = '90%';
    tooltip.style.bottom = '30px';
    tooltip.style.top = 'auto';

    tooltip.innerHTML = `
    <div class="tutorial-dots">${dotsHtml}</div>
    <p class="tutorial-text">${step.text}</p>
    <div class="tutorial-buttons">
        <button class="btn btn-primary" onclick="this.disabled=true; nextTutorialStep()">${escapeHtml(buttonText)}</button>
    </div>
`;
    document.body.appendChild(tooltip);

    const autoSteps = [null]; //тут числа
    const isAuto = autoSteps.includes(step.id) && highlightElements.length > 0;

    if (isAuto) {
        const targetEl = highlightElements[0];

        // 1. Проверяем, виден ли уже элемент
        const rectBefore = targetEl.getBoundingClientRect();
        const vh = window.innerHeight;
        const fullyVisible = rectBefore.top >= 0 && rectBefore.bottom <= vh;

        const positionTooltip = () => {
            const tooltipRect = tooltip.getBoundingClientRect();
            const tooltipHeight = tooltipRect.height;
            const rect = targetEl.getBoundingClientRect();

            // Пробуем разместить сверху
            let topPosition = rect.top - tooltipHeight - 30;

            if (topPosition >= 10) {
                // Помещается сверху — ставим над элементом
                tooltip.style.top = topPosition + 'px';
                tooltip.style.bottom = 'auto';
            } else {
                // Не помещается сверху — ставим снизу
                tooltip.style.top = 'auto';
                tooltip.style.bottom = '30px';
            }

            tooltip.classList.add('tutorial-tooltip-active');
        };

        if (fullyVisible) {
            // Элемент виден — считаем сразу
            requestAnimationFrame(() => {
                requestAnimationFrame(positionTooltip);
            });
        } else {
            // Нужна прокрутка — ждём её завершения
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(positionTooltip, 700);
        }
    } else {
        setTimeout(() => {
            tooltip.classList.add('tutorial-tooltip-active');
        }, 200);
    }

    setTimeout(() => overlay.classList.add('tutorial-overlay-active'), 50);
}

function removeTutorialOverlay() {
    // ★★★ ВОЗВРАЩАЕМ ПУЗЫРЁК НАВИГАЦИИ ★★★
    const nav = document.getElementById('bottomNav');
    if (nav) {
        nav.classList.remove('tutorial-hide-bubble');
    }

    const overlay = document.getElementById('tutorialOverlay');
    if (overlay) {
        overlay.classList.remove('tutorial-overlay-active');
        if (overlay._highlightElements) {
            overlay._highlightElements.forEach((el) => {
                el.classList.remove('tutorial-highlight-active', 'pulsing');
                setTimeout(() => el.classList.remove('tutorial-highlight'), 400);
            });
        }
        setTimeout(() => overlay.remove(), 500);
    }
    const tooltip = document.querySelector('.tutorial-tooltip');
    if (tooltip) {
        tooltip.classList.remove('tutorial-tooltip-active');
        setTimeout(() => tooltip.remove(), 400);
    }
}

function showTutorialStep(index) {
    if (!tutorialActive) return;
    if (index >= tutorialSteps.length) {
        finishTutorial();
        return;
    }

    const step = tutorialSteps[index];
    currentTutorialStep = index;

    if (step.page) window.navigateTo(step.page);

    const showOverlay = () => {
        if (tutorialActive && currentTutorialStep === index) createTutorialOverlay(step);
    };

    if (step.action) {
        setTimeout(async () => {
            try {
                await step.action();
            } catch (error) {
                console.error('Ошибка подготовки шага обучения:', error);
            }

            showOverlay();
        }, 600);
    } else {
        setTimeout(showOverlay, 800);
    }
}

function nextTutorialStep() {
    const nextIndex = currentTutorialStep + 1;
    removeTutorialOverlay();
    setTimeout(() => showTutorialStep(nextIndex), 400);
}

async function finishTutorial(early = false) {
    if (!tutorialActive) return;
    tutorialActive = false;
    removeTutorialOverlay();
    setTutorialCompleted(); // ← Сохраняем в localStorage
    const user = firebase.auth().currentUser;
    if (user) updateUserProfile(user.uid, { tutorialCompleted: !early });
    document.removeEventListener('click', blockClicksDuringTutorial, true);

    localStorage.setItem(EDIT_PAGES_KEY, String(_savedEditPagesState));
    localStorage.setItem(EDIT_WORKOUT_KEY, String(_savedEditWorkoutState));
    updateEditPagesUI(_savedEditPagesState);
    updateEditWorkoutUI(_savedEditWorkoutState);

    await FirstRun.finishTutorial(early);
}

// =================== УМНЫЙ ШАГ ДЛЯ ТУТОРИАЛА ===================

function getTasksHighlight() {
    const isDaily = checkAllTasksCompleted();
    return isDaily
        ? ['#daily-tasks-block', '#daily-tasks-block .section-header']
        : ['#tasks-block', '#tasks-block .section-header'];
}

function getTasksText() {
    const isDaily = checkAllTasksCompleted();
    return isDaily
        ? 'Это ваши ежедневные задания.\nВыполняйте их каждый день, чтобы получать дополнительный опыт!\nЗадания обновляются ежедневно.'
        : 'Это ваши первые задания.\nВыполните все 5 заданий, чтобы открыть ежедневные задания!\nЗа каждое задание вы получаете +10 XP.';
}

const tutorialSteps = [
    {
        id: 1,
        page: 'feed',
        highlight: '#feedContainer .feed-post:first-child',
        text: 'Тренировки не обязательно оставлять только для себя. Публикуйте свои результаты в Ленте, делитесь достижениями и следите за успехами других пользователей.',
        action: async () => {
            await setFeedFilter('all');

            const images = Array.from(document.querySelectorAll('#feedContainer .feed-post img'));

            await Promise.all(
                images.map((img) => {
                    if (img.complete) return Promise.resolve();

                    return new Promise((resolve) => {
                        img.addEventListener('load', resolve, { once: true });
                        img.addEventListener('error', resolve, { once: true });
                    });
                })
            );
        }
    },
    {
        id: 2,
        page: 'stats',
        highlight: '.stats-summary#statsSummary .stat-card',
        text: 'Следите за своим прогрессом: изучайте историю тренировок, активность и изменения результатов. В мировой статистике можно сравнить свои достижения с другими пользователями.',
        action: () => {
            switchStatsTab('personal');
        }
    },
    {
        id: 3,
        page: 'workouts',
        highlight: ['#workoutsBlocksContainer .item-card[data-category="Руки"]'],
        text: 'Выбирайте готовую тренировку, подходящий уровень сложности и переходите к упражнениям. При необходимости можно изменить тренировку под себя или создать полностью собственную. Заниматься можно одному или вместе с друзьями.',
        action: () => {
            activeWorkoutsTab = 'ready';
            applyWorkoutsTab('ready');
        }
    },
    {
        id: 4,
        page: 'programs',
        highlight: '#freeProgramsList .program-list-card:first-child',
        text: 'Программы помогают выстроить системные тренировки. Выбирайте готовый план или создавайте свой: определяйте продолжительность, частоту занятий, распределяйте тренировки и дни отдыха.',
        action: () => {
            switchProgramTab('ready');
        }
    },
    {
        id: 5,
        page: 'profile',
        highlight: '.profile-card',
        text: 'Ваш профиль развивается вместе с вами. Получайте XP за активность, повышайте уровень и открывайте достижения. Выполняйте задания, чтобы получать дополнительный опыт.',
        action: () => {
            switchProfileTab('my');
        }
    },
    {
        id: 6,
        page: 'profile',
        highlight: '.section-block[data-block-id="friends-search"]',
        text: 'Добавляйте друзей, следите за их прогрессом и приглашайте их на совместные тренировки. После занятия можно сравнить результаты всех участников.',
        action: () => {
            switchProfileTab('friends');
        }
    },
    {
        id: 7,
        page: 'workouts',
        highlight: null,
        text: 'Желаем отличной тренировки! Если не знаете, с чего начать, начните с выполнения заданий.',
        isLast: true,
        action: () => {
            activeWorkoutsTab = 'ready';
            applyWorkoutsTab('ready');
        }
    }
];
