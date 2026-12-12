export const SPEED_PRESETS = Object.freeze({
    'very-slow': 5000,
    slow: 3000,
    normal: 1500,
    fast: 500
});

/**
 * Control bar with Learning Mode controls, standard execution buttons, and 4 speed presets.
 */
export class Controls {
    #assembleBtn;
    #learnStartBtn;
    #pauseBtn;
    #resumeBtn;
    #prevStageBtn;
    #nextStageBtn;
    #restartInstrBtn;
    #runBtn;
    #stepBtn;
    #resetBtn;
    #speedSelect;

    constructor(elements, bus, actions) {
        this.#assembleBtn = elements.assembleBtn;
        this.#learnStartBtn = elements.learnStartBtn;
        this.#pauseBtn = elements.pauseBtn;
        this.#resumeBtn = elements.resumeBtn;
        this.#prevStageBtn = elements.prevStageBtn;
        this.#nextStageBtn = elements.nextStageBtn;
        this.#restartInstrBtn = elements.restartInstrBtn;
        this.#runBtn = elements.runBtn;
        this.#stepBtn = elements.stepBtn;
        this.#resetBtn = elements.resetBtn;
        this.#speedSelect = elements.speedSelect;

        this.#assembleBtn.addEventListener('click', actions.onAssemble);
        this.#learnStartBtn.addEventListener('click', actions.onStartLearning);
        this.#pauseBtn.addEventListener('click', actions.onPause);
        this.#resumeBtn.addEventListener('click', actions.onResume);
        this.#prevStageBtn.addEventListener('click', actions.onPrevStage);
        this.#nextStageBtn.addEventListener('click', actions.onNextStage);
        this.#restartInstrBtn.addEventListener('click', actions.onRestartInstruction);
        this.#runBtn.addEventListener('click', actions.onRun);
        this.#stepBtn.addEventListener('click', actions.onStep);
        this.#resetBtn.addEventListener('click', actions.onReset);
        this.#speedSelect.addEventListener('change', () => {
            const key = this.#speedSelect.value;
            actions.onSpeedChange(this.getStageMs(), key);
        });

        bus.on('cpu:status', (payload) => {
            this.#updateState(payload);
        });
    }

    getSpeedKey() {
        return SPEED_PRESETS[this.#speedSelect.value] ? this.#speedSelect.value : 'very-slow';
    }

    setSpeedKey(key) {
        this.#speedSelect.value = SPEED_PRESETS[key] ? key : 'very-slow';
    }

    getStageMs() {
        return SPEED_PRESETS[this.getSpeedKey()] ?? SPEED_PRESETS['very-slow'];
    }

    setNeedsAssemble(dirty) {
        this.#assembleBtn.classList.toggle('btn-primary', Boolean(dirty));
    }

    #updateState({ status, hasProgram, hasPendingStages = false, canPrevStage = false, canRestartInstr = false, canResume = false, isReviewing = false, isAutoActive = false, cpuHalted = false }) {
        const isActiveRun = status === 'Running' || isAutoActive;
        const isDone = status === 'Halted';
        const isError = status === 'Error';
        const hasMoreExecution = hasProgram && !isError && (!cpuHalted || hasPendingStages || isReviewing);

        this.#assembleBtn.disabled = isActiveRun;
        this.#learnStartBtn.disabled = isActiveRun || !hasProgram || isError || (cpuHalted && !isReviewing && !hasPendingStages);
        this.#pauseBtn.disabled = !isActiveRun;
        this.#resumeBtn.disabled = isActiveRun || !canResume || !hasMoreExecution;
        this.#prevStageBtn.disabled = isActiveRun || !canPrevStage;
        this.#nextStageBtn.disabled = isActiveRun || !hasMoreExecution;
        this.#restartInstrBtn.disabled = isActiveRun || !canRestartInstr;
        this.#stepBtn.disabled = isActiveRun || !hasMoreExecution;
        this.#runBtn.disabled = isActiveRun || !hasMoreExecution;
        this.#resetBtn.disabled = !hasProgram;

        // Primary highlight on logical next action
        this.#learnStartBtn.classList.toggle('btn-primary', status === 'Ready' && hasProgram && !isActiveRun && !canResume);
        this.#pauseBtn.classList.toggle('btn-primary', isActiveRun);
        this.#resumeBtn.classList.toggle('btn-primary', !isActiveRun && canResume && hasMoreExecution);
        this.#nextStageBtn.classList.toggle('btn-primary', !isActiveRun && !canResume && hasPendingStages);
        this.#stepBtn.classList.remove('btn-primary');
        this.#runBtn.classList.remove('btn-primary');
        this.#resetBtn.classList.toggle('btn-primary', (isDone && !hasPendingStages && !isReviewing) || (isError && hasProgram));
        if (isError && !hasProgram) {
            this.#assembleBtn.classList.add('btn-primary');
        }
    }
}
