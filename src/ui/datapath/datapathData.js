import { ALU_CONTROL } from '../../cpu/constants.js';

/**
 * 7 logical stages of one single-cycle MIPS instruction execution (Proposal Section 9).
 */
export const EXECUTION_STAGES = Object.freeze([
    {
        id: 'fetch',
        step: 1,
        name: 'Instruction Fetch',
        shortName: 'Fetch',
        description: 'PC supplies the instruction address to Instruction Memory; PC+4 adder computes the sequential next address.'
    },
    {
        id: 'decode',
        step: 2,
        name: 'Instruction Decode',
        shortName: 'Decode',
        description: 'Control Unit decodes the 6-bit opcode (and funct for R-type) to generate all datapath control signals.'
    },
    {
        id: 'operand',
        step: 3,
        name: 'Operand Fetch',
        shortName: 'Operands',
        description: 'Register File reads rs and rt values; Sign Extend expands the 16-bit immediate to 32 bits.'
    },
    {
        id: 'execute',
        step: 4,
        name: 'Execution',
        shortName: 'Execute',
        description: 'ALUSrc Mux selects operand B, ALU Control picks the operation, and the ALU computes result & Zero flag.'
    },
    {
        id: 'memory',
        step: 5,
        name: 'Memory Access',
        shortName: 'Memory',
        description: 'Data Memory reads a word (LW) or stores rt data (SW) at the ALU-computed address; skipped otherwise.'
    },
    {
        id: 'writeback',
        step: 6,
        name: 'Write Back',
        shortName: 'Write Back',
        description: 'MemtoReg Mux selects ALU result or memory data and writes it into the RegDst-selected register when RegWrite=1.'
    },
    {
        id: 'pcupdate',
        step: 7,
        name: 'Program Counter Update',
        shortName: 'PC Update',
        description: 'Shift Left 2 & Branch Adder compute target; AND gate (Branch & Zero) drives PCSrc Mux to update PC.'
    }
]);

export const ALU_OP_NAME_MAP = Object.freeze({
    [ALU_CONTROL.AND]: { name: 'AND', symbol: '&' },
    [ALU_CONTROL.OR]:  { name: 'OR',  symbol: '|' },
    [ALU_CONTROL.ADD]: { name: 'ADD', symbol: '+' },
    [ALU_CONTROL.SUB]: { name: 'SUB', symbol: '−' },
    [ALU_CONTROL.SLT]: { name: 'SLT', symbol: '<' }
});

/**
 * Educational metadata for hover tooltips and click explanations on every datapath component.
 */
