import { ALU_CONTROL, EXTENDED_FUNCT, EXTENDED_OPCODES, FUNCT, OPCODES } from './constants.js';

/**
 * Main Control Unit and ALU Control Unit for the 32-bit Single-Cycle MIPS Processor.
 * Pure combinational logic mapping instruction opcode and funct fields to datapath control signals.
 */
export class ControlUnit {
    /**
     * Derives the 4-bit ALUControl signal from the 2-bit ALUOp and 6-bit R-type funct field.
     *
     * @param {string} aluOp - 2-bit ALUOp control string ('00', '01', or '10').
     * @param {number} [funct=0] - 6-bit R-type funct code (used when aluOp === '10').
     * @returns {string} 4-bit ALUControl code.
     */
    getALUControl(aluOp, funct = 0) {
        switch (aluOp) {
            case '00':
                return ALU_CONTROL.ADD;
            case '01':
                return ALU_CONTROL.SUB;
            case '10':
                switch (funct) {
                    case EXTENDED_FUNCT.NOP:
                        return ALU_CONTROL.ADD;
                    case FUNCT.ADD:
                        return ALU_CONTROL.ADD;
                    case FUNCT.SUB:
                        return ALU_CONTROL.SUB;
                    case FUNCT.AND:
                        return ALU_CONTROL.AND;
                    case FUNCT.OR:
                        return ALU_CONTROL.OR;
                    case EXTENDED_FUNCT.SLT:
                        return ALU_CONTROL.SLT;
                    default:
                        throw new Error(
                            `ControlUnit: Unsupported R-type funct code 0x${(funct >>> 0).toString(16).padStart(2, '0').toUpperCase()}.`
                        );
                }
            default:
                throw new Error(`ControlUnit: Invalid ALUOp "${String(aluOp)}".`);
        }
    }

    /**
     * Generates all single-cycle datapath control signals for an instruction's opcode and funct.
     * Don't-care signals (RegDst and MemtoReg for SW/BEQ) are represented as 'X'.
     *
     * @param {number} opcode - 6-bit instruction opcode (bits 31-26).
     * @param {number} [funct=0] - 6-bit funct code (bits 5-0) for R-type instructions.
     * @returns {{
     *   RegDst: 0|1|'X',
     *   ALUSrc: 0|1,
     *   MemtoReg: 0|1|'X',
     *   RegWrite: 0|1,
     *   MemRead: 0|1,
     *   MemWrite: 0|1,
     *   Branch: 0|1,
     *   ALUOp: string,
     *   ALUControl: string
     * }}
     */
    getControlSignals(opcode, funct = 0) {
        let baseSignals;

        switch (opcode) {
            case OPCODES.R_TYPE:
                baseSignals = {
                    RegDst: 1,
                    ALUSrc: 0,
                    MemtoReg: 0,
                    RegWrite: funct === EXTENDED_FUNCT.NOP ? 0 : 1,
                    MemRead: 0,
                    MemWrite: 0,
                    Branch: 0,
                    ALUOp: '10'
                };
                break;
            case EXTENDED_OPCODES.J:
                baseSignals = {
                    RegDst: 'X',
                    ALUSrc: 'X',
                    MemtoReg: 'X',
                    RegWrite: 0,
                    MemRead: 0,
                    MemWrite: 0,
                    Branch: 0,
                    Jump: 1,
                    ALUOp: '00'
                };
                break;
            case OPCODES.LW:
                baseSignals = {
                    RegDst: 0,
                    ALUSrc: 1,
                    MemtoReg: 1,
                    RegWrite: 1,
                    MemRead: 1,
                    MemWrite: 0,
                    Branch: 0,
                    ALUOp: '00'
                };
                break;
            case OPCODES.SW:
                baseSignals = {
                    RegDst: 'X',
                    ALUSrc: 1,
                    MemtoReg: 'X',
                    RegWrite: 0,
                    MemRead: 0,
                    MemWrite: 1,
                    Branch: 0,
                    ALUOp: '00'
                };
                break;
            case OPCODES.BEQ:
                baseSignals = {
                    RegDst: 'X',
                    ALUSrc: 0,
                    MemtoReg: 'X',
                    RegWrite: 0,
                    MemRead: 0,
                    MemWrite: 0,
                    Branch: 1,
                    ALUOp: '01'
                };
                break;
            case OPCODES.ADDI:
                baseSignals = {
                    RegDst: 0,
                    ALUSrc: 1,
                    MemtoReg: 0,
                    RegWrite: 1,
                    MemRead: 0,
                    MemWrite: 0,
                    Branch: 0,
                    ALUOp: '00'
                };
                break;
            default:
                throw new Error(
                    `ControlUnit: Unsupported opcode 0x${(opcode >>> 0).toString(16).padStart(2, '0').toUpperCase()}.`
                );
        }

        return {
            ...baseSignals,
            ALUControl: this.getALUControl(baseSignals.ALUOp, funct)
        };
    }
}
