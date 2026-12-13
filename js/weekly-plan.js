(() => {
    'use strict';
    const root = document.querySelector('#weeklyPlan'),
        body = root.querySelector('#planBody'),
        modal = document.querySelector('#planModal .modal-content');
    const days = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
    // Local civil days avoid DST shifts when comparing Mondays.
    const serial = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
    const weekday = (n) => (((n + 3) % 7) + 7) % 7;
    let today = serial(new Date()),
        ref,
        unsubscribe,
        unwatch,
        watchKey,
        history = [],
        loading = false,
        failed = false,
        raw,
        selected,
        plan,
        reminder;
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
        el(b, 'i', '', 'fa-solid fa-' + name);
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
        reminder = null;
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
        let total = 0;
        for (let i = first; i < first + 7; i++)
            rows(i).forEach((key, j) => {
                total++;
                const k = monday() + (i % 7) + '|' + map.get(key)?.title;
                if (counts.get(k) > 0) {
                    done.add(i + ':' + j);
                    counts.set(k, counts.get(k) - 1);
                }
            });
        const time = plan.days[now]?.time;
        if (time && rows(now).some((_, j) => !done.has(now + ':' + j))) reminder = time;
        const bar = el(body, 'div', '', 'wp-line');
        el(bar, 'span', plan.weeks > 1 ? 'Неделя ' + (w + 1) + ' из ' + plan.weeks : 'На этой неделе');
        el(
            bar,
            'span',
            failed
                ? 'Данные из кеша'
                : loading
                  ? 'Загрузка…'
                  : total
                    ? 'Выполнено ' + done.size + ' из ' + total
                    : 'Составьте свой план',
        );
        icon(bar, 'sliders', 'Настройки плана', () => settings());
        if (total) {
            const progress = el(body, 'progress');
            progress.max = total;
            progress.value = done.size;
            progress.setAttribute('aria-label', 'Выполнено за неделю');
        }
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
                rest = plan.days[i]?.rest,
                item = map.get(list[0]);
            const b = button(
                grid,
                '',
                () => {
                    selected = i;
                    render();
                    body.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
                },
                'wp-day',
            );
            b.setAttribute('aria-pressed', String(i === selected));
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
            } else
                el(
                    b,
                    'i',
                    '',
                    'fa-solid fa-' +
                        (rest ? 'moon' : item ? 'dumbbell' : list.length ? 'triangle-exclamation' : 'plus'),
                );
            if (list.length > 1) el(b, 'small', list.length);
            if (complete || missed)
                el(b, 'b', complete ? '✓' : '!', 'wp-mark ' + (complete ? 'wp-ok' : 'wp-miss'));
        }
        const i = selected;
        const header = el(body, 'div', '', 'wp-line wp-heading');
        el(
            header,
            'strong',
            days[i % 7] +
                (i === now ? ' · Сегодня' : plan.weeks > 1 ? ' · Неделя ' + (1 + Math.floor(i / 7)) : ''),
        );
        if (plan.days[i]?.time) el(header, 'span', '⏱ ' + plan.days[i].time);
        icon(header, 'pen', 'Изменить день', () => edit(i));
        if (!rows(i).length) {
            if (plan.days[i]?.rest) el(body, 'p', 'День отдыха', 'modal-text');
            else button(body, 'Добавить тренировку', () => edit(i));
        }
        rows(i).forEach((key, j) => {
            const item = map.get(key),
                completed = done.has(i + ':' + j);
            const b = button(
                body,
                '',
                () => (item ? window.navigateTo('workout-detail', { ...item.params }) : edit(i)),
                'wp-workout',
            );
            el(b, 'span', item?.title || 'Замените удалённую тренировку');
            el(b, 'span', completed ? '✓ Выполнено' : item ? 'Открыть ›' : 'Изменить');
        });
    }
    function dialog(title) {
        modal.replaceChildren();
        el(modal, 'h2', title, 'modal-title').id = 'planTitle';
        openModal('planModal');
        modal.scrollTop = 0;
    }
    function actions(p, fn, label = 'Сохранить') {
        const group = el(p, 'div', '', 'wp-actions');
        button(group, 'Отмена', () => closeModal('planModal'));
        const save = button(
            group,
            label,
            async () => {
                save.disabled = true;
                try {
                    await fn();
                } catch (err) {
                    showToast(
                        err.message === 'stale'
                            ? 'План изменён на другом устройстве. Откройте его заново.'
                            : 'Не удалось сохранить план. Проверьте подключение.',
                    );
                } finally {
                    save.disabled = false;
                }
            },
            'btn btn-primary',
        );
    }
    function writer() {
        const target = ref,
            version = raw;
        return async (next) => {
            if (target !== ref) return;
            await firebase.firestore().runTransaction(async (tx) => {
                const s = await tx.get(target);
                if (s.get('settings.weeklyPlan') !== version) throw Error('stale');
                tx.update(target, { 'settings.weeklyPlan': JSON.stringify(next) });
            });
            closeModal('planModal');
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
        const save = writer(),
            next = structuredClone(plan),
            map = catalog();
        let list = [...rows(i)],
            rest = !!plan.days[i]?.rest;
        dialog(days[i % 7] + (plan.weeks > 1 ? ' · Неделя ' + (1 + Math.floor(i / 7)) : ''));
        const lines = el(modal, 'div');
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
                rest = false;
                draw();
            }
            select.value = '';
        };
        const copy = picker(modal, 'Скопировать расписание');
        option(copy, 'Выберите другой день', '');
        for (let n = 0; n < plan.weeks * 7; n++)
            if (n !== i && (rows(n).length || plan.days[n]?.rest))
                option(copy, (plan.weeks > 1 ? 'Неделя ' + (1 + Math.floor(n / 7)) + ' · ' : '') + days[n % 7], n);
        copy.parentNode.hidden = copy.options.length === 1;
        copy.onchange = () => {
            if (copy.value === '') return;
            const d = next.days[copy.value];
            list = [...d.items];
            rest = !!d.rest;
            clock.value = d.time || '';
            copy.value = '';
            draw();
        };
        const field = el(modal, 'label', 'Напомнить в открытом приложении', 'wp-field');
        const clock = el(field, 'input');
        clock.type = 'time';
        clock.value = next.days[i]?.time || '';
        const toggle = button(modal, '', () => {
            rest = !rest;
            list = [];
            draw();
        });
        function draw() {
            lines.replaceChildren();
            field.hidden = !list.length;
            toggle.textContent = rest ? 'Убрать день отдыха' : 'Назначить день отдыха';
            if (!list.length) el(lines, 'p', rest ? 'День отдыха' : 'Тренировок пока нет', 'modal-text');
            list.forEach((key, j) => {
                const row = el(lines, 'div', '', 'wp-line');
                el(row, 'span', map.get(key)?.title || 'Тренировка удалена');
                if (j)
                    icon(row, 'arrow-up', 'Переместить выше', () => {
                        [list[j - 1], list[j]] = [list[j], list[j - 1]];
                        draw();
                    });
                icon(row, 'trash', 'Убрать тренировку', () => {
                    list.splice(j, 1);
                    draw();
                });
            });
        }
        draw();
        actions(modal, () => {
            next.days[i] = { items: list, rest, time: list.length ? clock.value : '' };
            return save(next);
        });
    }
    function settings(restart = false) {
        const save = writer(),
            next = structuredClone(plan);
        dialog('Настройки плана');
        const select = picker(modal, 'Продолжительность цикла');
        ['1 неделя', '2 недели', '3 недели', '4 недели'].forEach((x, i) => option(select, x, i + 1));
        select.value = String(plan.weeks);
        for (const [key, label] of [
            ['compact', 'Показывать только текущую неделю'],
            ['repeat', 'Повторять цикл'],
            ['restart', 'Считать эту неделю первой'],
        ]) {
            const row = el(modal, 'label', '', 'wp-line');
            const box = el(row, 'input');
            box.type = 'checkbox';
            box.checked = key === 'restart' ? restart : !!next[key];
            box.disabled = key === 'restart' && restart;
            box.onchange = () => (next[key] = box.checked);
            el(row, 'span', label);
        }
        el(
            modal,
            'p',
            'Цикл начинается в понедельник. При сокращении цикла скрытые недели сохранятся.',
            'modal-text',
        );
        button(modal, 'Очистить план', () => {
            dialog('Очистить план?');
            el(modal, 'p', 'Расписание всех недель будет удалено. История тренировок сохранится.', 'modal-text');
            const group = el(modal, 'div', '', 'wp-actions');
            button(
                group,
                'Очистить',
                () => save(empty()).catch(() => showToast('Не удалось очистить план')),
                'btn btn-danger',
            );
            button(group, 'Отмена', () => closeModal('planModal'));
        });
        actions(modal, () => {
            const count = Number(select.value);
            if (restart || next.restart) next.start = monday();
            else if (count !== plan.weeks || (plan.repeat && !next.repeat))
                next.start = monday() - 7 * Math.min(week(), count - 1);
            delete next.restart;
            next.weeks = count;
            return save(next);
        });
    }
    function refresh() {
        if (!plan) return;
        const day = serial(new Date());
        if (day !== today) {
            today = day;
            selected = current();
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
        ref = plan = null;
        body.replaceChildren();
        modal.replaceChildren();
        document.getElementById('planModal').style.display = 'none';
        if (!user) return;
        const target = (ref = firebase.firestore().collection('accountOnboarding').doc(user.uid));
        unsubscribe = target.onSnapshot(
            (s) => {
                if (ref !== target || !s.exists) return;
                const value = s.get('settings.weeklyPlan');
                if (plan && raw === value) return;
                raw = value;
                try {
                    plan = decode(raw);
                } catch {
                    root.hidden = true;
                    return;
                }
                selected = current();
                root.hidden = false;
                render();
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
        if (!reminder || loading || d.toTimeString().slice(0, 5) !== reminder) return;
        const key = accountKey('weeklyReminder', ref.id),
            stamp = today + '-' + reminder;
        if (localStorage.getItem(key) === stamp) return;
        localStorage.setItem(key, stamp);
        showToast('⏰ Пора тренироваться! Откройте план тренировок.', 8000);
    }
    setInterval(tick, 15000);
    window.addEventListener('weekly-saved', ({detail}) => {
        if (!plan || !failed || ref.id !== detail.uid || history.some(a => a.id === detail.workout.id)) return;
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
    root.querySelector('.section-header').addEventListener('click', () =>
        queueMicrotask(() => {
            body.inert = !root.classList.contains('open');
            root.querySelector('.section-toggle').setAttribute('aria-expanded', String(!body.inert));
        }),
    );
})();
