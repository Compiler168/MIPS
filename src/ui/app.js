import { Assembler } from '../assembler/assembler.js';
import { CPUEngine } from '../cpu/cpuEngine.js';
import { Controls } from './controls.js';
import { DatapathView } from './datapathView.js';
import { Drawers } from './drawers.js';
import { Editor } from './editor.js';
import { EventBus } from './eventBus.js';
import { EXAMPLE_PROGRAMS } from './examples.js';
import { ExplainBar } from './explainBar.js';
import {
    ABOUT_LIMITATIONS,
    INSTRUCTION_GUIDE,
    KEYBOARD_SHORTCUTS
} from './explanations.js';
import { MemoryTab } from './memoryTab.js';
import { parseNumberInput } from './numberFormat.js';
import { RegistersTab } from './registersTab.js';
import { ResultsTab } from './resultsTab.js';
import { SignalsTab } from './signalsTab.js';
import {
    deleteUserProgram,
    loadSavedPrograms,
    loadSettings,
    saveSettings,
    saveUserProgram
} from './storage.js';
import { Topbar } from './topbar.js';
import { QuickTour } from './tour.js';

const MAX_RUN_CYCLES = 10000;

/**
 * Central UI controller connecting CPUEngine and Assembler to all decoupled panels.
 */
class AppController {
    #assembler = new Assembler();
    #cpu = new CPUEngine();
    #bus = new EventBus();

    #status = 'Ready';
    #hasProgram = false;
    #runTimerId = null;
    #learningTimerId = null;
    #stageMs = 5000;
    #numberFormat = 'dec';
    #animationEnabled = true;
    #traceHistory = [];
    #cursor = { instrIdx: -1, stage: 6 };
    #pausedFrom = null;

    #topbar;
    #controls;
    #editor;
    #datapath;
    #registersTab;
    #memoryTab;
    #signalsTab;
    #resultsTab;
    #explainBar;
    #drawers;
    #tour;

    #modalEl;
    #modalTitleEl;
    #modalBodyEl;
    #runtimeToastEl;

    constructor() {
        const settings = loadSettings();
        this.#numberFormat = settings.registerFormat || 'dec';
        this.#animationEnabled = settings.animationEnabled !== false;

        this.#modalEl = document.getElementById('app-modal');
        this.#modalTitleEl = document.getElementById('modal-title');
        this.#modalBodyEl = document.getElementById('modal-body');
        this.#runtimeToastEl = document.getElementById('runtime-toast');

        document.getElementById('modal-close-btn').addEventListener('click', () => this.#closeModal());
        this.#modalEl.addEventListener('click', (e) => {
            if (e.target === this.#modalEl) this.#closeModal();
        });

        this.#topbar = new Topbar(
            {
                menubarEl: document.getElementById('menubar'),
                examplesMenuEl: document.getElementById('menu-examples'),
                statusBadgeEl: document.getElementById('header-status'),
                cycleEl: document.getElementById('header-cycle')
            },
            this.#bus,
            {
                onSelectExample: (id) => this.#loadExample(id),
                onMenuAction: (action) => this.#handleMenuAction(action)
            }
        );

        const speedSelect = document.getElementById('speed-select');
        if (speedSelect && typeof settings.stageSpeed === 'string') {
            speedSelect.value = settings.stageSpeed;
        }

