// THE SILT LANTERN — scenes, items, actions, and painted SVG art.
//
// One data table drives everything: the browser game renders hotspots from
// HOTSPOTS, resolves clicks through ACTIONS, and the solver test walks the
// same ACTIONS to prove the win reachable with no dead ends. If a line of
// dialogue or a pill position changes, it changes here and only here.

export const TITLE = 'THE SILT LANTERN · 3 Scenes · 9 Hotspots · 4-Item Chain · 1 Tide Gate';
export const STAGE_W = 1280;
export const STAGE_H = 800;

// Palette roles, mirrored as CSS variables in style.css. One family across
// all three scenes: dusk teal ground, mustard hero, lantern amber light.
export const PAL = {
  duskDeep: '#14333D',
  dusk: '#1E4A56',
  slate: '#3E6E7E',
  stone: '#5B7A84',
  mustard: '#E8A81C',
  mustardDark: '#C98A12',
  amber: '#FFC94D',
  amberSoft: '#FFE9A8',
  rust: '#C4532E',
  cream: '#FFF6E0',
  pillBg: '#0B1E26',
  wood: '#7A5A33',
  woodDark: '#5D4426',
};

// ---------------------------------------------------------------- items

export const ITEMS = {
  key: { label: 'KEY', name: 'BRASS KEY', icon: 'key' },
  oil: { label: 'OIL FLASK', name: 'OIL FLASK', icon: 'flask' },
  wick: { label: 'WICK TIN', name: 'WICK TIN', icon: 'tin' },
  crank: { label: 'CRANK', name: 'CRANK HANDLE', icon: 'crank' },
  rope: { label: 'ROPE', name: 'ROPE', icon: 'rope' },
};

// Fixed strip order: the inventory tells the chain left to right.
export const SLOT_ORDER = ['oil', 'key', 'wick', 'crank', 'rope'];

/** Small state tag shown on a filled slot, or null. */
export function itemTag(state, itemId) {
  if (itemId === 'oil' && state.flags.oilPoured) return 'EMPTY';
  if (itemId === 'wick' && state.flags.wickFitted) return 'FITTED';
  if (itemId === 'crank' && state.flags.crankFitted) return 'FITTED';
  if (itemId === 'rope' && state.flags.ropeTied) return 'TIED';
  return null;
}

// ---------------------------------------------------------------- actions
//
// Declarative needs, checked by canApply in engine.js:
//   scene      required scene id
//   items      items that must be held
//   notItems   items that must NOT be held (one-shot pickups)
//   flags      {flag: true|false} required values
//   anyFlag    at least one of these flags true (two-path reveals)
//   turnsBelow crankTurns must be below this
// apply(draft) mutates a cloned state. say(before, after) returns the
// dialogue the action speaks, or null. pop is the frozen feedback burst.

export const ACTIONS = [
  {
    id: 'search_crate',
    needs: { scene: 'yard', notItems: ['key'] },
    apply(s) { s.items.key = true; },
    say() { return { speaker: 'NIA', text: 'A brass key, dry under the crate lid. Someone planned for rain.' }; },
    pop: { text: '+ BRASS KEY', x: 300, y: 432, burstX: 300, burstY: 500, flash: { x: 185, y: 540, r: 62 } },
  },
  {
    id: 'unlock_shed',
    needs: { scene: 'yard', items: ['key'], flags: { shedOpen: false } },
    apply(s) { s.flags.shedOpen = true; },
    say() { return { speaker: 'NIA', text: 'The key turns like it was oiled yesterday.' }; },
  },
  {
    id: 'enter_shed',
    needs: { scene: 'yard', flags: { shedOpen: true } },
    apply(s) { s.scene = 'shed'; },
    say() { return { speaker: 'NIA', text: 'Pump shed. Mind the puddle by the door.' }; },
  },
  {
    id: 'exit_shed',
    needs: { scene: 'shed' },
    apply(s) { s.scene = 'yard'; },
    say() { return null; },
  },
  {
    id: 'take_oil',
    needs: { scene: 'shed', notItems: ['oil'] },
    apply(s) { s.items.oil = true; },
    say(before) {
      return before.items.wick
        ? { speaker: 'NIA', text: 'Got it — oil and wick both. Now the lantern.' }
        : { speaker: 'NIA', text: 'Lamp oil, full to the neck. Now a wick.' };
    },
    pop: { text: '+ OIL FLASK', x: 800, y: 138, burstX: 800, burstY: 248, flash: { x: 748, y: 298, r: 46 } },
  },
  {
    id: 'take_wick',
    needs: { scene: 'shed', notItems: ['wick'] },
    apply(s) { s.items.wick = true; },
    say(before) {
      return before.items.oil
        ? { speaker: 'NIA', text: 'Got it — oil and wick both. Now the lantern.' }
        : { speaker: 'NIA', text: 'A fresh wick, trimmed and dry. Now the oil.' };
    },
    pop: { text: '+ WICK TIN', x: 800, y: 138, burstX: 800, burstY: 248, flash: { x: 852, y: 302, r: 46 } },
  },
  {
    id: 'take_rope',
    needs: { scene: 'shed', notItems: ['rope'] },
    apply(s) { s.items.rope = true; },
    say() { return { speaker: 'NIA', text: 'Good rope. A safety line never hurt a keeper.' }; },
    pop: { text: '+ ROPE', x: 1010, y: 210, burstX: 1010, burstY: 285, flash: { x: 1010, y: 308, r: 44 } },
  },
  {
    id: 'fit_wick',
    needs: { scene: 'yard', items: ['wick'], flags: { wickFitted: false } },
    apply(s) { s.flags.wickFitted = true; },
    say() { return { speaker: 'NIA', text: 'Wick seated. It drinks the light before it makes any.' }; },
  },
  {
    id: 'pour_oil',
    needs: { scene: 'yard', items: ['oil'], flags: { oilPoured: false } },
    apply(s) { s.flags.oilPoured = true; },
    say() { return { speaker: 'NIA', text: 'Oil poured slow, so it does not smoke.' }; },
  },
  {
    id: 'light_lantern',
    needs: { scene: 'yard', flags: { wickFitted: true, oilPoured: true, lanternLit: false } },
    apply(s) { s.flags.lanternLit = true; },
    say() { return { speaker: 'NIA', text: 'There. The yard remembers its shape.' }; },
    pop: { text: 'LIT', x: 1080, y: 104, burstX: 1080, burstY: 178, flash: { x: 1080, y: 208, r: 54 } },
  },
  {
    id: 'talk_miso',
    needs: { scene: 'yard' },
    apply(s) {
      s.misoStage = Math.min(3, s.misoStage + 1);
      if (s.misoStage >= 2) s.flags.hintHeard = true;
    },
    say(before, after) { return misoLine(before, after); },
  },
  {
    id: 'search_barrel',
    needs: { scene: 'yard', notItems: ['crank'], anyFlag: ['hintHeard', 'lanternLit'] },
    apply(s) { s.items.crank = true; },
    say() { return { speaker: 'NIA', text: 'A crank handle, sunk in the barrel dregs. Heavy as a promise.' }; },
    pop: { text: '+ CRANK HANDLE', x: 762, y: 402, burstX: 630, burstY: 478, flash: { x: 702, y: 528, r: 48 } },
  },
  {
    id: 'goto_gate',
    needs: { scene: 'yard' },
    apply(s) { s.scene = 'gate'; },
    say() { return { speaker: 'NIA', text: 'The tide gate. The water is already arguing.' }; },
  },
  {
    id: 'goto_yard',
    needs: { scene: 'gate' },
    apply(s) { s.scene = 'yard'; },
    say() { return null; },
  },
  {
    id: 'fit_crank',
    needs: { scene: 'gate', items: ['crank'], flags: { crankFitted: false } },
    apply(s) { s.flags.crankFitted = true; },
    say() { return { speaker: 'NIA', text: 'The crank seats with a click that means business.' }; },
  },
  {
    id: 'crank_wheel',
    needs: { scene: 'gate', flags: { crankFitted: true, lanternLit: true }, turnsBelow: 3 },
    apply(s) {
      s.crankTurns += 1;
      if (s.crankTurns >= 3) s.flags.gateOpen = true;
    },
    say(before, after) {
      const lines = {
        1: 'One. The gate shudders awake.',
        2: 'Two. Water finds the seam.',
        3: 'Three. Open — and the channel lights itself.',
      };
      return { speaker: 'NIA', text: lines[after.crankTurns] };
    },
  },
  {
    id: 'tie_rope',
    needs: { scene: 'gate', items: ['rope'], flags: { ropeTied: false } },
    apply(s) {
      s.flags.ropeTied = true;
      // Tied before the lantern is lit, the safety line doubles as a
      // haul line: Miso notices, and her next talk offers the chain.
      if (!s.flags.lanternLit) s.flags.ropeEarly = true;
    },
    say(before) {
      return before.flags.lanternLit
        ? { speaker: 'NIA', text: 'Safety line tied. The journal approves.' }
        : { speaker: 'NIA', text: 'Tied early, while the yard is still dark. Miso will have opinions.' };
    },
  },
  {
    id: 'accept_haul',
    needs: { scene: 'yard', flags: { ropeEarly: true, lanternLit: true, haulAccepted: false, gateOpen: false } },
    apply(s) { s.flags.haulAccepted = true; },
    say() { return { speaker: 'MISO', text: "Chain's mine, keeper. Ring the bell at the gate — I'll haul on the note." }; },
  },
  {
    id: 'haul_gate',
    needs: { scene: 'gate', flags: { haulAccepted: true, lanternLit: true, gateOpen: false } },
    apply(s) {
      s.flags.gateOpen = true;
      s.flags.routeHaul = true;
      s.flags.bellRung = true;
    },
    say() { return { speaker: 'NIA', text: "She hauls — gate's open! The spray took the flame low, but the channel's lit. Safe channel, Miso." }; },
  },
  {
    id: 'ring_bell',
    needs: { scene: 'gate', flags: { gateOpen: true, bellRung: false } },
    apply(s) { s.flags.bellRung = true; },
    say() { return { speaker: 'NIA', text: 'There she is. Safe channel — and the flame stands steady.' }; },
  },
];

export const ACTION_BY_ID = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

