/**
 * Control bar with Assemble, Run, Pause, Step, Step Stage, Reset, and Slow..Fast speed slider.
 * Highlights only the logical next action button with the primary accent color.
 */
export class Controls {
    #assembleBtn;
    #runBtn;
    #pauseBtn;
    #stepBtn;
    #stepStageBtn;
    #resetBtn;
    #speedSlider;

    constructor(elements, bus, actions) {
        this.#assembleBtn = elements.assembleBtn;
        this.#runBtn = elements.runBtn;
        this.#pauseBtn = elements.pauseBtn;
        this.#stepBtn = elements.stepBtn;
        this.#stepStageBtn = elements.stepStageBtn;
        this.#resetBtn = elements.resetBtn;
        this.#speedSlider = elements.speedSlider;

        this.#assembleBtn.addEventListener('click', actions.onAssemble);
        this.#runBtn.addEventListener('click', actions.onRun);
        this.#pauseBtn.addEventListener('click', actions.onPause);
        this.#stepBtn.addEventListener('click', actions.onStep);
        this.#stepStageBtn.addEventListener('click', actions.onStepStage);
        this.#resetBtn.addEventListener('click', actions.onReset);
        this.#speedSlider.addEventListener('input', () => {
            actions.onSpeedChange(this.getDelayMs(), Number(this.#speedSlider.value));
        });

        bus.on('cpu:status', ({ status, hasProgram, hasPendingStages }) => {
            this.#updateState(status, hasProgram, hasPendingStages);
        });
    }

    getDelayMs() {
        const min = Number(this.#speedSlider.min);
        const max = Number(this.#speedSlider.max);
        return max + min - Number(this.#speedSlider.value);
    }

    setNeedsAssemble(dirty) {
        this.#assembleBtn.classList.toggle('btn-primary', Boolean(dirty));
    }

    #updateState(status, hasProgram, hasPendingStages) {
        const isRunning = status === 'Running';
        const isDone = status === 'Halted';
        const isError = status === 'Error';

        this.#assembleBtn.disabled = isRunning;
        this.#runBtn.disabled = isRunning || isDone || isError || !hasProgram;
        this.#pauseBtn.disabled = !isRunning;
        this.#stepBtn.disabled = isRunning || isDone || isError || !hasProgram;
        this.#stepStageBtn.disabled = isRunning || isError || !hasProgram || (isDone && !hasPendingStages);
        this.#resetBtn.disabled = !hasProgram;

        // Primary highlight strictly on the logical next action
        this.#runBtn.classList.remove('btn-primary');
        this.#pauseBtn.classList.toggle('btn-primary', isRunning);
        this.#stepBtn.classList.toggle('btn-primary', !isRunning && !isDone && !isError && hasProgram && !hasPendingStages);
        this.#stepStageBtn.classList.toggle('btn-primary', !isRunning && Boolean(hasPendingStages));
        this.#resetBtn.classList.toggle('btn-primary', (isDone && !hasPendingStages) || (isError && hasProgram));
        if (isError && !hasProgram) {
            this.#assembleBtn.classList.add('btn-primary');
        }
    }
}
