import { assert } from './testFramework.js';
import { ALU } from '../src/cpu/alu.js';
import { ALU_CONTROL } from '../src/cpu/constants.js';

export function registerALUTests(suite) {
    suite('ALU — 32-bit Signed Operations & Zero Flag', (test) => {
        test('ADD performs signed addition and 32-bit overflow wrap-around', () => {
            const alu = new ALU();
            assert.deepEqual(alu.execute(10, 5, ALU_CONTROL.ADD), { result: 15, zero: false });
            assert.deepEqual(alu.execute(-10, 10, ALU_CONTROL.ADD), { result: 0, zero: true });

            // 0x7FFFFFFF + 1 wraps to -2147483648 (0x80000000)
            assert.deepEqual(alu.execute(0x7FFFFFFF, 1, ALU_CONTROL.ADD), { result: -2147483648, zero: false });
            // -2147483648 + -1 wraps to 2147483647 (0x7FFFFFFF)
            assert.deepEqual(alu.execute(-2147483648, -1, ALU_CONTROL.ADD), { result: 2147483647, zero: false });
        });

        test('SUB sets zero flag when operands are equal and wraps on underflow', () => {
            const alu = new ALU();
            assert.deepEqual(alu.execute(10, 5, ALU_CONTROL.SUB), { result: 5, zero: false });
            assert.deepEqual(alu.execute(42, 42, ALU_CONTROL.SUB), { result: 0, zero: true });
            assert.deepEqual(alu.execute(-2147483648, 1, ALU_CONTROL.SUB), { result: 2147483647, zero: false });
        });

        test('AND and OR perform 32-bit bitwise logic with zero flag', () => {
            const alu = new ALU();
            assert.deepEqual(alu.execute(0b1100, 0b1010, ALU_CONTROL.AND), { result: 0b1000, zero: false });
            assert.deepEqual(alu.execute(0xFF00, 0x00FF, ALU_CONTROL.AND), { result: 0, zero: true });
            assert.deepEqual(alu.execute(0b1100, 0b1010, ALU_CONTROL.OR), { result: 0b1110, zero: false });
            assert.deepEqual(alu.execute(0, 0, ALU_CONTROL.OR), { result: 0, zero: true });
        });

        test('SLT performs signed less-than comparison', () => {
            const alu = new ALU();
            assert.deepEqual(alu.execute(-1, 1, ALU_CONTROL.SLT), { result: 1, zero: false });
            assert.deepEqual(alu.execute(5, 3, ALU_CONTROL.SLT), { result: 0, zero: true });
            assert.deepEqual(alu.execute(5, 5, ALU_CONTROL.SLT), { result: 0, zero: true });
            assert.deepEqual(alu.execute(-2147483648, 2147483647, ALU_CONTROL.SLT), { result: 1, zero: false });
        });

        test('accepts numeric 4-bit control codes and throws on unsupported codes', () => {
            const alu = new ALU();
            assert.deepEqual(alu.execute(7, 3, 0b0010), { result: 10, zero: false });
            assert.throws(() => alu.execute(1, 2, '1111'), /Unsupported ALU control/);
            assert.throws(() => alu.execute(NaN, 2, ALU_CONTROL.ADD), TypeError);
        });
    });
}
