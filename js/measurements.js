// =================== ПРОГРЕСС ТЕЛА (ЗАМЕРЫ) ===================
let _cachedMeasurements = [];
let _bodyProgressMonthOffset = 0;

const BODY_PARAMS = [
    { key: 'weight', label: 'Вес', unit: 'кг', color: '#DC143C' },
    { key: 'height', label: 'Рост', unit: 'см', color: '#3B82F6' },
    { key: 'chest', label: 'Грудь', unit: 'см', color: '#22C55E' },
    { key: 'waist', label: 'Талия', unit: 'см', color: '#F59E0B' },
    { key: 'hips', label: 'Бёдра', unit: 'см', color: '#8B5CF6' },
    { key: 'arm', label: 'Бицепс', unit: 'см', color: '#EC4899' }
];

const MONTH_NAMES_RU = [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь'
];

let measurementObserver, measurementJob;
function scheduleBodyMeasurements() {
    const chart = document.getElementById('bodyProgressChart');
    if (!chart || !('IntersectionObserver' in window)) return loadBodyMeasurements();
    measurementObserver?.disconnect();
    measurementObserver = new IntersectionObserver(
        (entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            measurementObserver.disconnect();
            measurementObserver = null;
            loadBodyMeasurements();
        },
        { rootMargin: '200px' }
    );
    measurementObserver.observe(chart);
}
async function loadBodyMeasurements() {
    const user = firebase.auth().currentUser;
    if (!user) return;
    const job = (measurementJob = {});
    try {
        const list = [];
        const query = firebase.firestore().collection('measurements').where('userId', '==', user.uid);
        try {
            await scanPages(query.orderBy('date', 'desc'), (doc) => list.push({ ...doc.data(), id: doc.id }), 40);
        } catch (error) {
            if (error.code !== 'failed-precondition') throw error;
            list.length = 0;
            await scanPages(query, (doc) => list.push({ ...doc.data(), id: doc.id }), 40);
            list.sort((a, b) => new Date(b.date) - new Date(a.date));
        }
        if (job !== measurementJob || user.uid !== firebase.auth().currentUser?.uid) return;
        FirstRun.refreshMeasurements(user.uid, list);
        _cachedMeasurements = list;
        renderBodyProgress(list);
        if (document.getElementById('bodyProgressViewModal')?.classList.contains('modal-overlay-visible'))
            renderBodyProgressView();
    } catch (e) {
        console.error('Ошибка загрузки замеров:', e);
    }
}

function changeBodyProgressMonth(delta) {
    _bodyProgressMonthOffset += delta;
    renderBodyProgress(_cachedMeasurements);
}
window.changeBodyProgressMonth = changeBodyProgressMonth;

function renderBodyProgress(list) {
    const chartBox = document.getElementById('bodyProgressChart');
    const titleEl = document.getElementById('bodyProgressMonthTitle');
    if (!chartBox) return;

    // ★ Отображаемый месяц
    const now = new Date();
    now.setDate(1);
    now.setMonth(now.getMonth() + _bodyProgressMonthOffset);
    const year = now.getFullYear();
    const month = now.getMonth();

    if (titleEl) titleEl.textContent = MONTH_NAMES_RU[month] + ' ' + year;

    // ★ Диапазон месяца
    const monthStart = new Date(year, month, 1, 0, 0, 0, 0);
    const monthEnd = new Date(year, month + 1, 0, 23, 59, 59, 999);

    const monthMeasurements = (list || [])
        .filter((m) => {
            const d = new Date(m.date);
            return d >= monthStart && d <= monthEnd;
        })
        .sort((a, b) => new Date(a.date) - new Date(b.date));

    // ★ Активные параметры = те, по которым есть хотя бы одна точка за месяц
    const activeParams = BODY_PARAMS.filter((p) =>
        monthMeasurements.some((m) => typeof m[p.key] === 'number' && m[p.key] > 0)
    );

    if (activeParams.length === 0) {
        chartBox.innerHTML = `
            <div class="body-progress-empty-state">
                <div class="body-progress-empty-icon">📏</div>
                <div class="body-progress-empty-title">Нет замеров за ${escapeHtml(MONTH_NAMES_RU[month].toLowerCase())}</div>
                <div class="body-progress-empty-text">
                    Добавьте первый замер, чтобы увидеть динамику на графике.
                </div>
            </div>
        `;
        return;
    }

    // ★ Рисуем SVG
    chartBox.innerHTML = buildBodyChartSVG(activeParams, monthMeasurements, monthStart, monthEnd);
}

