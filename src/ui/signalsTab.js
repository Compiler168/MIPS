import { formatAll, formatValue } from './numberFormat.js';

const SIGNAL_KEYS = [
    'RegDst',
    'ALUSrc',
    'MemtoReg',
    'RegWrite',
    'MemRead',
    'MemWrite',
    'Branch',
    'ALUOp',
    'ALUControl'
];

/**
 * Signals tab inside the right-hand 4-tab card.
 * Displays the 9 control signals plus live ALU inputs, operation, result, and Zero flag.
 */
export class SignalsTab {
    #listEl;
    #aluOpEl;
    #aluAEl;
    #aluBEl;
    #aluResEl;
    #aluZeroEl;
    #pills = new Map();
    #numberFormat = 'dec';
    #latestTrace = null;

    constructor(elements, bus, { initialFormat = 'dec' } = {}) {
        this.#listEl = elements.listEl;
        this.#aluOpEl = elements.aluOpEl;
        this.#aluAEl = elements.aluAEl;
        this.#aluBEl = elements.aluBEl;
        this.#aluResEl = elements.aluResEl;
        this.#aluZeroEl = elements.aluZeroEl;
        this.#numberFormat = initialFormat;

        this.#build();
        this.#renderIdle();

        bus.on('program:loaded', () => this.#renderIdle());
        bus.on('cpu:reset', () => this.#renderIdle());
        bus.on('cpu:step', ({ trace }) => this.#renderTrace(trace));
    }

    setFormat(mode) {
        this.#numberFormat = mode;
        if (this.#latestTrace) {
            this.#renderAlu(this.#latestTrace);
        }
    }

    #build() {
        this.#listEl.innerHTML = '';
        for (const key of SIGNAL_KEYS) {
            const row = document.createElement('div');
            row.className = 'signal-row';

            const name = document.createElement('span');
            name.className = 'signal-label mono';
            name.textContent = key;

            const pill = document.createElement('span');
            pill.className = 'signal-pill is-idle mono';
            pill.textContent = '—';

            row.append(name, pill);
            this.#listEl.appendChild(row);
            this.#pills.set(key, pill);
        }
    }

    #renderIdle() {
        this.#latestTrace = null;
        for (const pill of this.#pills.values()) {
            pill.className = 'signal-pill is-idle mono';
            pill.textContent = '—';
        }
        this.#aluOpEl.textContent = '—';
        this.#aluAEl.textContent = '—';
        this.#aluBEl.textContent = '—';
        this.#aluResEl.textContent = '—';
        this.#aluZeroEl.textContent = '—';
    }

    #renderTrace(trace) {
        this.#latestTrace = trace;
        const sig = trace.controlSignals;

        for (const key of SIGNAL_KEYS) {
            const val = sig[key];
            const pill = this.#pills.get(key);

            if (key === 'ALUOp' || key === 'ALUControl') {
                pill.className = 'signal-pill is-code mono';
                pill.textContent = String(val);
            } else if (val === 'X') {
                pill.className = 'signal-pill is-dontcare mono';
                pill.textContent = 'X';
            } else if (val === 1) {
                pill.className = 'signal-pill is-on mono';
                pill.textContent = 'ON · 1';
            } else {
                pill.className = 'signal-pill is-off mono';
                pill.textContent = 'OFF · 0';
            }
        }

        this.#renderAlu(trace);
    }

    #renderAlu(trace) {
        const { alu } = trace;
        const fmt = (v) => formatValue(v, this.#numberFormat, { compact: true });
        this.#aluOpEl.textContent = `${alu.operation} (${alu.aluControl})`;
        this.#aluAEl.textContent = fmt(alu.inputA);
        this.#aluAEl.title = formatAll(alu.inputA).tooltip;
        this.#aluBEl.textContent = fmt(alu.inputB);
        this.#aluBEl.title = formatAll(alu.inputB).tooltip;
        this.#aluResEl.textContent = fmt(alu.result);
        this.#aluResEl.title = formatAll(alu.result).tooltip;
        this.#aluZeroEl.textContent = alu.zero ? '1 (True)' : '0 (False)';
    }
}
