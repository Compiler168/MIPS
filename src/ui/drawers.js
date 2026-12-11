import { formatAddress, formatValue } from './numberFormat.js';

function formatChanges(trace, mode) {
    const fmt = (v) => formatValue(v, mode, { compact: true });
    const fmtAddr = (a) => formatAddress(a, mode, { compact: true });
    const regs = trace.changes.registers.map((r) => `${r.name}: ${fmt(r.oldValue)}→${fmt(r.newValue)}`);
    const mems = trace.changes.memory.map((m) => `M[${fmtAddr(m.address)}]: ${fmt(m.oldValue)}→${fmt(m.newValue)}`);
    return [...regs, ...mems].join(', ') || '—';
}

function csvEscape(val) {
    const s = String(val ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Slide-up History Drawer (hidden by default, opened from View > History).
 * Displays executed instructions newest-first using the global numberFormat.
 */
export class Drawers {
    #historyDrawer;
    #historyTbody;
    #exportTxtBtn;
    #exportCsvBtn;
    #clearHistoryBtn;
    #entries = [];
    #numberFormat = 'dec';
    #onStateChange;

    constructor(elements, bus, { initialFormat = 'dec', onStateChange } = {}) {
        this.#historyDrawer = elements.historyDrawer;
        this.#historyTbody = elements.historyTbody;
        this.#exportTxtBtn = elements.exportTxtBtn;
        this.#exportCsvBtn = elements.exportCsvBtn;
        this.#clearHistoryBtn = elements.clearHistoryBtn;
        this.#numberFormat = initialFormat;
        this.#onStateChange = onStateChange;

        elements.historyCloseBtn.addEventListener('click', () => this.setHistoryOpen(false));
        this.#clearHistoryBtn.addEventListener('click', () => this.clearHistory());
        this.#exportTxtBtn.addEventListener('click', () => this.exportHistory('txt'));
        this.#exportCsvBtn.addEventListener('click', () => this.exportHistory('csv'));

        bus.on('program:loaded', () => this.clearHistory());
        bus.on('cpu:reset', () => this.clearHistory());
        bus.on('cpu:step', ({ trace }) => {
            this.#entries.unshift(trace);
            this.#renderHistory();
        });
    }

    setFormat(mode) {
        this.#numberFormat = mode;
        this.#renderHistory();
    }

    isHistoryOpen() {
        return !this.#historyDrawer.hidden;
    }

    setHistoryOpen(open) {
        this.#historyDrawer.hidden = !open;
        this.#onStateChange?.();
    }

    toggleHistory() {
        this.setHistoryOpen(!this.isHistoryOpen());
    }

    clearHistory() {
        this.#entries = [];
        this.#renderHistory();
    }

    exportHistory(format = 'txt') {
        if (this.#entries.length === 0) return;

        const ordered = [...this.#entries].reverse();
        let content;
        let mime;

        if (format === 'csv') {
            const header = ['Cycle', 'PC', 'Instruction', 'MachineCode', 'ALUResult', 'Changes'];
            const rows = ordered.map((t) =>
                [
                    t.cycle,
                    formatAddress(t.pc, this.#numberFormat),
                    t.instruction.source || t.decoded.mnemonic,
                    t.instruction.hex,
                    formatValue(t.alu.result, this.#numberFormat),
                    formatChanges(t, this.#numberFormat)
                ]
                    .map(csvEscape)
                    .join(',')
            );
            content = [header.join(','), ...rows].join('\n');
            mime = 'text/csv;charset=utf-8';
        } else {
            content = ordered
                .map(
                    (t) =>
                        `#${t.cycle} ${formatAddress(t.pc, this.#numberFormat)} | ${t.instruction.source || t.decoded.mnemonic} | ALU=${formatValue(t.alu.result, this.#numberFormat)} | ${formatChanges(t, this.#numberFormat)}`
                )
                .join('\n');
            mime = 'text/plain;charset=utf-8';
        }

        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mips-history.${format}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    #renderHistory() {
        const hasEntries = this.#entries.length > 0;
        this.#exportTxtBtn.disabled = !hasEntries;
        this.#exportCsvBtn.disabled = !hasEntries;
        this.#clearHistoryBtn.disabled = !hasEntries;
        this.#historyTbody.innerHTML = '';

        if (!hasEntries) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 5;
            td.className = 'empty-cell';
            td.textContent = 'No executed instructions yet.';
            tr.appendChild(td);
            this.#historyTbody.appendChild(tr);
            return;
        }

        for (const t of this.#entries) {
            const tr = document.createElement('tr');
            for (const text of [
                String(t.cycle),
                formatAddress(t.pc, this.#numberFormat, { compact: true }),
                t.instruction.source || t.decoded.mnemonic,
                formatValue(t.alu.result, this.#numberFormat, { compact: true }),
                formatChanges(t, this.#numberFormat)
            ]) {
                const td = document.createElement('td');
                td.textContent = text;
                tr.appendChild(td);
            }
            this.#historyTbody.appendChild(tr);
        }
    }
}
