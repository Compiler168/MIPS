import { assert } from './testFramework.js';
import { ALU_CONTROL, FUNCT, OPCODES } from '../src/cpu/constants.js';
import { ControlUnit } from '../src/cpu/controlUnit.js';
import { decodeInstruction } from '../src/cpu/decoder.js';

export function registerControlUnitTests(suite) {
    suite('ControlUnit & Decoder — Control Signals and Bit Fields', (test) => {
        test('generates exact control signals for R-type ADD, SUB, AND, OR', () => {
            const cu = new ControlUnit();

            assert.deepEqual(cu.getControlSignals(OPCODES.R_TYPE, FUNCT.ADD), {
                RegDst: 1, ALUSrc: 0, MemtoReg: 0, RegWrite: 1,
                MemRead: 0, MemWrite: 0, Branch: 0, ALUOp: '10',
                ALUControl: ALU_CONTROL.ADD
            });

            assert.strictEqual(cu.getControlSignals(OPCODES.R_TYPE, FUNCT.SUB).ALUControl, ALU_CONTROL.SUB);
            assert.strictEqual(cu.getControlSignals(OPCODES.R_TYPE, FUNCT.AND).ALUControl, ALU_CONTROL.AND);
            assert.strictEqual(cu.getControlSignals(OPCODES.R_TYPE, FUNCT.OR).ALUControl, ALU_CONTROL.OR);
        });

        test('generates exact control signals for LW, SW, BEQ, and ADDI', () => {
            const cu = new ControlUnit();

            assert.deepEqual(cu.getControlSignals(OPCODES.LW), {
                RegDst: 0, ALUSrc: 1, MemtoReg: 1, RegWrite: 1,
                MemRead: 1, MemWrite: 0, Branch: 0, ALUOp: '00',
                ALUControl: ALU_CONTROL.ADD
            });

            assert.deepEqual(cu.getControlSignals(OPCODES.SW), {
                RegDst: 'X', ALUSrc: 1, MemtoReg: 'X', RegWrite: 0,
                MemRead: 0, MemWrite: 1, Branch: 0, ALUOp: '00',
                ALUControl: ALU_CONTROL.ADD
            });

            assert.deepEqual(cu.getControlSignals(OPCODES.BEQ), {
                RegDst: 'X', ALUSrc: 0, MemtoReg: 'X', RegWrite: 0,
                MemRead: 0, MemWrite: 0, Branch: 1, ALUOp: '01',
                ALUControl: ALU_CONTROL.SUB
            });

            assert.deepEqual(cu.getControlSignals(OPCODES.ADDI), {
                RegDst: 0, ALUSrc: 1, MemtoReg: 0, RegWrite: 1,
                MemRead: 0, MemWrite: 0, Branch: 0, ALUOp: '00',
                ALUControl: ALU_CONTROL.ADD
            });
        });

        test('throws on unsupported opcodes or R-type funct codes', () => {
            const cu = new ControlUnit();
            assert.throws(() => cu.getControlSignals(0x3F), /Unsupported opcode/);
            assert.throws(() => cu.getControlSignals(OPCODES.R_TYPE, 0x3F), /Unsupported R-type funct/);
        });

        test('decodeInstruction splits R-type and I-type words with sign-extended immediate', () => {
            // ADD $t2 ($10), $t0 ($8), $t1 ($9) => opcode=0, rs=8, rt=9, rd=10, shamt=0, funct=0x20
            const addWord = (0 << 26) | (8 << 21) | (9 << 16) | (10 << 11) | (0 << 6) | 0x20;
            assert.deepEqual(decodeInstruction(addWord), {
                format: 'R',
                mnemonic: 'ADD',
                opcode: 0x00,
                rs: 8,
                rt: 9,
                rd: 10,
                shamt: 0,
                funct: 0x20,
                immediate: 0x5020
            });

            // ADDI $t0 ($8), $zero ($0), -5 (0xFFFB)
            const addiNegWord = ((0x08 << 26) | (0 << 21) | (8 << 16) | 0xFFFB) >>> 0;
            const decoded = decodeInstruction(addiNegWord);
            assert.strictEqual(decoded.format, 'I');
            assert.strictEqual(decoded.mnemonic, 'ADDI');
            assert.strictEqual(decoded.opcode, 0x08);
            assert.strictEqual(decoded.rs, 0);
            assert.strictEqual(decoded.rt, 8);
            assert.strictEqual(decoded.immediate, -5);

            assert.throws(() => decodeInstruction(0xFC000000), /Unsupported instruction opcode/);
        });
    });
}
