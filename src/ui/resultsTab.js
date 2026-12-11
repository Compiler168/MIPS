import { buildExecutionSummary } from '../cpu/summary.js';
import { formatAddress, formatAll, formatMachineCode, formatValue } from './numberFormat.js';

function summarizeStepResult(trace, mode) {
    const fmt = (v) => formatValue(v, mode, { compact: true });
    const fmtAddr = (a) => formatAddress(a, mode, { compact: true });

    if (trace.decoded.mnemonic === 'NOP') {
        return 'No-op';
    }
    if (trace.jump?.isJump) {
        return `Jump -> ${fmtAddr(trace.jump.target)}`;
    }
    if (trace.branch.isBranch) {
        return trace.branch.taken
            ? `Branch taken -> ${fmtAddr(trace.branch.target)}`
            : 'Branch not taken';
    }
    if (trace.memory.write) {
        return `Mem[${fmtAddr(trace.memory.address)}] = ${fmt(trace.memory.writeValue)}`;
    }
    if (trace.writeBack.enabled) {
        if (!trace.writeBack.written && trace.writeBack.register === 0) {
            return '$zero = 0 (ignored)';
        }
        return `${trace.writeBack.registerName} = ${fmt(trace.writeBack.value)}`;
    }
    return `ALU = ${fmt(trace.alu.result)}`;
}

