import {
    EXTENDED_FUNCT,
    EXTENDED_OPCODES,
    FUNCT,
    OPCODES,
    REGISTER_COUNT,
    REGISTER_MAP,
    WORD_SIZE_BYTES
} from '../cpu/constants.js';

const ALL_FUNCT = Object.freeze({ ...FUNCT, ...EXTENDED_FUNCT });

const R_TYPE_OPS = new Set(['ADD', 'SUB', 'AND', 'OR', 'SLT']);
const I_TYPE_ALU_OPS = new Set(['ADDI']);
const MEM_OPS = new Set(['LW', 'SW']);
const BRANCH_OPS = new Set(['BEQ']);
const JUMP_OPS = new Set(['J']);
const NO_OP_OPS = new Set(['NOP']);

const MIN_INT16 = -32768;
const MAX_INT16 = 32767;

/**
 * Parses a decimal, hexadecimal (0x...), or binary (0b...) integer literal.
 * Returns null if the token is not a valid integer literal.
 *
 * @param {string} token
 * @returns {number|null}
 */
function parseIntegerLiteral(token) {
    const trimmed = token.trim();
    const match = /^([+-])?(?:0x([0-9a-fA-F]+)|0b([01]+)|(\d+))$/i.exec(trimmed);
    if (!match) {
        return null;
    }

    const sign = match[1] === '-' ? -1 : 1;
    let magnitude;
    if (match[2] !== undefined) {
        magnitude = Number.parseInt(match[2], 16);
    } else if (match[3] !== undefined) {
        magnitude = Number.parseInt(match[3], 2);
    } else {
        magnitude = Number.parseInt(match[4], 10);
    }

    return sign * magnitude;
}

/**
 * Parses a signed 16-bit immediate token and validates [-32768, 32767].
 *
 * @param {string} token
 * @returns {number}
 */
function parseImmediate16(token) {
    const value = parseIntegerLiteral(token);
    if (value === null) {
        throw new Error(`Invalid immediate value "${token}". Expected a decimal or hex (0x...) integer.`);
    }
    if (value < MIN_INT16 || value > MAX_INT16) {
        throw new Error(
            `Immediate "${token}" (${value}) is out of 16-bit signed range (${MIN_INT16} to ${MAX_INT16}).`
        );
    }
    return value;
}

/**
 * Parses a MIPS register operand by name ($zero-$ra), $0-$31, or numeric 0-31.
 *
 * @param {string} token
 * @returns {number}
 */
function parseRegister(token) {
    const normalized = token.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(REGISTER_MAP, normalized)) {
        return REGISTER_MAP[normalized];
    }

    const numMatch = /^\$?(\d+)$/.exec(normalized);
    if (numMatch) {
        const index = Number.parseInt(numMatch[1], 10);
        if (index >= 0 && index < REGISTER_COUNT) {
            return index;
        }
        throw new Error(`Register number "${token}" is out of range (0 to ${REGISTER_COUNT - 1}).`);
    }

    throw new Error(`Invalid register "${token}". Expected a MIPS register name (e.g. $t0, $zero) or number (0-31).`);
}

/**
 * Parses a memory operand in offset(base) syntax, such as "4($t0)", "-8($sp)", or "($s0)".
 *
 * @param {string} token
 * @returns {{offset: number, base: number}}
 */
