import { LUFFY_SIGNATURE_POSES, signatureCastKey } from "../utils/LuffySignature";
import { LUFFY_GEAR2_ANIMATION, LUFFY_GEAR2_POSES, LUFFY_GEAR2_POSE_MS } from "../utils/LuffyGear2Transform";
import type Phaser from "phaser";
import { GAIT_CELS } from "./AlternatingGait";
import { getCombatPose } from "./CombatPoses";
import { FIGHTER_AUXILIARY_CLIPS, FIGHTER_GENKI_CLIPS, FIGHTER_MOTION_CLIPS, fighterMotionClip, hasFighterMotionAtlas, motionTextureKey, powerLaunchClips } from "./FighterMotionClips";
import { plantedClips } from "./PlantedCombat";
import { kiChargeProfile } from "./KiChargeProfiles";
import { createRasterMotionAtlas } from "./RasterMotionAtlas";
import { previewMotionResolution } from "../creator/PreviewResolution";
import { GOKU_AERIAL_FALLBACK_CLIPS, GOKU_AERIAL_FORMS, GOKU_AERIAL_SHEET_CLIPS, GOKU_AERIAL_SHEET_FRAMES, GOKU_AERIAL_TEXTURES, gokuAerialCastKey } from "../utils/GokuAerialArt";
type AnimationScene = Pick<Phaser.Scene, "textures" | "anims">;

