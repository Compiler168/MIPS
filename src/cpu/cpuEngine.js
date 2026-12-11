import { ALU } from './alu.js';
import { ALU_CONTROL, DEFAULT_MEMORY_WORDS, REGISTER_NAMES, WORD_SIZE_BYTES } from './constants.js';
import { ControlUnit } from './controlUnit.js';
import { decodeInstruction } from './decoder.js';
import { DataMemory, InstructionMemory } from './memory.js';
import { ProgramCounter } from './programCounter.js';
import { RegisterFile } from './registerFile.js';

const ALU_OP_NAMES = Object.freeze({
    [ALU_CONTROL.AND]: 'AND',
    [ALU_CONTROL.OR]:  'OR',
    [ALU_CONTROL.ADD]: 'ADD',
    [ALU_CONTROL.SUB]: 'SUB',
    [ALU_CONTROL.SLT]: 'SLT'
});

function toHex32(value) {
    return '0x' + (value >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

/**
 * Single-Cycle 32-bit MIPS CPU Execution Engine.
 * Orchestrates ProgramCounter, InstructionMemory, ControlUnit, Decoder,
 * RegisterFile, ALU, DataMemory, and Next PC logic with zero DOM dependencies.
 */
export class CPUEngine {
    #programEndAddress = 0;
    #sourceByAddress = new Map();
    #cycleCount = 0;

    /**
     * @param {{memoryWords?: number}} [options]
     */
    constructor({ memoryWords = DEFAULT_MEMORY_WORDS } = {}) {
        this.pc = new ProgramCounter(0);
        this.instructionMemory = new InstructionMemory(memoryWords);
        this.dataMemory = new DataMemory(memoryWords);
        this.registerFile = new RegisterFile();
        this.alu = new ALU();
        this.controlUnit = new ControlUnit();
    }

    /**
     * Loads assembled instructions (or raw 32-bit machine code words) into InstructionMemory
     * and resets processor execution state.
     *
     * @param {Array<{address?: number, machineCode: number, source?: string, line?: number}|number>} program
     */
    loadProgram(program) {
        if (!Array.isArray(program)) {
            throw new TypeError('CPUEngine: loadProgram expects an array of instructions or machine words.');
        }

        const words = [];
        const sourceMap = new Map();

        for (let i = 0; i < program.length; i++) {
            const entry = program[i];
            if (typeof entry === 'number') {
                words.push(entry >>> 0);
            } else if (entry && typeof entry === 'object' && typeof entry.machineCode === 'number') {
                const address = typeof entry.address === 'number' ? entry.address : i * WORD_SIZE_BYTES;
                words.push(entry.machineCode >>> 0);
                sourceMap.set(address, {
                    source: entry.source ?? null,
                    line: entry.line ?? null
                });
            } else {
                throw new TypeError(`CPUEngine: Invalid instruction entry at index ${i}.`);
            }
        }

        this.instructionMemory.loadProgram(words, 0);
        this.#programEndAddress = words.length * WORD_SIZE_BYTES;
        this.#sourceByAddress = sourceMap;
        this.reset();
    }

    /**
     * Resets PC, registers, data memory, ALU snapshot, and cycle counter
     * while preserving the loaded program in InstructionMemory.
     */
    reset() {
        this.pc.reset();
        this.registerFile.reset();
        this.dataMemory.reset();
        this.alu.reset();
        this.#cycleCount = 0;
    }

    /**
     * Returns true when PC has reached or passed the end of the loaded program.
     *
     * @returns {boolean}
     */
    isHalted() {
        return this.pc.get() >= this.#programEndAddress;
    }

    /**
     * Executes exactly one instruction as one complete single-cycle clock cycle
     * and returns a detailed execution trace.
     *
     * @returns {object} Single-cycle execution trace.
     */
    step() {
        if (this.isHalted()) {
            throw new Error('CPUEngine: Processor is halted (PC is past the last instruction).');
        }

        // 1. Instruction Fetch
        const pc = this.pc.get();
        const machineCode = this.instructionMemory.read(pc);
        const sourceMeta = this.#sourceByAddress.get(pc) ?? null;
        const pcPlus4 = (pc + WORD_SIZE_BYTES) >>> 0;

        // 2. Instruction Decode & Control Signal Generation
        const decoded = decodeInstruction(machineCode);
        const controlSignals = this.controlUnit.getControlSignals(decoded.opcode, decoded.funct);

        // 3. Operand Fetch
        const rsValue = this.registerFile.read(decoded.rs);
        const rtValue = this.registerFile.read(decoded.rt);
        const signExtendedImmediate = decoded.immediate;

        // 4. Execution (ALUSrc MUX + ALU)
        const aluInputA = rsValue;
        const aluInputB = controlSignals.ALUSrc === 1 ? signExtendedImmediate : rtValue;
        const aluResultObj = this.alu.execute(aluInputA, aluInputB, controlSignals.ALUControl);

        // 5. Memory Access
        let memReadValue = null;
        const changedMemory = [];
        const memAddress =
            controlSignals.MemRead === 1 || controlSignals.MemWrite === 1
                ? aluResultObj.result
                : null;

        if (controlSignals.MemRead === 1) {
            memReadValue = this.dataMemory.read(memAddress);
        }

        if (controlSignals.MemWrite === 1) {
            const oldMemValue = this.dataMemory.read(memAddress);
            this.dataMemory.write(memAddress, rtValue);
            const newMemValue = this.dataMemory.read(memAddress);
            if (oldMemValue !== newMemValue) {
                changedMemory.push({
                    address: memAddress,
                    hexAddress: toHex32(memAddress),
                    oldValue: oldMemValue,
                    newValue: newMemValue
                });
            }
        }

        // 6. Write Back (RegDst MUX + MemtoReg MUX)
        const writeRegister =
            controlSignals.RegDst === 1
                ? decoded.rd
                : controlSignals.RegDst === 0
                    ? decoded.rt
                    : null;

        const writeBackValue =
            controlSignals.MemtoReg === 1
                ? memReadValue
                : controlSignals.MemtoReg === 0
                    ? aluResultObj.result
                    : null;

        let regWritten = false;
        const changedRegisters = [];
        const warnings = [];

        if (controlSignals.RegWrite === 1 && writeRegister !== null) {
            const oldRegValue = this.registerFile.read(writeRegister);
            regWritten = this.registerFile.write(writeRegister, writeBackValue, true);
            const newRegValue = this.registerFile.read(writeRegister);
            if (!regWritten && writeRegister === 0) {
                warnings.push('wrote to $zero, ignored');
            }
            if (regWritten && oldRegValue !== newRegValue) {
                changedRegisters.push({
                    index: writeRegister,
                    name: REGISTER_NAMES[writeRegister],
                    oldValue: oldRegValue,
                    newValue: newRegValue
                });
            }
        }

        // 7. Next PC Logic: Jump OR PCSrc = Branch AND Zero
        const isJump = controlSignals.Jump === 1;
        const jumpTarget = isJump ? (((pcPlus4 & 0xF0000000) | ((decoded.address ?? 0) << 2)) >>> 0) : null;
        const branchTarget = (pcPlus4 + (signExtendedImmediate << 2)) >>> 0;
        const pcSrc = controlSignals.Branch === 1 && aluResultObj.zero ? 1 : 0;
        const branchTaken = pcSrc === 1;
        const nextPc = isJump ? jumpTarget : (branchTaken ? branchTarget : pcPlus4);

        this.pc.set(nextPc);
        this.#cycleCount += 1;

        return {
            cycle: this.#cycleCount,
            pc,
            pcHex: toHex32(pc),
            instruction: {
                machineCode,
                hex: toHex32(machineCode),
                source: sourceMeta ? sourceMeta.source : null,
                line: sourceMeta ? sourceMeta.line : null
            },
            decoded: {
                format: decoded.format,
                mnemonic: decoded.mnemonic,
                opcode: decoded.opcode,
                rs: decoded.rs,
                rsName: REGISTER_NAMES[decoded.rs],
                rt: decoded.rt,
                rtName: REGISTER_NAMES[decoded.rt],
                rd: decoded.rd,
                rdName: REGISTER_NAMES[decoded.rd],
                shamt: decoded.shamt,
                funct: decoded.funct,
                immediate: decoded.immediate,
                ...(decoded.address !== undefined ? { address: decoded.address } : {})
            },
            controlSignals: { ...controlSignals },
            registerRead: {
                rs: decoded.rs,
                rsName: REGISTER_NAMES[decoded.rs],
                rsValue,
                rt: decoded.rt,
                rtName: REGISTER_NAMES[decoded.rt],
                rtValue
            },
            signExtendedImmediate,
            alu: {
                inputA: aluInputA,
                inputB: aluInputB,
                aluControl: controlSignals.ALUControl,
                operation: ALU_OP_NAMES[controlSignals.ALUControl] || controlSignals.ALUControl,
                result: aluResultObj.result,
                zero: aluResultObj.zero
            },
            memory: {
                read: controlSignals.MemRead === 1,
                write: controlSignals.MemWrite === 1,
                address: memAddress,
                readValue: memReadValue,
                writeValue: controlSignals.MemWrite === 1 ? rtValue : null
            },
            writeBack: {
                enabled: controlSignals.RegWrite === 1,
                register: writeRegister,
                registerName: writeRegister !== null ? REGISTER_NAMES[writeRegister] : null,
                value: writeBackValue,
                written: regWritten
            },
            branch: {
                isBranch: controlSignals.Branch === 1,
                pcSrc,
                taken: branchTaken,
                target: branchTarget,
                targetHex: toHex32(branchTarget)
            },
            jump: {
                isJump,
                target: jumpTarget,
                targetHex: jumpTarget !== null ? toHex32(jumpTarget) : null
            },
            pcPlus4,
            nextPc,
            nextPcHex: toHex32(nextPc),
            haltedAfter: this.isHalted(),
            warnings,
            changes: {
                registers: changedRegisters,
                memory: changedMemory
            }
        };
    }

    /**
     * Executes loaded instructions until halt or until maxCycles is reached.
     *
     * @param {number} [maxCycles=10000] - Safety guard against infinite loops.
     * @returns {{halted: boolean, cycles: number, traces: object[]}}
     */
    run(maxCycles = 10000) {
        if (!Number.isInteger(maxCycles) || maxCycles <= 0) {
            throw new RangeError(`CPUEngine: maxCycles must be a positive integer (received ${maxCycles}).`);
        }

        const traces = [];
        while (!this.isHalted()) {
            if (traces.length >= maxCycles) {
                throw new Error(`CPUEngine: Execution exceeded maxCycles (${maxCycles}) limit.`);
            }
            traces.push(this.step());
        }

        return {
            halted: this.isHalted(),
            cycles: traces.length,
            traces
        };
    }

    /**
     * Returns a full snapshot of the processor state for monitoring or UI rendering.
     */
    getSnapshot() {
        return {
            pc: this.pc.getSnapshot(),
            cycleCount: this.#cycleCount,
            halted: this.isHalted(),
            programEndAddress: this.#programEndAddress,
            registers: this.registerFile.getSnapshot(),
            instructionMemory: this.instructionMemory.getSnapshot(),
            dataMemory: this.dataMemory.getSnapshot(),
            alu: this.alu.getSnapshot()
        };
    }
}
