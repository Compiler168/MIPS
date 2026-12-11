/**
 * Execution Result Summary helper for the Single-Cycle MIPS Processor.
 * Pure computation with zero DOM dependencies.
 */

/**
 * Builds a structured summary after executing a program (or partial run).
 *
 * @param {{
 *   traces?: object[],
 *   snapshot?: object|null,
 *   stoppedByLimit?: boolean,
 *   maxSteps?: number
 * }} [options]
 * @returns {{
 *   totalInstructions: number,
 *   totalCycles: number,
 *   nonZeroRegisters: Array<{index: number, name: string, value: number, hex: string}>,
 *   nonZeroMemory: Array<{index: number, address: number, hexAddress: string, value: number, hex: string}>,
 *   warnings: string[]
 * }}
 */
export function buildExecutionSummary({
    traces = [],
    snapshot = null,
    stoppedByLimit = false,
    maxSteps = 10000
} = {}) {
    const warnings = [];
    let zeroWriteSeen = false;

    for (const trace of traces) {
        if (
            !zeroWriteSeen &&
            trace &&
            trace.writeBack &&
            trace.writeBack.enabled &&
            trace.writeBack.register === 0 &&
            trace.decoded?.mnemonic !== 'NOP'
        ) {
            warnings.push(`Cycle ${trace.cycle}: wrote to $zero, ignored`);
            zeroWriteSeen = true;
        }
    }

    if (stoppedByLimit) {
        warnings.push(`infinite loop stopped after ${maxSteps} steps`);
    }

    return {
        totalInstructions: traces.length,
        totalCycles: snapshot ? snapshot.cycleCount : traces.length,
        nonZeroRegisters: (snapshot?.registers || []).filter((r) => r.value !== 0),
        nonZeroMemory: (snapshot?.dataMemory || []).filter((m) => m.value !== 0),
        warnings
    };
}
