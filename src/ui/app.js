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
    #delayMs = 450;
    #numberFormat = 'dec';
    #animationEnabled = true;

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

        const speedSlider = document.getElementById('speed-slider');
        if (typeof settings.speedSliderValue === 'number') {
            speedSlider.value = String(settings.speedSliderValue);
        }

        this.#controls = new Controls(
            {
                assembleBtn: document.getElementById('btn-assemble'),
                runBtn: document.getElementById('btn-run'),
                pauseBtn: document.getElementById('btn-pause'),
                stepBtn: document.getElementById('btn-step'),
                stepStageBtn: document.getElementById('btn-step-stage'),
                resetBtn: document.getElementById('btn-reset'),
                speedSlider
            },
            this.#bus,
            {
                onAssemble: () => this.assembleAndLoad(),
                onRun: () => this.run(),
                onPause: () => this.pause(),
                onStep: () => this.stepOnce(),
                onStepStage: () => this.stepStage(),
                onReset: () => this.reset(),
                onSpeedChange: (delayMs, rawSlider) => {
                    this.#delayMs = delayMs;
                    this.#datapath.setDelayMs(delayMs);
                    saveSettings({ speedSliderValue: rawSlider });
                }
            }
        );
        this.#delayMs = this.#controls.getDelayMs();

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
                whatHappenedEl: document.getElementById('what-happened-text')
            },
            this.#bus,
            { initialAnimation: this.#animationEnabled, initialFormat: this.#numberFormat }
        );
        this.#datapath.setDelayMs(this.#delayMs);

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
                if (this.#status === 'Running') {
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
                this.stepStage();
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
        this.#stopTimer();
        this.#hideToast();

        const code = this.#editor.getCode();
        const { instructions, errors } = this.#assembler.assemble(code);

        if (errors.length > 0) {
            this.#hasProgram = false;
            this.#bus.emit('assembler:error', { errors });
            this.#setStatus('Error');
            return false;
        }

        if (instructions.length === 0) {
            this.#hasProgram = false;
            this.#bus.emit('assembler:error', {
                errors: [{ line: 1, message: 'Add at least one MIPS instruction first.' }]
            });
            this.#setStatus('Error');
            return false;
        }

        this.#cpu.loadProgram(instructions);
        this.#hasProgram = true;
        this.#bus.emit('program:loaded', { instructions, snapshot: this.#cpu.getSnapshot() });
        this.#setStatus('Ready');
        return true;
    }

    stepOnce({ stageByStage = false } = {}) {
        if (!this.#hasProgram || this.#status === 'Error') {
            return false;
        }

        if (stageByStage && this.#runTimerId === null && this.#datapath.advanceStageIfPending()) {
            const pending = this.#datapath.hasPendingStages();
            this.#setStatus(this.#cpu.isHalted() && !pending ? 'Halted' : 'Paused');
            return true;
        }

        if (this.#cpu.isHalted()) {
            return false;
        }

        try {
            const trace = this.#cpu.step();
            const snapshot = this.#cpu.getSnapshot();
            this.#bus.emit('cpu:step', { trace, snapshot, stageByStage });

            const pending = this.#datapath.hasPendingStages();
            if (trace.haltedAfter && !pending) {
                this.#stopTimer();
                this.#setStatus('Halted');
            } else if (this.#runTimerId === null) {
                this.#setStatus('Paused');
            } else {
                this.#setStatus('Running');
            }
            return true;
        } catch (err) {
            this.#stopTimer();
            this.#showToast(err.message);
            this.#setStatus('Error');
            return false;
        }
    }

    stepStage() {
        if (this.#runTimerId !== null) return false;
        return this.stepOnce({ stageByStage: true });
    }

    run() {
        if (!this.#hasProgram || this.#cpu.isHalted() || this.#status === 'Error' || this.#runTimerId !== null) {
            return;
        }

        this.#hideToast();
        this.#setStatus('Running');

        const tick = () => {
            if (this.#status !== 'Running') return;
            if (this.#cpu.getSnapshot().cycleCount >= MAX_RUN_CYCLES) {
                this.#stopTimer();
                this.#showToast(`Infinite loop stopped after ${MAX_RUN_CYCLES} steps.`);
                this.#bus.emit('cpu:run-stopped', { stoppedByLimit: true });
                this.#setStatus('Paused');
                return;
            }
            const ok = this.stepOnce({ stageByStage: false });
            if (ok && this.#status === 'Running' && !this.#cpu.isHalted()) {
                this.#runTimerId = window.setTimeout(tick, this.#delayMs);
            }
        };

        this.#runTimerId = window.setTimeout(tick, 0);
    }

    pause() {
        this.#stopTimer();
        if (this.#status === 'Running') {
            this.#setStatus(this.#cpu.isHalted() ? 'Halted' : 'Paused');
        }
    }

    reset() {
        this.#stopTimer();
        this.#hideToast();
        if (!this.#hasProgram) return;
        this.#cpu.reset();
        this.#bus.emit('cpu:reset', { snapshot: this.#cpu.getSnapshot() });
        this.#setStatus('Ready');
    }

    #stopTimer() {
        if (this.#runTimerId !== null) {
            window.clearTimeout(this.#runTimerId);
            this.#runTimerId = null;
        }
    }

    #setStatus(status) {
        this.#status = status;
        const snapshot = this.#cpu.getSnapshot();
        this.#bus.emit('cpu:status', {
            status,
            hasProgram: this.#hasProgram,
            hasPendingStages: this.#datapath.hasPendingStages(),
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
