import { formatAddress, formatValue } from './numberFormat.js';

/**
 * Concise, data-driven explanations and Help reference data.
 */

export const STAGE_NAMES = Object.freeze([
    'Fetch',
    'Decode',
    'Operand Fetch',
    'Execute',
    'Memory',
    'Write Back',
    'PC Update'
]);

/**
 * Short (<= 12 word) descriptions for datapath hover tooltips and tiny click popovers.
 */
export const DATAPATH_COMPONENTS = Object.freeze({
    pc:          { name: 'PC',           text: 'Holds the byte address of the current instruction.' },
    pc_adder:    { name: 'PC + 4',       text: 'Adds 4 to compute the next sequential instruction address.' },
    imem:        { name: 'Instr Memory', text: 'Reads the 32-bit machine instruction at the current PC.' },
    control:     { name: 'Control',      text: 'Decodes the opcode into datapath control signals.' },
    mux_regdst:  { name: 'Mux (RegDst)', text: 'Chooses rd (1) or rt (0) as destination register.' },
    regfile:     { name: 'Registers',    text: 'Reads rs and rt; writes result when RegWrite is ON.' },
    sign_extend: { name: 'Sign Extend',  text: 'Expands the 16-bit immediate to a signed 32-bit value.' },
    alu_control: { name: 'ALU Control',  text: 'Picks the ALU operation from ALUOp and funct bits.' },
    mux_alusrc:  { name: 'Mux (ALUSrc)', text: 'Chooses register rt (0) or immediate (1) for ALU.' },
    alu:         { name: 'ALU',          text: 'Performs arithmetic/logic and sets the Zero flag.' },
    shift_left_2:{ name: 'Shift << 2',   text: 'Multiplies the branch offset by 4 for byte addressing.' },
    branch_adder:{ name: 'Branch Add',   text: 'Adds PC + 4 and shifted offset for branch target.' },
    and_gate:    { name: 'AND',          text: 'Sets PCSrc = 1 when Branch and Zero are both 1.' },
    dmem:        { name: 'Data Memory',  text: 'Reads (LW) or writes (SW) 32-bit data words.' },
    mux_memtoreg:{ name: 'Mux (MemtoReg)', text: 'Chooses ALU result (0) or Data Memory (1) to save.' },
    mux_pcsrc:   { name: 'Mux (PCSrc)',  text: 'Chooses PC + 4 (0), Branch target (1), or Jump.' }
});

export const INSTRUCTION_GUIDE = Object.freeze([
    { op: 'ADD rd, rs, rt',   desc: 'Adds rs and rt, saves result in rd.' },
    { op: 'SUB rd, rs, rt',   desc: 'Subtracts rt from rs, saves result in rd.' },
    { op: 'AND rd, rs, rt',   desc: 'Bitwise AND of rs and rt into rd.' },
    { op: 'OR  rd, rs, rt',   desc: 'Bitwise OR of rs and rt into rd.' },
    { op: 'SLT rd, rs, rt',   desc: 'Sets rd = 1 if rs < rt (signed), else 0.' },
    { op: 'ADDI rt, rs, imm', desc: 'Adds rs and 16-bit immediate into rt.' },
    { op: 'LW rt, off(rs)',   desc: 'Loads word from Data Memory into rt.' },
    { op: 'SW rt, off(rs)',   desc: 'Stores rt word into Data Memory.' },
    { op: 'BEQ rs, rt, lbl',  desc: 'Branches to lbl when rs equals rt.' },
    { op: 'J label',          desc: 'Jumps unconditionally to label.' },
    { op: 'NOP',              desc: 'No operation; advances PC by 4.' }
]);

export const KEYBOARD_SHORTCUTS = Object.freeze([
    { keys: 'F5',       action: 'Run program continuously' },
    { keys: 'F10',      action: 'Step one full instruction' },
    { keys: 'F11',      action: 'Step one logical stage (1–7)' },
    { keys: 'Esc',      action: 'Pause running program or close dialog' },
    { keys: 'Ctrl + R', action: 'Reset PC, registers, and memory' }
]);

export const ABOUT_LIMITATIONS = Object.freeze([
    'Supports 11 MIPS instructions: ADD, SUB, AND, OR, SLT, ADDI, LW, SW, BEQ, J, NOP.',
    'Software educational model (no physical hardware or FPGA synthesis).',
    'Single-cycle only: excludes pipelining, caches, multicore, and interrupts.'
]);

/**
 * Generates one plain-English sentence from a CPUEngine trace for the bottom bar.
 */
