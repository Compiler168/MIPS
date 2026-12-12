import { assert } from './testFramework.js';
import { Assembler } from '../src/assembler/assembler.js';
import { CPUEngine } from '../src/cpu/cpuEngine.js';
import { buildExecutionSummary } from '../src/cpu/summary.js';
import { computeDatapathActivation, getStagePhases } from '../src/ui/datapath/datapathData.js';
import { EXAMPLE_PROGRAMS } from '../src/ui/examples.js';
import { buildStageEducation, explainInstructionTrace, explainStage } from '../src/ui/explanations.js';
import { SPEED_PRESETS } from '../src/ui/controls.js';
import { loadSettings } from '../src/ui/storage.js';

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

        test('isolates single active stage and marks skipped stages for ADDI, ADD, and NOP', () => {
            const assembler = new Assembler();
            const { instructions, errors } = assembler.assemble(`
                ADDI $t0, $zero, 10
                ADDI $t1, $zero, 5
                ADD  $t2, $t0, $t1
                NOP
            `);
            assert.strictEqual(errors.length, 0);

            const cpu = new CPUEngine();
            cpu.loadProgram(instructions);
            const { traces } = cpu.run();

            // ADDI: Stage 0 (Fetch) lights PC/IMem only; Stage 3 (Execute) lights ALU only; Stage 4 (Memory) skipped
            const addiFetch = computeDatapathActivation(traces[0], 0, { currentStageOnly: true });
            assert.strictEqual(addiFetch.activeComponents.has('pc'), true);
            assert.strictEqual(addiFetch.activeComponents.has('imem'), true);
            assert.strictEqual(addiFetch.activeComponents.has('alu'), false);

            const addiExec = computeDatapathActivation(traces[0], 3, { currentStageOnly: true });
            assert.strictEqual(addiExec.activeComponents.has('alu'), true);
            assert.strictEqual(addiExec.activeComponents.has('imem'), false);
            assert.strictEqual(addiExec.activeComponents.has('regfile'), false);

            const addiMem = computeDatapathActivation(traces[0], 4, { currentStageOnly: true });
            assert.strictEqual(addiMem.activeComponents.size, 0);
            assert.strictEqual(addiMem.stageStates[4], 'skipped');
            assert.strictEqual(explainStage(traces[0], 4).skipped, true);

            // ADD: Stage 2 (Operand Fetch) reads rs & rt (no sign_extend); Stage 5 (Write Back) writes $t2=15
            const addOp = computeDatapathActivation(traces[2], 2, { currentStageOnly: true });
            assert.strictEqual(addOp.activeComponents.has('regfile'), true);
            assert.strictEqual(addOp.activeComponents.has('sign_extend'), false);
            assert.strictEqual(addOp.activeWires.has('w-imem-rt'), true);

            const addWb = computeDatapathActivation(traces[2], 5, { currentStageOnly: true });
            assert.strictEqual(addWb.activeComponents.has('regfile'), true);
            assert.strictEqual(addWb.activeComponents.has('alu'), false);
            assert.ok(explainStage(traces[2], 5).text.includes('15'));

            // NOP: Stages 2, 3, 4, 5 are all skipped with zero active components
            for (const s of [2, 3, 4, 5]) {
                const nopStage = computeDatapathActivation(traces[3], s, { currentStageOnly: true });
                assert.strictEqual(nopStage.activeComponents.size, 0);
                assert.strictEqual(nopStage.stageStates[s], 'skipped');
                assert.strictEqual(explainStage(traces[3], s).skipped, true);
            }
            const nopPc = computeDatapathActivation(traces[3], 6, { currentStageOnly: true });
            assert.strictEqual(nopPc.activeComponents.has('pc'), true);
            assert.strictEqual(nopPc.activeComponents.has('mux_pcsrc'), true);
        });

        test('Learning Mode speeds, multi-phase sub-steps, and educational details work for ADDI, ADD, and NOP', () => {
            assert.strictEqual(SPEED_PRESETS['very-slow'], 5000);
            assert.strictEqual(SPEED_PRESETS.slow, 3000);
            assert.strictEqual(SPEED_PRESETS.normal, 1500);
            assert.strictEqual(SPEED_PRESETS.fast, 500);
            assert.strictEqual(loadSettings().stageSpeed, 'very-slow');

            const assembler = new Assembler();
            const { instructions, errors } = assembler.assemble(`
                ADDI $t0, $zero, 10
                ADDI $t1, $zero, 5
                ADD  $t2, $t0, $t1
                NOP
            `);
            assert.strictEqual(errors.length, 0);

            const cpu = new CPUEngine();
            cpu.loadProgram(instructions);
            const { traces } = cpu.run();
            assert.strictEqual(cpu.registerFile.read('$t2'), 15);

            // ADD $t2, $t0, $t1: Fetch has 2 phases (PC then IMem), Operands has 2 phases (10 then 5), Execute has 2 phases (10+5 then 15)
            const addTrace = traces[2];
            const fetchPhases = getStagePhases(addTrace, 0);
            assert.strictEqual(fetchPhases.length, 2);
            assert.strictEqual(fetchPhases[0].components.length, 1);
            assert.strictEqual(fetchPhases[0].components[0], 'pc');
            assert.ok(fetchPhases[1].components.includes('imem'));

            const opPhases = getStagePhases(addTrace, 2);
            assert.strictEqual(opPhases.length, 2);
            assert.strictEqual(opPhases[0].packets[0].label, '$t0=10');
            assert.strictEqual(opPhases[1].packets[1].label, '5');

            const execEdu0 = buildStageEducation(addTrace, 3, 0);
            const execEdu1 = buildStageEducation(addTrace, 3, 1);
            assert.ok(execEdu0.what.includes('10') && execEdu0.what.includes('5'));
            assert.ok(execEdu1.simple.includes('15'));

            const memEdu = buildStageEducation(addTrace, 4, 0);
            assert.strictEqual(memEdu.skipped, true);
            assert.ok(/skipped/i.test(memEdu.what));

            const wbEdu = buildStageEducation(addTrace, 5, 0);
            assert.ok(wbEdu.simple.includes('$t2') && wbEdu.simple.includes('15'));

            // NOP skips Operands, Execute, Memory, Write Back cleanly
            for (const s of [2, 3, 4, 5]) {
                assert.strictEqual(buildStageEducation(traces[3], s, 0).skipped, true);
            }
        });
    });
}
