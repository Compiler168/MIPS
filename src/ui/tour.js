import { hasSeenTour, markTourSeen } from './storage.js';

const TOUR_STEPS = [
    {
        targetId: 'program-card',
        title: '1. Write MIPS code',
        text: 'Write MIPS assembly or pick a preset under Examples.'
    },
    {
        targetId: 'btn-assemble',
        title: '2. Press Assemble',
        text: 'Load your instructions into CPU Instruction Memory.'
    },
    {
        targetId: 'btn-step',
        title: '3. Press Step or Run',
        text: 'Step executes one cycle; Step Stage shows one phase at a time.'
    },
    {
        targetId: 'datapath-card',
        title: '4. Watch Datapath & Stages',
        text: 'Active wires glow and the 7 stages show what happens in 1 cycle.'
    },
    {
        targetId: 'inspector-card',
        title: '5. Check Results & Formats',
        text: 'Inspect Registers, Memory, Signals, and Results, or switch number formats in View.'
    }
];

/**
 * First-time 5-step Quick Tour overlay with Skip and Next controls.
 */
export class QuickTour {
    #overlayEl;
    #cardEl;
    #stepLabelEl;
    #titleEl;
    #textEl;
    #skipBtn;
    #nextBtn;

    #stepIndex = 0;
    #highlightedEl = null;

    constructor(elements) {
        this.#overlayEl = elements.overlayEl;
        this.#cardEl = elements.cardEl;
        this.#stepLabelEl = elements.stepLabelEl;
        this.#titleEl = elements.titleEl;
        this.#textEl = elements.textEl;
        this.#skipBtn = elements.skipBtn;
        this.#nextBtn = elements.nextBtn;

        this.#skipBtn.addEventListener('click', () => this.finish());
        this.#nextBtn.addEventListener('click', () => this.#next());
    }

    startIfFirstVisit() {
        if (!hasSeenTour()) {
            this.start();
        }
    }

    start() {
        this.#stepIndex = 0;
        this.#overlayEl.hidden = false;
        this.#cardEl.hidden = false;
        this.#renderStep();
    }

    isOpen() {
        return !this.#overlayEl.hidden;
    }

    finish() {
        this.#clearHighlight();
        this.#overlayEl.hidden = true;
        this.#cardEl.hidden = true;
        markTourSeen();
    }

    #next() {
        if (this.#stepIndex >= TOUR_STEPS.length - 1) {
            this.finish();
            return;
        }
        this.#stepIndex += 1;
        this.#renderStep();
    }

    #clearHighlight() {
        if (this.#highlightedEl) {
            this.#highlightedEl.classList.remove('tour-highlight');
            this.#highlightedEl = null;
        }
    }

    #renderStep() {
        const step = TOUR_STEPS[this.#stepIndex];
        this.#stepLabelEl.textContent = `Step ${this.#stepIndex + 1} of ${TOUR_STEPS.length}`;
        this.#titleEl.textContent = step.title;
        this.#textEl.textContent = step.text;
        this.#nextBtn.textContent = this.#stepIndex === TOUR_STEPS.length - 1 ? 'Done' : 'Next';

        this.#clearHighlight();
        const target = document.getElementById(step.targetId);
        if (target) {
            target.classList.add('tour-highlight');
            this.#highlightedEl = target;
            const rect = target.getBoundingClientRect();
            const cardW = 300;
            const left = Math.min(window.innerWidth - cardW - 16, Math.max(16, rect.left + 12));
            const top = rect.bottom + 145 < window.innerHeight
                ? rect.bottom + 12
                : Math.max(68, rect.top + 12);
            this.#cardEl.style.left = `${left}px`;
            this.#cardEl.style.top = `${top}px`;
        }

        this.#nextBtn.focus();
    }
}
