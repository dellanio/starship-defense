const svg = (body: string) => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  pulse: svg('<path d="M6 28h20M11 28l2-8h6l2 8"/><path d="M8 11h11l3 3v6H8z"/><path d="M19 12h11M19 17h11"/><path d="M8 20v-3H4v7"/>'),
  cryo: svg('<path d="M16 3v26M4.7 9.5l22.6 13M4.7 22.5l22.6-13"/><path d="M12 5l4 4 4-4M12 27l4-4 4 4M5 14l5-1-1-6M27 18l-5 1 1 6M9 25l1-6-5-1M23 7l-1 6 5 1"/>'),
  flak: svg('<circle cx="16" cy="16" r="3.5" fill="currentColor"/><path d="M16 3v6M16 23v6M3 16h6M23 16h6M7 7l4 4M25 25l-4-4M25 7l-4 4M7 25l4-4"/>'),
  disc: svg('<circle cx="16" cy="16" r="3" fill="currentColor"/><path d="M16 3l2.6 6.4L25 6.8l-2.6 6.4L29 16l-6.6 2.8L25 25.2l-6.4-2.6L16 29l-2.6-6.4L7 25.2l2.6-6.4L3 16l6.6-2.8L7 6.8l6.4 2.6z"/>'),
  extractor: svg('<path d="M16 3v6"/><path d="M9 28l7-19 7 19"/><path d="M11.6 21h8.8M13.7 15h4.6"/><path d="M5 28h22"/><circle cx="16" cy="6" r="1.6" fill="currentColor"/>'),
  optical: svg('<path d="M4 12h15l6 3v2l-6 3H4z"/><path d="M4 12v8"/><path d="M11 12V8h5v4"/><path d="M9 20v4h9v-4"/><circle cx="25" cy="16" r="1.4" fill="currentColor"/>'),
  // A flame nozzle on a fuel tank.
  incin: svg('<rect x="5" y="14" width="9" height="12" rx="2"/><path d="M14 18h8l3-2v6l-3-2h-8"/><path d="M27 13c2 2 2 5 0 7M29 11c3 3 3 8 0 11"/>'),
  // A gunship seen from the side: rotor, cabin, tail boom and a missile pod.
  gunship: svg('<path d="M4 7h24M16 7v4"/><path d="M7 15h13l4 3-4 3H9l-2-3z"/><path d="M24 18h5l1-3"/><path d="M10 21v4h8"/>'),
  // A spanner crossed with a carbine over a small tripod turret.
  engineer: svg('<path d="M10 28l6-6 6 6"/><rect x="12" y="17" width="8" height="5" rx="1"/><path d="M20 19h7"/><path d="M5 12l9-9M9 3a3 3 0 0 0 0 4l-2 2"/><path d="M18 4l9 9"/>'),
  // A mine on the ground with its pressure plate, and a seeder's chute above it.
  mines: svg('<path d="M4 26h24"/><ellipse cx="16" cy="22" rx="8" ry="3"/><path d="M12 19.5v-2h8v2"/><path d="M16 3v8M12 7l4 4 4-4"/>'),
  // A coil lance on a pedestal throwing a row of slugs.
  plasma: svg('<path d="M8 28h12M11 28l2-7h4l2 7"/><path d="M6 15h14l3 2v2l-3 2H6z"/><path d="M10 15v6M14 15v6"/><circle cx="26" cy="18" r="1.2" fill="currentColor"/><circle cx="30" cy="18" r="1.2" fill="currentColor"/>'),
  // A six-barrel gatling on its cradle.
  // A fighter-bomber seen from above: fuselage, swept wings, tailplane, and a bomb falling from under it.
  drone: svg('<path d="M16 4v18"/><path d="M5 15l11-4 11 4"/><path d="M11 22h10"/><circle cx="16" cy="27" r="1.8" fill="currentColor"/>'),
  // A flask on a gear: the rig that boosts its neighbours and throws acid.
  overclock: svg('<circle cx="16" cy="21" r="7"/><path d="M16 11v3M16 28v3M6 21H9M23 21h3M9 14l2 2M23 14l-2 2"/><path d="M13 3h6M14 3v6l-2 4h8l-2-4V3"/>'),
  // A radar dish on a mast with two sweep arcs.
  radar: svg('<path d="M16 28v-9"/><path d="M10 28h12"/><path d="M8 12a9 9 0 0 0 14 7z"/><path d="M15 15l5-5"/><path d="M22 5a7 7 0 0 1 5 5M21 1.5a11 11 0 0 1 9 9"/>'),
  vulcan: svg('<path d="M4 12h18M4 15h18M4 18h18"/><rect x="21" y="10" width="6" height="10" rx="1"/><path d="M23 20v5h-6l-3 3h12"/>'),
  tesla: svg('<path d="M10 28h12M13 28V13h6v15"/><path d="M13 17h6M13 21h6M13 25h6"/><circle cx="16" cy="8" r="3.4" fill="currentColor"/><path d="M4 15l5-2-3-5 5-2M28 15l-5-2 3-5-5-2"/>'),
  mortar: svg('<path d="M5 28h15"/><path d="M8 23l6-12 5 2.4-4.2 12.6z"/><path d="M10 28l2-5M17 28l-1.5-5"/><path d="M19 7c3-4 7-4 9 1" stroke-dasharray="1 3"/><circle cx="27" cy="12" r="1.8" fill="currentColor"/>'),
  polymer: svg('<path d="M12 4h8M13 4v8L6 25a2 2 0 002 3h16a2 2 0 002-3l-7-13V4"/><path d="M9 21h14"/><circle cx="16" cy="24.5" r="1.6" fill="currentColor"/>'),
  arc: svg('<path d="M3 26L12 9l7 13 6-11"/><circle cx="27" cy="8" r="3.5" fill="currentColor"/><path d="M9 28h6M17 25h5"/>'),
  nova: svg('<path d="M6 27h20M9 27l3-9M23 27l-3-9"/><path d="M10 18L19 5l7 5-8 11z"/><path d="M22 3l6 4"/><circle cx="16" cy="19" r="2.5" fill="currentColor"/>'),
  rail: svg('<path d="M3 29l7-7M7 18L22 3l3 3-15 15zM14 25L29 10l-3-3-15 15z"/><path d="M24 2l6 6"/>'),
  wall: svg('<path d="M3 11h26v16H3zM3 19h26M11 11v8M21 11v8M16 19v8M7 19v8M25 19v8"/><path d="M5 11V6h5v5M22 11V6h5v5M13 11V6h6v5"/>'),
  soldier: svg('<path d="M9 11a7 7 0 0114 0v2H9z"/><path d="M12 13v3a4 4 0 008 0v-3M6 29c1-7 5-9 10-9s9 2 10 9"/><path d="M4 23h17l7-3"/>'),
  repair: svg('<path d="M20 4a7 7 0 00-6 10L4 24l4 4 10-10a7 7 0 0010-9l-5 5-5-1-1-5 5-5z"/>'),
  core: svg('<path d="M16 2l12 7v14l-12 7-12-7V9z"/><path d="M16 9l6 7-6 7-6-7z" fill="currentColor" fill-opacity=".35"/>'),
  credit: svg('<path d="M16 3l11 13-11 13L5 16z"/><path d="M16 9v14M11 16h10"/>'),
  wave: svg('<path d="M3 11c4-6 7-6 10 0s7 6 10 0 4-3 6-2M3 22c4-6 7-6 10 0s7 6 10 0 4-3 6-2"/>'),
  strike: svg('<circle cx="16" cy="16" r="9"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9"/><circle cx="16" cy="16" r="2.5" fill="currentColor"/>'),
  camera: svg('<path d="M4 10h6l3-4h6l3 4h6v16H4z" stroke-width="2.4" fill="none"/><circle cx="16" cy="17.5" r="5" stroke-width="2.4" fill="none"/>'),
  pause: svg('<path d="M11 6v20M21 6v20" stroke-width="4"/>'),
  play: svg('<path d="M9 5l18 11L9 27z" fill="currentColor"/>'),
  sound: svg('<path d="M4 12h6l8-7v22l-8-7H4z"/><path d="M23 11c3 3 3 7 0 10M27 7c5 5 5 13 0 18"/>'),
  mute: svg('<path d="M4 12h6l8-7v22l-8-7H4z"/><path d="M22 12l8 8M30 12l-8 8"/>'),
  close: svg('<path d="M7 7l18 18M25 7L7 25"/>'),
  up: svg('<path d="M7 17l9-9 9 9M7 26l9-9 9 9"/>'),
  sell: svg('<path d="M5 12h22l-2 16H7zM11 12V8a5 5 0 0110 0v4"/><path d="M12 20h8"/>'),
  target: svg('<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="5"/><circle cx="16" cy="16" r="1" fill="currentColor"/>'),
  check: svg('<path d="M5 17l7 8L27 7" stroke-width="3.5"/>'),
  skitter: svg('<path d="M16 7l3 5-2 4 2 6-3 4-3-4 2-6-2-4zM13 13L7 8 3 14M19 13l6-5 4 6M13 20l-6 2-3 7M19 20l6 2 3 7"/>'),
  strider: svg('<path d="M16 9l5 5-3 4 2 6-4 4-4-4 2-6-3-4zM12 13C6 12 4 7 8 3M20 13c6-1 8-6 4-10M12 17l-8 1-2 7M20 17l8 1 2 7M13 23l-5 4M19 23l5 4"/>'),
  mite: svg('<path d="M10 6l3 4-3 5-3-5zM22 9l3 4-3 5-3-5zM14 19l3 4-3 5-3-5zM7 10L3 8M13 10l4-2M19 13l-4 1M25 13l4-2M11 23l-4-1M17 23l4 1"/>'),
  bulwark: svg('<path d="M16 4c7 2 10 8 9 15l-4 6H11l-4-6C6 12 9 6 16 4zM8 12h16M8 18h16M11 25l-2 4M21 25l2 4M7 15l-5 3M25 15l5 3"/>'),
  spitter: svg('<path d="M16 9l4 5-2 8h-4l-2-8zM13 15L7 11 4 16M19 15l6-4 3 5M13 20l-6 3M19 20l6 3"/><path d="M16 8V3M12 5l1 3M20 5l-1 3"/>'),
  bloater: svg('<circle cx="16" cy="17" r="7"/><circle cx="13.5" cy="16" r="1.6"/><circle cx="18.5" cy="15" r="1.6"/><circle cx="16.5" cy="20" r="1.6"/><path d="M9 14l-5-3M23 14l5-3M9 20l-5 3M23 20l5 3"/>'),
  mender: svg('<path d="M16 8l5 5v7l-5 5-5-5v-7z"/><path d="M16 13v7M12.5 16.5h7"/><path d="M11 13l-6-4M21 13l6-4M11 20l-6 4M21 20l6 4"/>'),
  howler: svg('<path d="M13 24l-2-8 5-6 5 6-2 8z"/><path d="M8 12c-2 3-2 6 0 9M24 12c2 3 2 6 0 9M4 9c-3 5-3 10 0 15M28 9c3 5 3 10 0 15"/>'),
  crate: svg('<path d="M6 12l10-5 10 5v9l-10 5-10-5zM6 12l10 5 10-5M16 17v9"/>'),
  skill: svg('<path d="M16 5l3 7 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1z"/>'),
  warden: svg('<path d="M16 8l3 5-1 8-2 6-2-6-1-8zM13 13C8 6 3 6 2 10c1 5 6 6 11 5M19 13c5-7 10-7 11-3-1 5-6 6-11 5M14 8l-3-4M18 8l3-4"/>'),
  ram: svg('<path d="M16 6c7 1 11 6 10 13l-3 7H9l-3-7C5 12 9 7 16 6zM9 13h14M11 19h10M3 9l5 3M29 9l-5 3M10 26l-2 4M22 26l2 4"/><path d="M12 6L9 1M20 6l3-5"/>'),
  // A scout's outline broken into dashes: a bug you only half see.
  stalker: svg('<path d="M8 18c0-5 4-8 8-8s8 3 8 8" stroke-dasharray="3 3"/><path d="M8 18h16" stroke-dasharray="2 3"/><path d="M10 18l-4 5M22 18l4 5M13 18l-2 6M19 18l2 6"/><circle cx="13" cy="14" r="1" fill="currentColor"/><circle cx="19" cy="14" r="1" fill="currentColor"/>'),
  burrower: svg('<path d="M4 24c4-1 6-6 12-6s8 5 12 6M10 18l2-6 4 3 4-3 2 6M7 28h18M12 28l-1 3M20 28l1 3"/>'),
  leviathan: svg('<path d="M16 9c6 3 9 9 7 15l-7 6-7-6c-2-6 1-12 7-15zM12 10L7 2l-1 8M20 10l5-8 1 8M10 15l-8-1M22 15l8-1M10 22l-7 6M22 22l7 6"/><circle cx="16" cy="19" r="3" fill="currentColor"/>'),
};
