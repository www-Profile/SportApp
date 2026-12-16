(() => {
    'use strict';
    const root = document.querySelector('#weeklyPlan'),
        body = root.querySelector('#planBody'),
        modal = document.querySelector('#planModal .modal-content');
    const days = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
    // Local civil days avoid DST shifts when comparing Mondays.
    const serial = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
    const weekday = (n) => (((n + 3) % 7) + 7) % 7;
    let sorter;
    let today = serial(new Date()),
        ref,
        unsubscribe,
        unwatch,
        watchKey,
        history = [],
        loading = false,
        failed = false,
        raw,
        plan;
    const monday = () => today - weekday(today);
    const week = () => ((((monday() - plan.start) / 7) % plan.weeks) + plan.weeks) % plan.weeks;
    const current = () => week() * 7 + weekday(today);
    const empty = () => ({ weeks: 1, start: monday(), days: {}, repeat: true });
    const rows = (i) => plan.days[i]?.items || [];
    function decode(value) {
        if (!value) return empty();
        const p = JSON.parse(value);
        if (![1, 2, 3, 4].includes(p.weeks) || !Number.isInteger(p.start) || weekday(p.start) !== 0 || !p.days)
            throw Error();
        for (const d of Object.values(p.days)) {
            if (!Array.isArray(d.items) || d.items.length > 12 || !d.items.every((x) => typeof x === 'string'))
                throw Error();
        }
        return p;
    }
    function el(p, tag, txt = '', cls = '') {
        const e = document.createElement(tag);
        e.className = cls;
        e.textContent = txt;
        p.append(e);
        return e;
    }
    function button(p, label, fn, cls = 'btn btn-secondary') {
        const e = el(p, 'button', label, cls);
        e.type = 'button';
        e.onclick = fn;
        return e;
    }
    function icon(p, name, label, fn) {
        const b = button(p, '', fn, 'wp-icon');
        b.setAttribute('aria-label', label);
        b.title = label;
        el(b, 'i', '', name === 'trash' ? 'fa-regular fa-trash-can' : 'fa-solid fa-' + name);
        return b;
    }
    function catalog() {
        const map = new Map();
        for (const card of document.querySelectorAll('#workoutsBlocksContainer [data-category]')) {
            const category = card.dataset.category;
            for (const [parentCategory, group] of Object.entries(exercisesData)) {
                const data = group[category];
                if (!data) continue;
                const isPremium = parentCategory === 'Особые' || !!data._premium;
                for (const gtoGender of category === 'ГТО' ? ['Мужской', 'Женский'] : ['']) {
                    const levels = gtoGender ? data[gtoGender] : data;
                    for (const level of Object.keys(levels || {}).filter((x) =>
                        gtoGender ? !x.startsWith('_') : /^\d+ LVL$/.test(x),
                    )) {
                        const title = gtoGender ? ['ГТО', gtoGender, level].join(' · ') : category + ' ' + level;
                        map.set(title, {
                            title,
                            image: card.querySelector('img')?.src,
                            group: isPremium ? 'Premium' : parentCategory,
                            params: { category, parentCategory, level, isPremium, gtoGender },
                        });
                    }
                }
            }
        }
        let personal = [];
        try {
            personal = JSON.parse(localStorage.getItem(accountKey('myCustomWorkouts')) || '[]');
        } catch {}
        for (const w of Array.isArray(personal) ? personal : [])
            if (w._id && w.title)
                map.set('my:' + w._id, {
                    title: w.title,
                    group: 'Личные',
                    params: { id: w._id, category: w.title, isCustom: true },
                });
        return map;
    }
    function watch() {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        start.setDate(start.getDate() - weekday(today));
        const key = ref.id + start.toISOString();
        if (watchKey === key) return;
        unwatch?.();
        watchKey = key;
        history = [];
        failed = false;
        loading = true;
        const uid = ref.id;
        const query = firebase
            .firestore()
            .collection('workouts')
            .where('userId', '==', uid)
            .where('date', '>=', start.toISOString())
            .orderBy('date', 'desc')
            .limit(150);
        unwatch = query.onSnapshot(
            (s) => {
                if (key !== watchKey) return;
                history = s.docs.map((d) => d.data());
                loading = false;
                render();
            },
            () => {
                if (key !== watchKey) return;
                history = Cache.getWorkouts(uid) || [];
                loading = false;
                failed = true;
                render();
            },
        );
    }
    function render() {
        if (!plan) return;
        body.replaceChildren();
        const map = catalog(),
            w = week(),
            now = current(),
            ended = plan.repeat === false && monday() >= plan.start + plan.weeks * 7;

        if (ended) {
            el(body, 'p', 'План завершён', 'modal-text');
            button(body, 'Начать новый цикл', () => settings(true));
            return;
        }
        const first = w * 7;
        if (Array.from({ length: 7 }, (_, i) => rows(first + i).length).some(Boolean)) watch();
        else if (watchKey) {
            unwatch?.();
            watchKey = null;
            history = [];
            loading = failed = false;
        }
        const counts = new Map();
        for (const a of history) {
            const k = serial(new Date(a.date)) + '|' + a.title;
            counts.set(k, (counts.get(k) || 0) + 1);
        }
        const done = new Set();

        for (let i = first; i < first + 7; i++)
            rows(i).forEach((key, j) => {
                const k = monday() + (i % 7) + '|' + map.get(key)?.title;
                if (counts.get(k) > 0) {
                    done.add(i + ':' + j);
                    counts.set(k, counts.get(k) - 1);
                }
            });
        const header = el(body, 'div', '', 'wp-line');
        const summary = el(header, 'div');
        if (plan.compact && plan.weeks > 1) summary.textContent = (w + 1) + '/' + plan.weeks + ' · ';
        el(
            summary,
            'strong',
            rows(now).length
                ? rows(now).length === 1
                    ? 'Сегодня тренировка'
                    : 'Сегодня тренировки'
                : 'Сегодня отдых',
        );
        icon(header, 'gear', 'Настройки плана', () => settings());
        const grid = el(body, 'div', '', 'wp-grid');
        days.forEach((name, i) =>
            el(
                grid,
                'span',
                ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'][i],
                i === weekday(today) ? 'wp-accent' : '',
            ),
        );
        for (let i = 0; i < plan.weeks * 7; i++) {
            if (plan.compact && Math.floor(i / 7) !== w) continue;
            const list = rows(i),
                rest = !!plan.days[i] && !list.length,
                item = map.get(list[0]);
            const b = button(grid, '', () => edit(i), 'wp-day');
            b.setAttribute('aria-haspopup', 'dialog');
            if (i === now) b.setAttribute('aria-current', 'date');
            const complete = list.length && list.every((x, j) => done.has(i + ':' + j));
            const missed = list.length && !complete && !failed && !loading && i >= first && i < now;
            const desc = list.length
                ? list.map((x) => map.get(x)?.title || 'Недоступно').join(', ')
                : rest
                  ? 'Отдых'
                  : 'Добавить тренировку';
            b.title =
                'Неделя ' +
                (1 + Math.floor(i / 7)) +
                ' · ' +
                days[i % 7] +
                ' · ' +
                desc +
                (complete ? ' · Выполнено' : missed ? ' · Пропущено' : '');
            b.setAttribute('aria-label', b.title);
            if (item?.image) {
                const img = el(b, 'img');
                img.src = item.image;
                img.alt = '';
            } else if (rest || list.length)
                el(b, 'i', '', 'fa-solid fa-' + (rest ? 'moon' : item ? 'dumbbell' : 'triangle-exclamation'));
            else el(b, 'span', '+', 'wp-empty');
        }
        const i = now;
        if (!rows(i).length) return;
        const workouts = el(body, 'div', '', 'wp-today-list');
        rows(i).forEach((key, j) => {
            const item = map.get(key),
                completed = done.has(i + ':' + j);
            const b = button(
                workouts,
                '',
                () => (item ? window.navigateTo('workout-detail', { ...item.params }) : edit(i)),
                'wp-workout',
            );
            el(b, 'span', item?.title || 'Замените удалённую тренировку');
            if (completed) el(b, 'span', '✓ Выполнено');
            const action = item ? 'Открыть' : 'Изменить';
            b.setAttribute('aria-label', action + ' «' + (item?.title || 'Удалённая тренировка') + '»' +
                (completed ? ', выполнено' : ''));
            el(b, 'i', '', 'fa-solid ' + (item ? 'fa-chevron-right' : 'fa-pen')).setAttribute('aria-hidden', 'true');
        });
    }
    function hidePlan() {
        closeModal('planModal');
    }
    function dialog(title) {
        sorter?.destroy();
        sorter = null;
        modal.replaceChildren();
        el(modal, 'h2', title, 'modal-title').id = 'planTitle';
        openModal('planModal');
        modal.scrollTop = 0;
    }
    function actions(p, fn, cancel = () => hidePlan()) {
        const group = el(p, 'div', '', 'wp-actions');
        const back = button(group, 'Отмена', cancel);
        const save = button(
            group,
            'Сохранить',
            async () => {
                back.disabled = save.disabled = true;
                try {
                    await fn();
                } catch (err) {
                    showToast(
                        err.message === 'stale'
                            ? 'План изменился во время редактирования. Откройте его заново.'
                            : 'Не удалось сохранить план. Проверьте подключение.',
                    );
                } finally {
                    back.disabled = save.disabled = false;
                }
            },
            'btn btn-primary',
        );
    }
    function acceptPlan(value) {
        const next = decode(value);
        raw = value;
        plan = next;
        root.hidden = false;
        render();
    }

    function writer(day) {
        const target = ref, base = structuredClone(plan);
        const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
        return async (next, clear = false) => {
            if (target !== ref) return;
            const committed = await firebase.firestore().runTransaction(async tx => {
                const snapshot = await tx.get(target);
                const value = snapshot.get('settings.weeklyPlan');
                const latest = decode(value);
                if (target !== ref) throw Error('stale');
                const merged = structuredClone(latest);
                // Only compare fields this edit can overwrite. Never lose edits to other days.
                if (clear) {
                    if (!same(latest, base)) throw Error('stale');
                } else if (Number.isInteger(day)) {
                    if (base.start !== latest.start || base.weeks !== latest.weeks ||
                        (!same(latest.days[day], base.days[day]) && !same(latest.days[day], next.days[day])))
                        throw Error('stale');
                    merged.days[day] = next.days[day];
                } else {
                    for (const key of ['start', 'weeks', 'compact', 'repeat']) {
                        if (next[key] === base[key]) continue;
                        if (latest[key] !== base[key] && latest[key] !== next[key]) throw Error('stale');
                        merged[key] = next[key];
                    }
                }
                const result = JSON.stringify(clear ? next : merged);
                if (value !== result) tx.update(target, { 'settings.weeklyPlan': result });
                return { value, result };
            });
            if (target !== ref) return;
            if (raw === committed.value && raw !== committed.result) acceptPlan(committed.result);
            hidePlan();
        };
    }
    function picker(p, label) {
        const group = el(p, 'label', label, 'wp-field');
        return el(group, 'select');
    }
    function option(p, name, value) {
        const o = el(p, 'option', name);
        o.value = value;
        return o;
    }
    function edit(i) {
        const save = writer(i),
            next = structuredClone(plan),
            map = catalog();
        const list = [...rows(i)];
        dialog(days[i % 7]);
        el(modal, 'div', 'Список тренировок', 'wp-list-title');
        const lines = el(modal, 'div', '', 'wp-list');
        const select = picker(modal, 'Добавить тренировку');
        option(select, 'Выберите тренировку', '');

        const groups = new Map();
        for (const [key, item] of map) {
            if (!groups.has(item.group)) {
                const g = el(select, 'optgroup');
                g.label = item.group;
                groups.set(item.group, g);
            }
            option(groups.get(item.group), item.title, key);
        }
        select.onchange = () => {
            if (!select.value) return;
            if (map.get(select.value)?.params.isPremium && !hasPremium())
                showToast('Для этой тренировки нужен Premium');
            else if (list.length >= 12) showToast('До 12 тренировок в день');
            else {
                list.push(select.value);
                draw();
            }
            select.value = '';
        };
        function move(from, to) {
            if (from === to || to < 0 || to >= list.length) return;
            list.splice(to, 0, list.splice(from, 1)[0]);
            draw();
        }
        function draw() {
            lines.replaceChildren();
            if (!list.length) {
                const row = el(lines, 'div', '', 'wp-entry');
                row.classList.add('wp-rest');
                el(row, 'i', '', 'fa-solid fa-moon').setAttribute('aria-hidden', 'true');
                el(row, 'span', 'День отдыха');
            }
            list.forEach((key, j) => {
                const title = map.get(key)?.title || 'Тренировка удалена';
                const row = el(lines, 'div', '', 'wp-entry');
                const handle = icon(row, 'bars', 'Переместить: ' + title, () => {});
                handle.classList.add('wp-grab');
                handle.disabled = list.length === 1;
                handle.onkeydown = (e) => {
                    if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
                    e.preventDefault();
                    const to = j + (e.key === 'ArrowUp' ? -1 : 1);
                    move(j, to);
                    lines.children[to]?.querySelector('.wp-grab').focus();
                };
                el(row, 'span', title);
                icon(row, 'trash', 'Убрать: ' + title, () => {
                    list.splice(j, 1);
                    draw();
                });
            });
        }
        draw();
        if (typeof Sortable !== 'undefined')
            sorter = new Sortable(lines, {
                handle: '.wp-grab',
                draggable: '.wp-entry',
                animation: 150,
                ghostClass: 'sortable-ghost',
                onEnd: ({ oldIndex, newIndex }) => move(oldIndex, newIndex),
            });
        function commit(items) {
            next.days[i] = { items, rest: items.length === 0 };
            return save(next);
        }
        actions(
            modal,
            () => commit(list),
            async () => {
                // Cancel discards draft workouts, but a newly visited empty day becomes rest.
                if (next.days[i]) return hidePlan();
                modal.inert = true;
                try {
                    await commit([]);
                } catch {
                    hidePlan();
                    showToast('Не удалось отметить день отдыха.');
                } finally {
                    modal.inert = false;
                }
            },
        );
    }
    const overlay = document.getElementById('planModal');
    const confirmLayer = el(document.body, 'div', '', 'modal-overlay');
    confirmLayer.id = 'planClearModal';
    confirmLayer.style.display = 'none';
    confirmLayer.setAttribute('role', 'alertdialog');
    confirmLayer.setAttribute('aria-modal', 'true');
    confirmLayer.setAttribute('aria-labelledby', 'planClearTitle');
    const question = el(confirmLayer, 'div', '', 'modal-content');
    el(question, 'h2', 'Очистить план?', 'modal-title').id = 'planClearTitle';
    el(question, 'p', 'Расписание всех недель будет удалено. История тренировок сохранится.', 'modal-text');
    const confirmActions = el(question, 'div', '', 'wp-actions');
    const erase = button(confirmActions, 'Очистить', null, 'btn btn-danger');
    const dismiss = button(confirmActions, 'Отмена', null);
    function closeQuestion(returnFocus) {
        _rawCloseModal(confirmLayer.id);
        setTimeout(() => {
            overlay.inert = false;
            if (returnFocus) overlay.querySelector('.wp-tools button')?.focus();
        }, 600);
    }
    dismiss.onclick = () => closeQuestion(true);
    function askToClear(save) {
        overlay.inert = true;
        erase.onclick = async () => {
            erase.disabled = dismiss.disabled = true;
            try {
                await save(empty(), true);
                closeQuestion(false);
            } catch {
                showToast('Не удалось очистить план. Откройте настройки заново.');
            } finally {
                erase.disabled = dismiss.disabled = false;
            }
        };
        // The confirmation belongs to the active settings modal, not the next queue slot.
        _rawOpenModal(confirmLayer.id);
        dismiss.focus({ preventScroll: true });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (confirmLayer.classList.contains('modal-overlay-visible')) dismiss.click();
        else if (overlay.classList.contains('modal-overlay-visible') && !overlay.inert && !modal.inert)
            modal.querySelector('.wp-actions button')?.click();
    });
    function settings(restart = false) {
        const save = writer(),
            next = structuredClone(plan);
        dialog('Настройки плана');
        const select = picker(modal, 'Сколько недель в плане?');
        ['1 неделя', '2 недели', '3 недели', '4 недели'].forEach((x, i) => option(select, x, i + 1));
        select.value = String(plan.weeks);
        const tools = el(modal, 'div', '', 'wp-tools');
        icon(tools, 'trash', 'Очистить план', () => askToClear(save));
        const calendar = icon(tools, 'calendar-days', 'Показывать только текущую неделю', () => {
            next.compact = !next.compact;
            updateView();
        });
        const status = el(tools, 'span');
        status.setAttribute('aria-live', 'polite');
        function updateView() {
            const single = select.value === '1';
            calendar.disabled = single;
            calendar.setAttribute('aria-pressed', String(!single && !!next.compact));
            calendar.title = single
                ? 'В плане одна неделя'
                : next.compact
                  ? 'Показать все недели'
                  : 'Показать только текущую неделю';
            status.textContent = single ? 'Одна неделя' : next.compact ? 'Только текущая неделя' : 'Все недели';
        }
        select.onchange = updateView;
        updateView();
        actions(modal, () => {
            const count = Number(select.value);
            if (restart) next.start = monday();
            else if (count !== plan.weeks) next.start = monday() - 7 * Math.min(week(), count - 1);
            next.repeat = true;
            if (count === 1) next.compact = false;
            next.weeks = count;
            return save(next);
        });
    }
    function refresh() {
        if (!plan) return;
        const day = serial(new Date());
        if (day !== today) {
            today = day;
        }
        render();
    }
    function connect(user) {
        unsubscribe?.();
        unwatch?.();
        watchKey = null;
        history = [];
        failed = loading = false;
        root.hidden = true;
        sorter?.destroy();
        sorter = null;
        ref = plan = null;
        body.replaceChildren();
        modal.replaceChildren();
        if (overlay.classList.contains('modal-overlay-visible')) hidePlan();
        overlay.inert = modal.inert = false;
        for (const layer of [confirmLayer, overlay]) {
            layer.classList.remove('modal-overlay-visible', 'modal-overlay-closing');
            layer.style.display = 'none';
        }
        if (!user) return;
        const target = (ref = firebase.firestore().collection('accountOnboarding').doc(user.uid));
        unsubscribe = target.onSnapshot(
            (s) => {
                if (ref !== target || !s.exists) return;
                const value = s.get('settings.weeklyPlan');
                if (plan && raw === value) return;
                try {
                    acceptPlan(value);
                } catch {
                    root.hidden = true;
                    return;
                }
            },
            () => {
                root.hidden = true;
            },
        );
    }
    firebase.auth().onAuthStateChanged(connect);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refresh();
    });
    window.addEventListener('focus', refresh);
    function tick() {
        if (document.hidden || !plan) return;
        const d = new Date();
        if (serial(d) !== today) refresh();
    }
    setInterval(tick, 15000);
    window.addEventListener('weekly-saved', ({ detail }) => {
        if (!plan || !failed || ref.id !== detail.uid || history.some((a) => a.id === detail.workout.id)) return;
        history = [detail.workout, ...history];
        render();
    });
    window.addEventListener('weekly-history', (e) => {
        if (!plan || e.detail.uid !== ref.id || !failed) return;
        history = e.detail.data;
        render();
    });
    new MutationObserver(() => {
        if (plan) render();
    }).observe(document.querySelector('#myWorkoutsList'), { childList: true });
    // Track the actual accordion state, including changes made by saved layouts.
    function syncPlanAccess() {
        const open = root.classList.contains('open');
        body.inert = !open;
        root.querySelector('.section-toggle').setAttribute('aria-expanded', String(open));
    }
    new MutationObserver(syncPlanAccess).observe(root, { attributes: true, attributeFilter: ['class'] });
    syncPlanAccess();
})();
