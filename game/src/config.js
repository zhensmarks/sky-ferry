// Tuning constants for Sky Ferry: Dusk Run.
// Distances are metres, speeds are knots, altitudes are feet above the sea.

export const WORLD = {
  half: 3200,          // the map runs from -half to +half on both axes
  segments: 200,        // terrain grid resolution
  seaLevel: 0,
  fogNear: 900,
  fogFar: 5200,
};

export const FLIGHT = {
  stallSpeed: 55,       // knots: below this the wing stops lifting
  cruiseSpeed: 135,
  maxSpeed: 215,
  minSpeed: 42,
  throttleStep: 0.55,   // per second while the throttle key is held
  throttleIdle: 0.06,
  pitchRate: 52,        // degrees per second at cruise speed
  rollRate: 88,
  rudderRate: 26,
  gravity: 9.81,
  metresPerKnot: 0.62,  // world units travelled in one second per knot
  fuelBurnIdle: 0.0035, // kg per second at idle
  fuelBurnFull: 0.055,  // kg per second at full throttle
  climbEfficiency: 0.42,
  touchdownSinkLimit: 3.6,   // vertical m/s above this is a crash landing
  touchdownBankLimit: 16,    // degrees of bank the gear tolerates
  runwayHalfWidth: 13,
  ringRadius: 62,
};

// Dusk palette: volcanic islands under a cooling sky.
export const PALETTE = {
  skyTop: 0x1b2a55,
  skyHorizon: 0xf2a05a,
  sun: 0xffd9a0,
  seaDeep: 0x0c2338,
  seaShallow: 0x1d5b6b,
  beach: 0xc9b184,
  grass: 0x2f5138,
  rock: 0x5a4a45,
  lava: 0x8c3b22,
  snow: 0xe8e4dc,
  aircraftBody: 0xe6ebf2,
  aircraftAccent: 0xd24a2f,
  aircraftDark: 0x1f2733,
  runway: 0x2a2f36,
  runwayMark: 0xf4f0e6,
  ring: 0x54e0d0,
  ringArmed: 0xffc24a,
  stormCloud: 0x2b3340,
};

export const MISSIONS = [
  {
    id: 'dusk-delivery',
    name: 'Leg 1 — Dusk delivery',
    brief: 'Lift the mail off the coast strip, thread the harbour ring, and set down on the hill strip before dark.',
    start: 'coast',
    target: 'hill',
    ring: 'harbour',
    fuelStart: 148,
    wind: 4,
    daylight: 1,
    storm: 0,
  },
  {
    id: 'storm-crossing',
    name: 'Leg 2 — Storm crossing',
    brief: 'A squall line sits across the strait. Climb over the cells, then land on the windward island strip with the crosswind you find there.',
    start: 'hill',
    target: 'windward',
    ring: 'strait',
    fuelStart: 132,
    wind: 14,
    daylight: 0.55,
    storm: 0.75,
  },
  {
    id: 'night-landing',
    name: 'Leg 3 — Night landing',
    brief: 'One approach, one try: follow the coast lights to the night strip with what fuel is left.',
    start: 'windward',
    target: 'night',
    ring: 'coastline',
    fuelStart: 74,
    wind: 9,
    daylight: 0.1,
    storm: 0.15,
  },
];
