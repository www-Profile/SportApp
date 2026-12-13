// ─── Карусель: карточки программ ───
// ★ Эмодзи для карточек карусели (отдельно от PNG-иконок списка)
const PROGRAM_EMOJI = {
    abs_30: '🔥',
    cut_60: '💧',
    back_30: '🦾',
    arms_30: '💪'
};

const CAROUSEL_CARDS = PRESET_PROGRAMS.map((p) => ({
    isProgram: true,
    programId: p.id,
    emoji: PROGRAM_EMOJI[p.id] || '🏆',
    image: p.image || null, // ★ ДОБАВИТЬ
    title: p.title,
    desc: p.subtitle,
    action: () => {
        window.navigateTo('programs');
    }
}));
// ─── Инициализация и рендер ───
let _carouselShuffleCache = null;
let _carouselTimer = null;
let _lastCarouselRenderTs = 0;
let _carouselDataHash = '';
const CAROUSEL_COOLDOWN = 1000;

function _carouselHash() {
    return `programs_${hasPremium() ? '1' : '0'}`;
}

function refreshAutoCarousel() {
    const hash = _carouselHash();
    if (hash === _carouselDataHash) return;
    _carouselDataHash = hash;

    if (_carouselTimer) return;
    const elapsed = Date.now() - _lastCarouselRenderTs;
    const delay = Math.max(0, CAROUSEL_COOLDOWN - elapsed);

    _carouselTimer = setTimeout(() => {
        _carouselTimer = null;
        _lastCarouselRenderTs = Date.now();
        _renderCarouselTrack();
    }, delay);
}

function initAutoCarousel() {
    _carouselDataHash = '';
    _carouselShuffleCache = null;
    _renderCarouselTrack();
}

function _renderCarouselTrack() {
    const track = document.getElementById('autoCarouselTrack');
    if (!track) return;

    if (!_carouselShuffleCache) {
        _carouselShuffleCache = shuffleArray([...CAROUSEL_CARDS]);
    }

    const html = _carouselShuffleCache
        .map((card) => {
            const idx = CAROUSEL_CARDS.indexOf(card);

            // ★ Фото с fallback на эмодзи при ошибке загрузки
            const visual = card.image
                ? `<img src="${escapeHtml(card.image)}"
                    class="carousel-card-img"
                    alt=""
                    data-fallback="${escapeHtml(card.emoji)}" onerror="showImageFallback(this, 'carousel-card-emoji')">`
                : `<div class="carousel-card-emoji">${escapeHtml(card.emoji)}</div>`;

            return `
            <div class="carousel-card" data-card-index="${escapeHtml(idx)}">
                ${visual}
                <div class="carousel-card-info">
                    <div class="carousel-card-title">${escapeHtml(card.title)}</div>
                    <div class="carousel-card-desc">${escapeHtml(card.desc)}</div>
                </div>
            </div>`;
        })
        .join('');

    track.style.animation = 'none';
    track.innerHTML = html + html;
    void track.offsetWidth;
    track.style.animation = '';
}

// Обработчик кликов по карусели
document.addEventListener('click', function (e) {
    const card = e.target.closest('#autoCarouselTrack .carousel-card');
    if (!card) return;

    const index = parseInt(card.dataset.cardIndex, 10);
    if (isNaN(index)) return;

    const cardData = CAROUSEL_CARDS[index];
    if (cardData && typeof cardData.action === 'function') {
        cardData.action();
    }
});
