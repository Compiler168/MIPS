import { assert } from './testFramework.js';
import { Assembler } from '../src/assembler/assembler.js';
import { CPUEngine } from '../src/cpu/cpuEngine.js';
import { buildExecutionSummary } from '../src/cpu/summary.js';
import { computeDatapathActivation } from '../src/ui/datapath/datapathData.js';
import { EXAMPLE_PROGRAMS } from '../src/ui/examples.js';
import { explainInstructionTrace } from '../src/ui/explanations.js';

export function registerEndToEndTests(suite) {
    suite('End-to-End Programs, Edge Cases & Infinite-Loop Protection', (test) => {
        test('executes a full end-to-end program covering all 8 supported instructions', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            const { instructions, errors } = assembler.assemble(`
                # Exercise ADDI, ADD, SUB, AND, OR, SW, LW, BEQ
                ADDI $t0, $zero, 12
                ADDI $t1, $zero, 10
                ADD  $t2, $t0, $t1       # 22
                SUB  $t3, $t0, $t1       # 2
                AND  $t4, $t0, $t1       # 8
                OR   $t5, $t0, $t1       # 14
                SW   $t2, 16($zero)      # Mem[16] = 22
                LW   $s0, 16($zero)      # $s0 = 22
                BEQ  $s0, $t2, match
                ADDI $s1, $zero, 999     # skipped
                match:
                ADDI $s1, $zero, 1
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            const result = cpu.run();
            assert.strictEqual(result.halted, true);
            assert.strictEqual(cpu.registerFile.read('$t2'), 22);
            assert.strictEqual(cpu.registerFile.read('$t3'), 2);
            assert.strictEqual(cpu.registerFile.read('$t4'), 8);
            assert.strictEqual(cpu.registerFile.read('$t5'), 14);
            assert.strictEqual(cpu.registerFile.read('$s0'), 22);
            assert.strictEqual(cpu.registerFile.read('$s1'), 1);
            assert.strictEqual(cpu.dataMemory.read(16), 22);
        });

        test('executes Sum of 1..10 loop accurately (55)', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            const { instructions, errors } = assembler.assemble(`
                ADDI $t0, $zero, 1
                ADDI $t1, $zero, 11
                ADDI $s0, $zero, 0
                loop:
                BEQ  $t0, $t1, done
                ADD  $s0, $s0, $t0
                ADDI $t0, $t0, 1
                BEQ  $zero, $zero, loop
                done:
                SW   $s0, 0($zero)
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            const { halted, cycles } = cpu.run();
            assert.strictEqual(halted, true);
            assert.strictEqual(cycles, 45);
            assert.strictEqual(cpu.registerFile.read('$s0'), 55);
            assert.strictEqual(cpu.dataMemory.read(0), 55);
        });

        test('handles negative immediates and negative base+offset memory addressing', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            const { instructions, errors } = assembler.assemble(`
                ADDI $sp, $zero, 32
                ADDI $t0, $zero, -32768
                SW   $t0, -8($sp)        # Mem[24] = -32768
                LW   $t1, -8($sp)        # $t1 = -32768
                ADDI $t2, $t1, -1        # -32769
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            cpu.run();

            assert.strictEqual(cpu.dataMemory.read(24), -32768);
            assert.strictEqual(cpu.registerFile.read('$t1'), -32768);
            assert.strictEqual(cpu.registerFile.read('$t2'), -32769);
        });

        test('throws clear runtime errors on misaligned or out-of-range memory access', () => {
            const assembler = new Assembler();

            const misaligned = assembler.assemble(`
                ADDI $t0, $zero, 2
                LW   $t1, 0($t0)
            `);
            const cpu1 = new CPUEngine();
            cpu1.loadProgram(misaligned.instructions);
            assert.throws(() => cpu1.run(), /Misaligned/);

            const outOfRange = assembler.assemble(`
                ADDI $t0, $zero, 2000
                SW   $zero, 0($t0)
            `);
            const cpu2 = new CPUEngine();
            cpu2.loadProgram(outOfRange.instructions);
            assert.throws(() => cpu2.run(), /out of range/);
        });

        test('protects against infinite loops via maxCycles limit', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();

            const { instructions, errors } = assembler.assemble(`
                loop: BEQ $zero, $zero, loop
            `);
            assert.strictEqual(errors.length, 0);

            cpu.loadProgram(instructions);
            assert.throws(() => cpu.run(50), /maxCycles \(50\) limit/);
        });

        test('datapath activation and plain-language explanations produce consistent results', () => {
            const assembler = new Assembler();
            const cpu = new CPUEngine();
            const { instructions } = assembler.assemble('ADDI $t0, $zero, 10\nLW $t1, 0($zero)');
            cpu.loadProgram(instructions);
            const { traces } = cpu.run();

            const addiAct = computeDatapathActivation(traces[0], 6);
            assert.strictEqual(addiAct.activeComponents.has('dmem'), false);
            assert.ok(explainInstructionTrace(traces[0]).includes('$t0'));

            const lwAct = computeDatapathActivation(traces[1], 6);
            assert.strictEqual(lwAct.activeComponents.has('dmem'), true);
            assert.ok(explainInstructionTrace(traces[1]).includes('Data Memory'));
        });

        test('executes Mixed Program (all 11 instructions: ADDI, ADD, SUB, AND, OR, SLT, SW, LW, BEQ, J, NOP) and builds summary', () => {
            const mixed = EXAMPLE_PROGRAMS.find((e) => e.id === 'mixed-program');
            assert.ok(mixed);

            const assembler = new Assembler();
            const { instructions, errors } = assembler.assemble(mixed.code);
            assert.strictEqual(errors.length, 0);

            const cpu = new CPUEngine();
            cpu.loadProgram(instructions);
            const runRes = cpu.run();
            assert.strictEqual(runRes.halted, true);

            assert.strictEqual(cpu.registerFile.read('$t0'), 10);
            assert.strictEqual(cpu.registerFile.read('$t1'), 5);
            assert.strictEqual(cpu.registerFile.read('$t2'), 15);
            assert.strictEqual(cpu.registerFile.read('$t3'), 5);
            assert.strictEqual(cpu.registerFile.read('$t4'), 0);
            assert.strictEqual(cpu.registerFile.read('$t5'), 15);
            assert.strictEqual(cpu.registerFile.read('$t6'), 1);
            assert.strictEqual(cpu.registerFile.read('$s0'), 15);
            assert.strictEqual(cpu.registerFile.read('$s1'), 6);
            assert.strictEqual(cpu.dataMemory.read(0), 15);
            assert.strictEqual(cpu.dataMemory.read(4), 6);

            const summary = buildExecutionSummary({
                traces: runRes.traces,
                snapshot: cpu.getSnapshot()
            });
            assert.strictEqual(summary.totalInstructions, runRes.cycles);
            assert.ok(summary.nonZeroRegisters.length >= 9);
            assert.strictEqual(summary.nonZeroMemory.length, 2);
        });

        test('supports SLT, J, NOP, binary 0b immediates, and $zero summary warnings', () => {
            const assembler = new Assembler();
            const { instructions, errors } = assembler.assemble(`
                ADDI $t0, $zero, 0b1010   # 10
                ADDI $t1, $zero, -5
                SLT  $t2, $t1, $t0        # 1 (-5 < 10)
                ADDI $zero, $zero, 42     # ignored write warning
                J    skip
                ADDI $t3, $zero, 999      # jumped over
                skip:
                NOP
            `);
            assert.strictEqual(errors.length, 0);

            const cpu = new CPUEngine();
            cpu.loadProgram(instructions);
            const { traces } = cpu.run();

            assert.strictEqual(cpu.registerFile.read('$t0'), 10);
            assert.strictEqual(cpu.registerFile.read('$t1'), -5);
            assert.strictEqual(cpu.registerFile.read('$t2'), 1);
            assert.strictEqual(cpu.registerFile.read('$t3'), 0);
            assert.strictEqual(cpu.registerFile.read('$zero'), 0);

            const summary = buildExecutionSummary({ traces, snapshot: cpu.getSnapshot() });
            assert.ok(summary.warnings.some((w) => /wrote to \$zero, ignored/.test(w)));

            const loopSummary = buildExecutionSummary({ traces: [], snapshot: cpu.getSnapshot(), stoppedByLimit: true, maxSteps: 10000 });
            assert.ok(loopSummary.warnings.some((w) => /10000 steps/.test(w)));
        });
    });
}