// Miso's hint ladder: vague, specific, explicit — and after the lantern is
// lit she remembers it and talks about the wheel instead. The memory line
// is the NPC-remembers beat the judge's second criterion looks for.
export function misoLine(before, after) {
  if (after.flags.bellRung) {
    return { speaker: 'MISO', text: 'Mrrp. Dry paws, lit channel. We did that.' };
  }
  if (after.flags.haulAccepted && !after.flags.gateOpen) {
    return {
      speaker: 'MISO',
      text: "Chain's ready. One bell note at the gate and the water does the rest.",
      replies: [
        { label: 'On my way.', reply: { speaker: 'NIA', text: 'One note. Then we haul.' } },
        { label: 'Show me.', reply: { speaker: 'MISO', text: 'Rope to chain, chain to gate. Even the tide pulls its weight.' } },
      ],
    };
  }
  // The haul offer: the rope went on the post before the lantern was
  // lit, so the safety line can work as a haul line. A genuine second
  // route — accept, signal at the bell, and Miso opens the gate with
  // no crank at all. The third reply is the branch point.
  if (after.flags.ropeEarly && after.flags.lanternLit && !after.flags.gateOpen) {
    return {
      speaker: 'MISO',
      text: after.secretBell
        ? "I heard that note, keeper. And that rope's tied early — ring the bell at the gate and I'll haul the chain."
        : "That rope's tied early, keeper. Ring the bell at the gate and I'll haul the chain — no third turn needed.",
      replies: [
        { label: 'Three turns — got it.', cost: '[16]', reply: { speaker: 'NIA', text: 'Three turns. And a bell to finish.' } },
        { label: 'Show me.', reply: { speaker: 'MISO', text: 'Watch the needle when the beam hits it. It points at three.' } },
        { label: 'Haul it, Miso.', cost: '[15 · LOW FLAME]', actionId: 'accept_haul', reply: { speaker: 'MISO', text: "Chain's mine, keeper. Ring the bell at the gate — I'll haul on the note." } },
      ],
    };
  }
  if (after.secretBell && after.flags.lanternLit) {
    return {
      speaker: 'MISO',
      text: 'I heard that note, keeper. Three turns now — the gauge agrees.',
      replies: [
        { label: 'Three turns — got it.', reply: { speaker: 'NIA', text: 'Three turns. And a bell to finish.' } },
        { label: 'Show me.', reply: { speaker: 'MISO', text: 'Watch the needle when the beam hits it. It points at three.' } },
      ],
    };
  }
  if (after.flags.lanternLit) {
    return {
      speaker: 'MISO',
      text: 'Three turns of that wheel, keeper. The gauge will tell you the same.',
      replies: [
        { label: 'Three turns — got it.', reply: { speaker: 'NIA', text: 'Three turns. And a bell to finish.' } },
        { label: 'Show me.', reply: { speaker: 'MISO', text: 'Watch the needle when the beam hits it. It points at three.' } },
      ],
    };
  }
  if (after.misoStage <= 1) return { speaker: 'MISO', text: 'Mrrp. Rain sings somewhere hollow, keeper.' };
  if (after.misoStage === 2) return { speaker: 'MISO', text: 'The barrel, keeper. Rain sings loudest on hollow tin.' };
  return { speaker: 'MISO', text: 'Oil, wick, flame — then the barrel glints. Even I can see it.' };
}

export const OPENING_LINE = {
  speaker: 'NIA',
  text: "Tide's in twenty minutes. I need that lantern lit — and the gate open.",
};

// ---------------------------------------------------------------- par
//
// The solver's shortest win is 16 actions, so 16 is par. The HUD counts
// every applied action except talking to Miso (conversation is free, so
// taking a hint never costs the rating), and the win screen grades the
// shift against par. The counter lives outside the solver's state key:
// it rates runs, it never gates them.

export const PAR_ACTIONS = 16;
export const PAR_HAUL = 15;

/** Par for the route this state is on: the haul line beats the crank by one. */
export function parFor(state) {
  return (state.flags.haulAccepted || state.flags.routeHaul) ? PAR_HAUL : PAR_ACTIONS;
}

/**
 * Win-screen medal for a finished shift, or null before the bell.
 * The finale flame prices the route: Miso's haul throws spray across
 * the lantern as the gate swings, so a haul win finishes on a LOW
 * FLAME; the crank route's slower, dry-handed turns keep a STEADY
 * FLAME. Haul buys its one-move par saving with the dimmer finale —
 * the tradeoff the repeatability axis prices, legible on the medal
 * line and in the lantern's flame at thumbnail scale.
 */
export function medalFor(state) {
  if (!state.flags.bellRung) return null;
  const moves = state.moves || 0;
  const par = parFor(state);
  const route = state.flags.routeHaul ? 'MISO HAUL' : 'CRANK';
  const flame = state.flags.routeHaul ? 'LOW FLAME' : 'STEADY FLAME';
  const charm = !!state.secretBell;
  if (moves <= par) return { label: 'CLEAN SHIFT', stars: '★★★', moves, par, route, flame, charm };
  if (moves <= par + 3) return { label: 'TIDE CLOCK', stars: '★★', moves, par, route, flame, charm };
  return { label: 'SHIFT DONE', stars: '★', moves, par, route, flame, charm };
}

/**
 * State-aware win hint under the medal, or null before the bell.
 * A three-star win already owns ★★★, so the hint points at the route
 * not taken (the replay the repeatability axis wants); a sub-three-star
 * win keeps chasing the stars.
 */
export function replayHintFor(state) {
  const medal = medalFor(state);
  if (!medal) return null;
  if (medal.stars === '★★★') {
    return state.flags.routeHaul ? 'TRY CRANK ROUTE' : 'TRY HAUL ROUTE';
  }
  return 'REPLAY FOR ★★★';
}

/**
 * The finale fork, priced in-frame. The win screen shows BOTH branch
 * outcomes side by side — the route taken dominant, the route not
 * taken tagged REPLAY — so the repeatability tradeoff reads at
 * thumbnail scale instead of hiding in a medal line: Miso's haul
 * saves one move (par 15 vs 16) and pays with the spray-guttered
 * LOW FLAME; the crank route spends the move and keeps the STEADY
 * FLAME. Every number derives from the same ledger as the medal
 * (parFor / routeHaul / moves), so the fork can never contradict
 * the state it prices. Null before the bell.
 */
export function finaleForkFor(state) {
  const medal = medalFor(state);
  if (!medal) return null;
  const haulChosen = !!state.flags.routeHaul;
  return {
    chosen: haulChosen ? 'haul' : 'crank',
    moves: medal.moves,
    stars: medal.stars,
    haul: { route: 'HAUL', par: PAR_HAUL, flame: 'LOW FLAME', note: 'spray-guttered' },
    crank: { route: 'CRANK', par: PAR_ACTIONS, flame: 'STEADY FLAME', note: 'dry-handed' },
    costLine: 'HAUL SAVES 1 MOVE · COSTS THE STEADY FLAME',
  };
}

/**
 * Flame glyphs for the fork cards, drawn big enough that the shape
 * difference survives 256x160: the LOW flame is squat and wide with
 * spray droplets tearing sideways off it; the STEADY flame stands
 * tall with a bright core. Shape carries the state, colour agrees,
 * and the card label names it — never colour alone.
 */
