import { formatAll, formatValue } from './numberFormat.js';

const COMMON_REGISTERS = new Set([
    '$zero', '$v0', '$a0',
    '$t0', '$t1', '$t2', '$t3', '$t4', '$t5', '$t6', '$t7', '$t8', '$t9',
    '$s0', '$s1', '$s2', '$s3', '$s4', '$s5', '$s6', '$s7',
    '$sp', '$ra'
]);

/**
 * Registers tab inside the right-hand 4-tab card.
 * Uses global numberFormat.js, flashes changed registers in --warning,
 * and shows all formats on hover.
 */
export class RegistersTab {
    #tbody;
    #showAllToggle;
    #formatMode = 'dec';
    #showAll = false;
    #latestRegisters = [];
    #changedSet = new Set();

    constructor({ tbody, showAllToggle }, bus, { initialFormat = 'dec' } = {}) {
        this.#tbody = tbody;
        this.#showAllToggle = showAllToggle;
        this.#formatMode = initialFormat;

        this.#showAllToggle.addEventListener('change', () => {
            this.#showAll = this.#showAllToggle.checked;
            this.#render();
        });

        bus.on('program:loaded', ({ snapshot }) => {
            this.#changedSet = new Set();
            this.#latestRegisters = snapshot.registers;
            this.#render();
        });

        bus.on('cpu:reset', ({ snapshot }) => {
            this.#changedSet = new Set();
            this.#latestRegisters = snapshot.registers;
            this.#render();
        });

        bus.on('cpu:step', ({ trace, snapshot }) => {
            this.#changedSet = new Set(trace.changes.registers.map((r) => r.index));
            this.#latestRegisters = snapshot.registers;
            this.#render();
        });

        bus.on('ui:highlight-register', ({ index }) => {
            this.#changedSet = index !== null && index !== undefined ? new Set([index]) : new Set();
            this.#render();
        });
    }

    setFormat(mode) {
        this.#formatMode = mode;
        this.#changedSet = new Set();
        this.#render();
    }

    #render() {
        const list = this.#showAll
            ? this.#latestRegisters
            : this.#latestRegisters.filter((r) => COMMON_REGISTERS.has(r.name));

        this.#tbody.innerHTML = '';

        for (const reg of list) {
            const tr = document.createElement('tr');
            if (reg.value !== 0) {
                tr.classList.add('is-nonzero');
            }
            if (this.#changedSet.has(reg.index)) {
                tr.classList.add('flash-warning');
            }
            tr.title = formatAll(reg.value).tooltip;

            const nameTd = document.createElement('td');
            nameTd.className = 'col-name mono';
            nameTd.textContent = reg.name;

            const valTd = document.createElement('td');
            valTd.className = `col-val mono${this.#formatMode === 'bin' ? ' is-bin' : ''}`;
            valTd.textContent = formatValue(reg.value, this.#formatMode, { compact: true });

            tr.append(nameTd, valTd);
            this.#tbody.appendChild(tr);
        }
    }
}
