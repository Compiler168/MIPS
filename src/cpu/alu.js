import { ALU_CONTROL } from './constants.js';

/**
 * 32-bit Arithmetic Logic Unit (ALU) for the Single-Cycle MIPS Processor.
 * Supports ADD, SUB, AND, OR, and SLT with signed 32-bit wrap-around arithmetic.
 */
export class ALU {
    #lastState = null;

    /**
     * Normalizes an ALU control code from either a 4-bit binary string (e.g. "0010")
     * or an integer (e.g. 0b0010) into its canonical 4-bit string representation.
     *
     * @param {string|number} aluControl
     * @returns {string}
     */
    #normalizeControl(aluControl) {
        if (typeof aluControl === 'string') {
            return aluControl.trim();
        }
        if (typeof aluControl === 'number' && Number.isInteger(aluControl) && aluControl >= 0 && aluControl <= 0b1111) {
            return aluControl.toString(2).padStart(4, '0');
        }
        throw new TypeError(`Invalid ALU control code: ${String(aluControl)}.`);
    }

    /**
     * Executes an ALU operation on two 32-bit signed operands.
     *
     * @param {number} a - First 32-bit operand.
     * @param {number} b - Second 32-bit operand.
     * @param {string|number} aluControl - 4-bit ALU control code (AND=0000, OR=0001, ADD=0010, SUB=0110, SLT=0111).
     * @returns {{result: number, zero: boolean}} Signed 32-bit result and Zero flag.
     */
    execute(a, b, aluControl) {
        if (typeof a !== 'number' || !Number.isFinite(a) || typeof b !== 'number' || !Number.isFinite(b)) {
            throw new TypeError(`ALU inputs must be finite numbers. Received a=${String(a)}, b=${String(b)}.`);
        }

        const lhs = a | 0;
        const rhs = b | 0;
        const control = this.#normalizeControl(aluControl);

        let result;
        switch (control) {
            case ALU_CONTROL.AND:
                result = (lhs & rhs) | 0;
                break;
            case ALU_CONTROL.OR:
                result = (lhs | rhs) | 0;
                break;
            case ALU_CONTROL.ADD:
                result = (lhs + rhs) | 0;
                break;
            case ALU_CONTROL.SUB:
                result = (lhs - rhs) | 0;
                break;
            case ALU_CONTROL.SLT:
                result = lhs < rhs ? 1 : 0;
                break;
            default:
                throw new Error(`Unsupported ALU control code: "${String(aluControl)}".`);
        }

        const zero = result === 0;
        this.#lastState = { a: lhs, b: rhs, aluControl: control, result, zero };
        return { result, zero };
    }

    /**
     * Clears the recorded last operation state.
     */
    reset() {
        this.#lastState = null;
    }

    /**
     * Returns a copy of the most recent ALU execution state, or null if not yet executed.
     *
     * @returns {{a: number, b: number, aluControl: string, result: number, zero: boolean}|null}
     */
    getSnapshot() {
        return this.#lastState ? { ...this.#lastState } : null;
    }
}
