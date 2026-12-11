import { assert } from './testFramework.js';
import { DataMemory, InstructionMemory } from '../src/cpu/memory.js';

export function registerMemoryTests(suite) {
    suite('InstructionMemory & DataMemory — Word-Addressable Memory', (test) => {
        test('defaults to 256 words (1024 bytes) and supports configurable sizes', () => {
            const imem = new InstructionMemory();
            const dmem = new DataMemory(64);
            assert.strictEqual(imem.wordCount, 256);
            assert.strictEqual(imem.byteSize, 1024);
            assert.strictEqual(dmem.wordCount, 64);
            assert.strictEqual(dmem.byteSize, 256);
            assert.throws(() => new DataMemory(0), RangeError);
        });

        test('InstructionMemory loads programs as unsigned 32-bit words and clears prior words', () => {
            const imem = new InstructionMemory(16);
            imem.loadProgram([0x2008000A, 0x8D090000, 0x01095020]);
            assert.strictEqual(imem.read(0), 0x2008000A);
            assert.strictEqual(imem.read(4), 0x8D090000);
            assert.strictEqual(imem.read(8), 0x01095020);

            // Loading a shorter program at address 0 resets trailing words
            imem.loadProgram([0xAD090004]);
            assert.strictEqual(imem.read(0), 0xAD090004);
            assert.strictEqual(imem.read(4), 0);
        });

        test('DataMemory reads and writes signed 32-bit words at aligned byte addresses', () => {
            const dmem = new DataMemory();
            dmem.write(0, 42);
            dmem.write(4, -123);
            dmem.write(1020, 0xFFFFFFFF); // last valid word in 256-word memory

            assert.strictEqual(dmem.read(0), 42);
            assert.strictEqual(dmem.read(4), -123);
            assert.strictEqual(dmem.read(1020), -1);
        });

        test('throws clear errors on misaligned memory access', () => {
            const imem = new InstructionMemory();
            const dmem = new DataMemory();

            assert.throws(() => imem.read(2), /Misaligned/);
            assert.throws(() => dmem.read(5), /Misaligned/);
            assert.throws(() => dmem.write(7, 10), /Misaligned/);
            assert.throws(() => imem.loadProgram([0x00000000], 2), /Misaligned/);
        });

        test('throws clear errors on out-of-range memory access', () => {
            const imem = new InstructionMemory(8);
            const dmem = new DataMemory(8); // valid byte addresses: 0..28

            assert.throws(() => dmem.read(-4), /out of range/);
            assert.throws(() => dmem.read(32), /out of range/);
            assert.throws(() => dmem.write(32, 99), /out of range/);
            assert.throws(() => imem.loadProgram(new Array(9).fill(0)), /exceeds capacity/);
        });

        test('reset() zeroes memory and getSnapshot() returns formatted word entries', () => {
            const dmem = new DataMemory(4);
            dmem.write(8, 255);
            const snap = dmem.getSnapshot();

            assert.strictEqual(snap.length, 4);
            assert.deepEqual(snap[2], {
                index: 2,
                address: 8,
                hexAddress: '0x00000008',
                value: 255,
                hex: '0x000000FF'
            });

            dmem.reset();
            assert.strictEqual(dmem.read(8), 0);
        });
    });
}