function parseMemoryOperand(token) {
    const match = /^([^(]*?)\(\s*([^()]+?)\s*\)$/.exec(token.trim());
    if (!match) {
        throw new Error(`Invalid memory operand "${token}". Expected offset(base) syntax, e.g. 4($t0).`);
    }

    const offsetStr = match[1].trim();
    const baseStr = match[2].trim();
    const offset = offsetStr === '' ? 0 : parseImmediate16(offsetStr);
    const base = parseRegister(baseStr);
    return { offset, base };
}

/**
 * Encodes an R-type instruction word.
 */
function encodeRType(rs, rt, rd, funct) {
    return (
        ((OPCODES.R_TYPE & 0x3F) << 26) |
        ((rs & 0x1F) << 21) |
        ((rt & 0x1F) << 16) |
        ((rd & 0x1F) << 11) |
        (funct & 0x3F)
    ) >>> 0;
}

/**
 * Encodes an I-type instruction word.
 */
function encodeIType(opcode, rs, rt, immediate) {
    return (
        ((opcode & 0x3F) << 26) |
        ((rs & 0x1F) << 21) |
        ((rt & 0x1F) << 16) |
        (immediate & 0xFFFF)
    ) >>> 0;
}

/**
 * Encodes a J-type instruction word.
 */
function encodeJType(opcode, targetAddress) {
    return (
        ((opcode & 0x3F) << 26) |
        ((targetAddress >>> 2) & 0x03FFFFFF)
    ) >>> 0;
}

/**
 * Two-pass assembler for the supported 32-bit MIPS instruction subset
 * (ADD, SUB, AND, OR, ADDI, LW, SW, BEQ).
 */
export class Assembler {
    /**
     * Assembles MIPS assembly source text into 32-bit machine instructions.
     *
     * @param {string} sourceText - Multi-line MIPS assembly program.
     * @returns {{
     *   instructions: Array<{address: number, machineCode: number, source: string, line: number}>,
     *   errors: Array<{line: number, message: string}>
     * }}
     */
    assemble(sourceText) {
        if (typeof sourceText !== 'string') {
            throw new TypeError('Assembler: Assembly source must be a string.');
        }

        const rawLines = sourceText.split(/\r?\n/);
        const labels = new Map();
        const parsedEntries = [];
        const errors = [];

        // Pass 1: Strip comments, extract labels with byte addresses, and collect instructions
        let currentAddress = 0;
        for (let i = 0; i < rawLines.length; i++) {
            const lineNumber = i + 1;
            const withoutComment = rawLines[i].split('#')[0].trim();
            if (!withoutComment) {
                continue;
            }

            let remainder = withoutComment;
            while (true) {
                const colonIdx = remainder.indexOf(':');
                if (colonIdx === -1) {
                    break;
                }

                const labelName = remainder.slice(0, colonIdx).trim();
                if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(labelName)) {
                    errors.push({
                        line: lineNumber,
                        message: `Invalid label name "${labelName}". Labels must start with a letter or underscore and contain only letters, digits, or underscores.`
                    });
                    remainder = '';
                    break;
                }

                if (labels.has(labelName)) {
                    const prev = labels.get(labelName);
                    errors.push({
                        line: lineNumber,
                        message: `Duplicate label "${labelName}" (already defined on line ${prev.line}).`
                    });
                } else {
                    labels.set(labelName, { address: currentAddress, line: lineNumber });
                }

                remainder = remainder.slice(colonIdx + 1).trim();
            }

            if (!remainder) {
                continue;
            }

            parsedEntries.push({
                address: currentAddress,
                source: remainder,
                line: lineNumber
            });
            currentAddress += WORD_SIZE_BYTES;
        }

        // Pass 2: Parse mnemonics, resolve operands/labels, and encode machine words
        const instructions = [];
        for (const entry of parsedEntries) {
            try {
                const machineCode = this.#encodeLine(entry.source, entry.address, labels);
                instructions.push({
                    address: entry.address,
                    machineCode,
                    source: entry.source,
                    line: entry.line
                });
            } catch (err) {
                errors.push({
                    line: entry.line,
                    message: err.message
                });
            }
        }

        return {
            instructions: errors.length === 0 ? instructions : [],
            errors
        };
    }

    /**
     * Parses and encodes a single normalized instruction line.
     */
    #encodeLine(text, address, labels) {
        const firstSpace = text.search(/\s/);
        const mnemonic = (firstSpace === -1 ? text : text.slice(0, firstSpace)).toUpperCase();
        const operandText = firstSpace === -1 ? '' : text.slice(firstSpace + 1).trim();
        const operands = operandText === '' ? [] : operandText.split(',').map((op) => op.trim());

        if (operands.some((op) => op === '')) {
            throw new Error(`Malformed operand list in "${text}". Check for extra or missing commas.`);
        }

        if (NO_OP_OPS.has(mnemonic)) {
            if (operands.length !== 0) {
                throw new Error(`Instruction "NOP" takes no operands, got ${operands.length}.`);
            }
            return 0x00000000;
        }

        if (R_TYPE_OPS.has(mnemonic)) {
            if (operands.length !== 3) {
                throw new Error(`Instruction "${mnemonic}" expects 3 operands (rd, rs, rt), got ${operands.length}.`);
            }
            const rd = parseRegister(operands[0]);
            const rs = parseRegister(operands[1]);
            const rt = parseRegister(operands[2]);
            return encodeRType(rs, rt, rd, ALL_FUNCT[mnemonic]);
        }

        if (I_TYPE_ALU_OPS.has(mnemonic)) {
            if (operands.length !== 3) {
                throw new Error(`Instruction "ADDI" expects 3 operands (rt, rs, immediate), got ${operands.length}.`);
            }
            const rt = parseRegister(operands[0]);
            const rs = parseRegister(operands[1]);
            const imm = parseImmediate16(operands[2]);
            return encodeIType(OPCODES.ADDI, rs, rt, imm);
        }

        if (MEM_OPS.has(mnemonic)) {
            if (operands.length !== 2) {
                throw new Error(`Instruction "${mnemonic}" expects 2 operands (rt, offset(base)), got ${operands.length}.`);
            }
            const rt = parseRegister(operands[0]);
            const { offset, base } = parseMemoryOperand(operands[1]);
            return encodeIType(OPCODES[mnemonic], base, rt, offset);
        }

        if (BRANCH_OPS.has(mnemonic)) {
            if (operands.length !== 3) {
                throw new Error(`Instruction "BEQ" expects 3 operands (rs, rt, label), got ${operands.length}.`);
            }
            const rs = parseRegister(operands[0]);
            const rt = parseRegister(operands[1]);
            const targetToken = operands[2];

            let wordOffset;
            if (labels.has(targetToken)) {
                const targetAddress = labels.get(targetToken).address;
                wordOffset = (targetAddress - (address + WORD_SIZE_BYTES)) / WORD_SIZE_BYTES;
                if (wordOffset < MIN_INT16 || wordOffset > MAX_INT16) {
                    throw new Error(`Branch target "${targetToken}" is out of 16-bit signed branch offset range.`);
                }
            } else {
                const numericOffset = parseIntegerLiteral(targetToken);
                if (numericOffset === null) {
                    throw new Error(`Undefined label "${targetToken}" in BEQ instruction.`);
                }
                if (numericOffset < MIN_INT16 || numericOffset > MAX_INT16) {
                    throw new Error(
                        `Branch offset "${targetToken}" (${numericOffset}) is out of 16-bit signed range (${MIN_INT16} to ${MAX_INT16}).`
                    );
                }
                wordOffset = numericOffset;
            }

            return encodeIType(OPCODES.BEQ, rs, rt, wordOffset);
        }

        if (JUMP_OPS.has(mnemonic)) {
            if (operands.length !== 1) {
                throw new Error(`Instruction "J" expects 1 operand (label or byte address), got ${operands.length}.`);
            }
            const targetToken = operands[0];
            let targetAddress;
            if (labels.has(targetToken)) {
                targetAddress = labels.get(targetToken).address;
            } else {
                const parsed = parseIntegerLiteral(targetToken);
                if (parsed === null || parsed < 0 || parsed % WORD_SIZE_BYTES !== 0) {
                    throw new Error(`Undefined jump label or invalid address "${targetToken}".`);
                }
                targetAddress = parsed;
            }
            return encodeJType(EXTENDED_OPCODES.J, targetAddress);
        }

        throw new Error(
            `Unknown instruction "${mnemonic}". Supported instructions: ADD, SUB, AND, OR, SLT, ADDI, LW, SW, BEQ, J, NOP.`
        );
    }
}

/**
 * Convenience helper to assemble MIPS source text without manually instantiating Assembler.
 *
 * @param {string} sourceText
 */
export function assemble(sourceText) {
    return new Assembler().assemble(sourceText);
}