/** Shared by preload and creator saves so new fighters work before a page reload. */
export function registerFighterAnimations(
  scene: AnimationScene,
  key: string,
  preview?: { transformed: boolean; motion: boolean },
) {
  const createTimedAnimation = (
    key: string,
    texture: Phaser.Textures.Texture,
    sequence: readonly (readonly [string | number, number])[],
    repeat = 0,
    yoyo = false,
  ) => {
    const frames = sequence.flatMap(([frame, duration]) =>
      texture.has(String(frame)) ? [{ key: texture.key, frame: String(frame), duration }] : [],
    );
    if (!frames.length) return;
    if (scene.anims.exists(key)) scene.anims.remove(key);
    scene.anims.create({ key, frames, frameRate: 60, repeat, yoyo });
  };

  const createAnim = (key: string, texture: string, start: number, end: number, frameRate: number, repeat = -1) => {
    if (!scene.textures.exists(texture)) return;
    createTimedAnimation(key, scene.textures.get(texture),
      Array.from({ length: end - start + 1 }, (_, i) => [start + i, 1000 / frameRate]), repeat);
  };

  const createAllForTex = (baseKey: string, texKey: string) => {
    if (!scene.textures.exists(texKey)) return;
    const tex = scene.textures.get(texKey);
    const pose = getCombatPose(tex);
    const specialFrame = pose?.special ?? 8;

    createAnim(`${baseKey}_idle`, texKey, 0, 3, preview ? 7 : 10);
    if (preview && !preview.motion) return;
    createAnim(`${baseKey}_walk`, texKey, 4, 7, 12);
    createTimedAnimation(`${baseKey}_punch`, tex, [[0, 24], [10, 55], [8, 48], [10, 36], [0, 40]]);
    createTimedAnimation(`${baseKey}_kick`, tex, [[0, 30], [10, 57], [9, 51], [10, 36], [0, 40]]);
    createTimedAnimation(`${baseKey}_attack`, tex, [[0, 29], [8, 47], [9, 47], [10, 35], [0, 40]]);
    createAnim(`${baseKey}_special`, texKey, specialFrame, specialFrame, 12, 0);
    // Custom copies and procedural fallbacks may still have only twelve frames.
    const actionRange = (action: 'defend' | 'transform' | 'charge' | 'dash') => {
      const range = pose?.animations?.[action];
      return range && Array.from({length: range[1] - range[0] + 1}, (_, i) => range[0] + i)
        .every(frame => tex?.has(String(frame))) ? range : undefined;
    };
    const defend = actionRange('defend') ?? [10, 10];
    const transform = actionRange('transform') ?? [0, 3];
    const dash = actionRange('dash') ?? [4, 7];
    // Preserve the original artwork for missing auxiliary motions, rather
    // than allocating a second large canvas for every fighter at preload.
    createTimedAnimation(`${baseKey}_jump`, tex, [[0, 55], [4, 65], [9, 75], [9, 80]]);
    createTimedAnimation(`${baseKey}_fall`, tex, [[9, 65], [6, 65], [0, 65]]);
    createTimedAnimation(`${baseKey}_land`, tex, [[defend[0], 35], [0, 50]]);
    createTimedAnimation(`${baseKey}_hit`, tex, [[10, 35], [0, 65]]);
    createAnim(`${baseKey}_defend`, texKey, defend[0], defend[1], 10, -1);
    createAnim(`${baseKey}_transform`, texKey, transform[0], transform[1], actionRange('transform') ? 10 : 24, -1);
    createAnim(`${baseKey}_dash`, texKey, dash[0], dash[1], 20, 0);
    const modular = !!(tex as Phaser.Textures.Texture & { customWardrobeArt?: boolean }).customWardrobeArt;
    const kiTexture=scene.textures.exists(texKey+'_ki')?texKey+'_ki':texKey;
    const chargeFrame=kiTexture!==texKey?0:modular?11:0;
    const charge=kiTexture===texKey? actionRange('charge'):undefined;
    createAnim(`${baseKey}_charge`,kiTexture,charge?.[0]??chargeFrame,charge?.[1]??(kiTexture===texKey&&!modular?3:chargeFrame),10,-1);
    if (key === 'goku' || key === 'custom_999' || key === 'custom_preview') {
      const genkiTexture=scene.textures.exists(texKey+'_genki')?texKey+'_genki':texKey;
      const genkiFrame=genkiTexture!==texKey?0:tex?.has('12')?12:11;
      createAnim(`${baseKey}_genki`,genkiTexture,genkiFrame,genkiFrame,10,0);
    }

    const sharedArt = texKey === "itachi_ui" ? "itachi_ssj" : texKey;
    const motionKey = motionTextureKey(sharedArt);
    const rasterKey = motionTextureKey(texKey);
    const atlas = scene.textures.exists(motionKey) ? scene.textures.get(motionKey)
      : scene.textures.exists(rasterKey) ? scene.textures.get(rasterKey)
        : hasFighterMotionAtlas(sharedArt) ? undefined
          : createRasterMotionAtlas(scene, tex, preview ? previewMotionResolution(
            (tex as Phaser.Textures.Texture & { customArtResolution?: number }).customArtResolution,
          ) : 1);
    if (!atlas) {
      const motionOnlySuffixes = [
        "combo1", "combo2", "combo3", "genkirelease",
        "castwindup", "castrelease", "castrecovery",
        "chargestart", "chargerecovery", "guardrecovery", "roller",
      ];
      for (const suffix of motionOnlySuffixes) {
        const animKey = `${baseKey}_${suffix}`;
        if (!scene.anims.exists(animKey)) continue;
        const firstTexKey = scene.anims.get(animKey)?.frames?.[0]?.textureKey;
        if (firstTexKey && !scene.textures.exists(firstTexKey)) {
          scene.anims.remove(animKey);
        }
      }
      return;
    }

    // These cels exist only for the four dedicated guardian sheets. The
    // transformation holds its final anticipation pose until the form swaps.
    const transformation = [72, 92, 70, 120, 206].map((duration, i) => ["transform-" + i, duration] as const);
    if (transformation.every(([frame]) => atlas.has(frame))) {
      createTimedAnimation(baseKey + "_transform", atlas, transformation);
    }
    const roller = [84, 110, 140, 190, 180, 350].map((duration, i) => ["roller-" + i, duration] as const);
    if (texKey === "dio_ssj" && roller.every(([frame]) => atlas.has(frame))) {
      createTimedAnimation(baseKey + "_roller", atlas, roller);
    }
    const clips = {
      ...FIGHTER_MOTION_CLIPS,
      ...(key === "goku" || modular ? FIGHTER_GENKI_CLIPS : {}),
    };
    for (const [action, definition] of Object.entries({ ...clips, ...FIGHTER_AUXILIARY_CLIPS })) {
      if (preview && action === "idle") continue; // Use the native high-resolution wardrobe drawing.
      const clip = fighterMotionClip(texKey, action, definition);
      const authored = clip.frames.map(([frame, duration]) => ["goku-" + frame, duration] as const);
      if (authored.every(([frame]) => atlas.has(frame))) {
        createTimedAnimation(`${baseKey}_${action}`, atlas, authored, clip.repeat, clip.yoyo);
        continue;
      }
      const definitionToUse = clip.frames.every(([frame]) => atlas.has(frame))
        ? clip : action === "idle" ? clips.idle : undefined;
      if (!definitionToUse || !definitionToUse.frames.every(([frame]) => atlas.has(frame))) continue;
      createTimedAnimation(`${baseKey}_${action}`, atlas, definitionToUse.frames, definitionToUse.repeat, definitionToUse.yoyo);
    }
    const walkArt = (atlas as Phaser.Textures.Texture & { gaitTexture?: Phaser.Textures.Texture }).gaitTexture || atlas;
    const stride = Array.from({length: GAIT_CELS}, (_, i) => ["stride-"+i, 20] as const);
    if (stride.every(([name])=>walkArt.has(name))) createTimedAnimation(baseKey+"_walk", walkArt, stride, -1);
    for (const [action, clip] of Object.entries(powerLaunchClips(texKey))) {
      if (clip.frames.every(([frame]) => atlas.has(frame))) {
        createTimedAnimation(`${baseKey}_${action}`, atlas, clip.frames);
      }
    }
    if ([0, 1, 2, 3, 4, 5].every(i => atlas.has("ki-" + i))) {
      const { beat } = kiChargeProfile(texKey);
      createTimedAnimation(baseKey + "_chargestart", atlas, [["ki-0", beat[0] * .72], ["ki-1", beat[1] * .72]]);
      createTimedAnimation(baseKey + "_charge", atlas,
        [[2,beat[0]],[3,beat[1]],[4,beat[2]],[5,beat[3]],[4,beat[2]],[3,beat[1]]]
          .map(([cel, ms]) => ["ki-" + cel, ms] as const), -1);
      const releaseCels = atlas.has("ki-recovery")
        ? ["ki-5", "ki-4", "ki-3", "ki-recovery", "ki-1", "ki-0"]
        : ["ki-5", "ki-4", "ki-3", "ki-2", "ki-1", "ki-0"];
      createTimedAnimation(baseKey + "_chargerecovery", atlas,
        releaseCels.map((cel, i) => [cel, (i < 4 ? beat[i] : beat[0]) * .57] as const));
    }
    if (atlas.has("spirit-0")) {
      createTimedAnimation(baseKey + "_genki", atlas,
        [["spirit-0", 140], ["spirit-1", 250], ["spirit-2", 160]]);
      createTimedAnimation(baseKey + "_genkirelease", atlas,
        [["spirit-4", 170], ["spirit-5", 210]]);
    }
    // Only the dedicated fighter sheets carry a full, character-specific set.
    for (const [action, frames] of Object.entries(plantedClips(texKey, frame => atlas.has(frame),
      !!(tex as Phaser.Textures.Texture & { customMotionSword?: boolean }).customMotionSword))) {
      if (frames.every(([frame]) => atlas.has(frame))) {
        createTimedAnimation(`${baseKey}_${action}`, atlas, frames);
      }
    }
  };

  if (preview) {
    const active = key + (preview.transformed ? "_ssj" : "");
    createAllForTex(active, active);
    return;
  }
  createAllForTex(key, key);
  createAllForTex(`${key}_ssj`, `${key}_ssj`);
  if (key === "luffy") {
    for (const move of ["bazooka","cymbal"] as const) {
      if (!scene.textures.exists(LUFFY_SIGNATURE_POSES[move])) continue;
      const pos = scene.textures.get(LUFFY_SIGNATURE_POSES[move]);
      createTimedAnimation(signatureCastKey(move,"windup"),pos,[[0,move==="cymbal"?205:125]]);
      createTimedAnimation(signatureCastKey(move,"release"),pos,[[1,move==="cymbal"?220:160]]);
      createTimedAnimation(signatureCastKey(move,"recovery"),pos,[[2,115]]);
    }
  }
  if (key === "luffy" && scene.textures.exists(LUFFY_GEAR2_POSES)) {
    createTimedAnimation(LUFFY_GEAR2_ANIMATION, scene.textures.get(LUFFY_GEAR2_POSES),
      LUFFY_GEAR2_POSE_MS.map((ms, i) => [i, ms] as const));
  }
  if (key === "tanjiro") {
    const baseMotion = scene.textures.exists("fighter-motion:tanjiro") ? scene.textures.get("fighter-motion:tanjiro") : undefined;
    const hinoMotion = scene.textures.exists("fighter-motion:tanjiro_ssj") ? scene.textures.get("fighter-motion:tanjiro_ssj") : undefined;
    const organicIdle: readonly (readonly [string, number])[] = [
      // Ciclo 1 (~1.32s): respiração calma
      ["idle-0", 240], ["idle-1", 210], ["idle-2", 220], ["idle-3", 240], ["idle-2", 200], ["idle-1", 210],
      // Ciclo 2 (~1.42s): respiração profunda + brisa no haori
      ["idle-0", 260], ["idle-1", 210], ["idle-4", 230], ["idle-5", 260], ["idle-4", 230], ["idle-1", 230],
      // Ciclo 3 (~2.09s): variação natural de inatividade (ajuste de empunhadura da katana)
      ["idle-0", 220], ["idle-6", 240], ["idle-7", 280], ["idle-8", 340], ["idle-9", 290], ["idle-7", 240], ["idle-6", 220], ["idle-1", 220],
    ];
    if (baseMotion) {
      if (organicIdle.every(([frame]) => baseMotion.has(frame))) {
        createTimedAnimation("tanjiro_idle", baseMotion, organicIdle, -1);
      }
      createTimedAnimation("tanjiro_turn", baseMotion, [["turn-0", 65], ["turn-1", 45]]);
      createTimedAnimation("tanjiro_parry", baseMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("tanjiro_knockdown", baseMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("tanjiro_getup", baseMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("tanjiro_wheel", baseMotion, [["wheel-0", 85], ["wheel-1", 110], ["wheel-2", 125], ["wheel-3", 125], ["wheel-4", 115], ["wheel-5", 100]]);
      createTimedAnimation("tanjiro_flux", baseMotion, [["flux-0", 120], ["flux-1", 180], ["flux-2", 180], ["flux-3", 180], ["flux-4", 220], ["flux-5", 180]]);
      createTimedAnimation("tanjiro_rush", baseMotion, [["dash-0", 90], ["dash-1", 90], ["flux-1", 95], ["dash-0", 90], ["dash-1", 90], ["flux-1", 95]], -1);
      createTimedAnimation("tanjiro_brake", baseMotion, [["land-0", 55], ["idle-0", 40]]);
      createTimedAnimation("tanjiro_transform_full", baseMotion, [
        ["transform-0", 160], ["transform-1", 180], ["transform-2", 210],
        ["transform-3", 230], ["transform-4", 210], ["transform-5", 200],
      ]);
    }
    if (hinoMotion) {
      if (organicIdle.every(([frame]) => hinoMotion.has(frame))) {
        createTimedAnimation("tanjiro_ssj_idle", hinoMotion, organicIdle, -1);
      }
      createTimedAnimation("tanjiro_ssj_turn", hinoMotion, [["turn-0", 65], ["turn-1", 45]]);
      createTimedAnimation("tanjiro_ssj_parry", hinoMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("tanjiro_ssj_knockdown", hinoMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("tanjiro_ssj_getup", hinoMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("tanjiro_ssj_rush", hinoMotion, [["dash-0", 85], ["dash-1", 85], ["dash-0", 85], ["dash-1", 85]], -1);
      createTimedAnimation("tanjiro_ssj_brake", hinoMotion, [["land-0", 50], ["idle-0", 35]]);
      createTimedAnimation("tanjiro_ssj_waltz", hinoMotion, [["waltz-0", 130], ["waltz-1", 115], ["waltz-2", 140], ["waltz-3", 115], ["waltz-4", 110]]);
      createTimedAnimation("tanjiro_ssj_sundragon", hinoMotion, [["sundragon-0", 105], ["sundragon-1", 155], ["sundragon-2", 155], ["sundragon-3", 155], ["sundragon-4", 210], ["sundragon-5", 160]]);
    }
  }
  if (key === "kashimo") {
    const baseMotion = scene.textures.exists("fighter-motion:kashimo") ? scene.textures.get("fighter-motion:kashimo") : undefined;
    const amberMotion = scene.textures.exists("fighter-motion:kashimo_ssj") ? scene.textures.get("fighter-motion:kashimo_ssj") : undefined;
    const organicIdle: readonly (readonly [string, number])[] = [
      // Ciclo 1 (~1.30s): guarda calma com Bastão Nyoi / garras
      ["idle-0", 230], ["idle-1", 210], ["idle-2", 220], ["idle-3", 230], ["idle-2", 200], ["idle-1", 210],
      // Ciclo 2 (~1.42s): respiração firme + pulso elétrico
      ["idle-0", 240], ["idle-1", 210], ["idle-4", 230], ["idle-5", 260], ["idle-4", 230], ["idle-1", 220],
      // Ciclo 3 (~2.02s): variação de postura (bastão nos ombros / terceiro olho)
      ["idle-0", 210], ["idle-6", 260], ["idle-7", 300], ["idle-8", 290], ["idle-9", 240], ["idle-7", 230], ["idle-6", 210], ["idle-1", 210],
    ];
    if (baseMotion) {
      if (organicIdle.every(([frame]) => baseMotion.has(frame))) {
        createTimedAnimation("kashimo_idle", baseMotion, organicIdle, -1);
      }
      createTimedAnimation("kashimo_stepin", baseMotion, [["stepin-0", 50], ["stepin-1", 45]]);
      createTimedAnimation("kashimo_rush", baseMotion, [["rush-0", 85], ["rush-1", 80], ["rush-2", 85], ["rush-3", 85], ["rush-4", 80], ["rush-5", 85]], -1);
      createTimedAnimation("kashimo_brake", baseMotion, [["brake-0", 55], ["brake-1", 35]]);
      createTimedAnimation("kashimo_turn", baseMotion, [["turn-0", 60], ["turn-1", 40]]);
      createTimedAnimation("kashimo_parry", baseMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("kashimo_knockdown", baseMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("kashimo_getup", baseMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("kashimo_discharge", baseMotion, [["discharge-0", 110], ["discharge-1", 120], ["discharge-2", 145], ["discharge-3", 150], ["discharge-4", 100]]);
      createTimedAnimation("kashimo_nyoistorm", baseMotion, [["nyoistorm-0", 110], ["nyoistorm-1", 160], ["nyoistorm-2", 170], ["nyoistorm-3", 190], ["nyoistorm-4", 170], ["nyoistorm-5", 130]]);
      createTimedAnimation("kashimo_transform_full", baseMotion, [
        ["transform-0", 160], ["transform-1", 190], ["transform-2", 210],
        ["transform-3", 230], ["transform-4", 210], ["transform-5", 200],
      ]);
    }
    if (amberMotion) {
      if (organicIdle.every(([frame]) => amberMotion.has(frame))) {
        createTimedAnimation("kashimo_ssj_idle", amberMotion, organicIdle, -1);
      }
      createTimedAnimation("kashimo_ssj_stepin", amberMotion, [["stepin-0", 45], ["stepin-1", 40]]);
      createTimedAnimation("kashimo_ssj_rush", amberMotion, [["rush-0", 75], ["rush-1", 72], ["rush-2", 75], ["rush-3", 75], ["rush-4", 72], ["rush-5", 75]], -1);
      createTimedAnimation("kashimo_ssj_brake", amberMotion, [["brake-0", 50], ["brake-1", 35]]);
      createTimedAnimation("kashimo_ssj_turn", amberMotion, [["turn-0", 55], ["turn-1", 40]]);
      createTimedAnimation("kashimo_ssj_parry", amberMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("kashimo_ssj_knockdown", amberMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("kashimo_ssj_getup", amberMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("kashimo_ssj_emwave", amberMotion, [["emwave-0", 120], ["emwave-1", 130], ["emwave-2", 150], ["emwave-3", 130], ["emwave-4", 110]]);
      createTimedAnimation("kashimo_ssj_narukami", amberMotion, [["narukami-0", 120], ["narukami-1", 170], ["narukami-2", 155], ["narukami-3", 175], ["narukami-4", 190], ["narukami-5", 135]]);
    }
  }
  if (key === "ghostrider") {
    const baseMotion = scene.textures.exists("fighter-motion:ghostrider") ? scene.textures.get("fighter-motion:ghostrider") : undefined;
    const blueMotion = scene.textures.exists("fighter-motion:ghostrider_ssj") ? scene.textures.get("fighter-motion:ghostrider_ssj") : undefined;
    const organicIdle: readonly (readonly [string, number])[] = [
      ["idle-0", 220], ["idle-1", 200], ["idle-2", 215], ["idle-3", 230], ["idle-2", 200], ["idle-1", 210],
      ["idle-0", 240], ["idle-4", 220], ["idle-5", 250], ["idle-6", 260], ["idle-7", 240], ["idle-4", 210],
    ];
    if (baseMotion) {
      if (organicIdle.every(([frame]) => baseMotion.has(frame))) {
        createTimedAnimation("ghostrider_idle", baseMotion, organicIdle, -1);
      }
      createTimedAnimation("ghostrider_stepin", baseMotion, [["stepin-0", 50], ["stepin-1", 45]]);
      createTimedAnimation("ghostrider_rush", baseMotion, [["rush-0", 85], ["rush-1", 80], ["rush-2", 85], ["rush-3", 85], ["rush-4", 80], ["rush-5", 85]], -1);
      createTimedAnimation("ghostrider_brake", baseMotion, [["brake-0", 55], ["brake-1", 35]]);
      createTimedAnimation("ghostrider_turn", baseMotion, [["turn-0", 60], ["turn-1", 40]]);
      createTimedAnimation("ghostrider_parry", baseMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("ghostrider_knockdown", baseMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("ghostrider_getup", baseMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("ghostrider_chain", baseMotion, [["chain-0", 25], ["chain-1", 25], ["chain-2", 280], ["chain-3", 130]]);
      createTimedAnimation("ghostrider_snap", baseMotion, [["snap-0", 85], ["snap-1", 105], ["snap-2", 150], ["snap-3", 100]]);
      createTimedAnimation("ghostrider_penance", baseMotion, [["penance-0", 130], ["penance-1", 150], ["penance-2", 420], ["penance-3", 170]]);
      createTimedAnimation("ghostrider_transform_full", baseMotion, [
        ["transform-0", 170], ["transform-1", 190], ["transform-2", 210],
        ["transform-3", 230], ["transform-4", 210], ["transform-5", 200],
      ]);
    }
    if (blueMotion) {
      if (organicIdle.every(([frame]) => blueMotion.has(frame))) {
        createTimedAnimation("ghostrider_ssj_idle", blueMotion, organicIdle, -1);
      }
      createTimedAnimation("ghostrider_ssj_stepin", blueMotion, [["stepin-0", 46], ["stepin-1", 42]]);
      createTimedAnimation("ghostrider_ssj_rush", blueMotion, [["rush-0", 78], ["rush-1", 74], ["rush-2", 78], ["rush-3", 78], ["rush-4", 74], ["rush-5", 78]], -1);
      createTimedAnimation("ghostrider_ssj_brake", blueMotion, [["brake-0", 52], ["brake-1", 35]]);
      createTimedAnimation("ghostrider_ssj_turn", blueMotion, [["turn-0", 55], ["turn-1", 40]]);
      createTimedAnimation("ghostrider_ssj_parry", blueMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("ghostrider_ssj_knockdown", blueMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("ghostrider_ssj_getup", blueMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("ghostrider_ssj_chain", blueMotion, [["chain-0", 25], ["chain-1", 25], ["chain-2", 280], ["chain-3", 130]]);
      createTimedAnimation("ghostrider_ssj_snap", blueMotion, [["snap-0", 85], ["snap-1", 105], ["snap-2", 150], ["snap-3", 100]]);
      createTimedAnimation("ghostrider_ssj_penance", blueMotion, [["penance-0", 130], ["penance-1", 150], ["penance-2", 420], ["penance-3", 170]]);
    }
  }
  if (key === "doom") {
    const baseMotion = scene.textures.exists("fighter-motion:doom") ? scene.textures.get("fighter-motion:doom") : undefined;
    const godMotion = scene.textures.exists("fighter-motion:doom_ssj") ? scene.textures.get("fighter-motion:doom_ssj") : undefined;
    const regalIdle: readonly (readonly [string, number])[] = [
      ["idle-0", 240], ["idle-1", 230], ["idle-2", 250], ["idle-3", 230],
      ["idle-2", 220], ["idle-1", 230], ["idle-0", 260], ["idle-4", 240],
      ["idle-5", 260], ["idle-6", 250], ["idle-7", 240],
    ];
    if (baseMotion) {
      if (regalIdle.every(([frame]) => baseMotion.has(frame))) {
        createTimedAnimation("doom_idle", baseMotion, regalIdle, -1);
      }
      createTimedAnimation("doom_stepin", baseMotion, [["stepin-0", 52], ["stepin-1", 48]]);
      createTimedAnimation("doom_rush", baseMotion, [["rush-0", 86], ["rush-1", 82], ["rush-2", 86], ["rush-3", 86], ["rush-4", 82], ["rush-5", 86]], -1);
      createTimedAnimation("doom_brake", baseMotion, [["brake-0", 60], ["brake-1", 40]]);
      createTimedAnimation("doom_turn", baseMotion, [["turn-0", 65], ["turn-1", 45]]);
      createTimedAnimation("doom_defend", baseMotion, [["defend-0", 55], ["defend-1", 60], ["defend-2", 180]]);
      createTimedAnimation("doom_parry", baseMotion, [["parry-0", 60], ["parry-1", 120]]);
      createTimedAnimation("doom_knockdown", baseMotion, [["knockdown-0", 95], ["knockdown-1", 150], ["knockdown-2", 220]]);
      createTimedAnimation("doom_getup", baseMotion, [["getup-0", 115], ["getup-1", 95], ["getup-2", 75]]);
      createTimedAnimation("doom_victory", baseMotion, [["victory-0", 420], ["victory-1", 420]], -1);
      createTimedAnimation("doom_beam", baseMotion, [["beam-0", 100], ["beam-1", 100], ["beam-2", 380], ["beam-3", 170]]);
      createTimedAnimation("doom_domain", baseMotion, [["domain-0", 160], ["domain-1", 180], ["domain-2", 420], ["domain-3", 200]]);
      createTimedAnimation("doom_transform_full", baseMotion, [
        ["transform-0", 180], ["transform-1", 200], ["transform-2", 220],
        ["transform-3", 230], ["transform-4", 210], ["transform-5", 200],
      ]);
    }
    if (godMotion) {
      if (regalIdle.every(([frame]) => godMotion.has(frame))) {
        createTimedAnimation("doom_ssj_idle", godMotion, regalIdle, -1);
      }
      createTimedAnimation("doom_ssj_stepin", godMotion, [["stepin-0", 48], ["stepin-1", 44]]);
      createTimedAnimation("doom_ssj_rush", godMotion, [["rush-0", 80], ["rush-1", 76], ["rush-2", 80], ["rush-3", 80], ["rush-4", 76], ["rush-5", 80]], -1);
      createTimedAnimation("doom_ssj_brake", godMotion, [["brake-0", 56], ["brake-1", 38]]);
      createTimedAnimation("doom_ssj_turn", godMotion, [["turn-0", 60], ["turn-1", 42]]);
      createTimedAnimation("doom_ssj_defend", godMotion, [["defend-0", 52], ["defend-1", 58], ["defend-2", 180]]);
      createTimedAnimation("doom_ssj_parry", godMotion, [["parry-0", 58], ["parry-1", 115]]);
      createTimedAnimation("doom_ssj_knockdown", godMotion, [["knockdown-0", 92], ["knockdown-1", 145], ["knockdown-2", 220]]);
      createTimedAnimation("doom_ssj_getup", godMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 72]]);
      createTimedAnimation("doom_ssj_victory", godMotion, [["victory-0", 420], ["victory-1", 420]], -1);
      createTimedAnimation("doom_ssj_beam", godMotion, [["beam-0", 95], ["beam-1", 95], ["beam-2", 380], ["beam-3", 170]]);
      createTimedAnimation("doom_ssj_domain", godMotion, [["domain-0", 160], ["domain-1", 180], ["domain-2", 420], ["domain-3", 200]]);
    }
  }
  if (key === "spiderman") {
    const baseMotion = scene.textures.exists("fighter-motion:spiderman") ? scene.textures.get("fighter-motion:spiderman") : undefined;
    const ironMotion = scene.textures.exists("fighter-motion:spiderman_ssj") ? scene.textures.get("fighter-motion:spiderman_ssj") : undefined;
    const organicIdle: readonly (readonly [string, number])[] = [
      // Ciclo 1 (~1.25s): guarda acrobática baixa
      ["idle-0", 220], ["idle-1", 200], ["idle-2", 210], ["idle-3", 220], ["idle-2", 190], ["idle-1", 210],
      // Ciclo 2 (~1.38s): respiração ágil + preparo de pulso
      ["idle-0", 230], ["idle-1", 200], ["idle-4", 220], ["idle-5", 250], ["idle-4", 220], ["idle-1", 210],
      // Ciclo 3 (~1.92s): variação de postura alerta (sentido aranha)
      ["idle-0", 200], ["idle-6", 250], ["idle-7", 280], ["idle-8", 270], ["idle-9", 230], ["idle-7", 220], ["idle-6", 200], ["idle-1", 200],
    ];
    if (baseMotion) {
      if (organicIdle.every(([frame]) => baseMotion.has(frame))) {
        createTimedAnimation("spiderman_idle", baseMotion, organicIdle, -1);
      }
      createTimedAnimation("spiderman_stepin", baseMotion, [["stepin-0", 48], ["stepin-1", 42]]);
      createTimedAnimation("spiderman_rush", baseMotion, [["rush-0", 80], ["rush-1", 75], ["rush-2", 80], ["rush-3", 80], ["rush-4", 75], ["rush-5", 80]], -1);
      createTimedAnimation("spiderman_brake", baseMotion, [["brake-0", 52], ["brake-1", 34]]);
      createTimedAnimation("spiderman_turn", baseMotion, [["turn-0", 56], ["turn-1", 38]]);
      createTimedAnimation("spiderman_parry", baseMotion, [["parry-0", 52], ["parry-1", 105]]);
      createTimedAnimation("spiderman_knockdown", baseMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("spiderman_getup", baseMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("spiderman_webpull", baseMotion, [["webpull-0", 95], ["webpull-1", 145], ["webpull-2", 185], ["webpull-3", 140], ["webpull-4", 110]]);
      createTimedAnimation("spiderman_thwip", baseMotion, [["thwip-0", 42], ["thwip-1", 55], ["thwip-2", 115], ["thwip-3", 75], ["thwip-4", 55]]);
      createTimedAnimation("spiderman_maxspider", baseMotion, [["maxspider-0", 95], ["maxspider-1", 105], ["maxspider-2", 110], ["maxspider-3", 110], ["maxspider-4", 105], ["maxspider-5", 100]]);
      createTimedAnimation("spiderman_transform_full", baseMotion, [
        ["transform-0", 160], ["transform-1", 180], ["transform-2", 210],
        ["transform-3", 230], ["transform-4", 210], ["transform-5", 190],
      ]);
    }
    if (ironMotion) {
      if (organicIdle.every(([frame]) => ironMotion.has(frame))) {
        createTimedAnimation("spiderman_ssj_idle", ironMotion, organicIdle, -1);
      }
      createTimedAnimation("spiderman_ssj_stepin", ironMotion, [["stepin-0", 44], ["stepin-1", 40]]);
      createTimedAnimation("spiderman_ssj_rush", ironMotion, [["rush-0", 72], ["rush-1", 68], ["rush-2", 72], ["rush-3", 72], ["rush-4", 68], ["rush-5", 72]], -1);
      createTimedAnimation("spiderman_ssj_brake", ironMotion, [["brake-0", 48], ["brake-1", 32]]);
      createTimedAnimation("spiderman_ssj_turn", ironMotion, [["turn-0", 52], ["turn-1", 36]]);
      createTimedAnimation("spiderman_ssj_parry", ironMotion, [["parry-0", 52], ["parry-1", 105]]);
      createTimedAnimation("spiderman_ssj_knockdown", ironMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("spiderman_ssj_getup", ironMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("spiderman_ssj_ironweb", ironMotion, [["ironweb-0", 95], ["ironweb-1", 145], ["ironweb-2", 185], ["ironweb-3", 140], ["ironweb-4", 110]]);
      createTimedAnimation("spiderman_ssj_thwip", ironMotion, [["thwip-0", 40], ["thwip-1", 52], ["thwip-2", 110], ["thwip-3", 70], ["thwip-4", 50]]);
      createTimedAnimation("spiderman_ssj_ironmax", ironMotion, [["ironmax-0", 90], ["ironmax-1", 100], ["ironmax-2", 105], ["ironmax-3", 105], ["ironmax-4", 100], ["ironmax-5", 95]]);
    }
  }
  if (key === "batman") {
    const baseMotion = scene.textures.exists("fighter-motion:batman") ? scene.textures.get("fighter-motion:batman") : undefined;
    const armoredMotion = scene.textures.exists("fighter-motion:batman_ssj") ? scene.textures.get("fighter-motion:batman_ssj") : undefined;
    const organicIdle: readonly (readonly [string, number])[] = [
      // Ciclo 1 (~1.34s): guarda tática pesada com capa
      ["idle-0", 240], ["idle-1", 220], ["idle-2", 220], ["idle-3", 230], ["idle-2", 210], ["idle-1", 220],
      // Ciclo 2 (~1.42s): respiração firme pronta para batarangue
      ["idle-0", 240], ["idle-1", 220], ["idle-4", 240], ["idle-5", 260], ["idle-4", 230], ["idle-1", 230],
      // Ciclo 3 (~2.02s): variação de capa + punhos de choque (forma armada)
      ["idle-0", 220], ["idle-6", 260], ["idle-7", 300], ["idle-8", 290], ["idle-9", 250], ["idle-7", 240], ["idle-6", 220], ["idle-1", 220],
    ];
    if (baseMotion) {
      if (organicIdle.every(([frame]) => baseMotion.has(frame))) {
        createTimedAnimation("batman_idle", baseMotion, organicIdle, -1);
      }
      createTimedAnimation("batman_stepin", baseMotion, [["stepin-0", 52], ["stepin-1", 46]]);
      createTimedAnimation("batman_rush", baseMotion, [["rush-0", 85], ["rush-1", 80], ["rush-2", 85], ["rush-3", 85], ["rush-4", 80], ["rush-5", 85]], -1);
      createTimedAnimation("batman_brake", baseMotion, [["brake-0", 58], ["brake-1", 38]]);
      createTimedAnimation("batman_turn", baseMotion, [["turn-0", 60], ["turn-1", 42]]);
      createTimedAnimation("batman_parry", baseMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("batman_knockdown", baseMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("batman_getup", baseMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("batman_batarang", baseMotion, [["batarang-0", 55], ["batarang-1", 65], ["batarang-2", 120], ["batarang-3", 80], ["batarang-4", 60]]);
      createTimedAnimation("batman_darkknight", baseMotion, [["darkknight-0", 95], ["darkknight-1", 110], ["darkknight-2", 110], ["darkknight-3", 115], ["darkknight-4", 115], ["darkknight-5", 105]]);
      createTimedAnimation("batman_transform_full", baseMotion, [
        ["transform-0", 160], ["transform-1", 180], ["transform-2", 210],
        ["transform-3", 230], ["transform-4", 260], ["transform-5", 200],
      ]);
    }
    if (armoredMotion) {
      if (organicIdle.every(([frame]) => armoredMotion.has(frame))) {
        createTimedAnimation("batman_ssj_idle", armoredMotion, organicIdle, -1);
      }
      createTimedAnimation("batman_ssj_stepin", armoredMotion, [["stepin-0", 48], ["stepin-1", 44]]);
      createTimedAnimation("batman_ssj_rush", armoredMotion, [["rush-0", 78], ["rush-1", 74], ["rush-2", 78], ["rush-3", 78], ["rush-4", 74], ["rush-5", 78]], -1);
      createTimedAnimation("batman_ssj_brake", armoredMotion, [["brake-0", 54], ["brake-1", 36]]);
      createTimedAnimation("batman_ssj_turn", armoredMotion, [["turn-0", 56], ["turn-1", 40]]);
      createTimedAnimation("batman_ssj_parry", armoredMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("batman_ssj_knockdown", armoredMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("batman_ssj_getup", armoredMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("batman_ssj_batemp", armoredMotion, [["batemp-0", 52], ["batemp-1", 75], ["batemp-2", 120], ["batemp-3", 80], ["batemp-4", 58]]);
      createTimedAnimation("batman_ssj_batknight", armoredMotion, [["batknight-0", 95], ["batknight-1", 105], ["batknight-2", 110], ["batknight-3", 110], ["batknight-4", 120], ["batknight-5", 100]]);
    }
  }
  if (key === "chapolim") {
    const baseMotion = scene.textures.exists("fighter-motion:chapolim") ? scene.textures.get("fighter-motion:chapolim") : undefined;
    const organicIdle: readonly (readonly [string, number])[] = [
      // Ciclo 1 (~1.30s): guarda energética com o Chipote Chillón
      ["idle-0", 230], ["idle-1", 210], ["idle-2", 220], ["idle-3", 230], ["idle-2", 200], ["idle-1", 210],
      // Ciclo 2 (~1.42s): respiração pronta para arremessar a marreta
      ["idle-0", 230], ["idle-1", 210], ["idle-4", 230], ["idle-5", 260], ["idle-4", 230], ["idle-1", 220],
      // Ciclo 3 (~1.96s): variação alerta com as Anteninhas de Vinil
      ["idle-0", 210], ["idle-6", 250], ["idle-7", 290], ["idle-8", 280], ["idle-9", 240], ["idle-7", 230], ["idle-6", 210], ["idle-1", 210],
    ];
    if (baseMotion) {
      if (organicIdle.every(([frame]) => baseMotion.has(frame))) {
        createTimedAnimation("chapolim_idle", baseMotion, organicIdle, -1);
      }
      createTimedAnimation("chapolim_stepin", baseMotion, [["stepin-0", 48], ["stepin-1", 44]]);
      createTimedAnimation("chapolim_rush", baseMotion, [["rush-0", 80], ["rush-1", 75], ["rush-2", 80], ["rush-3", 80], ["rush-4", 75], ["rush-5", 80]], -1);
      createTimedAnimation("chapolim_brake", baseMotion, [["brake-0", 54], ["brake-1", 36]]);
      createTimedAnimation("chapolim_turn", baseMotion, [["turn-0", 58], ["turn-1", 40]]);
      createTimedAnimation("chapolim_parry", baseMotion, [["parry-0", 55], ["parry-1", 110]]);
      createTimedAnimation("chapolim_knockdown", baseMotion, [["knockdown-0", 90], ["knockdown-1", 140], ["knockdown-2", 220]]);
      createTimedAnimation("chapolim_getup", baseMotion, [["getup-0", 110], ["getup-1", 90], ["getup-2", 70]]);
      createTimedAnimation("chapolim_chblast", baseMotion, [["chblast-0", 52], ["chblast-1", 62], ["chblast-2", 115], ["chblast-3", 78], ["chblast-4", 58]]);
      createTimedAnimation("chapolim_chipote", baseMotion, [["chipote-0", 80], ["chipote-1", 115], ["chipote-2", 160], ["chipote-3", 130], ["chipote-4", 95], ["chipote-5", 85]]);
      createTimedAnimation("chapolim_megamarreta", baseMotion, [["megamarreta-0", 120], ["megamarreta-1", 150], ["megamarreta-2", 150], ["megamarreta-3", 180], ["megamarreta-4", 160], ["megamarreta-5", 130]]);
    }
  }

  if (
    key === "goku" ||
    key === "vegeta" ||
    key === "naruto" ||
    key === "gohan" ||
    key === "itachi" ||
    key === "luffy" ||
    key === "custom_999"
  ) {
    createAllForTex(`${key}_ui`, `${key}_ui`);
  }

  if (key === "goku") {
    for (const form of GOKU_AERIAL_FORMS) {
      const sheetKey = GOKU_AERIAL_TEXTURES[form];
      if (scene.textures.exists(sheetKey)) {
        const sheet = scene.textures.get(sheetKey);
        if (GOKU_AERIAL_SHEET_FRAMES.every((f) => sheet.has(f))) {
          for (const phase of ["windup", "release", "recovery"] as const) {
            createTimedAnimation(gokuAerialCastKey(form, phase), sheet, GOKU_AERIAL_SHEET_CLIPS[phase]);
          }
          continue;
        }
      }
      const motionKey = motionTextureKey(form);
      if (!scene.textures.exists(motionKey)) continue;
      const atlas = scene.textures.get(motionKey);
      for (const phase of ["windup", "release", "recovery"] as const) {
        const seq = GOKU_AERIAL_FALLBACK_CLIPS[phase].map(([frame, duration]) => {
          if (atlas.has(frame)) return [frame, duration] as const;
          if (frame === "goku-jump-2" && atlas.has("jump-2")) return ["jump-2", duration] as const;
          if (frame === "goku-fall-0" && atlas.has("fall-0")) return ["fall-0", duration] as const;
          return [frame, duration] as const;
        });
        if (seq.every(([frame]) => atlas.has(frame))) {
          createTimedAnimation(gokuAerialCastKey(form, phase), atlas, seq);
        }
      }
    }
  }
}
