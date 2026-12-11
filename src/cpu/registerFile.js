import { REGISTER_COUNT, REGISTER_MAP, REGISTER_NAMES } from './constants.js';

/**
 * Resolves a MIPS register identifier (number 0-31, "$0"-"$31", or ABI name like "$t0")
 * into its canonical numeric index (0-31).
 *
 * @param {number|string} reg - Register number or name.
 * @returns {number} Register index in [0, 31].
 */
function resolveRegisterIndex(reg) {
    if (typeof reg === 'number') {
        if (!Number.isInteger(reg) || reg < 0 || reg >= REGISTER_COUNT) {
            throw new RangeError(`Register index ${reg} is out of range [0, ${REGISTER_COUNT - 1}].`);
        }
        return reg;
    }

    if (typeof reg === 'string') {
        const normalized = reg.trim().toLowerCase();
        if (Object.prototype.hasOwnProperty.call(REGISTER_MAP, normalized)) {
            return REGISTER_MAP[normalized];
        }

        // Also accept numeric forms such as "$8" or "8"
        const numericMatch = /^\$?(\d+)$/.exec(normalized);
        if (numericMatch) {
            const index = Number.parseInt(numericMatch[1], 10);
            if (index >= 0 && index < REGISTER_COUNT) {
                return index;
            }
            throw new RangeError(`Register index ${index} is out of range [0, ${REGISTER_COUNT - 1}].`);
        }
    }

    throw new Error(`Invalid MIPS register identifier: "${String(reg)}".`);
}

/**
 * 32-bit MIPS Register File containing 32 general-purpose registers.
 * Register 0 ($zero) is hardwired to 0 and ignores all writes.
 */
export class RegisterFile {
    #registers;

    constructor() {
        this.#registers = new Int32Array(REGISTER_COUNT);
    }

    /**
     * Reads the 32-bit signed integer stored in the specified register.
     *
     * @param {number|string} reg - Register number (0-31) or MIPS name (e.g. "$t0").
     * @returns {number} 32-bit signed value.
     */
    read(reg) {
        const index = resolveRegisterIndex(reg);
        return index === 0 ? 0 : this.#registers[index];
    }

    /**
     * Writes a 32-bit signed value to the specified register when writeEnable is truthy.
     * Writes to $zero (register 0) are silently ignored per MIPS specification.
     *
     * @param {number|string} reg - Target register number or name.
     * @param {number} value - 32-bit integer value (truncated/wrapped to signed 32-bit).
     * @param {boolean|number} [writeEnable=true] - RegWrite control signal.
     * @returns {boolean} True if a register value was written; false if disabled or $zero.
     */
    write(reg, value, writeEnable = true) {
        const index = resolveRegisterIndex(reg);

        if (typeof value !== 'number' || !Number.isFinite(value)) {
            throw new TypeError(`Invalid register write value: ${String(value)}. Expected a finite number.`);
        }

        if (!writeEnable || index === 0) {
            return false;
        }

        this.#registers[index] = value | 0;
        return true;
    }

    /**
     * Resets all 32 registers to 0.
     */
    reset() {
        this.#registers.fill(0);
    }

    /**
     * Returns an immutable-safe snapshot of all 32 registers for inspection or UI rendering.
     *
     * @returns {Array<{index: number, name: string, value: number, hex: string}>}
     */
    getSnapshot() {
        return REGISTER_NAMES.map((name, index) => {
            const value = this.#registers[index];
            return {
                index,
                name,
                value,
                hex: '0x' + (value >>> 0).toString(16).padStart(8, '0').toUpperCase()
            };
        });
    }
}
