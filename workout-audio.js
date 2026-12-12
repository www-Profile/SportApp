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

    function stopClock() {
        if (clock) clock.stop();
        clock = null;
    }
    function play(key, second = 0, valid = () => true) {
        if (key === 'clock') stopClock();
        if (key === 'victory') {
            stopClock();
            if (victory) victory.stop();
        }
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
        const nodes = [];
        const buffer = buffers[key];
        if (buffer) {
            const node = context.createBufferSource();
            node.buffer = buffer;
            node.connect(gain);
            const offset = key === 'clock' ? 3 - second : key === 'victory' ? 0.14 : 0;
            const duration = key === 'clock' ? (second ? 0.20 : 1.03) : key === 'message' ? 0.72 : 3.95;
            gain.gain.value = key === 'message' && victory ? 0.18 : 0.5;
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
        const group = {stop: () => { for (const node of nodes) node.stop(); }};
        if (key === 'clock') clock = group;
        if (key === 'victory') victory = group;
        nodes.at(-1).onended = () => {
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
