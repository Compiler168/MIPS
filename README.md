# Single-Cycle MIPS Processor Simulator

An interactive educational 32-bit Single-Cycle MIPS Processor Simulator built with **plain HTML5, CSS3, JavaScript (ES Modules), and SVG** — with zero frameworks, build tools, or backend dependencies.

## Features

- **Interactive CPU Dashboard**: Live cycle counter, Program Counter (PC), and execution status (`Ready`, `Running`, `Paused`, `Halted`, `Error`).
- **Interactive SVG Datapath**: Full single-cycle datapath diagram (`PC`, `PC+4` adder, `Instruction Memory`, `Control Unit`, `Register File`, `Sign Extend`, `ALU Control`, `ALU`, `Data Memory`, `Shift Left 2`, `Branch Adder`, `Branch AND` gate, and `RegDst` / `ALUSrc` / `MemtoReg` / `PCSrc` multiplexers) with:
  - Animated stage-by-stage wire/component highlighting (`Fetch` → `Decode` → `Operands` → `Execute` → `Memory` → `Write Back` → `PC Update`)
  - `Animation` on/off toggle, `Step by stage` mode, zoom/pan controls, hover I/O tooltips, and clickable component explanations
- **Assembly Code Editor**: Line numbers, MIPS syntax highlighting, active-PC line highlight, inline clickable assembler errors, and 5 built-in example programs.
- **Execution Controls**: `Load / Assemble`, `Run`, `Pause`, `Step`, `Reset`, adjustable execution speed slider, and keyboard shortcuts (`F5`, `F10`, `Esc`, `Ctrl+R`).
- **ALU Visualization & Control Unit Monitor**: Displays Operand A/B, 4-bit `ALUControl`, animated calculation expression, `Zero` flag, and all 9 control signals with ON / OFF / `X` indicators.
- **Real-Time Register & Memory Monitors**: All 32 registers with Decimal / Hex / Binary toggle and change-fade highlight; tabbed Instruction & Data Memory views with byte-address jump.
- **Execution History**: Newest-first log of executed instructions, type filters (`All`, `Register`, `Memory`, `Branch`), full-trace JSON inspector, and `.txt` / `.csv` export.
- **Learning & Explanation Mode**: Plain-language explanation of the current instruction, highlighted R-type/I-type bit-field diagrams, control signal & component glossaries, and single-cycle vs. multi-cycle notes.
- **Persistence & Theme**: Optional `localStorage` saving for user programs ("My Programs") and preferences, plus Light / Dark theme toggle.

## Screenshots

> _Placeholder: Add screenshots of the Dark/Light dashboard, animated datapath SVG, and Learning Mode panel here._
> - `docs/screenshots/dashboard-dark.png` *(coming soon)*
> - `docs/screenshots/datapath-lw-active.png` *(coming soon)*
> - `docs/screenshots/learning-mode.png` *(coming soon)*

## Supported Instructions

| Instruction | Format | Opcode | Funct | Syntax | Operation |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `ADD` | R | `0x00` | `0x20` | `ADD rd, rs, rt` | `rd = rs + rt` |
| `SUB` | R | `0x00` | `0x22` | `SUB rd, rs, rt` | `rd = rs - rt` |
| `AND` | R | `0x00` | `0x24` | `AND rd, rs, rt` | `rd = rs & rt` |
| `OR` | R | `0x00` | `0x25` | `OR rd, rs, rt` | `rd = rs \| rt` |
| `ADDI` | I | `0x08` | — | `ADDI rt, rs, imm` | `rt = rs + SignExt(imm)` |
| `LW` | I | `0x23` | — | `LW rt, offset(rs)` | `rt = Mem[rs + SignExt(offset)]` |
| `SW` | I | `0x2B` | — | `SW rt, offset(rs)` | `Mem[rs + SignExt(offset)] = rt` |
| `BEQ` | I | `0x04` | — | `BEQ rs, rt, label` | `if (rs == rt) PC = (PC + 4) + (SignExt(offset) << 2)` |

## Folder Structure