export const COMPONENT_INFO = Object.freeze({
    pc: {
        name: 'Program Counter (PC)',
        role: '32-bit state register holding the byte address of the current instruction.',
        detail: 'Updated at the end of the clock cycle to either PC+4 or the branch target address.',
        io: (t) => ({ inputs: `Next PC = ${t.nextPcHex}`, outputs: `Current PC = ${t.pcHex}` })
    },
    pc_adder: {
        name: 'PC + 4 Adder',
        role: 'Dedicated adder that computes the sequential next instruction byte address (PC + 4).',
        detail: 'Always adds 4 because every MIPS instruction is 4 bytes (32 bits) wide.',
        io: (t) => ({ inputs: `PC = ${t.pcHex}, 4`, outputs: `PC+4 = 0x${(t.pcPlus4 >>> 0).toString(16).padStart(8, '0').toUpperCase()}` })
    },
    imem: {
        name: 'Instruction Memory',
        role: 'Stores assembled 32-bit machine instructions indexed by the Program Counter.',
        detail: 'Outputs the 32-bit instruction word which is split into opcode, rs, rt, rd, funct, and immediate fields.',
        io: (t) => ({ inputs: `Read Addr = ${t.pcHex}`, outputs: `Instr = ${t.instruction.hex} (${t.decoded.mnemonic})` })
    },
    control: {
        name: 'Control Unit',
        role: 'Decodes the 6-bit opcode to assert all datapath control signals.',
        detail: 'Controls register destination, ALU source, memory read/write, register write-back, and branch gating.',
        io: (t) => ({
            inputs: `opcode = 0x${t.decoded.opcode.toString(16).padStart(2, '0').toUpperCase()} (${t.decoded.mnemonic})`,
            outputs: `RegDst=${t.controlSignals.RegDst}, ALUSrc=${t.controlSignals.ALUSrc}, MemtoReg=${t.controlSignals.MemtoReg}, RegWrite=${t.controlSignals.RegWrite}, MemRead=${t.controlSignals.MemRead}, MemWrite=${t.controlSignals.MemWrite}, Branch=${t.controlSignals.Branch}, ALUOp=${t.controlSignals.ALUOp}`
        })
    },
    mux_regdst: {
        name: 'RegDst Multiplexer',
        role: 'Selects the destination register index for write-back (0 = rt, 1 = rd).',
        detail: 'R-type instructions write to rd (bits 15-11); ADDI and LW write to rt (bits 20-16).',
        io: (t) => ({
            inputs: `0: ${t.decoded.rtName}, 1: ${t.decoded.rdName}, Sel(RegDst)=${t.controlSignals.RegDst}`,
            outputs: t.writeBack.registerName ? `Write Reg = ${t.writeBack.registerName}` : 'Unused (RegWrite=0)'
        })
    },
    regfile: {
        name: 'Register File',
        role: '32 general-purpose 32-bit registers ($zero through $ra) with two read ports and one write port.',
        detail: 'Reads rs and rt every cycle; writes Write Data to Write Register only when RegWrite = 1 ($zero stays 0).',
        io: (t) => ({
            inputs: `rs=${t.registerRead.rsName}, rt=${t.registerRead.rtName}, Write=${t.writeBack.enabled ? `${t.writeBack.registerName}←${t.writeBack.value}` : 'disabled'}`,
            outputs: `ReadData1=${t.registerRead.rsValue}, ReadData2=${t.registerRead.rtValue}`
        })
    },
    sign_extend: {
        name: 'Sign Extend',
        role: 'Extends the 16-bit instruction immediate (bits 15-0) into a signed 32-bit integer.',
        detail: 'Copies bit 15 into bits 31-16 so negative offsets and immediates keep their two\'s-complement value.',
        io: (t) => ({
            inputs: `Imm16 = 0x${(t.signExtendedImmediate & 0xFFFF).toString(16).padStart(4, '0').toUpperCase()}`,
            outputs: `Imm32 = ${t.signExtendedImmediate}`
        })
    },
    alu_control: {
        name: 'ALU Control Unit',
        role: 'Generates the 4-bit ALUControl code from ALUOp (2 bits) and R-type funct (6 bits).',
        detail: 'ALUOp=00 selects ADD, ALUOp=01 selects SUB, and ALUOp=10 decodes the funct field.',
        io: (t) => {
            const op = ALU_OP_NAME_MAP[t.controlSignals.ALUControl]?.name || '';
            return {
                inputs: `ALUOp=${t.controlSignals.ALUOp}, funct=0x${t.decoded.funct.toString(16).padStart(2, '0').toUpperCase()}`,
                outputs: `ALUControl=${t.controlSignals.ALUControl} (${op})`
            };
        }
    },
    mux_alusrc: {
        name: 'ALUSrc Multiplexer',
        role: 'Selects the second ALU input (0 = Register Read Data 2, 1 = Sign-Extended Immediate).',
        detail: 'R-type and BEQ compare two registers (ALUSrc=0); ADDI, LW, and SW use the immediate (ALUSrc=1).',
        io: (t) => ({
            inputs: `0: ${t.registerRead.rtValue}, 1: ${t.signExtendedImmediate}, Sel(ALUSrc)=${t.controlSignals.ALUSrc}`,
            outputs: `ALU Input B = ${t.alu.inputB}`
        })
    },
    alu: {
        name: 'Arithmetic Logic Unit (ALU)',
        role: 'Performs 32-bit arithmetic, bitwise logic, address calculation, or comparison.',
        detail: 'Also asserts the 1-bit Zero flag whenever the 32-bit ALU result equals 0.',
        io: (t) => {
            const op = ALU_OP_NAME_MAP[t.alu.aluControl]?.name || t.alu.aluControl;
            return {
                inputs: `A=${t.alu.inputA}, B=${t.alu.inputB}, Op=${op}`,
                outputs: `Result=${t.alu.result}, Zero=${t.alu.zero ? 1 : 0}`
            };
        }
    },
    shift_left_2: {
        name: 'Shift Left 2',
        role: 'Multiplies the sign-extended branch word offset by 4 (left shift by 2 bits).',
        detail: 'Converts a word offset into a 4-byte aligned byte offset for branch target calculation.',
        io: (t) => ({
            inputs: `Imm32 = ${t.signExtendedImmediate}`,
            outputs: `Offset = ${t.signExtendedImmediate << 2} bytes`
        })
    },
    branch_adder: {
        name: 'Branch Target Adder',
        role: 'Computes the conditional branch target address: (PC + 4) + (Imm32 << 2).',
        detail: 'Operates in parallel with the main ALU so the branch target is ready before PC update.',
        io: (t) => ({
            inputs: `PC+4 = 0x${(t.pcPlus4 >>> 0).toString(16).padStart(8, '0').toUpperCase()}, Offset = ${t.signExtendedImmediate << 2}`,
            outputs: `Target = ${t.branch.targetHex}`
        })
    },
    and_gate: {
        name: 'Branch AND Gate',
        role: 'Computes PCSrc = Branch AND Zero to decide if a conditional branch is taken.',
        detail: 'Only asserts PCSrc=1 when the instruction is BEQ (Branch=1) and the ALU Zero flag is 1.',
        io: (t) => ({
            inputs: `Branch=${t.controlSignals.Branch}, Zero=${t.alu.zero ? 1 : 0}`,
            outputs: `PCSrc = ${t.branch.pcSrc}`
        })
    },
    dmem: {
        name: 'Data Memory',
        role: 'Word-addressable 32-bit RAM accessed by LW (MemRead=1) and SW (MemWrite=1).',
        detail: 'Bypassed during R-type, ADDI, and BEQ instructions when both MemRead and MemWrite are 0.',
        io: (t) => ({
            inputs: t.memory.read || t.memory.write
                ? `Addr=${t.memory.address}${t.memory.write ? `, WriteData=${t.memory.writeValue}` : ''}`
                : 'Idle (MemRead=0, MemWrite=0)',
            outputs: t.memory.read ? `ReadData=${t.memory.readValue}` : '—'
        })
    },
    mux_memtoreg: {
        name: 'MemtoReg Multiplexer',
        role: 'Selects the value written back to the Register File (0 = ALU Result, 1 = Memory Data).',
        detail: 'Selects Data Memory output for LW (MemtoReg=1) and ALU output for R-type/ADDI (MemtoReg=0).',
        io: (t) => ({
            inputs: `0: ${t.alu.result}, 1: ${t.memory.readValue ?? '—'}, Sel(MemtoReg)=${t.controlSignals.MemtoReg}`,
            outputs: t.writeBack.enabled ? `WriteData = ${t.writeBack.value}` : 'Unused (RegWrite=0)'
        })
    },
    mux_pcsrc: {
        name: 'PCSrc Multiplexer',
        role: 'Selects the next Program Counter address (0 = PC+4, 1 = Branch Target).',
        detail: 'Controlled by PCSrc from the Branch AND gate at the end of the clock cycle.',
        io: (t) => ({
            inputs: `0: 0x${(t.pcPlus4 >>> 0).toString(16).padStart(8, '0').toUpperCase()}, 1: ${t.branch.targetHex}, Sel(PCSrc)=${t.branch.pcSrc}`,
            outputs: `Next PC = ${t.nextPcHex}`
        })
    }
});

