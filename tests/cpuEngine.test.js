import { assert } from './testFramework.js';
import { Assembler } from '../src/assembler/assembler.js';
import { CPUEngine } from '../src/cpu/cpuEngine.js';

export function registerCPUEngineTests(suite) {
    suite('CPUEngine — Single-Cycle Execution & Trace Verification', (test) => {
        test('executes the proposal sample program to produce $t0=10, $t1=5, $t2=15, $t3=5', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            const { instructions, errors } = assembler.assemble(`
                ADDI $t0, $zero, 10
                ADDI $t1, $zero, 5
                ADD  $t2, $t0, $t1
                SUB  $t3, $t0, $t1
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            assert.strictEqual(cpu.isHalted(), false);

            const runSummary = cpu.run();
            assert.strictEqual(runSummary.halted, true);
            assert.strictEqual(runSummary.cycles, 4);

            assert.strictEqual(cpu.registerFile.read('$t0'), 10);
            assert.strictEqual(cpu.registerFile.read('$t1'), 5);
            assert.strictEqual(cpu.registerFile.read('$t2'), 15);
            assert.strictEqual(cpu.registerFile.read('$t3'), 5);
            assert.strictEqual(cpu.pc.get(), 16);
            assert.throws(() => cpu.step(), /halted/i);
        });

        test('executes AND, OR, SW, and LW with accurate memory and trace details', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            const { instructions, errors } = assembler.assemble(`
                ADDI $t0, $zero, 0x0C
                ADDI $t1, $zero, 0x0A
                AND  $t2, $t0, $t1
                OR   $t3, $t0, $t1
                SW   $t3, 8($zero)
                LW   $t4, 8($zero)
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            const { traces } = cpu.run();

            assert.strictEqual(cpu.registerFile.read('$t2'), 0x08);
            assert.strictEqual(cpu.registerFile.read('$t3'), 0x0E);
            assert.strictEqual(cpu.registerFile.read('$t4'), 0x0E);
            assert.strictEqual(cpu.dataMemory.read(8), 0x0E);

            // Verify SW trace (index 4)
            const swTrace = traces[4];
            assert.strictEqual(swTrace.memory.write, true);
            assert.strictEqual(swTrace.memory.address, 8);
            assert.strictEqual(swTrace.memory.writeValue, 0x0E);
            assert.deepEqual(swTrace.changes.memory, [
                { address: 8, hexAddress: '0x00000008', oldValue: 0, newValue: 0x0E }
            ]);

            // Verify LW trace (index 5)
            const lwTrace = traces[5];
            assert.strictEqual(lwTrace.memory.read, true);
            assert.strictEqual(lwTrace.memory.readValue, 0x0E);
            assert.strictEqual(lwTrace.writeBack.registerName, '$t4');
            assert.strictEqual(lwTrace.writeBack.value, 0x0E);
        });

        test('handles BEQ taken and BEQ not taken correctly via PCSrc = Branch AND Zero', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            const { instructions, errors } = assembler.assemble(`
                ADDI $t0, $zero, 7
                ADDI $t1, $zero, 3
                BEQ  $t0, $t1, skip1     # not taken (7 != 3)
                ADDI $t2, $zero, 100     # should execute
                BEQ  $t0, $t0, skip2     # taken (7 == 7)
                ADDI $t2, $zero, 999     # skipped
                skip1:
                skip2:
                ADDI $t3, $zero, 1
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            const { traces } = cpu.run();

            // Cycle 3: first BEQ (not taken)
            const beqNotTaken = traces[2];
            assert.strictEqual(beqNotTaken.branch.isBranch, true);
            assert.strictEqual(beqNotTaken.alu.zero, false);
            assert.strictEqual(beqNotTaken.branch.pcSrc, 0);
            assert.strictEqual(beqNotTaken.branch.taken, false);
            assert.strictEqual(beqNotTaken.nextPc, beqNotTaken.pcPlus4);

            // Cycle 5: second BEQ (taken)
            const beqTaken = traces[4];
            assert.strictEqual(beqTaken.branch.isBranch, true);
            assert.strictEqual(beqTaken.alu.zero, true);
            assert.strictEqual(beqTaken.branch.pcSrc, 1);
            assert.strictEqual(beqTaken.branch.taken, true);
            assert.strictEqual(beqTaken.nextPc, beqTaken.branch.target);

            assert.strictEqual(cpu.registerFile.read('$t2'), 100);
            assert.strictEqual(cpu.registerFile.read('$t3'), 1);
        });

        test('executes a backward branch loop accurately', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            // Loops 3 times, accumulating $s0 = 3 + 2 + 1 = 6
            const { instructions, errors } = assembler.assemble(`
                ADDI $t0, $zero, 3     # counter = 3
                ADDI $s0, $zero, 0     # sum = 0
                loop:
                BEQ  $t0, $zero, done  # if counter == 0, exit loop
                ADD  $s0, $s0, $t0     # sum += counter
                ADDI $t0, $t0, -1      # counter -= 1
                BEQ  $zero, $zero, loop
                done:
                ADDI $s1, $s0, 4       # $s1 = 10
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            cpu.run();

            assert.strictEqual(cpu.registerFile.read('$t0'), 0);
            assert.strictEqual(cpu.registerFile.read('$s0'), 6);
            assert.strictEqual(cpu.registerFile.read('$s1'), 10);
        });

        test('ignores writes to $zero during execution and supports reset()', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            const { instructions, errors } = assembler.assemble(`
                ADDI $zero, $zero, 55
                ADDI $t0, $zero, 12
                ADD  $zero, $t0, $t0
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            const t1 = cpu.step();
            assert.strictEqual(cpu.registerFile.read('$zero'), 0);
            assert.strictEqual(t1.writeBack.written, false);
            assert.strictEqual(t1.changes.registers.length, 0);

            cpu.run();
            assert.strictEqual(cpu.registerFile.read('$zero'), 0);
            assert.strictEqual(cpu.registerFile.read('$t0'), 12);

            cpu.reset();
            assert.strictEqual(cpu.pc.get(), 0);
            assert.strictEqual(cpu.registerFile.read('$t0'), 0);
            assert.strictEqual(cpu.isHalted(), false);
        });
    });
}
