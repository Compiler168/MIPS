import { WORD_SIZE_BYTES } from './constants.js';

/**
 * Program Counter (PC) register holding the byte address of the current instruction.
 * Enforces 4-byte word alignment on all addresses.
 */
export class ProgramCounter {
    #initialAddress;
    #pc;

    /**
     * @param {number} [initialAddress=0] - Initial word-aligned byte address.
     */
    constructor(initialAddress = 0) {
        this.#validateAddress(initialAddress);
        this.#initialAddress = initialAddress;
        this.#pc = initialAddress;
    }

    /**
     * Validates that a PC byte address is a non-negative, 4-byte-aligned 32-bit integer.
     *
     * @param {number} address
     */
    #validateAddress(address) {
        if (typeof address !== 'number' || !Number.isInteger(address)) {
            throw new TypeError(`ProgramCounter: Invalid address "${String(address)}"; expected an integer byte address.`);
        }
        if (address < 0 || address > 0xFFFFFFFC) {
            throw new RangeError(`ProgramCounter: Address ${address} is out of 32-bit unsigned address range.`);
        }
        if (address % WORD_SIZE_BYTES !== 0) {
            throw new RangeError(
                `ProgramCounter: Misaligned PC address ${address}; address must be divisible by ${WORD_SIZE_BYTES}.`
            );
        }
    }

    /**
     * Returns the current PC byte address.
     *
     * @returns {number}
     */
    get() {
        return this.#pc;
    }

    /**
     * Updates the PC to a specific word-aligned byte address.
     *
     * @param {number} address - Next instruction byte address.
     * @returns {number} Updated PC value.
     */
    set(address) {
        this.#validateAddress(address);
        this.#pc = address;
        return this.#pc;
    }

    /**
     * Advances the PC sequentially to PC + 4 (next 32-bit word).
     *
     * @returns {number} Updated PC value.
     */
    increment() {
        this.#pc = (this.#pc + WORD_SIZE_BYTES) >>> 0;
        return this.#pc;
    }

    /**
     * Resets the PC back to its initial address (default 0).
     *
     * @returns {number} Reset PC value.
     */
    reset() {
        this.#pc = this.#initialAddress;
        return this.#pc;
    }

    /**
     * Returns a formatted snapshot of the current PC value.
     *
     * @returns {{value: number, hex: string}}
     */
    getSnapshot() {
        return {
            value: this.#pc,
            hex: '0x' + (this.#pc >>> 0).toString(16).padStart(8, '0').toUpperCase()
        };
    }
}
