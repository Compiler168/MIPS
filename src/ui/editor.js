const INSTRUCTION_SET = new Set(['ADD', 'SUB', 'AND', 'OR', 'SLT', 'ADDI', 'LW', 'SW', 'BEQ', 'J', 'NOP']);
const TOKEN_REGEX = /(#.*$)|(\b[A-Za-z_][A-Za-z0-9_]*\s*:)|(\$[A-Za-z0-9_]+)|(\b(?:ADD|SUB|AND|OR|SLT|ADDI|LW|SW|BEQ|J|NOP)\b)|([+-]?(?:0x[0-9a-fA-F]+|0b[01]+|\b\d+\b))/gim;

function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightLine(line) {
    if (line === '') {
        return ' ';
    }
    let html = '';
    let lastIndex = 0;
    TOKEN_REGEX.lastIndex = 0;

    for (const match of line.matchAll(TOKEN_REGEX)) {
        if (match.index > lastIndex) {
            html += escapeHtml(line.slice(lastIndex, match.index));
        }
        const token = match[0];
        let cls = '';
        if (match[1]) cls = 'tok-comment';
        else if (match[2]) cls = 'tok-label';
        else if (match[3]) cls = 'tok-register';
        else if (match[4] && INSTRUCTION_SET.has(token.toUpperCase())) cls = 'tok-instr';
        else if (match[5]) cls = 'tok-number';

        html += cls ? `<span class="${cls}">${escapeHtml(token)}</span>` : escapeHtml(token);
        lastIndex = match.index + token.length;
    }

    if (lastIndex < line.length) {
        html += escapeHtml(line.slice(lastIndex));
    }
    return html || ' ';
}

/**
 * Shortens assembler error messages into one beginner-friendly sentence (< 15 words).
 */
function simplifyError(line, rawMessage) {
    if (/Unknown instruction/i.test(rawMessage)) {
        return `Line ${line}: Unknown instruction. Use ADD, SUB, AND, OR, SLT, ADDI, LW, SW, BEQ, J, NOP.`;
    }
    if (/Invalid register|Register number/i.test(rawMessage)) {
        return `Line ${line}: Unknown register. Try names like $t0, $s0, or $zero.`;
    }
    if (/Undefined label/i.test(rawMessage)) {
        return `Line ${line}: Label not found. Check spelling or add "label:".`;
    }
    if (/16-bit signed range/i.test(rawMessage)) {
        return `Line ${line}: Number too large for 16-bit immediate (-32768 to 32767).`;
    }
    if (/offset\(base\)/i.test(rawMessage)) {
        return `Line ${line}: Use offset(base) syntax, like 4($zero).`;
    }
    if (/Duplicate label/i.test(rawMessage)) {
        return `Line ${line}: Duplicate label name. Give each label a unique name.`;
    }
    return `Line ${line}: ${rawMessage.split('.')[0]}.`;
}

/**
 * Program card editor with line numbers, syntax coloring, current-line highlight,
 * Assemble button, and concise inline error display.
 */
export class Editor {
    #textarea;
    #highlightEl;
    #gutterEl;
    #errorEl;
    #onDirtyChange;

    #addressToLine = new Map();
    #activeLine = null;
    #errorLines = new Set();

    constructor(elements, bus, { onDirtyChange } = {}) {
        this.#textarea = elements.textarea;
        this.#highlightEl = elements.highlightEl;
        this.#gutterEl = elements.gutterEl;
        this.#errorEl = elements.errorEl;
        this.#onDirtyChange = onDirtyChange;

        this.#textarea.addEventListener('input', () => {
            this.#onDirtyChange?.(true);
            this.#renderCode();
        });

        this.#textarea.addEventListener('scroll', () => {
            this.#highlightEl.scrollTop = this.#textarea.scrollTop;
            this.#highlightEl.scrollLeft = this.#textarea.scrollLeft;
            this.#gutterEl.scrollTop = this.#textarea.scrollTop;
        });

        this.#textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                e.preventDefault();
                const s = this.#textarea.selectionStart;
                const end = this.#textarea.selectionEnd;
                this.#textarea.value = `${this.#textarea.value.slice(0, s)}    ${this.#textarea.value.slice(end)}`;
                this.#textarea.selectionStart = this.#textarea.selectionEnd = s + 4;
                this.#onDirtyChange?.(true);
                this.#renderCode();
            }
        });

        if (typeof ResizeObserver !== 'undefined') {
            new ResizeObserver(() => this.#syncGutterHeights()).observe(this.#highlightEl);
        }

        bus.on('program:loaded', ({ instructions, snapshot }) => {
            this.#addressToLine.clear();
            for (const instr of instructions) {
                this.#addressToLine.set(instr.address, instr.line);
            }
            this.#errorLines.clear();
            this.#errorEl.hidden = true;
            this.#onDirtyChange?.(false);
            this.#updateActiveLine(snapshot);
        });

        bus.on('cpu:step', ({ snapshot }) => this.#updateActiveLine(snapshot));
        bus.on('cpu:reset', ({ snapshot }) => this.#updateActiveLine(snapshot));

        bus.on('assembler:error', ({ errors }) => {
            this.#addressToLine.clear();
            this.#activeLine = null;
            this.#errorLines = new Set(errors.map((e) => e.line));
            const first = errors[0];
            this.#errorEl.textContent = simplifyError(first.line, first.message);
            this.#errorEl.hidden = false;
            this.#renderCode();
        });
    }

    getCode() {
        return this.#textarea.value;
    }

    setCode(code) {
        this.#textarea.value = code;
        this.#errorLines.clear();
        this.#errorEl.hidden = true;
        this.#renderCode();
    }

    #updateActiveLine(snapshot) {
        this.#activeLine = !snapshot || snapshot.halted
            ? null
            : (this.#addressToLine.get(snapshot.pc.value) ?? null);
        this.#renderCode();
    }

    #renderCode() {
        const lines = this.#textarea.value.split('\n');
        const gutterHtml = [];
        const codeHtml = [];

        for (let i = 0; i < lines.length; i++) {
            const lineNum = i + 1;
            const cls = `${lineNum === this.#activeLine ? ' is-current' : ''}${this.#errorLines.has(lineNum) ? ' is-error' : ''}`;
            gutterHtml.push(`<div class="gutter-line${cls}">${lineNum}</div>`);
            codeHtml.push(`<div class="code-line${cls}">${highlightLine(lines[i])}</div>`);
        }

        this.#gutterEl.innerHTML = gutterHtml.join('');
        this.#highlightEl.innerHTML = codeHtml.join('');
        this.#syncGutterHeights();
        this.#highlightEl.scrollTop = this.#textarea.scrollTop;
        this.#highlightEl.scrollLeft = 0;
        this.#gutterEl.scrollTop = this.#textarea.scrollTop;
    }

    #syncGutterHeights() {
        const gutterRows = this.#gutterEl.children;
        const codeRows = this.#highlightEl.children;
        const count = Math.min(gutterRows.length, codeRows.length);
        for (let i = 0; i < count; i++) {
            const h = codeRows[i].getBoundingClientRect().height;
            if (h > 0) {
                gutterRows[i].style.height = `${h}px`;
            }
        }
    }
}