function buildBodyChartSVG(activeParams, monthMeasurements, monthStart, monthEnd) {
    const W = 500;
    const H = 260;
    const PAD = { left: 34, right: 14, top: 30, bottom: 28 };
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;

    const totalMs = monthEnd.getTime() - monthStart.getTime();
    const getX = (date) => PAD.left + ((date.getTime() - monthStart.getTime()) / totalMs) * innerW;

    // Все значения всех параметров — для общей Y-шкалы
    const allValues = [];
    activeParams.forEach((param) => {
        monthMeasurements
            .filter((m) => typeof m[param.key] === 'number' && m[param.key] > 0)
            .forEach((m) => allValues.push(m[param.key]));
    });

    if (allValues.length === 0) return '';

    const minAll = Math.min(...allValues);
    const maxAll = Math.max(...allValues);
    const rangeAll = maxAll - minAll || 1;
    const padV = Math.max(rangeAll * 0.1, 3);
    const yMin = minAll - padV;
    const yMax = maxAll + padV;
    const yRange = yMax - yMin;

    const getY = (val) => PAD.top + ((yMax - val) / yRange) * innerH;

    // ── Y-метки ──
    const ySteps = 6;
    let yLabels = '';
    for (let i = 0; i <= ySteps; i++) {
        const val = yMin + (yRange / ySteps) * i;
        const y = getY(val);
        const r = Math.round(val * 10) / 10;
        yLabels += `<text x="${escapeHtml(PAD.left - 10)}" y="${escapeHtml(y + 3)}" text-anchor="end" font-size="9" fill="#94A3B8">${escapeHtml(Number.isInteger(r) ? r : r.toFixed(1))}</text>`;
    }

    // ── ★ X-метки — только реальные даты замеров ──
    const uniqueDates = [...new Set(monthMeasurements.map((m) => new Date(m.date).getTime()))].sort(
        (a, b) => a - b
    );

    const MAX_LABELS = 6;
    const labelStep = Math.max(1, Math.ceil(uniqueDates.length / MAX_LABELS));

    let xLabels = '';
    uniqueDates.forEach((ts, i) => {
        const isFirst = i === 0;
        const isLast = i === uniqueDates.length - 1;
        if (!isFirst && !isLast && i % labelStep !== 0) return;

        const x = getX(new Date(ts));
        const d = new Date(ts);
        const label = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(-2)}`;

        let anchor = 'middle';
        if (isFirst && uniqueDates.length > 1) anchor = 'start';
        if (isLast && uniqueDates.length > 1) anchor = 'end';

        xLabels += `<text x="${escapeHtml(x)}" y="${escapeHtml(H - 8)}" text-anchor="${escapeHtml(anchor)}" font-size="9" fill="#94A3B8">${escapeHtml(label)}</text>`;
    });

    // ── Линии по параметрам ──
    let lines = '';
    activeParams.forEach((param) => {
        const pts = monthMeasurements
            .filter((m) => typeof m[param.key] === 'number' && m[param.key] > 0)
            .map((m) => ({ date: new Date(m.date), value: m[param.key] }));

        if (pts.length === 0) return;

        const xy = pts.map((p) => ({ x: getX(p.date), y: getY(p.value), v: p.value }));

        if (xy.length >= 2) {
            let path = `M ${xy[0].x},${xy[0].y}`;
            for (let j = 0; j < xy.length - 1; j++) {
                const p0 = xy[j - 1] || xy[j];
                const p1 = xy[j];
                const p2 = xy[j + 1];
                const p3 = xy[j + 2] || p2;
                const cp1x = p1.x + (p2.x - p0.x) / 6;
                const cp1y = p1.y + (p2.y - p0.y) / 6;
                const cp2x = p2.x - (p3.x - p1.x) / 6;
                const cp2y = p2.y - (p3.y - p1.y) / 6;
                path += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
            }
            lines += `<path d="${escapeHtml(path)}" fill="none" stroke="${escapeHtml(param.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.9" />`;
        }

        xy.forEach((p) => {
            lines += `<circle cx="${escapeHtml(p.x)}" cy="${escapeHtml(p.y)}" r="3.5" fill="${escapeHtml(param.color)}" stroke="var(--chart-dot-stroke)" stroke-width="1.5" />`;
        });
    });

    const legendHtml = activeParams
        .map(
            (p) =>
                `<span style="color:${escapeHtml(p.color)};font-weight:700;flex:1;text-align:center;white-space:nowrap;">${escapeHtml(p.label)}</span>`
        )
        .join('');

    return `
        <div class="weekly-load-Chart">
            <div style="position:relative; padding:0.5rem;
                background-image:
                    linear-gradient(rgba(100, 100, 100, 0.1) 1px, transparent 1px),
                    linear-gradient(90deg, rgba(100, 100, 100, 0.1) 1px, transparent 1px);
                background-size: 20px 20px;
                border-radius:12px;">
                <svg viewBox="0 0 ${escapeHtml(W)} ${escapeHtml(H)}" preserveAspectRatio="xMidYMid meet" style="width:100%; height:auto; display:block;">
                    ${yLabels}
                    ${xLabels}
                    ${lines}
                </svg>

<!-- ★ ЛЕГЕНДА ★ -->
<div class="weekly-load-info">
    ${legendHtml}
</div>
            </div>
        </div>
    `;
}

function openAddMeasurementModal() {
    window._editingMeasurementId = null;

    // ★ Меняем заголовок на «Новый замер»
    const titleEl = document.getElementById('measurementModalTitle');
    if (titleEl) titleEl.textContent = 'Новый замер';

    ['measureHeight', 'measureWeight', 'measureChest', 'measureWaist', 'measureHips', 'measureArm'].forEach(
        (id) => {
            const el = document.getElementById(id);
            if (el) {
                el.value = '';
                el.classList.remove('error');
            }
        }
    );
    openModal('addMeasurementModal');
}
window.openAddMeasurementModal = openAddMeasurementModal;

async function saveMeasurement() {
    const user = await getFirebaseUser();
    if (!user) {
        showToast('❌ Не авторизован');
        return;
    }

    const getVal = (id) => {
        const el = document.getElementById(id);
        if (!el) return null;
        const v = el.value.trim();
        return v === '' ? null : parseFloat(v);
    };

    const data = {
        userId: user.uid,
        date: new Date().toISOString(),
        height: getVal('measureHeight'),
        weight: getVal('measureWeight'),
        chest: getVal('measureChest'),
        waist: getVal('measureWaist'),
        hips: getVal('measureHips'),
        arm: getVal('measureArm')
    };

    const hasAny = ['height', 'weight', 'chest', 'waist', 'hips', 'arm'].some((k) => data[k] !== null);
    if (!hasAny) {
        showToast('⚠️ Заполни хотя бы одно поле');
        return;
    }

    const limits = {
        height: [100, 250],
        weight: [20, 500],
        chest: [30, 300],
        waist: [30, 300],
        hips: [30, 300],
        arm: [10, 100]
    };
    for (const key in limits) {
        if (data[key] !== null) {
            const [min, max] = limits[key];
            if (data[key] < min || data[key] > max) {
                showToast(`⚠️ Значение должно быть от ${min} до ${max}`);
                return;
            }
        }
    }

    try {
        if (window._editingMeasurementId) {
            // ★ ОБНОВЛЕНИЕ ★
            await firebase.firestore().collection('measurements').doc(window._editingMeasurementId).update(data);
            window._editingMeasurementId = null;
            showToast('✅ Замер обновлён');
        } else {
            // ★ СОЗДАНИЕ ★
            data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            await firebase.firestore().collection('measurements').add(data);
            showToast('✅ Замер сохранён');
        }

        closeModal('addMeasurementModal');
        await loadBodyMeasurements();

        // Если открыта модалка просмотра — обновляем её
        const viewModal = document.getElementById('bodyProgressViewModal');
        if (viewModal && viewModal.classList.contains('modal-overlay-visible')) {
            renderBodyProgressView();
        }
    } catch (e) {
        console.error('Ошибка сохранения замера:', e);
        showToast('❌ Не удалось сохранить');
    }
}
window.saveMeasurement = saveMeasurement;

function openBodyProgressInfo() {
    const card = document.querySelector('#bodyProgressInfoModal .modal-content');
    card.querySelectorAll('details').forEach(el => el.remove());
    const section = window.createMuscleSections(card);
    section('chart-line', 'Как читать график?').textContent =
        'Каждая линия показывает один параметр за выбранный месяц. Следите за одной линией слева направо. Вес и обхваты измеряются в разных единицах, поэтому пересечение линий само по себе ничего не означает.';
    section('ruler', 'Как делать замеры?').textContent =
        'Каждый раз прикладывайте ленту в одном и том же месте. Держите её горизонтально, без перекручивания и сильного натяжения. Для замера бицепса выбирайте одну и ту же руку и одинаковое положение.';
    section('calendar-days', 'Когда сравнивать результаты?').textContent =
        'Старайтесь делать замеры в одно и то же время и в похожих условиях. Чтобы увидеть тенденцию за несколько недель, нажмите «Посмотреть данные» и выберите нужный параметр.';
    card.append(...card.querySelectorAll('button'));
    openModal('bodyProgressInfoModal');
    card.scrollTop = 0;
}
window.openBodyProgressInfo = openBodyProgressInfo;

// =================== ПРОСМОТР ДАННЫХ: ГРАФИК + ИСТОРИЯ ===================

let _bodyViewSelectedParam = 'weight'; // по умолчанию — вес

/**
 * Заменяем старую scrollToBodyProgress — теперь открывает НОВУЮ модалку
 */
function scrollToBodyProgress() {
    closeModal('bodyProgressInfoModal');
    setTimeout(() => {
        // Сброс на вес при каждом открытии
        if (measurementObserver) {
            measurementObserver.disconnect();
            measurementObserver = null;
            loadBodyMeasurements();
        }
        _bodyViewSelectedParam = 'weight';
        renderBodyProgressView();
        openModal('bodyProgressViewModal');
    }, 250);
}
window.scrollToBodyProgress = scrollToBodyProgress;

/**
 * Полный рендер модалки
 */
function renderBodyProgressView() {
    renderBodyParamButtons();
    renderBodyViewChart();
    renderBodyViewHistory();
}

/**
 * Кнопки параметров
 */
function renderBodyParamButtons() {
    const container = document.getElementById('bodyParamsRow');
    if (!container) return;

    container.innerHTML = BODY_PARAMS.map(
        (p) => `
        <button class="body-param-btn ${escapeHtml(p.key === _bodyViewSelectedParam ? 'active' : '')}"
                data-param="${escapeHtml(p.key)}"
                onclick="selectBodyViewParam(${htmlArgument(p.key)})">
            ${escapeHtml(p.label)}
        </button>
    `
    ).join('');
}

function selectBodyViewParam(key) {
    _bodyViewSelectedParam = key;
    renderBodyParamButtons();
    renderBodyViewChart();
    renderBodyViewHistory();
}
window.selectBodyViewParam = selectBodyViewParam;

/**
 * График — только для выбранного параметра
 */
function renderBodyViewChart() {
    const chartBox = document.getElementById('bodyViewChart');
    if (!chartBox) return;

    const param = BODY_PARAMS.find((p) => p.key === _bodyViewSelectedParam);
    if (!param) return;

    // Берём замеры, где есть это значение
    const withValues = (_cachedMeasurements || []).filter(
        (m) => typeof m[param.key] === 'number' && m[param.key] > 0
    );

    if (withValues.length === 0) {
        chartBox.innerHTML = `
            <div class="body-progress-empty-state" style="min-height:180px;">
                <div class="body-progress-empty-icon">📏</div>
                <div class="body-progress-empty-title">Нет данных по параметру «${escapeHtml(param.label)}»</div>
                <div class="body-progress-empty-text">Добавьте первый замер, чтобы увидеть динамику.</div>
            </div>
        `;
        return;
    }

    chartBox.innerHTML = buildSingleParamChart(param, withValues);
}

/**
 * SVG-график по одному параметру (все даты)
 */
function buildSingleParamChart(param, measurements) {
    const W = 500;
    const H = 220;
    const PAD = { left: 34, right: 14, top: 20, bottom: 28 };
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;

    const sorted = [...measurements].sort((a, b) => new Date(a.date) - new Date(b.date));

    const startMs = new Date(sorted[0].date).getTime();
    const endMs = new Date(sorted[sorted.length - 1].date).getTime();
    const totalMs = Math.max(1, endMs - startMs);

    const getX = (date) => PAD.left + ((new Date(date).getTime() - startMs) / totalMs) * innerW;

    const values = sorted.map((m) => m[param.key]);
    const minV = Math.min(...values);
    const maxV = Math.max(...values);
    const range = maxV - minV || 1;
    const padV = Math.max(range * 0.15, 1);
    const yMin = minV - padV;
    const yMax = maxV + padV;
    const yRange = yMax - yMin;

    const getY = (val) => PAD.top + ((yMax - val) / yRange) * innerH;

    // Y-метки
    let yLabels = '';
    const ySteps = 4;
    for (let i = 0; i <= ySteps; i++) {
        const val = yMin + (yRange / ySteps) * i;
        const y = getY(val);
        const r = Math.round(val * 10) / 10;
        yLabels += `<text x="${escapeHtml(PAD.left - 10)}" y="${escapeHtml(y + 3)}" text-anchor="end" font-size="9" fill="#94A3B8">${escapeHtml(Number.isInteger(r) ? r : r.toFixed(1))}</text>`;
    }

    // X-метки — реальные даты замеров
    let xLabels = '';
    const totalPoints = sorted.length;

    sorted.forEach((m, i) => {
        const isFirst = i === 0;
        const isLast = i === totalPoints - 1;
        const x = getX(m.date);
        const d = new Date(m.date);
        const label = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(-2)}`;

        let anchor = 'middle';
        if (isFirst && totalPoints > 1) anchor = 'start';
        if (isLast && totalPoints > 1) anchor = 'end';

        xLabels += `<text x="${escapeHtml(x)}" y="${escapeHtml(H - 8)}" text-anchor="${escapeHtml(anchor)}" font-size="9" fill="#94A3B8">${escapeHtml(label)}</text>`;
    });

    // Точки + сглаженная линия
    const pts = sorted.map((m) => ({ x: getX(m.date), y: getY(m[param.key]) }));

    let path = '';
    if (pts.length >= 2) {
        path = `M ${pts[0].x},${pts[0].y}`;
        for (let j = 0; j < pts.length - 1; j++) {
            const p0 = pts[j - 1] || pts[j];
            const p1 = pts[j];
            const p2 = pts[j + 1];
            const p3 = pts[j + 2] || p2;
            const cp1x = p1.x + (p2.x - p0.x) / 6;
            const cp1y = p1.y + (p2.y - p0.y) / 6;
            const cp2x = p2.x - (p3.x - p1.x) / 6;
            const cp2y = p2.y - (p3.y - p1.y) / 6;
            path += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
        }
    }

    const pointsHtml = pts
        .map(
            (p) =>
                `<circle cx="${escapeHtml(p.x)}" cy="${escapeHtml(p.y)}" r="4" fill="${escapeHtml(param.color)}" stroke="var(--chart-dot-stroke)" stroke-width="2" />`
        )
        .join('');

    return `
        <div style="position:relative; padding:0.5rem;
            background-image:
                linear-gradient(rgba(100, 100, 100, 0.1) 1px, transparent 1px),
                linear-gradient(90deg, rgba(100, 100, 100, 0.1) 1px, transparent 1px);
            background-size: 20px 20px;
            border-radius:12px;">
            <svg viewBox="0 0 ${escapeHtml(W)} ${escapeHtml(H)}" preserveAspectRatio="xMidYMid meet" style="width:100%; height:auto; display:block;">
                ${yLabels}
                ${xLabels}
                ${path ? `<path d="${escapeHtml(path)}" fill="none" stroke="${escapeHtml(param.color)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ''}
                ${pointsHtml}
            </svg>
        </div>
    `;
}

/**
 * История замеров по выбранному параметру
 */
function renderBodyViewHistory() {
    const container = document.getElementById('bodyViewHistory');
    if (!container) return;

    const param = BODY_PARAMS.find((p) => p.key === _bodyViewSelectedParam);
    if (!param) return;

    stopPages(container);
    const items = (_cachedMeasurements || [])
        .filter((m) => typeof m[param.key] === 'number' && m[param.key] > 0)
        .sort((a, b) => new Date(b.date) - new Date(a.date));

    if (items.length === 0) {
        container.innerHTML = `<div style="text-align:center; color: var(--slate); padding: 1rem; font-size: 0.8rem;">Нет замеров по этому параметру</div>`;
        return;
    }

    localPages(container, items, 15, (m) => {
        const d = new Date(m.date);
        const dateStr = d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

        return `
    <div class="body-history-item">
        <div class="body-history-info">
            <div class="body-history-date">${escapeHtml(dateStr)}</div>
            <div class="body-history-value">${escapeHtml(m[param.key])} ${escapeHtml(param.unit)}</div>
        </div>
                <div class="body-history-actions">
                    <button class="body-history-btn edit" onclick="editMeasurement(${htmlArgument(m.id)})" title="Изменить">
                        <i class="fa-regular fa-pen-to-square"></i>
                    </button>
                    <button class="body-history-btn delete" onclick="deleteMeasurement(${htmlArgument(m.id)})" title="Удалить">
                        <i class="fa-regular fa-trash-can"></i>
                    </button>
                </div>
            </div>
        `;
    });
}

function editMeasurement(id) {
    const m = _cachedMeasurements.find((x) => x.id === id);
    if (!m) {
        showToast('❌ Замер не найден');
        return;
    }

    closeModal('bodyProgressViewModal');

    const fields = {
        measureHeight: 'height',
        measureWeight: 'weight',
        measureChest: 'chest',
        measureWaist: 'waist',
        measureHips: 'hips',
        measureArm: 'arm'
    };

    Object.entries(fields).forEach(([elId, key]) => {
        const el = document.getElementById(elId);
        if (el) {
            el.value = m[key] !== null && m[key] !== undefined ? m[key] : '';
            el.classList.remove('error');
        }
    });

    window._editingMeasurementId = id;

    // ★ Меняем заголовок на «Редактировать замер»
    const titleEl = document.getElementById('measurementModalTitle');
    if (titleEl) titleEl.textContent = 'Редактировать замер';

    setTimeout(() => openModal('addMeasurementModal'), 250);
}
window.editMeasurement = editMeasurement;

function deleteMeasurement(id) {
    const param = BODY_PARAMS.find((p) => p.key === _bodyViewSelectedParam);
    if (!param) return;

    // ★★★ Находим замер, чтобы взять его дату ★★★
    const measurement = _cachedMeasurements.find((m) => m.id === id);
    if (!measurement) {
        showToast('❌ Замер не найден');
        return;
    }

    const d = new Date(measurement.date);
    const dateStr = d.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });

    showConfirmModal(
        `Удалить «${param.label} ${dateStr}»?`,
        `Это действие нельзя отменить.`,
        async function () {
            try {
                const docRef = firebase.firestore().collection('measurements').doc(id);

                const docSnap = await docRef.get();
                if (!docSnap.exists) {
                    showToast('❌ Замер не найден');
                    return;
                }

                const data = docSnap.data();

                // ★★★ Проверяем: остались ли ещё какие-то значения? ★★★
                const allKeys = ['height', 'weight', 'chest', 'waist', 'hips', 'arm'];
                const hasOtherValues = allKeys.some(
                    (k) => k !== param.key && typeof data[k] === 'number' && data[k] > 0
                );

                if (hasOtherValues) {
                    // ★ В документе есть другие параметры — обнуляем только наш ★
                    const update = {};
                    update[param.key] = null;
                    await docRef.update(update);
                    showToast(`🗑️ Параметр «${param.label}» удалён`);
                } else {
                    // ★ В документе больше ничего нет — удаляем целиком ★
                    await docRef.delete();
                    showToast('🗑️ Замер удалён');
                }

                // Обновляем кэш и перерисовываем
                await loadBodyMeasurements();
                renderBodyProgressView();
            } catch (e) {
                console.error('Ошибка удаления замера:', e);
                showToast('❌ Не удалось удалить');
            }
        },
        'Удалить'
    );
}
window.deleteMeasurement = deleteMeasurement;
