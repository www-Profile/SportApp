// Loaded after the classic app script. Keep the existing samples, but play
// individual cues from live timer changes, never an entire countdown on a skip.
(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const active = id => byId(id)?.classList.contains('page-active');
    const workout = () => active('page-training-session');
    const task = () => active('page-task-session');
    const clips = {
        clock: soundCountdown, message: soundSms, victory: soundTimerFinish
    };
    // These three original call sites fire before filtering, or before the
    // result is known. Only the displayed events below should produce audio.
    for (const clip of Object.values(clips)) clip.play = async () => {};

    let context, clock, victory, pending;
    const buffers = {};
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    function unlock() {
        if (!AudioEngine) return;
        try {
            if (!context) {
                context = new AudioEngine();
                for (const [key, clip] of Object.entries(clips)) {
                    fetch(clip.src).then(r => {
                        if (!r.ok) throw Error(r.status);
                        return r.arrayBuffer();
                    }).then(bytes => context.decodeAudioData(bytes))
                      .then(buffer => buffers[key] = buffer)
                      .catch(() => console.warn('SportApp: резервный сигнал', key));
                }
                context.onstatechange = flush;
            }
            if (context.state !== 'running') context.resume().then(flush).catch(() => {});
            else flush();
        } catch (error) { console.warn('SportApp audio', error); }
    }
    function flush() {
        if (context?.state !== 'running') {
            stopClock();
            return;
        }
        if (!pending) return;
        const cue = pending;
        pending = null;
        if (cue.valid() && performance.now() < cue.expires) play(cue.key);
    }
    for (const event of ['pointerdown', 'touchend', 'click', 'keydown']) {
        document.addEventListener(event, unlock, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && context) unlock();
    });

    const labels = {master:'Общая громкость', clock:'Обратный отсчёт', message:'Уведомления', victory:'Завершение тренировки'};
    const storageKey = 'sportapp.sound.v1';
    const defaults = {master:80, clock:100, message:70, victory:90};
    const levels = {}, previous = {}, playing = new Set();
    let sample, saved, opener;
    try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
    const panel = byId('soundPanel');
    const quick = byId('sessionSound');
    const controls = [];
    const volume = key => levels.master * levels[key] / 10000;
    function icon(value) {
        return 'fa-solid fa-volume-' + (!value ? 'xmark' : value < 50 ? 'low' : 'high');
    }
    function refresh() {
        for (const {key, input, output, mute} of controls) {
            input.value = levels[key];
            input.style.setProperty('--progress', levels[key] + '%');
            output.textContent = levels[key] + '%';
            mute.firstChild.className = icon(levels[key]);
            mute.setAttribute('aria-label', (levels[key] ? 'Выключить звук — ' : 'Включить звук — ') + labels[key]);
        }
        quick.firstElementChild.className = icon(levels.master);
        byId('soundSummary').textContent = levels.master ? 'Общая громкость · ' + levels.master + '%' : 'Звук выключен';
        for (const group of playing) group.update();
    }
    function save() {
        refresh();
        try { localStorage.setItem(storageKey, JSON.stringify({levels, previous})); } catch {}
    }
    function preview(key) {
        sample?.stop();
        const channel = key === 'master' ? ['message','clock','victory'].find(k => levels[k]) : key;
        if (channel && !clock && !victory) play(channel, 3, () => true, true);
    }
    for (const [key,label] of Object.entries(labels)) {
        const value = saved?.levels?.[key], last = saved?.previous?.[key];
        levels[key] = Number.isInteger(value) && value >= 0 && value <= 100 ? value : defaults[key];
        previous[key] = Number.isInteger(last) && last > 0 && last <= 100 ? last : defaults[key];
        if (!panel) continue;
        const row = document.createElement('div');
        row.className = 'sound-row';
        row.innerHTML = '<button type="button"><i></i></button><label for="sound-'+key+'">'+label+'</label><output></output><input type="range" min="0" max="100" id="sound-'+key+'">';
        byId('soundRows').append(row);
        const [mute,,output,input] = row.children;
        controls.push({key,input,output,mute});
        input.oninput = () => {
            levels[key] = input.valueAsNumber;
            if (levels[key]) previous[key] = levels[key];
            save();
        };
        input.onchange = () => preview(key);
        mute.onclick = () => {
            levels[key] = levels[key] ? 0 : previous[key];
            save();
            if (levels[key]) preview(key);
        };
    }
    if (panel) {
        refresh();
        function show(compact) {
            opener = compact ? quick : byId('profileSound');
            panel.classList.toggle('sound-quick',compact);
            openModal(panel.id);
            controls[0].input.focus({preventScroll:true});
        }
        byId('profileSound').onclick = () => show(false);
        quick.onclick = () => show(true);
        byId('soundReset').onclick = () => {
            sample?.stop();
            for (const key in labels) levels[key] = previous[key] = defaults[key];
            save();
        };
        function dismiss() {
            sample?.stop();
            closeModal(panel.id);
            opener?.focus({preventScroll:true});
        }
        byId('soundDone').onclick = dismiss;
        panel.onclick = e => { if (e.target === panel) dismiss(); };
        panel.onkeydown = e => {
            if (e.key === 'Escape') { e.stopPropagation(); dismiss(); }
            if (e.key === 'Tab') {
                const first = controls[0].mute, last = byId('soundDone');
                if (e.target === (e.shiftKey ? first : last)) {
                    e.preventDefault();
                    (e.shiftKey ? last : first).focus();
                }
            }
        };
    
    }
    function stopClock() {
        if (clock) clock.stop();
        clock = null;
    }
    function play(key, second = 0, valid = () => true, demo = false) {
        sample?.stop();
        if (demo && context?.state !== 'running') return;
        if (!demo) {
            if (key === 'clock') stopClock();
            if (key === 'victory') {
                stopClock();
                if (victory) victory.stop();
            }
        }
        if (!volume(key)) return;
        if (!context || context.state !== 'running') {
            // Do not replay old countdown ticks on the next tap.
            if (key !== 'clock' && (key === 'victory' || pending?.key !== 'victory')) {
                pending = {key, valid, expires: performance.now() + (key === 'victory' ? 10000 : 2500)};
            }
            return;
        }
        const now = context.currentTime;
        const gain = context.createGain();
        gain.connect(context.destination);
        const base = buffers[key] ? (key === 'message' && victory ? 0.18 : 0.5) : 1;
        const update = () => { gain.gain.value = base * volume(key); };
        update();
        const nodes = [];
        const buffer = buffers[key];
        if (buffer) {
            const node = context.createBufferSource();
            node.buffer = buffer;
            node.connect(gain);
            const offset = key === 'clock' ? 3 - second : key === 'victory' ? 0.14 : 0;
            const duration = key === 'clock' ? (second ? 0.20 : 1.03) : key === 'message' ? 0.72 : 3.95;

            node.start(now, offset, duration);
            nodes.push(node);
        } else {
            // Offline or first interaction before the MP3 has decoded.
            const notes = key === 'victory' ? [523, 659, 784, 1047] :
                key === 'message' ? [784, 988] : [second ? 740 : 1100];
            notes.forEach((hz, i) => {
                const osc = context.createOscillator(), envelope = context.createGain();
                const at = now + i * 0.12;
                osc.frequency.value = hz;
                envelope.gain.setValueAtTime(0, at);
                envelope.gain.linearRampToValueAtTime(0.13, at + 0.01);
                envelope.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
                osc.connect(envelope).connect(gain);
                osc.start(at);
                osc.stop(at + 0.19);
                nodes.push(osc);
            });
        }
        const group = {update, stop: () => { for (const node of nodes) node.stop(); }};
        playing.add(group);
        if (demo) sample = group;
        else if (key === 'clock') clock = group;
        else if (key === 'victory') victory = group;
        nodes.at(-1).onended = () => {
            playing.delete(group);
            if (sample === group) sample = null;
            gain.disconnect();
            if (clock === group) clock = null;
            if (victory === group) victory = null;
        };
    }

    let lastTimer, lastSecond;
    function tick(timer, value) {
        if (timer === lastTimer && value === lastSecond) return;
        lastTimer = timer;
        lastSecond = value;
        if (value >= 0 && value <= 3) play('clock', value);
        else if (value > 3) stopClock();
    }
    function cancel() {
        lastTimer = null;
        stopClock();
    }
    function exerciseTick() {
        if (workout() && !isSessionPaused && isExerciseTimerRunning && exerciseTimerInterval != null)
            tick(exerciseTimerInterval, exerciseTimeLeft);
    }
    function taskTick() {
        if (task() && taskSessionData?.isActive && taskSessionData.isSeconds && taskExerciseTimerInterval != null)
            tick(taskExerciseTimerInterval, taskSessionData.remainingSeconds);
    }
    const display = updateExerciseTimerDisplay;
    updateExerciseTimerDisplay = function (...args) { display(...args); exerciseTick(); };
    const start = startExerciseTimer;
    startExerciseTimer = function (...args) {
        start(...args);
        // A resumed countdown already announced the displayed second.
        if (exerciseTimeLeft === exerciseTotalTime) exerciseTick();
    };
    const taskDisplay = updateTaskExerciseTimerDisplay;
    updateTaskExerciseTimerDisplay = function (...args) { taskDisplay(...args); taskTick(); };
    const endRest = finishRest;
    finishRest = function (...args) {
        if (workout() && isResting && restSeconds <= 0) tick(restTimerInterval, 0);
        return endRest(...args);
    };
    function observe(id, options, callback) {
        const node = byId(id);
        if (node) new MutationObserver(() => callback(node)).observe(node, options);
    }
    observe('sessionRestTimer', {childList:true}, () => {
        if (workout() && isResting && restTimerInterval != null && restSeconds > 0)
            tick(restTimerInterval, restSeconds);
    });
    for (const id of ['taskStartStopBtn', 'taskFinishBtn']) {
        observe(id, {childList:true}, () => {
            if (taskExerciseTimerInterval != null) {
                if (taskSessionData?.remainingSeconds === taskSessionData?.target) taskTick();
            }
            else if (taskSessionData?.remainingSeconds > 0) cancel();
        });
    }
    observe('sessionMainBtn', {childList:true}, () => {
        if (!isExerciseTimerRunning && lastSecond > 0 && !isResting) cancel();
    });
    const classes = {attributes:true, attributeFilter:['class']};
    observe('sessionPauseOverlay', classes, () => { if (isSessionPaused) cancel(); });
    observe('sessionRestControls', classes, () => { if (!isResting && lastSecond > 0) cancel(); });
    for (const id of ['page-training-session','page-task-session']) {
        observe(id, classes, () => { if (!workout() && !task()) cancel(); });
    }
    window.addEventListener('pagehide', cancel);

    const finished = new WeakSet();
    function result(page) {
        if (!active(page) || !sessionCompleted.size || finished.has(sessionCompleted)) return;
        finished.add(sessionCompleted);
        play('victory', 0, () => active(page));
    }
    for (const page of ['page-finish', 'page-coop-finish']) observe(page, classes, () => result(page));
    // The repetitions form clears taskSessionData before saving its result.
    let confirmedTask;
    document.addEventListener('click', event => {
        if (event.target.closest?.('#taskResultConfirm')) confirmedTask = taskSessionData?.taskId;
    }, true);
    observe('page-task-session', classes, () => { if (!task()) confirmedTask = null; });
    const complete = completeDailyTaskIfExists;
    completeDailyTaskIfExists = async function (id) {
        const current = task() && (taskSessionData?.taskId === id || confirmedTask === id);
        const ok = await complete(id);
        if (current && ok && task()) play('victory');
        return ok;
    };

    // Both queued friend requests and regular notifications share this card.
    function audible(node) {
        const visible = () => node.isConnected && node.classList.contains('show');
        if (visible()) play('message', 0, visible);
    }
    observe('notificationCard', classes, audible);
    new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
            if (node.id !== 'toast') continue;
            const shown = new MutationObserver(() => {
                if (!node.classList.contains('show')) return;
                shown.disconnect();
                audible(node);
            });
            shown.observe(node, classes);
        }
    }).observe(document.body, {childList:true});
})();
