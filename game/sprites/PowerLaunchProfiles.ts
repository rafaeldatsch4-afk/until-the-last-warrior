/** Launch cels are art only. The final open-hand cel (launch-5) owns emission. */
type CastTiming = readonly [number, number, number, number, number];
type Point = readonly [number, number];
type CastProfile = {
  gesture: string;
  spacing: CastTiming;
  /** Reuse the fighter's already-drawn clothing/weapon poses as anatomy anchors. */
  shapes?: readonly number[];
};
export const POWER_RELEASE_FRAME = "launch-5";
export const POWER_LAUNCH_PROFILES = {
  goku: {gesture:"cup both hands behind the hip, carry together, open toward target",spacing:[55,95,175,44,31],shapes:[5,0,1,2,2,3,4,4,5]},
  vegeta: {gesture:"brace gloves at the chest, then push both palms",spacing:[25,37,76,40,31]},
  gohan: {gesture:"lift fists to the brow before driving Masenko forward",spacing:[27,32,72,34,34]},
  piccolo: {gesture:"touch two fingers to the forehead, then point",spacing:[23,36,88,34,26],shapes:[5,1,2,2,3,4,3,4,5]},
  madara: {gesture:"draw a seal toward the mouth, then lean into the flame",spacing:[25,46,70,32,26]},
  cell: {gesture:"gather between bent claws, then plant both feet for the beam",spacing:[20,39,80,38,29]},
  leonardo: {gesture:"raise paired blades, then cut down through both arcs",spacing:[25,38,56,47,25],shapes:[5,1,2,2,2,3,4,4,5]},
  frieren: {gesture:"brace the staff upright and aim its jewel",spacing:[24,34,81,39,28]},
  optimus: {gesture:"lock shoulder and level the arm cannon or truck turret",spacing:[22,38,74,35,38]},
  minipekka: {gesture:"raise the short sword over the helmet before chopping",spacing:[25,36,68,45,31],shapes:[5,1,2,2,2,3,4,4,5]},
  cyberninja: {gesture:"coil low, guard with forearm, slash out of the crouch",spacing:[17,30,54,40,30]},
  chapolim: {gesture:"cock the mallet over the shoulder then swing it down",spacing:[23,34,58,40,28],shapes:[5,1,2,2,2,3,4,4,5]},
  naruto: {gesture:"cup chakra in the near palm, drive Rasengan forward",spacing:[19,33,72,44,27]},
  batman: {gesture:"draw back the throwing arm and release from the gauntlet",spacing:[20,34,56,42,24]},
  thukuna: {gesture:"raise open fingers, cut with an economy of movement",spacing:[22,33,64,36,26]},
  gojo: {gesture:"set fingers and rotate the wrist before the technique",spacing:[20,36,67,38,25]},
  obito: {gesture:"guard with the sleeve, then open the palm toward the warp",spacing:[20,36,75,38,25]},
  itachi: {gesture:"settle into the seal and sight the target with the eyes",spacing:[22,40,85,34,25],shapes:[5,0,1,2,2,3,4,4,5]},
  luffy: {gesture:"draw the elastic arm back and plant both feet before launching the fist",spacing:[22,38,72,34,28]},
  dio: {gesture:"coil the arms and thrust forward; the Stand mirrors the swing",spacing:[25,43,72,31,34]},
  jotaro: {gesture:"draw the index finger back, then point the Stand forward",spacing:[19,39,65,31,31]},
  spiderman: {gesture:"cock the web shooter under the wrist and snap it straight",spacing:[18,26,58,38,28]},
  saitama: {gesture:"pull the red glove back and drive the punch past the cape",spacing:[27,41,76,38,25]},
  static: {gesture:"collect current between both gloves then cast a disc",spacing:[20,30,77,41,25]},
  tanjiro: {gesture:"plant both feet, draw the black katana back, and sweep through the breathing arc",spacing:[22,36,64,38,28]},
  kashimo: {gesture:"coil negative electric charge around the Nyoi staff and snap a crackling bolt straight ahead",spacing:[20,32,62,38,26]},
  ghostrider: {gesture:"whip the burning hellfire chain straight from the leather glove toward the target",spacing:[20,32,64,38,26]},
  doom: {gesture:"extend the armored gauntlet palm forward and release an emerald arcane orb through a runic sigil",spacing:[20,32,66,38,26]},
  custom_999: {gesture:"brace the chosen body, extend the hand or fitted weapon",spacing:[22,35,65,38,31]},
  custom_preview: {gesture:"brace the chosen body, extend the hand or fitted weapon",spacing:[22,35,65,38,31]},
} as const satisfies Record<string,CastProfile>;

