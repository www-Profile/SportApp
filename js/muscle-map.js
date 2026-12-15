// Карта использует тот же справочник, что и подсказки упражнений.
(() => {
    'use strict';
    const root = document.getElementById('muscleMap');
    if (!root) return;

    // Контуры в координатах исходного изображения. Вторую половину каждой
    // симметричной группы строим относительно оси соответствующего ракурса.
    const groups = {
        neck: ['Шея', 'мышцы шеи',
            'M281 158 Q300 192 325 258 Q301 241 282 191Z',
            'M830 150 Q844 173 863 151 L856 193 L829 204Z'],
        traps: ['Верх спины', 'мышцы лопаток|верх трапециевидных мышц|ромбовидные|трапециевидные',
            'M212 240 Q262 211 277 196 L296 245Z',
            'M764 238 Q836 204 854 182 L875 159 L875 369 Q871 392 864 396 L832 339 Q813 251 764 238Z M745 321 L803 267 Q824 293 830 337 Q780 381 745 321Z'],
        shoulders: ['Плечи', 'дельтовидные|плечи|плечевой пояс|средние дельты|передние дельты|задние дельты',
            'M138 351 C121 267 198 224 246 256 Q213 273 196 326 Q174 335 153 371Z',
            'M686 351 C674 275 742 215 802 263 L741 319 Q700 332 686 351Z'],
        chest: ['Грудь', 'грудные|верх грудных мышц',
            'M199 326 Q222 254 310 255 Q330 259 326 296 L326 339 C325 377 252 384 222 359 Q210 347 199 326Z'],
        biceps: ['Бицепсы', 'бицепсы|плечевые мышцы',
            'M198 331 C215 360 200 445 157 470 C129 454 143 378 167 351Z'],
        triceps: ['Трицепсы', 'трицепсы', '',
            'M741 322 Q757 355 753 397 Q746 430 724 453 L711 414 Q696 384 673 417 Q662 353 741 322Z'],
        forearms: ['Предплечья', 'мышцы предплечий|предплечья',
            'M126 433 Q145 482 178 469 C181 530 135 554 113 624 L84 616 Q96 577 92 540 Q92 478 126 433Z',
            'M671 421 Q683 474 725 467 C721 539 669 557 665 625 L634 622 C650 550 626 522 671 421Z'],
        abs: ['Пресс', 'мышцы живота|прямая мышца живота|поперечная мышца живота|глубокие мышцы живота|пресс|мышцы корпуса|передняя поверхность корпуса',
            'M269 376 Q298 376 321 362 Q329 365 327 402 L326 488 L327 544 L285 542 Q270 509 269 376Z'],
        obliques: ['Косые мышцы живота', 'косые мышцы живота',
            'M209 350 Q231 375 263 376 L278 537 L230 526 Q235 447 208 404Z'],
        lats: ['Широчайшие мышцы', 'широчайшие|широчайшие мышцы спины', '',
            'M751 347 Q790 372 831 340 Q849 361 863 397 L823 464 Q764 445 751 347Z'],
        back: ['Разгибатели спины', 'разгибатели спины', '',
            'M828 467 Q854 435 875 383 L875 529 L849 529Z'],
        glutes: ['Ягодицы', 'ягодичные|средние ягодичные', '',
            'M873 632 Q853 673 793 701 Q760 690 746 666 Q762 586 810 564 Q850 575 874 604Z'],
        quads: ['Квадрицепсы', 'квадрицепсы',
            'M187 697 Q218 703 255 718 Q310 820 267 884 Q247 911 225 848 Q212 867 192 843 Q157 783 187 697Z'],
        adductors: ['Внутренняя часть бедра', 'приводящие мышцы бедра',
            'M257 720 L320 740 Q314 777 286 832 Q280 774 257 720Z'],
        hamstrings: ['Задняя часть бедра', 'задняя поверхность бедра', '',
            'M736 705 Q787 724 871 735 Q863 781 843 826 L815 921 L806 810 L750 889 Q718 781 736 705Z'],
        calves: ['Икры', 'икроножные|камбаловидные',
            'M253 940 Q285 1002 233 1082 L234 998Z M189 946 Q162 985 182 1053 L194 995Z',
            'M748 918 Q781 937 807 920 Q831 1027 800 1055 Q780 1060 773 1025 Q755 1052 730 1038 Q704 1001 748 918Z'],
        hips: ['Сгибатели бедра', 'сгибатели бедра',
            'M228 583 Q259 615 293 669 L307 714 Q248 696 216 650Z'],
        pelvis: ['Мышцы таза', 'мышцы таза|мышцы тазового дна|стабилизаторы таза',
            'M256 597 L327 605 L327 685 Q286 674 256 597Z']
    };
    const femalePaths = {
        neck: ['M288 176 Q306 207 321 257 Q300 241 287 203Z',
            'M839 160 Q860 175 870 154 L856 203 L840 209Z'],
        traps: ['M240 241 Q275 226 285 206 L302 249Z',
            'M789 246 Q822 231 839 207 L857 197 L875 159 L875 347 L854 372 Q835 343 831 294 Q826 265 789 246Z M770 319 L812 280 Q831 297 837 339 Q794 363 770 319Z'],
        shoulders: ['M169 355 C149 290 207 235 255 253 Q241 284 219 321 Q187 332 178 358Z',
            'M723 346 C710 283 758 242 807 253 Q831 271 769 317 Q744 322 723 346Z'],
        chest: ['M226 327 Q249 275 270 255 L323 263 L323 382 C254 415 218 376 226 327Z'],
        biceps: ['M220 324 C236 365 204 442 169 458 Q150 427 181 354 Q197 332 220 324Z'],
        triceps: ['', 'M767 320 Q784 348 776 386 Q765 425 749 449 L743 407 Q731 377 711 410 Q705 340 767 320Z'],
        forearms: ['M148 432 Q169 468 193 454 C191 513 149 557 123 616 L98 607 Q112 566 119 498 Q125 464 148 432Z',
            'M707 418 Q717 452 750 453 C741 515 700 556 675 614 L652 607 C677 523 663 487 707 418Z'],
        abs: ['M278 417 Q305 411 324 414 L324 550 L291 546 Q284 508 278 417Z'],
        obliques: ['M241 420 L275 417 L287 546 L231 534 Q263 475 241 420Z'],
        lats: ['', 'M782 354 Q811 369 838 341 L862 381 L828 465 Q793 437 782 354Z'],
        back: ['', 'M829 467 L875 382 L875 530 L848 529Z'],
        glutes: ['', 'M874 636 Q850 667 799 688 Q768 691 746 666 Q763 579 813 563 Q857 578 874 600Z'],
        quads: ['M193 675 Q236 688 268 695 Q316 793 277 853 Q261 877 241 822 Q226 843 210 823 Q180 765 193 675Z'],
        adductors: ['M270 696 L319 701 Q321 747 301 786 Q289 741 270 696Z'],
        hamstrings: ['', 'M745 683 Q798 700 872 703 Q870 742 850 785 L826 888 L818 797 L766 858 Q738 765 745 683Z'],
        calves: ['M265 925 Q282 980 249 1049 L246 984Z M205 919 Q172 970 194 1041 L206 978Z',
            'M766 895 Q784 915 817 900 Q849 985 808 1030 Q794 1030 785 1006 Q773 1025 747 1017 Q719 979 766 895Z'],
        hips: ['M233 581 Q270 609 304 687 Q246 673 221 642Z'],
        pelvis: ['M256 592 L324 599 L324 674 Q281 653 256 592Z']
    };
    const aliases = new Map([
        ['мышцы ног', ['quads', 'hamstrings', 'calves']],
        ['мышцы спины', ['traps', 'lats', 'back']],
        ['спина', ['traps', 'lats', 'back']]
    ]);
    for (const [id, [, names]] of Object.entries(groups)) {
        for (const name of names.split('|')) aliases.set(name, [id]);
    }
    function ids(names) {
        return new Set(names.toLowerCase().split(',').flatMap(name => aliases.get(name.trim()) || []));
    }

    // Используем местные календарные даты, в том числе в недели со сменой часового пояса.
    function startOf(date, unit) {
        const first = unit === 'month' ? 1 : date.getDate() - (date.getDay() + 6) % 7;
        return new Date(date.getFullYear(), date.getMonth(), first);
    }
    function shift(date, unit, step) {
        const y = date.getFullYear(), m = date.getMonth();
        return unit === 'month' ? new Date(y, m + step, 1) : new Date(y, m, date.getDate() + 7 * step);
    }
    function aggregate(workouts, now = new Date()) {
        const periods = {week: new Map(), month: new Map(), all: new Map()};
        function bucket(unit, date) {
            const key = startOf(date, unit).getTime();
            if (!periods[unit].has(key)) periods[unit].set(key, new Map());
            return periods[unit].get(key);
        }
        const cache = new Map();
        for (const workout of workouts) {
            if (!workout.date || !Array.isArray(workout.exercises)) continue;
            const date = workout.date.toMillis?.() ?? new Date(workout.date).getTime();
            if (!Number.isFinite(date) || date > now.getTime()) continue;
            const day = new Date(date);
            const buckets = [periods.all, bucket('week', day), bucket('month', day)];
            for (const ex of workout.exercises) {
                if (ex?.completed !== true || !ex.name) continue;
                const sets = Number(ex.sets ?? 1);
                const reps = parseFloat(ex.reps);
                if (!(sets > 0 && reps > 0 && Number.isFinite(sets * reps))) continue;
                const volume = sets * reps / (isTimeBased(ex.reps) ? 10 : 1);
                if (!cache.has(ex.name)) {
                    const info = window.getExerciseMuscles(ex.name);
                    const weights = new Map();
                    if (info) {
                        for (const id of ids(info.other)) weights.set(id, 0.5);
                        for (const id of ids(info.primary)) weights.set(id, 1);
                    }
                    cache.set(ex.name, weights);
                }
                for (const [id, weight] of cache.get(ex.name)) {
                    for (const bucket of buckets) {
                        bucket.set(id, (bucket.get(id) || 0) + volume * weight);
                    }
                }
            }
        }
        return periods;
    }

    const figure = root.querySelector('.mm-figure');
    const svg = figure.querySelector('svg');
    const image = figure.querySelector('img');
    const nav = root.querySelector('.mm-nav');
    const next = nav.querySelector('[data-step="1"]');
    const title = nav.querySelector('span');
    const chart = root.querySelector('.mm-chart');
    // Две постоянные колонки. Баллы меняются, расположение подписей остаётся прежним.
    const columns = [
        ['neck', 'chest', 'biceps', 'forearms', 'abs', 'obliques', 'quads', 'hips', 'adductors'],
        ['traps', 'lats', 'shoulders', 'triceps', 'back', 'pelvis', 'glutes', 'hamstrings', 'calves']
    ];
    const shortNames = {
        obliques: 'Косые', back: 'Поясница', lats: 'Широчайшие', pelvis: 'Таз',
        quads: 'Квадрицепс', adductors: 'Приводящие', hamstrings: 'Задняя часть бедра'
    };
    const rows = new Map();
    const modal = document.getElementById('muscleMapInfo');
    const close = modal.querySelector('button');
    const output = root.querySelector('.mm-status');
    const loading = root.querySelector('.mm-loading');
    const card = modal.querySelector('.modal-content');
    const calculation = modal.querySelector('template');
    const buttons = root.querySelectorAll('[data-period]');
    const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
    const regions = new Map();
    const shaded = new Map();
    const palette = ['#ffb6c4', '#ff8796', '#ff6571', '#fa404e', '#dd1736'];
    const color = ratio => palette[Math.ceil(ratio * palette.length) - 1];
    const weekLabel = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'short', year:'numeric'});
    const monthLabel = new Intl.DateTimeFormat('ru-RU', {month:'long', year:'numeric'});
    let data, selected, model;
    let scores = new Map();
    const cursor = {week: null, month: null};
    let period = 'all';

    function setModel(gender) {
        if (model === gender && (image.naturalWidth || !image.complete)) return;
        model = gender;
        const female = gender === 'female';
        const width = female ? 1205 : 1206;
        image.width = width;
        image.src = female ? 'images/muscle-map-female.webp' : 'images/muscle-map.webp';
        svg.setAttribute('viewBox', '0 0 ' + width + ' 1305');
        svg.replaceChildren();
        regions.clear();
        shaded.clear();
        for (const [id, [label, , maleFront, maleRear]] of Object.entries(groups)) {
            const [front, rear] = female ? femalePaths[id] : [maleFront, maleRear];
            const region = document.createElementNS(svg.namespaceURI, 'g');
            region.dataset.group = id;
            // На тёмной ткани оставляем видимыми складки и смягчаем края.
            if (['glutes', 'pelvis', 'hips'].includes(id) || (female && id === 'chest')) {
                region.classList.add('mm-shaded');
                const gradient = document.createElementNS(svg.namespaceURI, 'radialGradient');
                gradient.id = 'mm-' + id;
                gradient.setAttribute('r', '62%');
                for (const [offset, opacity] of [[0, .92], [.58, .75], [1, .08]]) {
                    const stop = document.createElementNS(svg.namespaceURI, 'stop');
                    stop.setAttribute('offset', offset);
                    stop.setAttribute('stop-opacity', opacity);
                    gradient.append(stop);
                }
                svg.append(gradient);
                shaded.set(id, gradient);
            }
            const title = document.createElementNS(svg.namespaceURI, 'title');
            title.textContent = label;
            region.append(title);
            for (const [d, axis] of [[front, female ? 325 : 328], [rear, 877]]) {
                if (!d) continue;
                const path = document.createElementNS(svg.namespaceURI, 'path');
                path.setAttribute('d', d);
                const other = path.cloneNode();
                other.setAttribute('transform', 'translate(' + 2 * axis + ' 0) scale(-1 1)');
                region.append(path, other);
            }
            regions.set(id, region);
            svg.append(region);
        }
    }

    function updatePeriod() {
        nav.hidden = period === 'all';
        if (nav.hidden) return data.all;
        const current = startOf(new Date(), period);
        const start = cursor[period] || current;
        cursor[period] = start;
        next.disabled = start >= current;
        if (period === 'week') {
            const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
            title.textContent = weekLabel.formatRange
                ? weekLabel.formatRange(start, end)
                : weekLabel.format(start) + ' – ' + weekLabel.format(end);
        } else {
            const month = monthLabel.format(start);
            title.textContent = month[0].toUpperCase() + month.slice(1);
        }
        return data[period].get(start.getTime()) || new Map();
    }

    columns.forEach((column, side) => column.forEach((id, i) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.dataset.group = id;
        row.className = 'mm-row ' + (side ? 'mm-right' : 'mm-left');
        if (i < 2 || i > 6) row.classList.add('mm-wide');
        row.style.setProperty('--mm-index', i + 1);
        const name = document.createElement('span');
        name.className = 'stat-name';
        name.textContent = shortNames[id] || groups[id][0];
        const points = document.createElement('b');
        points.className = 'stat-count';
        const bar = document.createElement('span');
        bar.className = 'stat-bar';
        bar.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('span');
        fill.className = 'stat-fill';
        bar.append(fill);
        row.append(name, bar, points);
        row.setAttribute('aria-controls', modal.id);
        row.setAttribute('aria-haspopup', 'dialog');
        chart.append(row);
        rows.set(id, row);
    }));

    function examplesFor(id) {
        const examples = [];
        for (const ex of [...MORNING_EXERCISES, ...EXERCISES_CATALOG]) {
            if (examples.includes(ex.name)) continue;
            const muscles = window.getExerciseMuscles(ex.name);
            if (muscles && ids(muscles.primary).has(id)) examples.push(ex.name);
            if (examples.length === 3) break;
        }
        return examples;
    }

    function pointsLabel(value) {
        const unit = Number.isInteger(value) ? declOfNum(value, ['балл', 'балла', 'баллов']) : 'балла';
        return number.format(value) + ' ' + unit;
    }

    function loadSummary(id, value, max) {
        if (!max) return 'За выбранный период на карте пока нет баллов.';
        const leaders = [...scores.keys()].filter(key => scores.get(key) === max);
        if (value === max) return 'За выбранный период эта группа набрала ' + pointsLabel(max)
            + (leaders.length > 1 ? '. Такой же максимум есть и у других групп.' : '. Это самый высокий результат на карте.');
        const percent = value / max * 100;
        const share = percent < 1 ? 'менее 1' : percent > 99 ? 'более 99' : Math.round(percent);
        const comparison = value ? 'Группа «' + groups[id][0] + '» набрала ' + pointsLabel(value)
            + ' — ' + share + ' % от этого значения.' : 'У группы «' + groups[id][0] + '» пока нет баллов.';
        return 'За выбранный период больше всего баллов у группы «' + groups[leaders[0]][0]
            + '» — ' + pointsLabel(max) + '. ' + comparison;
    }

    function loadAdvice(value, max) {
        if (!max) return 'Выберите период с завершёнными тренировками, чтобы сравнить нагрузку на разные группы мышц.';
        if (!value) return 'Если эта группа входит в ваши цели, посмотрите примеры ниже и выберите подходящее упражнение. Ноль означает, что на карте нет записанной нагрузки на эту группу.';
        const ranked = [...scores.values()].sort((a, b) => b - a);
        if (ranked.length === 1) return 'Пока баллы есть только у одной группы. Выберите более длинный период, чтобы увидеть, как распределяется нагрузка.';
        // Сравниваем только записанный объём, без оценки физической формы.
        if (ranked.length >= 3 && ranked[ranked.length - 1] >= max * .8)
            return 'Среди групп с баллами нагрузка распределена довольно равномерно. Если вас устраивает такой баланс, можно сохранить текущий план.';
        if (value === max && max >= ranked[1] * 1.5)
            return 'На эту группу приходится заметно больше нагрузки, чем на остальные. Если вы специально делаете на ней акцент, такой результат ожидаем. Для более равномерной работы уделите внимание другим группам в следующей тренировке.';
        if (value < max * .25)
            return 'На эту группу пришлось мало нагрузки по сравнению с лидером. Если вы хотите её развивать, постепенно добавляйте упражнения для неё в свой план. Выравнивать баллы всех групп не обязательно.';
        if (value >= max * .8)
            return 'Эта группа уже среди самых нагруженных. Если ваша цель — равномерная нагрузка, посмотрите, какие группы получают меньше внимания.';
        return 'Сравните баллы этой группы за две полные недели. Так проще увидеть, растёт ли объём работы над ней, даже если на первом месте каждый раз разные мышцы.';
    }

    function showDetails(id) {
        selected = id;
        const row = rows.get(id);
        const value = scores.get(id) || 0;
        const max = Math.max(0, ...scores.values());
        card.querySelector('.weekly-load-naw-title').textContent = groups[id][0];
        card.querySelector('.stat-count').textContent = number.format(value);
        card.querySelector('.stat-fill').style.width = row.querySelector('.stat-fill').style.width;
        card.querySelector('.mm-description').textContent = loadSummary(id, value, max);
        card.querySelectorAll('details').forEach(el => el.remove());
        const section = window.createMuscleSections(card);
        section('lightbulb', 'Совет').textContent = loadAdvice(value, max);
        const examples = examplesFor(id);
        const examplesList = document.createElement('ol');
        examplesList.className = 'mm-examples program-workout-exercise-list';
        if (examples.length) section('list-check', 'Примеры упражнений').append(examplesList);
        examples.forEach((name, index) => {
            const item = document.createElement('li');
            item.className = 'program-workout-exercise-row';
            const position = document.createElement('span');
            position.className = 'program-workout-exercise-number';
            position.textContent = index + 1;
            const label = document.createElement('span');
            label.className = 'program-workout-exercise-name';
            label.textContent = name;
            item.append(position, label);
            examplesList.append(item);
        });
        section('circle-info', 'Как считается нагрузка?').append(calculation.content.cloneNode(true));
        card.append(close);
        openModal(modal.id);
        card.scrollTop = 0;
        close.focus({preventScroll: true});
    }

    function render() {
        for (const button of buttons) {
            const active = button.dataset.period === period;
            button.classList.toggle('toggle-btn-active', active);
            button.setAttribute('aria-pressed', String(active));
        }
        if (!data || !image.complete) return;
        if (!image.naturalWidth) {
            clear('Не удалось загрузить изображение карты. Откройте статистику ещё раз.');
            return;
        }
        scores = updatePeriod();
        const max = Math.max(0, ...scores.values());
        loading.hidden = true;
        chart.hidden = false;
        for (const [id, row] of rows) {
            const value = scores.get(id) || 0;
            const fill = value ? color(value / max) : 'transparent';
            const gradient = shaded.get(id);
            if (gradient && value) {
                for (const stop of gradient.children) stop.setAttribute('stop-color', fill);
                regions.get(id).setAttribute('fill', 'url(#' + gradient.id + ')');
            } else {
                regions.get(id).setAttribute('fill', fill);
            }
            row.querySelector('.stat-fill').style.width = (value ? value / max * 100 : 0) + '%';
            const points = number.format(value);
            row.lastElementChild.textContent = points;
            row.setAttribute('aria-label', groups[id][0] + ', ' + pointsLabel(value));
        }
        output.hidden = scores.size > 0;
        output.textContent = output.hidden ? '' : 'За этот период нет упражнений с данными о нагрузке.';
    }
    image.addEventListener('load', render);
    image.addEventListener('error', render);
    root.addEventListener('click', event => {
        const button = event.target.closest('[data-period]');
        if (button) {
            period = button.dataset.period;
            render();
            return;
        }
        const arrow = event.target.closest('[data-step]');
        if (arrow && data && period !== 'all') {
            const target = shift(cursor[period], period, Number(arrow.dataset.step));
            if (target <= startOf(new Date(), period)) {
                cursor[period] = target;
                render();
            }
            return;
        }
        const id = event.target.closest('[data-group]')?.dataset.group;
        if (id && data) showDetails(id);
    });
    function dismiss() {
        closeModal(modal.id);
        rows.get(selected)?.focus({preventScroll: true});
        selected = null;
    }
    close.addEventListener('click', dismiss);
    modal.addEventListener('click', e => { if (e.target === modal) dismiss(); });
    modal.addEventListener('keydown', e => {
        if (e.key === 'Escape') dismiss();
        if (e.key === 'Tab') {
            const first = card.querySelector('summary');
            if (e.shiftKey ? e.target === first : e.target === close) {
                e.preventDefault();
                (e.shiftKey ? close : first).focus();
            }
        }
    });
    function clear(message) {
        if (selected) dismiss();
        data = null;
        chart.hidden = nav.hidden = true;
        loading.hidden = Boolean(message);
        output.hidden = !message;
        scores = new Map();
        for (const row of rows.values()) {
            row.querySelector('.stat-fill').style.width = '0%';
            row.lastElementChild.textContent = '';
            row.removeAttribute('aria-label');
        }
        output.textContent = message;
        for (const region of regions.values()) region.setAttribute('fill', 'transparent');
    }
    window.MuscleMap = {
        prepare() {
            period = 'all';
            cursor.week = cursor.month = null;
            clear('');
            render();
        },
        error(message) {
            clear(message || 'Не удалось загрузить историю. Откройте статистику ещё раз.');
        },
        update(workouts, gender) {
            if (!window.getExerciseMuscles) return this.error();
            setModel(gender);
            data = aggregate(workouts);
            render();
        }
    };
})();
