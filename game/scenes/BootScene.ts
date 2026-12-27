import { AVAILABLE_MODES, activeStory, enforceAvailableModes, preserveLocalArchive } from "../utils/AvailableModes";
import { readAudioPreferences, audioOutput, routeSoundEffects } from "../utils/SettingsPreferences";
import { detectLowEndDevice } from "../systems/DeviceCapability";
import { transitionTo } from "../utils/sceneTransition";
import { saveToCloud, mergeCloudSaveIntoLocal } from "../systems/CloudSave";
import { accountSession } from "../systems/AccountSession";
import { initialAccountData } from "../systems/AccountBootstrap";
import { auth } from "../../firebase/init";
import Phaser from "phaser";
import { INITIAL_CHARACTERS } from "../data";
import { AchievementSystem } from "../systems/Achievements";
import { GameState } from "../types";
import { ResponsiveUtils } from "../utils/ResponsiveUtils";
import { AuraManager } from "../systems/AuraManager";

export default class BootScene extends Phaser.Scene {
  declare registry: Phaser.Data.DataManager;
  declare scene: Phaser.Scenes.ScenePlugin;

  constructor() {
    super("BootScene");
  }

  create() {
    ResponsiveUtils.init(this);
    this.cameras.main.fadeIn(300, 0, 0, 0);
    // Initialize Global Game State if it doesn't exist
    if (!window.UTLW) {
      console.log("Initializing Game State...");

      // Default State
      const defaultState: GameState = {
        coins: 1000,
        difficulty: 1,
        gameMode: "single",
        selectedCharacterId: 0,
        p1CharacterId: 0,
        p2CharacterId: 1,
        characters: JSON.parse(JSON.stringify(INITIAL_CHARACTERS)), // Deep copy
        stats: {
          totalWins: 0,
          winStreak: 0,
          maxWinStreak: 0,
          tournamentsWon: 0,
          arcadeClears: 0,
          charactersUnlocked: 0,
        },
        unlockedTitles: [],
        equippedTitle: "",
        settings: {
          lowPerformanceMode: detectLowEndDevice(),
          auraColor: AuraManager.getPreference().id,
          auraMode: AuraManager.getPreference().mode,
          hudConfig: {
            dpadPos: { x: 150, y: 380 },
            dpadScale: 1,
            buttonsPos: { x: 810, y: 380 },
            buttonsScale: 1,
            opacity: 0.5
          }
        }
      };

      const saveKey = accountSession.storageKey;
      // Attempt to load only from the current account (or guest) storage.
      try {
        const savedData = localStorage.getItem(saveKey);
        if (savedData) {
          const parsed = JSON.parse(savedData);

          // Restore basic stats safely
          if (typeof parsed.coins === "number" && !isNaN(parsed.coins))
            defaultState.coins = parsed.coins;
          if (
            typeof parsed.difficulty === "number" &&
            !isNaN(parsed.difficulty)
          )
            defaultState.difficulty = parsed.difficulty;
          if (typeof parsed.gameMode === "string")
            defaultState.gameMode = parsed.gameMode;
          if (
            typeof parsed.p1CharacterId === "number" &&
            !isNaN(parsed.p1CharacterId)
          )
            defaultState.p1CharacterId = parsed.p1CharacterId;
          if (
            typeof parsed.p2CharacterId === "number" &&
            !isNaN(parsed.p2CharacterId)
          )
            defaultState.p2CharacterId = parsed.p2CharacterId;

          // Restore unlocked characters safely
          if (parsed && Array.isArray(parsed.characters)) {
            parsed.characters.forEach((savedChar: any) => {
              if (!savedChar) return;
              const match = defaultState.characters.find(
                (c) => c.id === savedChar.id,
              );
              if (match && typeof savedChar.unlocked === "boolean") {
                // We only persist the unlock if it is true, or if it explicitly matches our logic.
                // However, since we want to persist *lock* states if needed, we'll simply assign it if true.
                // It's safer to only unlock if saved as unlocked, so default free chars remain free.
                if (savedChar.unlocked === true) {
                  match.unlocked = true;
                  console.log(`Restored unlocked char: ${match.name}`);
                }
              } else if (AVAILABLE_MODES.workshop && !match && savedChar.id === 999) {
                if (savedChar.key === "custom_999" && savedChar.customData) {
                  defaultState.characters.push(savedChar);
                  console.log("Restored custom character from save.");
                } else {
                  console.warn(
                    "Skipped corrupted custom character save:",
                    savedChar,
                  );
                }
              }
            });
          }

          // Restore achievements safely
          if (parsed.storyState) {
            defaultState.storyState = activeStory(parsed.storyState);
          }
          if (parsed.stats) {
            defaultState.stats = { ...defaultState.stats, ...parsed.stats };
          }
          if (Array.isArray(parsed.unlockedTitles)) {
            defaultState.unlockedTitles = parsed.unlockedTitles;
          }
          if (typeof parsed.equippedTitle === 'string') {
            defaultState.equippedTitle = parsed.equippedTitle;
          }
          if (parsed.settings) {
            defaultState.settings = { ...defaultState.settings, ...parsed.settings };
            if (parsed.settings.hudConfig) {
               defaultState.settings.hudConfig = { ...defaultState.settings.hudConfig, ...parsed.settings.hudConfig };
            }
          }
          if (!parsed.settings || parsed.settings.lowPerformanceMode === undefined) {
             if (defaultState.settings.lowPerformanceMode) {
                 this.registry.set("showPerfToast", true);
             }
          }
        }
      } catch (e) {
        console.error("Failed to load save data:", e);
        // Fallback to default state silently if corrupt
      }

      enforceAvailableModes(defaultState);
      const currentSave = () => ({
        coins: defaultState.coins,
        difficulty: defaultState.difficulty,
        gameMode: defaultState.gameMode,
        p1CharacterId: defaultState.p1CharacterId,
        p2CharacterId: defaultState.p2CharacterId,
        stats: defaultState.stats,
        storyState: defaultState.storyState,
        unlockedTitles: defaultState.unlockedTitles,
        equippedTitle: defaultState.equippedTitle,
        settings: defaultState.settings,
        characters: defaultState.characters.map((c) => {
          if (c.id === 999) return c; // Save full raw data for custom character
          return { id: c.id, unlocked: c.unlocked };
        }),
      });
      const initial = currentSave();
      let lastState = JSON.stringify(initial);
      window.UTLW = {
        state: defaultState,
        save: () => {
          try {
            const current = currentSave();
            const serialized = JSON.stringify(current);
            if (serialized === lastState && localStorage.getItem(saveKey) !== null) return;
            const stored = localStorage.getItem(saveKey);
            let previous = {};
            try { previous = stored ? JSON.parse(stored) ?? {} : {}; } catch { /* Existing corrupt-save fallback. */ }
            localStorage.setItem(saveKey, JSON.stringify(preserveLocalArchive(current, previous, initial)));
            lastState = serialized;
          } catch (e) {
            console.error("Failed to save game:", e);
          }
        },
      };

      const account = initialAccountData();
      if (account?.uid && account.verified && accountSession.matches(account.uid)) {
        // Start from the account data, never guest defaults for cloud coins.
        if (typeof account.profile?.coins === "number") defaultState.coins = account.profile.coins;
        else if (typeof account.progress?.coins === "number") defaultState.coins = account.progress.coins;
        if (typeof account.profile?.elo === "number") defaultState.elo = account.profile.elo;
        if (Array.isArray(account.profile?.achievements)) {
          defaultState.unlockedTitles = Array.from(new Set([...(defaultState.unlockedTitles ?? []), ...account.profile.achievements]));
        }
        if (defaultState.stats && typeof account.profile?.wins === "number") {
          defaultState.stats.totalWins = Math.max(defaultState.stats.totalWins, account.profile.wins);
        }
        if (account.progress) mergeCloudSaveIntoLocal({ ...account.progress, coins: defaultState.coins });
        // Only after validated hydration may any cloud write execute.
        accountSession.finish(account.uid, true);
      }
      window.UTLW.save();

      // --- AUTO SAVE SYSTEM ---
      // Automatically save every 5 seconds to prevent data loss on reload/crash
      setInterval(() => {
        if (window.UTLW && window.UTLW.save) {
          window.UTLW.save();
        }
      }, 5000);

      // --- CLOUD AUTO SAVE SYSTEM ---
      setInterval(() => {
        const user = auth.currentUser;
        if (user && accountSession.canSync(user.uid) && window.UTLW) {
          saveToCloud(user.uid, {
            coins: window.UTLW.state.coins,
            stats: window.UTLW.state.stats,
            storyState: window.UTLW.state.storyState,
            unlockedTitles: window.UTLW.state.unlockedTitles,
            equippedTitle: window.UTLW.state.equippedTitle,
            characters: window.UTLW.state.characters,
          });
        }
      }, 30000);

      window.addEventListener("beforeunload", () => {
        const user = auth.currentUser;
        if (user && accountSession.canSync(user.uid) && window.UTLW) {
          saveToCloud(user.uid, {
            coins: window.UTLW.state.coins,
            stats: window.UTLW.state.stats,
            storyState: window.UTLW.state.storyState,
            unlockedTitles: window.UTLW.state.unlockedTitles,
            equippedTitle: window.UTLW.state.equippedTitle,
            characters: window.UTLW.state.characters,
          });
        }
      });
      console.log("Auto-Save initialized (5s interval)");
    } else {
      enforceAvailableModes(window.UTLW.state);
    }

    // Ensure registry is synced
    window.UTLW.game = this.game;
    const audioPrefs = readAudioPreferences(window.UTLW.state.settings);
    const audio = audioOutput(audioPrefs);
    this.registry.set("bgmVolume", audio.music);
    this.registry.set("bgmEnabled", audio.music > 0);
    this.registry.set("sfxVolume", audio.effects);
    this.sound.setMute(audioPrefs.audioMuted);
    routeSoundEffects(this.sound, () => this.registry.get("sfxVolume") ?? 1);
    this.registry.set("gameState", window.UTLW.state);
    setTimeout(() => AchievementSystem.checkAchievements(), 2000);

    transitionTo(this, "PreloadScene");
  }
}
