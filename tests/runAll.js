import { createTestRunner } from './testFramework.js';
import { registerConstantsTests } from './constants.test.js';
import { registerRegisterFileTests } from './registerFile.test.js';
import { registerALUTests } from './alu.test.js';
import { registerMemoryTests } from './memory.test.js';
import { registerProgramCounterTests } from './programCounter.test.js';
import { registerControlUnitTests } from './controlUnit.test.js';
import { registerAssemblerTests } from './assembler.test.js';
import { registerCPUEngineTests } from './cpuEngine.test.js';
import { registerEndToEndTests } from './e2e.test.js';
import { registerNumberFormatTests } from './numberFormat.test.js';

/**
 * Registers and executes all unit and end-to-end tests across Modules 1 to 5.
 */
export async function runAllTests() {
    const runner = createTestRunner();
    registerConstantsTests(runner.suite);
    registerRegisterFileTests(runner.suite);
    registerALUTests(runner.suite);
    registerMemoryTests(runner.suite);
    registerProgramCounterTests(runner.suite);
    registerControlUnitTests(runner.suite);
    registerAssemblerTests(runner.suite);
    registerCPUEngineTests(runner.suite);
    registerNumberFormatTests(runner.suite);
    registerEndToEndTests(runner.suite);
    return runner.run();
}

// Allow running directly via `node tests/runAll.js` in addition to the browser runner
const isNodeCli = typeof process !== 'undefined' && typeof document === 'undefined';
if (isNodeCli) {
    const summary = await runAllTests();
    for (const suite of summary.suites) {
        console.log(`\n${suite.name}`);
        for (const test of suite.tests) {
            const status = test.passed ? 'PASS' : 'FAIL';
            console.log(`  [${status}] ${test.name}`);
            if (!test.passed) {
                console.error(`         ${test.error}`);
            }
        }
    }
    console.log(`\nSummary: ${summary.passed}/${summary.total} passed, ${summary.failed} failed (${summary.durationMs} ms)`);
    if (summary.failed > 0) {
        process.exitCode = 1;
    }
}
