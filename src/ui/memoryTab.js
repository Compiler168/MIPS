import { WORD_SIZE_BYTES } from '../cpu/constants.js';
import { decodeInstruction } from '../cpu/decoder.js';
import { formatAddress, formatAll, formatMachineCode, formatValue } from './numberFormat.js';

/**
 * Memory tab inside the right-hand 4-tab card.
 * Supports Instructions | Data switch, global numberFormat, machine bit-fields in binary mode,
 * and address jump input.
 */
export class MemoryTab {
    #switchButtons;
    #tbody;
    #scrollEl;
    #jumpInput;
    #jumpBtn;
    #jumpErrEl;

    #mode = 'imem';
    #numberFormat = 'dec';
    #sourceByAddr = new Map();
    #snapshot = null;
    #changedAddrs = new Set();
    #rowsByAddr = new Map();

    constructor(elements, bus, { initialFormat = 'dec' } = {}) {
        this.#switchButtons = elements.switchButtons;
        this.#tbody = elements.tbody;
        this.#scrollEl = elements.scrollEl;
        this.#jumpInput = elements.jumpInput;
        this.#jumpBtn = elements.jumpBtn;
        this.#jumpErrEl = elements.jumpErrEl;
        this.#numberFormat = initialFormat;

        for (const btn of this.#switchButtons) {
            btn.addEventListener('click', () => {
                const next = btn.dataset.memMode;
                if (!next || next === this.#mode) return;
                this.#mode = next;
                for (const b of this.#switchButtons) {
                    const active = b.dataset.memMode === next;
                    b.classList.toggle('is-active', active);
                    b.setAttribute('aria-pressed', String(active));
                }
                this.#clearJumpErr();
                this.#render();
            });
        }

        this.#jumpBtn.addEventListener('click', () => this.#handleJump());
        this.#jumpInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.#handleJump();
        });
        this.#jumpInput.addEventListener('input', () => this.#clearJumpErr());

        bus.on('program:loaded', ({ instructions, snapshot }) => {
            this.#sourceByAddr.clear();
            for (const instr of instructions) {
                this.#sourceByAddr.set(instr.address, instr.source);
            }
            this.#changedAddrs = new Set();
            this.#snapshot = snapshot;
            this.#render();
        });

        bus.on('cpu:reset', ({ snapshot }) => {
            this.#changedAddrs = new Set();
            this.#snapshot = snapshot;
            this.#render();
        });

        bus.on('cpu:step', ({ trace, snapshot }) => {
            this.#changedAddrs = new Set(trace.changes.memory.map((m) => m.address));
            this.#snapshot = snapshot;
            this.#render();
        });
    }

    setFormat(mode) {
        this.#numberFormat = mode;
        this.#changedAddrs = new Set();
        this.#render();
    }

    #render() {
        if (!this.#snapshot) return;
        this.#tbody.innerHTML = '';
        this.#rowsByAddr.clear();

        if (this.#mode === 'imem') {
            const pcAddr = this.#snapshot.pc.value;
            const halted = this.#snapshot.halted;
            const rows = this.#snapshot.instructionMemory.filter(
                (w) => this.#sourceByAddr.has(w.address) || w.value !== 0
            );
            const list = rows.length > 0 ? rows : this.#snapshot.instructionMemory.slice(0, 16);

            for (const word of list) {
                const tr = document.createElement('tr');
                if (!halted && word.address === pcAddr) {
                    tr.classList.add('is-current-pc');
                }
                const src = this.#sourceByAddr.get(word.address);
                let decoded = null;
                if (word.value !== 0 || src) {
                    try { decoded = decodeInstruction(word.value); } catch {}
                }
                const mc = formatMachineCode(word.value, decoded, this.#numberFormat);

                const addrTd = document.createElement('td');
                addrTd.className = 'col-addr mono';
                addrTd.textContent = formatAddress(word.address, this.#numberFormat, { compact: true });
                addrTd.title = formatAddress(word.address, this.#numberFormat);

                const valTd = document.createElement('td');
                valTd.className = 'col-val mono';
                valTd.textContent = this.#numberFormat === 'bin' && decoded
                    ? `${mc.hex} · ${mc.fields}`
                    : (src ? `${mc.hex} · ${src}` : mc.hex);
                valTd.title = src ? `${src} | ${mc.fields}` : mc.fields;

                tr.append(addrTd, valTd);
                this.#tbody.appendChild(tr);
                this.#rowsByAddr.set(word.address, tr);
            }
            return;
        }

        // Data memory (all 256 words so address jump works anywhere)
        for (const word of this.#snapshot.dataMemory) {
            const tr = document.createElement('tr');
            if (word.value !== 0) tr.classList.add('is-nonzero');
            if (this.#changedAddrs.has(word.address)) tr.classList.add('flash-warning');
            tr.title = formatAll(word.value).tooltip;

            const addrTd = document.createElement('td');
            addrTd.className = 'col-addr mono';
            addrTd.textContent = formatAddress(word.address, this.#numberFormat, { compact: true });
            addrTd.title = formatAddress(word.address, this.#numberFormat);

            const valTd = document.createElement('td');
            valTd.className = `col-val mono${this.#numberFormat === 'bin' ? ' is-bin' : ''}`;
            valTd.textContent = formatValue(word.value, this.#numberFormat, { compact: true });

            tr.append(addrTd, valTd);
            this.#tbody.appendChild(tr);
            this.#rowsByAddr.set(word.address, tr);
        }
    }

    #handleJump() {
        const raw = this.#jumpInput.value.trim();
        if (!raw) {
            this.#showJumpErr('Enter an address like 4 or 0x04.');
            return;
        }
        const addr = /^0x([0-9a-f]+)$/i.test(raw)
            ? Number.parseInt(raw, 16)
            : /^\d+$/.test(raw)
                ? Number.parseInt(raw, 10)
                : Number.NaN;

        const maxAddr = ((this.#snapshot?.dataMemory.length || 256) - 1) * WORD_SIZE_BYTES;
        if (!Number.isInteger(addr) || addr < 0 || addr > maxAddr) {
            this.#showJumpErr(`Use address 0 to ${maxAddr}.`);
            return;
        }
        if (addr % WORD_SIZE_BYTES !== 0) {
            this.#showJumpErr('Address must be divisible by 4.');
            return;
        }

        const row = this.#rowsByAddr.get(addr);
        if (!row) {
            this.#showJumpErr('Address not in current view.');
            return;
        }
        this.#clearJumpErr();
        const cTop = this.#scrollEl.getBoundingClientRect().top;
        const rTop = row.getBoundingClientRect().top;
        this.#scrollEl.scrollTo({ top: Math.max(0, rTop - cTop + this.#scrollEl.scrollTop - 32), behavior: 'smooth' });
        row.classList.remove('flash-warning');
        void row.offsetWidth;
        row.classList.add('flash-warning');
    }

    #showJumpErr(msg) {
        this.#jumpErrEl.textContent = msg;
        this.#jumpErrEl.hidden = false;
    }

    #clearJumpErr() {
        this.#jumpErrEl.hidden = true;
    }
}