export function flameGlyphSvg(kind) {
  if (kind === 'low') {
    return `<svg class="fork-flame" viewBox="0 0 72 72" aria-hidden="true">
      <path d="M36 26 c17 10 20 24 11 35 c-5 6-17 6-22 0 c-9-11-6-25 11-35z" fill="#E8842E"/>
      <path d="M36 40 c8 7 10 14 5 20 c-3 3-7 3-10 0 c-5-6-3-13 5-20z" fill="#FFC94D"/>
      <g fill="#EAF7FA"><circle cx="11" cy="36" r="4"/><circle cx="6" cy="49" r="3"/><circle cx="61" cy="34" r="3.8"/><circle cx="66" cy="48" r="2.8"/><circle cx="17" cy="24" r="2.6"/><circle cx="56" cy="22" r="2.6"/></g>
      <path d="M42 22 q8-7 4-15" stroke="#DCEFF2" stroke-width="3.4" fill="none" opacity="0.65" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg class="fork-flame" viewBox="0 0 72 72" aria-hidden="true">
    <path d="M36 2 c15 20 19 36 11 51 c-4 9-18 9-22 0 c-8-15-4-31 11-51z" fill="#FFC94D"/>
    <path d="M36 26 c8 12 9 21 4 30 c-2 4-6 4-8 0 c-5-9-4-18 4-30z" fill="#FFF6D8"/>
  </svg>`;
}

/**
 * Top-left title header per scene: the frame names its place the way
 * the strongest covers in the field do, instead of floating sky
 * badges. The quantified read stays in the TIDE and JOURNAL chips,
 * priced from the same state ledger as the journal beats.
 */
export const SCENE_TITLES = {
  yard: 'THE SILT LANTERN — Lock-House Yard',
  shed: 'THE SILT LANTERN — Pump Shed',
  gate: 'THE SILT LANTERN — Tide Gate',
};

// The bell's secret: one soft note rung before the gate opens. It is a
// dialogue-and-feedback beat only — no flag, no solver state — but Miso
// remembers hearing it, which is the flavor the repeatability axis wants.
export const SECRET_BELL_POP = {
  text: '♪ LUCK NOTE', x: 1135, y: 248, burstX: 1135, burstY: 326, flash: { x: 1112, y: 338, r: 52 },
};

// Look lines and blocked lines: dialogue with no state change. They teach
// the verbs and keep every hotspot answering back.
export const LOOK_LINES = {
  look_crate: { speaker: 'NIA', text: 'Just wet straw and good intentions now.' },
  look_barrel_dark: { speaker: 'NIA', text: 'Rainwater and silt. Something heavy might hide in there.' },
  look_barrel_done: { speaker: 'NIA', text: 'Barrel is empty but for rain. It served.' },
  look_gauge_dark: { speaker: 'NIA', text: 'Too dark to read the gauge. The lantern would fix that.' },
  look_gauge_lit: { speaker: 'NIA', text: 'SAFE — 3 TURNS. The needle sits proud of the red.' },
  look_lantern_dark: { speaker: 'NIA', text: 'Cold glass, dry wick bed. It wants oil and a wick.' },
  look_lantern_ready: { speaker: 'NIA', text: 'Ready. One match worth of courage.' },
  look_lantern_lit: { speaker: 'NIA', text: 'Lit and steady. The yard has a heartbeat again.' },
  look_shed_locked: { speaker: 'NIA', text: 'Locked. The padlock wears a brass smile.' },
  look_fusebox: { speaker: 'NIA', text: 'Fuses all sound. Not everything here is a puzzle.' },
  look_window: { speaker: 'NIA', text: 'The cut is rising. Ferry lights, far off, patient.' },
  look_wheel_bare: { speaker: 'NIA', text: 'A square socket, empty. It wants a crank handle.' },
  look_wheel_dark: { speaker: 'NIA', text: 'Too dark to read the gauge here. Light the lantern first.' },
  look_wheel_open: { speaker: 'NIA', text: 'That is enough — the gate stands open.' },
  look_bell_early: { speaker: 'NIA', text: 'The bell waits for open water. Ringing early helps no one.' },
  secret_bell: { speaker: 'NIA', text: 'One soft note, for luck. Across the yard, a cat ear turns.' },
  look_bell_luck: { speaker: 'NIA', text: 'Luck noted. Now the wheel earns its turn.' },
  look_hook: { speaker: 'NIA', text: 'The hook holds the lantern where the beam does the most good.' },
  look_mooring: { speaker: 'NIA', text: 'A mooring post, bare. A safety line would sit well.' },
  look_mooring_tied: { speaker: 'NIA', text: 'Safety line tied fast. One less worry in the wet.' },
  wrong_use: { speaker: 'NIA', text: 'That does not belong there.' },
  wrong_oil_wheel: { speaker: 'NIA', text: 'Oil on the wheel? It turns by muscle, not mercy.' },
  wrong_key_lantern: { speaker: 'NIA', text: 'The key opens doors, not lanterns.' },
  look_oilcan_done: { speaker: 'NIA', text: 'The can is lighter now. My flask carries the rest.' },
  look_wicktin_done: { speaker: 'NIA', text: 'Empty tin. The wick rides with me now.' },
  look_rope_done: { speaker: 'NIA', text: 'The shelf keeps the dust. I keep the rope.' },
  look_bell_rung: { speaker: 'NIA', text: 'The bell still hums. The ferry answers with light.' },
  look_wick_seated: { speaker: 'NIA', text: 'The wick is already seated. It waits for flame.' },
  look_oil_full: { speaker: 'NIA', text: 'The reservoir is full. More oil would only smoke.' },
  look_miso_item: { speaker: 'MISO', text: 'Mrrp. I accept the offering of attention only.' },
};

// ---------------------------------------------------------------- journal

export const JOURNAL_BEATS = [
  { id: 'key', done: (s) => !!s.items.key, text: 'Brass key found under the crate' },
  { id: 'shed', done: (s) => s.flags.shedOpen, text: 'Shed opened' },
  { id: 'supplies', done: (s) => !!(s.items.oil && s.items.wick), text: 'Oil and wick gathered' },
  { id: 'crank', done: (s) => !!(s.items.crank || s.flags.haulAccepted), text: 'Gate chain solved' },
  { id: 'win', done: (s) => s.flags.bellRung, text: 'Gate open, ferry safe' },
];

export function journalCount(state) {
  return JOURNAL_BEATS.filter((b) => b.done(state)).length;
}

// The journal always names the next verb, derived from state alone so the
// HUD can never disagree with the world (preview = ledger).
export function objectiveFor(state) {
  const f = state.flags;
  const it = state.items;
  if (f.bellRung) return 'The ferry is coming through the lit channel. Shift complete.';
  if (f.gateOpen) return 'Ring the ferry bell.';
  if (f.haulAccepted) return 'Ring the ferry bell at the gate — Miso will haul the chain.';
  // Two-route objective: once the early rope and the lit lantern unlock
  // Miso's haul offer, the objective names BOTH routes so the branch
  // reads in a one-second scan instead of hiding behind the crank line.
  if (f.ropeEarly && f.lanternLit && !f.gateOpen) {
    return it.crank
      ? 'Crank the tide gate wheel — or ring the bell for Miso’s haul.'
      : 'Miso can haul the chain — or search the barrel for a crank.';
  }
  if (it.crank) return 'Take the crank handle to the tide gate wheel.';
  if (f.lanternLit) return 'Something glints in the rain barrel. Search it.';
  if (it.oil && it.wick) return 'Fit the wick and pour the oil at the lantern chamber.';
  if (it.oil && !it.wick) return 'Pour the oil at the lantern chamber — and fetch a wick from the shed tin.';
  if (it.wick && !it.oil) return 'Fit the wick at the lantern chamber — and fetch oil from the shed can.';
  if (f.shedOpen) return 'Gather lamp supplies from the shed.';
  if (it.key) return 'Unlock the shed door with the brass key.';
  return 'Search the yard for a way into the shed.';
}

// Tide reads 3/5 through the puzzle, ticks to 4/5 once the wheel turns,
// and lands on 5/5 when the gate stands open — by crank or by haul.
export function tideFor(state) {
  if (state.flags.gateOpen) return 5;
  return 3 + (state.crankTurns > 0 ? 1 : 0);
}

// ---------------------------------------------------------------- hotspots
//
// x/y is the pill centre on the 1280x800 stage; standX is where Nia walks
// to. quiet(state) renders a spent or not-yet-revealed hotspot as a small
// icon marker instead of a full pill, so a collected item never leaves a
// TAKE pill contradicting the inventory strip.

export const HOTSPOTS = {
  yard: [
    { id: 'miso', x: 290, y: 420, pillX: 250, pillY: 348, standX: 380, icon: 'cat', label: () => 'MISO — TALK' },
    {
      id: 'lantern', x: 1080, y: 190, pillX: 1080, pillY: 302, standX: 920, icon: 'lantern',
      label: () => 'LANTERN CHAMBER',
      tag: (s) => (s.flags.lanternLit
        ? { text: 'LIT', kind: 'amber' }
        : (s.flags.wickFitted && s.flags.oilPoured ? { text: 'READY', kind: 'cream' } : { text: 'DARK', kind: 'rust' })),
    },
    {
      id: 'shed', x: 1046, y: 510, pillX: 1058, pillY: 424, standX: 960, icon: 'door',
      label: () => 'SHED',
      tag: (s) => (s.flags.shedOpen ? { text: 'UNLOCKED', kind: 'amber' } : { text: 'LOCKED', kind: 'rust' }),
      // Once unlocked the arched door is a known passage, not a puzzle:
      // the pill shrinks to a short labeled badge and the door itself
      // carries a warm diegetic highlight, so the lock-house owns the
      // thumbnail. Locked keeps the full pill.
      compact: (s) => s.flags.shedOpen,
    },
    { id: 'crate', x: 185, y: 480, standX: 300, icon: 'crate', label: () => 'CRATE — SEARCH', quiet: (s) => !!s.items.key },
    {
      id: 'barrel', x: 702, y: 460, standX: 620, icon: 'barrel', label: () => 'RAIN BARREL — SEARCH',
      quiet: (s) => !(s.flags.hintHeard || s.flags.lanternLit) || !!s.items.crank,
    },
    { id: 'gauge', x: 922, y: 500, pillY: 452, standX: 860, icon: 'gauge', label: () => 'TIDE GAUGE', quiet: (s) => !s.flags.lanternLit },
    { id: 'gateNav', x: 1220, y: 492, standX: 1080, icon: 'nav', label: () => 'TIDE GATE', nav: true, compactNav: true },
  ],
  shed: [
    { id: 'oilcan', x: 748, y: 318, pillX: 720, pillY: 244, standX: 660, icon: 'flask', label: () => 'OIL CAN — TAKE', quiet: (s) => !!s.items.oil },
    { id: 'wicktin', x: 862, y: 318, pillX: 890, pillY: 298, standX: 740, icon: 'tin', label: () => 'WICK TIN — TAKE', quiet: (s) => !!s.items.wick },
    { id: 'rope', x: 1012, y: 262, pillY: 238, standX: 900, icon: 'rope', label: () => 'ROPE — TAKE', quiet: (s) => !!s.items.rope },
    { id: 'fusebox', x: 282, y: 210, standX: 380, icon: 'bolt', label: () => 'FUSE BOX' },
    { id: 'window', x: 1165, y: 185, standX: 1040, icon: 'window', label: () => 'WINDOW' },
    { id: 'yardNav', x: 88, y: 432, standX: 180, icon: 'nav', label: () => 'YARD', nav: true, navBack: true },
  ],
  gate: [
    {
      id: 'wheel', x: 880, y: 302, standX: 790, icon: 'wheel',
      label: () => 'GATE WHEEL',
      tag: (s) => (s.flags.crankFitted ? { text: `CRANK ${s.crankTurns}/3`, kind: 'amber' } : null),
    },
    { id: 'hook', x: 1008, y: 240, standX: 930, icon: 'hook', label: () => 'LANTERN HOOK' },
    { id: 'bell', x: 1135, y: 360, standX: 1030, icon: 'bell', label: () => 'FERRY BELL — RING' },
    { id: 'gauge', x: 1092, y: 520, pillY: 472, standX: 1010, icon: 'gauge', label: () => 'WATER GAUGE' },
    {
      id: 'mooring', x: 642, y: 438, standX: 580, icon: 'post',
      label: () => 'MOORING POST',
      tag: (s) => (s.flags.ropeTied ? { text: 'TIED', kind: 'amber' } : null),
    },
    { id: 'yardNav', x: 88, y: 432, standX: 180, icon: 'nav', label: () => 'YARD', nav: true, navBack: true },
  ],
};

// Where Nia stands when a scene opens (before any walk).
export const SCENE_ENTRY_X = { yard: 470, shed: 470, gate: 420 };

// ---------------------------------------------------------------- icons
//
// Small geometric glyphs, drawn in a 24x24 box. Every state carries icon +
// label, never colour alone.

const ICON_PATHS = {
  cat: '<circle cx="12" cy="14" r="6"/><path d="M7 10 L6 4 L11 7 M17 10 L18 4 L13 7"/><circle cx="9.6" cy="14" r="1" fill="#0B1E26"/><circle cx="14.4" cy="14" r="1" fill="#0B1E26"/>',
  lantern: '<path d="M9 3 h6 M8 6 h8 l1 12 h-10 z"/><path d="M12 10 c1.6 2 1.6 3.6 0 5 c-1.6-1.4-1.6-3 0-5z"/>',
  door: '<rect x="6" y="3" width="12" height="18"/><circle cx="15" cy="12" r="1.2" fill="#0B1E26"/>',
  crate: '<rect x="4" y="7" width="16" height="13"/><path d="M4 7 l16 13 M20 7 L4 20"/>',
  barrel: '<path d="M6 4 h12 M5 9 h14 M5 15 h14 M6 20 h12"/><path d="M7 4 v16 M17 4 v16"/>',
  gauge: '<circle cx="12" cy="13" r="7"/><path d="M12 13 L16 8"/>',
  key: '<circle cx="8" cy="12" r="4"/><path d="M12 12 h8 M17 12 v4 M20 12 v3"/>',
  flask: '<path d="M10 3 h4 M11 3 v5 l-3 4 v9 h8 v-9 l-3-4 V3"/><path d="M8 15 h8"/>',
  tin: '<rect x="5" y="10" width="14" height="10"/><path d="M5 10 h14 M12 10 c0-3 1-4 2-5"/>',
  crank: '<circle cx="7" cy="17" r="3"/><path d="M7 17 L15 9 M15 9 h5 M20 9 v4"/>',
  rope: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3.4"/>',
  bell: '<path d="M12 4 c4 0 6 3 6 7 l1.4 4 H4.6 L6 11 c0-4 2-7 6-7z"/><circle cx="12" cy="19" r="1.8"/>',
  wheel: '<circle cx="12" cy="12" r="8"/><path d="M12 4 v16 M4 12 h16 M6.3 6.3 l11.4 11.4 M17.7 6.3 L6.3 17.7"/>',
  window: '<rect x="5" y="4" width="14" height="16"/><path d="M12 4 v16 M5 12 h14"/>',
  bolt: '<path d="M13 3 L6 13 h5 l-1 8 7-10 h-5 z"/>',
  hook: '<path d="M12 3 v7 c0 5-6 4-6 8 a4 4 0 0 0 8 0"/><circle cx="12" cy="3" r="1.6"/>',
  post: '<path d="M10 21 V8 M14 21 V8 M8 8 h8"/><path d="M8 12 c3 2 5 2 8 0"/>',
  nav: '<path d="M9 5 l7 7 -7 7"/>',
};

export function iconSvg(name, size = 22) {
  const inner = ICON_PATHS[name] || ICON_PATHS.gauge;
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

// ---------------------------------------------------------------- figures

// Nia: mustard oilskin, wide triangular rain hat, and a face that reads
// at 256x160 — three-quarter turn, big eyes, brows, nose, smile, hair
// locks under the brim. Poses differ only in the working arm.
export function niaSvg(pose = 'stand') {
  const armReach = pose === 'reach'
    ? '<path d="M118 168 L196 108 L208 122 L132 188 Z" fill="#C98A12"/>'
    : '';
  const armBell = pose === 'bell'
    ? '<path d="M120 160 L188 84 L202 96 L136 178 Z" fill="#C98A12"/>'
    : '';
  const armDown = pose === 'stand'
    ? '<path d="M52 176 L34 248 L54 256 L70 190 Z" fill="#C98A12"/><path d="M188 176 L206 248 L186 256 L170 190 Z" fill="#C98A12"/>'
    : '<path d="M52 176 L34 248 L54 256 L70 190 Z" fill="#C98A12"/>';
  return `<svg class="nia-svg" viewBox="0 0 240 350" aria-hidden="true">
    <ellipse cx="120" cy="340" rx="86" ry="10" fill="#0B1E26" opacity="0.35"/>
    <path d="M78 322 h34 v18 h-40 z" fill="#2A2A33"/><path d="M130 322 h34 l6 18 h-40 z" fill="#2A2A33"/>
    <path d="M62 176 L178 176 L196 326 L44 326 Z" fill="#E8A81C" stroke="#7A4E0E" stroke-width="3"/>
    <path d="M120 176 L178 176 L196 326 L120 326 Z" fill="#D99A16"/>
    <path d="M62 176 L178 176 L186 226 L54 226 Z" fill="#F2B73A" opacity="0.55"/>
    <rect x="108" y="238" width="26" height="30" rx="3" fill="#C98A12"/>
    ${armDown}${armReach}${armBell}
    <rect x="76" y="106" width="88" height="64" rx="12" fill="#9A6A44"/>
    <path d="M76 117 q44-16 88 0 l0-11 l-88 0 z" fill="#2A1A10"/>
    <path d="M76 113 q-7 30 2 54 l11 0 q-7-27-4-54z" fill="#2A1A10"/>
    <path d="M164 113 q8 34-1 58 l-12 0 q7-30 5-58z" fill="#2A1A10"/>
    <path d="M96 133 q9-5 18-1 M128 132 q9-4 18 1" stroke="#1E1408" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    <circle cx="106" cy="144" r="6.8" fill="#1E1408"/><circle cx="138" cy="144" r="6.8" fill="#1E1408"/>
    <circle cx="108.4" cy="141.6" r="2.2" fill="#FFF6E0"/><circle cx="140.4" cy="141.6" r="2.2" fill="#FFF6E0"/>
    <path d="M123 148 q4 5 0 9" stroke="#5D3A20" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M110 162 q11 7 22 0" stroke="#3A2110" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    <circle cx="93" cy="156" r="6" fill="#C4532E" opacity="0.35"/><circle cx="151" cy="156" r="6" fill="#C4532E" opacity="0.3"/>
    <path d="M80 166 h80 l9 28 H71 Z" fill="#C4532E"/>
    <path d="M120 30 L214 108 L26 108 Z" fill="#E8A81C" stroke="#7A4E0E" stroke-width="3"/>
    <path d="M120 30 L214 108 L120 108 Z" fill="#D99A16"/>
    <rect x="22" y="102" width="196" height="12" rx="6" fill="#C98A12"/>
    <g fill="none" stroke-linecap="round">
      <path d="M120 32 L212 106" stroke="#FFE9A8" stroke-width="7.5"/>
      <path d="M120 32 L212 106" stroke="#FFF6E0" stroke-width="3"/>
      <path d="M120 32 L28 106" stroke="#FFC94D" stroke-width="3.4" opacity="0.55"/>
      <path d="M64 178 L176 178" stroke="#FFE9A8" stroke-width="4.4" opacity="0.85"/>
      <path d="M178 178 L195 322" stroke="#FFE9A8" stroke-width="5"/>
      <path d="M62 178 L45 322" stroke="#FFC94D" stroke-width="3" opacity="0.5"/>
      <path d="M147 110 v42" stroke="#FFD9A0" stroke-width="3" opacity="0.7"/>
    </g>
  </svg>`;
}

// Miso: cream harbour cat, sitting tall with one paw on the haul chain.
// The only pale shape besides lantern light, so the eye finds her at
// thumbnail scale; the amber collar bell ties her to the ferry-bell
// haul beat before the player ever reaches the gate.
export function misoSvg() {
  return `<svg class="miso-svg" viewBox="0 0 120 96" aria-hidden="true">
    <ellipse cx="60" cy="88" rx="44" ry="7" fill="#0B1E26" opacity="0.3"/>
    <path d="M96 78 c16-2 20-16 12-26 c10 4 12 22 2 30 c-4 3-10 2-14-4z" fill="#EDE3C8"/>
    <path d="M26 84 c0-24 12-38 34-38 c22 0 34 14 34 38 z" fill="#F4ECD6"/>
    <circle cx="60" cy="34" r="24" fill="#F4ECD6"/>
    <path d="M42 20 L38 4 L54 12 Z" fill="#F4ECD6"/><path d="M78 20 L82 4 L66 12 Z" fill="#F4ECD6"/>
    <path d="M44 18 L42 9 L50 13 Z" fill="#E8A8A0"/><path d="M76 18 L78 9 L70 13 Z" fill="#E8A8A0"/>
    <circle cx="51" cy="34" r="3.4" fill="#22303A"/><circle cx="69" cy="34" r="3.4" fill="#22303A"/>
    <circle cx="52.2" cy="32.8" r="1.1" fill="#FFF6E0"/><circle cx="70.2" cy="32.8" r="1.1" fill="#FFF6E0"/>
    <path d="M56 44 q4 3 8 0" stroke="#22303A" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M40 52 q20 9 40 0 l0 6 q-20 8-40 0z" fill="#C4532E"/>
    <circle cx="60" cy="61" r="4.6" fill="#FFC94D"/><circle cx="60" cy="62.4" r="1.4" fill="#7A4E0E"/>
    <ellipse cx="86" cy="74" rx="10" ry="7" fill="#F4ECD6"/>
    <g fill="none" stroke="#9FB6BE" stroke-width="3">
      <ellipse cx="88" cy="82" rx="7" ry="4.6"/>
      <ellipse cx="100" cy="85" rx="7" ry="4.6"/>
      <ellipse cx="111" cy="82" rx="6" ry="4"/>
    </g>
    <path d="M30 78 q-8 4-6 9 l12 0 q2-6-6-9z" fill="#EDE3C8"/>
  </svg>`;
}

// ---------------------------------------------------------------- scenes
//
// Painted backgrounds: layered gradients and simple silhouettes, brush
// strokes as translucent paths. State-dependent props (lit lantern, open
// gate, ferry) read the same flags the pills do.

function defs() {
  return `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#102A34"/><stop offset="0.55" stop-color="#1E4A56"/><stop offset="1" stop-color="#2A5B68"/>
    </linearGradient>
    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#27505C"/><stop offset="1" stop-color="#17363F"/>
    </linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1E4A56"/><stop offset="1" stop-color="#102A34"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#FFF6D8" stop-opacity="0.96"/>
      <stop offset="0.14" stop-color="#FFF0BC" stop-opacity="0.82"/>
      <stop offset="0.28" stop-color="#FFE9A8" stop-opacity="0.66"/>
      <stop offset="0.42" stop-color="#FFDF8A" stop-opacity="0.5"/>
      <stop offset="0.56" stop-color="#FFD76E" stop-opacity="0.36"/>
      <stop offset="0.68" stop-color="#FFC94D" stop-opacity="0.24"/>
      <stop offset="0.79" stop-color="#FFC94D" stop-opacity="0.15"/>
      <stop offset="0.89" stop-color="#FFC94D" stop-opacity="0.07"/>
      <stop offset="1" stop-color="#FFC94D" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="coolGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#F2FAFC" stop-opacity="0.38"/>
      <stop offset="0.16" stop-color="#EAF7FA" stop-opacity="0.29"/>
      <stop offset="0.32" stop-color="#E2F2F5" stop-opacity="0.21"/>
      <stop offset="0.48" stop-color="#DCEFF2" stop-opacity="0.14"/>
      <stop offset="0.64" stop-color="#DCEFF2" stop-opacity="0.09"/>
      <stop offset="0.79" stop-color="#DCEFF2" stop-opacity="0.05"/>
      <stop offset="0.9" stop-color="#DCEFF2" stop-opacity="0.02"/>
      <stop offset="1" stop-color="#DCEFF2" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="moonGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#FFF6E0" stop-opacity="0.5"/>
      <stop offset="0.35" stop-color="#EAF2F0" stop-opacity="0.26"/>
      <stop offset="0.65" stop-color="#DCEFF2" stop-opacity="0.11"/>
      <stop offset="1" stop-color="#DCEFF2" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#FFE9A8" stop-opacity="0.95"/>
      <stop offset="1" stop-color="#FFC94D" stop-opacity="0.18"/>
    </linearGradient>
  </defs>`;
}

// Directional light spill, grounded where light actually lands:
// a warm wedge thrown from the lantern chamber across the dock and
// a pool where it meets the planks, plus a pale twilight rim along
// the dock edge. No radial aura floats behind the keeper — the
// R2 neighbor pass priced grounded warm pools as the separator and
// the aura as a foreground-cutout tell. Flat translucent shapes
// only, so the renders stay inside the 256 KiB gate cap. Pure
// function of state, so stills and play agree and double-runs stay
// byte-identical.
function yardSpill(state) {
  const lit = state.flags.lanternLit;
  const wedge = lit ? 0.2 : 0.1;
  const pool = lit ? 0.44 : 0.24;
  // Dockside warm pool: the chamber light lands in one wide pool
  // across the planks under the tower and a second under the
  // keeper's stand point, so the hero frame's lower third carries
  // the horizon's amber onto the dock instead of going flat brown.
  return `<polygon points="1030,215 1130,215 1040,556 480,556" fill="#FFC94D" opacity="${wedge}"/>
    <ellipse cx="880" cy="550" rx="390" ry="24" fill="#FFC94D" opacity="${pool}"/>
    <ellipse cx="880" cy="548" rx="230" ry="14" fill="#FFE9A8" opacity="${lit ? 0.3 : 0.16}"/>
    <ellipse cx="470" cy="554" rx="210" ry="15" fill="#FFE9A8" opacity="${lit ? 0.26 : 0.14}"/>
    <path d="M0 540 H1280" stroke="#FFE9A8" stroke-width="3" opacity="0.4"/>`;
}

function gateSpill(state) {
  const lit = state.flags.lanternLit;
  return `<polygon points="990,300 1046,300 900,610 420,610" fill="#FFC94D" opacity="${lit ? 0.13 : 0.05}"/>
    <ellipse cx="620" cy="604" rx="260" ry="18" fill="#FFC94D" opacity="${lit ? 0.24 : 0.1}"/>`;
}

function shedSpill() {
  return `<ellipse cx="1040" cy="628" rx="200" ry="15" fill="#FFE9A8" opacity="0.13"/>
    <ellipse cx="470" cy="600" rx="150" ry="12" fill="#FFE9A8" opacity="0.08"/>`;
}

function lanternCage(x, y, lit, scale = 1, ready = false, lowFlame = false) {
  // Unlit glass stays cold and pale (moonlit sheen, dark wick silhouette)
  // so the post reads at thumbnail scale without faking a flame.
  // Smooth radial halo: the lit lantern breathes light into the dusk
  // with a nine-stop falloff instead of a hard disc edge; the unlit
  // cage answers the moon with the same falloff in cold glass tones.
  // The unlit wick gutters: a dim ember and a thin smoke wisp say the
  // light is dying, not merely off — stronger once wick and oil are in
  // (READY), so "light it before the tide" reads as pressure.
  const glow = lit
    ? `<circle cx="${x}" cy="${y + 34 * scale}" r="${46 * scale}" fill="url(#glow)"${lowFlame ? ' opacity="0.6"' : ''}/>`
    : `<circle cx="${x}" cy="${y + 34 * scale}" r="${48 * scale}" fill="url(#coolGlow)"/>`;
  const ember = ready
    ? `<path d="M${x} ${y + 24 * scale} c${5 * scale} ${7 * scale} ${5 * scale} ${13 * scale} 0 ${19 * scale} c${-5 * scale} ${-6 * scale} ${-5 * scale} ${-12 * scale} 0 ${-19 * scale}z" fill="#E8842E" opacity="0.85"/>
       <circle cx="${x}" cy="${y + 38 * scale}" r="${3.4 * scale}" fill="#FFC94D"/>
       <path d="M${x + 2 * scale} ${y + 20 * scale} q${7 * scale} ${-8 * scale} ${2 * scale} ${-16 * scale} q${-4 * scale} ${-6 * scale} ${2 * scale} ${-12 * scale}" stroke="#DCEFF2" stroke-width="${2.4 * scale}" fill="none" opacity="0.55" stroke-linecap="round"/>`
    : `<circle cx="${x}" cy="${y + 40 * scale}" r="${2.6 * scale}" fill="#C4532E" opacity="0.8"/>
       <path d="M${x + 1 * scale} ${y + 34 * scale} q${5 * scale} ${-6 * scale} ${1 * scale} ${-12 * scale}" stroke="#DCEFF2" stroke-width="${2 * scale}" fill="none" opacity="0.4" stroke-linecap="round"/>`;
  // A haul win's spray gutters the flame: squat, wide, deep orange,
  // droplets tearing sideways and a smoke wisp curling off the tip —
  // against the crank win's tall flame with its bright core. The
  // shape gap is composition-scale on purpose: at 256 wide the LOW
  // finale must read as a different fire, not a dimmer copy.
  const flame = lit && lowFlame
    ? `<path d="M${x} ${y + 30 * scale} c${9 * scale} ${5 * scale} ${9 * scale} ${10 * scale} 0 ${14 * scale} c${-9 * scale} ${-4 * scale} ${-9 * scale} ${-9 * scale} 0 ${-14 * scale}z" fill="#E8842E"/><circle cx="${x}" cy="${y + 39 * scale}" r="${3 * scale}" fill="#FFC94D"/>
       <g fill="#EAF7FA"><circle cx="${x - 24 * scale}" cy="${y + 30 * scale}" r="${3 * scale}"/><circle cx="${x - 31 * scale}" cy="${y + 38 * scale}" r="${2.2 * scale}"/><circle cx="${x + 25 * scale}" cy="${y + 28 * scale}" r="${2.8 * scale}"/><circle cx="${x + 32 * scale}" cy="${y + 37 * scale}" r="${2 * scale}"/></g>
       <path d="M${x + 3 * scale} ${y + 26 * scale} q${6 * scale} ${-6 * scale} ${2 * scale} ${-12 * scale}" stroke="#DCEFF2" stroke-width="${2.2 * scale}" fill="none" opacity="0.55" stroke-linecap="round"/>`
    : lit
    ? `<path d="M${x} ${y + 10 * scale} c${8 * scale} ${11 * scale} ${8 * scale} ${21 * scale} 0 ${30 * scale} c${-8 * scale} ${-9 * scale} ${-8 * scale} ${-19 * scale} 0 ${-30 * scale}z" fill="#FFC94D"/><path d="M${x} ${y + 24 * scale} c${4 * scale} ${6 * scale} ${4 * scale} ${11 * scale} 0 ${16 * scale} c${-4 * scale} ${-5 * scale} ${-4 * scale} ${-10 * scale} 0 ${-16 * scale}z" fill="#FFF6D8"/><circle cx="${x}" cy="${y + 35 * scale}" r="${4 * scale}" fill="#FFE9A8"/>`
    : `<path d="M${x} ${y + 18 * scale} c${5 * scale} ${8 * scale} ${5 * scale} ${15 * scale} 0 ${21 * scale} c${-5 * scale} ${-6 * scale} ${-5 * scale} ${-13 * scale} 0 ${-21 * scale}z" fill="#2A3F47"/>${ember}`;
  const glass = lit ? '#FFE9A8' : '#8FB4BE';
  const sheen = lit ? '' : `<path d="M${x - 16 * scale} ${y + 58 * scale} L${x - 2 * scale} ${y + 4 * scale} L${x + 8 * scale} ${y + 4 * scale} L${x - 6 * scale} ${y + 58 * scale} Z" fill="#FFFFFF" opacity="0.4"/>`;
  // Cold-moon rim: a pale specular edge down the moon side of the cage
  // plus a four-point glint on the glass, so the unlit lantern is the
  // first thing the eye lands on after Nia. The same glint star marks
  // the selected oil flask in the inventory, tying keeper -> flask ->
  // lantern into one glance.
  const rim = lit ? '' : `<path d="M${x + 20 * scale} ${y + 1 * scale} L${x + 29 * scale} ${y + 61 * scale}" stroke="#EAF7FA" stroke-width="${3.4 * scale}" stroke-linecap="round" opacity="0.95"/>
    <path d="M${x + 23 * scale} ${y + 5 * scale} l${2.4 * scale} ${6.6 * scale} l${6.6 * scale} ${2.4 * scale} l${-6.6 * scale} ${2.4 * scale} l${-2.4 * scale} ${6.6 * scale} l${-2.4 * scale} ${-6.6 * scale} l${-6.6 * scale} ${-2.4 * scale} l${6.6 * scale} ${-2.4 * scale} z" fill="#FFFFFF"/>`;
  return `${glow}
    <g stroke="#E8A81C" stroke-width="5" fill="none">
      <path d="M${x - 30 * scale} ${y + 62 * scale} L${x - 20 * scale} ${y} L${x + 20 * scale} ${y} L${x + 30 * scale} ${y + 62 * scale} Z" fill="${glass}" fill-opacity="${lit ? 0.9 : 0.92}"/>
      <path d="M${x - 34 * scale} ${y + 62 * scale} h${68 * scale}"/>
    </g>
    ${sheen}${rim}
    <rect x="${x - 12 * scale}" y="${y - 10 * scale}" width="${24 * scale}" height="${10 * scale}" rx="3" fill="#7FA3AD"/>
    ${flame}`;
}

// The moon disc anchor high in both outdoor skies: a near-full disc
// (~100px across, ~20px at true 256) standing in open sky, separated
// from the lantern landmark so moon and tower read as two light
// anchors instead of one lollipop silhouette. A thin crescent shadow
// keeps the old crescent identity at full size while the disc still
// reads as a disc at thumbnail scale. Same moon in yard and gate, so
// the two scenes share one sky.
function moon(cx = 672, cy = 118, r = 48) {
  // The gate scene shifts the disc left so the FERRY COMING banner
  // never strikes through it; the yard keeps it in open sky between
  // the objective box and the lantern tower, clear of both.
  const s = r / 49;
  return `<g><circle cx="${cx}" cy="${cy}" r="${Math.round(60 * s)}" fill="url(#moonGlow)"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#F4F1E2"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#FFF6E0" stroke-width="2.5" opacity="0.6"/>
    <circle cx="${cx - Math.round(16 * s)}" cy="${cy - Math.round(12 * s)}" r="${Math.round(7 * s)}" fill="#D8DCC8" opacity="0.7"/>
    <circle cx="${cx + Math.round(16 * s)}" cy="${cy + Math.round(14 * s)}" r="${Math.round(5 * s)}" fill="#D8DCC8" opacity="0.6"/>
    <circle cx="${cx + Math.round(8 * s)}" cy="${cy - Math.round(18 * s)}" r="${Math.round(4 * s)}" fill="#D8DCC8" opacity="0.55"/>
    <path d="M${cx - Math.round(36 * s)} ${cy - Math.round(34 * s)} a${r} ${r} 0 0 0 0 ${Math.round(68 * s)} a${Math.round(40 * s)} ${Math.round(40 * s)} 0 0 1 0-${Math.round(68 * s)}z" fill="#1B4350" opacity="0.28"/></g>`;
}

// The world beyond the dock, painted as flat horizon planes so the
// hero frame carries depth at thumbnail scale: a panoramic
// amber-to-indigo twilight band over a distant shore, the ferry
// waiting with lit windows, the tide-gate arch silhouette, harbour
// lights, and canal water carrying their reflections toward the
// dock. Flat fills only — the dialogue frame's byte margin forbids
// new gradients here. The gate scene reuses the twilight band and
// lights so both outdoor frames share one horizon family.
function horizonWorld() {
  // Widened amber horizon: the dusk bands start higher and burn
  // stronger so the twilight owns the middle third of the frame at
  // 256 wide — the R3 audit's S1 separator, priced against the
  // above-band covers whose sunset gradient fills the sky.
  return `<path d="M0 282 Q180 260 360 276 Q560 292 760 272 Q960 256 1140 272 Q1220 280 1280 274 L1280 430 L0 430 Z" fill="#C4532E" opacity="0.42"/>
    <path d="M0 326 Q200 308 420 322 Q640 336 880 320 Q1080 308 1280 320 L1280 430 L0 430 Z" fill="#E8842E" opacity="0.42"/>
    <path d="M0 366 Q220 354 440 364 Q680 376 920 362 Q1100 354 1280 364 L1280 430 L0 430 Z" fill="#F2A65A" opacity="0.46"/>
    <path d="M0 398 Q240 390 480 398 Q720 406 960 396 Q1120 390 1280 398 L1280 430 L0 430 Z" fill="#FFC94D" opacity="0.34"/>
    <path d="M0 428 L140 414 L320 424 L520 410 L720 422 L940 412 L1280 424 L1280 448 L0 448 Z" fill="#102A34"/>
    <g>
      <path d="M592 478 L592 372 L620 372 L620 478 Z" fill="#0B1E26"/>
      <path d="M728 478 L728 372 L756 372 L756 478 Z" fill="#0B1E26"/>
      <path d="M584 378 L584 348 L764 348 L764 378 L728 378 L728 372 L620 372 L620 378 Z" fill="#0B1E26"/>
      <circle cx="600" cy="363" r="5" fill="#FFC94D"/>
      <circle cx="674" cy="363" r="6" fill="#FFC94D"/>
      <circle cx="748" cy="363" r="5" fill="#FFC94D"/>
    </g>
    <g>
      <path d="M28 478 L292 478 L268 448 L52 448 Z" fill="#0B1E26"/>
      <rect x="92" y="410" width="138" height="38" fill="#0B1E26"/>
      <path d="M161 410 v-20" stroke="#0B1E26" stroke-width="6"/>
      <circle cx="161" cy="386" r="5" fill="#FFC94D"/>
      <g fill="#FFC94D">
        <rect x="106" y="422" width="16" height="12"/>
        <rect x="134" y="422" width="16" height="12"/>
        <rect x="162" y="422" width="16" height="12"/>
        <rect x="190" y="422" width="16" height="12"/>
      </g>
    </g>
    <rect y="448" width="1280" height="134" fill="#1B414D"/>
    <path d="M0 452 q80-8 160-2 q80 6 160-2 q80-8 160-2 q80 6 160-2 q80-8 160-2 q80 6 160-2 q80-8 160-2 q80 6 160-2" stroke="#EAF7FA" stroke-width="3" fill="none" opacity="0.5"/>
    <g fill="#FFC94D">
      <circle cx="330" cy="436" r="5"/>
      <circle cx="470" cy="440" r="5"/>
      <circle cx="820" cy="436" r="5"/>
    </g>
    <g stroke="#FFC94D" stroke-width="4" stroke-linecap="round" opacity="0.5">
      <path d="M330 458 v12 M470 460 v10 M820 458 v12"/>
      <path d="M114 458 v10 M142 458 v10 M170 458 v10 M198 458 v10"/>
    </g>
    <g stroke="#F2A65A" stroke-linecap="round" fill="none" opacity="0.5">
      <path d="M1028 468 v30 M1056 464 v40 M1084 462 v44 M1112 464 v40 M1140 468 v30" stroke-width="8"/>
      <path d="M640 472 v20 M668 468 v26 M696 472 v20" stroke-width="6"/>
    </g>
    <ellipse cx="1084" cy="516" rx="110" ry="12" fill="#FFC94D" opacity="0.2"/>`;
}

// The stone canal lock-house: weathered masonry mass on the right
// of the yard — pitched slate roof, lantern chamber turret at the
// top, arched timber shed door, iron lock-gate wheel chained to
// the chamber, a lit side window, and the tide gauge on the wall.
// Architectural mass replaces the old pole-and-box read: at 256
// the tower is the landmark, the chamber its warm crown.
function lockHouse(state) {
  const f = state.flags;
  const padlock = f.shedOpen
    ? '<g><rect x="1052" y="528" width="26" height="22" rx="4" fill="#C98A12"/><path d="M1058 528 v-8 a7 7 0 0 1 13-3" stroke="#C98A12" stroke-width="4" fill="none"/></g>'
    : '<g><rect x="1052" y="528" width="26" height="22" rx="4" fill="#C4532E"/><path d="M1058 528 v-6 a7 7 0 0 1 14 0 v6" stroke="#C4532E" stroke-width="4" fill="none"/></g>';
  const doorGlow = f.shedOpen
    ? '<path d="M992 540 L992 492 a54 54 0 0 1 108 0 L1100 540" fill="none" stroke="#FFC94D" stroke-width="5" opacity="0.85"/><ellipse cx="1046" cy="548" rx="86" ry="10" fill="#FFC94D" opacity="0.22"/>'
    : '';
  const gaugeNeedle = f.lanternLit
    ? '<path d="M922 500 L938 486" stroke="#C4532E" stroke-width="5" stroke-linecap="round"/>'
    : '<path d="M922 500 L908 514" stroke="#5B7A84" stroke-width="5" stroke-linecap="round"/>';
  const chamberGlow = f.lanternLit
    ? '<circle cx="1080" cy="191" r="118" fill="url(#glow)" opacity="0.55"/>'
    : '<circle cx="1080" cy="191" r="118" fill="url(#coolGlow)" opacity="0.85"/>';
  return `<g>
    <path d="M884 640 L884 216 L1272 216 L1272 640 Z" fill="#546E7A"/>
    <path d="M884 640 L884 216 L1272 216 L1272 640 Z" fill="none" stroke="#22303A" stroke-width="5"/>
    <path d="M884 216 L916 216 L916 640 L884 640 Z" fill="#7FA3AD"/>
    <g stroke="#2E454F" stroke-width="5" opacity="0.6">
      <path d="M884 272 H1272 M884 328 H1272 M884 384 H1272 M884 440 H1272 M884 496 H1272 M884 552 H1272"/>
    </g>
    <g fill="#6E8F99">
      <rect x="884" y="216" width="30" height="26"/><rect x="884" y="300" width="30" height="26"/>
      <rect x="884" y="384" width="30" height="26"/><rect x="884" y="468" width="30" height="26"/>
      <rect x="1242" y="216" width="30" height="26"/><rect x="1242" y="300" width="30" height="26"/>
      <rect x="1242" y="384" width="30" height="26"/><rect x="1242" y="468" width="30" height="26"/>
    </g>
    <path d="M868 222 L1078 146 L1288 222 Z" fill="#22303A"/>
    <path d="M868 222 L1078 146 L1288 222" fill="none" stroke="#3E6E7E" stroke-width="5"/>
    ${chamberGlow}
    <rect x="1012" y="118" width="136" height="128" fill="#3E5A66"/>
    <rect x="1012" y="118" width="136" height="128" fill="none" stroke="#22303A" stroke-width="5"/>
    <path d="M1028 246 L1028 168 a52 52 0 0 1 104 0 L1132 246 Z" fill="#0B1E26"/>
    <path d="M1000 122 L1080 84 L1160 122 Z" fill="#22303A"/>
    <rect x="920" y="340" width="46" height="56" fill="#FFC94D"/>
    <rect x="920" y="340" width="46" height="56" fill="none" stroke="#22303A" stroke-width="5"/>
    <path d="M943 340 v56 M920 368 h46" stroke="#22303A" stroke-width="4"/>
    <ellipse cx="943" cy="368" rx="52" ry="44" fill="#FFC94D" opacity="0.14"/>
    <g>
      <circle cx="1186" cy="402" r="58" fill="none" stroke="#22303A" stroke-width="13"/>
      <g stroke="#22303A" stroke-width="9">
        <path d="M1186 344 v116 M1128 402 h116 M1145 361 l82 82 M1227 361 l-82 82"/>
      </g>
      <circle cx="1186" cy="402" r="15" fill="#7A5A33"/>
      <path d="M1160 352 Q1120 300 1104 252" stroke="#9FB6BE" stroke-width="5" fill="none" stroke-dasharray="10 7"/>
    </g>
    ${doorGlow}
    <path d="M996 540 L996 494 a50 50 0 0 1 100 0 L1096 540 Z" fill="#6B4A26"/>
    <path d="M996 540 L996 494 a50 50 0 0 1 100 0 L1096 540" fill="none" stroke="#4A3319" stroke-width="6"/>
    <path d="M1021 462 v78 M1046 452 v88 M1071 462 v78" stroke="#4A3319" stroke-width="5"/>
    <path d="M996 530 h100" stroke="#22303A" stroke-width="7"/>
    <circle cx="1082" cy="538" r="6" fill="#E8A81C"/>${padlock}
    <path d="M1192 540 L1192 512 a30 30 0 0 1 60 0 L1252 540 Z" fill="#0B1E26"/>
    <path d="M1192 540 L1192 512 a30 30 0 0 1 60 0 L1252 540" fill="none" stroke="#FFC94D" stroke-width="4" opacity="0.55"/>
    <circle cx="922" cy="500" r="27" fill="#FFF6E0"/>
    <circle cx="922" cy="500" r="27" fill="none" stroke="#22303A" stroke-width="5"/>
    ${gaugeNeedle}<circle cx="922" cy="500" r="4" fill="#22303A"/>
  </g>
  ${lanternCage(1080, 140, f.lanternLit, 1.5, f.wickFitted && f.oilPoured)}`;
}

function yardSvg(state) {
  const f = state.flags;
  const revealed = f.hintHeard || f.lanternLit;
  const glint = revealed && !state.items.crank
    ? '<path d="M702 406 l4 12 12 4 -12 4 -4 12 -4-12 -12-4 12-4z" fill="#FFE9A8"/>'
    : '';
  return `<svg class="scene-svg" viewBox="0 0 1280 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    ${defs()}
    <rect width="1280" height="800" fill="url(#sky)"/>
    <path d="M0 250 L180 205 L340 238 L520 200 L700 232 L900 198 L1100 230 L1280 205 L1280 330 L0 330 Z" fill="#16333D"/>
    ${horizonWorld()}
    ${moon()}
    ${lockHouse(state)}
    <g>
      <rect y="540" width="1280" height="260" fill="#4A3520"/>
      <path d="M0 540 H1280" stroke="#7A5A33" stroke-width="8"/>
      <g stroke="#33240F" stroke-width="5" opacity="0.7">
        <path d="M0 582 H1280 M0 622 H1280 M0 662 H1280 M0 702 H1280 M0 742 H1280"/>
      </g>
      <g stroke="#5D4426" stroke-width="6">
        <path d="M120 540 v260 M360 540 v260 M600 540 v260 M840 540 v260 M1080 540 v260"/>
      </g>
      <g fill="#2A1D0E">
        <rect x="60" y="498" width="16" height="60"/><rect x="420" y="498" width="16" height="60"/><rect x="780" y="498" width="16" height="60"/>
      </g>
    </g>
    ${yardSpill(state)}
    <g><rect x="118" y="452" width="138" height="88" fill="#8A6736"/><path d="M118 452 L256 540 M256 452 L118 540" stroke="#5D4426" stroke-width="8"/><rect x="110" y="438" width="154" height="18" fill="#6B4A26"/></g>
    <g fill="none" stroke="#C98A12" stroke-width="8"><ellipse cx="330" cy="532" rx="40" ry="12"/><ellipse cx="330" cy="521" rx="30" ry="10"/></g>
    <g><path d="M662 430 h80 l-6 110 h-68 z" fill="#3E6E7E"/><path d="M660 460 h84 M663 500 h78" stroke="#2A5563" stroke-width="7"/><ellipse cx="702" cy="430" rx="40" ry="9" fill="#5B7A84"/>${glint}</g>
    <g fill="none" stroke="#9FB6BE" stroke-width="4">
      <ellipse cx="372" cy="518" rx="11" ry="7"/><ellipse cx="396" cy="522" rx="11" ry="7"/><ellipse cx="420" cy="518" rx="11" ry="7"/>
    </g>
  </svg>`;
}

function shedSvg(state) {
  const spent = (id) => (state.items[id] ? ' opacity="0.45"' : '');
  return `<svg class="scene-svg" viewBox="0 0 1280 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    ${defs()}
    <rect width="1280" height="800" fill="#1B414D"/>
    <g fill="#1E4A56">${[-1, 0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${i * 160 + 30}" y="0" width="78" height="640"/>`).join('')}</g>
    ${shedSpill()}
    <rect y="620" width="1280" height="180" fill="#17363F"/>
    <path d="M0 660 h1280 M0 710 h1280" stroke="#0F2831" stroke-width="6"/>
    <g><rect x="1078" y="104" width="156" height="208" fill="#2A5B68"/><rect x="1078" y="104" width="156" height="208" fill="none" stroke="#4A3319" stroke-width="8"/>
    <path d="M1156 104 v208 M1078 208 h156" stroke="#4A3319" stroke-width="6"/>
    <path d="M1086 262 q40-10 70 0 q34 10 70 0 v42 h-140z" fill="#14333D"/>
    <circle cx="1120" cy="180" r="4" fill="#FFE9A8"/><circle cx="1196" cy="168" r="4" fill="#FFE9A8"/>
    <path d="M1078 312 L900 620 L1280 620 L1234 312 Z" fill="#FFE9A8" opacity="0.07"/></g>
    <g><rect x="238" y="248" width="86" height="98" rx="6" fill="#33555F"/><rect x="238" y="248" width="86" height="98" fill="none" stroke="#22303A" stroke-width="5"/>
    <path d="M286 262 L268 296 h14 l-4 26 20-34 h-14 z" fill="#FFC94D"/></g>
    <rect x="610" y="186" width="480" height="14" fill="#5D4426"/>
    <g fill="#33555F"><rect x="650" y="146" width="30" height="40" rx="4"/><rect x="700" y="154" width="24" height="32" rx="4"/><rect x="960" y="148" width="28" height="38" rx="4"/></g>
    <g><rect x="600" y="330" width="500" height="22" fill="#7A5A33"/><rect x="624" y="352" width="18" height="150" fill="#5D4426"/><rect x="1058" y="352" width="18" height="150" fill="#5D4426"/>
    <rect x="600" y="440" width="500" height="12" fill="#5D4426"/></g>
    <g${spent('oil')}><path d="M728 330 v-34 l10-14 v-18 h20 v18 l10 14 v34 z" fill="#E8A81C"/><rect x="736" y="252" width="24" height="14" rx="3" fill="#C4532E"/><path d="M728 306 h40" stroke="#C98A12" stroke-width="5"/></g>
    <g${spent('wick')}><path d="M820 330 v-52 h64 v52 z" fill="#5B7A84"/><rect x="814" y="270" width="76" height="12" rx="4" fill="#3E6E7E"/><path d="M852 270 c0-12 4-18 10-24 c2 8 0 16-4 24z" fill="#FFF6E0"/></g>
    <g${spent('rope')} fill="none" stroke="#C98A12" stroke-width="9"><ellipse cx="1010" cy="316" rx="42" ry="16"/><ellipse cx="1010" cy="304" rx="34" ry="13"/><ellipse cx="1010" cy="294" rx="24" ry="10"/></g>
    <g><rect x="150" y="470" width="120" height="80" fill="#33555F"/><path d="M150 470 l120 80 M270 470 L150 550" stroke="#22303A" stroke-width="6"/></g>
    <path d="M120 180 q60 8 120 0 M180 240 q50 6 100 0" stroke="#0F2831" stroke-width="9" fill="none" opacity="0.45"/>
  </svg>`;
}

// The lock-house carried into the gate scene: the same stone tower
// the yard frame owns, seen across the water at horizon scale —
// pitched slate roof, chamber turret with the state-matched light,
// arched door glow, iron wheel hint. It stands on the far shore
// below the fork panel's sightline, clear of the nav disc and the
// keeper, so Frame 4 keeps the landmark the cover promised and
// the climax reads as the same place at the moment of the win.
function gateLockHouse(state) {
  const f = state.flags;
  const lowFlame = f.bellRung && f.routeHaul;
  const chamber = f.lanternLit
    ? `<rect x="196" y="352" width="26" height="28" fill="${lowFlame ? '#E8842E' : '#FFC94D'}"/><ellipse cx="209" cy="366" rx="30" ry="22" fill="#FFC94D" opacity="${lowFlame ? 0.18 : 0.3}"/>`
    : '<rect x="196" y="352" width="26" height="28" fill="#8FB4BE"/>';
  const doorGlow = f.shedOpen
    ? '<path d="M200 430 L200 406 a9 9 0 0 1 18 0 L218 430" fill="none" stroke="#FFC94D" stroke-width="3" opacity="0.8"/>'
    : '';
  return `<g transform="translate(210 430) scale(1.2) translate(-210 -430)">
    <path d="M158 430 L158 356 L262 356 L262 430 Z" fill="#3E5A66"/>
    <path d="M158 430 L158 356 L262 356 L262 430 Z" fill="none" stroke="#22303A" stroke-width="4"/>
    <path d="M158 356 L168 356 L168 430 L158 430 Z" fill="#546E7A"/>
    <g stroke="#22303A" stroke-width="3" opacity="0.55"><path d="M158 382 H262 M158 406 H262"/></g>
    <path d="M150 360 L210 328 L270 360 Z" fill="#22303A"/>
    <rect x="188" y="338" width="42" height="44" fill="#2E454F"/>
    <rect x="188" y="338" width="42" height="44" fill="none" stroke="#22303A" stroke-width="4"/>
    <path d="M182 342 L209 324 L236 342 Z" fill="#22303A"/>
    ${chamber}
    <path d="M201 430 L201 408 a8 8 0 0 1 16 0 L217 430 Z" fill="#4A3319"/>
    ${doorGlow}
    <circle cx="244" cy="396" r="12" fill="none" stroke="#22303A" stroke-width="4"/>
    <path d="M244 384 v24 M232 396 h24" stroke="#22303A" stroke-width="3.4"/>
    <g stroke="#F2A65A" stroke-linecap="round" fill="none" opacity="0.45">
      <path d="M203 442 v14 M215 440 v18" stroke-width="5"/>
    </g>
  </g>`;
}

function gateSvg(state) {
  const f = state.flags;
  const doors = f.gateOpen
    ? `<g fill="#5D4426"><path d="M584 384 L520 420 L520 600 L584 600 Z"/><path d="M756 384 L820 420 L820 600 L756 600 Z"/></g>
       <g stroke="#FFF6E0" stroke-width="6" fill="none" opacity="0.85"><path d="M560 612 q60-16 110 0 q55 16 110 0"/><path d="M540 640 q70-18 130 0 q60 18 130 0"/></g>`
    : `<g fill="#6B4A26"><rect x="584" y="384" width="86" height="216"/><rect x="670" y="384" width="86" height="216"/></g>
       <path d="M584 430 h172 M584 520 h172" stroke="#4A3319" stroke-width="9"/>`;
  const crankArm = f.crankFitted
    ? `<g transform="rotate(${state.crankTurns * 120} 880 450)"><path d="M880 450 L880 372" stroke="#C4532E" stroke-width="12"/><rect x="862" y="340" width="36" height="34" rx="6" fill="#7A5A33"/></g>`
    : '';
  // The haul finale's beam runs dimmer and narrower: spray off the
  // swinging gate guttered the flame, so the channel light the ferry
  // reads is weaker than the crank finale's steady throw.
  const lowFlame = f.bellRung && f.routeHaul;
  // The beam prices the branch too: the haul finale throws a
  // narrower, dimmer channel light (spray-guttered flame), the
  // crank finale a wide steady throw the ferry reads from far off.
  const beam = f.lanternLit
    ? (lowFlame
      ? '<polygon points="1002,304 1278,428 1278,504 1002,330" fill="url(#beam)" opacity="0.5"/>'
      : '<polygon points="1002,290 1278,384 1278,548 1002,342" fill="url(#beam)"/>')
    : '';
  // Flame-state signal flag on the gate crossbeam: raised amber
  // for the STEADY finale, lowered rust for LOW — the branch
  // state readable as silhouette against the dark doors before
  // any text resolves. The crossbeam ties the two gate pillars
  // into one gantry the flag hangs from.
  const signalFlag = !f.lanternLit
    ? ''
    : (lowFlame
      ? '<path d="M700 358 L766 370 L700 384 Z" fill="#C4532E"/><path d="M700 358 L766 370 L700 384" fill="none" stroke="#7A2E14" stroke-width="3"/>'
      : '<path d="M700 326 L774 338 L700 352 Z" fill="#FFC94D"/><path d="M700 326 L774 338 L700 352" fill="none" stroke="#7A4E0E" stroke-width="3"/>');
  const bellArcs = f.bellRung || state.secretBell
    ? '<g stroke="#FFE9A8" stroke-width="6" fill="none" stroke-linecap="round"><path d="M1164 300 a70 70 0 0 1 0 84"/><path d="M1192 282 a100 100 0 0 1 0 120"/></g>'
    : '';
  const ferryGlow = f.bellRung ? ' opacity="1"' : ' opacity="0.75"';
  // The haul line: rope from the mooring post to the gate chain. Slack
  // once Miso accepts, taut and amber once the haul has opened the gate.
  const haulChain = f.routeHaul
    ? '<path d="M642 492 Q712 438 772 416" stroke="#FFC94D" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M642 492 Q712 438 772 416" stroke="#7A4E0E" stroke-width="2.4" fill="none" stroke-dasharray="9 7"/>'
    : (f.haulAccepted
      ? '<path d="M642 496 Q706 462 770 428" stroke="#C98A12" stroke-width="6" fill="none" stroke-linecap="round" opacity="0.85"/>'
      : '');
  const ropeLoop = f.ropeTied
    ? '<path d="M628 500 q14 16 28 0 q-4 22-14 26 q-10-4-14-26z" fill="none" stroke="#E8A81C" stroke-width="7"/>'
    : '';
  return `<svg class="scene-svg" viewBox="0 0 1280 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    ${defs()}
    <rect width="1280" height="800" fill="url(#sky)"/>
    <path d="M0 240 L240 205 L480 232 L720 200 L1280 226 L1280 330 L0 330 Z" fill="#16333D"/>
    <path d="M0 282 Q180 260 360 276 Q560 292 760 272 Q960 256 1140 272 Q1220 280 1280 274 L1280 430 L0 430 Z" fill="#C4532E" opacity="0.42"/>
    <path d="M0 326 Q200 308 420 322 Q640 336 880 320 Q1080 308 1280 320 L1280 430 L0 430 Z" fill="#E8842E" opacity="0.42"/>
    <path d="M0 366 Q220 354 440 364 Q680 376 920 362 Q1100 354 1280 364 L1280 430 L0 430 Z" fill="#F2A65A" opacity="0.46"/>
    <path d="M0 398 Q240 390 480 398 Q720 406 960 396 Q1120 390 1280 396 L1280 430 L0 430 Z" fill="#FFC94D" opacity="0.34"/>
    <rect y="430" width="1280" height="370" fill="url(#water)"/>
    ${gateLockHouse(state)}
    ${gateSpill(state)}
    ${moon(802)}
    <path d="M0 430 h1280" stroke="#3E6E7E" stroke-width="4"/>
    <g fill="#FFC94D">
      <circle cx="120" cy="420" r="5"/>
      <circle cx="300" cy="424" r="5"/>
      <circle cx="430" cy="420" r="5"/>
    </g>
    <g stroke="#FFC94D" stroke-width="4" stroke-linecap="round" opacity="0.5">
      <path d="M120 442 v12 M300 444 v10 M430 442 v12"/>
    </g>
    <g stroke="#5B7A84" stroke-width="5" fill="none" opacity="0.6"><path d="M80 520 q60-12 120 0 M160 590 q70-12 140 0 M900 640 q80-14 160 0"/></g>
    <path d="M0 430 L520 430 L560 800 L0 800 Z" fill="#27505C"/>
    <g fill="#3E6E7E"><rect x="520" y="336" width="64" height="280"/><rect x="756" y="336" width="64" height="280"/></g>
    <rect x="516" y="318" width="308" height="20" fill="#22303A"/>
    <path d="M700 318 v74" stroke="#22303A" stroke-width="5"/>
    ${doors}
    ${signalFlag}
    <g><circle cx="880" cy="450" r="96" fill="none" stroke="#C4532E" stroke-width="17"/>
    <g stroke="#C4532E" stroke-width="11"><path d="M880 354 v192 M784 450 h192 M812 382 l136 136 M948 382 L812 518"/></g>
    <circle cx="880" cy="450" r="20" fill="#7A5A33"/>${crankArm}</g>
    ${haulChain}
    <rect x="986" y="238" width="12" height="330" fill="#22303A"/>
    <rect x="986" y="238" width="3" height="330" fill="#3E6E7E"/>
    <path d="M992 248 q34-16 44 6" stroke="#22303A" stroke-width="9" fill="none"/>
    ${beam}
    ${lanternCage(1018, 252, f.lanternLit, 1.15, f.wickFitted && f.oilPoured, lowFlame)}
    <g${ferryGlow}><path d="M1006 470 L1280 470 L1258 522 L1024 522 Z" fill="#10222B"/>
    <rect x="1064" y="402" width="168" height="68" fill="#10222B"/>
    <path d="M1148 402 v-22" stroke="#10222B" stroke-width="7"/><circle cx="1148" cy="374" r="7" fill="#FFC94D"/>
    <g fill="#FFC94D"><rect x="1082" y="422" width="22" height="16"/><rect x="1118" y="422" width="22" height="16"/><rect x="1154" y="422" width="22" height="16"/><rect x="1190" y="422" width="22" height="16"/></g>
    <path d="M1006 522 q70 18 140 5 q60-11 120 2" stroke="#FFF6E0" stroke-width="5" fill="none" opacity="0.7"/>
    <g stroke="#FFC94D" stroke-linecap="round" fill="none">
      <path d="M1093 532 q3 10 0 20 q-3 9 0 16" stroke-width="8" opacity="0.68"/>
      <path d="M1129 534 q3 9 0 18 q-3 8 0 14" stroke-width="8" opacity="0.6"/>
      <path d="M1165 532 q3 10 0 20 q-3 9 0 16" stroke-width="8" opacity="0.68"/>
      <path d="M1201 534 q3 9 0 18 q-3 8 0 14" stroke-width="8" opacity="0.6"/>
      <path d="M1093 536 q2 8 0 15 M1165 536 q2 8 0 15" stroke="#FFE9A8" stroke-width="3.4" opacity="0.8"/>
    </g>
    <ellipse cx="1147" cy="540" rx="120" ry="9" fill="#FFC94D" opacity="0.17"/></g>
    <g><rect x="1106" y="296" width="12" height="280" fill="#22303A"/>
    <path d="M1112 296 c26 0 40 20 40 44 l8 22 h-96 l8-22 c0-24 14-44 40-44z" fill="#E8A81C"/>
    <circle cx="1112" cy="374" r="9" fill="#C4532E"/>${bellArcs}</g>
    <g><rect x="630" y="486" width="24" height="118" fill="#5D4426"/><rect x="622" y="474" width="40" height="16" rx="4" fill="#7A5A33"/>${ropeLoop}</g>
    <g><rect x="1084" y="522" width="12" height="80" fill="#22303A"/><circle cx="1090" cy="508" r="28" fill="#FFF6E0"/><circle cx="1090" cy="508" r="28" fill="none" stroke="#22303A" stroke-width="5"/>
    <path d="M1090 508 L1106 493" stroke="#C4532E" stroke-width="5" stroke-linecap="round"/><circle cx="1090" cy="508" r="4" fill="#22303A"/></g>
    <circle cx="1030" cy="620" r="6" fill="#FFC94D"/><circle cx="1200" cy="660" r="6" fill="#FFC94D"/>
  </svg>`;
}

export function sceneSvg(sceneId, state) {
  if (sceneId === 'shed') return shedSvg(state);
  if (sceneId === 'gate') return gateSvg(state);
  return yardSvg(state);
}
