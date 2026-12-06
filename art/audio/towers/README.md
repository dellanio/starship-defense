# Tower sound bank (Freesound, all CC0)

Candidates chosen for the 20-tower catalog. Files are `<freesound id>_<name>_preview-hq.ogg`; author and license per file are in `CREDITS.md`.
Not wired into the game yet: towers 2-20 do not exist in code. Wire them as each tower is built, copying the chosen file to `public/sfx/`.

| # | Tower | Fire / main | Extras |
|---|---|---|---|
| 1 | Sentinela HMG | already in game (public/sfx: mg, m1919) | |
| 2 | Flak 360 | 260939 antiair flak | 587180 explosion_near (in raw/ not downloaded) |
| 3 | Disc launcher | 181679 knife throw | 683101 quick woosh (disc flight) |
| 4 | Polymer / acid | 464424 spray can hiss | 683100 bubbles bursting (acid splash) |
| 5 | Cryo emitter | 452645 ice grinding/cracking | 685253 freeze FX |
| 6 | Howitzer | already in game (howitzer.ogg, tank.ogg) | |
| 7 | Sniper railgun | 163460 sniper shot | 155790 shipboard railgun (energy tail) |
| 8 | Mortar battery | 162361 propelled grenade launch | 398255 bomb dropping whistle, 264031 distant explosion |
| 9 | Vulcan gatling | 163119 Phalanx CIWS burst | 153492 minigun long, 266101 minigun short |
| 10 | Drone | 191595 helicopter/propeller | 506313 falling bomb |
| 11 | Gunship | 232818 helicopter | 521377 rocket launch (missiles) |
| 12 | Incinerator | 260554 flame whoosh | 447941 blast + flamethrower |
| 13 | Plasma laser | 152322 heavy beam weapon | 470903 laser |
| 14 | Optical turret | 163460 sniper shot (shared) | 371178 sonar sweep beep, 210018 scope zoom |
| 15 | Tesla / EMP | 881275 tesla coil arc | 531421 zap loop, 136542 zap |
| 16 | Overclock / chemical | 220173 power up (buff) | 683100 bursting (acid cloud) |
| 17 | Ore extractor | 147019 power drill | 443334 money |
| 18 | Mine seeder | 349655 c4 beep | 349662 c4 armed |
| 19 | Radar | 539957 sonar ping | 584179 radar |
| 20 | Combat engineer | 46655 carbine single | 396354 crane build, 714257 puff (mini-turret deploy) |

Gaps: no good CC0 "disc" or "foam gun" recording exists, so 3 and 4 borrow the closest sounds. Explosions for 6, 8, 18 reuse public/sfx boom/blast.
