import { explainInstructionTrace } from './explanations.js';

/**
 * Bottom Explain Bar (48px fixed height) displaying one short plain sentence
 * formatted using the global numberFormat setting.
 */
export class ExplainBar {
    #textEl;
    #mode = 'dec';
    #latestTrace = null;

    constructor({ textEl }, bus, { initialFormat = 'dec' } = {}) {
        this.#textEl = textEl;
        this.#mode = initialFormat;
        this.#render();

        bus.on('program:loaded', () => {
            this.#latestTrace = null;
            this.#render();
        });
        bus.on('cpu:reset', () => {
            this.#latestTrace = null;
            this.#render();
        });
        bus.on('cpu:step', ({ trace }) => {
            this.#latestTrace = trace;
            this.#render();
        });
    }

    setFormat(mode) {
        this.#mode = mode;
        this.#render();
    }

    #render() {
        this.#textEl.textContent = explainInstructionTrace(this.#latestTrace, this.#mode);
    }
}
