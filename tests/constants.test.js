import { assert } from './testFramework.js';
import {
    ALU_CONTROL,
    DEFAULT_MEMORY_WORDS,
    FUNCT,
    OPCODES,
    REGISTER_COUNT,
    REGISTER_MAP,
    REGISTER_NAMES,
    WORD_SIZE_BYTES
} from '../src/cpu/constants.js';

export function registerConstantsTests(suite) {
    suite('constants.js — ISA Tables & Hardware Constants', (test) => {
        test('defines 32 canonical MIPS register names in correct order', () => {
            assert.strictEqual(REGISTER_COUNT, 32);
            assert.strictEqual(REGISTER_NAMES.length, 32);
            assert.strictEqual(REGISTER_NAMES[0], '$zero');
            assert.strictEqual(REGISTER_NAMES[1], '$at');
            assert.strictEqual(REGISTER_NAMES[2], '$v0');
            assert.strictEqual(REGISTER_NAMES[4], '$a0');
            assert.strictEqual(REGISTER_NAMES[8], '$t0');
            assert.strictEqual(REGISTER_NAMES[16], '$s0');
            assert.strictEqual(REGISTER_NAMES[24], '$t8');
            assert.strictEqual(REGISTER_NAMES[26], '$k0');
            assert.strictEqual(REGISTER_NAMES[28], '$gp');
            assert.strictEqual(REGISTER_NAMES[29], '$sp');
            assert.strictEqual(REGISTER_NAMES[30], '$fp');
            assert.strictEqual(REGISTER_NAMES[31], '$ra');
        });

        test('REGISTER_MAP maps every canonical register name to its index 0-31', () => {
            assert.strictEqual(Object.keys(REGISTER_MAP).length, 32);
            REGISTER_NAMES.forEach((name, idx) => {
                assert.strictEqual(REGISTER_MAP[name], idx);
            });
        });

        test('ALU_CONTROL matches 4-bit MIPS control codes', () => {
            assert.deepEqual(ALU_CONTROL, {
                AND: '0000',
                OR:  '0001',
                ADD: '0010',
                SUB: '0110',
                SLT: '0111'
            });
        });

        test('OPCODES and FUNCT match supported MIPS instruction encodings', () => {
            assert.deepEqual(OPCODES, {
                R_TYPE: 0x00,
                BEQ:    0x04,
                ADDI:   0x08,
                LW:     0x23,
                SW:     0x2B
            });

            assert.deepEqual(FUNCT, {
                ADD: 0x20,
                SUB: 0x22,
                AND: 0x24,
                OR:  0x25
            });

            assert.strictEqual(WORD_SIZE_BYTES, 4);
            assert.strictEqual(DEFAULT_MEMORY_WORDS, 256);
        });
    });
}
