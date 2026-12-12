(() => {
    'use strict';
    const modal = document.getElementById('musclesHintModal');
    const card = modal.querySelector('.modal-content');
    const button = document.getElementById('musclesHintBtn');
    button.setAttribute('aria-label', 'Информация об упражнении');
    const taskButton = button.cloneNode(true);
    taskButton.id = 'taskInfoBtn';
    taskButton.classList.add('compact');
    document.querySelector('#page-task-session .session-bg')?.append(taskButton);
    const style = document.createElement('style');
    style.textContent = `
    #musclesHintModal .ei-photo{position:relative;background:white;border-radius:14px;overflow:hidden;margin-bottom:12px}
    #musclesHintModal img{display:block;width:100%;object-fit:contain;max-height:260px}
    #musclesHintModal .ei-photo img{height:clamp(124px,22vh,180px)}
    #musclesHintModal .ei-count{position:absolute;bottom:9px;right:9px;border:0;border-radius:18px;background:#172031d9;color:white;padding:5px 10px;font:600 12px system-ui}
    #musclesHintModal details{text-align:left;border-bottom:1px solid #8883}
    #musclesHintModal summary{display:flex;align-items:center;gap:10px;padding:13px 0;cursor:pointer;list-style:none;color:var(--dark);font-size:14px;font-weight:600}
    #musclesHintModal summary::-webkit-details-marker{display:none}
    #musclesHintModal summary i:first-child{color:var(--accent);width:20px;text-align:center;font-size:16px}
    #musclesHintModal summary i:last-child{margin-left:auto;opacity:.55;font-size:11px;transition:transform .2s}
    #musclesHintModal details[open] summary i:last-child{transform:rotate(180deg)}
    #musclesHintModal table{width:100%;border-spacing:0;background:#8881;border-radius:12px}
    #musclesHintModal :is(th,td){padding:9px;vertical-align:middle}
    #musclesHintModal th{font-weight:400;width:43%}
    #musclesHintModal td{text-align:right;font-weight:600}
    #musclesHintModal tr+tr>*{border-top:1px solid #8883}
    #musclesHintModal .ei-step {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin: 0 0 10px;
}

#musclesHintModal .ei-step b {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: 8px;
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, transparent);
}
    #musclesHintModal .ei-close{width:100%;margin-top:16px}
    `;
    document.head.append(style);
    const groups = [
        [/планка с касанием|планка с подъемом рук|планка на одной руке/,'Пресс','Плечи, трицепсы','Не разворачивайте таз при смене опоры.','Задержите руку в воздухе на секунду.'],
        [/боковая планка/,'Косые мышцы живота','Плечи, ягодичные','Не опускайте таз и не заваливайтесь вперёд.','Добавьте несколько секунд на каждую сторону.'],
        [/планка/,'Мышцы живота','Плечи, ягодичные','Не прогибайте поясницу и не поднимайте таз слишком высоко.','Добавьте пять секунд, сохраняя прямую линию тела.'],
        [/французский|обратные отжимания|алмазные|узким хватом.*отжим|отжимания с узкой|отжимания узким|жим лежа узким/,'Трицепсы','Плечи','Не разводите локти и не опускайтесь рывком.','Замедлите сгибание локтей.'],
        [/шраги/,'Трапециевидные','Предплечья','Не вращайте плечи под нагрузкой.','Задержитесь в верхней точке на секунду.'],
        [/pike|жим арнольда|^жим .*сидя|^жим .*стоя|толчки|подбородку|махи гантел|разведен|разводка .*сидя|подъем рук/,'Дельтовидные','Трапециевидные','Не раскачивайте корпус и не прогибайте поясницу.','Медленнее возвращайтесь в исходное положение.'],
        [/отжимания|псевдо-планш|^жим|разводка/,'Грудные','Трицепсы, передние дельты','Не разводите локти на уровне плеч. Избегайте рывков и прогиба в пояснице.','Опускайтесь за три секунды и плавно возвращайтесь вверх.'],
        [/сгибани|молотковые|концентрированные/,'Бицепсы','Плечевые мышцы, предплечья','Не раскачивайте корпус и не уводите локти вперёд.','Опускайте вес в течение трёх секунд.'],
        [/становая|румынская|мертвая/,'Задняя поверхность бедра','Ягодичные, разгибатели спины','Не округляйте спину и не уводите вес далеко от ног.','Замедлите наклон, сохраняя контроль над положением спины.'],
        [/подтягив|^тяга|пуловер|выход силой/,'Широчайшие мышцы спины','Мышцы лопаток, руки','Не помогайте себе рывком корпуса.','Плавно возвращайтесь в исходное положение за три секунды.'],
        [/^вис /,'Предплечья','Плечевой пояс','Не раскачивайтесь и не разжимайте хват резко.','Добавьте несколько секунд, пока хват остаётся уверенным.'],
        [/на носки/,'Икроножные','Камбаловидные','Не заваливайте стопы наружу.','Задержитесь на носках на две секунды.'],
        [/ягодич|подъем таза|мостик|отведение ноги|махи ногой назад|махи ногами в сторону/,'Ягодичные','Задняя поверхность бедра','Не компенсируйте движение прогибом поясницы.','Задержитесь на секунду в верхней точке.'],
        [/присед|выпад|пистолетик|степ-ап/,'Квадрицепсы, ягодичные','Задняя поверхность бедра','Не сводите колени внутрь и не переносите весь вес на носки.','Добавьте одно повторение при сохранении техники.'],
        [/кегель/,'Мышцы тазового дна','Глубокие мышцы живота','Не задерживайте дыхание и не сжимайте ягодицы.','Уделите внимание полному расслаблению между сокращениями.'],
        [/берпи|джампинг|звезда|прыж|скакалка|бег|ходьба|шаги|марш|альпинист|горные/,'Мышцы ног','Ягодичные, мышцы корпуса','Не теряйте контроль над стопами и не задерживайте дыхание.','Немного увеличьте время работы, сохраняя ровный темп.'],
        [/лодочка|супермен|пловец|гиперэкстензия|арка-холд|reverse|y-t-w/,'Мышцы спины','Плечевой пояс, ягодичные','Не запрокидывайте голову. Не стремитесь к максимальному прогибу.','Добавьте короткую паузу в рабочей позиции.'],
        [/вакуум/,'Поперечная мышца живота','Мышцы живота','Не поднимайте плечи и не тужьтесь.','Сосредоточьтесь на плавном контроле живота.'],
        [/скручив|твист|russian|велосипед|подъем.*(ног|колен)|ножницы|складка|сотня|книжка|dragon|windshield/,'Мышцы живота','Сгибатели бедра, косые мышцы живота','Не тяните голову руками и не используйте инерцию.','Замедлите возвращение в исходное положение.']
    ];
    const areas = [
        [/стойка на лопатках/,'Мышцы живота','Спина, плечевой пояс'],
        [/наклоны туловища/,'Мышцы корпуса','Разгибатели спины'],
        [/потягиван/,'Мышцы спины','Плечевой пояс'],
        [/шеи|голов/,'Мышцы шеи','Верх трапеций'],
        [/трицепс/,'Трицепсы','Плечевой пояс'],
        [/кист|запяст/,'Предплечья','Мышцы кистей'],
        [/плеч|рук|локт|махи гантел/,'Плечевой пояс','Руки, верх спины'],
        [/бабочка|поперечный|шпагат/,'Приводящие мышцы бедра','Мышцы таза'],
        [/голуб/,'Ягодичные','Сгибатели бедра'],
        [/тазом|бедр|ног|стоп|вперед|плуг|складка/,'Мышцы бедра','Ягодичные'],
        [/наклон.*сторон|боковые|поворот|скручив|корпус/,'Косые мышцы живота','Мышцы спины'],
        [/кобры|верблюда|лука|мост/,'Мышцы живота','Разгибатели спины'],
        [/спин|кошка|ребенка|позвоночник/,'Мышцы спины','Мышцы живота']
    ];
    function describe(ex) {
        const name = normalizedCatalogName(ex.name);
        const warm = /разминка|круговые движения|вращение/.test(name) || ex.category === 'Зарядка';
        const stretch = !warm && (/растяжка|шпагат|^поза |бабочка/.test(name) || ex.category?.startsWith('Растяжка'));
        const cardio = !warm && (ex.category === 'Кардио' || /^(бег|скакалка|марш|ходьба|джампинг|берпи|звезда)/.test(name));
        const match = list => list.find(([re]) => re.test(name));
        const group = match(groups);
        const area = match(areas);
        const muscles = (warm || stretch ? area || group : group || area);
        const level = /от стены|на коленях|упрощенн/.test(name) || warm ? 'Начальный' :
            /пистолетик|на брусьях|dragon|выход силой|на одной руке|с хлопком|шпагат|продвинут|псевдо-планш/.test(name) ? 'Продвинутый' :
            /подтягив|отжимания|гантел|прыж|планка|в висе|на одной ноге|берпи/.test(name) ? 'Средний' : 'Базовый';
        const tools = [];
        if (/гантел|молотков|жим арнольда/.test(name) || ex.equipment === 'dumbbells') tools.push('Гантели');
        if (/турник|в висе|подтягив|перекладин|выход силой/.test(name) || ex.equipment === 'pullup') tools.push('Турник');
        if (/брусь/.test(name)) tools.push('Брусья');
        if (/возвышени|степ-ап/.test(name)) tools.push('Устойчивая опора');
        if (/с весом|с отягощением/.test(name)) tools.push('Дополнительный вес');
        if (/стул/.test(name)) tools.push('Стул');
        if (/скамь/.test(name)) tools.push('Скамья');
        if (/фитбол/.test(name)) tools.push('Фитбол');
        if (ex.equipment === 'mat') tools.push('Коврик');
        const type = warm ? 'Разминка' : stretch ? 'Растяжка' : cardio ? 'Кардио' :
            ex.category === 'Пилатес' ? 'Пилатес' : /планка|^вис|статическ/.test(name) ? 'Статическое' : 'Силовое';
        const breath = /отжимания от стены/.test(name) ? 'Вдох — при приближении к стене. Выдох — при отталкивании.' :
            /вакуум/.test(name) ? 'Спокойно выдохните перед втягиванием живота. Расслабьте живот перед следующим вдохом.' :
            warm || stretch || cardio || isTimeBased(ex.reps) ? 'Дышите ровно, без задержек. Если дыхание сбивается, уменьшите нагрузку.' :
            /присед|выпад|отжиман/.test(name) ? 'Вдыхайте при опускании, выдыхайте при подъёме.' :
            'Выдыхайте во время усилия, вдыхайте при возвращении в исходное положение.';
        const errors = warm ? 'Не начинайте с большой амплитуды и резких движений.' : stretch ? 'Избегайте пружинящих движений. Не растягивайтесь через боль.' : group?.[3] || 'Избегайте рывков и потери равновесия.';
        const harder = /отжимания от стены/.test(name) ? 'Отступите от стены на полшага или замедлите опускание до трёх секунд.' :
            warm ? 'Сначала освойте плавное движение. Постепенно увеличивайте амплитуду в комфортных пределах.' :
            stretch ? 'Удерживайте комфортное положение чуть дольше, без дополнительного давления.' :
            group?.[4] || 'Сохраняйте контроль движения на протяжении всего подхода.';
        return {rows:[['Сложность',level],['Тип упражнения',type],['Основные мышцы',muscles?.[1] || 'Не указаны'],['Также работают',muscles?.[2] || 'Не указано'],['Инвентарь',tools.join(', ') || 'Без инвентаря']],breath,errors,harder};
    }
    function add(parent,tag,cls='',text='') {
        const node = document.createElement(tag);
        node.className = cls;
        node.textContent = text;
        parent.append(node);
        return node;
    }
    let timer, revision = 0;
    function cleanup() {
        clearInterval(timer);
        revision++;
    }
    new MutationObserver(() => {
        if (!modal.classList.contains('modal-overlay-visible')) cleanup();
    }).observe(modal,{attributeFilter:['class']});
    async function gallery(box,ex,set,id) {
        const paths = await exercisePhotos.gallery(ex,isTimeBased(ex.reps),set,true);
        if (!paths.length || revision !== id) return;
        const img = add(box,'img');
        img.alt = ex.name;
        const count = add(box,'button','ei-count');
        count.type = 'button';
        let index = 0;
        function draw() {
            img.src = paths[index];
            count.hidden = paths.length < 2;
            count.textContent = (index+1)+' / '+paths.length;
            count.setAttribute('aria-label','Показать следующую фазу');
        }
        function next() {index = (index+1)%paths.length;draw();}
        img.onerror = () => {
            if (revision !== id) return;
            paths.splice(index,1);
            if (!paths.length) {clearInterval(timer);box.remove();return;}
            index %= paths.length;
            draw();
        };
        count.onclick = () => {clearInterval(timer);next();};
        draw();
        if (paths.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
            timer = setInterval(next,1500);
    }
    function close() {
        cleanup();
        closeModal(modal.id);
    }
    window.openMusclesHintModal = () => {
        const task = document.getElementById('page-task-session').classList.contains('page-active');
        const current = task ? taskSessionData?.exercise || taskSessionData?.task : getExerciseForMusclesHint();
        if (!current?.name) return showToast('Нет выбранного упражнения');
        cleanup();
        const ex = {...findCatalogExercise(current.name), ...current};
        const info = describe(ex);
        card.replaceChildren();
        const title = add(card,'div','modal-title');
        title.id = 'musclesHintCurrentName';
        const label = add(title,'span','',ex.name);
        label.style.whiteSpace = 'normal';
        label.style.overflowWrap = 'anywhere';
        const box = add(card,'div','ei-photo');
        const blocks = [];
        function section(icon,name) {
            const block = add(card,'details');
            blocks.push(block);
            const summary = add(block,'summary');
            add(summary,'i','fa-solid fa-'+icon);
            add(summary,'span','',name);
            add(summary,'i','fa-solid fa-chevron-down');
            block.ontoggle = () => {
                if (!block.open) return;
                for (const other of blocks) if (other !== block) other.open = false;
                requestAnimationFrame(() => {
                    if (block.open && block.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom)
                        card.scrollTop += Math.min(block.getBoundingClientRect().top-card.getBoundingClientRect().top-12,block.getBoundingClientRect().bottom-card.getBoundingClientRect().bottom+12);
                });
            };
            return add(block,'div','modal-text');
        }
        const table = add(section('circle-info','Информация упражнения'),'table');
        for (const [key,value] of info.rows) {
            const tr = add(table,'tr');
            add(tr,'th','',key).scope = 'row';
            add(tr,'td','',value);
        }
        const technique = section('list-check','Техника выполнения');
        const description = normalizedCatalogName(ex.name) === 'отжимания от стены' ?
            'Встаньте лицом к стене на расстоянии вытянутых рук. Поставьте ладони на уровне груди чуть шире плеч. Согните локти, приближая грудь к стене и сохраняя прямую линию тела. Плавно оттолкнитесь ладонями и вернитесь в исходное положение.' :
            getSessionExerciseDescription(ex) || 'Описание пока не добавлено.';
        description.trim().split(/(?<=[.!?])\s+/).forEach((line,i) => {
            const row = add(technique,'p','ei-step');
            add(row,'b','',i+1);
            add(row,'span','',line);
        });
        section('lungs','Правильное дыхание').textContent = info.breath;
        section('triangle-exclamation','Частые ошибки').textContent = info.errors;
        section('arrow-trend-up','Как усложнить упражнение').textContent = info.harder;
        const hint = add(section('palette','Что означают цвета мышц?'),'img');
        hint.src = 'images/muscles-hint.png';
        hint.alt = 'Цвета мышц';
        const done = add(card,'button','btn btn-primary ei-close','Понятно');
        done.onclick = close;
        try {localStorage.setItem('musclesHintSeen','true');} catch {}
        button.classList.add('compact');
        openModal(modal.id);
        card.scrollTop = 0;
        const set = task || isResting ? 0 : sessionCompletedSets[sessionCurrentIndex] || 0;
        gallery(box,ex,set,revision).catch(() => box.remove());
    };
})();
