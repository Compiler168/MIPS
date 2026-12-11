import { DEFAULT_MEMORY_WORDS, WORD_SIZE_BYTES } from './constants.js';

/**
 * Shared base class for word-addressable 32-bit MIPS memory units.
 * Enforces 4-byte alignment and strict bounds checking on every read/write.
 */
class WordAddressableMemory {
    #name;
    #signed;
    #buffer;

    /**
     * @param {{name: string, wordCount?: number, signed?: boolean}} options
     */
    constructor({ name, wordCount = DEFAULT_MEMORY_WORDS, signed = true }) {
        if (!Number.isInteger(wordCount) || wordCount <= 0) {
            throw new RangeError(`${name}: Memory size must be a positive integer number of words (received ${wordCount}).`);
        }

        this.#name = name;
        this.#signed = signed;
        this.wordCount = wordCount;
        this.byteSize = wordCount * WORD_SIZE_BYTES;
        this.#buffer = signed ? new Int32Array(wordCount) : new Uint32Array(wordCount);
    }

    /**
     * Validates a byte address and converts it to a 0-based word index.
     *
     * @param {number} addr - Byte address divisible by 4.
     * @returns {number} Word index.
     */
    #toWordIndex(addr) {
        if (typeof addr !== 'number' || !Number.isInteger(addr)) {
            throw new TypeError(`${this.#name}: Invalid memory address "${String(addr)}"; expected an integer byte address.`);
        }

        if (addr < 0 || addr >= this.byteSize) {
            throw new RangeError(
                `${this.#name}: Memory address ${addr} (0x${(addr >>> 0).toString(16).toUpperCase()}) is out of range [0, ${this.byteSize - WORD_SIZE_BYTES}].`
            );
        }

        if (addr % WORD_SIZE_BYTES !== 0) {
            throw new RangeError(
                `${this.#name}: Misaligned memory access at byte address ${addr}; address must be divisible by ${WORD_SIZE_BYTES}.`
            );
        }

        return addr / WORD_SIZE_BYTES;
    }

    /**
     * Loads a sequence of 32-bit words into memory starting at startAddr.
     * Validates all inputs before modifying memory; resets memory first when loading at 0.
     *
     * @param {number[]|Int32Array|Uint32Array} words - Array of 32-bit words.
     * @param {number} [startAddr=0] - Starting byte address (must be word-aligned).
     */
    loadProgram(words, startAddr = 0) {
        if (!Array.isArray(words) && !ArrayBuffer.isView(words)) {
            throw new TypeError(`${this.#name}: loadProgram expects an array of 32-bit words.`);
        }

        const startIndex = this.#toWordIndex(startAddr);
        if (startIndex + words.length > this.wordCount) {
            throw new RangeError(
                `${this.#name}: Program of ${words.length} words starting at byte address ${startAddr} exceeds capacity of ${this.wordCount} words.`
            );
        }

        // Validate every word before mutating memory so failed loads leave memory intact
        for (let i = 0; i < words.length; i++) {
            const word = words[i];
            if (typeof word !== 'number' || !Number.isFinite(word)) {
                throw new TypeError(`${this.#name}: Invalid word at index ${i}: ${String(word)}.`);
            }
        }

        if (startAddr === 0) {
            this.reset();
        }

        for (let i = 0; i < words.length; i++) {
            this.#buffer[startIndex + i] = this.#signed ? (words[i] | 0) : (words[i] >>> 0);
        }
    }

    /**
     * Reads one 32-bit word from the given word-aligned byte address.
     *
     * @param {number} addr - Byte address divisible by 4.
     * @returns {number} Stored 32-bit word.
     */
    read(addr) {
        const wordIndex = this.#toWordIndex(addr);
        return this.#buffer[wordIndex];
    }

    /**
     * Writes one 32-bit word to the given word-aligned byte address.
     *
     * @param {number} addr - Byte address divisible by 4.
     * @param {number} value - 32-bit word value to store.
     */
    write(addr, value) {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
            throw new TypeError(`${this.#name}: Invalid memory write value: ${String(value)}. Expected a finite number.`);
        }
        const wordIndex = this.#toWordIndex(addr);
        this.#buffer[wordIndex] = this.#signed ? (value | 0) : (value >>> 0);
    }

    /**
     * Zeroes all words in memory.
     */
    reset() {
        this.#buffer.fill(0);
    }

    /**
     * Returns an independent snapshot of all memory words with byte addresses and hex formatting.
     *
     * @returns {Array<{index: number, address: number, hexAddress: string, value: number, hex: string}>}
     */
    getSnapshot() {
        return Array.from(this.#buffer, (value, index) => {
            const address = index * WORD_SIZE_BYTES;
            return {
                index,
                address,
                hexAddress: '0x' + address.toString(16).padStart(8, '0').toUpperCase(),
                value,
                hex: '0x' + (value >>> 0).toString(16).padStart(8, '0').toUpperCase()
            };
        });
    }
}

/**
 * Word-addressable Instruction Memory storing unsigned 32-bit MIPS machine instructions.
 */
export class InstructionMemory extends WordAddressableMemory {
    /**
     * @param {number} [wordCount=256] - Number of 32-bit instruction words.
     */
    constructor(wordCount = DEFAULT_MEMORY_WORDS) {
        super({ name: 'InstructionMemory', wordCount, signed: false });
    }
}

/**
 * Word-addressable Data Memory storing signed 32-bit words for lw/sw instructions.
 */
export class DataMemory extends WordAddressableMemory {
    /**
     * @param {number} [wordCount=256] - Number of 32-bit data words.
     */
    constructor(wordCount = DEFAULT_MEMORY_WORDS) {
        super({ name: 'DataMemory', wordCount, signed: true });
    }
}
