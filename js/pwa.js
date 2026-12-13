// =================== PWA: УСТАНОВКА НА ДОМАШНИЙ ЭКРАН ===================
const PWA = {
    deferredPrompt: null,
    STORAGE_KEY: 'pwaBannerState', // 'installed' | 'dismissed_at_<ts>'
    SHOW_DELAY_MS: 3000, // показать баннер через 3 сек
    DISMISS_COOLDOWN_MS: 60 * 60 * 1000, // ★ 1 час — не показывать после закрытия

    isStandalone() {
        return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    },

    isIOS() {
        return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    },

    isSafari() {
        return /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    },

    // ★ Установлено навсегда?
    wasInstalled() {
        return localStorage.getItem(this.STORAGE_KEY) === 'installed';
    },

    // ★ Недавно закрывали баннер (в течение часа)?
    wasDismissedRecently() {
        const state = localStorage.getItem(this.STORAGE_KEY);
        if (!state) return false;
        if (state === 'installed') return true;
        if (state.startsWith('dismissed_at_')) {
            const ts = parseInt(state.replace('dismissed_at_', ''), 10);
            return Date.now() - ts < this.DISMISS_COOLDOWN_MS;
        }
        return false;
    },

    markInstalled() {
        localStorage.setItem(this.STORAGE_KEY, 'installed');
    },

    markDismissed() {
        localStorage.setItem(this.STORAGE_KEY, 'dismissed_at_' + Date.now());
    },

    // ★ Проверяем ВСЕ условия
    canShowBanner() {
        if (FirstRun.blocked) return;
        // 1. Уже установлено — нет
        if (this.isStandalone()) {
            return false;
        }

        // 2. Недавно закрывали (в течение часа) — нет
        if (this.wasDismissedRecently()) {
            return false;
        }

        // 3. Только для авторизованных с подтверждённой почтой
        const user = firebase.auth().currentUser;
        if (!user) return false;
        if (!user.emailVerified) return false;

        // 4. Не во время туториала
        if (typeof tutorialActive !== 'undefined' && tutorialActive) {
            return false;
        }

        // 5. Если туториал БЫЛ в этой сессии — не показываем
        if (sessionStorage.getItem('tutorialRanThisSession') === 'true') {
            return false;
        }

        // 6. Только на главных страницах приложения
        const ALLOWED_PAGES = ['page-workouts', 'page-stats', 'page-profile', 'page-feed'];
        const isInside = ALLOWED_PAGES.some((id) => {
            const el = document.getElementById(id);
            return el && el.classList.contains('page-active');
        });
        if (!isInside) return false;

        // 7. Не во время тренировки
        const FORBIDDEN_PAGES = [
            'page-training-session',
            'page-task-session',
            'page-finish',
            'page-coop-finish',
            'page-coop-waiting',
            'page-training-waiting'
        ];
        const inTraining = FORBIDDEN_PAGES.some((id) => {
            const el = document.getElementById(id);
            return el && el.classList.contains('page-active');
        });
        if (inTraining) return false;

        // 8. Нет открытой модалки
        const openModalEl = document.querySelector('.modal-overlay.modal-overlay-visible');
        if (openModalEl) return false;

        // 9. Нет туториал-оверлея
        if (document.getElementById('tutorialOverlay')) return false;

        return true;
    },

    tryShowBanner() {
        if (!this.canShowBanner()) return;
        this.showBanner();
    },

    showBanner() {
        const banner = document.getElementById('pwaInstallBanner');
        if (!banner) return;
        if (banner.classList.contains('pwa-banner-visible')) return;

        banner.style.display = 'block';
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                banner.classList.add('pwa-banner-visible');
            });
        });
    },

    hideBanner() {
        const banner = document.getElementById('pwaInstallBanner');
        if (!banner) return;
        banner.classList.remove('pwa-banner-visible');
        setTimeout(() => {
            banner.style.display = 'none';
        }, 300);
    },

    async triggerInstall() {
        if (!this.deferredPrompt) return;
        this.deferredPrompt.prompt();
        const { outcome } = await this.deferredPrompt.userChoice;

        if (outcome === 'accepted') {
            this.markInstalled();
            this.hideBanner();
            showToast('✅ Приложение установлено!');
        } else {
            // ★ Отказался — ставим cooldown на час
            this.markDismissed();
            this.hideBanner();
        }
        this.deferredPrompt = null;
    },

    showInstallStep(device) {
        const devices = {
            computer: { title: 'Установка на Windows', guide: 'windows' },
            laptop: { title: 'Установка на Mac', guide: 'mac' },
            iphone: { title: 'Установка на iPhone', guide: 'iphone' },
            android: { title: 'Установка на Android', guide: 'android' }
        };

        const selection = devices[device];
        const title = document.getElementById('pwaInstallTitle');
        const picker = document.getElementById('pwaDevicePicker');
        const guide = document.getElementById('pwaInstallGuide');

        title.textContent = selection?.title ?? 'Выберите устройство';
        picker.hidden = Boolean(selection);
        guide.hidden = !selection;

        guide.querySelectorAll('[data-pwa-guide]').forEach((section) => {
            section.hidden = section.dataset.pwaGuide !== selection?.guide;
        });

        title.focus();
    },

    showInstallOptions() {
        this.markDismissed();
        this.hideBanner();
        openModal('pwaInstallModal');
        this.showInstallStep();
    },

    init() {
        if (this.isStandalone()) {
            this.markInstalled();
            return;
        }

        // Ловим событие установки (Chrome/Edge/Android)
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            this.deferredPrompt = e;
        });

        // Ловим успешную установку
        window.addEventListener('appinstalled', () => {
            this.markInstalled();
            this.hideBanner();
            showToast('✅ SportApp добавлен на главный экран!');
        });

        // Кнопки
        const installBtn = document.getElementById('pwaBannerInstallBtn');
        const laterBtn = document.getElementById('pwaBannerLaterBtn');
        const closeBtn = document.getElementById('pwaBannerCloseBtn');

        if (installBtn) {
            installBtn.addEventListener('click', () => {
                this.showInstallOptions();
            });
        }

        if (laterBtn) {
            laterBtn.addEventListener('click', () => {
                this.markDismissed(); // ★ ставим cooldown
                this.hideBanner();
            });
        }

        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                this.markDismissed(); // ★ ставим cooldown
                this.hideBanner();
            });
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    PWA.init();
});

window.PWA = PWA;
// =================== SERVICE WORKER ===================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker
            .register('sw.js', { scope: './' })
            .then((reg) => {
                // ★★★ Проверяем обновления при возврате на вкладку ★★★
                document.addEventListener('visibilitychange', () => {
                    if (!document.hidden) reg.update();
                });
            })
            .catch((err) => console.warn('SW ошибка:', err));
    });
}
