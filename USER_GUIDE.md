# Student User Guide — Single-Cycle MIPS Processor Simulator

Welcome to the **Single-Cycle MIPS Processor Simulator**. This guide explains how to write MIPS assembly programs, step through instructions, inspect the live datapath, and understand what happens inside a single clock cycle.

---

## 1. Getting Started

1. Start a local web server in the project folder:
   ```bash
   python -m http.server 8000
   ```
2. Open `http://localhost:8000/index.html` in your browser.
3. By default, **Example 1 (Proposal Sample)** is already assembled and loaded (`Status: Ready`, `PC: 0x00000000`, `Cycle: 0`).

---

## 2. Writing & Loading Assembly Code

Use the **Assembly Code Editor** on the left:
- Choose one of the **5 built-in examples** from the **Example** dropdown, or write your own MIPS code.
- Click **Load / Assemble** whenever you edit the code (a yellow `Modified · Re-assemble` badge reminds you).

### Supported Syntax
- **Instructions**: `ADD`, `SUB`, `AND`, `OR`, `ADDI`, `LW`, `SW`, `BEQ`
- **Registers**: ABI names (`$zero`, `$at`, `$v0`–`$v1`, `$a0`–`$a3`, `$t0`–`$t9`, `$s0`–`$s7`, `$k0`–`$k1`, `$gp`, `$sp`, `$fp`, `$ra`) or numbers (`0`–`31` / `$0`–`$31`)
- **Labels**: `loop:` on its own line or before an instruction (`loop: ADD $t0, $t1, $t2`)
- **Comments**: anything after `#`
- **Immediates**: decimal (`10`, `-5`) or hexadecimal (`0x0A`, `-0x04`) within signed 16-bit range (`-32768` to `32767`)
- **Memory Operands**: `offset(base)`, e.g. `4($zero)` or `-8($sp)`

If there is a syntax error, click any red error message below the editor to jump directly to that line.

---

## 3. Running & Stepping Through Instructions

| Control | Shortcut | What It Does |
| :--- | :--- | :--- |
| **Load / Assemble** | — | Converts your assembly text into 32-bit machine code and resets the CPU. |
| **Run** | `F5` | Executes instructions continuously at the speed set by the **Speed** slider. |
| **Pause** | `Esc` | Pauses continuous execution. |
| **Step** | `F10` | Executes one instruction (or advances one stage in **Step by stage** mode). |
| **Reset** | `Ctrl+R` | Resets `Cycle`, `PC`, registers, and Data Memory while keeping your loaded program. |

> **Infinite-Loop Protection**: In **Run** mode, execution pauses automatically after 10,000 cycles so accidental infinite `BEQ` loops never freeze your browser.

---

## 4. Exploring the Datapath & Monitors

### Live Processor Datapath (Center)
- **Active vs. Dimmed Paths**: Cyan wires carry data; purple dashed wires carry control signals. Unused paths (such as Data Memory during `ADD`) stay dimmed.
- **Animation Toggle**: Uncheck **Animation** for instant highlighting, or leave it checked to watch the 7 logical phases illuminate in sequence.
- **Step by Stage Mode**: Enable **Step by stage** so each **Step** (`F10`) click advances one logical phase (`Fetch` → `Decode` → `Operands` → `Execute` → `Memory` → `Write Back` → `PC Update`). Remember: **all 7 phases occur within ONE clock cycle**.
- **Hover & Click**: Hover over any block (e.g. `ALU`, `Control Unit`, `Mux`) to view live inputs/outputs; click a block to open its explanation card. Drag the canvas to pan and scroll (or use `+` / `−` / `Reset`) to zoom.

### ALU Visualization & Control Unit Monitor
- **ALU Visualization** displays Operand A, Operand B (register vs. immediate), selected operation (`ADD`, `SUB`, `AND`, `OR`), `ALUControl` bits, result, and the `Zero` flag.
- **Control Unit Monitor** shows `RegDst`, `ALUSrc`, `MemtoReg`, `RegWrite`, `MemRead`, `MemWrite`, `Branch`, `ALUOp`, and `ALUControl` (`1 · ON`, `0 · OFF`, or `X` don't-care).

### Register & Memory Monitors (Right)
- **Register Monitor**: Switch between **Dec**, **Hex**, and **Bin** formats. Registers modified in the last cycle flash green. Note that `$zero` always stays `0`.
- **Memory Visualization**: Switch between **Instruction** (with the `▶` current-PC marker) and **Data** memory. Use **Jump to addr** (e.g. `16` or `0x10`) to jump to any 4-byte aligned address.

### Execution History (Bottom)
- Logs every executed cycle newest-first.
- Filter by **All**, **Register**, **Memory**, or **Branch**.
- Click any row to inspect its complete JSON cycle trace, or export the log as `.txt` or `.csv`.

---

## 5. Learning Mode, Saving Programs & Themes

- **Learning Mode**: Check **Learning Mode** in the top bar for plain-language explanations of each executed instruction, live highlighted R-type/I-type bit-field diagrams, and control-signal / component glossaries.
- **Save Program**: Type a name below the editor and click **Save Program** to store your code in the browser (`My Programs`). Click **Load** or **Delete** anytime.
- **Light / Dark Theme**: Click **Light Theme** / **Dark Theme** in the header; your theme, speed, register format, and Learning Mode preferences are remembered automatically.
- **Help / About**: Click **Help / About** for keyboard shortcuts and project scope notes.

---

## 6. Troubleshooting Common Errors

- **Unknown instruction**: Only the 8 supported instructions (`ADD`, `SUB`, `AND`, `OR`, `ADDI`, `LW`, `SW`, `BEQ`) are accepted.
- **Misaligned memory access**: `LW` and `SW` effective byte addresses (`base + offset`) must be divisible by `4` (e.g., `0`, `4`, `8`, `12`).
- **Address out of range**: Default memory size is 256 words (valid byte addresses `0` through `1020`).
- **Undefined label**: Check spelling and ensure the label ends with `:` (e.g., `done:`).
