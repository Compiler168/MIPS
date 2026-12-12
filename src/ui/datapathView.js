import { computeDatapathActivation, getStagePhases } from './datapath/datapathData.js';
import { DATAPATH_COMPONENTS, STAGE_NAMES, buildStageEducation } from './explanations.js';
import { formatAddress, formatHex32, formatValue } from './numberFormat.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Center Datapath Card:
 * - Top 7-stage progress bar ("All 7 stages = ONE clock cycle.")
 * - Interactive SVG datapath with active-wire glow, animated data packets, global-formatted live chips
 * - Bottom Educational Explanation Panel
 */
export class DatapathView {
    #bus;
    #canvasEl;
    #tooltipEl;
    #popoverEl;
    #popoverTitleEl;
    #popoverTextEl;
    #stageChips = [];
    #learnStageEl;
    #learnCompEl;
    #learnStatusEl;
    #learnWhatEl;
    #learnWhyEl;
    #learnInEl;
    #learnOutEl;
    #whatHappenedEl;

    #svg;
    #viewport;
    #packetsLayer;
    #wireEls = new Map();
    #componentEls = new Map();
    #chipEls = new Map();
    #chipGroupEls = new Map();
    #muxPortEls = new Map();

    #scale = 1;
    #tx = 0;
    #ty = 0;
    #isDragging = false;
    #dragStart = { x: 0, y: 0 };

    #animateEnabled = true;
    #stageMs = 5000;
    #numberFormat = 'dec';
    #isRunning = false;
    #animTimerId = null;
    #subStepTimerId = null;
    #packetRafId = null;

    #currentTrace = null;
    #currentStage = 6;
    #currentPhase = 1;
    #stageLock = false;
    #stageOnlyView = false;
    #playbackLabel = 'Paused';
    #reviewMode = false;

    constructor(elements, bus, { initialAnimation = true, initialFormat = 'dec', stageMs = 5000 } = {}) {
        this.#bus = bus;
        this.#canvasEl = elements.canvasEl;
        this.#tooltipEl = elements.tooltipEl;
        this.#popoverEl = elements.popoverEl;
        this.#popoverTitleEl = elements.popoverTitleEl;
        this.#popoverTextEl = elements.popoverTextEl;
        this.#learnStageEl = elements.learnStageEl || document.getElementById('learn-stage');
        this.#learnCompEl = elements.learnCompEl || document.getElementById('learn-comp');
        this.#learnStatusEl = elements.learnStatusEl || document.getElementById('learn-status');
        this.#learnWhatEl = elements.learnWhatEl || document.getElementById('learn-what');
        this.#learnWhyEl = elements.learnWhyEl || document.getElementById('learn-why');
        this.#learnInEl = elements.learnInEl || document.getElementById('learn-in');
        this.#learnOutEl = elements.learnOutEl || document.getElementById('learn-out');
        this.#whatHappenedEl = elements.whatHappenedEl;
        this.#animateEnabled = initialAnimation;
        this.#stageMs = stageMs;
        this.#numberFormat = initialFormat;

        this.#buildStageBar(elements.stageBarEl);
        this.#renderSvg();
        this.#indexSvgElements();
        this.#bindInteractions(elements);
        this.#bindBusEvents();
        this.#renderIdle(0);
    }

    setAnimationEnabled(enabled) {
        this.#animateEnabled = Boolean(enabled);
        if (!this.#animateEnabled) {
            this.#stopPackets();
        }
        if (this.#currentTrace) {
            this.#stopAnim();
            this.#renderTraceAtStage(this.#currentTrace, this.#currentStage, {
                currentStageOnly: this.#stageOnlyView,
                phaseIndex: this.#currentPhase,
                animateSubSteps: false,
                playbackLabel: this.#playbackLabel,
                reviewMode: this.#reviewMode
            });
        }
    }

    setStageMs(stageMs) {
        this.#stageMs = Math.max(250, Number(stageMs) || 5000);
    }

    setNumberFormat(mode) {
        this.#numberFormat = mode;
        if (this.#currentTrace) {
            this.#updateChipsAndSummary(
                this.#currentTrace,
                this.#currentStage,
                this.#stageOnlyView,
                this.#currentPhase,
                this.#playbackLabel,
                this.#reviewMode
            );
        } else {
            this.#setChip('chip-pc', formatAddress(0, mode, { compact: true }), formatAddress(0, mode));
        }
    }

    pauseVisualAnimations() {
        this.#stopAnim();
        this.#stopPackets();
        if (this.#learnStatusEl && this.#currentTrace) {
            this.#learnStatusEl.textContent = this.#reviewMode ? 'Reviewing (Paused)' : 'Paused';
            this.#learnStatusEl.className = `learn-state${this.#reviewMode ? ' is-review' : ''}`;
        }
    }

    hasPendingStages() {
        return this.#stageLock && this.#currentTrace !== null && this.#currentStage < 6;
    }

    finishPendingStages() {
        if (!this.#stageLock || !this.#currentTrace) {
            return false;
        }
        this.#stopAnim();
        this.#stageLock = false;
        this.#renderTraceAtStage(this.#currentTrace, 6, {
            currentStageOnly: false,
            phaseIndex: 1,
            animateSubSteps: false,
            playbackLabel: 'Completed'
        });
        return true;
    }

    advanceStageIfPending() {
        if (!this.#stageLock || !this.#currentTrace || this.#currentStage >= 6) {
            return false;
        }
        const next = this.#currentStage + 1;
        this.#renderTraceAtStage(this.#currentTrace, next, {
            currentStageOnly: true,
            animateSubSteps: true,
            playbackLabel: 'Paused'
        });
        if (next >= 6) {
            this.#stageLock = false;
        }
        return true;
    }

    beginStageByStage(trace) {
        this.#stopAnim();
        this.#currentTrace = trace;
        this.#stageLock = true;
        this.#renderTraceAtStage(trace, 0, {
            currentStageOnly: true,
            animateSubSteps: true,
            playbackLabel: 'Paused'
        });
    }

    /**
     * Renders an explicit (trace, stageIndex) view for Learning Mode or non-corrupting Review Mode.
     */
    renderStageView(trace, stageIndex, {
        animateSubSteps = true,
        playbackLabel = 'Paused',
        reviewMode = false,
        lockStages = true
    } = {}) {
        this.#stopAnim();
        this.#currentTrace = trace;
        this.#stageLock = lockStages && stageIndex < 6;
        this.#renderTraceAtStage(trace, stageIndex, {
            currentStageOnly: true,
            animateSubSteps,
            playbackLabel,
            reviewMode
        });
    }

    /**
     * Renders completed full-instruction summary view (used by Run / Step end state).
     */
    renderCompletedView(trace, { animateQuick = false } = {}) {
        this.#stopAnim();
        this.#stageLock = false;
        this.#currentTrace = trace;
        if (animateQuick && this.#animateEnabled && (!this.#isRunning || this.#stageMs >= 1500)) {
            this.#playTrace(trace);
        } else {
            this.#renderTraceAtStage(trace, 6, {
                currentStageOnly: false,
                phaseIndex: 1,
                animateSubSteps: false,
                playbackLabel: this.#isRunning ? 'Running' : 'Completed'
            });
        }
    }

    #buildStageBar(container) {
        container.innerHTML = '';
        this.#stageChips = STAGE_NAMES.map((name, idx) => {
            const el = document.createElement('div');
            el.className = 'dp-stage-pill state-idle';
            el.innerHTML = `<span class="dp-stage-num">${idx + 1}</span><span class="dp-stage-name">${name}</span>`;
            container.appendChild(el);
            return el;
        });
    }

    #renderSvg() {
        this.#canvasEl.innerHTML = `