export function powerLaunchProfile(key: string): CastProfile {
  const roster = key.replace(/_(ssj|ui)$/, "");
  return (POWER_LAUNCH_PROFILES as Record<string,CastProfile>)[roster] ?? POWER_LAUNCH_PROFILES.custom_999;
}

export type PairTrack = readonly [Point, Point, Point];
/** Logical socket positions checked against first hold, carry, and release art. */
export const POWER_HAND_TRACKS: Readonly<Record<string, PairTrack>> = {
  goku: [[79,96],[103,91],[117,86]],
  goku_ssj: [[81,101],[110,91],[114,92]],
  goku_ui: [[79,95],[109,88],[116,88]],
  cell: [[84,100],[102,89],[109,90]],
  cell_ssj: [[106,91],[108,87],[116,88]],
  chapolim: [[115,90],[112,72],[135,86]],
  cyberninja: [[91,89],[110,86],[115,80]],
  cyberninja_ssj: [[108,90],[123,87],[131,90]],
  frieren: [[105,72],[98,77],[113,78]],
  frieren_ssj: [[112,72],[110,72],[106,91]],
  gohan: [[103,80],[103,80],[117,86]],
  gohan_ssj: [[104,78],[105,77],[116,83]],
  gohan_ui: [[103,79],[108,77],[119,81]],
  gojo: [[101,83],[111,81],[111,83]],
  gojo_ssj: [[104,85],[107,81],[117,81]],
  itachi: [[104,81],[104,83],[106,81]],
  itachi_ssj: [[111,80],[126,71],[155,70]],
  luffy: [[89,80],[111,81],[126,81]],
  luffy_ssj: [[89,80],[111,81],[126,81]],
  luffy_ui: [[89,80],[111,81],[126,81]],
  dio: [[124,81],[125,81],[132,76]],
  dio_ssj: [[124,81],[125,81],[116,51]],
  jotaro: [[101,82],[104,76],[120,81]],
  jotaro_ssj: [[112,78],[118,72],[138,66]],
  leonardo: [[110,75],[110,70],[124,117]],
  minipekka: [[76,96],[103,113],[109,108]],
  minipekka_ssj: [[76,96],[103,113],[109,108]],
  madara: [[99,75],[102,77],[107,82]],
  madara_ssj: [[108,38],[111,38],[114,39]],
  naruto: [[110,88],[113,87],[121,91]],
  naruto_ssj: [[104,88],[107,86],[119,89]],
  naruto_ui: [[103,87],[112,83],[122,88]],
  obito: [[101,90],[101,88],[120,85]],
  obito_ssj: [[104,89],[105,87],[121,86]],
  optimus: [[108,84],[126,80],[127,81]],
  optimus_ssj: [[116,74],[115,65],[115,65]],
  piccolo: [[97,78],[100,78],[119,81]],
  piccolo_ssj: [[101,81],[103,82],[125,79]],
  saitama: [[108,89],[113,90],[126,88]],
  static: [[104,88],[111,87],[119,90]],
  static_ssj: [[104,90],[113,88],[125,87]],
  tanjiro: [[100,82],[126,88],[134,88]],
  tanjiro_ssj: [[108,90],[128,86],[136,86]],
  kashimo: [[106,82],[128,84],[138,84]],
  kashimo_ssj: [[108,86],[122,86],[130,86]],
  ghostrider: [[108,82],[122,78],[134,78]],
  ghostrider_ssj: [[108,82],[122,78],[134,78]],
  doom: [[114,76],[126,76],[138,76]],
  doom_ssj: [[114,76],[126,76],[138,76]],
  spiderman: [[124,86],[135,76],[137,74]],
  spiderman_ssj: [[121,78],[137,72],[139,72]],
  batman: [[124,98],[130,82],[142,74]],
  batman_ssj: [[116,110],[140,80],[144,76]],
  thukuna: [[108,83],[110,80],[116,86]],
  thukuna_ssj: [[108,85],[113,84],[122,83]],
  vegeta: [[101,87],[104,85],[116,90]],
  vegeta_ssj: [[105,91],[106,83],[116,91]],
  vegeta_ui: [[106,89],[108,87],[116,89]],
};