```text
/
├── index.html                        # Main simulator dashboard
├── README.md                         # Project documentation
├── USER_GUIDE.md                     # Student quick-start & usage guide
├── css/
│   └── styles.css                    # Dark & light theme dashboard and datapath styles
├── src/
│   ├── cpu/                          # Pure ES Module CPU engine (NO DOM access)
│   │   ├── constants.js              # Register map, ALU control codes, opcodes & funct tables
│   │   ├── registerFile.js           # 32x32-bit RegisterFile ($zero hardwired to 0)
│   │   ├── alu.js                    # 32-bit signed ALU (ADD, SUB, AND, OR, SLT)
│   │   ├── memory.js                 # Word-addressable InstructionMemory & DataMemory
│   │   ├── programCounter.js         # 4-byte aligned ProgramCounter
│   │   ├── controlUnit.js            # Main Control Unit & ALU Control decoder
│   │   ├── decoder.js                # 32-bit R-type / I-type instruction decoder
│   │   └── cpuEngine.js              # Single-cycle CPUEngine (step, run, trace, Next PC)
│   ├── assembler/
│   │   └── assembler.js              # Two-pass MIPS assembler with labels & error reporting
│   └── ui/                           # Modular browser UI panels & EventBus controller
│       ├── app.js                    # Central AppController & keyboard shortcuts
│       ├── eventBus.js               # Pub/sub observer bus
│       ├── examples.js               # 5 built-in educational example programs
│       ├── explanations.js           # Learning Mode glossaries & plain-English explainer
│       ├── storage.js                # Safe localStorage wrapper for settings & programs
│       ├── headerPanel.js            # Cycle, PC, and execution status telemetry
│       ├── editorPanel.js            # Syntax-highlighted MIPS editor & inline errors
│       ├── savedProgramsPanel.js     # Save / Load / Delete user programs
│       ├── controlsPanel.js          # Run, Pause, Step, Reset, and Speed slider
│       ├── registerPanel.js          # 32-register monitor (Dec/Hex/Bin + flash)
│       ├── memoryPanel.js            # Tabbed Instruction & Data Memory + address jump
│       ├── controlPanel.js           # Control signal ON/OFF/X indicators
│       ├── aluPanel.js               # ALU inputs, operation, result, Zero flag
│       ├── stagePanel.js             # 7-stage single-cycle phase tracker
│       ├── historyPanel.js           # Filterable log, full trace view, .txt/.csv export
│       ├── learningPanel.js          # Learning & Explanation Mode view
│       ├── helpModal.js              # Shortcuts & Project Limitations modal
│       └── datapath/
│           ├── datapathData.js       # Component metadata & trace-to-wire mapper
│           ├── datapathSvg.js        # 1120x640 interactive SVG datapath + pan/zoom
│           └── datapathPanel.js      # Animation, step-by-stage, tooltips, inspector
└── tests/
    ├── index.html                    # Browser test runner page
    ├── testFramework.js              # Zero-dependency assertion & suite runner
    ├── runAll.js                     # Combined suite runner (browser & Node CLI)
    ├── constants.test.js
    ├── registerFile.test.js
    ├── alu.test.js
    ├── memory.test.js
    ├── programCounter.test.js
    ├── controlUnit.test.js
    ├── assembler.test.js
    ├── cpuEngine.test.js
    └── e2e.test.js
```

## Architecture

The codebase enforces a strict separation between **hardware simulation** and **presentation**:

1. **CPU & Assembler Core (`src/cpu/`, `src/assembler/`)**: Pure JavaScript ES modules with zero DOM (`document` / `window`) dependencies. Every `CPUEngine.step()` executes one complete single-cycle instruction and emits an immutable-style `trace` snapshot containing decoded fields, control signals, ALU operands/result, memory accesses, register write-back, Next PC logic (`PCSrc = Branch && Zero`), and state diffs.
2. **UI Layer (`src/ui/`)**: `AppController` coordinates `Assembler` and `CPUEngine` and broadcasts events (`program:loaded`, `cpu:step`, `cpu:reset`, `cpu:status`, `assembler:error`, `datapath:stage`) over `EventBus`. Individual panels subscribe to events and render without duplicating any CPU logic.

## How to Run

Serve the repository folder over HTTP (required by browsers for ES module imports):

```bash
# Python 3
python -m http.server 8000

# Or Node.js
npx serve .
```

Then open:
- **Simulator**: `http://localhost:8000/index.html`
- **Browser Unit Tests**: `http://localhost:8000/tests/index.html`

See [USER_GUIDE.md](file:///c:/Users/Majid%20Wandar/Videos/MIPS/USER_GUIDE.md) for a student walkthrough.

## Testing

Run the full automated unit and end-to-end test suite from the command line (Node.js v20+):

```bash
node tests/runAll.js
```

Or open `http://localhost:8000/tests/index.html` in any browser to view the grouped PASS/FAIL report.

## Limitations & Future Work

**Current Scope Limitations:**
- Implements an 8-instruction educational subset of 32-bit MIPS (`ADD`, `SUB`, `AND`, `OR`, `ADDI`, `LW`, `SW`, `BEQ`).
- Software-only educational simulation (not synthesized RTL/FPGA hardware).
- Excludes pipelining, hazard detection/forwarding, cache hierarchy, multicore execution, and interrupts.

**Future Work:**
- Multi-stage **5-stage Pipelined MIPS** mode with hazard detection and forwarding unit visualization.
- Additional MIPS instructions (`SLT`, `J`, `JAL`, `JR`, `BNE`, `LUI`, shifts).
- Configurable **L1 Cache** simulation (direct-mapped / set-associative hit & miss visualization).