<svg class="datapath-svg" viewBox="0 0 1080 580" role="img" aria-label="Single-Cycle MIPS Datapath">
  <defs>
    <marker id="arr-dim" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#3b465e"/>
    </marker>
    <marker id="arr-data" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#4C8DFF"/>
    </marker>
    <marker id="arr-ctrl" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#B07CFF"/>
    </marker>
  </defs>

  <g id="dp-viewport">
    <!-- ==================== DATA WIRES ==================== -->
    <g class="wires-layer">
      <path id="w-pc-imem" class="wire data-wire" d="M 96 290 L 136 290" marker-end="url(#arr-dim)"/>
      <path id="w-pc-adder" class="wire data-wire" d="M 114 290 L 114 68 L 154 68" marker-end="url(#arr-dim)"/>
      <path id="w-adder-pc4" class="wire data-wire" d="M 234 78 L 486 78"/>
      <path id="w-pc4-branchadd" class="wire data-wire" d="M 486 78 L 486 58 L 650 58" marker-end="url(#arr-dim)"/>
      <path id="w-pc4-pcsrc0" class="wire data-wire" d="M 486 78 L 486 30 L 892 30 L 892 68 L 924 68" marker-end="url(#arr-dim)"/>

      <path id="w-imem-split" class="wire data-wire" d="M 254 290 L 284 290"/>
      <path id="w-imem-jump" class="wire data-wire" d="M 284 290 L 284 18 L 944 18 L 944 48" marker-end="url(#arr-dim)"/>
      <path id="w-imem-control" class="wire data-wire" d="M 284 290 L 284 182 L 326 182" marker-end="url(#arr-dim)"/>
      <path id="w-imem-rs" class="wire data-wire" d="M 284 290 L 284 276 L 404 276" marker-end="url(#arr-dim)"/>
      <path id="w-imem-rt" class="wire data-wire" d="M 284 290 L 284 312 L 404 312" marker-end="url(#arr-dim)"/>
      <path id="w-imem-rt-mux0" class="wire data-wire" d="M 296 312 L 296 336 L 316 336" marker-end="url(#arr-dim)"/>
      <path id="w-imem-rd-mux1" class="wire data-wire" d="M 284 290 L 284 370 L 316 370" marker-end="url(#arr-dim)"/>
      <path id="w-muxregdst-regfile" class="wire data-wire" d="M 354 353 L 404 353" marker-end="url(#arr-dim)"/>
      <path id="w-imem-imm" class="wire data-wire" d="M 284 290 L 284 468 L 386 468" marker-end="url(#arr-dim)"/>
      <path id="w-imem-funct-aluctrl" class="wire data-wire" d="M 364 468 L 364 514 L 542 514 L 542 490 L 564 490" marker-end="url(#arr-dim)"/>

      <path id="w-reg-alu-a" class="wire data-wire" d="M 538 296 L 672 296" marker-end="url(#arr-dim)"/>
      <path id="w-reg-alusrc0" class="wire data-wire" d="M 538 352 L 584 352" marker-end="url(#arr-dim)"/>
      <path id="w-signext-alusrc1" class="wire data-wire" d="M 494 468 L 526 468 L 526 390 L 584 390" marker-end="url(#arr-dim)"/>
      <path id="w-muxalusrc-alu-b" class="wire data-wire" d="M 622 371 L 672 371" marker-end="url(#arr-dim)"/>
      <path id="w-reg-dmem-wdata" class="wire data-wire" d="M 556 352 L 556 430 L 798 430 L 798 386 L 826 386" marker-end="url(#arr-dim)"/>

      <path id="w-alu-dmem-addr" class="wire data-wire" d="M 776 340 L 826 340" marker-end="url(#arr-dim)"/>
      <path id="w-alu-memtoreg0" class="wire data-wire" d="M 796 340 L 796 254 L 966 254 L 966 326 L 988 326" marker-end="url(#arr-dim)"/>
      <path id="w-dmem-memtoreg1" class="wire data-wire" d="M 944 364 L 988 364" marker-end="url(#arr-dim)"/>
      <path id="w-memtoreg-wb" class="wire data-wire" d="M 1026 345 L 1054 345 L 1054 548 L 376 548 L 376 386 L 404 386" marker-end="url(#arr-dim)"/>

      <path id="w-signext-sl2" class="wire data-wire" d="M 526 468 L 526 244 L 486 244 L 486 98 L 504 98" marker-end="url(#arr-dim)"/>
      <path id="w-sl2-branchadd" class="wire data-wire" d="M 592 98 L 650 98" marker-end="url(#arr-dim)"/>
      <path id="w-branchadd-pcsrc1" class="wire data-wire" d="M 738 78 L 876 78 L 876 106 L 924 106" marker-end="url(#arr-dim)"/>
      <path id="w-pcsrc-pc" class="wire data-wire" d="M 964 87 L 1014 87 L 1014 10 L 14 10 L 14 290 L 32 290" marker-end="url(#arr-dim)"/>

      <!-- ==================== CONTROL WIRES ==================== -->
      <path id="w-ctrl-regdst" class="wire control-wire" d="M 326 212 L 306 212 L 306 300 L 335 300 L 335 316" marker-end="url(#arr-ctrl)"/>
      <path id="w-ctrl-branch" class="wire control-wire" d="M 452 146 L 774 146 L 774 124 L 806 124" marker-end="url(#arr-ctrl)"/>
      <path id="w-ctrl-memread" class="wire control-wire" d="M 452 162 L 886 162 L 886 286" marker-end="url(#arr-ctrl)"/>
      <path id="w-ctrl-memtoreg" class="wire control-wire" d="M 452 178 L 1007 178 L 1007 308" marker-end="url(#arr-ctrl)"/>
      <path id="w-ctrl-aluop" class="wire control-wire" d="M 452 194 L 550 194 L 550 472 L 564 472" marker-end="url(#arr-ctrl)"/>
      <path id="w-ctrl-memwrite" class="wire control-wire" d="M 452 210 L 850 210 L 850 286" marker-end="url(#arr-ctrl)"/>
      <path id="w-ctrl-alusrc" class="wire control-wire" d="M 452 226 L 603 226 L 603 332" marker-end="url(#arr-ctrl)"/>
      <path id="w-ctrl-regwrite" class="wire control-wire" d="M 436 234 L 436 254" marker-end="url(#arr-ctrl)"/>
      <path id="w-aluctrl-alu" class="wire control-wire" d="M 664 480 L 724 480 L 724 394" marker-end="url(#arr-ctrl)"/>
      <path id="w-alu-zero-and" class="wire control-wire" d="M 776 310 L 786 310 L 786 142 L 806 142" marker-end="url(#arr-ctrl)"/>
      <path id="w-and-pcsrc" class="wire control-wire" d="M 868 133 L 944 133 L 944 124" marker-end="url(#arr-ctrl)"/>
    </g>

    <!-- ==================== HARDWARE COMPONENTS ==================== -->
    <g class="components-layer">
      <g class="component-node" data-component="pc">
        <rect x="32" y="252" width="64" height="76" rx="8"/>
        <text class="comp-title" x="64" y="295">PC</text>
      </g>

      <g class="component-node" data-component="pc_adder">
        <polygon points="154,50 234,62 234,94 154,106 154,86 168,78 154,70"/>
        <text class="comp-title-sm" x="198" y="82">PC + 4</text>
      </g>

      <g class="component-node" data-component="imem">
        <rect x="136" y="236" width="118" height="108" rx="8"/>
        <text class="comp-title" x="195" y="285">Instr</text>
        <text class="comp-title" x="195" y="303">Memory</text>
      </g>

      <g class="component-node is-control-block" data-component="control">
        <rect x="326" y="136" width="126" height="98" rx="12"/>
        <text class="comp-title" x="389" y="189">Control</text>
      </g>

      <g class="component-node is-mux" data-component="mux_regdst">
        <rect x="316" y="316" width="38" height="74" rx="12"/>
        <text class="comp-title-sm" x="335" y="357">Mux</text>
        <text id="mux-regdst-0" class="mux-port" x="325" y="336">0</text>
        <text id="mux-regdst-1" class="mux-port" x="325" y="376">1</text>
      </g>

      <g class="component-node" data-component="regfile">
        <rect x="404" y="254" width="134" height="146" rx="8"/>
        <text class="comp-title" x="471" y="332">Registers</text>
      </g>

      <g class="component-node" data-component="sign_extend">
        <rect x="386" y="444" width="108" height="48" rx="10"/>
        <text class="comp-title-sm" x="440" y="472">Sign Extend</text>
      </g>

      <g class="component-node is-mux" data-component="mux_alusrc">
        <rect x="584" y="332" width="38" height="76" rx="12"/>
        <text class="comp-title-sm" x="603" y="374">Mux</text>
        <text id="mux-alusrc-0" class="mux-port" x="593" y="352">0</text>
        <text id="mux-alusrc-1" class="mux-port" x="593" y="394">1</text>
      </g>

      <g class="component-node is-control-block" data-component="alu_control">
        <rect x="564" y="456" width="100" height="48" rx="10"/>
        <text class="comp-title-sm" x="614" y="484">ALU Control</text>
      </g>

      <g class="component-node" data-component="alu">
        <polygon points="672,276 776,308 776,374 672,406 672,360 694,341 672,322"/>
        <text class="comp-title" x="730" y="346">ALU</text>
      </g>

      <g class="component-node" data-component="shift_left_2">
        <rect x="504" y="76" width="88" height="44" rx="10"/>
        <text class="comp-title-sm" x="548" y="102">Shift &lt;&lt; 2</text>
      </g>

      <g class="component-node" data-component="branch_adder">
        <polygon points="650,48 738,60 738,96 650,108 650,86 666,78 650,70"/>
        <text class="comp-title-sm" x="698" y="82">Branch Add</text>
      </g>

      <g class="component-node is-control-block" data-component="and_gate">
        <path d="M 806 112 L 840 112 A 21 21 0 0 1 840 154 L 806 154 Z"/>
        <text class="comp-title-sm" x="833" y="137">AND</text>
      </g>

      <g class="component-node is-mux" data-component="mux_pcsrc">
        <rect x="924" y="48" width="40" height="76" rx="12"/>
        <text class="comp-title-sm" x="944" y="90">Mux</text>
        <text id="mux-pcsrc-0" class="mux-port" x="934" y="70">0</text>
        <text id="mux-pcsrc-1" class="mux-port" x="934" y="110">1</text>
      </g>

      <g class="component-node" data-component="dmem">
        <rect x="826" y="286" width="118" height="122" rx="8"/>
        <text class="comp-title" x="885" y="343">Data</text>
        <text class="comp-title" x="885" y="361">Memory</text>
      </g>

      <g class="component-node is-mux" data-component="mux_memtoreg">
        <rect x="988" y="308" width="38" height="74" rx="12"/>
        <text class="comp-title-sm" x="1007" y="349">Mux</text>
        <text id="mux-memtoreg-0" class="mux-port" x="998" y="328">0</text>
        <text id="mux-memtoreg-1" class="mux-port" x="998" y="368">1</text>
      </g>
    </g>

    <!-- ==================== KEY LIVE VALUE CHIPS ==================== -->
    <g class="chips-layer">
      <g id="grp-chip-pc" class="val-chip" transform="translate(14, 336)"><title></title>
        <rect width="102" height="24" rx="6"/>
        <text id="chip-pc" x="51" y="16">0x00000000</text>
      </g>

      <g id="grp-chip-instr" class="val-chip" transform="translate(139, 352)"><title></title>
        <rect width="112" height="24" rx="6"/>
        <text id="chip-instr" x="56" y="16">—</text>
      </g>

      <g id="grp-chip-reg1" class="val-chip" transform="translate(552, 265)"><title></title>
        <rect width="112" height="24" rx="6"/>
        <text id="chip-reg1" x="56" y="16">R1: 0</text>
      </g>

      <g id="grp-chip-reg2" class="val-chip" transform="translate(536, 395)"><title></title>
        <rect width="112" height="24" rx="6"/>
        <text id="chip-reg2" x="56" y="16">R2: 0</text>
      </g>

      <g id="grp-chip-imm" class="val-chip" transform="translate(386, 502)"><title></title>
        <rect width="108" height="24" rx="6"/>
        <text id="chip-imm" x="54" y="16">Imm: —</text>
      </g>

      <g id="grp-chip-alu" class="val-chip" transform="translate(758, 285)"><title></title>
        <rect width="112" height="24" rx="6"/>
        <text id="chip-alu" x="56" y="16">ALU: 0</text>
      </g>

      <g id="grp-chip-mem" class="val-chip" transform="translate(828, 415)"><title></title>
        <rect width="116" height="24" rx="6"/>
        <text id="chip-mem" x="58" y="16">Mem: —</text>
      </g>

      <g id="grp-chip-wb" class="val-chip" transform="translate(653, 535)"><title></title>
        <rect width="156" height="24" rx="6"/>
        <text id="chip-wb" x="78" y="16">WB: —</text>
      </g>
    </g>

    <!-- ==================== ANIMATED DATA PACKETS ==================== -->
    <g id="dp-packets-layer" pointer-events="none"></g>
  </g>
