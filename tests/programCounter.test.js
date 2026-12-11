import { assert } from './testFramework.js';
import { ProgramCounter } from '../src/cpu/programCounter.js';

export function registerProgramCounterTests(suite) {
    suite('ProgramCounter — Fetch Address Tracking', (test) => {
        test('initializes to 0 and increments by 4 bytes per instruction', () => {
            const pc = new ProgramCounter();
            assert.strictEqual(pc.get(), 0);
            assert.strictEqual(pc.increment(), 4);
            assert.strictEqual(pc.increment(), 8);
            assert.strictEqual(pc.get(), 8);
        });

        test('set() updates PC to valid word-aligned addresses and reset() restores initial PC', () => {
            const pc = new ProgramCounter(0x00000010);
            assert.strictEqual(pc.get(), 16);

            assert.strictEqual(pc.set(0x00000040), 64);
            assert.strictEqual(pc.get(), 64);

            assert.deepEqual(pc.getSnapshot(), { value: 64, hex: '0x00000040' });

            assert.strictEqual(pc.reset(), 16);
            assert.strictEqual(pc.get(), 16);
        });

        test('throws clear errors on misaligned, negative, or non-integer PC addresses', () => {
            assert.throws(() => new ProgramCounter(2), /Misaligned/);
            const pc = new ProgramCounter();
            assert.throws(() => pc.set(6), /Misaligned/);
            assert.throws(() => pc.set(-4), /out of 32-bit unsigned address range/);
            assert.throws(() => pc.set(4.5), TypeError);
        });
    });
}
