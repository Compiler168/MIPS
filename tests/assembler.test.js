import { assert } from './testFramework.js';
import { Assembler } from '../src/assembler/assembler.js';

export function registerAssemblerTests(suite) {
    suite('Assembler — MIPS Assembly to Machine Code', (test) => {
        test('assembles all supported instructions with comments, labels, hex/decimal, and offset(base)', () => {
            const assembler = new Assembler();
            const source = `
                # Sample program with all 8 instructions
                start:
                    ADDI $t0, $zero, 10      # decimal immediate
                    ADDI $t1, $zero, 0x05    # hex immediate
                    ADD  $t2, $t0, $t1
                    SUB  $t3, $t0, $t1
                    AND  $t4, $t0, $t1
                    OR   $t5, $t0, $t1
                    SW   $t2, 4($zero)
                    LW   $t6, 0x04($zero)
                    BEQ  $t2, $t6, done
                done: ADD $t7, $t0, $zero
            `;

            const result = assembler.assemble(source);
            assert.strictEqual(result.errors.length, 0);
            assert.strictEqual(result.instructions.length, 10);
            assert.strictEqual(result.instructions[0].address, 0);
            assert.strictEqual(result.instructions[9].address, 36);
            assert.strictEqual(result.instructions[0].machineCode, 0x2008000A);
            assert.strictEqual(result.instructions[8].source, 'BEQ  $t2, $t6, done');
        });

        test('supports register numbers ($8, 8) and negative offsets', () => {
            const assembler = new Assembler();
            const result = assembler.assemble(`
                ADDI 8, $0, -1
                SW $8, -4($sp)
                LW $t1, ($sp)
            `);
            assert.strictEqual(result.errors.length, 0);
            assert.strictEqual(result.instructions.length, 3);
            assert.strictEqual(result.instructions[0].machineCode, 0x2008FFFF);
        });

        test('computes negative PC-relative branch offsets for backward loops', () => {
            const assembler = new Assembler();
            const result = assembler.assemble(`
                loop: ADDI $t0, $t0, -1
                BEQ $t0, $t0, loop
            `);
            assert.strictEqual(result.errors.length, 0);
            // PC=4, target=0 => offset = (0 - 8)/4 = -2 => 0xFFFE
            assert.strictEqual(result.instructions[1].machineCode & 0xFFFF, 0xFFFE);
        });

        test('reports human-friendly errors for unknown instructions, bad registers, undefined labels, and out-of-range immediates', () => {
            const assembler = new Assembler();

            const unknownInstr = assembler.assemble('MUL $t0, $t1, $t2');
            assert.strictEqual(unknownInstr.instructions.length, 0);
            assert.strictEqual(unknownInstr.errors[0].line, 1);
            assert.ok(/Unknown instruction/i.test(unknownInstr.errors[0].message));

            const badReg = assembler.assemble('ADD $t99, $t0, $t1');
            assert.ok(/Invalid register/i.test(badReg.errors[0].message));

            const undefLabel = assembler.assemble('BEQ $t0, $t1, nowhere');
            assert.ok(/Undefined label/i.test(undefLabel.errors[0].message));

            const dupLabel = assembler.assemble('dup: ADD $t0, $zero, $zero\ndup: SUB $t0, $zero, $zero');
            assert.ok(/Duplicate label/i.test(dupLabel.errors[0].message));

            const immTooBig = assembler.assemble('ADDI $t0, $zero, 32768');
            assert.ok(/16-bit signed range/i.test(immTooBig.errors[0].message));

            const immTooSmall = assembler.assemble('LW $t0, -32769($sp)');
            assert.ok(/16-bit signed range/i.test(immTooSmall.errors[0].message));

            const badMemSyntax = assembler.assemble('SW $t0, $sp');
            assert.ok(/offset\(base\)/i.test(badMemSyntax.errors[0].message));
        });
    });
}