</svg>`;
    }

    #indexSvgElements() {
        this.#svg = this.#canvasEl.querySelector('.datapath-svg');
        this.#viewport = this.#svg.getElementById('dp-viewport');
        this.#packetsLayer = this.#svg.getElementById('dp-packets-layer');

        for (const path of this.#svg.querySelectorAll('.wire')) {
            this.#wireEls.set(path.id, path);
        }
        for (const node of this.#svg.querySelectorAll('[data-component]')) {
            this.#componentEls.set(node.dataset.component, node);
        }
        for (const id of ['chip-pc', 'chip-instr', 'chip-reg1', 'chip-reg2', 'chip-imm', 'chip-alu', 'chip-mem', 'chip-wb']) {
            this.#chipEls.set(id, this.#svg.getElementById(id));
            this.#chipGroupEls.set(id, this.#svg.getElementById(`grp-${id}`));
        }
        for (const id of ['mux-regdst-0', 'mux-regdst-1', 'mux-alusrc-0', 'mux-alusrc-1', 'mux-pcsrc-0', 'mux-pcsrc-1', 'mux-memtoreg-0', 'mux-memtoreg-1']) {
            this.#muxPortEls.set(id, this.#svg.getElementById(id));
        }
    }

    #bindInteractions(elements) {
        elements.zoomInBtn.addEventListener('click', () => this.#setScale(this.#scale * 1.15));
        elements.zoomOutBtn.addEventListener('click', () => this.#setScale(this.#scale / 1.15));
        elements.fitBtn.addEventListener('click', () => this.#resetTransform());
        elements.popoverCloseBtn.addEventListener('click', () => this.#hidePopover());

        this.#svg.addEventListener('pointermove', (e) => {
            const node = e.target.closest('[data-component]');
            if (node) {
                this.#showTooltip(node.dataset.component, e);
            } else {
                this.#hideTooltip();
            }
        });

        this.#svg.addEventListener('pointerleave', () => this.#hideTooltip());

        this.#svg.addEventListener('click', (e) => {
            const node = e.target.closest('[data-component]');
            if (node) {
                this.#showPopover(node.dataset.component);
            } else {
                this.#hidePopover();
            }
        });

        this.#svg.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.#setScale(this.#scale * (e.deltaY < 0 ? 1.12 : 0.9));
        }, { passive: false });

        this.#svg.addEventListener('pointerdown', (e) => {
            if (e.target.closest('[data-component]')) return;
            this.#isDragging = true;
            this.#dragStart = { x: e.clientX - this.#tx, y: e.clientY - this.#ty };
            this.#svg.classList.add('is-panning');
        });

        window.addEventListener('pointermove', (e) => {
            if (!this.#isDragging) return;
            this.#tx = e.clientX - this.#dragStart.x;
            this.#ty = e.clientY - this.#dragStart.y;
            this.#applyTransform();
        });

        window.addEventListener('pointerup', () => {
            if (this.#isDragging) {
                this.#isDragging = false;
                this.#svg.classList.remove('is-panning');
            }
        });
    }

    #bindBusEvents() {
        this.#bus.on('program:loaded', ({ snapshot }) => {
            this.#stopAnim();
            this.#stageLock = false;
            this.#stageOnlyView = false;
            this.#currentTrace = null;
            this.#hidePopover();
            this.#renderIdle(snapshot.pc.value);
        });

        this.#bus.on('cpu:reset', ({ snapshot }) => {
            this.#stopAnim();
            this.#stageLock = false;
            this.#stageOnlyView = false;
            this.#currentTrace = null;
            this.#hidePopover();
            this.#renderIdle(snapshot.pc.value);
        });

        this.#bus.on('cpu:status', ({ status }) => {
            this.#isRunning = status === 'Running';
        });

        this.#bus.on('cpu:step', ({ trace, stageByStage, manualControl }) => {
            if (manualControl) return;
            if (stageByStage) {
                this.beginStageByStage(trace);
            } else {
                this.#stageLock = false;
                this.#playTrace(trace);
            }
        });
    }

    #setScale(next) {
        this.#scale = Math.min(2.2, Math.max(0.65, next));
        this.#applyTransform();
    }

    #resetTransform() {
        this.#scale = 1;
        this.#tx = 0;
        this.#ty = 0;
        this.#applyTransform();
    }

    #applyTransform() {
        this.#viewport.setAttribute(
            'transform',
            `translate(${this.#tx.toFixed(1)}, ${this.#ty.toFixed(1)}) scale(${this.#scale.toFixed(3)})`
        );
    }

    #renderIdle(pcVal = 0) {
        this.#currentStage = 6;
        this.#currentPhase = 1;
        this.#stageOnlyView = false;
        this.#playbackLabel = 'Paused';
        this.#reviewMode = false;
        this.#stopPackets();
        for (const el of this.#wireEls.values()) {
            el.classList.remove('is-active', 'animate-flow');
            this.#updateMarker(el, false);
        }
        for (const el of this.#componentEls.values()) {
            el.classList.remove('is-active', 'is-dimmed');
        }
        for (const port of this.#muxPortEls.values()) {
            port.classList.remove('is-selected-port');
        }

        for (let i = 0; i < this.#stageChips.length; i++) {
            const chip = this.#stageChips[i];
            chip.className = 'dp-stage-pill state-idle';
            const numEl = chip.querySelector('.dp-stage-num');
            if (numEl) numEl.textContent = String(i + 1);
            chip.title = STAGE_NAMES[i];
        }

        const pcTxt = formatAddress(pcVal, this.#numberFormat, { compact: true });
        this.#setChip('chip-pc', pcTxt, formatAddress(pcVal, this.#numberFormat));
        this.#setChip('chip-instr', '—');
        this.#setChip('chip-reg1', 'R1: —');
        this.#setChip('chip-reg2', 'R2: —');
        this.#setChip('chip-imm', 'Imm: —');
        this.#setChip('chip-alu', 'ALU: —');
        this.#setChip('chip-mem', 'Mem: —');
        this.#setChip('chip-wb', 'WB: —');
        this.#renderEducation(null, 0, 1, 'Ready', false);
    }

    #playTrace(trace) {
        this.#stopAnim();
        this.#currentTrace = trace;

        if (!this.#animateEnabled || (this.#isRunning && this.#stageMs < 1500)) {
            this.#renderTraceAtStage(trace, 6, {
                currentStageOnly: false,
                phaseIndex: 1,
                animateSubSteps: false,
                playbackLabel: this.#isRunning ? 'Running' : 'Completed'
            });
            return;
        }

        const stageDelay = Math.max(90, Math.min(260, Math.round(this.#stageMs * 0.14)));
        let stage = 0;
        const tick = () => {
            this.#renderTraceAtStage(trace, stage, {
                currentStageOnly: stage < 6,
                phaseIndex: stage < 6 ? null : 1,
                animateSubSteps: false,
                playbackLabel: 'Stepping'
            });
            if (stage < 6) {
                stage += 1;
                this.#animTimerId = window.setTimeout(tick, stageDelay);
            } else {
                this.#animTimerId = null;
            }
        };
        tick();
    }

    #renderTraceAtStage(trace, maxStage, {
        currentStageOnly = this.#stageLock,
        phaseIndex = null,
        animateSubSteps = false,
        playbackLabel = 'Paused',
        reviewMode = false
    } = {}) {
        this.#currentStage = maxStage;
        this.#stageOnlyView = Boolean(currentStageOnly);
        this.#playbackLabel = playbackLabel;
        this.#reviewMode = Boolean(reviewMode);

        const fmt = (v) => formatValue(v, this.#numberFormat, { compact: true });
        const fmtAddr = (a) => formatAddress(a, this.#numberFormat, { compact: true });
        const phases = currentStageOnly ? getStagePhases(trace, maxStage, fmt, fmtAddr) : [];

        if (currentStageOnly && phases.length > 1 && phaseIndex === null && animateSubSteps && this.#animateEnabled) {
            this.#applyVisualFrame(trace, maxStage, true, phases[0], playbackLabel, reviewMode);
            const splitMs = Math.max(350, Math.min(2000, Math.round(this.#stageMs * 0.42)));
            this.#subStepTimerId = window.setTimeout(() => {
                this.#subStepTimerId = null;
                this.#applyVisualFrame(trace, maxStage, true, phases[1], playbackLabel, reviewMode);
            }, splitMs);
            return;
        }

        const resolvedPhase = currentStageOnly && phases.length > 0
            ? phases[Math.min(phaseIndex ?? phases.length - 1, phases.length - 1)]
            : null;
        this.#applyVisualFrame(trace, maxStage, currentStageOnly, resolvedPhase, playbackLabel, reviewMode);
    }

    #applyVisualFrame(trace, maxStage, currentStageOnly, phaseData, playbackLabel, reviewMode) {
        const activePhaseIdx = phaseData ? phaseData.phase : 1;
        this.#currentPhase = activePhaseIdx;

        const base = computeDatapathActivation(trace, maxStage, { currentStageOnly });
        const activeComponents = phaseData ? new Set(phaseData.components) : base.activeComponents;
        const activeWires = phaseData ? new Set(phaseData.wires) : base.activeWires;
        const stageStates = base.stageStates;

        for (let i = 0; i < this.#stageChips.length; i++) {
            const state = stageStates[i] || 'idle';
            const isCurrentSkipped = i === maxStage && state === 'skipped';
            const chip = this.#stageChips[i];
            chip.className = `dp-stage-pill state-${state}${isCurrentSkipped ? ' is-current-skipped' : ''}`;
            const numEl = chip.querySelector('.dp-stage-num');
            numEl.textContent = state === 'completed' ? '✓' : state === 'skipped' ? 'Skip' : String(i + 1);
            chip.title = state === 'skipped' ? `${STAGE_NAMES[i]} skipped for this instruction` : STAGE_NAMES[i];
        }

        for (const [id, el] of this.#wireEls) {
            const active = activeWires.has(id);
            el.classList.toggle('is-active', active);
            el.classList.toggle('animate-flow', active && this.#animateEnabled);
            this.#updateMarker(el, active);
        }
        for (const [id, el] of this.#componentEls) {
            const active = activeComponents.has(id);
            el.classList.toggle('is-active', active);
            el.classList.toggle('is-dimmed', !active);
        }

        if (maxStage === 5 && trace.writeBack.enabled) {
            this.#bus.emit('ui:highlight-register', { index: trace.writeBack.register });
        }

        this.#updateChipsAndSummary(trace, maxStage, currentStageOnly, activePhaseIdx, playbackLabel, reviewMode);

        for (const port of this.#muxPortEls.values()) {
            port.classList.remove('is-selected-port');
        }
        const sig = trace.controlSignals;
        if (maxStage >= 2 && sig.RegWrite === 1 && (sig.RegDst === 0 || sig.RegDst === 1)) {
            this.#muxPortEls.get(`mux-regdst-${sig.RegDst}`)?.classList.add('is-selected-port');
        }
        if (maxStage >= 3 && !trace.jump?.isJump && trace.decoded.mnemonic !== 'NOP' && (sig.ALUSrc === 0 || sig.ALUSrc === 1)) {
            this.#muxPortEls.get(`mux-alusrc-${sig.ALUSrc}`)?.classList.add('is-selected-port');
        }
        if (maxStage >= 5 && sig.RegWrite === 1 && (sig.MemtoReg === 0 || sig.MemtoReg === 1)) {
            this.#muxPortEls.get(`mux-memtoreg-${sig.MemtoReg}`)?.classList.add('is-selected-port');
        }
        if (maxStage >= 6 && !trace.jump?.isJump) {
            this.#muxPortEls.get(`mux-pcsrc-${trace.branch.pcSrc}`)?.classList.add('is-selected-port');
        }

        if (phaseData?.packets?.length && this.#animateEnabled) {
            const duration = Math.max(420, Math.min(1600, Math.round(this.#stageMs * 0.36)));
            this.#animateDataPackets(phaseData.packets, duration);
        } else {
            this.#stopPackets();
        }
    }

    #updateChipsAndSummary(trace, maxStage = 6, stageOnly = false, phaseIdx = 1, playbackLabel = 'Paused', reviewMode = false) {
        const fmt = (v) => formatValue(v, this.#numberFormat, { compact: true });
        const fmtFull = (v) => formatValue(v, this.#numberFormat, { compact: false });
        const fmtAddr = (a) => formatAddress(a, this.#numberFormat, { compact: true });
        const fmtAddrFull = (a) => formatAddress(a, this.#numberFormat);

        const sig = trace.controlSignals;
        const isJump = Boolean(trace.jump?.isJump || sig.Jump === 1);
        const isNop = trace.decoded.mnemonic === 'NOP';
        const noOperands = isJump || isNop;
        const usesRtOperand = !noOperands && (sig.ALUSrc === 0 || sig.MemWrite === 1);
        const usesImm = !noOperands && (sig.ALUSrc === 1 || sig.Branch === 1);
        const usesMemory = sig.MemRead === 1 || sig.MemWrite === 1;
        const writesReg = sig.RegWrite === 1;

        const pcValue = maxStage >= 6 ? trace.nextPc : trace.pc;
        this.#setChip(
            'chip-pc',
            fmtAddr(pcValue),
            maxStage >= 6
                ? `PC updated: ${fmtAddrFull(trace.pc)} → ${fmtAddrFull(trace.nextPc)}`
                : `Current PC: ${fmtAddrFull(trace.pc)}`,
            {
                active: maxStage === 0 || maxStage === 6,
                dimmed: stageOnly && maxStage !== 0 && maxStage !== 6
            }
        );

        const instrFetched = maxStage > 0 || phaseIdx >= 1 || !stageOnly;
        this.#setChip(
            'chip-instr',
            instrFetched ? formatHex32(trace.instruction.machineCode) : '—',
            instrFetched ? `${trace.instruction.hex} (${trace.decoded.mnemonic})` : 'Fetching instruction...',
            {
                active: (maxStage === 0 && phaseIdx >= 1) || maxStage === 1,
                dimmed: !instrFetched || (stageOnly && maxStage > 1)
            }
        );

        const hasReg1 = !noOperands && maxStage >= 2;
        this.#setChip(
            'chip-reg1',
            hasReg1 ? `${trace.registerRead.rsName}: ${fmt(trace.registerRead.rsValue)}` : 'R1: —',
            hasReg1 ? `${trace.registerRead.rsName}: ${fmtFull(trace.registerRead.rsValue)}` : 'Not active yet',
            {
                active: hasReg1 && (maxStage === 2 || maxStage === 3),
                dimmed: !hasReg1 || (stageOnly && maxStage > 3)
            }
        );

        const hasReg2 = usesRtOperand && (maxStage > 2 || (maxStage === 2 && phaseIdx >= 1) || !stageOnly);
        this.#setChip(
            'chip-reg2',
            hasReg2 ? `${trace.registerRead.rtName}: ${fmt(trace.registerRead.rtValue)}` : 'R2: —',
            hasReg2 ? `${trace.registerRead.rtName}: ${fmtFull(trace.registerRead.rtValue)}` : 'rt read pending / unused',
            {
                active: hasReg2 && (maxStage === 2 || (maxStage === 3 && sig.ALUSrc === 0) || (maxStage === 4 && sig.MemWrite === 1)),
                dimmed: !hasReg2 || (stageOnly && maxStage > 3 && !(maxStage === 4 && sig.MemWrite === 1))
            }
        );

        const hasImm = usesImm && (maxStage > 2 || (maxStage === 2 && phaseIdx >= 1) || !stageOnly);
        this.#setChip(
            'chip-imm',
            hasImm ? `Imm: ${fmt(trace.signExtendedImmediate)}` : 'Imm: —',
            hasImm ? `Sign-extended immediate: ${fmtFull(trace.signExtendedImmediate)}` : 'Sign Extend pending / unused',
            {
                active: hasImm && (maxStage === 2 || (maxStage === 3 && sig.ALUSrc === 1) || (maxStage === 6 && sig.Branch === 1)),
                dimmed: !hasImm || (stageOnly && maxStage > 3 && !(maxStage === 6 && sig.Branch === 1))
            }
        );

        const hasAlu = !noOperands && maxStage >= 3;
        const aluText = !hasAlu
            ? 'ALU: —'
            : stageOnly && maxStage === 3 && phaseIdx === 0
                ? `${fmt(trace.alu.inputA)} ${trace.alu.operation} ${fmt(trace.alu.inputB)}`
                : `ALU: ${fmt(trace.alu.result)}`;
        this.#setChip(
            'chip-alu',
            aluText,
            hasAlu ? `ALU (${trace.alu.operation}): ${fmtFull(trace.alu.inputA)} & ${fmtFull(trace.alu.inputB)} = ${fmtFull(trace.alu.result)}` : 'ALU pending / unused',
            {
                active: hasAlu && maxStage === 3,
                dimmed: !hasAlu || (stageOnly && maxStage > 3)
            }
        );

        const hasMem = usesMemory && maxStage >= 4;
        this.#setChip(
            'chip-mem',
            !hasMem
                ? 'Mem: —'
                : trace.memory.read
                    ? `Mem: ${fmt(trace.memory.readValue)}`
                    : `Mem←${fmt(trace.memory.writeValue)}`,
            !hasMem
                ? (usesMemory ? 'Memory access pending' : 'Data Memory skipped')
                : trace.memory.read
                    ? `Read: ${fmtFull(trace.memory.readValue)}`
                    : `Write: ${fmtFull(trace.memory.writeValue)}`,
            {
                active: hasMem && maxStage === 4,
                dimmed: !hasMem || (stageOnly && maxStage > 4)
            }
        );

        const hasWb = writesReg && maxStage >= 5;
        this.#setChip(
            'chip-wb',
            !writesReg
                ? 'WB: off'
                : hasWb
                    ? `WB: ${trace.writeBack.registerName}=${fmt(trace.writeBack.value)}`
                    : 'WB: —',
            !writesReg
                ? 'Write-Back skipped (RegWrite=0)'
                : hasWb
                    ? `Write-Back: ${trace.writeBack.registerName} = ${fmtFull(trace.writeBack.value)}`
                    : 'Write-Back pending',
            {
                active: hasWb && maxStage === 5,
                dimmed: !hasWb || (stageOnly && maxStage > 5)
            }
        );

        this.#renderEducation(trace, maxStage, phaseIdx, playbackLabel, reviewMode);
    }

    #renderEducation(trace, maxStage, phaseIdx, playbackLabel, reviewMode) {
        const edu = buildStageEducation(trace, maxStage, phaseIdx, this.#numberFormat);
        if (this.#learnStageEl) {
            this.#learnStageEl.textContent = edu.stageTitle;
            this.#learnStageEl.classList.toggle('is-skipped', Boolean(edu.skipped));
        }
        if (this.#learnCompEl) this.#learnCompEl.textContent = edu.activeComponent;
        if (this.#learnStatusEl) {
            this.#learnStatusEl.textContent = reviewMode ? `Reviewing · ${playbackLabel}` : playbackLabel;
            this.#learnStatusEl.className = `learn-state${reviewMode ? ' is-review' : /Learning|Running/i.test(playbackLabel) ? ' is-live' : ''}`;
        }
        if (this.#learnWhatEl) this.#learnWhatEl.textContent = edu.what;
        if (this.#learnWhyEl) this.#learnWhyEl.textContent = edu.why;
        if (this.#learnInEl) this.#learnInEl.textContent = edu.dataIn;
        if (this.#learnOutEl) this.#learnOutEl.textContent = edu.dataOut;
        if (this.#whatHappenedEl) this.#whatHappenedEl.textContent = edu.simple;
    }

    #animateDataPackets(packets, durationMs) {
        this.#stopPackets();
        if (!this.#packetsLayer || typeof requestAnimationFrame === 'undefined') return;

        const items = [];
        for (const p of packets) {
            const pathEl = this.#wireEls.get(p.wireId);
            if (!pathEl || typeof pathEl.getTotalLength !== 'function') continue;
            let totalLen = 0;
            try {
                totalLen = pathEl.getTotalLength();
            } catch {
                continue;
            }
            if (!totalLen || !Number.isFinite(totalLen)) continue;

            const g = document.createElementNS(SVG_NS, 'g');
            const dot = document.createElementNS(SVG_NS, 'circle');
            dot.setAttribute('class', 'dp-packet-dot');
            dot.setAttribute('r', '5');

            const textStr = String(p.label || '');
            const boxW = Math.max(30, textStr.length * 7 + 12);
            const rect = document.createElementNS(SVG_NS, 'rect');
            rect.setAttribute('class', 'dp-packet-bg');
            rect.setAttribute('x', String(-boxW / 2));
            rect.setAttribute('y', '-23');
            rect.setAttribute('width', String(boxW));
            rect.setAttribute('height', '16');
            rect.setAttribute('rx', '4');

            const txt = document.createElementNS(SVG_NS, 'text');
            txt.setAttribute('class', 'dp-packet-txt');
            txt.setAttribute('x', '0');
            txt.setAttribute('y', '-11.5');
            txt.textContent = textStr;

            g.append(dot, rect, txt);
            this.#packetsLayer.appendChild(g);
            items.push({ pathEl, totalLen, g });
        }

        if (items.length === 0) return;

        const start = performance.now();
        const step = (now) => {
            const t = Math.min(1, (now - start) / durationMs);
            const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
            for (const item of items) {
                try {
                    const pt = item.pathEl.getPointAtLength(eased * item.totalLen);
                    item.g.setAttribute('transform', `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`);
                } catch {
                    // ignore SVG detached state
                }
            }
            if (t < 1) {
                this.#packetRafId = requestAnimationFrame(step);
            } else {
                this.#packetRafId = null;
            }
        };
        this.#packetRafId = requestAnimationFrame(step);
    }

    #stopPackets() {
        if (this.#packetRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
            cancelAnimationFrame(this.#packetRafId);
            this.#packetRafId = null;
        }
        if (this.#packetsLayer) {
            this.#packetsLayer.innerHTML = '';
        }
    }

    #updateMarker(el, isActive) {
        if (!el.hasAttribute('marker-end')) return;
        if (!isActive) {
            el.setAttribute('marker-end', 'url(#arr-dim)');
        } else {
            el.setAttribute('marker-end', el.classList.contains('control-wire') ? 'url(#arr-ctrl)' : 'url(#arr-data)');
        }
    }

    #setChip(id, text, tooltip = '', { active = false, dimmed = false } = {}) {
        const el = this.#chipEls.get(id);
        if (el) el.textContent = text;
        const grp = this.#chipGroupEls.get(id);
        if (grp) {
            grp.classList.toggle('is-active-chip', Boolean(active));
            grp.classList.toggle('is-dimmed', Boolean(dimmed));
            const titleEl = grp.querySelector('title');
            if (titleEl) titleEl.textContent = tooltip || text;
        }
    }

    #stopAnim() {
        if (this.#animTimerId !== null) {
            window.clearTimeout(this.#animTimerId);
            this.#animTimerId = null;
        }
        if (this.#subStepTimerId !== null) {
            window.clearTimeout(this.#subStepTimerId);
            this.#subStepTimerId = null;
        }
    }

    #showTooltip(componentId, event) {
        const info = DATAPATH_COMPONENTS[componentId];
        if (!info) return;
        this.#tooltipEl.textContent = `${info.name}: ${info.text}`;
        this.#tooltipEl.hidden = false;
        const rect = this.#tooltipEl.parentElement.getBoundingClientRect();
        const x = Math.min(rect.width - 230, Math.max(8, event.clientX - rect.left + 12));
        const y = Math.min(rect.height - 60, Math.max(8, event.clientY - rect.top + 12));
        this.#tooltipEl.style.left = `${x}px`;
        this.#tooltipEl.style.top = `${y}px`;
    }

    #hideTooltip() {
        this.#tooltipEl.hidden = true;
    }

    #showPopover(componentId) {
        const info = DATAPATH_COMPONENTS[componentId];
        if (!info) return;
        this.#popoverTitleEl.textContent = info.name;
        this.#popoverTextEl.textContent = info.text;
        this.#popoverEl.hidden = false;
        for (const [id, el] of this.#componentEls) {
            el.classList.toggle('is-selected', id === componentId);
        }
    }

    #hidePopover() {
        this.#popoverEl.hidden = true;
        for (const el of this.#componentEls.values()) {
            el.classList.remove('is-selected');
        }
    }
}
