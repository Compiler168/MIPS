import { assert } from './testFramework.js';
import { RegisterFile } from '../src/cpu/registerFile.js';
import { REGISTER_NAMES } from '../src/cpu/constants.js';

export function registerRegisterFileTests(suite) {
    suite('RegisterFile — 32x32-bit Registers', (test) => {
        test('initializes all 32 registers to 0', () => {
            const rf = new RegisterFile();
            for (let i = 0; i < 32; i++) {
                assert.strictEqual(rf.read(i), 0, `Register ${i}`);
            }
        });

        test('reads and writes across all named MIPS registers ($at through $ra)', () => {
            const rf = new RegisterFile();
            for (let i = 1; i < REGISTER_NAMES.length; i++) {
                const name = REGISTER_NAMES[i];
                const written = rf.write(name, i * 10, true);
                assert.strictEqual(written, true);
                assert.strictEqual(rf.read(name), i * 10);
                assert.strictEqual(rf.read(i), i * 10);
            }
        });

        test('$zero (register 0) always stays 0 even when written', () => {
            const rf = new RegisterFile();
            assert.strictEqual(rf.write('$zero', 12345, true), false);
            assert.strictEqual(rf.write(0, -99, true), false);
            assert.strictEqual(rf.write('$0', 0x7FFFFFFF, true), false);
            assert.strictEqual(rf.read('$zero'), 0);
            assert.strictEqual(rf.read(0), 0);
        });

        test('writeEnable = false prevents register modification', () => {
            const rf = new RegisterFile();
            rf.write('$t0', 42, true);
            const wrote = rf.write('$t0', 999, false);
            assert.strictEqual(wrote, false);
            assert.strictEqual(rf.read('$t0'), 42);

            assert.strictEqual(rf.write('$t1', 55, 0), false);
            assert.strictEqual(rf.read('$t1'), 0);
        });

        test('wraps values to 32-bit signed two\'s complement', () => {
            const rf = new RegisterFile();
            rf.write('$s0', 0xFFFFFFFF, true);
            assert.strictEqual(rf.read('$s0'), -1);

            rf.write('$s1', 2147483648, true); // 0x80000000
            assert.strictEqual(rf.read('$s1'), -2147483648);
        });

        test('throws clear errors on invalid register identifiers or values', () => {
            const rf = new RegisterFile();
            assert.throws(() => rf.read(-1), /out of range/);
            assert.throws(() => rf.read(32), /out of range/);
            assert.throws(() => rf.read('$invalid'), /Invalid MIPS register/);
            assert.throws(() => rf.write('$t0', NaN, true), TypeError);
        });

        test('reset() zeroes all registers and getSnapshot() returns independent copies', () => {
            const rf = new RegisterFile();
            rf.write('$t0', 10, true);
            rf.write('$sp', 1024, true);

            const snap = rf.getSnapshot();
            assert.strictEqual(snap.length, 32);
            assert.strictEqual(snap[8].name, '$t0');
            assert.strictEqual(snap[8].value, 10);
            assert.strictEqual(snap[8].hex, '0x0000000A');

            snap[8].value = 9999;
            assert.strictEqual(rf.read('$t0'), 10);

            rf.reset();
            assert.strictEqual(rf.read('$t0'), 0);
            assert.strictEqual(rf.read('$sp'), 0);
        });
    });
}
