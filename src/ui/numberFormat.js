/**
 * Shared 32-bit MIPS two's-complement number formatting and conversion module.
 * Used across Registers, Memory, Signals/ALU, Datapath chips, Results, History, and Number Converter.
 */

export const NUMBER_FORMATS = Object.freeze(['dec', 'unsigned', 'hex', 'bin']);

export function formatSignedDec(value) {
    return String(value | 0);
}

export function formatUnsignedDec(value) {
    return String(value >>> 0);
}

export function formatHex32(value) {
    return '0x' + (value >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

export function formatBin32(value) {
    return (value >>> 0).toString(2).padStart(32, '0').replace(/(.{4})(?=.)/g, '$1 ');
}

export function formatBinShort(value) {
    const bits = (value >>> 0).toString(2).padStart(32, '0');
    return `${bits.slice(0, 4)}..${bits.slice(24, 28)} ${bits.slice(28)}`;
}

/**
 * Formats a 32-bit integer according to the active global format mode.
 *
 * @param {number} value
 * @param {'dec'|'unsigned'|'hex'|'bin'} mode
 * @param {{compact?: boolean}} [options]
 * @returns {string}
 */
export function formatValue(value, mode = 'dec', { compact = false } = {}) {
    switch (mode) {
        case 'unsigned':
            return formatUnsignedDec(value);
        case 'hex':
            return formatHex32(value);
        case 'bin':
            return compact ? formatBinShort(value) : formatBin32(value);
        case 'dec':
        default:
            return formatSignedDec(value);
    }
}

/**
 * Formats a byte address (PC or Data/Instruction Memory address) using the global mode.
 */
export function formatAddress(address, mode = 'hex', { compact = false } = {}) {
    return formatValue(address, mode, { compact });
}

/**
 * Returns all 32-bit representations of a value for hover tooltips and the Number Converter.
 */
export function formatAll(value) {
    const signed = formatSignedDec(value);
    const unsigned = formatUnsignedDec(value);
    const hex = formatHex32(value);
    const bin = formatBin32(value);
    return {
        signed,
        unsigned,
        hex,
        bin,
        tooltip: `Signed: ${signed} | Unsigned: ${unsigned} | Hex: ${hex} | Bin: ${bin}`
    };
}

/**
 * Formats a 32-bit machine instruction word with its hex value and ISA bit-field breakdown.
 * In binary mode, splits into 6/5/5/5/5/6 (R), 6/5/5/16 (I), or 6/26 (J) bit groups.
 *
 * @param {number} machineWord
 * @param {object} decoded
 * @param {'dec'|'unsigned'|'hex'|'bin'} mode
 */
export function formatMachineCode(machineWord, decoded, mode = 'hex') {
    const hex = formatHex32(machineWord);
    const word = machineWord >>> 0;

    if (!decoded) {
        return { hex, fields: hex };
    }

    if (mode === 'bin') {
        const bits = word.toString(2).padStart(32, '0');
        if (decoded.format === 'R') {
            const groups = `${bits.slice(0, 6)} ${bits.slice(6, 11)} ${bits.slice(11, 16)} ${bits.slice(16, 21)} ${bits.slice(21, 26)} ${bits.slice(26, 32)}`;
            return { hex, fields: groups };
        }
        if (decoded.format === 'J') {
            return { hex, fields: `${bits.slice(0, 6)} ${bits.slice(6, 32)}` };
        }
        return { hex, fields: `${bits.slice(0, 6)} ${bits.slice(6, 11)} ${bits.slice(11, 16)} ${bits.slice(16, 32)}` };
    }

    if (decoded.format === 'R') {
        return {
            hex,
            fields: `op=${decoded.opcode} | rs=${decoded.rs} | rt=${decoded.rt} | rd=${decoded.rd} | sh=${decoded.shamt} | fn=0x${decoded.funct.toString(16).padStart(2, '0').toUpperCase()}`
        };
    }

    if (decoded.format === 'J') {
        return {
            hex,
            fields: `op=${decoded.opcode} | addr=${formatValue(decoded.address ?? 0, mode)}`
        };
    }

    return {
        hex,
        fields: `op=${decoded.opcode} | rs=${decoded.rs} | rt=${decoded.rt} | imm=${formatValue(decoded.immediate, mode)}`
    };
}

/**
 * Parses a decimal, hex, or binary user input string into a 32-bit word and all formats.
 *
 * @param {string} raw
 * @param {'auto'|'dec'|'unsigned'|'hex'|'bin'} [kind='auto']
 */
export function parseNumberInput(raw, kind = 'auto') {
    const cleaned = String(raw ?? '').trim().replace(/[\s_]+/g, '');
    if (!cleaned) {
        return { ok: false, error: 'Enter a number.' };
    }

    let num;
    if (kind === 'hex' || (kind === 'auto' && /^[+-]?0x/i.test(cleaned))) {
        const hexStr = cleaned.replace(/^([+-]?)0x/i, '$1');
        if (!/^[+-]?[0-9a-fA-F]{1,8}$/.test(hexStr)) {
            return { ok: false, error: 'Invalid 32-bit hex value.' };
        }
        const sign = hexStr.startsWith('-') ? -1 : 1;
        const mag = Number.parseInt(hexStr.replace(/^[+-]/, ''), 16);
        num = sign * mag;
    } else if (kind === 'bin' || (kind === 'auto' && /^[+-]?0b/i.test(cleaned))) {
        const binStr = cleaned.replace(/^([+-]?)0b/i, '$1');
        if (!/^[+-]?[01]{1,32}$/.test(binStr)) {
            return { ok: false, error: 'Invalid 32-bit binary value.' };
        }
        const sign = binStr.startsWith('-') ? -1 : 1;
        const mag = Number.parseInt(binStr.replace(/^[+-]/, ''), 2);
        num = sign * mag;
    } else {
        if (!/^[+-]?\d+$/.test(cleaned)) {
            return { ok: false, error: 'Invalid integer value.' };
        }
        num = Number(cleaned);
        if (!Number.isSafeInteger(num) || num < -2147483648 || num > 4294967295) {
            return { ok: false, error: 'Value out of 32-bit range.' };
        }
    }

    const signedVal = num | 0;
    return {
        ok: true,
        value32: signedVal,
        ...formatAll(signedVal)
    };
}
