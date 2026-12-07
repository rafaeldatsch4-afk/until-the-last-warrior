import type Phaser from "phaser";

export interface AudioPreferences {
  bgmVolume: number;
  audioMuted: boolean;
  sfxVolume: number;
}

const gain = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value)) : fallback;

export function readAudioPreferences(value?: Partial<AudioPreferences> & {bgmEnabled?: boolean}): AudioPreferences {
  return {
    bgmVolume: gain(value?.bgmVolume, value?.bgmEnabled === false ? 0 : .5),
    audioMuted: value?.audioMuted === true,
    sfxVolume: gain(value?.sfxVolume, 1),
  };
}

export function audioOutput(prefs: AudioPreferences) {
  return {
    music: prefs.audioMuted ? 0 : prefs.bgmVolume,
    effects: prefs.audioMuted ? 0 : prefs.sfxVolume,
  };
}

export function settingsLayout(bounds: {top:number;bottom:number}, lastRow: number) {
  const header = Math.max(26, bounds.top + 21);
  const headerGap = bounds.bottom - bounds.top < 375 ? 39 : 42;
  const start = Math.max(90, header + headerGap);
  const end = Math.min(lastRow, bounds.bottom - 40);
  const factor = Math.min(1, Math.max(0, (end - start) / (lastRow - 90)));
  return { header, factor, feedback: bounds.bottom - 8, y: (old: number) => start + (old - 90) * factor };
}

export function hudEditorLayout(bounds: {top:number;bottom:number}) {
  const save = Math.min(510, bounds.bottom - 20);
  return {title: Math.max(30, bounds.top + 18), opacity:save - 80, scale:save - 40, save};
}

/** Fit the PC key guide, keeping its backdrop unscaled and its text in separate rows. */
export function pcControlsLayout(bounds: {left:number;right:number;top:number;bottom:number}) {
  return {
    x: (bounds.left + bounds.right) / 2,
    y: (bounds.top + bounds.bottom) / 2,
    scale: Math.min(1, (bounds.right - bounds.left - 16) / 704, (bounds.bottom - bounds.top - 16) / 404),
  };
}

const routedManagers = new WeakSet<Phaser.Sound.BaseSoundManager>();
/** One SFX gain for UI and combat. BGM uses its own live slider. */
export function routeSoundEffects(manager: Phaser.Sound.BaseSoundManager, getGain: () => number) {
  if (routedManagers.has(manager)) return;
  routedManagers.add(manager);
  const play = manager.play.bind(manager);
  manager.play = (key, config) => {
    if (!key.startsWith("sfx_")) return play(key, config);
    const multiplier = getGain();
    if (multiplier <= 0 || manager.mute) return false;
    if (config && "name" in config) {
      return play(key, {...config, config:{...config.config, volume:(config.config?.volume ?? 1)*multiplier}});
    }
    const settings = config as Phaser.Types.Sound.SoundConfig | undefined;
    return play(key, {...settings, volume:(settings?.volume ?? 1)*multiplier});
  };
}