        this.#controls = new Controls(
            {
                assembleBtn: document.getElementById('btn-assemble'),
                learnStartBtn: document.getElementById('btn-learn-start'),
                pauseBtn: document.getElementById('btn-pause'),
                resumeBtn: document.getElementById('btn-resume'),
                prevStageBtn: document.getElementById('btn-prev-stage'),
                nextStageBtn: document.getElementById('btn-step-stage'),
                restartInstrBtn: document.getElementById('btn-restart-instr'),
                runBtn: document.getElementById('btn-run'),
                stepBtn: document.getElementById('btn-step'),
                resetBtn: document.getElementById('btn-reset'),
                speedSelect
            },
            this.#bus,
            {
                onAssemble: () => this.assembleAndLoad(),
                onStartLearning: () => this.startLearning(),
                onPause: () => this.pause(),
                onResume: () => this.resume(),
                onPrevStage: () => this.previousStage(),
                onNextStage: () => this.nextStage(),
                onRestartInstruction: () => this.restartInstruction(),
                onRun: () => this.run(),
                onStep: () => this.stepOnce(),
                onReset: () => this.reset(),
                onSpeedChange: (stageMs, speedKey) => {
                    this.#stageMs = stageMs;
                    this.#datapath.setStageMs(stageMs);
                    saveSettings({ stageSpeed: speedKey });
                }
            }
        );
        if (speedSelect && typeof settings.stageSpeed === 'string') {
            this.#controls.setSpeedKey(settings.stageSpeed);
        }
        this.#stageMs = this.#controls.getStageMs();

        this.#editor = new Editor(
            {
                textarea: document.getElementById('asm-textarea'),
                highlightEl: document.getElementById('asm-highlight'),
                gutterEl: document.getElementById('asm-gutter'),
                errorEl: document.getElementById('asm-error')
            },
            this.#bus,
            { onDirtyChange: (dirty) => this.#controls.setNeedsAssemble(dirty) }
        );

        this.#datapath = new DatapathView(
            {
                stageBarEl: document.getElementById('dp-stage-bar'),
                canvasEl: document.getElementById('datapath-canvas'),
                tooltipEl: document.getElementById('datapath-tooltip'),
                popoverEl: document.getElementById('datapath-popover'),
                popoverTitleEl: document.getElementById('popover-title'),
                popoverTextEl: document.getElementById('popover-text'),
                popoverCloseBtn: document.getElementById('popover-close'),
                zoomInBtn: document.getElementById('zoom-in-btn'),
                zoomOutBtn: document.getElementById('zoom-out-btn'),
                fitBtn: document.getElementById('zoom-fit-btn'),
                whLabelEl: document.getElementById('learn-stage'),
                whatHappenedEl: document.getElementById('what-happened-text')
            },
            this.#bus,
            { initialAnimation: this.#animationEnabled, initialFormat: this.#numberFormat, stageMs: this.#stageMs }
        );

        this.#registersTab = new RegistersTab(
            {
                tbody: document.getElementById('reg-tbody'),
                showAllToggle: document.getElementById('reg-show-all')
            },
            this.#bus,
            { initialFormat: this.#numberFormat }
        );

        this.#memoryTab = new MemoryTab(
            {
                switchButtons: document.querySelectorAll('[data-mem-mode]'),
                tbody: document.getElementById('mem-tbody'),
                scrollEl: document.getElementById('mem-scroll'),
                jumpInput: document.getElementById('mem-jump-input'),
                jumpBtn: document.getElementById('mem-jump-btn'),
                jumpErrEl: document.getElementById('mem-jump-err')
            },
            this.#bus,
            { initialFormat: this.#numberFormat }
        );

        this.#signalsTab = new SignalsTab(
            {
                listEl: document.getElementById('signals-list'),
                aluOpEl: document.getElementById('alu-op-val'),
                aluAEl: document.getElementById('alu-a-val'),
                aluBEl: document.getElementById('alu-b-val'),
                aluResEl: document.getElementById('alu-res-val'),
                aluZeroEl: document.getElementById('alu-zero-val')
            },
            this.#bus,
            { initialFormat: this.#numberFormat }
        );

        this.#resultsTab = new ResultsTab(
            {
                summaryBoxEl: document.getElementById('results-summary'),
                tbody: document.getElementById('results-tbody'),
                detailBoxEl: document.getElementById('results-detail'),
                copyBtn: document.getElementById('results-copy-btn'),
                exportTxtBtn: document.getElementById('results-export-txt'),
                exportCsvBtn: document.getElementById('results-export-csv')
            },
            this.#bus,
            { initialFormat: this.#numberFormat }
        );

        this.#explainBar = new ExplainBar(
            { textEl: document.getElementById('explain-text') },
            this.#bus,
            { initialFormat: this.#numberFormat }
        );

        this.#drawers = new Drawers(
            {
                historyDrawer: document.getElementById('drawer-history'),
                historyTbody: document.getElementById('history-tbody'),
                exportTxtBtn: document.getElementById('history-export-txt'),
                exportCsvBtn: document.getElementById('history-export-csv'),
                clearHistoryBtn: document.getElementById('history-clear-btn'),
                historyCloseBtn: document.getElementById('history-close-btn')
            },
            this.#bus,
            { initialFormat: this.#numberFormat, onStateChange: () => this.#syncTopbarView() }
        );

        this.#tour = new QuickTour({
            overlayEl: document.getElementById('tour-overlay'),
            cardEl: document.getElementById('tour-card'),
            stepLabelEl: document.getElementById('tour-step-label'),
            titleEl: document.getElementById('tour-title'),
            textEl: document.getElementById('tour-text'),
            skipBtn: document.getElementById('tour-skip-btn'),
            nextBtn: document.getElementById('tour-next-btn')
        });

        this.#bindRightTabs();
        this.#bindKeyboardShortcuts();
        this.#syncTopbarView();

        // Auto-load Mixed Program example on startup
        this.#loadExample(EXAMPLE_PROGRAMS[0].id);
        this.#tour.startIfFirstVisit();
    }

    #bindRightTabs() {
        const tabButtons = document.querySelectorAll('[data-right-tab]');
        const panes = {
            registers: document.getElementById('tab-registers'),
            memory: document.getElementById('tab-memory'),
            signals: document.getElementById('tab-signals'),
            results: document.getElementById('tab-results')
        };

        for (const btn of tabButtons) {
            btn.addEventListener('click', () => {
                const key = btn.dataset.rightTab;
                for (const b of tabButtons) {
                    const active = b.dataset.rightTab === key;
                    b.classList.toggle('is-active', active);
                    b.setAttribute('aria-selected', String(active));
                }
                for (const [paneKey, paneEl] of Object.entries(panes)) {
                    paneEl.hidden = paneKey !== key;
                }
            });
        }
    }

    #bindKeyboardShortcuts() {
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (this.#tour.isOpen()) {
                    e.preventDefault();
                    this.#tour.finish();
                    return;
                }
                if (!this.#modalEl.hidden) {
                    e.preventDefault();
                    this.#closeModal();
                    return;
                }
                if (this.#status === 'Running' || this.#learningTimerId !== null) {
                    e.preventDefault();
                    this.pause();
                }
                return;
            }

            if (e.key === 'F5') {
                e.preventDefault();
                this.run();
                return;
            }

            if (e.key === 'F10') {
                e.preventDefault();
                this.stepOnce();
                return;
            }

            if (e.key === 'F11') {
                e.preventDefault();
                this.nextStage();
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') {
                e.preventDefault();
                this.reset();
            }
        });
    }

    #loadExample(id) {
        const ex = EXAMPLE_PROGRAMS.find((item) => item.id === id) || EXAMPLE_PROGRAMS[0];
        this.#editor.setCode(ex.code);
        this.assembleAndLoad();
    }

    #applyNumberFormat(mode) {
        this.#numberFormat = mode;
        this.#registersTab.setFormat(mode);
        this.#memoryTab.setFormat(mode);
        this.#signalsTab.setFormat(mode);
        this.#resultsTab.setFormat(mode);
        this.#datapath.setNumberFormat(mode);
        this.#explainBar.setFormat(mode);
        this.#drawers.setFormat(mode);
        saveSettings({ registerFormat: mode });
        this.#syncTopbarView();
    }

    #syncTopbarView() {
        this.#topbar.syncViewState({
            historyOpen: this.#drawers.isHistoryOpen(),
            numberFormat: this.#numberFormat,
            animationEnabled: this.#animationEnabled
        });
    }

    #handleMenuAction(action) {
        switch (action) {
            case 'new-program':
                this.#editor.setCode('# Write your MIPS code here\n');
                this.#controls.setNeedsAssemble(true);
                break;
            case 'save-program':
                this.#openSaveModal();
                break;
            case 'my-programs':
                this.#openSavedProgramsModal();
                break;
            case 'export-log':
                this.#drawers.exportHistory('txt');
                break;
            case 'toggle-history':
                this.#drawers.toggleHistory();
                break;
            case 'fmt-dec':
            case 'fmt-unsigned':
            case 'fmt-hex':
            case 'fmt-bin':
                this.#applyNumberFormat(action.slice(4));
                break;
            case 'toggle-animation':
                this.#animationEnabled = !this.#animationEnabled;
                this.#datapath.setAnimationEnabled(this.#animationEnabled);
                saveSettings({ animationEnabled: this.#animationEnabled });
                this.#syncTopbarView();
                break;
            case 'number-converter':
                this.#openConverterModal();
                break;
            case 'quick-tour':
                this.#tour.start();
                break;
            case 'instruction-guide':
                this.#openInstructionGuideModal();
                break;
            case 'keyboard-shortcuts':
                this.#openShortcutsModal();
                break;
            case 'about':
                this.#openAboutModal();
                break;
        }
    }

    assembleAndLoad() {
        this.#clearAllTimers();
        this.#datapath.pauseVisualAnimations();
        this.#hideToast();

        const code = this.#editor.getCode();
        const { instructions, errors } = this.#assembler.assemble(code);

        if (errors.length > 0) {
            this.#hasProgram = false;
            this.#traceHistory = [];
            this.#cursor = { instrIdx: -1, stage: 6 };
            this.#pausedFrom = null;
            this.#bus.emit('assembler:error', { errors });
            this.#setStatus('Error');
            return false;
        }

        if (instructions.length === 0) {
            this.#hasProgram = false;
            this.#traceHistory = [];
            this.#cursor = { instrIdx: -1, stage: 6 };
            this.#pausedFrom = null;
            this.#bus.emit('assembler:error', {
                errors: [{ line: 1, message: 'Add at least one MIPS instruction first.' }]
            });
            this.#setStatus('Error');
            return false;
        }

        this.#cpu.loadProgram(instructions);
        this.#hasProgram = true;
        this.#traceHistory = [];
        this.#cursor = { instrIdx: -1, stage: 6 };
        this.#pausedFrom = null;
        this.#bus.emit('program:loaded', { instructions, snapshot: this.#cpu.getSnapshot() });
        this.#setStatus('Ready');
        return true;
    }

    #executeCpuStep() {
        const trace = this.#cpu.step();
        const snapshot = this.#cpu.getSnapshot();
        this.#traceHistory.push(trace);
        this.#bus.emit('cpu:step', { trace, snapshot, stageByStage: true, manualControl: true });
        return { trace, snapshot };
    }

    #isReviewingHistory() {
        return this.#cursor.instrIdx >= 0 && this.#cursor.instrIdx < this.#traceHistory.length - 1;
    }

    #hasPendingStages() {
        return this.#cursor.instrIdx >= 0 && (this.#cursor.stage < 6 || this.#isReviewingHistory());
    }

    #atProgramEnd() {
        return (
            this.#cpu.isHalted() &&
            this.#traceHistory.length > 0 &&
            this.#cursor.instrIdx === this.#traceHistory.length - 1 &&
            this.#cursor.stage >= 6
        );
    }

    #formatSpeedTag() {
        const sec = (this.#stageMs / 1000).toFixed(this.#stageMs % 1000 === 0 ? 0 : 1);
        return `Learning · ${sec}s/stage`;
    }

    /**
     * Advances cursor by strictly 1 stage (moving through review history first if reviewing).
     * Returns true if a stage is displayed; false if already at program end.
     */
    #advanceCursorOneStage() {
        if (this.#cursor.instrIdx === -1) {
            if (this.#cpu.isHalted()) return false;
            this.#executeCpuStep();
            this.#cursor = { instrIdx: 0, stage: 0 };
            return true;
        }

        if (this.#cursor.stage < 6) {
            this.#cursor.stage += 1;
            return true;
        }

        if (this.#cursor.instrIdx < this.#traceHistory.length - 1) {
            this.#cursor.instrIdx += 1;
            this.#cursor.stage = 0;
            return true;
        }

        if (!this.#cpu.isHalted()) {
            this.#executeCpuStep();
            this.#cursor = { instrIdx: this.#traceHistory.length - 1, stage: 0 };
            return true;
        }

        return false;
    }

    startLearning() {
        if (!this.#hasProgram || this.#status === 'Error' || this.#learningTimerId !== null || this.#runTimerId !== null) {
            return;
        }
        if (this.#atProgramEnd()) {
            return;
        }

        this.#hideToast();
        this.#pausedFrom = null;

        if (this.#cursor.instrIdx === -1) {
            try {
                this.#advanceCursorOneStage();
            } catch (err) {
                this.#clearAllTimers();
                this.#showToast(err.message);
                this.#setStatus('Error');
                return;
            }
        } else if (this.#cursor.stage >= 6 && !this.#atProgramEnd()) {
            try {
                this.#advanceCursorOneStage();
            } catch (err) {
                this.#clearAllTimers();
                this.#showToast(err.message);
                this.#setStatus('Error');
                return;
            }
        }

        this.#runLearningLoop();
    }

    #runLearningLoop() {
        const trace = this.#traceHistory[this.#cursor.instrIdx];
        if (!trace) return;

        const reviewing = this.#isReviewingHistory();
        this.#datapath.renderStageView(trace, this.#cursor.stage, {
            animateSubSteps: true,
            playbackLabel: this.#formatSpeedTag(),
            reviewMode: reviewing,
            lockStages: !reviewing
        });

        // If we reached Stage 7 (PC Update) of the last instruction, finish cleanly after displaying Stage 7
        const scheduleNext = () => {
            this.#learningTimerId = null;
            if (this.#atProgramEnd()) {
                this.#pausedFrom = null;
                this.#setStatus('Halted');
                this.#datapath.renderStageView(trace, 6, {
                    animateSubSteps: false,
                    playbackLabel: 'Completed',
                    reviewMode: false,
                    lockStages: false
                });
                return;
            }

            try {
                const moved = this.#advanceCursorOneStage();
                if (moved) {
                    this.#runLearningLoop();
                } else {
                    this.#pausedFrom = null;
                    this.#setStatus('Halted');
                }
            } catch (err) {
                this.#clearAllTimers();
                this.#showToast(err.message);
                this.#setStatus('Error');
            }
        };

        this.#learningTimerId = window.setTimeout(scheduleNext, this.#stageMs);
        this.#setStatus('Running');
    }

    nextStage() {
        if (!this.#hasProgram || this.#status === 'Error') {
            return false;
        }
        this.#clearAllTimers();
        if (this.#atProgramEnd()) {
            return false;
        }

        try {
            const moved = this.#advanceCursorOneStage();
            if (!moved) {
                this.#setStatus('Halted');
                return false;
            }
        } catch (err) {
            this.#clearAllTimers();
            this.#showToast(err.message);
            this.#setStatus('Error');
            return false;
        }

        const trace = this.#traceHistory[this.#cursor.instrIdx];
        const reviewing = this.#isReviewingHistory();
        const doneNow = this.#atProgramEnd();
        this.#pausedFrom = doneNow ? null : 'learning';

        this.#datapath.renderStageView(trace, this.#cursor.stage, {
            animateSubSteps: true,
            playbackLabel: doneNow ? 'Completed' : 'Paused',
            reviewMode: reviewing,
            lockStages: !doneNow && !reviewing
        });
        this.#setStatus(doneNow ? 'Halted' : 'Paused');
        return true;
    }

    /**
     * Alias preserved for F11 / tests.
     */
    stepStage() {
        return this.nextStage();
    }

    previousStage() {
        if (!this.#hasProgram || this.#status === 'Error' || this.#cursor.instrIdx < 0) {
            return false;
        }
        if (this.#cursor.instrIdx === 0 && this.#cursor.stage === 0) {
            return false;
        }

        this.#clearAllTimers();
        this.#datapath.pauseVisualAnimations();

        if (this.#cursor.stage > 0) {
            this.#cursor.stage -= 1;
        } else if (this.#cursor.instrIdx > 0) {
            this.#cursor.instrIdx -= 1;
            this.#cursor.stage = 6;
        }

        this.#pausedFrom = 'learning';
        const trace = this.#traceHistory[this.#cursor.instrIdx];
        const reviewing = this.#isReviewingHistory();
        this.#datapath.renderStageView(trace, this.#cursor.stage, {
            animateSubSteps: false,
            playbackLabel: 'Paused',
            reviewMode: reviewing || this.#cursor.stage < 6,
            lockStages: !reviewing
        });
        this.#setStatus('Paused');
        return true;
    }

    restartInstruction() {
        if (!this.#hasProgram || this.#status === 'Error' || this.#cursor.instrIdx < 0) {
            return false;
        }
        this.#clearAllTimers();
        this.#datapath.pauseVisualAnimations();
        this.#cursor.stage = 0;
        this.#pausedFrom = 'learning';

        const trace = this.#traceHistory[this.#cursor.instrIdx];
        const reviewing = this.#isReviewingHistory();
        this.#datapath.renderStageView(trace, 0, {
            animateSubSteps: true,
            playbackLabel: 'Paused',
            reviewMode: reviewing,
            lockStages: !reviewing
        });
        this.#setStatus('Paused');
        return true;
    }

    stepOnce({ fromRun = false } = {}) {
        if (!this.#hasProgram || this.#status === 'Error') {
            return false;
        }
        if (!fromRun) {
            this.#clearAllTimers();
        }

        if (this.#hasPendingStages()) {
            this.#cursor = { instrIdx: this.#traceHistory.length - 1, stage: 6 };
            const trace = this.#traceHistory[this.#cursor.instrIdx];
            this.#pausedFrom = null;
            this.#datapath.renderCompletedView(trace, { animateQuick: false });
            this.#setStatus(this.#cpu.isHalted() ? 'Halted' : fromRun ? 'Running' : 'Paused');
            return true;
        }

        if (this.#cpu.isHalted()) {
            return false;
        }

        try {
            const { trace } = this.#executeCpuStep();
            this.#cursor = { instrIdx: this.#traceHistory.length - 1, stage: 6 };
            this.#pausedFrom = null;
            this.#datapath.renderCompletedView(trace, { animateQuick: !fromRun });

            if (trace.haltedAfter) {
                this.#clearAllTimers();
                this.#setStatus('Halted');
            } else if (!fromRun) {
                this.#setStatus('Paused');
            } else {
                this.#setStatus('Running');
            }
            return true;
        } catch (err) {
            this.#clearAllTimers();
            this.#showToast(err.message);
            this.#setStatus('Error');
            return false;
        }
    }

    run() {
        if (!this.#hasProgram || this.#status === 'Error' || this.#runTimerId !== null || this.#learningTimerId !== null) {
            return;
        }

        if (this.#hasPendingStages()) {
            this.#cursor = { instrIdx: this.#traceHistory.length - 1, stage: 6 };
            this.#datapath.renderCompletedView(this.#traceHistory[this.#cursor.instrIdx], { animateQuick: false });
        }
        if (this.#cpu.isHalted()) {
            this.#pausedFrom = null;
            this.#setStatus('Halted');
            return;
        }

        this.#hideToast();
        this.#pausedFrom = null;
        this.#setStatus('Running');

        const runInterval = Math.max(90, Math.min(800, Math.round(this.#stageMs * 0.2)));
        const tick = () => {
            if (this.#status !== 'Running') return;
            if (this.#cpu.getSnapshot().cycleCount >= MAX_RUN_CYCLES) {
                this.#clearAllTimers();
                this.#showToast(`Infinite loop stopped after ${MAX_RUN_CYCLES} steps.`);
                this.#bus.emit('cpu:run-stopped', { stoppedByLimit: true });
                this.#pausedFrom = 'run';
                this.#setStatus('Paused');
                return;
            }
            const ok = this.stepOnce({ fromRun: true });
            if (ok && this.#status === 'Running' && !this.#cpu.isHalted()) {
                this.#runTimerId = window.setTimeout(tick, runInterval);
            }
        };

        this.#runTimerId = window.setTimeout(tick, 0);
    }

    pause() {
        const wasLearning = this.#learningTimerId !== null;
        const wasRun = this.#runTimerId !== null;
        this.#clearAllTimers();
        this.#datapath.pauseVisualAnimations();
        if (wasLearning) {
            this.#pausedFrom = 'learning';
        } else if (wasRun) {
            this.#pausedFrom = 'run';
        }
        if (wasLearning || wasRun || this.#status === 'Running') {
            this.#setStatus(this.#atProgramEnd() ? 'Halted' : 'Paused');
        }
    }

    resume() {
        if (!this.#hasProgram || this.#status === 'Error' || this.#learningTimerId !== null || this.#runTimerId !== null) {
            return;
        }
        if (this.#pausedFrom === 'run') {
            this.run();
            return;
        }
        if (this.#atProgramEnd()) {
            this.#setStatus('Halted');
            return;
        }
        this.#pausedFrom = null;
        this.#hideToast();
        try {
            if (this.#advanceCursorOneStage()) {
                this.#runLearningLoop();
            } else {
                this.#setStatus('Halted');
            }
        } catch (err) {
            this.#clearAllTimers();
            this.#showToast(err.message);
            this.#setStatus('Error');
        }
    }

    reset() {
        this.#clearAllTimers();
        this.#datapath.pauseVisualAnimations();
        this.#hideToast();
        if (!this.#hasProgram) return;
        this.#traceHistory = [];
        this.#cursor = { instrIdx: -1, stage: 6 };
        this.#pausedFrom = null;
        this.#cpu.reset();
        this.#bus.emit('cpu:reset', { snapshot: this.#cpu.getSnapshot() });
        this.#setStatus('Ready');
    }

    #clearAllTimers() {
        if (this.#runTimerId !== null) {
            window.clearTimeout(this.#runTimerId);
            this.#runTimerId = null;
        }
        if (this.#learningTimerId !== null) {
            window.clearTimeout(this.#learningTimerId);
            this.#learningTimerId = null;
        }
    }

    #setStatus(status) {
        this.#status = status;
        const snapshot = this.#cpu.getSnapshot();
        const isAutoActive = this.#learningTimerId !== null || this.#runTimerId !== null;
        const canPrevStage = this.#cursor.instrIdx > 0 || (this.#cursor.instrIdx === 0 && this.#cursor.stage > 0);
        const canRestartInstr = this.#cursor.instrIdx >= 0;
        const isReviewing = this.#isReviewingHistory();
        const canResume = !isAutoActive && this.#pausedFrom !== null && !this.#atProgramEnd();

        this.#bus.emit('cpu:status', {
            status,
            hasProgram: this.#hasProgram,
            hasPendingStages: this.#hasPendingStages(),
            canPrevStage,
            canRestartInstr,
            canResume,
            isReviewing,
            isAutoActive,
            cpuHalted: this.#cpu.isHalted(),
            cycleCount: snapshot.cycleCount
        });
    }

    #showToast(msg) {
        this.#runtimeToastEl.textContent = msg;
        this.#runtimeToastEl.hidden = false;
    }

    #hideToast() {
        this.#runtimeToastEl.hidden = true;
    }

    #openModal(title, renderFn) {
        this.#modalTitleEl.textContent = title;
        this.#modalBodyEl.innerHTML = '';
        renderFn(this.#modalBodyEl);
        this.#modalEl.hidden = false;
        document.getElementById('modal-close-btn').focus();
    }

    #closeModal() {
        this.#modalEl.hidden = true;
    }

    #openConverterModal() {
        this.#openModal('Number Converter (32-bit)', (body) => {
            body.innerHTML = `
                <div class="conv-grid">
                    <label><span>Signed Decimal</span><input id="conv-dec" class="mono" type="text" value="0"></label>
                    <label><span>Unsigned Decimal</span><input id="conv-uns" class="mono" type="text" value="0"></label>
                    <label><span>Hex (32-bit)</span><input id="conv-hex" class="mono" type="text" value="0x00000000"></label>
                    <label><span>Binary (32-bit)</span><input id="conv-bin" class="mono" type="text" value="0000 0000 0000 0000 0000 0000 0000 0000"></label>
                    <p id="conv-err" class="modal-msg" hidden></p>
                </div>
            `;
            const dec = body.querySelector('#conv-dec');
            const uns = body.querySelector('#conv-uns');
            const hex = body.querySelector('#conv-hex');
            const bin = body.querySelector('#conv-bin');
            const err = body.querySelector('#conv-err');

            const updateFrom = (sourceEl, kind) => {
                const parsed = parseNumberInput(sourceEl.value, kind);
                if (!parsed.ok) {
                    err.textContent = parsed.error;
                    err.hidden = false;
                    return;
                }
                err.hidden = true;
                if (sourceEl !== dec) dec.value = parsed.signed;
                if (sourceEl !== uns) uns.value = parsed.unsigned;
                if (sourceEl !== hex) hex.value = parsed.hex;
                if (sourceEl !== bin) bin.value = parsed.bin;
            };

            dec.addEventListener('input', () => updateFrom(dec, 'dec'));
            uns.addEventListener('input', () => updateFrom(uns, 'unsigned'));
            hex.addEventListener('input', () => updateFrom(hex, 'hex'));
            bin.addEventListener('input', () => updateFrom(bin, 'bin'));
            window.setTimeout(() => dec.focus(), 0);
        });
    }

    #openSaveModal() {
        this.#openModal('Save Program', (body) => {
            const form = document.createElement('form');
            form.className = 'modal-form';
            const input = document.createElement('input');
            input.type = 'text';
            input.placeholder = 'Program name';
            input.required = true;
            input.setAttribute('aria-label', 'Program name');

            const msg = document.createElement('p');
            msg.className = 'modal-msg';
            msg.hidden = true;

            const saveBtn = document.createElement('button');
            saveBtn.type = 'submit';
            saveBtn.className = 'btn btn-primary';
            saveBtn.textContent = 'Save';

            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const res = saveUserProgram({ name: input.value, code: this.#editor.getCode() });
                if (!res.ok) {
                    msg.textContent = res.error;
                    msg.hidden = false;
                    return;
                }
                this.#closeModal();
            });

            form.append(input, msg, saveBtn);
            body.appendChild(form);
            window.setTimeout(() => input.focus(), 0);
        });
    }

    #openSavedProgramsModal() {
        this.#openModal('My Programs', (body) => {
            const render = () => {
                body.innerHTML = '';
                const programs = loadSavedPrograms();
                if (programs.length === 0) {
                    const p = document.createElement('p');
                    p.className = 'modal-muted';
                    p.textContent = 'No saved programs yet. Use File → Save.';
                    body.appendChild(p);
                    return;
                }

                for (const prog of programs) {
                    const row = document.createElement('div');
                    row.className = 'saved-row';
                    const name = document.createElement('span');
                    name.textContent = prog.name;

                    const btns = document.createElement('div');
                    btns.className = 'saved-row-actions';

                    const loadBtn = document.createElement('button');
                    loadBtn.type = 'button';
                    loadBtn.className = 'btn btn-small btn-primary';
                    loadBtn.textContent = 'Load';
                    loadBtn.addEventListener('click', () => {
                        this.#editor.setCode(prog.code);
                        this.assembleAndLoad();
                        this.#closeModal();
                    });

                    const delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.className = 'btn btn-small';
                    delBtn.textContent = 'Delete';
                    delBtn.addEventListener('click', () => {
                        deleteUserProgram(prog.id);
                        render();
                    });

                    btns.append(loadBtn, delBtn);
                    row.append(name, btns);
                    body.appendChild(row);
                }
            };
            render();
        });
    }

    #openInstructionGuideModal() {
        this.#openModal('Instruction Guide', (body) => {
            const table = document.createElement('table');
            table.className = 'modal-table';
            for (const item of INSTRUCTION_GUIDE) {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td class="mono">${item.op}</td><td>${item.desc}</td>`;
                table.appendChild(tr);
            }
            body.appendChild(table);
        });
    }

    #openShortcutsModal() {
        this.#openModal('Keyboard Shortcuts', (body) => {
            const table = document.createElement('table');
            table.className = 'modal-table';
            for (const s of KEYBOARD_SHORTCUTS) {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td><kbd>${s.keys}</kbd></td><td>${s.action}</td>`;
                table.appendChild(tr);
            }
            body.appendChild(table);
        });
    }

    #openAboutModal() {
        this.#openModal('About MIPS Simulator', (body) => {
            const intro = document.createElement('p');
            intro.className = 'modal-muted';
            intro.textContent = '32-bit Single-Cycle MIPS Processor Simulator for Computer Architecture students.';
            const ul = document.createElement('ul');
            ul.className = 'modal-list';
            for (const item of ABOUT_LIMITATIONS) {
                const li = document.createElement('li');
                li.textContent = item;
                ul.appendChild(li);
            }
            body.append(intro, ul);
        });
    }
}

function bootApp() {
    try {
        new AppController();
    } catch (err) {
        const toast = document.getElementById('runtime-toast');
        if (toast) {
            toast.textContent = `Startup error: ${err?.message || err}`;
            toast.hidden = false;
        }
        console.error(err);
    }
}

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootApp);
} else {
    bootApp();
}
