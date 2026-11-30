// Priorities: first exercises, selected workout, then the remaining catalog.
const exercisePhotos = (() => {
    const ready = new Set();
    const loading = new Map();
    const queues = [new Set(), new Set(), new Set()];
    const photosByName = new Map();
    function addExercise(exercise) {
        if (!exercise?.name || !exercise.images?.length) return;
        const key = exerciseNameKey(exercise.name);
        if (!photosByName.has(key)) photosByName.set(key, []);
        const entries = photosByName.get(key);
        if (!entries.some(images => images.join('|') === exercise.images.join('|'))) {
            entries.push(exercise.images);
        }
    }
    EXERCISES_CATALOG.forEach(addExercise);
    const first = [];
    function visit(value) {
        if (Array.isArray(value)) {
            if (value[0]?.name) first.push(value[0]);
            value.forEach(addExercise);
        } else if (value && typeof value === 'object') {
            Object.values(value).forEach(visit);
        }
    }
    visit(exercisesData);
    for (const program of Object.values(PROGRAM_WORKOUTS)) {
        for (const day of program.weeklyPlan || []) {
            const opening = day?.exercises?.[0];
            if (!opening) continue;
            first.push(opening);
            for (const name of opening.variants || []) first.push({name});
        }
    }

    // Also works on static hosts that serve the Jekyll source without processing it.
    const bundled = [
    "images/exercises/legs/bolgarskie-split-squats-1.webp",
    "images/exercises/legs/bolgarskie-split-squats-2.webp",
    "images/exercises/legs/bolgarskie-split-squats-3.webp",
    "images/exercises/legs/bolgarskie-split-squats-4.webp",
    "images/exercises/legs/bolgarskie-split-squats-dumbbell-1.webp",
    "images/exercises/legs/bolgarskie-split-squats-dumbbell-2.webp",
    "images/exercises/legs/bolgarskie-split-squats-dumbbell-3.webp",
    "images/exercises/legs/bolgarskie-split-squats-dumbbell-4.webp",
    "images/exercises/legs/bolgarskie-split-squats-s-pryzhkom-1.webp",
    "images/exercises/legs/bolgarskie-split-squats-s-pryzhkom-2.webp",
    "images/exercises/legs/bolgarskie-split-squats-s-pryzhkom-3.webp",
    "images/exercises/legs/bolgarskie-split-squats-s-pryzhkom-4.webp",
    "images/exercises/legs/jumps-iz-priseda-1.webp",
    "images/exercises/legs/jumps-iz-priseda-2.webp",
    "images/exercises/legs/jumps-iz-priseda-3.webp",
    "images/exercises/legs/jumps-na-odnoy-noge-1.webp",
    "images/exercises/legs/jumps-na-odnoy-noge-2.webp",
    "images/exercises/legs/jumps-na-odnoy-noge-3.webp",
    "images/exercises/legs/jumps-na-odnoy-noge-4.webp",
    "images/exercises/legs/lunges-dumbbell-1.webp",
    "images/exercises/legs/lunges-dumbbell-2.webp",
    "images/exercises/legs/lunges-dumbbell-3.webp",
    "images/exercises/legs/lunges-dumbbell-4.webp",
    "images/exercises/legs/lunges-dumbbell-shagayushchie-1.webp",
    "images/exercises/legs/lunges-dumbbell-shagayushchie-2.webp",
    "images/exercises/legs/lunges-dumbbell-shagayushchie-3.webp",
    "images/exercises/legs/lunges-dumbbell-shagayushchie-4.webp",
    "images/exercises/legs/lunges-in-place-1.webp",
    "images/exercises/legs/lunges-in-place-2.webp",
    "images/exercises/legs/lunges-in-place-3.webp",
    "images/exercises/legs/lunges-in-place-4.webp",
    "images/exercises/legs/lunges-s-pryzhkom-1.webp",
    "images/exercises/legs/lunges-s-pryzhkom-2.webp",
    "images/exercises/legs/lunges-s-pryzhkom-3.webp",
    "images/exercises/legs/lunges-v-storony-1.webp",
    "images/exercises/legs/lunges-v-storony-2.webp",
    "images/exercises/legs/lunges-v-storony-3.webp",
    "images/exercises/legs/lunges-v-storony-dumbbell-1.webp",
    "images/exercises/legs/lunges-v-storony-dumbbell-2.webp",
    "images/exercises/legs/lunges-v-storony-dumbbell-3.webp",
    "images/exercises/legs/lunges-v-storony-gluboko-1.webp",
    "images/exercises/legs/lunges-v-storony-gluboko-2.webp",
    "images/exercises/legs/lunges-v-storony-gluboko-3.webp",
    "images/exercises/legs/pistoletik-prised-na-odnoy-noge-1.webp",
    "images/exercises/legs/pistoletik-prised-na-odnoy-noge-2.webp",
    "images/exercises/legs/pistoletik-prised-na-odnoy-noge-3.webp",
    "images/exercises/legs/pistoletik-prised-na-odnoy-noge-4.webp",
    "images/exercises/legs/pistoletik-s-oporoy-1.webp",
    "images/exercises/legs/pistoletik-s-oporoy-2.webp",
    "images/exercises/legs/pistoletik-s-oporoy-3.webp",
    "images/exercises/legs/pistoletik-s-oporoy-4.webp",
    "images/exercises/legs/raises-nogoy-nazad-1.webp",
    "images/exercises/legs/raises-nogoy-nazad-2.webp",
    "images/exercises/legs/raises-nogoy-nazad-3.webp",
    "images/exercises/legs/raises-nogoy-nazad-medlenno-amplitudno-1.webp",
    "images/exercises/legs/raises-nogoy-nazad-medlenno-amplitudno-2.webp",
    "images/exercises/legs/raises-nogoy-nazad-medlenno-amplitudno-3.webp",
    "images/exercises/legs/razminka-raises-nogami-1.webp",
    "images/exercises/legs/razminka-raises-nogami-2.webp",
    "images/exercises/legs/razminka-raises-nogami-3.webp",
    "images/exercises/legs/razminka-raises-nogami-4.webp",
    "images/exercises/legs/rumynskaya-tyaga-na-odnoy-noge-dumbbell-1.webp",
    "images/exercises/legs/rumynskaya-tyaga-na-odnoy-noge-dumbbell-2.webp",
    "images/exercises/legs/rumynskaya-tyaga-na-odnoy-noge-dumbbell-3.webp",
    "images/exercises/legs/squats-dumbbell-1.webp",
    "images/exercises/legs/squats-dumbbell-2.webp",
    "images/exercises/legs/squats-dumbbell-3.webp",
    "images/exercises/legs/squats-plie-dumbbell-1.webp",
    "images/exercises/legs/squats-plie-dumbbell-2.webp",
    "images/exercises/legs/squats-u-steny-1.webp",
    "images/exercises/legs/squats-u-steny-2.webp",
    "images/exercises/legs/squats-u-steny-3.webp",
    "images/exercises/legs/yagodichnyy-bridge-1.webp",
    "images/exercises/legs/yagodichnyy-bridge-2.webp",
    "images/exercises/legs/yagodichnyy-bridge-dumbbell-1.webp",
    "images/exercises/legs/yagodichnyy-bridge-dumbbell-2.webp",
    "images/exercises/legs/yagodichnyy-bridge-na-odnoy-noge-1.webp",
    "images/exercises/legs/yagodichnyy-bridge-na-odnoy-noge-2.webp",
    "images/exercises/legs/yagodichnyy-bridge-na-odnoy-noge-3.webp",
    "images/exercises/Back/giperekstenziya-pause-1.png",
    "images/exercises/Back/giperekstenziya-pause-2.png",
    "images/exercises/Back/most-pozvonochnik-1.png",
    "images/exercises/Back/most-pozvonochnik-2.png",
    "images/exercises/Back/pull-ups-wide-grip-s-pauzoy-1.png",
    "images/exercises/Back/pull-ups-wide-grip-s-pauzoy-2.png",
    "images/exercises/Back/supermen-pause-1.png",
    "images/exercises/Back/supermen-pause-10-sek-1.png",
    "images/exercises/Back/supermen-pause-10-sek-2.png",
    "images/exercises/Back/supermen-pause-2.png",
    "images/exercises/Back/y-t-w-raisey-pause-1.png",
    "images/exercises/Back/y-t-w-raisey-pause-2.png",
    "images/exercises/Back/y-t-w-raisey-pause-3.png",
    "images/exercises/FullBody/koshka-korova-pause-1.png",
    "images/exercises/FullBody/koshka-korova-pause-2.png",
    "images/exercises/FullBody/superman-pause-gantel-v-rukah-1.png",
    "images/exercises/FullBody/superman-pause-gantel-v-rukah-2.png",
    "images/exercises/legs/raise-na-noski-dumbbell-1.png",
    "images/exercises/legs/raise-na-noski-dumbbell-2.png",
    "images/exercises/legs/raise-na-noski-odnoy-nogoy-1.png",
    "images/exercises/legs/raise-na-noski-odnoy-nogoy-2.png",
    "images/exercises/legs/raise-na-noski-odnoy-nogoy-dumbbell-1.png",
    "images/exercises/legs/raise-na-noski-odnoy-nogoy-dumbbell-2.png",
    "images/exercises/legs/raise-na-noski-standing-1.png",
    "images/exercises/legs/raise-na-noski-standing-2.png",
    "images/exercises/legs/rumynskaya-tyaga-dumbbell-1.png",
    "images/exercises/legs/rumynskaya-tyaga-dumbbell-2.png",
    "images/exercises/legs/rumynskaya-tyaga-dumbbell-3.png",
    "images/exercises/legs/squats-pause-1.png",
    "images/exercises/legs/squats-pause-2.png",
    "images/exercises/legs/stanovaya-tyaga-dumbbell-1.png",
    "images/exercises/legs/stanovaya-tyaga-dumbbell-2.png",
    "images/exercises/legs/stanovaya-tyaga-dumbbell-3.png",
    "images/exercises/Abs/bends-v-storony-dumbbell-1.png",
    "images/exercises/Abs/bends-v-storony-dumbbell-2.png",
    "images/exercises/Abs/bicycle-lying-1.png",
    "images/exercises/Abs/bicycle-lying-2.png",
    "images/exercises/Abs/crunches-dumbbell-1.png",
    "images/exercises/Abs/crunches-dumbbell-2.png",
    "images/exercises/Abs/crunches-lying-1.png",
    "images/exercises/Abs/crunches-lying-2.png",
    "images/exercises/Abs/crunches-s-vytyanutymi-rukami-1.png",
    "images/exercises/Abs/crunches-s-vytyanutymi-rukami-2.png",
    "images/exercises/Abs/dragon-flag-negativnye-1.png",
    "images/exercises/Abs/dragon-flag-negativnye-2.png",
    "images/exercises/Abs/plank-na-kolenyah-1.png",
    "images/exercises/Abs/plank-na-kolenyah-2.png",
    "images/exercises/Abs/plank-na-loktyah-1.png",
    "images/exercises/Abs/plank-na-loktyah-2.png",
    "images/exercises/Abs/plank-s-raiseom-nog-1.png",
    "images/exercises/Abs/plank-s-raiseom-nog-2.png",
    "images/exercises/Abs/raise-kolen-v-vise-1.png",
    "images/exercises/Abs/raise-kolen-v-vise-2.png",
    "images/exercises/Abs/raise-nog-dumbbell-mezhdu-stop-1.png",
    "images/exercises/Abs/raise-nog-dumbbell-mezhdu-stop-2.png",
    "images/exercises/Abs/raise-nog-dumbbell-mezhdu-stop-pod-45-1.png",
    "images/exercises/Abs/raise-nog-dumbbell-mezhdu-stop-pod-45-2.png",
    "images/exercises/Abs/raise-nog-v-vise-1.png",
    "images/exercises/Abs/raise-nog-v-vise-2.png",
    "images/exercises/Abs/raise-nog-v-vise-s-otyagoshcheniem-1.png",
    "images/exercises/Abs/raise-nog-v-vise-s-otyagoshcheniem-2.png",
    "images/exercises/Abs/raise-pryamyh-nog-lying-1.png",
    "images/exercises/Abs/raise-pryamyh-nog-lying-2.png",
    "images/exercises/Abs/raise-pryamyh-nog-pod-45-1.png",
    "images/exercises/Abs/raise-pryamyh-nog-pod-45-2.png",
    "images/exercises/Abs/raise-pryamyh-nog-v-vise-1.png",
    "images/exercises/Abs/raise-pryamyh-nog-v-vise-2.png",
    "images/exercises/Abs/raise-taza-lying-1.png",
    "images/exercises/Abs/raise-taza-lying-2.png",
    "images/exercises/Abs/raise-taza-s-oporoy-na-ruki-1.png",
    "images/exercises/Abs/raise-taza-s-oporoy-na-ruki-2.png",
    "images/exercises/Abs/razminka-bends-tulovishcha-1.png",
    "images/exercises/Abs/razminka-bends-tulovishcha-2.png",
    "images/exercises/Abs/razminka-krugovye-dvizheniya-tazom-1.png",
    "images/exercises/Abs/razminka-krugovye-dvizheniya-tazom-2.png",
    "images/exercises/Abs/reverse-crunches-1.png",
    "images/exercises/Abs/reverse-crunches-2.png",
    "images/exercises/Abs/reverse-crunches-dumbbell-1.png",
    "images/exercises/Abs/reverse-crunches-dumbbell-2.png",
    "images/exercises/Abs/russian-twist-dumbbell-1.png",
    "images/exercises/Abs/russian-twist-dumbbell-2.png",
    "images/exercises/Abs/russian-twist-s-raiseom-nog-1.png",
    "images/exercises/Abs/russian-twist-s-raiseom-nog-2.png",
    "images/exercises/Abs/russkiy-twist-1.png",
    "images/exercises/Abs/russkiy-twist-2.png",
    "images/exercises/Abs/russkiy-twist-dumbbell-1.png",
    "images/exercises/Abs/russkiy-twist-dumbbell-2.png",
    "images/exercises/Abs/scissors-nogami-1.png",
    "images/exercises/Abs/scissors-nogami-2.png",
    "images/exercises/Abs/side-plank-s-raiseom-nogi-1.png",
    "images/exercises/Abs/side-plank-s-raiseom-nogi-2.png",
    "images/exercises/Abs/v-fold-1.png",
    "images/exercises/Abs/v-fold-2.png",
    "images/exercises/Abs/v-fold-dumbbell-1.png",
    "images/exercises/Abs/v-fold-dumbbell-2.png",
    "images/exercises/Abs/vacuum-zhivota-standing-1.png",
    "images/exercises/Abs/vacuum-zhivota-standing-2.png",
    "images/exercises/Abs/windshield-wipers-lying-1.png",
    "images/exercises/Abs/windshield-wipers-lying-2.png",
    "images/exercises/Abs/windshield-wipers-v-vise-1.png",
    "images/exercises/Abs/windshield-wipers-v-vise-2.png",
    "images/exercises/Arms/almaznye-push-ups-1.png",
    "images/exercises/Arms/almaznye-push-ups-2.png",
    "images/exercises/Arms/almaznye-push-ups-feet-elevated-1.png",
    "images/exercises/Arms/almaznye-push-ups-feet-elevated-2.png",
    "images/exercises/Arms/avstraliyskie-pull-ups-1.png",
    "images/exercises/Arms/avstraliyskie-pull-ups-2.png",
    "images/exercises/Arms/avstraliyskie-pull-ups-nogi-na-vozvyshenii-1.png",
    "images/exercises/Arms/avstraliyskie-pull-ups-nogi-na-vozvyshenii-2.png",
    "images/exercises/Arms/dumbbell-biceps-curl-1.png",
    "images/exercises/Arms/dumbbell-biceps-curl-2.png",
    "images/exercises/Arms/frantsuzskiy-press-dumbbell-seated-1.png",
    "images/exercises/Arms/frantsuzskiy-press-dumbbell-seated-2.png",
    "images/exercises/Arms/frantsuzskiy-press-dumbbell-standing-1.png",
    "images/exercises/Arms/frantsuzskiy-press-dumbbell-standing-2.png",
    "images/exercises/Arms/kontsentrirovannye-sgibaniya-1.png",
    "images/exercises/Arms/kontsentrirovannye-sgibaniya-2.png",
    "images/exercises/Arms/molotkovye-sgibaniya-1.png",
    "images/exercises/Arms/molotkovye-sgibaniya-2.png",
    "images/exercises/Arms/negativnye-pull-ups-obratnym-hvatom-1.png",
    "images/exercises/Arms/negativnye-pull-ups-obratnym-hvatom-2.png",
    "images/exercises/Arms/plank-na-vytyanutyh-rukah-1.png",
    "images/exercises/Arms/plank-na-vytyanutyh-rukah-2.png",
    "images/exercises/Arms/plank-one-arm-1.png",
    "images/exercises/Arms/plank-one-arm-2.png",
    "images/exercises/Arms/plank-one-arm-4.png",
    "images/exercises/Arms/plank-s-kasaniem-plech-1.png",
    "images/exercises/Arms/plank-s-kasaniem-plech-2.png",
    "images/exercises/Arms/plank-s-kasaniem-plech-cycle-1.png",
    "images/exercises/Arms/plank-s-kasaniem-plech-cycle-2.png",
    "images/exercises/Arms/plank-s-kasaniem-plech-cycle-4.png",
    "images/exercises/Arms/plank-s-raiseom-ruk-1.png",
    "images/exercises/Arms/plank-s-raiseom-ruk-2.png",
    "images/exercises/Arms/plank-s-raiseom-ruk-4.png",
    "images/exercises/Arms/psevdo-plansh-push-ups-1.png",
    "images/exercises/Arms/psevdo-plansh-push-ups-2.png",
    "images/exercises/Arms/pull-ups-close-grip-1.png",
    "images/exercises/Arms/pull-ups-close-grip-2.png",
    "images/exercises/Arms/pull-ups-neytralnym-hvatom-1.png",
    "images/exercises/Arms/pull-ups-neytralnym-hvatom-2.png",
    "images/exercises/Arms/pull-ups-s-otyagoshcheniem-1.png",
    "images/exercises/Arms/pull-ups-s-otyagoshcheniem-2.png",
    "images/exercises/Arms/push-ups-close-grip-1.png",
    "images/exercises/Arms/push-ups-close-grip-2.png",
    "images/exercises/Arms/push-ups-close-grip-kneeling-1.png",
    "images/exercises/Arms/push-ups-close-grip-kneeling-2.png",
    "images/exercises/Arms/push-ups-kneeling-1.png",
    "images/exercises/Arms/push-ups-kneeling-2.png",
    "images/exercises/Arms/push-ups-one-arm-negativnye-1.png",
    "images/exercises/Arms/push-ups-one-arm-negativnye-2.png",
    "images/exercises/Arms/push-ups-one-arm-negativnye-3.png",
    "images/exercises/Arms/push-ups-one-arm-negativnye-4.png",
    "images/exercises/Arms/push-ups-ot-steny-1.png",
    "images/exercises/Arms/push-ups-ot-steny-2.png",
    "images/exercises/Arms/push-ups-s-kasaniem-plecha-1.png",
    "images/exercises/Arms/push-ups-s-kasaniem-plecha-2.png",
    "images/exercises/Arms/push-ups-s-kasaniem-plecha-3.png",
    "images/exercises/Arms/push-ups-s-kasaniem-plecha-4.png",
    "images/exercises/Arms/push-ups-s-pauzoy-vnizu-1.png",
    "images/exercises/Arms/push-ups-s-pauzoy-vnizu-2.png",
    "images/exercises/Arms/razminka-krugovye-vrashcheniya-rukami-1.png",
    "images/exercises/Arms/razminka-krugovye-vrashcheniya-rukami-2.png",
    "images/exercises/Arms/razminka-krugovye-vrashcheniya-rukami-3.png",
    "images/exercises/Arms/razminka-krugovye-vrashcheniya-rukami-4.png",
    "images/exercises/Arms/razminka-raises-gantelyami-1.png",
    "images/exercises/Arms/razminka-raises-gantelyami-2.png",
    "images/exercises/Arms/razminka-raises-rukami-1.png",
    "images/exercises/Arms/razminka-raises-rukami-2.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-1.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-2.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-3.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-4.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-dumbbell-1.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-dumbbell-2.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-dumbbell-3.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-dumbbell-4.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-i-rukami-1.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-i-rukami-2.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-i-rukami-3.png",
    "images/exercises/Arms/razminka-vrashchenie-plechami-i-rukami-4.png",
    "images/exercises/Arms/reverse-push-ups-ot-stula-1.png",
    "images/exercises/Arms/reverse-push-ups-ot-stula-2.png",
    "images/exercises/Arms/reverse-push-ups-ot-stula-feet-elevated-1.png",
    "images/exercises/Arms/reverse-push-ups-ot-stula-feet-elevated-2.png",
    "images/exercises/Arms/sgibanie-ruk-dumbbell-seated-1.png",
    "images/exercises/Arms/sgibanie-ruk-dumbbell-seated-2.png",
    "images/exercises/Arms/sgibanie-ruk-dumbbell-standing-1.png",
    "images/exercises/Arms/sgibanie-ruk-dumbbell-standing-2.png",
    "images/exercises/Arms/sgibanie-ruk-hvatom-molot-seated-1.png",
    "images/exercises/Arms/sgibanie-ruk-hvatom-molot-seated-2.png",
    "images/exercises/Arms/vis-na-turnike-1.png",
    "images/exercises/Arms/vis-na-turnike-2.png",
    "images/exercises/Arms/vyhod-siloy-na-perekladinu-1.png",
    "images/exercises/Arms/vyhod-siloy-na-perekladinu-2.png",
    "images/exercises/Arms/vyhod-siloy-na-perekladinu-3.png",
    "images/exercises/Arms/vyhod-siloy-na-perekladinu-4.png",
    "images/exercises/Back/pull-ups-1.png",
    "images/exercises/Back/pull-ups-2.png",
    "images/exercises/Back/superman-1.png",
    "images/exercises/Back/superman-2.png",
    "images/exercises/Cardio/running-in-place-1.png",
    "images/exercises/Cardio/running-in-place-2.png",
    "images/exercises/Chest/push-ups-clap-1.png",
    "images/exercises/Chest/push-ups-clap-2.png",
    "images/exercises/Chest/push-ups-clap-3.png",
    "images/exercises/Chest/push-ups-clap-4.png",
    "images/exercises/Chest/push-ups-feet-elevated-1.png",
    "images/exercises/Chest/push-ups-feet-elevated-2.png",
    "images/exercises/FullBody/burpee-1.png",
    "images/exercises/FullBody/burpee-2.png",
    "images/exercises/FullBody/burpee-3.png",
    "images/exercises/FullBody/burpee-4.png",
    "images/exercises/FullBody/burpee-5.png",
    "images/exercises/FullBody/burpee-6.png",
    "images/exercises/Shoulders/avstraliyskie-pull-ups-shirokiy-hvat-1.png",
    "images/exercises/Shoulders/avstraliyskie-pull-ups-shirokiy-hvat-2.png",
    "images/exercises/Shoulders/fly-ganteley-v-bende-1.png",
    "images/exercises/Shoulders/fly-ganteley-v-bende-2.png",
    "images/exercises/Shoulders/fly-ganteley-v-bende-seated-1.png",
    "images/exercises/Shoulders/fly-ganteley-v-bende-seated-2.png",
    "images/exercises/Shoulders/fly-ganteley-v-storony-seated-1.png",
    "images/exercises/Shoulders/fly-ganteley-v-storony-seated-2.png",
    "images/exercises/Shoulders/fly-ganteley-v-storony-standing-1.png",
    "images/exercises/Shoulders/fly-ganteley-v-storony-standing-2.png",
    "images/exercises/Shoulders/pike-push-ups-1.png",
    "images/exercises/Shoulders/pike-push-ups-2.png",
    "images/exercises/Shoulders/pike-push-ups-feet-elevated-1.png",
    "images/exercises/Shoulders/pike-push-ups-feet-elevated-2.png",
    "images/exercises/Shoulders/pike-push-ups-na-kolenyah-1.png",
    "images/exercises/Shoulders/pike-push-ups-na-kolenyah-2.png",
    "images/exercises/Shoulders/pike-push-ups-s-pauzoy-1.png",
    "images/exercises/Shoulders/pike-push-ups-s-pauzoy-2.png",
    "images/exercises/Shoulders/pike-push-ups-s-pauzoy-gluboko-1.png",
    "images/exercises/Shoulders/pike-push-ups-s-pauzoy-gluboko-2.png",
    "images/exercises/Shoulders/plank-s-kasaniem-plech-medlennaya-1.png",
    "images/exercises/Shoulders/plank-s-kasaniem-plech-medlennaya-2.png",
    "images/exercises/Shoulders/plank-s-kasaniem-plech-medlennaya-3.png",
    "images/exercises/Shoulders/plank-s-kasaniem-plech-medlennaya-4.png",
    "images/exercises/Shoulders/press-arnolda-1.png",
    "images/exercises/Shoulders/press-arnolda-2.png",
    "images/exercises/Shoulders/press-arnolda-3.png",
    "images/exercises/Shoulders/press-arnolda-seated-1.png",
    "images/exercises/Shoulders/press-arnolda-seated-2.png",
    "images/exercises/Shoulders/press-arnolda-seated-3.png",
    "images/exercises/Shoulders/press-ganteley-seated-1.png",
    "images/exercises/Shoulders/press-ganteley-seated-2.png",
    "images/exercises/Shoulders/press-ganteley-standing-1.png",
    "images/exercises/Shoulders/press-ganteley-standing-2.png",
    "images/exercises/Shoulders/press-odnoy-ganteli-seated-1.png",
    "images/exercises/Shoulders/press-odnoy-ganteli-seated-2.png",
    "images/exercises/Shoulders/pull-ups-s-vyhodom-1.png",
    "images/exercises/Shoulders/pull-ups-s-vyhodom-2.png",
    "images/exercises/Shoulders/pull-ups-s-vyhodom-3.png",
    "images/exercises/Shoulders/pull-ups-wide-grip-1.png",
    "images/exercises/Shoulders/pull-ups-wide-grip-2.png",
    "images/exercises/Shoulders/pull-ups-wide-grip-s-otyagoshcheniem-1.png",
    "images/exercises/Shoulders/pull-ups-wide-grip-s-otyagoshcheniem-2.png",
    "images/exercises/Shoulders/pull-ups-za-golovu-1.png",
    "images/exercises/Shoulders/pull-ups-za-golovu-2.png",
    "images/exercises/Shoulders/push-ups-v-stoyke-s-oporoy-1.png",
    "images/exercises/Shoulders/push-ups-v-stoyke-s-oporoy-2.png",
    "images/exercises/Shoulders/push-ups-v-stoyke-s-oporoy-odnoy-nogoy-1.png",
    "images/exercises/Shoulders/push-ups-v-stoyke-s-oporoy-odnoy-nogoy-2.png",
    "images/exercises/Shoulders/push-ups-v-stoyke-u-steny-1.png",
    "images/exercises/Shoulders/push-ups-v-stoyke-u-steny-2.png",
    "images/exercises/Shoulders/push-ups-v-stoyke-u-steny-polnaya-1.png",
    "images/exercises/Shoulders/push-ups-v-stoyke-u-steny-polnaya-2.png",
    "images/exercises/Shoulders/raise-ruk-pered-soboy-dumbbell-1.png",
    "images/exercises/Shoulders/raise-ruk-pered-soboy-dumbbell-2.png",
    "images/exercises/Shoulders/raises-gantelyami-pered-soboy-1.png",
    "images/exercises/Shoulders/raises-gantelyami-pered-soboy-2.png",
    "images/exercises/Shoulders/razvedenie-ganteley-v-bende-1.png",
    "images/exercises/Shoulders/razvedenie-ganteley-v-bende-2.png",
    "images/exercises/Shoulders/razvedenie-ganteley-v-storony-standing-1.png",
    "images/exercises/Shoulders/razvedenie-ganteley-v-storony-standing-2.png",
    "images/exercises/Shoulders/tyaga-k-podborodku-dumbbell-1.png",
    "images/exercises/Shoulders/tyaga-k-podborodku-dumbbell-2.png",
    "images/exercises/Shoulders/vrashchenie-plechami-1.png",
    "images/exercises/Shoulders/vrashchenie-plechami-2.png",
    "images/exercises/Shoulders/vrashchenie-plechami-3.png",
    "images/exercises/Shoulders/vrashchenie-plechami-4.png",
    "images/exercises/Shoulders/vrashchenie-plechami-dumbbell-1.png",
    "images/exercises/Shoulders/vrashchenie-plechami-dumbbell-2.png",
    "images/exercises/Shoulders/vrashchenie-plechami-dumbbell-3.png",
    "images/exercises/Shoulders/vrashchenie-plechami-dumbbell-4.png",
    "images/exercises/Stretching/butterfly-stretch-1.png",
    "images/exercises/Stretching/butterfly-stretch-2.png",
    "images/exercises/Abs/plank-one-arm-1.png",
    "images/exercises/Abs/plank-one-arm-2.png",
    "images/exercises/Abs/side-plank-1.png",
    "images/exercises/Abs/side-plank-2.png",
    "images/exercises/Abs/side-plank-4.png",
    "images/exercises/Abs/side-plank-na-levuyu-1.png",
    "images/exercises/Abs/side-plank-na-levuyu-2.png",
    "images/exercises/Abs/side-plank-na-levuyu-storonu-1.png",
    "images/exercises/Abs/side-plank-na-levuyu-storonu-2.png",
    "images/exercises/Abs/side-plank-na-pravuyu-1.png",
    "images/exercises/Abs/side-plank-na-pravuyu-2.png",
    "images/exercises/Abs/side-plank-na-pravuyu-storonu-1.png",
    "images/exercises/Abs/side-plank-na-pravuyu-storonu-2.png",
    "images/exercises/FullBody/plank-one-arm-1.png",
    "images/exercises/FullBody/plank-one-arm-2.png",
    "images/exercises/FullBody/side-plank-na-levuyu-1.png",
    "images/exercises/FullBody/side-plank-na-levuyu-2.png",
    "images/exercises/FullBody/side-plank-na-levuyu-storonu-1.png",
    "images/exercises/FullBody/side-plank-na-levuyu-storonu-2.png",
    "images/exercises/FullBody/side-plank-na-pravuyu-1.png",
    "images/exercises/FullBody/side-plank-na-pravuyu-2.png",
    "images/exercises/FullBody/side-plank-na-pravuyu-storonu-1.png",
    "images/exercises/FullBody/side-plank-na-pravuyu-storonu-2.png",
    "images/exercises/GTO/side-plank-1.png",
    "images/exercises/GTO/side-plank-2.png",
    "images/exercises/GTO/side-plank-na-levuyu-1.png",
    "images/exercises/GTO/side-plank-na-levuyu-2.png",
    "images/exercises/GTO/side-plank-na-pravuyu-1.png",
    "images/exercises/GTO/side-plank-na-pravuyu-2.png",
    "images/exercises/Pilates/side-plank-1.png",
    "images/exercises/Pilates/side-plank-2.png",
    "images/exercises/Pilates/side-plank-na-levuyu-1.png",
    "images/exercises/Pilates/side-plank-na-levuyu-2.png",
    "images/exercises/Pilates/side-plank-na-pravuyu-1.png",
    "images/exercises/Pilates/side-plank-na-pravuyu-2.png"
];
    let available;
    async function readIndex() {
        try {
            const r = await fetch('exercise-image-index.json', {signal: AbortSignal.timeout(5000)});
            if (!r.ok) throw Error();
            const paths = await r.json();
            if (Array.isArray(paths) && paths.length) return new Set(paths);
        } catch {}
        return new Set(bundled);
    }
    let indexPromise;
    const index = () => indexPromise ||= readIndex().then(paths => available = paths);
    function sources(ex) {
        const candidates = [ex?.images, ...(photosByName.get(exerciseNameKey(ex?.name)) || [])];
        for (const images of candidates) {
            if (!Array.isArray(images)) continue;
            const paths = images.filter(path => typeof path === 'string' &&
                (available.has(path) || /^(?:https?:|blob:|data:image\/)/i.test(path)));
            if (paths.length) {
                const last = paths[paths.length - 1];
                if (/^images\/exercises\/legs\/(rumynskaya|stanovaya)-tyaga-dumbbell-2\.png$/.test(last)) {
                    const third = last.replace('-2.png', '-3.png');
                    if (available.has(third)) paths.push(third);
                }
                return paths;
            }
        }
        return [];
    }

    function sideFrames(ex) {
        return (TIMED_EXERCISE_SIDE_FRAMES.get(exerciseNameKey(ex?.name)) || [])
            .filter(path => available.has(path));
    }

    function preloadSources(ex) {
        return [...sources(ex), ...sideFrames(ex)];
    }

    const jobs = new Map();
    function enqueue(path, priority) {
        if (ready.has(path)) return Promise.resolve(true);
        if (!jobs.has(path)) {
            let resolve;
            const promise = new Promise(done => resolve = done);
            jobs.set(path, {promise, resolve});
        }
        if (!loading.has(path)) {
            const old = queues.findIndex(q => q.has(path));
            if (old < 0 || priority < old) {
                if (old >= 0) queues[old].delete(path);
                queues[priority].add(path);
            }
        }
        return jobs.get(path).promise;
    }

    let nextBackground = 0;
    let wake;
    function pump() {
        clearTimeout(wake);
        while (loading.size < 3) {
            const priority = queues.findIndex(q => q.size);
            if (priority < 0) return;
            if (priority === 2) {
                if (document.hidden || loading.size) return;
                const delay = nextBackground - Date.now();
                if (delay > 0) { wake = setTimeout(pump, delay); return; }
            }
            const path = queues[priority].values().next().value;
            queues[priority].delete(path);
            const img = new Image();
            loading.set(path, img);
            const finish = ok => {
                clearTimeout(timeout);
                img.onload = img.onerror = null;
                if (ok) ready.add(path);
                else img.removeAttribute('src');
                loading.delete(path);
                jobs.get(path).resolve(ok);
                jobs.delete(path);
                if (priority === 2) nextBackground = Date.now() + 800;
                pump();
            };
            const timeout = setTimeout(() => finish(false), 20000);
            img.onload = () => finish(true);
            img.onerror = () => finish(false);
            img.fetchPriority = priority === 2 ? 'low' : 'auto';
            img.src = path;
        }
    }
    document.addEventListener('visibilitychange', pump);
    function request(paths, priority) {
        const tasks = [...new Set(paths)].map(p => enqueue(p, priority));
        pump();
        return Promise.all(tasks);
    }
    let backgroundStarted = false;
    return {
        async gallery(exercise, timed, completedSets, betweenSets = false) {
            await index();
            const paths = sources(exercise);
            if (!timed) {
                if (paths.length === 3 && /^images\/exercises\/legs\/(rumynskaya|stanovaya)-tyaga-dumbbell-3\.png$/.test(paths[2])) {
                    return [...paths, paths[1]];
                }
                return paths;
            }
            const sides = sideFrames(exercise);
            if (betweenSets) {
                return [...paths, ...sides.filter(path => !paths.includes(path))];
            }
            const hold = TIMED_EXERCISE_HOLD_FRAMES.get(exerciseNameKey(exercise?.name));
            if (available.has(hold)) return [hold];
            if (!sides.length && paths.length && exerciseHoldSeconds(exercise)) {
                return [paths[paths.length - 1]];
            }
            const poses = sides.length ? sides : [...new Set(paths)];
            if (!poses.length) return [];
            const set = Math.max(0, Math.trunc(Number(completedSets) || 0));
            return [poses[set % poses.length]];
        },
        async startup(custom = [], includeCatalog = true) {
            await index();
            const paths = [...(includeCatalog ? first : []), ...custom.map(w => w?.exercises?.[0])].flatMap(preloadSources);
            return (await request(paths.filter(p => available.has(p)), 0)).every(Boolean);
        },
        async workout(exercises) {
            await index();
            for (const path of queues[1]) queues[2].add(path);
            queues[1].clear();
            await request(exercises.flatMap(preloadSources).filter(p => available.has(p)), 1);
        },
        async background() {
            if (backgroundStarted) return;
            backgroundStarted = true;
            await index();
            request([...available], 2);
        }
    };
})();