function csvEscape(val) {
    const s = String(val ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Results tab inside the right-hand 4-tab card.
 * Shows Final Summary compact tables (Registers + Memory + Warnings),
 * non-overlapping Copy/Export toolbar, and scrollable executed instructions table.
 */
export class ResultsTab {
    #summaryBoxEl;
    #tbody;
    #detailBoxEl;
    #copyBtn;
    #exportTxtBtn;
    #exportCsvBtn;

    #traces = [];
    #latestSnapshot = null;
    #stoppedByLimit = false;
    #selectedCycle = null;
    #numberFormat = 'dec';

    constructor(elements, bus, { initialFormat = 'dec' } = {}) {
        this.#summaryBoxEl = elements.summaryBoxEl;
        this.#tbody = elements.tbody;
        this.#detailBoxEl = elements.detailBoxEl;
        this.#copyBtn = elements.copyBtn;
        this.#exportTxtBtn = elements.exportTxtBtn;
        this.#exportCsvBtn = elements.exportCsvBtn;
        this.#numberFormat = initialFormat;

        this.#copyBtn.addEventListener('click', () => this.#copyResults());
        this.#exportTxtBtn.addEventListener('click', () => this.#exportFile('txt'));
        this.#exportCsvBtn.addEventListener('click', () => this.#exportFile('csv'));

        bus.on('program:loaded', () => this.#reset());
        bus.on('cpu:reset', () => this.#reset());
        bus.on('cpu:step', ({ trace, snapshot }) => {
            this.#traces.push(trace);
            this.#latestSnapshot = snapshot;
            this.#render();
        });
        bus.on('cpu:run-stopped', ({ stoppedByLimit }) => {
            this.#stoppedByLimit = Boolean(stoppedByLimit);
            this.#renderSummary();
        });
        bus.on('cpu:status', ({ status }) => {
            if (status === 'Halted') {
                this.#renderSummary();
            }
        });
    }

    setFormat(mode) {
        this.#numberFormat = mode;
        this.#render();
    }

    #reset() {
        this.#traces = [];
        this.#latestSnapshot = null;
        this.#stoppedByLimit = false;
        this.#selectedCycle = null;
        this.#summaryBoxEl.hidden = true;
        this.#detailBoxEl.hidden = true;
        this.#render();
    }

    #render() {
        const has = this.#traces.length > 0;
        this.#copyBtn.disabled = !has;
        this.#exportTxtBtn.disabled = !has;
        this.#exportCsvBtn.disabled = !has;

        this.#tbody.innerHTML = '';

        if (!has) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 3;
            td.className = 'empty-cell';
            td.textContent = 'Run or Step to see results.';
            tr.appendChild(td);
            this.#tbody.appendChild(tr);
            return;
        }

        for (const trace of this.#traces) {
            const tr = document.createElement('tr');
            tr.className = 'result-row';
            if (trace.cycle === this.#selectedCycle) {
                tr.classList.add('is-selected');
            }
            tr.tabIndex = 0;

            const numTd = document.createElement('td');
            numTd.className = 'mono col-addr';
            numTd.textContent = String(trace.cycle);

            const instrTd = document.createElement('td');
            instrTd.className = 'mono';
            instrTd.textContent = trace.instruction.source || trace.decoded.mnemonic;

            const resTd = document.createElement('td');
            resTd.className = 'mono col-val';
            resTd.textContent = summarizeStepResult(trace, this.#numberFormat);

            tr.append(numTd, instrTd, resTd);

            const select = () => {
                this.#selectedCycle = trace.cycle;
                this.#renderDetail(trace);
                this.#render();
            };

            tr.addEventListener('click', select);
            tr.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    select();
                }
            });

            this.#tbody.appendChild(tr);
        }

        if (this.#latestSnapshot?.halted || this.#stoppedByLimit) {
            this.#renderSummary();
        }
        if (this.#selectedCycle !== null) {
            const sel = this.#traces.find((t) => t.cycle === this.#selectedCycle);
            if (sel) this.#renderDetail(sel);
        }
    }

    #renderSummary() {
        if (!this.#latestSnapshot || (!this.#latestSnapshot.halted && !this.#stoppedByLimit)) {
            this.#summaryBoxEl.hidden = true;
            return;
        }

        const summary = buildExecutionSummary({
            traces: this.#traces,
            snapshot: this.#latestSnapshot,
            stoppedByLimit: this.#stoppedByLimit
        });

        const fmt = (v) => formatValue(v, this.#numberFormat, { compact: true });
        const fmtAddr = (a) => formatAddress(a, this.#numberFormat, { compact: true });

        this.#summaryBoxEl.innerHTML = '';

        const title = document.createElement('div');
        title.className = 'summary-title';
        title.textContent = `Final Summary · ${summary.totalInstructions} instructions`;
        this.#summaryBoxEl.appendChild(title);

        const tablesWrap = document.createElement('div');
        tablesWrap.className = 'summary-tables';

        // Registers compact table
        const regCard = this.#buildMiniSummaryTable(
            'Registers',
            ['Register', 'Value'],
            summary.nonZeroRegisters.map((r) => ({
                col1: r.name,
                col2: fmt(r.value),
                tooltip: formatAll(r.value).tooltip
            })),
            'All 0'
        );

        // Memory compact table
        const memCard = this.#buildMiniSummaryTable(
            'Memory',
            ['Address', 'Value'],
            summary.nonZeroMemory.map((m) => ({
                col1: fmtAddr(m.address),
                col2: fmt(m.value),
                tooltip: `${formatAddress(m.address, this.#numberFormat)}: ${formatAll(m.value).tooltip}`
            })),
            'All 0'
        );

        tablesWrap.append(regCard, memCard);
        this.#summaryBoxEl.appendChild(tablesWrap);

        if (summary.warnings.length > 0) {
            const warnList = document.createElement('ul');
            warnList.className = 'summary-warnings';
            for (const w of summary.warnings) {
                const li = document.createElement('li');
                li.textContent = w;
                warnList.appendChild(li);
            }
            this.#summaryBoxEl.appendChild(warnList);
        }

        this.#summaryBoxEl.hidden = false;
    }

    #buildMiniSummaryTable(caption, headers, rows, emptyText) {
        const box = document.createElement('div');
        box.className = 'summary-subcard';

        const heading = document.createElement('div');
        heading.className = 'summary-subhead';
        heading.textContent = caption;
        box.appendChild(heading);

        const table = document.createElement('table');
        table.className = 'mini-table summary-mini-table';
        const thead = document.createElement('thead');
        thead.innerHTML = `<tr><th>${headers[0]}</th><th>${headers[1]}</th></tr>`;
        table.appendChild(thead);

        const tbody = document.createElement('tbody');
        if (rows.length === 0) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 2;
            td.className = 'summary-empty';
            td.textContent = emptyText;
            tr.appendChild(td);
            tbody.appendChild(tr);
        } else {
            for (const row of rows) {
                const tr = document.createElement('tr');
                if (row.tooltip) tr.title = row.tooltip;
                const td1 = document.createElement('td');
                td1.className = 'mono col-name';
                td1.textContent = row.col1;
                const td2 = document.createElement('td');
                td2.className = 'mono col-val';
                td2.textContent = row.col2;
                tr.append(td1, td2);
                tbody.appendChild(tr);
            }
        }
        table.appendChild(tbody);
        box.appendChild(table);
        return box;
    }

    #renderDetail(trace) {
        const mc = formatMachineCode(trace.instruction.machineCode, trace.decoded, this.#numberFormat);
        const fmt = (v) => formatValue(v, this.#numberFormat);
        this.#detailBoxEl.innerHTML = `
            <div class="detail-line"><strong>Cycle ${trace.cycle}</strong> · PC ${formatAddress(trace.pc, this.#numberFormat)}</div>
            <div class="detail-line mono">${mc.hex} (${mc.fields})</div>
            <div class="detail-line mono">ALU: ${fmt(trace.alu.inputA)} ${trace.alu.operation} ${fmt(trace.alu.inputB)} = ${fmt(trace.alu.result)} (Z=${trace.alu.zero ? 1 : 0})</div>
        `;
        this.#detailBoxEl.hidden = false;
    }

    #buildTextReport() {
        const lines = this.#traces.map(
            (t) => `#${t.cycle} | ${t.instruction.source || t.decoded.mnemonic} | ${summarizeStepResult(t, this.#numberFormat)}`
        );
        return lines.join('\n');
    }

    async #copyResults() {
        if (this.#traces.length === 0) return;
        const text = this.#buildTextReport();
        try {
            await navigator.clipboard?.writeText(text);
            const orig = this.#copyBtn.textContent;
            this.#copyBtn.textContent = 'Copied';
            window.setTimeout(() => { this.#copyBtn.textContent = orig; }, 1200);
        } catch {
            // Clipboard unavailable
        }
    }

    #exportFile(format) {
        if (this.#traces.length === 0) return;
        let content;
        let mime;

        if (format === 'csv') {
            const header = ['Cycle', 'PC', 'Instruction', 'MachineCode', 'Result'];
            const rows = this.#traces.map((t) =>
                [t.cycle, formatAddress(t.pc, this.#numberFormat), t.instruction.source || t.decoded.mnemonic, t.instruction.hex, summarizeStepResult(t, this.#numberFormat)]
                    .map(csvEscape)
                    .join(',')
            );
            content = [header.join(','), ...rows].join('\n');
            mime = 'text/csv;charset=utf-8';
        } else {
            content = `MIPS Execution Results\n${'='.repeat(32)}\n${this.#buildTextReport()}\n`;
            mime = 'text/plain;charset=utf-8';
        }

        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mips-results.${format}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }
}