/**
 * Maps a CPUEngine trace and an optional stage limit (0..6, or 6 for full instruction)
 * into active component IDs, active wire IDs, and stage status flags.
 * Reads ONLY the trace object — zero CPU logic duplicated.
 *
 * @param {object|null} trace
 * @param {number} [maxStage=6] - Highest stage index (0=Fetch .. 6=PC Update) to illuminate.
 * @param {object} [options]
 * @param {boolean} [options.currentStageOnly=false] - When true, illuminate only maxStage wires/components.
 */
export function computeDatapathActivation(trace, maxStage = 6, { currentStageOnly = false } = {}) {
    if (!trace) {
        return {
            activeComponents: new Set(),
            activeWires: new Set(),
            stageStates: EXECUTION_STAGES.map(() => 'idle')
        };
    }

    const sig = trace.controlSignals;
    const isJump = Boolean(trace.jump?.isJump || sig.Jump === 1);
    const isNop = trace.decoded.mnemonic === 'NOP';
    const isRType = trace.decoded.format === 'R' && !isNop;
    const isImmOrMem = sig.ALUSrc === 1;
    const usesMemory = sig.MemRead === 1 || sig.MemWrite === 1;
    const writesReg = sig.RegWrite === 1;
    const isBranch = sig.Branch === 1;
    const branchTaken = trace.branch.taken;

    // Build per-stage component & wire activation sets strictly from trace fields
    const stages = [
        // Stage 0: Instruction Fetch
        {
            components: ['pc', 'pc_adder', 'imem'],
            wires: ['w-pc-imem', 'w-pc-adder', 'w-adder-pc4']
        },
        // Stage 1: Instruction Decode
        {
            components: ['control'],
            wires: ['w-imem-split', 'w-imem-control']
        },
        // Stage 2: Operand Fetch
        {
            components: isJump || isNop
                ? []
                : [
                      'regfile',
                      ...(isImmOrMem || isBranch ? ['sign_extend'] : []),
                      ...(writesReg ? ['mux_regdst'] : [])
                  ],
            wires: isJump || isNop
                ? []
                : [
                      'w-imem-rs',
                      ...(!isImmOrMem || sig.MemWrite === 1 ? ['w-imem-rt'] : []),
                      ...(writesReg ? ['w-ctrl-regdst', 'w-muxregdst-regfile'] : []),
                      ...(sig.RegDst === 1 ? ['w-imem-rd-mux1'] : sig.RegDst === 0 ? ['w-imem-rt-mux0'] : []),
                      ...(isImmOrMem || isBranch ? ['w-imem-imm'] : [])
                  ]
        },
        // Stage 3: Execute
        {
            components: isJump || isNop ? [] : ['alu_control', 'mux_alusrc', 'alu'],
            wires: isJump || isNop
                ? []
                : [
                      'w-reg-alu-a',
                      'w-ctrl-alusrc',
                      'w-ctrl-aluop',
                      ...(isRType ? ['w-imem-funct-aluctrl'] : []),
                      'w-aluctrl-alu',
                      ...(sig.ALUSrc === 1 ? ['w-signext-alusrc1'] : ['w-reg-alusrc0']),
                      'w-muxalusrc-alu-b'
                  ]
        },
        // Stage 4: Memory Access
        {
            components: usesMemory ? ['dmem'] : [],
            wires: [
                ...(usesMemory ? ['w-alu-dmem-addr'] : []),
                ...(sig.MemRead === 1 ? ['w-ctrl-memread'] : []),
                ...(sig.MemWrite === 1 ? ['w-ctrl-memwrite', 'w-reg-dmem-wdata'] : [])
            ]
        },
        // Stage 5: Write Back
        {
            components: writesReg ? ['mux_memtoreg', 'regfile'] : [],
            wires: writesReg
                ? [
                      'w-ctrl-memtoreg',
                      'w-ctrl-regwrite',
                      ...(sig.MemtoReg === 1 ? ['w-dmem-memtoreg1'] : ['w-alu-memtoreg0']),
                      'w-memtoreg-wb'
                  ]
                : []
        },
        // Stage 6: PC Update
        {
            components: [
                ...(isBranch ? ['shift_left_2', 'branch_adder', 'and_gate'] : []),
                'mux_pcsrc',
                'pc'
            ],
            wires: isJump
                ? ['w-imem-jump', 'w-pcsrc-pc']
                : [
                      ...(isBranch
                          ? ['w-signext-sl2', 'w-sl2-branchadd', 'w-pc4-branchadd', 'w-ctrl-branch', 'w-alu-zero-and', 'w-and-pcsrc']
                          : []),
                      branchTaken ? 'w-branchadd-pcsrc1' : 'w-pc4-pcsrc0',
                      'w-pcsrc-pc'
                  ]
        }
    ];

    const activeComponents = new Set();
    const activeWires = new Set();
    const stageStates = EXECUTION_STAGES.map((_, idx) => {
        if ((isJump || isNop) && (idx === 2 || idx === 3)) {
            return idx <= maxStage ? 'skipped' : 'pending';
        }
        if (idx === 4 && !usesMemory) {
            return idx <= maxStage ? 'skipped' : 'pending';
        }
        if (idx === 5 && !writesReg) {
            return idx <= maxStage ? 'skipped' : 'pending';
        }
        if (idx < maxStage) {
            return 'completed';
        }
        if (idx === maxStage) {
            return 'active';
        }
        return 'pending';
    });

    const targetStage = Math.max(0, Math.min(maxStage, stages.length - 1));
    const startIdx = currentStageOnly ? targetStage : 0;

    for (let i = startIdx; i <= targetStage; i++) {
        for (const c of stages[i].components) {
            activeComponents.add(c);
        }
        for (const w of stages[i].wires) {
            activeWires.add(w);
        }
    }

    return { activeComponents, activeWires, stageStates };
}

