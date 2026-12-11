/**
 * Hardware constants and ISA lookup tables for the 32-bit Single-Cycle MIPS Processor.
 * Pure data definitions with zero DOM dependencies.
 */

export const REGISTER_COUNT = 32;
export const WORD_SIZE_BYTES = 4;
export const DEFAULT_MEMORY_WORDS = 256;

/**
 * Canonical MIPS register names ordered by register index (0-31).
 */
export const REGISTER_NAMES = Object.freeze([
    '$zero', '$at', '$v0', '$v1',
    '$a0', '$a1', '$a2', '$a3',
    '$t0', '$t1', '$t2', '$t3',
    '$t4', '$t5', '$t6', '$t7',
    '$s0', '$s1', '$s2', '$s3',
    '$s4', '$s5', '$s6', '$s7',
    '$t8', '$t9', '$k0', '$k1',
    '$gp', '$sp', '$fp', '$ra'
]);

/**
 * Maps canonical MIPS register names ($zero through $ra) to register numbers (0-31).
 */
export const REGISTER_MAP = Object.freeze(
    Object.fromEntries(REGISTER_NAMES.map((name, index) => [name, index]))
);

/**
 * 4-bit ALU control codes matching standard MIPS single-cycle datapath conventions.
 */
export const ALU_CONTROL = Object.freeze({
    AND: '0000',
    OR:  '0001',
    ADD: '0010',
    SUB: '0110',
    SLT: '0111'
});

/**
 * 6-bit MIPS instruction opcodes (bits 31-26) for core supported instructions.
 */
export const OPCODES = Object.freeze({
    R_TYPE: 0x00,
    BEQ:    0x04,
    ADDI:   0x08,
    LW:     0x23,
    SW:     0x2B
});

/**
 * Extended opcodes supported by the execution engine & assembler (J-type jump).
 */
export const EXTENDED_OPCODES = Object.freeze({
    J: 0x02
});

/**
 * 6-bit MIPS R-type funct codes (bits 5-0) for core opcode 0x00 instructions.
 */
export const FUNCT = Object.freeze({
    ADD: 0x20,
    SUB: 0x22,
    AND: 0x24,
    OR:  0x25
});

/**
 * Extended R-type funct codes supported by the execution engine & assembler.
 */
export const EXTENDED_FUNCT = Object.freeze({
    NOP: 0x00,
    SLT: 0x2A
});
