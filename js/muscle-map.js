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

    function aggregate(workouts, now = new Date()) {
        const periods = {week: new Map(), month: new Map(), all: new Map()};
        function start(days) {
            return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime();
        }
        const week = start(7), month = start(30);
        const cache = new Map();
        for (const workout of workouts) {
            if (!workout.date || !Array.isArray(workout.exercises) || workout.category === 'Зарядка') continue;
            const date = workout.date.toMillis?.() ?? new Date(workout.date).getTime();
            if (!Number.isFinite(date) || date > now.getTime()) continue;
            const buckets = [periods.all];
            if (date >= month) buckets.push(periods.month);
            if (date >= week) buckets.push(periods.week);
            for (const ex of workout.exercises) {
                if (ex?.completed !== true || !ex.name || ex.category === 'Зарядка') continue;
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
    const scale = root.querySelector('.mm-scale');
    const output = root.querySelector('.mm-result');
    const list = root.querySelector('.mm-list');
    const buttons = root.querySelectorAll('[data-period]');
    const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
    const regions = new Map();
    const shaded = new Map();
    const palette = ['#ffb6c4', '#ff8796', '#ff6571', '#fa404e', '#dd1736'];
    const color = ratio => palette[Math.ceil(ratio * palette.length) - 1];
    let account, data, selected;
    let period = 'all';

    for (const [id, [label, , front, rear]] of Object.entries(groups)) {
        const region = document.createElementNS(svg.namespaceURI, 'g');
        region.dataset.group = id;
        // На тёмной ткани оставляем видимыми складки и смягчаем края.
        if (['glutes', 'pelvis', 'hips'].includes(id)) {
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
        for (const [d, axis] of [[front, 328], [rear, 877]]) {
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

    function showSelection() {
        const scores = data[period];
        for (const [id, region] of regions) {
            region.classList.toggle('mm-selected', selected === id);
        }
        for (const row of list.children) {
            row.setAttribute('aria-pressed', String(row.dataset.group === selected));
        }
        if (!scores.size) {
            output.textContent = 'За этот период нет выполненных упражнений с данными о нагрузке.';
            return;
        }
        const id = selected || list.firstElementChild.dataset.group;
        const value = scores.get(id) || 0;
        const caption = document.createElement('span');
        caption.textContent = selected ? 'Выбранная группа' : 'Наибольшая нагрузка';
        const label = document.createElement('strong');
        label.textContent = groups[id][0];
        const score = document.createElement('b');
        const unit = Number.isInteger(value) ? declOfNum(value, ['балл', 'балла', 'баллов']) : 'балла';
        score.textContent = number.format(value) + ' ' + unit;
        output.replaceChildren(caption, label, score);
    }

    function render() {
        for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.period === period));
        if (!data) return;
        const scores = data[period];
        const max = Math.max(0, ...scores.values());
        figure.hidden = scale.hidden = list.parentElement.hidden = false;
        list.replaceChildren();
        const order = Object.keys(groups).sort((a,b) => (scores.get(b) || 0) - (scores.get(a) || 0));
        for (const id of order) {
            const value = scores.get(id) || 0;
            const fill = value ? color(value / max) : 'transparent';
            const gradient = shaded.get(id);
            if (gradient && value) {
                for (const stop of gradient.children) stop.setAttribute('stop-color', fill);
                regions.get(id).setAttribute('fill', 'url(#' + gradient.id + ')');
            } else {
                regions.get(id).setAttribute('fill', fill);
            }
            const row = document.createElement('button');
            row.dataset.group = id;
            row.style.setProperty('--swatch', value ? fill : '#cbd5e1');
            const points = document.createElement('b');
            points.textContent = number.format(value);
            row.append(groups[id][0], points);
            list.append(row);
        }
        showSelection();
    }
    root.addEventListener('click', event => {
        const button = event.target.closest('[data-period]');
        if (button) {
            period = button.dataset.period;
            render();
            return;
        }
        const id = event.target.closest('[data-group]')?.dataset.group;
        if (id && data && data[period].size) {
            selected = id === selected ? null : id;
            showSelection();
        } else if (figure.contains(event.target) && data) {
            selected = null;
            showSelection();
        }
    });
    function clear(message) {
        data = selected = null;
        figure.hidden = scale.hidden = list.parentElement.hidden = true;
        list.parentElement.open = false;
        list.replaceChildren();
        output.textContent = message;
        for (const region of regions.values()) region.setAttribute('fill', 'transparent');
    }
    window.MuscleMap = {
        prepare(uid) {
            if (!uid || account !== uid) {
                account = uid;
                period = 'all';
                clear('Загрузка карты…');
                render();
            }
        },
        error() {
            clear('Не удалось загрузить историю. Откройте статистику ещё раз.');
        },
        update(workouts) {
            if (!window.getExerciseMuscles) return this.error();
            data = aggregate(workouts);
            render();
        }
    };
})();
