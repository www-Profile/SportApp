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
        neck: ['M283 190 Q301 207 317 259 Q297 246 283 211Z',
            'M836 180 Q851 185 866 176 L849 210 L835 216Z'],
        traps: ['M236 246 Q271 231 281 211 L298 254Z',
            'M782 253 Q815 238 832 214 L850 204 L868 181 L868 354 L847 379 Q828 350 824 301 Q819 272 782 253Z M763 326 L805 287 Q824 304 830 346 Q787 370 763 326Z'],
        shoulders: ['M167 348 C163 288 191 251 249 256 Q237 289 215 326 Q183 334 167 348Z',
            'M719 349 C710 289 751 251 798 260 Q824 278 760 324 Q736 329 719 349Z'],
        chest: ['M222 332 Q245 280 266 260 L319 268 L319 387 C250 420 214 381 222 332Z'],
        biceps: ['M216 329 C232 370 200 447 165 463 Q146 432 177 359 Q193 337 216 329Z'],
        triceps: ['', 'M757 327 Q776 355 767 391 Q754 429 735 454 Q704 442 710 408 Q713 348 757 327Z'],
        forearms: ['M144 437 Q165 473 189 459 C187 518 145 560 119 619 L94 610 Q108 569 115 503 Q121 469 144 437Z',
            'M700 425 Q710 459 743 460 C734 522 693 559 668 617 L645 610 C670 530 656 494 700 425Z'],
        abs: ['M274 422 Q301 416 320 419 L320 553 L287 549 Q280 513 274 422Z'],
        obliques: ['M237 425 L271 422 L283 549 L227 539 Q259 480 237 425Z'],
        lats: ['', 'M775 361 Q804 376 831 348 L855 388 L821 472 Q786 444 775 361Z'],
        back: ['', 'M822 474 L868 389 L868 537 L841 536Z'],
        glutes: ['', 'M867 639 Q843 670 792 691 Q761 694 739 669 Q756 582 806 566 Q850 581 867 603Z'],
        quads: ['M189 678 Q232 691 264 698 Q312 796 273 856 Q257 880 237 825 Q222 846 206 826 Q176 768 189 678Z'],
        adductors: ['M266 699 L315 704 Q317 750 297 789 Q285 744 266 699Z'],
        hamstrings: ['', 'M738 686 Q791 703 865 706 Q863 745 843 788 L819 891 L811 800 L759 861 Q731 768 738 686Z'],
        calves: ['M261 925 Q278 980 245 1049 L242 984Z M201 919 Q168 970 190 1041 L202 978Z',
            'M759 898 Q777 915 810 900 Q842 985 801 1030 Q787 1030 778 1006 Q766 1025 740 1017 Q712 979 759 898Z'],
        hips: ['M229 584 Q266 612 300 690 Q242 676 217 645Z'],
        pelvis: ['M252 595 L320 602 L320 677 Q277 656 252 595Z']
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
        image.height = female ? 1306 : 1305;
        image.src = female ? 'images/muscle-map-female.webp' : 'images/muscle-map.webp';
        svg.setAttribute('viewBox', '0 0 ' + width + (female ? ' 1306' : ' 1305'));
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
            for (const [d, axis] of [[front, female ? 321 : 328], [rear, female ? 870 : 877]]) {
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
