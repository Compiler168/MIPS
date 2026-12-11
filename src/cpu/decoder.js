import { EXTENDED_FUNCT, EXTENDED_OPCODES, FUNCT, OPCODES } from './constants.js';

const R_TYPE_MNEMONICS = Object.freeze({
    [EXTENDED_FUNCT.NOP]: 'NOP',
    [FUNCT.ADD]: 'ADD',
    [FUNCT.SUB]: 'SUB',
    [FUNCT.AND]: 'AND',
    [FUNCT.OR]:  'OR',
    [EXTENDED_FUNCT.SLT]: 'SLT'
});

const I_TYPE_MNEMONICS = Object.freeze({
    [OPCODES.BEQ]:  'BEQ',
    [OPCODES.ADDI]: 'ADDI',
    [OPCODES.LW]:   'LW',
    [OPCODES.SW]:   'SW'
});

/**
 * Decodes a 32-bit MIPS machine instruction word into its architectural fields,
 * format ('R', 'I', or 'J'), mnemonic, and sign-extended 32-bit immediate.
 *
 * @param {number} machineWord - 32-bit MIPS machine instruction.
 * @returns {{
 *   format: 'R'|'I'|'J',
 *   mnemonic: string,
 *   opcode: number,
 *   rs: number,
 *   rt: number,
 *   rd: number,
 *   shamt: number,
 *   funct: number,
 *   immediate: number,
 *   address?: number
 * }}
 */
export function decodeInstruction(machineWord) {
    if (typeof machineWord !== 'number' || !Number.isInteger(machineWord)) {
        throw new TypeError(`Decoder: Expected an integer 32-bit instruction word, received ${String(machineWord)}.`);
    }

    const word = machineWord >>> 0;
    const opcode = (word >>> 26) & 0x3F;
    const rs = (word >>> 21) & 0x1F;
    const rt = (word >>> 16) & 0x1F;
    const rd = (word >>> 11) & 0x1F;
    const shamt = (word >>> 6) & 0x1F;
    const funct = word & 0x3F;
    // Shift left 16 then arithmetic right shift 16 to sign-extend bits 15-0 to 32-bit signed integer
    const immediate = (word << 16) >> 16;

    if (opcode === OPCODES.R_TYPE) {
        if (word === 0) {
            return { format: 'R', mnemonic: 'NOP', opcode, rs, rt, rd, shamt, funct, immediate };
        }
        const mnemonic = funct === EXTENDED_FUNCT.NOP ? null : R_TYPE_MNEMONICS[funct];
        if (!mnemonic) {
            throw new Error(
                `Decoder: Unsupported R-type funct code 0x${funct.toString(16).padStart(2, '0').toUpperCase()}.`
            );
        }
        return { format: 'R', mnemonic, opcode, rs, rt, rd, shamt, funct, immediate };
    }

    if (opcode === EXTENDED_OPCODES.J) {
        const address = word & 0x03FFFFFF;
        return { format: 'J', mnemonic: 'J', opcode, rs, rt, rd, shamt, funct, immediate, address };
    }

    const mnemonic = I_TYPE_MNEMONICS[opcode];
    if (!mnemonic) {
        throw new Error(
            `Decoder: Unsupported instruction opcode 0x${opcode.toString(16).padStart(2, '0').toUpperCase()}.`
        );
    }

    return { format: 'I', mnemonic, opcode, rs, rt, rd, shamt, funct, immediate };
}
