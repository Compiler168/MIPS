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

/**
 * Generates stage-specific title and plain-language explanation for stages 0..6.
 */
export function explainStage(trace, stageIndex, mode = 'dec') {
    if (!trace) {
        return { stageTitle: 'What happened', text: 'Ready. Press Assemble, then Step or Run.', skipped: false };
    }

    const { decoded, controlSignals: sig, registerRead, signExtendedImmediate, alu, memory, writeBack, branch, jump } = trace;
    const fmt = (v) => formatValue(v, mode, { compact: true });
    const fmtAddr = (a) => formatAddress(a, mode, { compact: true });
    const mnemonic = decoded.mnemonic;
    const isJump = Boolean(jump?.isJump || sig.Jump === 1);
    const isNop = mnemonic === 'NOP';
    const usesMemory = sig.MemRead === 1 || sig.MemWrite === 1;
    const writesReg = sig.RegWrite === 1;
    const stageName = STAGE_NAMES[stageIndex] || 'Stage';

    switch (stageIndex) {
        case 0:
            return {
                stageTitle: `Stage 1 · ${stageName}`,
                text: `Fetches ${trace.instruction.hex} (${mnemonic}) at PC = ${fmtAddr(trace.pc)} and computes PC + 4 = ${fmtAddr(trace.pcPlus4)}.`,
                skipped: false
            };
        case 1:
            return {
                stageTitle: `Stage 2 · ${stageName}`,
                text: isNop
                    ? 'Control Unit decodes NOP: RegWrite=0, MemRead=0, MemWrite=0, Branch=0.'
                    : isJump
                        ? `Control Unit decodes J (opcode 0x02): sets Jump=1 and disables register/memory writes.`
                        : `Control Unit decodes ${mnemonic}: RegDst=${sig.RegDst}, ALUSrc=${sig.ALUSrc}, MemtoReg=${sig.MemtoReg}, RegWrite=${sig.RegWrite}, MemRead=${sig.MemRead}, MemWrite=${sig.MemWrite}, Branch=${sig.Branch}, ALUOp=${sig.ALUOp}.`,
                skipped: false
            };
        case 2:
            if (isNop || isJump) {
                return {
                    stageTitle: `Stage 3 · ${stageName} (Skipped)`,
                    text: `Skipped — ${mnemonic} does not read registers or sign-extend an operand.`,
                    skipped: true
                };
            }
            if (sig.ALUSrc === 1) {
                return {
                    stageTitle: `Stage 3 · ${stageName}`,
                    text: `Reads ${registerRead.rsName} (${fmt(registerRead.rsValue)}) from Registers and sign-extends immediate ${fmt(signExtendedImmediate)}.`,
                    skipped: false
                };
            }
            return {
                stageTitle: `Stage 3 · ${stageName}`,
                text: `Reads ${registerRead.rsName} (${fmt(registerRead.rsValue)}) and ${registerRead.rtName} (${fmt(registerRead.rtValue)}) from Register File.${writesReg ? ` Selects ${decoded.rdName} as destination.` : ''}`,
                skipped: false
            };
        case 3:
            if (isNop || isJump) {
                return {
                    stageTitle: `Stage 4 · ${stageName} (Skipped)`,
                    text: `Skipped — ${mnemonic} does not perform an ALU calculation.`,
                    skipped: true
                };
            }
            return {
                stageTitle: `Stage 4 · ${stageName}`,
                text: `ALU (${alu.operation}, ${sig.ALUControl}) computes ${fmt(alu.inputA)} and ${fmt(alu.inputB)} = ${fmt(alu.result)} (Zero=${alu.zero ? 1 : 0}).`,
                skipped: false
            };
        case 4:
            if (!usesMemory) {
                return {
                    stageTitle: `Stage 5 · ${stageName} (Skipped)`,
                    text: `Skipped — ${mnemonic} does not access Data Memory (MemRead=0, MemWrite=0).`,
                    skipped: true
                };
            }
            return {
                stageTitle: `Stage 5 · ${stageName}`,
                text: memory.read
                    ? `Reads word ${fmt(memory.readValue)} from Data Memory[${fmtAddr(memory.address)}].`
                    : `Writes ${registerRead.rtName} (${fmt(memory.writeValue)}) into Data Memory[${fmtAddr(memory.address)}].`,
                skipped: false
            };
        case 5:
            if (!writesReg) {
                return {
                    stageTitle: `Stage 6 · ${stageName} (Skipped)`,
                    text: `Skipped — RegWrite=0, so ${mnemonic} writes nothing back to Register File.`,
                    skipped: true
                };
            }
            if (writeBack.register === 0) {
                return {
                    stageTitle: `Stage 6 · ${stageName}`,
                    text: `Attempts to write ${fmt(writeBack.value)} to $zero, but $zero always stays 0.`,
                    skipped: false
                };
            }
            return {
                stageTitle: `Stage 6 · ${stageName}`,
                text: `Writes ${fmt(writeBack.value)} into register ${writeBack.registerName} (MemtoReg=${sig.MemtoReg}, RegWrite=1).`,
                skipped: false
            };
        case 6:
        default:
            if (isJump) {
                return {
                    stageTitle: `Stage 7 · ${stageName}`,
                    text: `Jump=1 selects jump target and updates PC to ${fmtAddr(trace.nextPc)}.`,
                    skipped: false
                };
            }
            if (sig.Branch === 1) {
                return {
                    stageTitle: `Stage 7 · ${stageName}`,
                    text: branch.taken
                        ? `Branch=1 & Zero=1 (PCSrc=1): updates PC to branch target ${fmtAddr(trace.nextPc)}.`
                        : `Branch=1 & Zero=0 (PCSrc=0): branch not taken, updates PC to ${fmtAddr(trace.nextPc)}.`,
                    skipped: false
                };
            }
            return {
                stageTitle: `Stage 7 · ${stageName}`,
                text: `PCSrc=0 selects PC + 4 and updates PC from ${fmtAddr(trace.pc)} to ${fmtAddr(trace.nextPc)}.`,
                skipped: false
            };
    }
}