/**
 * Returns sub-step phases (1 or 2) for a single stage so Learning Mode can slowly
 * animate value packets (e.g., rs=10 before rt=5, or PC before instruction fetch).
 * Reads ONLY the trace object.
 */
export function getStagePhases(trace, stageIndex, fmt = (v) => String(v), fmtAddr = (a) => String(a)) {
    if (!trace) return [];

    const sig = trace.controlSignals;
    const isJump = Boolean(trace.jump?.isJump || sig.Jump === 1);
    const isNop = trace.decoded.mnemonic === 'NOP';
    const isRType = trace.decoded.format === 'R' && !isNop;
    const isImmOrMem = sig.ALUSrc === 1;
    const usesMemory = sig.MemRead === 1 || sig.MemWrite === 1;
    const writesReg = sig.RegWrite === 1;
    const isBranch = sig.Branch === 1;
    const branchTaken = trace.branch.taken;

    switch (stageIndex) {
        case 0: // Fetch: 0 = Highlight PC -> 1 = Animate instruction fetch + PC+4
            return [
                {
                    phase: 0,
                    components: ['pc'],
                    wires: ['w-pc-imem', 'w-pc-adder'],
                    packets: [{ wireId: 'w-pc-imem', label: fmtAddr(trace.pc), kind: 'data' }]
                },
                {
                    phase: 1,
                    components: ['pc', 'pc_adder', 'imem'],
                    wires: ['w-pc-imem', 'w-pc-adder', 'w-adder-pc4', 'w-imem-split'],
                    packets: [
                        { wireId: 'w-imem-split', label: trace.decoded.mnemonic, kind: 'data' },
                        { wireId: 'w-adder-pc4', label: fmtAddr(trace.pcPlus4), kind: 'data' }
                    ]
                }
            ];

        case 1: // Decode
            return [
                {
                    phase: 0,
                    components: ['control'],
                    wires: ['w-imem-split', 'w-imem-control'],
                    packets: [{ wireId: 'w-imem-control', label: trace.decoded.mnemonic, kind: 'data' }]
                }
            ];

        case 2: // Operand Fetch: 0 = First operand rs -> 1 = Second operand / Sign Extend
            if (isJump || isNop) {
                return [{ phase: 0, components: [], wires: [], packets: [] }];
            }
            if (isImmOrMem && sig.MemWrite !== 1) {
                return [
                    {
                        phase: 0,
                        components: ['regfile'],
                        wires: ['w-imem-rs'],
                        packets: [{ wireId: 'w-imem-rs', label: `${trace.registerRead.rsName}=${fmt(trace.registerRead.rsValue)}`, kind: 'data' }]
                    },
                    {
                        phase: 1,
                        components: ['regfile', 'sign_extend', ...(writesReg ? ['mux_regdst'] : [])],
                        wires: [
                            'w-imem-rs',
                            'w-imem-imm',
                            ...(writesReg ? ['w-ctrl-regdst', 'w-muxregdst-regfile'] : []),
                            ...(sig.RegDst === 0 ? ['w-imem-rt-mux0'] : [])
                        ],
                        packets: [{ wireId: 'w-imem-imm', label: fmt(trace.signExtendedImmediate), kind: 'data' }]
                    }
                ];
            }
            return [
                {
                    phase: 0,
                    components: ['regfile'],
                    wires: ['w-imem-rs'],
                    packets: [{ wireId: 'w-imem-rs', label: `${trace.registerRead.rsName}=${fmt(trace.registerRead.rsValue)}`, kind: 'data' }]
                },
                {
                    phase: 1,
                    components: [
                        'regfile',
                        ...(isImmOrMem || isBranch ? ['sign_extend'] : []),
                        ...(writesReg ? ['mux_regdst'] : [])
                    ],
                    wires: [
                        'w-imem-rs',
                        'w-imem-rt',
                        ...(writesReg ? ['w-ctrl-regdst', 'w-muxregdst-regfile'] : []),
                        ...(sig.RegDst === 1 ? ['w-imem-rd-mux1'] : sig.RegDst === 0 ? ['w-imem-rt-mux0'] : []),
                        ...(isImmOrMem || isBranch ? ['w-imem-imm'] : [])
                    ],
                    packets: [
                        { wireId: 'w-imem-rs', label: fmt(trace.registerRead.rsValue), kind: 'data' },
                        { wireId: 'w-imem-rt', label: fmt(trace.registerRead.rtValue), kind: 'data' }
                    ]
                }
            ];

        case 3: // Execute: 0 = Operands entering ALU -> 1 = ALU result computed
            if (isJump || isNop) {
                return [{ phase: 0, components: [], wires: [], packets: [] }];
            }
            return [
                {
                    phase: 0,
                    components: ['alu_control', 'mux_alusrc', 'alu'],
                    wires: [
                        'w-reg-alu-a',
                        'w-ctrl-alusrc',
                        'w-ctrl-aluop',
                        ...(isRType ? ['w-imem-funct-aluctrl'] : []),
                        'w-aluctrl-alu',
                        ...(sig.ALUSrc === 1 ? ['w-signext-alusrc1'] : ['w-reg-alusrc0']),
                        'w-muxalusrc-alu-b'
                    ],
                    packets: [
                        { wireId: 'w-reg-alu-a', label: fmt(trace.alu.inputA), kind: 'data' },
                        { wireId: 'w-muxalusrc-alu-b', label: fmt(trace.alu.inputB), kind: 'data' }
                    ]
                },
                {
                    phase: 1,
                    components: ['alu_control', 'mux_alusrc', 'alu'],
                    wires: [
                        'w-reg-alu-a',
                        'w-ctrl-alusrc',
                        'w-ctrl-aluop',
                        ...(isRType ? ['w-imem-funct-aluctrl'] : []),
                        'w-aluctrl-alu',
                        ...(sig.ALUSrc === 1 ? ['w-signext-alusrc1'] : ['w-reg-alusrc0']),
                        'w-muxalusrc-alu-b'
                    ],
                    packets: [
                        { wireId: 'w-reg-alu-a', label: fmt(trace.alu.inputA), kind: 'data' },
                        { wireId: 'w-muxalusrc-alu-b', label: fmt(trace.alu.inputB), kind: 'data' }
                    ]
                }
            ];

        case 4: // Memory
            if (!usesMemory) {
                return [{ phase: 0, components: [], wires: [], packets: [] }];
            }
            return [
                {
                    phase: 0,
                    components: ['dmem'],
                    wires: [
                        'w-alu-dmem-addr',
                        ...(sig.MemRead === 1 ? ['w-ctrl-memread'] : []),
                        ...(sig.MemWrite === 1 ? ['w-ctrl-memwrite', 'w-reg-dmem-wdata'] : [])
                    ],
                    packets: sig.MemRead === 1
                        ? [{ wireId: 'w-alu-dmem-addr', label: fmtAddr(trace.memory.address), kind: 'data' }]
                        : [
                              { wireId: 'w-alu-dmem-addr', label: fmtAddr(trace.memory.address), kind: 'data' },
                              { wireId: 'w-reg-dmem-wdata', label: fmt(trace.memory.writeValue), kind: 'data' }
                          ]
                }
            ];

        case 5: // Write Back
            if (!writesReg) {
                return [{ phase: 0, components: [], wires: [], packets: [] }];
            }
            return [
                {
                    phase: 0,
                    components: ['mux_memtoreg', 'regfile'],
                    wires: [
                        'w-ctrl-memtoreg',
                        'w-ctrl-regwrite',
                        ...(sig.MemtoReg === 1 ? ['w-dmem-memtoreg1'] : ['w-alu-memtoreg0']),
                        'w-memtoreg-wb'
                    ],
                    packets: [
                        { wireId: sig.MemtoReg === 1 ? 'w-dmem-memtoreg1' : 'w-alu-memtoreg0', label: fmt(trace.writeBack.value), kind: 'data' },
                        { wireId: 'w-memtoreg-wb', label: `${trace.writeBack.registerName}=${fmt(trace.writeBack.value)}`, kind: 'data' }
                    ]
                }
            ];

        case 6: // PC Update
        default:
            return [
                {
                    phase: 0,
                    components: [
                        ...(isBranch ? ['shift_left_2', 'branch_adder', 'and_gate'] : []),
                        'mux_pcsrc',
                        'pc'
                    ],
                    wires: isJump
                        ? ['w-imem-jump', 'w-pcsrc-pc']
                        : [
                              ...(isBranch
                                  ? ['w-signext-sl2', 'w-sl2-branchadd', 'w-pc4-branchadd', 'w-ctrl-branch', 'w-alu-zero-and', 'w-and-pcsrc']
                                  : []),
                              branchTaken ? 'w-branchadd-pcsrc1' : 'w-pc4-pcsrc0',
                              'w-pcsrc-pc'
                          ],
                    packets: [{ wireId: 'w-pcsrc-pc', label: fmtAddr(trace.nextPc), kind: 'data' }]
                }
            ];
    }
}
