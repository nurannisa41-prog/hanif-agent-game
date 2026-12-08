// THE SILT LANTERN — staged screenshot states.
//
// Each shot is a list of real engine actions played from the start state,
// so a screenshot can never show a world the game cannot reach: the
// journal count, tide, inventory, and dialogue in every frame are the
// ledger the engine computed, not props arranged for the camera. The
// renderer freezes the final action's feedback bundle (pop, burst, flash,
// journal badge) at its peak for the still.

export const SHOTS = {
  hero: {
    file: '1-hero.png',
    label: 'HERO',
    // Mid-game yard: key found, shed opened, oil in hand, wick still in
    // the shed. The opening goal line speaks; the oil flask is selected
    // so the cursor pill names the next verb at the dark lantern post.
    actions: ['search_crate', 'unlock_shed', 'enter_shed', 'take_oil', 'exit_shed'],
    select: 'oil',
    dialogueFrom: 'opening',
    popFrom: null,
    niaX: 470,
    niaPose: 'stand',
    rainTicks: 40,
  },
  feedback: {
    file: '2-feedback.png',
    label: 'FEEDBACK',
    // The pickup bundle frozen at its peak: wick and rope taken first
    // so the oil flask lands last — pop, burst, flash ring, glowing
    // slot, journal ticking 2/5 to 3/5, and ACTIONS climbing 5/16 to
    // 6/16 all say the same event.
    actions: ['search_crate', 'unlock_shed', 'enter_shed', 'take_wick', 'take_rope', 'take_oil'],
    select: null,
    dialogueFrom: 5,
    popFrom: 5,
    niaX: 470,
    niaPose: 'reach',
    rainTicks: 40,
  },
  dialogue: {
    file: '3-dialogue.png',
    label: 'DIALOGUE',
    // Lantern lit, rope tied early on the mooring post, Miso offering
    // the haul route as a third reply while the crank just pulled from
    // the barrel pops: the branch point and the fourth chain item share
    // one frame, so the alternate route is visible, not just claimed.
    actions: [
      'search_crate', 'unlock_shed', 'enter_shed', 'take_wick', 'take_oil',
      'take_rope', 'exit_shed', 'goto_gate', 'tie_rope', 'goto_yard',
      'fit_wick', 'pour_oil', 'light_lantern', 'talk_miso', 'search_barrel',
    ],
    select: null,
    dialogueFrom: 13,
    popFrom: 14,
    niaX: 470,
    niaPose: 'stand',
    rainTicks: 40,
  },
  climax: {
    file: '4-climax.png',
    label: 'CLIMAX',
    // The haul route cashed in: rope tied early, Miso's offer accepted,
    // one bell signal at the gate and she hauls the chain — gate open
    // with no crank at all, the secret luck note on the medal, the
    // ferry entering the lit channel under the banner at par 15.
    actions: [
      'search_crate', 'unlock_shed', 'enter_shed', 'take_wick', 'take_oil',
      'take_rope', 'exit_shed', 'goto_gate', 'tie_rope', 'goto_yard',
      'fit_wick', 'pour_oil', 'light_lantern', 'talk_miso', 'accept_haul',
      'goto_gate', 'haul_gate',
    ],
    select: null,
    dialogueFrom: 16,
    popFrom: null,
    secretBell: true,
    banner: 'FERRY COMING',
    niaX: 392,
    niaPose: 'bell',
    rainTicks: 40,
  },
  // Probe-only win states (never in shots.json, never dossier frames):
  // the state-aware replay hint must read TRY HAUL ROUTE on a crank
  // three-star win and REPLAY FOR ★★★ on a sub-three-star win. The
  // climax dossier frame covers the third state (haul three-star →
  // TRY CRANK ROUTE). tests/r3-probe.mjs stages these two.
  wincrank: {
    file: 'probe-wincrank.png',
    label: 'PROBE WIN CRANK',
    actions: [
      'search_crate', 'unlock_shed', 'enter_shed', 'take_oil', 'take_wick',
      'exit_shed', 'fit_wick', 'pour_oil', 'light_lantern', 'search_barrel',
      'goto_gate', 'fit_crank', 'crank_wheel', 'crank_wheel', 'crank_wheel',
      'ring_bell',
    ],
    select: null,
    dialogueFrom: 15,
    popFrom: null,
    banner: 'FERRY COMING',
    niaX: 392,
    niaPose: 'bell',
    rainTicks: 40,
  },
  win2star: {
    file: 'probe-win2star.png',
    label: 'PROBE WIN 2STAR',
    actions: [
      'search_crate', 'unlock_shed', 'enter_shed', 'take_oil', 'take_wick',
      'take_rope', 'exit_shed', 'fit_wick', 'pour_oil', 'light_lantern',
      'search_barrel', 'goto_gate', 'fit_crank', 'crank_wheel', 'crank_wheel',
      'crank_wheel', 'tie_rope', 'ring_bell',
    ],
    select: null,
    dialogueFrom: 17,
    popFrom: null,
    banner: 'FERRY COMING',
    niaX: 392,
    niaPose: 'bell',
    rainTicks: 40,
  },
};

export const SHOT_ORDER = ['hero', 'feedback', 'dialogue', 'climax'];
