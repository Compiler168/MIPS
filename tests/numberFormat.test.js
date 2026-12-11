import { assert } from './testFramework.js';
import {
    formatAll,
    formatBin32,
    formatHex32,
    formatMachineCode,
    formatSignedDec,
    formatUnsignedDec,
    formatValue,
    parseNumberInput
} from '../src/ui/numberFormat.js';

export function registerNumberFormatTests(suite) {
    suite('numberFormat.js — 32-bit Signed/Unsigned, Hex & Binary Conversions', (test) => {
        test('converts boundary values 0, 1, -1, INT32_MAX, INT32_MIN, 0xFFFFFFFF, and 255 accurately', () => {
            assert.strictEqual(formatSignedDec(0), '0');
            assert.strictEqual(formatHex32(0), '0x00000000');
            assert.strictEqual(formatBin32(0), '0000 0000 0000 0000 0000 0000 0000 0000');

            assert.strictEqual(formatSignedDec(1), '1');
            assert.strictEqual(formatHex32(1), '0x00000001');
            assert.strictEqual(formatBin32(1), '0000 0000 0000 0000 0000 0000 0000 0001');

            assert.strictEqual(formatSignedDec(0xFFFFFFFF), '-1');
            assert.strictEqual(formatUnsignedDec(-1), '4294967295');
            assert.strictEqual(formatHex32(-1), '0xFFFFFFFF');
            assert.strictEqual(formatBin32(-1), '1111 1111 1111 1111 1111 1111 1111 1111');

            assert.strictEqual(formatSignedDec(2147483647), '2147483647');
            assert.strictEqual(formatHex32(2147483647), '0x7FFFFFFF');
            assert.strictEqual(formatBin32(2147483647), '0111 1111 1111 1111 1111 1111 1111 1111');

            assert.strictEqual(formatSignedDec(-2147483648), '-2147483648');
            assert.strictEqual(formatUnsignedDec(-2147483648), '2147483648');
            assert.strictEqual(formatHex32(-2147483648), '0x80000000');
            assert.strictEqual(formatBin32(-2147483648), '1000 0000 0000 0000 0000 0000 0000 0000');

            assert.strictEqual(formatHex32(255), '0x000000FF');
            assert.strictEqual(formatBin32(255), '0000 0000 0000 0000 0000 0000 1111 1111');
        });

        test('round-trips values cleanly between Decimal, Hex, and Binary', () => {
            const samples = [0, 1, -1, 255, -5, 2147483647, -2147483648];
            for (const n of samples) {
                const all = formatAll(n);
                const fromDec = parseNumberInput(all.signed, 'dec');
                const fromUns = parseNumberInput(all.unsigned, 'unsigned');
                const fromHex = parseNumberInput(all.hex, 'hex');
                const fromBin = parseNumberInput(all.bin, 'bin');

                assert.strictEqual(fromDec.value32, n | 0);
                assert.strictEqual(fromUns.value32, n | 0);
                assert.strictEqual(fromHex.value32, n | 0);
                assert.strictEqual(fromBin.value32, n | 0);
                assert.strictEqual(fromBin.hex, all.hex);
                assert.strictEqual(fromHex.signed, all.signed);
            }
        });

        test('formats machine code into 6/5/5/5/5/6 (R) and 6/5/5/16 (I) bit groups in binary mode', () => {
            // ADD $t2, $t0, $t1 => 0x01095020
            const rInfo = formatMachineCode(0x01095020, { format: 'R', opcode: 0, rs: 8, rt: 9, rd: 10, shamt: 0, funct: 0x20 }, 'bin');
            assert.strictEqual(rInfo.hex, '0x01095020');
            assert.strictEqual(rInfo.fields, '000000 01000 01001 01010 00000 100000');

            // ADDI $t0, $zero, -5 => 0x2008FFFB
            const iInfo = formatMachineCode(0x2008FFFB, { format: 'I', opcode: 8, rs: 0, rt: 8, immediate: -5 }, 'bin');
            assert.strictEqual(iInfo.hex, '0x2008FFFB');
            assert.strictEqual(iInfo.fields, '001000 00000 01000 1111111111111011');
            assert.strictEqual(formatValue(-5, 'dec'), '-5');
        });
    });
}
