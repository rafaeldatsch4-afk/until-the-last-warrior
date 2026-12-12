import Phaser from "phaser";
import { AVAILABLE_MODES } from "./utils/AvailableModes";
import BootScene from "./scenes/BootScene";
import PreloadScene from "./scenes/PreloadScene";
import MenuScene from "./scenes/MenuScene";
import ModeSelectScene from "./scenes/ModeSelectScene";
import CharacterSelectScene from "./scenes/CharacterSelectScene";
import TournamentScene from "./scenes/TournamentScene";
import BattleScene from "./scenes/BattleScene";
import StoreScene from "./scenes/StoreScene";
import SettingsScene from "./scenes/SettingsScene";
import PauseScene from "./scenes/PauseScene";
import MultiplayerLobbyScene from "./scenes/MultiplayerLobbyScene";
import CharacterCreatorScene from "./scenes/CharacterCreatorScene";
import LeaderboardScene from "./scenes/LeaderboardScene";
import StoryHubScene from "./scenes/StoryHubScene";
import ProfileScene from "./scenes/ProfileScene";

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 960,
  height: 540,
  parent: "game-container",
  backgroundColor: "#071026",
  pixelArt: false,
  antialias: true,
  roundPixels: false,
  scene: [
    BootScene,
    PreloadScene,
    MenuScene,
    ModeSelectScene,
    CharacterSelectScene,
    TournamentScene,
    BattleScene,
    StoreScene,
    SettingsScene,
    PauseScene,
    MultiplayerLobbyScene,
    ...(AVAILABLE_MODES.workshop ? [CharacterCreatorScene] : []),
    LeaderboardScene,
    ...(AVAILABLE_MODES.story ? [StoryHubScene] : []),
    ProfileScene,
  ],

  scale: {
    // NÃO MUDE ISSO PARA FIT: FIT deixa barras pretas em celulares que não são 16:9.
    // NÃO MUDE ISSO PARA RESIZE: RESIZE muda a resolução interna dinamicamente e
    // quebra todo o posicionamento de botões em BattleInput.ts (bug já confirmado antes).
    // ENVELOP preenche 100% da tela SEM mudar a resolução interna fixa (960x540),
    // por isso é a única opção segura aqui. Se precisar mexer nisso, avise que essa
    // decisão foi testada e revertida 2 vezes antes de chegar em ENVELOP.
    mode: Phaser.Scale.ENVELOP,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 540,
    // Zoom changes CSS size, not the drawing-buffer resolution in Phaser 3.
    // ENVELOP handles display scaling; keep the established logical input grid.
    zoom: 1,
  },
  render: {
    pixelArt: false,
    antialias: true,
    antialiasGL: true,
    roundPixels: false,
    powerPreference: "high-performance",
    batchSize: 4096,
  },
  fps: {
    target: 60,
    // Below this rate Phaser stops using the real frame time and the whole game runs in
    // slow motion. At 30 a phone at 20-25 fps played at ~70% speed (seen as lag online).
    min: 15,
    forceSetTimeOut: false,
  },
  input: {
    activePointers: 5,
  },
};