export function explainInstructionTrace(trace, mode = 'dec') {
    if (!trace) {
        return 'Press Assemble, then Step.';
    }

    const { decoded, registerRead, signExtendedImmediate, alu, memory, writeBack, branch, jump } = trace;
    const src = (trace.instruction.source || decoded.mnemonic).replace(/\s+/g, ' ').trim();
    const fmt = (v) => formatValue(v, mode, { compact: true });
    const fmtAddr = (a) => formatAddress(a, mode, { compact: true });

    switch (decoded.mnemonic) {
        case 'ADD':
            return `${src}: adds ${registerRead.rsName} and ${registerRead.rtName}, saves ${fmt(alu.result)} in ${writeBack.registerName}.`;
        case 'SUB':
            return `${src}: subtracts ${registerRead.rtName} from ${registerRead.rsName}, saves ${fmt(alu.result)} in ${writeBack.registerName}.`;
        case 'AND':
            return `${src}: bitwise ANDs ${registerRead.rsName} and ${registerRead.rtName}, saves ${fmt(alu.result)} in ${writeBack.registerName}.`;
        case 'OR':
            return `${src}: bitwise ORs ${registerRead.rsName} and ${registerRead.rtName}, saves ${fmt(alu.result)} in ${writeBack.registerName}.`;
        case 'SLT':
            return `${src}: sets ${writeBack.registerName} = ${fmt(alu.result)} (${registerRead.rsName} < ${registerRead.rtName}).`;
        case 'ADDI':
            return `${src}: adds ${registerRead.rsName} and ${fmt(signExtendedImmediate)}, saves ${fmt(alu.result)} in ${writeBack.registerName}.`;
        case 'LW':
            return `${src}: loads ${fmt(memory.readValue)} from Data Memory[${fmtAddr(memory.address)}] into ${writeBack.registerName}.`;
        case 'SW':
            return `${src}: stores ${registerRead.rtName} (${fmt(memory.writeValue)}) into Data Memory[${fmtAddr(memory.address)}].`;
        case 'BEQ':
            return branch.taken
                ? `${src}: ${registerRead.rsName} == ${registerRead.rtName}, jumps to ${fmtAddr(branch.target)}.`
                : `${src}: ${registerRead.rsName} != ${registerRead.rtName}, moves to ${fmtAddr(trace.nextPc)}.`;
        case 'J':
            return `${src}: jumps unconditionally to ${fmtAddr(jump?.target ?? trace.nextPc)}.`;
        case 'NOP':
            return 'NOP: no changes made, PC advances by 4.';
        default:
            return `${src}: ALU result ${fmt(alu.result)}, next PC ${fmtAddr(trace.nextPc)}.`;
    }
}

/**
 * Generates up to 2 short lines for the Datapath "What happened" box.
 */
export function explainWhatHappened(trace, mode = 'dec') {
    if (!trace) {
        return 'Ready. Press Assemble, then Step or Run.';
    }

    const { decoded, registerRead, signExtendedImmediate, alu, memory, writeBack, branch, jump } = trace;
    const fmt = (v) => formatValue(v, mode, { compact: true });
    const fmtAddr = (a) => formatAddress(a, mode, { compact: true });

    switch (decoded.mnemonic) {
        case 'ADD':
            return `ADD: ${registerRead.rsName} (${fmt(alu.inputA)}) + ${registerRead.rtName} (${fmt(alu.inputB)}) = ${fmt(alu.result)}, saved in ${writeBack.registerName}.`;
        case 'SUB':
            return `SUB: ${registerRead.rsName} (${fmt(alu.inputA)}) - ${registerRead.rtName} (${fmt(alu.inputB)}) = ${fmt(alu.result)}, saved in ${writeBack.registerName}.`;
        case 'AND':
            return `AND: ${registerRead.rsName} (${fmt(alu.inputA)}) & ${registerRead.rtName} (${fmt(alu.inputB)}) = ${fmt(alu.result)}, saved in ${writeBack.registerName}.`;
        case 'OR':
            return `OR: ${registerRead.rsName} (${fmt(alu.inputA)}) | ${registerRead.rtName} (${fmt(alu.inputB)}) = ${fmt(alu.result)}, saved in ${writeBack.registerName}.`;
        case 'SLT':
            return `SLT: ${registerRead.rsName} (${fmt(alu.inputA)}) < ${registerRead.rtName} (${fmt(alu.inputB)}) -> ${fmt(alu.result)} in ${writeBack.registerName}.`;
        case 'ADDI':
            return `ADDI: ${registerRead.rsName} (${fmt(alu.inputA)}) + ${fmt(signExtendedImmediate)} = ${fmt(alu.result)}, saved in ${writeBack.registerName}.`;
        case 'LW':
            return `LW: loaded ${fmt(memory.readValue)} from Mem[${fmtAddr(memory.address)}] into ${writeBack.registerName}.`;
        case 'SW':
            return `SW: stored ${registerRead.rtName} (${fmt(memory.writeValue)}) into Mem[${fmtAddr(memory.address)}].`;
        case 'BEQ':
            return branch.taken
                ? `BEQ: ${registerRead.rsName} == ${registerRead.rtName}, branch TAKEN to ${fmtAddr(branch.target)}.`
                : `BEQ: ${registerRead.rsName} != ${registerRead.rtName}, branch NOT taken.`;
        case 'J':
            return `J: jumped to ${fmtAddr(jump?.target ?? trace.nextPc)}.`;
        case 'NOP':
            return 'NOP: idle cycle, PC advances by 4.';
        default:
            return explainInstructionTrace(trace, mode);
    }
}