/**
 * Generates structured beginner-friendly details for the Educational Explanation Panel.
 * Supports sub-step phases within a stage (phaseIndex = 0 or 1).
 */
export function buildStageEducation(trace, stageIndex, phaseIndex = 1, mode = 'dec') {
    if (!trace) {
        return {
            stageTitle: 'Ready',
            activeComponent: 'None',
            what: 'Waiting to start execution.',
            why: 'Programs must be assembled into Instruction Memory before running.',
            dataIn: '—',
            dataOut: '—',
            simple: 'Press Start Learning (5s/stage) or Next Stage to watch step by step.',
            skipped: false
        };
    }

    const { decoded, controlSignals: sig, registerRead, signExtendedImmediate, alu, memory, writeBack, branch, jump } = trace;
    const fmt = (v) => formatValue(v, mode, { compact: true });
    const fmtAddr = (a) => formatAddress(a, mode, { compact: true });
    const mnemonic = decoded.mnemonic;
    const isJump = Boolean(jump?.isJump || sig.Jump === 1);
    const isNop = mnemonic === 'NOP';
    const usesMemory = sig.MemRead === 1 || sig.MemWrite === 1;
    const writesReg = sig.RegWrite === 1;
    const stageName = STAGE_NAMES[stageIndex] || 'Stage';

    switch (stageIndex) {
        case 0: // Fetch
            if (phaseIndex === 0) {
                return {
                    stageTitle: `Stage 1 / 7 · ${stageName} (1/2: Read PC)`,
                    activeComponent: 'Program Counter (PC)',
                    what: `PC holds address ${fmtAddr(trace.pc)} and sends it to Instruction Memory and PC+4 Adder.`,
                    why: 'The CPU must know which memory address contains the current instruction.',
                    dataIn: `PC = ${fmtAddr(trace.pc)}`,
                    dataOut: `Address ${fmtAddr(trace.pc)} → Instr Memory & PC+4`,
                    simple: `PC points to ${fmtAddr(trace.pc)} so Instruction Memory knows what to fetch.`,
                    skipped: false
                };
            }
            return {
                stageTitle: `Stage 1 / 7 · ${stageName} (2/2: Fetch Instruction)`,
                activeComponent: 'PC, Instr Memory, PC + 4',
                what: `Instruction Memory outputs ${trace.instruction.hex} (${mnemonic}); PC+4 computes ${fmtAddr(trace.pcPlus4)}.`,
                why: 'Fetching loads the 32-bit instruction bits so Control and Registers can inspect them.',
                dataIn: `Addr = ${fmtAddr(trace.pc)}`,
                dataOut: `Instr = ${trace.instruction.hex}, PC+4 = ${fmtAddr(trace.pcPlus4)}`,
                simple: `Fetched "${trace.instruction.source || mnemonic}" (${trace.instruction.hex}) from address ${fmtAddr(trace.pc)}.`,
                skipped: false
            };

        case 1: // Decode
            return {
                stageTitle: `Stage 2 / 7 · ${stageName}`,
                activeComponent: 'Control Unit',
                what: isNop
                    ? 'Control Unit reads 0x00000000 as NOP and keeps all write/memory signals OFF.'
                    : `Control Unit decodes opcode 0x${decoded.opcode.toString(16).padStart(2, '0').toUpperCase()} (${mnemonic}) and sets control signals.`,
                why: 'Control signals tell every multiplexer, register port, and memory block what to do this cycle.',
                dataIn: `opcode = 0x${decoded.opcode.toString(16).padStart(2, '0').toUpperCase()}${decoded.format === 'R' ? `, funct = 0x${decoded.funct.toString(16).padStart(2, '0').toUpperCase()}` : ''}`,
                dataOut: isNop
                    ? 'RegWrite=0, MemRead=0, MemWrite=0, Branch=0'
                    : isJump
                        ? 'Jump=1, RegWrite=0, MemRead=0, MemWrite=0'
                        : `RegDst=${sig.RegDst}, ALUSrc=${sig.ALUSrc}, MemtoReg=${sig.MemtoReg}, RegWrite=${sig.RegWrite}, MemRead=${sig.MemRead}, MemWrite=${sig.MemWrite}, Branch=${sig.Branch}, ALUOp=${sig.ALUOp}`,
                simple: isNop
                    ? 'Control Unit sees NOP: safely disables register and memory writes.'
                    : `Instruction is ${mnemonic}; Control Unit turns ${sig.RegWrite ? 'RegWrite ON' : 'RegWrite OFF'} and configures the path.`,
                skipped: false
            };

        case 2: // Operand Fetch
            if (isNop || isJump) {
                return {
                    stageTitle: `Stage 3 / 7 · ${stageName} (Skipped)`,
                    activeComponent: 'None (Stage Skipped)',
                    what: `${mnemonic} skips reading operands from the Register File.`,
                    why: isNop ? 'NOP performs no calculation.' : 'J only needs the 26-bit jump target, not register values.',
                    dataIn: 'None',
                    dataOut: 'None',
                    simple: `Operand Fetch skipped — ${mnemonic} does not need register operands.`,
                    skipped: true
                };
            }
            if (sig.ALUSrc === 1 && sig.MemWrite !== 1) {
                if (phaseIndex === 0) {
                    return {
                        stageTitle: `Stage 3 / 7 · ${stageName} (1/2: Read ${registerRead.rsName})`,
                        activeComponent: 'Register File',
                        what: `Register File reads source register ${registerRead.rsName} = ${fmt(registerRead.rsValue)}.`,
                        why: `${mnemonic} uses ${registerRead.rsName} as its base/first operand.`,
                        dataIn: `rs = ${registerRead.rsName}`,
                        dataOut: `${registerRead.rsName} = ${fmt(registerRead.rsValue)}`,
                        simple: `Reading ${registerRead.rsName} gives ${fmt(registerRead.rsValue)}.`,
                        skipped: false
                    };
                }
                return {
                    stageTitle: `Stage 3 / 7 · ${stageName} (2/2: Sign Extend & Dest)`,
                    activeComponent: 'Register File, Sign Extend, Mux (RegDst)',
                    what: `Sign Extend expands immediate ${fmt(signExtendedImmediate)} to 32 bits; RegDst=0 selects ${decoded.rtName}.`,
                    why: 'The ALU needs a full 32-bit operand and Register File needs the target register number.',
                    dataIn: `${registerRead.rsName}=${fmt(registerRead.rsValue)}, imm16=${fmt(signExtendedImmediate)}`,
                    dataOut: `R1=${fmt(registerRead.rsValue)}, Imm32=${fmt(signExtendedImmediate)}, Dest=${decoded.rtName}`,
                    simple: `Got ${registerRead.rsName} (${fmt(registerRead.rsValue)}) and immediate ${fmt(signExtendedImmediate)}; result will go to ${decoded.rtName}.`,
                    skipped: false
                };
            }
            if (phaseIndex === 0) {
                return {
                    stageTitle: `Stage 3 / 7 · ${stageName} (1/2: Read ${registerRead.rsName})`,
                    activeComponent: 'Register File',
                    what: `Register File reads first operand ${registerRead.rsName} = ${fmt(registerRead.rsValue)}.`,
                    why: 'The first ALU input (A) always comes from register rs.',
                    dataIn: `rs = ${registerRead.rsName}`,
                    dataOut: `ReadData1 = ${fmt(registerRead.rsValue)}`,
                    simple: `Sending ${fmt(registerRead.rsValue)} from ${registerRead.rsName} toward the ALU.`,
                    skipped: false
                };
            }
            return {
                stageTitle: `Stage 3 / 7 · ${stageName} (2/2: Read ${registerRead.rtName})`,
                activeComponent: sig.ALUSrc === 0 && writesReg ? 'Register File, Mux (RegDst)' : 'Register File, Sign Extend',
                what: sig.ALUSrc === 1
                    ? `Register File also reads ${registerRead.rtName} = ${fmt(registerRead.rtValue)} to store; Sign Extend prepares offset ${fmt(signExtendedImmediate)}.`
                    : `Register File also reads second operand ${registerRead.rtName} = ${fmt(registerRead.rtValue)}${writesReg ? `; RegDst=1 picks ${decoded.rdName}` : ''}.`,
                why: 'Both operands must reach the ALU (and Write Data if SW) before calculation starts.',
                dataIn: `rs=${registerRead.rsName}, rt=${registerRead.rtName}`,
                dataOut: `${registerRead.rsName}=${fmt(registerRead.rsValue)}, ${registerRead.rtName}=${fmt(registerRead.rtValue)}`,
                simple: `Both values ready: ${registerRead.rsName} = ${fmt(registerRead.rsValue)} and ${registerRead.rtName} = ${fmt(registerRead.rtValue)}.`,
                skipped: false
            };

        case 3: // Execute
            if (isNop || isJump) {
                return {
                    stageTitle: `Stage 4 / 7 · ${stageName} (Skipped)`,
                    activeComponent: 'None (Stage Skipped)',
                    what: `${mnemonic} does not run any arithmetic or logic calculation in the ALU.`,
                    why: isNop ? 'NOP performs no work.' : 'Jump target calculation uses dedicated shift logic, not the ALU.',
                    dataIn: 'None',
                    dataOut: 'None',
                    simple: `Execute skipped — ALU stays idle for ${mnemonic}.`,
                    skipped: true
                };
            }
            if (phaseIndex === 0) {
                return {
                    stageTitle: `Stage 4 / 7 · ${stageName} (1/2: Inputs Enter ALU)`,
                    activeComponent: 'Mux (ALUSrc), ALU Control, ALU',
                    what: `ALUSrc=${sig.ALUSrc} sends ${fmt(alu.inputA)} and ${fmt(alu.inputB)} into ALU; ALU Control sets ${alu.operation} (${sig.ALUControl}).`,
                    why: 'ALUSrc chooses between register rt or the sign-extended immediate before the ALU runs.',
                    dataIn: `A = ${fmt(alu.inputA)}, B = ${fmt(alu.inputB)}, Ctrl = ${alu.operation}`,
                    dataOut: `Computing ${fmt(alu.inputA)} ${alu.operation} ${fmt(alu.inputB)}...`,
                    simple: `Sending ${fmt(alu.inputA)} and ${fmt(alu.inputB)} into the ALU for ${alu.operation}.`,
                    skipped: false
                };
            }
            return {
                stageTitle: `Stage 4 / 7 · ${stageName} (2/2: ALU Result Ready)`,
                activeComponent: 'ALU',
                what: `ALU finishes ${alu.operation}: ${fmt(alu.inputA)} and ${fmt(alu.inputB)} = ${fmt(alu.result)} (Zero = ${alu.zero ? 1 : 0}).`,
                why: 'This result either becomes a register value, a RAM byte address, or a BEQ equality check.',
                dataIn: `A = ${fmt(alu.inputA)}, B = ${fmt(alu.inputB)}`,
                dataOut: `Result = ${fmt(alu.result)}, Zero = ${alu.zero ? 1 : 0}`,
                simple: `Calculation complete: ${fmt(alu.inputA)} (${alu.operation}) ${fmt(alu.inputB)} = ${fmt(alu.result)}.`,
                skipped: false
            };

        case 4: // Memory
            if (!usesMemory) {
                return {
                    stageTitle: `Stage 5 / 7 · ${stageName} (Skipped)`,
                    activeComponent: 'None (Memory Skipped)',
                    what: 'Memory operation skipped (MemRead=0, MemWrite=0).',
                    why: `${mnemonic} computes its answer without reading or writing Data Memory.`,
                    dataIn: 'None',
                    dataOut: 'Bypassed straight to Write Back / Next PC',
                    simple: `${mnemonic} does not require Data Memory — Memory operation skipped.`,
                    skipped: true
                };
            }
            return {
                stageTitle: `Stage 5 / 7 · ${stageName}`,
                activeComponent: 'Data Memory',
                what: memory.read
                    ? `Data Memory reads 32-bit word ${fmt(memory.readValue)} from byte address ${fmtAddr(memory.address)}.`
                    : `Data Memory stores ${registerRead.rtName} (${fmt(memory.writeValue)}) into byte address ${fmtAddr(memory.address)}.`,
                why: memory.read
                    ? 'LW brings data from RAM into the processor.'
                    : 'SW saves the register value permanently into RAM.',
                dataIn: memory.read ? `Addr = ${fmtAddr(memory.address)}` : `Addr = ${fmtAddr(memory.address)}, Data = ${fmt(memory.writeValue)}`,
                dataOut: memory.read ? `ReadData = ${fmt(memory.readValue)}` : `Mem[${fmtAddr(memory.address)}] = ${fmt(memory.writeValue)}`,
                simple: memory.read
                    ? `Loaded ${fmt(memory.readValue)} from Data Memory[${fmtAddr(memory.address)}].`
                    : `Saved ${fmt(memory.writeValue)} into Data Memory[${fmtAddr(memory.address)}].`,
                skipped: false
            };

        case 5: // Write Back
            if (!writesReg) {
                return {
                    stageTitle: `Stage 6 / 7 · ${stageName} (Skipped)`,
                    activeComponent: 'None (Write Back Skipped)',
                    what: 'Write Back skipped (RegWrite = 0).',
                    why: `${mnemonic} does not store a result into any register.`,
                    dataIn: 'None',
                    dataOut: 'No register changed',
                    simple: `Write Back skipped — no register modified by ${mnemonic}.`,
                    skipped: true
                };
            }
            if (writeBack.register === 0) {
                return {
                    stageTitle: `Stage 6 / 7 · ${stageName}`,
                    activeComponent: 'Mux (MemtoReg), Register File',
                    what: `Value ${fmt(writeBack.value)} reaches $zero, but $zero is hardwired to 0 (ignored).`,
                    why: 'MIPS architecture guarantees $zero is always 0.',
                    dataIn: `WriteData = ${fmt(writeBack.value)}`,
                    dataOut: '$zero remains 0',
                    simple: 'Write to $zero was ignored so $zero stays 0.',
                    skipped: false
                };
            }
            return {
                stageTitle: `Stage 6 / 7 · ${stageName}`,
                activeComponent: 'Mux (MemtoReg), Register File',
                what: `MemtoReg=${sig.MemtoReg} routes ${fmt(writeBack.value)} back into register ${writeBack.registerName}.`,
                why: 'Saving the result into the Register File lets later instructions use it.',
                dataIn: `${sig.MemtoReg === 1 ? 'MemData' : 'ALU Result'} = ${fmt(writeBack.value)}`,
                dataOut: `${writeBack.registerName} = ${fmt(writeBack.value)}`,
                simple: `Stored ${fmt(writeBack.value)} in ${writeBack.registerName} (${writeBack.registerName} = ${fmt(writeBack.value)}).`,
                skipped: false
            };

        case 6: // PC Update
        default:
            if (isJump) {
                return {
                    stageTitle: `Stage 7 / 7 · ${stageName}`,
                    activeComponent: 'Mux (PCSrc), Program Counter (PC)',
                    what: `Jump=1 replaces PC (${fmtAddr(trace.pc)}) with jump target ${fmtAddr(trace.nextPc)}.`,
                    why: 'Unconditional J instruction redirects execution to the target label.',
                    dataIn: `Jump Target = ${fmtAddr(trace.nextPc)}`,
                    dataOut: `Next PC = ${fmtAddr(trace.nextPc)}`,
                    simple: `PC updated from ${fmtAddr(trace.pc)} to ${fmtAddr(trace.nextPc)} (J target).`,
                    skipped: false
                };
            }
            if (sig.Branch === 1) {
                return {
                    stageTitle: `Stage 7 / 7 · ${stageName}`,
                    activeComponent: 'Shift << 2, Branch Add, AND, Mux (PCSrc), PC',
                    what: branch.taken
                        ? `Branch=1 & Zero=1 → PCSrc=1 picks branch target ${fmtAddr(branch.target)} over PC+4 (${fmtAddr(trace.pcPlus4)}).`
                        : `Branch=1 & Zero=0 → PCSrc=0 keeps sequential address PC+4 = ${fmtAddr(trace.nextPc)}.`,
                    why: 'BEQ jumps only when both compared registers were equal (Zero = 1).',
                    dataIn: `PC+4=${fmtAddr(trace.pcPlus4)}, Target=${fmtAddr(branch.target)}, PCSrc=${branch.pcSrc}`,
                    dataOut: `Next PC = ${fmtAddr(trace.nextPc)}`,
                    simple: branch.taken
                        ? `Branch TAKEN: PC updates from ${fmtAddr(trace.pc)} to ${fmtAddr(trace.nextPc)}.`
                        : `Branch NOT taken: PC moves sequentially to ${fmtAddr(trace.nextPc)}.`,
                    skipped: false
                };
            }
            return {
                stageTitle: `Stage 7 / 7 · ${stageName}`,
                activeComponent: 'Mux (PCSrc), Program Counter (PC)',
                what: `PCSrc=0 selects PC+4 (${fmtAddr(trace.nextPc)}) to overwrite old PC (${fmtAddr(trace.pc)}).`,
                why: 'Every MIPS instruction is 4 bytes wide, so the next sequential instruction is at PC + 4.',
                dataIn: `Old PC=${fmtAddr(trace.pc)}, PC+4=${fmtAddr(trace.nextPc)}`,
                dataOut: `New PC = ${fmtAddr(trace.nextPc)}`,
                simple: `PC updated from ${fmtAddr(trace.pc)} to ${fmtAddr(trace.nextPc)} (next instruction).`,
                skipped: false
            };
    }
}
