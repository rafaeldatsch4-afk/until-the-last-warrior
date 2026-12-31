import { accountSession } from "../systems/AccountSession";
import { HUD_COLORS, HUD_KEYS, TOUCH_HUD_CHANGED, normalizeHudPoint, resolveTouchHud, touchHudBounds, loadLegacyTouchHud } from "../utils/TouchHudLayout";
import type { TouchHudConfig } from "../utils/TouchHudLayout";
import { buttonsOverlap, clampButton } from "../utils/MobileButtonInput";
import { readAudioPreferences, audioOutput, settingsLayout, hudEditorLayout, pcControlsLayout } from "../utils/SettingsPreferences";
import { ABOUT_YOUTUBE_HANDLE, ABOUT_YOUTUBE_URL, getAboutSections, getAboutVersionLabel } from "../utils/AboutContent";
import { aboutModalLayout, clampAboutScroll, computeScrollbarThumb, isPointInViewport } from "../utils/AboutModalLayout";
import { transitionTo } from "../utils/sceneTransition";
import { ResponsiveUtils } from "../utils/ResponsiveUtils";
import Phaser from "phaser";
import { GameState } from "../types";

export default class SettingsScene extends Phaser.Scene {
  declare registry: Phaser.Data.DataManager;
  declare add: Phaser.GameObjects.GameObjectFactory;
  declare scene: Phaser.Scenes.ScenePlugin;
  declare tweens: Phaser.Tweens.TweenManager;
  declare sound:
    | Phaser.Sound.NoAudioSoundManager
    | Phaser.Sound.HTML5AudioSoundManager
    | Phaser.Sound.WebAudioSoundManager;

  constructor() {
    super("SettingsScene");
  }
  private closeSettingsOverlay?: () => void;
  private saveFeedback?: Phaser.GameObjects.Text;
  private returnScene: string = "MenuScene";
  public aboutScrollState = { open: false, scrollY: 0, maxScroll: 0 };
  init(data: any) {
    this.returnScene = data?.fromScene ?? "MenuScene";
    this.closeSettingsOverlay = undefined;
    this.saveFeedback = undefined;
    this.aboutScrollState = { open: false, scrollY: 0, maxScroll: 0 };
  }

  create() {
    this.cameras.main.fadeIn(300, 0, 0, 0);
    const state = this.registry.get("gameState") as GameState;

    this.add.rectangle(480, 270, 960, 540, 0x0f0c29);

    // Add postFX to main camera
    if (this.cameras.main.postFX) {
      this.cameras.main.postFX.addVignette(0.5, 0.5, 0.8, 0.4);
      const cm = this.cameras.main.postFX.addColorMatrix();
      // saturation removed
    }

    // --- Static Header ---
    const bounds = ResponsiveUtils.getSafeBounds(this);
    const headerY = Math.max(26, bounds.top + 21);

    // Back Button (Top Left - Cleanly placed on the left side)
    const backBtnX = Math.max(68, bounds.left + 54);
    const backContainer = this.add.container(backBtnX, headerY).setDepth(200);

    const btnW = 116;
    const btnH = 36;
    const radius = 8;
    const backBg = this.add.graphics();

    const drawBackBtn = (isHover: boolean) => {
      backBg.clear();
      // Drop Shadow
      backBg.fillStyle(0x000000, 0.6);
      backBg.fillRoundedRect(-btnW / 2 + 2, -btnH / 2 + 2, btnW, btnH, radius);
      // Main Surface
      backBg.fillStyle(isHover ? 0xd93829 : 0x1e293b, 0.95);
      backBg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, radius);
      // Border
      backBg.lineStyle(1.5, isHover ? 0xfca5a5 : 0x64748b, 0.9);
      backBg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, radius);
    };
    drawBackBtn(false);

    const backTxt = this.add
      .text(0, 0, "← VOLTAR", {
        fontSize: "14px",
        fontStyle: "bold",
        color: "#ffffff",
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
        resolution: 3,
      })
      .setOrigin(0.5);

    const backHit = this.add
      .rectangle(0, 0, 140, 52, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    backContainer.add([backBg, backTxt, backHit]);

    const exitSettings = () => {
      if (this.closeSettingsOverlay) {
        this.closeSettingsOverlay();
        return;
      }
      if (this.sound && this.cache.audio.exists("sfx_select")) this.sound.play("sfx_select");
      if (this.returnScene === "PauseScene") {
        this.scene.stop();
        this.scene.wake("PauseScene");
      } else {
        transitionTo(this, "MenuScene");
      }
    };

    backHit.on("pointerover", () => {
      drawBackBtn(true);
      this.tweens.add({ targets: backContainer, scale: 1.05, duration: 100 });
    });
    backHit.on("pointerout", () => {
      drawBackBtn(false);
      this.tweens.add({ targets: backContainer, scale: 1, duration: 100 });
    });
    backHit.on("pointerdown", () => {
      this.tweens.add({
        targets: backContainer,
        scale: 0.93,
        duration: 70,
        yoyo: true,
        onComplete: exitSettings,
      });
    });

    // Keyboard ESC & Backspace shortcuts (ignore repeat so one hold closes only the active layer)
    const onExitKey = (event?: KeyboardEvent) => {
      if (event?.repeat) return;
      exitSettings();
    };
    this.input.keyboard?.on("keydown-ESC", onExitKey);
    this.input.keyboard?.on("keydown-BACKSPACE", onExitKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off("keydown-ESC", onExitKey);
      this.input.keyboard?.off("keydown-BACKSPACE", onExitKey);
    });

    // Title
    const pageTitle = this.add
      .text(480, headerY, "CONFIGURAÇÕES", {
        fontSize: "28px",
        fontStyle: "bold",
        fontFamily:
          "system-ui, -apple-system, 'Roboto', 'Arial Black', sans-serif",
        resolution: 3,
      })
      .setOrigin(0.5);

    const bodyStart = this.children.list.length;
    // --- AUDIO SETTING ---
    this.add
      .text(480, 90, "ÁUDIO", {
        fontSize: "20px",
        color: "#aaa",
        fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    const prefs = readAudioPreferences(state.settings);
    const sliderZones: Phaser.GameObjects.Zone[] = [];
    const muteButton = this.add.rectangle(480, 125, 146, 30, 0x1e293b)
      .setStrokeStyle(1.5, 0x64748b).setName("settings-mute")
      .setInteractive({useHandCursor:true});
    const muteText = this.add.text(480, 125, "MUDO", {
      fontFamily:"system-ui", fontSize:"17px", fontStyle:"bold",
    }).setOrigin(.5);

    const applyAudio = () => {
      const output = audioOutput(prefs);
      this.registry.set("bgmVolume", output.music);
      this.registry.set("bgmEnabled", output.music > 0);
      this.registry.set("sfxVolume", output.effects);
      this.sound.setMute(prefs.audioMuted);
      for (const key of ["bgm_menu","bgm_battle"]) {
        this.sound.getAll(key).forEach(sound => (sound as any).setVolume(output.music));
      }
      Object.assign(state.settings ??= {}, prefs);
      muteButton.setFillStyle(prefs.audioMuted ? 0x8f3033 : 0x1e293b);
      muteText.setText(prefs.audioMuted ? "MUDO: SIM" : "MUDO: NÃO");
      muteText.setColor(prefs.audioMuted ? "#ffe2e2" : "#ffffff");
      return output;
    };

    const slider = (y:number, label:string, key:"bgmVolume"|"sfxVolume") => {
      const x = 380, width = 200;
      this.add.text(x-20,y,label,{fontSize:"18px",color:"#fff",fontFamily:"system-ui"})
        .setOrigin(1,.5);
      this.add.rectangle(x,y,width,8,0x555555).setOrigin(0,.5);
      const fill = this.add.rectangle(x,y,width,8,0x3498db).setOrigin(0,.5);
      const knob = this.add.circle(x,y,10,0xffffff);
      const value = this.add.text(x+width+26,y,"",{
        fontFamily:"system-ui",fontSize:"15px",color:"#d6e6ff",
      }).setOrigin(0,.5);
      const hit = this.add.zone(x+width/2,y,width+28,30)
        .setName("volume-" + key).setInteractive({draggable:true,useHandCursor:true});
      sliderZones.push(hit);
      const draw = (level:number) => {
        fill.setScale(level,1);
        knob.x = x + width * level;
        value.setText(Math.round(level * 100) + "%");
      };
      const move = (pointer:Phaser.Input.Pointer) => {
        prefs[key] = Phaser.Math.Clamp((pointer.x-x)/width,0,1);
        if (prefs[key] < .005) prefs[key] = 0;
        if (prefs[key] > .995) prefs[key] = 1;
        prefs.audioMuted = false;
        refreshAudio();
      };
      const save = () => {
        window.UTLW.save();
        if (key === "sfxVolume" && prefs.sfxVolume > 0 && this.cache.audio.exists("sfx_select")) {
          this.sound.play("sfx_select");
        }
      };
      hit.on("pointerdown", (pointer:Phaser.Input.Pointer) => { move(pointer); window.UTLW.save(); });
      hit.on("drag", move);
      hit.on("pointerup", save);
      hit.on("dragend", () => window.UTLW.save());
      return draw;
    };
    const drawMusic = slider(165,"Música","bgmVolume");
    const drawEffects = slider(200,"Efeitos","sfxVolume");
    const refreshAudio = () => {
      const output = applyAudio();
      drawMusic(output.music);
      drawEffects(output.effects);
    };
    muteButton.on("pointerdown", () => {
      prefs.audioMuted = !prefs.audioMuted;
      refreshAudio();
      window.UTLW.save();
    });
    refreshAudio();

    // --- CONTROLS ---
    const controlsBtn = this.add
      .rectangle(850, 40, 180, 40, 0x9b59b6)
      .setStrokeStyle(2, 0xffffff);
    const controlsTxt = this.add
      .text(850, 40, "CONTROLES PC", {
        fontSize: "18px",
        fontStyle: "bold",
        fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    controlsBtn
      .setInteractive({ useHandCursor: true })
      .on("pointerover", () => controlsBtn.setFillStyle(0x8e44ad))
      .on("pointerout", () => controlsBtn.setFillStyle(0x9b59b6))
      .on("pointerdown", () => this.showControlsOverlay());

    // --- DISPLAY / PERFORMANCE ---
    this.add
      .text(480, 238, "GRÁFICOS", {
        fontSize: "18px",
        color: "#aaa",
        fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    let potatoMode = state.settings?.lowPerformanceMode || false;
    const perfBtn = this.add
      .rectangle(480, 272, 340, 36, potatoMode ? 0x059669 : 0x2563eb)
      .setName("graphics-quality")
      .setStrokeStyle(2, 0xffffff);
    const perfTxt = this.add
      .text(
        480,
        272,
        potatoMode ? "QUALIDADE: LEVE" : "QUALIDADE: ALTA",
        {
          fontSize: "14px",
          fontStyle: "bold",
          color: "#ffffff",
          fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
          resolution: 2,
        }
      )
      .setOrigin(0.5);

    const perfHint = this.add
      .text(
        480,
        304,
        potatoMode
          ? "Menos partículas e efeitos para aliviar o desempenho."
          : "Mais partículas e efeitos visuais.",
        {
          fontSize: "12px",
          color: potatoMode ? "#6ee7b7" : "#93c5fd",
          fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
          resolution: 2,
        }
      )
      .setOrigin(0.5);

    perfBtn.setInteractive({ useHandCursor: true }).on("pointerdown", () => {
      potatoMode = !potatoMode;
      if (!state.settings) state.settings = {};
      state.settings.lowPerformanceMode = potatoMode;
      window.UTLW.save();
      perfBtn.setFillStyle(potatoMode ? 0x059669 : 0x2563eb);
      perfTxt.setText(
        potatoMode ? "QUALIDADE: LEVE" : "QUALIDADE: ALTA"
      );
      perfHint.setText(
        potatoMode
          ? "Menos partículas e efeitos para aliviar o desempenho."
          : "Mais partículas e efeitos visuais."
      );
      perfHint.setColor(potatoMode ? "#6ee7b7" : "#93c5fd");
    });

    const isMobile = this.sys.game.device.input.touch || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isMobile) {
      const hudBtn = this.add
        .rectangle(480, 337, 260, 36, 0xf39c12)
        .setName("touch-controls")
        .setStrokeStyle(2, 0xffffff);
      const hudTxt = this.add
        .text(480, 337, "AJUSTAR CONTROLES DE TOQUE", {
          fontSize: "14px",
          fontStyle: "bold",
          color: "#000",
          fontFamily: "system-ui",
        })
        .setOrigin(0.5);
      hudBtn.setInteractive({ useHandCursor: true }).on("pointerdown", () => {
        this.showHudEditor();
      });
    }

    // --- DATA MANAGEMENT (SAVE/LOAD) ---
    const dataY = isMobile ? 385 : 345;
    this.add
      .text(480, dataY, "DADOS", {
        fontSize: "18px",
        color: "#aaa",
        fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    // Export Button
    const exportBtn = this.add
      .rectangle(380, dataY + 36, 180, 36, 0x3498db)
      .setStrokeStyle(2, 0xffffff);
    const exportTxt = this.add
      .text(380, dataY + 36, "EXPORTAR SAVE", {
        fontSize: "15px",
        fontStyle: "bold",
        fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    exportBtn
      .setInteractive({ useHandCursor: true })
      .on("pointerover", () => exportBtn.setFillStyle(0x2980b9))
      .on("pointerout", () => exportBtn.setFillStyle(0x3498db))
      .on("pointerdown", () => this.downloadSaveData());

    // Import Button
    const importBtn = this.add
      .rectangle(580, dataY + 36, 180, 36, 0xe67e22)
      .setStrokeStyle(2, 0xffffff);
    const importTxt = this.add
      .text(580, dataY + 36, "IMPORTAR SAVE", {
        fontSize: "15px",
        fontStyle: "bold",
        fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    importBtn
      .setInteractive({ useHandCursor: true })
      .on("pointerover", () => importBtn.setFillStyle(0xd35400))
      .on("pointerout", () => importBtn.setFillStyle(0xe67e22))
      .on("pointerdown", () => this.triggerImportSave());

    // --- APP INSTALLATION & ABOUT ---
    const aboutY = dataY + 82;
    const hasInstall = !!(window as any).deferredPWAInstallPrompt;
    if (hasInstall) {
      const installBtn = this.add
        .rectangle(380, aboutY, 180, 38, 0xf1c40f)
        .setStrokeStyle(2, 0xffffff);
      const installTxt = this.add
        .text(380, aboutY, "INSTALAR JOGO", {
          fontSize: "15px",
          color: "#000",
          fontStyle: "bold",
          fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
          resolution: 2,
        })
        .setOrigin(0.5);

      installBtn
        .setInteractive({ useHandCursor: true })
        .on("pointerover", () => installBtn.setFillStyle(0xf39c12))
        .on("pointerout", () => installBtn.setFillStyle(0xf1c40f))
        .on("pointerdown", () => {
          window.dispatchEvent(new Event("request-pwa-install"));
          this.time.delayedCall(2000, () => {
            if (!(window as any).deferredPWAInstallPrompt) {
              installBtn.destroy();
              installTxt.destroy();
            }
          });
        });
    }

    const aboutBtnX = hasInstall ? 580 : 480;
    const aboutBtnW = hasInstall ? 180 : 240;
    const aboutBtn = this.add
      .rectangle(aboutBtnX, aboutY, aboutBtnW, 38, 0x1e293b)
      .setName("settings-about")
      .setStrokeStyle(2, 0xf59e0b);
    this.add
      .text(aboutBtnX, aboutY, "SOBRE O JOGO", {
        fontSize: "15px",
        color: "#ffd54a",
        fontStyle: "bold",
        fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    aboutBtn
      .setInteractive({ useHandCursor: true })
      .on("pointerover", () => aboutBtn.setFillStyle(0x334155))
      .on("pointerout", () => aboutBtn.setFillStyle(0x1e293b))
      .on("pointerdown", () => this.showAboutOverlay());

    const body = this.children.list.slice(bodyStart)
      .filter(o => o !== controlsBtn && o !== controlsTxt)
      .map(o => [o, (o as Phaser.GameObjects.Text).y] as const);
    const reflow = () => {
      const safe = ResponsiveUtils.getSafeBounds(this);
      const fit = settingsLayout(safe, aboutY);
      backContainer.setPosition(Math.max(68, safe.left + 54), fit.header);
      pageTitle.y = fit.header;
      controlsBtn.setPosition(Math.min(850, safe.right - 90), fit.header);
      controlsTxt.setPosition(controlsBtn.x, fit.header);
      for (const [obj, y] of body) {
        if (!obj.active) continue;
        const element = obj as Phaser.GameObjects.Text | Phaser.GameObjects.Shape | Phaser.GameObjects.Zone;
        element.y = fit.y(y);
        // Compress the visible rows with their spacing. Keep the slider width,
        // knobs and touch areas independent so they remain easy to operate.
        if (obj instanceof Phaser.GameObjects.Text) {
          element.setScale(Math.max(obj === perfHint ? .9 : .8, fit.factor));
        }
        else if (obj instanceof Phaser.GameObjects.Rectangle && obj.height >= 30) {
          element.scaleY = fit.factor;
        }
      }
      for (const hit of sliderZones) {
        const height = Math.min(34, 34 * fit.factor);
        hit.setSize(228, height);
      }
      if (this.saveFeedback?.active) this.saveFeedback.y = fit.feedback;
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, reflow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, reflow));
    reflow();

  }

  
  showHudEditor() {
    this.closeSettingsOverlay?.();
    const overlay = this.add.container(0,0).setDepth(210);
    const bg = this.add.rectangle(480,270,960,540,0x100d22).setInteractive();
    const state = this.registry.get("gameState") as GameState;
    const cfg = state.settings?.hudConfig;
    let draft:TouchHudConfig={...cfg,positions:cfg?.positions && {...cfg.positions}};
    let legacy=draft.positions ? {} : loadLegacyTouchHud(localStorage);
    let opacity = Phaser.Math.Clamp(cfg?.opacity ?? .5,.1,1);
    let dpadScale = Phaser.Math.Clamp(cfg?.dpadScale ?? 1,.85,1.35);
    let buttonsScale = Phaser.Math.Clamp(cfg?.buttonsScale ?? 1,.85,1.35);

    const title=this.add.text(480,30,"CONTROLES DE TOQUE",{
      fontSize:"23px",color:"#fff",fontStyle:"bold",
    }).setOrigin(.5);
    const hint=this.add.text(480,0,"Arraste cada botão para reposicionar",{
      fontSize:"13px",color:"#dce7ff",fontFamily:"system-ui",
    }).setOrigin(.5);
    const board=this.add.container(0,0);
    const boardBg=this.add.graphics();
    board.add(boardBg);
    const safe=()=>ResponsiveUtils.getSafeBounds(this);
    const pos=()=>{
      const bounds=safe(), editor=hudEditorLayout(bounds);
      return {...editor,safe:bounds,previewTop:editor.title+36,previewBottom:editor.opacity-21};
    };
    const current=()=>resolveTouchHud(safe(),{...draft,opacity,dpadScale,buttonsScale},legacy);
    let resolved=current();
    const controls=new Map(HUD_KEYS.map(key=>{
      const disk=this.add.circle(0,0,1,HUD_COLORS[key],opacity).setStrokeStyle(2,0xffffff,.65);
      const inner=this.add.circle(0,0,1,0x061128,.55);
      const label=this.add.text(0,0,key==="JOYSTICK"?"◉":key,{fontSize:key==="JOYSTICK"?"44px":"17px",fontStyle:"bold",fontFamily:"system-ui"}).setOrigin(.5);
      const group=this.add.container(0,0,[disk,inner,label]).setName("edit-"+key);
      const hit=new Phaser.Geom.Circle(0,0,1);
      group.setInteractive(hit,Phaser.Geom.Circle.Contains);
      this.input.setDraggable(group);
      board.add(group);
      let original={x:0,y:0}, offset={x:0,y:0};
      const point=(pointer:Phaser.Input.Pointer)=>({
        x:(pointer.x-board.x)/board.scaleX,y:(pointer.y-board.y)/board.scaleY,
      });
      group.on("dragstart",(p:Phaser.Input.Pointer)=>{
        const q=point(p);
        original={x:group.x,y:group.y};
        offset={x:group.x-q.x,y:group.y-q.y};
        hint.setText("Arraste cada botão para reposicionar").setColor("#dce7ff");
        board.bringToTop(group);
      });
      group.on("drag",(p:Phaser.Input.Pointer)=>{
        const q=point(p), radius=resolved[key].radius;
        const next=clampButton({x:q.x+offset.x,y:q.y+offset.y},radius,touchHudBounds(safe()));
        group.setPosition(next.x,next.y);
      });
      group.on("dragend",(p:Phaser.Input.Pointer)=>{
        const radius=resolved[key].radius;
        const next={x:group.x,y:group.y,radius};
        if (p.event?.type==="touchcancel" || HUD_KEYS.some(k=>k!==key && buttonsOverlap(resolved[k],next))) {
          group.setPosition(original.x,original.y);
          hint.setText("Deixe espaço entre os botões").setColor("#fbbf24");
          return;
        }
        const b=touchHudBounds(safe());
        resolved[key]=next;
        draft.positions={...draft.positions};
        // The first edit migrates all currently resolved centers, including legacy customizations.
        for(const k of HUD_KEYS) draft.positions[k]=normalizeHudPoint(resolved[k],resolved[k].radius,b);
        legacy={};
      });
      return [key,{group,disk,inner,hit}] as const;
    }));

    const drawPreview=()=>{
      const l=pos(), b=touchHudBounds(l.safe);
      const w=b.right-b.left,h=b.bottom-b.top;
      const factor=Math.min((l.safe.width-48)/w,(l.previewBottom-l.previewTop)/h);
      board.setPosition(480-(b.left+w/2)*factor,l.previewTop-b.top*factor).setScale(factor);
      boardBg.clear().fillStyle(0x192239).fillRoundedRect(b.left,b.top,w,h,10);
      boardBg.lineStyle(2,0x47597d).strokeRoundedRect(b.left,b.top,w,h,10);
      resolved=current();
      for(const k of HUD_KEYS) {
        const {group,disk,inner,hit}=controls.get(k)!;
        const p=resolved[k];
        group.setPosition(p.x,p.y);
        hit.radius=p.radius;
        disk.setRadius(p.radius - 1).setFillStyle(HUD_COLORS[k],Math.max(.22,opacity));
        inner.setRadius(p.radius*.8);
      }
    };

    const slider = (label:string,initial:number,min:number,max:number,update:(v:number)=>void) => {
      const x=380,width=200;
      const track=this.add.rectangle(x,0,width,8,0x555555).setOrigin(0,.5);
      const fill=this.add.rectangle(x,0,width,8,0x2ecc71).setOrigin(0,.5).setScale((initial-min)/(max-min),1);
      const knob=this.add.circle(x+fill.displayWidth,0,10,0xffffff);
      const text=this.add.text(x-20,0,label,{fontSize:"16px",color:"#fff"}).setOrigin(1,.5);
      const hit=this.add.zone(x+width/2,0,width+28,32).setInteractive({draggable:true});
      const move=(p:Phaser.Input.Pointer)=>{
        const fraction=Phaser.Math.Clamp((p.x-x)/width,0,1);
        fill.setScale(fraction,1);knob.x=x+width*fraction;
        update(min+(max-min)*fraction);
        drawPreview();
      };
      hit.on("pointerdown",move).on("drag",move);
      const objects=[track,fill,knob,text,hit];
      overlay.add(objects);
      return (y:number) => objects.forEach(o=>o.y=y);
    };
    overlay.add([bg,title,hint,board]);
    const opacityY=slider("OPACIDADE",opacity,.1,1,v=>{opacity=v;});
    const scaleY=slider("TAMANHO",dpadScale,.85,1.35,v=>{dpadScale=v;buttonsScale=v;});
    const save=this.add.rectangle(480,510,150,40,0x2ecc71)
      .setName("hud-save").setInteractive({useHandCursor:true});
    const saveTxt=this.add.text(480,510,"SALVAR",{
      fontSize:"18px",color:"#061917",fontStyle:"bold",
    }).setOrigin(.5);
    const cancel=this.add.text(95,30,"← VOLTAR",{
      fontSize:"13px",color:"#cbd5e1",fontStyle:"bold",
    }).setOrigin(.5);
    const cancelHit=this.add.zone(95,30,114,40).setInteractive({useHandCursor:true});
    const reset=this.add.text(850,30,"RESTAURAR",{
      fontSize:"13px",color:"#cbd5e1",fontStyle:"bold",
    }).setOrigin(.5);
    const resetHit=this.add.zone(850,30,114,40).setInteractive({useHandCursor:true});
    resetHit.on("pointerdown",()=>{
      draft={...draft,dpadPos:undefined,buttonsPos:undefined,positions:{}};
      legacy={};
      hint.setText("Posições padrão restauradas").setColor("#dce7ff");
      drawPreview();
    });
    overlay.add([save,saveTxt,cancel,cancelHit,reset,resetHit]);
    const layout=()=>{
      const l=pos();
      title.y=cancel.y=cancelHit.y=l.title;
      cancel.x=cancelHit.x=l.safe.left+60;
      reset.x=resetHit.x=l.safe.right-60;
      reset.y=resetHit.y=l.title;
      hint.y=l.title+23;
      opacityY(l.opacity);scaleY(l.scale);
      save.y=saveTxt.y=l.save;
      drawPreview();
    };
    const close=()=>{
      this.closeSettingsOverlay=undefined;
      this.scale.off(Phaser.Scale.Events.RESIZE,layout);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN,close);
      if(overlay.active)overlay.destroy();
    };
    this.closeSettingsOverlay=close;
    cancelHit.on("pointerdown",close);
    this.scale.on(Phaser.Scale.Events.RESIZE,layout);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,close);
    save.on("pointerdown",()=>{
      (state.settings ??= {}).hudConfig={
        ...draft,dpadScale,buttonsScale,opacity,
      };
      window.UTLW.save();
      this.game.events.emit(TOUCH_HUD_CHANGED);
      close();
    });
    layout();
  }


  showControlsOverlay() {
    this.closeSettingsOverlay?.();
    const overlay = this.add.container(0, 0);
    overlay.setDepth(210);
    const panel = this.add.container(480, 270);
    const layout = () => {
      const fit = pcControlsLayout(ResponsiveUtils.getSafeBounds(this));
      panel.setPosition(fit.x, fit.y).setScale(fit.scale);
    };
    const close = () => {
      this.closeSettingsOverlay = undefined;
      this.scale.off(Phaser.Scale.Events.RESIZE, layout);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, close);
      if (overlay.active) overlay.destroy();
    };
    this.closeSettingsOverlay = close;

    // Dark background
    const bg = this.add.rectangle(480, 270, 960, 540, 0x100d22);
    bg.setInteractive(); // Block clicks

    // Modal Background
    const modal = this.add
      .rectangle(0, 0, 700, 400, 0x1f1f1f)
      .setStrokeStyle(4, 0xffd54a);

    const title = this.add
      .text(0, -160, "CONTROLES PC", {
        fontSize: "28px",
        fontStyle: "bold",
        color: "#ffd54a",
        fontFamily:
          "system-ui, -apple-system, 'Roboto', 'Arial Black', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    // Player 1 Controls
    const p1Title = this.add
      .text(-190, -113, "JOGADOR 1", {
        fontSize: "22px",
        fontStyle: "bold",
        color: "#3498db",
        fontFamily:
          "system-ui, -apple-system, 'Roboto', 'Arial Black', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);
    const p1Controls = this.add
      .text(
        -190,
        -89,
        "Mover: W, A, S, D\n" +
          "Esquiva: 2× A ou D\n\n" +
          "Ataque: E\n" +
          "Disparo de Ki: C\n" +
          "Defesa: Q\n" +
          "Carregar Ki: R\n" +
          "Especial: V\n" +
          "Transformar: X",
        {
          fontSize: "17px",
          lineSpacing: 2,
          align: "center",
          fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
          resolution: 2,
        },
      )
      .setOrigin(0.5, 0);

    // Player 2 Controls
    const p2Title = this.add
      .text(190, -113, "JOGADOR 2", {
        fontSize: "22px",
        fontStyle: "bold",
        color: "#e74c3c",
        fontFamily:
          "system-ui, -apple-system, 'Roboto', 'Arial Black', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);
    const p2Controls = this.add
      .text(
        190,
        -89,
        "Mover: setas\n" +
          "Esquiva: 2× seta lateral\n\n" +
          "Ataque: I\n" +
          "Disparo de Ki: L\n" +
          "Defesa: O\n" +
          "Carregar Ki: U\n" +
          "Especial: K\n" +
          "Transformar: P",
        {
          fontSize: "17px",
          lineSpacing: 2,
          align: "center",
          fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
          resolution: 2,
        },
      )
      .setOrigin(0.5, 0);

    // Divider
    const divider = this.add.rectangle(0, 14, 2, 220, 0xffffff, 0.3);

    // Close Button
    const closeBtn = this.add
      .rectangle(0, 154, 150, 40, 0xe74c3c)
      .setStrokeStyle(2, 0xffffff);
    const closeTxt = this.add
      .text(0, 154, "FECHAR", {
        fontSize: "18px",
        fontStyle: "bold",
        fontFamily: "system-ui, -apple-system, 'Roboto', sans-serif",
        resolution: 2,
      })
      .setOrigin(0.5);

    closeBtn
      .setInteractive({ useHandCursor: true })
      .on("pointerover", () => closeBtn.setFillStyle(0xc0392b))
      .on("pointerout", () => closeBtn.setFillStyle(0xe74c3c))
      .on("pointerdown", close);

    panel.add([
      modal,
      title,
      p1Title,
      p1Controls,
      p2Title,
      p2Controls,
      divider,
      closeBtn,
      closeTxt,
    ]);
    overlay.add([bg, panel]);
    this.scale.on(Phaser.Scale.Events.RESIZE, layout);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, close);
    layout();
  }

  showAboutOverlay() {
    this.closeSettingsOverlay?.();
    const overlay = this.add.container(0, 0).setDepth(210).setName("about-overlay");

    // Full-screen opaque blocker prevents accidental clicks and bleed-through from Pause/Battle.
    const bg = this.add.rectangle(480, 270, 960, 540, 0x0b0f21, 1).setInteractive();

    const panelBg = this.add.graphics();
    const headerBg = this.add.rectangle(0, 0, 10, 10, 0x131a2e, 1).setOrigin(0, 0).setInteractive();
    const headerLine = this.add.rectangle(0, 0, 10, 2, 0xf59e0b, 0.65).setOrigin(0, 0);
    const footerBg = this.add.rectangle(0, 0, 10, 10, 0x131a2e, 1).setOrigin(0, 0).setInteractive();
    const footerLine = this.add.rectangle(0, 0, 10, 1.5, 0x334155, 0.9).setOrigin(0, 0);

    const fontFamily = "'Plus Jakarta Sans', system-ui, -apple-system, 'Roboto', sans-serif";
    const versionLabel = getAboutVersionLabel();

    const title = this.add
      .text(0, 0, "SOBRE O JOGO", {
        fontSize: "22px",
        fontStyle: "bold",
        color: "#ffd54a",
        fontFamily,
        resolution: 2,
      })
      .setOrigin(0, 0.5);

    const versionBadge = this.add
      .text(0, 0, versionLabel, {
        fontSize: "12px",
        fontStyle: "bold",
        color: "#cbd5e1",
        backgroundColor: "#1e293b",
        padding: { left: 8, right: 8, top: 3, bottom: 3 },
        fontFamily,
        resolution: 2,
      })
      .setOrigin(0, 0.5);

    const closeXBg = this.add
      .rectangle(0, 0, 34, 34, 0x1e293b, 0.95)
      .setStrokeStyle(1.5, 0x64748b);
    const closeXTxt = this.add
      .text(0, 0, "✕", {
        fontSize: "16px",
        fontStyle: "bold",
        color: "#f8fafc",
        fontFamily,
        resolution: 2,
      })
      .setOrigin(0.5);
    const closeXHit = this.add
      .zone(0, 0, 44, 44)
      .setName("about-close-x")
      .setInteractive({ useHandCursor: true });

    const backBtn = this.add
      .rectangle(0, 0, 160, 38, 0xe74c3c)
      .setStrokeStyle(2, 0xffffff);
    const backTxt = this.add
      .text(0, 0, "VOLTAR", {
        fontSize: "15px",
        fontStyle: "bold",
        color: "#ffffff",
        fontFamily,
        resolution: 2,
      })
      .setOrigin(0.5);
    const backHit = this.add
      .zone(0, 0, 172, 44)
      .setName("about-close")
      .setInteractive({ useHandCursor: true });

    const scrollHint = this.add
      .text(0, 0, "Role ↓", {
        fontSize: "11px",
        fontStyle: "bold",
        color: "#fcd34d",
        fontFamily,
        resolution: 2,
      })
      .setOrigin(1, 0.5);

    const scrollbarTrack = this.add
      .rectangle(0, 0, 6, 100, 0x0f172a, 0.9)
      .setOrigin(0.5, 0);
    const scrollbarThumb = this.add
      .rectangle(0, 0, 6, 40, 0xf59e0b, 0.85)
      .setOrigin(0.5, 0);

    const scrollZone = this.add
      .zone(0, 0, 100, 100)
      .setOrigin(0, 0)
      .setName("about-scroll-zone")
      .setInteractive();

    // Masked scrollable content container
    const contentContainer = this.add.container(0, 0);
    const maskGraphics = this.make.graphics({ x: 0, y: 0 }, false);
    const contentMask = maskGraphics.createGeometryMask();
    contentContainer.setMask(contentMask);

    const sections = getAboutSections();
    const blockItems: Array<{
      kind: "heading" | "paragraph" | "spacer" | "link";
      obj?: Phaser.GameObjects.Text;
      extraBg?: Phaser.GameObjects.Rectangle;
      height?: number;
    }> = [];

    sections.forEach((section, idx) => {
      if (idx > 0) {
        blockItems.push({ kind: "spacer", height: 14 });
      }
      const heading = this.add
        .text(0, 0, section.heading, {
          fontSize: "14px",
          fontStyle: "bold",
          color: section.headingColor,
          fontFamily,
          resolution: 2,
        })
        .setOrigin(0, 0);
      contentContainer.add(heading);
      blockItems.push({ kind: "heading", obj: heading });

      section.paragraphs.forEach((para) => {
        const txt = this.add
          .text(0, 0, para, {
            fontSize: "13px",
            color: "#e2e8f0",
            lineSpacing: 5,
            fontFamily,
            resolution: 2,
            wordWrap: { width: 580, useAdvancedWrap: true },
          })
          .setOrigin(0, 0);
        contentContainer.add(txt);
        blockItems.push({ kind: "paragraph", obj: txt });
      });
    });

    blockItems.push({ kind: "spacer", height: 12 });
    const linkBg = this.add
      .rectangle(0, 0, 260, 40, 0x7f1d1d, 0.95)
      .setOrigin(0, 0)
      .setStrokeStyle(1.5, 0xf87171);
    const linkTxt = this.add
      .text(0, 0, `YOUTUBE: ${ABOUT_YOUTUBE_HANDLE} ↗`, {
        fontSize: "13px",
        fontStyle: "bold",
        color: "#fee2e2",
        fontFamily,
        resolution: 2,
      })
      .setOrigin(0.5);
    linkBg.setName("about-youtube-link").setInteractive({ useHandCursor: true });
    contentContainer.add([linkBg, linkTxt]);
    blockItems.push({ kind: "link", obj: linkTxt, extraBg: linkBg });

    overlay.add([
      bg,
      panelBg,
      scrollZone,
      contentContainer,
      scrollbarTrack,
      scrollbarThumb,
      headerBg,
      headerLine,
      title,
      versionBadge,
      closeXBg,
      closeXTxt,
      closeXHit,
      footerBg,
      footerLine,
      scrollHint,
      backBtn,
      backTxt,
      backHit,
    ]);

    const syncRectHitArea = (
      obj: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Zone,
      w: number,
      h: number,
    ) => {
      obj.setSize(w, h);
      if (obj.input?.hitArea instanceof Phaser.Geom.Rectangle) {
        obj.input.hitArea.setTo(0, 0, w, h);
      }
    };

    let metrics = aboutModalLayout(ResponsiveUtils.getSafeBounds(this));
    let scrollY = 0;
    let contentHeight = 0;
    let maxScroll = 0;
    let dragPointerId: number | null = null;
    let dragStartY = 0;
    let dragStartScrollY = 0;
    let dragMovedPx = 0;
    let linkPressStart: { x: number; y: number; scrollY: number } | null = null;
    let closed = false;

    const syncScrollVisuals = () => {
      scrollY = clampAboutScroll(scrollY, contentHeight, metrics.viewportHeight);
      contentContainer.setPosition(metrics.contentX, metrics.viewportTop - scrollY);
      const thumb = computeScrollbarThumb(
        scrollY,
        contentHeight,
        metrics.viewportHeight,
        metrics.scrollbarTrackTop,
        metrics.scrollbarTrackHeight,
      );
      scrollbarTrack.setVisible(thumb.visible);
      scrollbarThumb.setVisible(thumb.visible);
      if (thumb.visible) {
        scrollbarThumb.setPosition(metrics.scrollbarX, thumb.y).setSize(6, thumb.height);
      }
      scrollHint.setVisible(maxScroll > 4 && scrollY < maxScroll - 4);
      this.aboutScrollState = { open: !closed, scrollY, maxScroll };
    };

    const layout = () => {
      metrics = aboutModalLayout(ResponsiveUtils.getSafeBounds(this));

      panelBg.clear();
      panelBg.fillStyle(0x131a2e, 1);
      panelBg.fillRoundedRect(metrics.panelLeft, metrics.panelTop, metrics.panelW, metrics.panelH, 12);
      panelBg.lineStyle(3, 0xffd54a, 0.95);
      panelBg.strokeRoundedRect(metrics.panelLeft, metrics.panelTop, metrics.panelW, metrics.panelH, 12);

      headerBg.setPosition(metrics.panelLeft + 3, metrics.panelTop + 3);
      syncRectHitArea(headerBg, metrics.panelW - 6, metrics.headerH - 2);
      headerLine
        .setPosition(metrics.panelLeft + 16, metrics.panelTop + metrics.headerH)
        .setSize(metrics.panelW - 32, 2);

      title.setPosition(metrics.panelLeft + 24, metrics.headerCenterY);
      versionBadge.setPosition(title.x + title.width + 12, metrics.headerCenterY);

      closeXBg.setPosition(metrics.closeX, metrics.closeY);
      closeXTxt.setPosition(metrics.closeX, metrics.closeY);
      closeXHit.setPosition(metrics.closeX, metrics.closeY);
      syncRectHitArea(closeXHit, metrics.closeTouchSize, metrics.closeTouchSize);

      footerBg.setPosition(metrics.panelLeft + 3, metrics.panelTop + metrics.panelH - metrics.footerH);
      syncRectHitArea(footerBg, metrics.panelW - 6, metrics.footerH - 3);
      footerLine
        .setPosition(metrics.panelLeft + 16, metrics.panelTop + metrics.panelH - metrics.footerH)
        .setSize(metrics.panelW - 32, 1.5);

      backBtn
        .setPosition(metrics.cx, metrics.footerCenterY)
        .setSize(metrics.backBtnW, metrics.backBtnH);
      backTxt.setPosition(metrics.cx, metrics.footerCenterY);
      backHit.setPosition(metrics.cx, metrics.footerCenterY);
      syncRectHitArea(backHit, metrics.backBtnTouchW, metrics.backBtnTouchH);

      scrollHint.setPosition(metrics.panelLeft + metrics.panelW - 22, metrics.footerCenterY);

      scrollZone.setPosition(metrics.viewportLeft, metrics.viewportTop);
      syncRectHitArea(scrollZone, metrics.viewportWidth, metrics.viewportHeight);

      scrollbarTrack
        .setPosition(metrics.scrollbarX, metrics.scrollbarTrackTop)
        .setSize(6, metrics.scrollbarTrackHeight);

      // Update world-space clipping mask matching the exact scrollable viewport.
      maskGraphics.clear();
      maskGraphics.fillStyle(0xffffff, 1);
      maskGraphics.fillRect(
        metrics.viewportLeft - 2,
        metrics.viewportTop + 2,
        metrics.viewportWidth + 4,
        metrics.viewportHeight - 4,
      );

      // Reflow wrapped text blocks cleanly.
      let cursorY = 8;
      const wrapWidth = Math.max(200, metrics.contentWidth);
      for (const item of blockItems) {
        if (item.kind === "spacer") {
          cursorY += item.height ?? 10;
        } else if (item.kind === "heading" && item.obj) {
          item.obj.setPosition(0, cursorY);
          cursorY += item.obj.height + 6;
        } else if (item.kind === "paragraph" && item.obj) {
          item.obj.setWordWrapWidth(wrapWidth, true);
          item.obj.setPosition(0, cursorY);
          cursorY += item.obj.height + 8;
        } else if (item.kind === "link" && item.obj && item.extraBg) {
          const btnW = Math.min(280, wrapWidth);
          const btnH = 40;
          item.extraBg.setPosition(0, cursorY);
          syncRectHitArea(item.extraBg, btnW, btnH);
          item.obj.setPosition(btnW / 2, cursorY + btnH / 2);
          cursorY += btnH + 14;
        }
      }
      contentHeight = cursorY;
      maxScroll = Math.max(0, contentHeight - metrics.viewportHeight);
      syncScrollVisuals();
    };

    const viewportRect = () => ({
      left: metrics.viewportLeft,
      right: metrics.viewportRight,
      top: metrics.viewportTop,
      bottom: metrics.viewportBottom,
    });

    const onWheel = (
      _pointer: Phaser.Input.Pointer,
      _gameObjects: Phaser.GameObjects.GameObject[],
      _dx: number,
      dy: number,
    ) => {
      if (closed || maxScroll <= 0) return;
      scrollY += dy * 0.6;
      syncScrollVisuals();
    };

    const startDrag = (pointer: Phaser.Input.Pointer) => {
      if (closed || !isPointInViewport(pointer.x, pointer.y, viewportRect())) return;
      dragPointerId = pointer.id;
      dragStartY = pointer.y;
      dragStartScrollY = scrollY;
      dragMovedPx = 0;
    };

    const onPointerMove = (pointer: Phaser.Input.Pointer) => {
      if (closed || dragPointerId !== pointer.id || !pointer.isDown) return;
      const dy = dragStartY - pointer.y;
      dragMovedPx = Math.max(dragMovedPx, Math.abs(dy));
      if (maxScroll > 0) {
        scrollY = dragStartScrollY + dy;
        syncScrollVisuals();
      }
    };

    const onPointerUp = (pointer: Phaser.Input.Pointer) => {
      if (dragPointerId === pointer.id) {
        dragPointerId = null;
      }
    };

    const onKeyScroll = (event: KeyboardEvent) => {
      if (closed || maxScroll <= 0) return;
      const step = 48;
      const page = Math.max(96, metrics.viewportHeight - 28);
      if (event.key === "ArrowDown") {
        scrollY += step;
        syncScrollVisuals();
      } else if (event.key === "ArrowUp") {
        scrollY -= step;
        syncScrollVisuals();
      } else if (event.key === "PageDown") {
        scrollY += page;
        syncScrollVisuals();
      } else if (event.key === "PageUp") {
        scrollY -= page;
        syncScrollVisuals();
      } else if (event.key === "Home") {
        scrollY = 0;
        syncScrollVisuals();
      } else if (event.key === "End") {
        scrollY = maxScroll;
        syncScrollVisuals();
      }
    };

    scrollZone.on("pointerdown", startDrag);
    linkBg
      .on("pointerover", () => {
        if (isPointInViewport(this.input.activePointer.x, this.input.activePointer.y, viewportRect())) {
          linkBg.setFillStyle(0x991b1b, 1);
        }
      })
      .on("pointerout", () => {
        linkBg.setFillStyle(0x7f1d1d, 0.95);
        linkPressStart = null;
      })
      .on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (!isPointInViewport(pointer.x, pointer.y, viewportRect())) return;
        linkPressStart = { x: pointer.x, y: pointer.y, scrollY };
        startDrag(pointer);
      })
      .on("pointerup", (pointer: Phaser.Input.Pointer) => {
        const start = linkPressStart;
        linkPressStart = null;
        if (!start) return;
        if (!isPointInViewport(pointer.x, pointer.y, viewportRect())) return;
        const moved = Math.hypot(pointer.x - start.x, pointer.y - start.y);
        const scrolled = Math.abs(scrollY - start.scrollY);
        if (moved < 8 && scrolled < 8 && dragMovedPx < 8) {
          window.open(ABOUT_YOUTUBE_URL, "_blank", "noopener,noreferrer");
        }
      });

    const close = () => {
      if (closed) return;
      closed = true;
      this.aboutScrollState = { open: false, scrollY: 0, maxScroll: 0 };
      this.closeSettingsOverlay = undefined;
      this.scale.off(Phaser.Scale.Events.RESIZE, layout);
      this.input.off("wheel", onWheel);
      this.input.off("pointermove", onPointerMove);
      this.input.off("pointerup", onPointerUp);
      this.input.off("pointerupoutside", onPointerUp);
      this.input.keyboard?.off("keydown", onKeyScroll);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, close);
      contentContainer.clearMask(true);
      if (maskGraphics.active) maskGraphics.destroy();
      if (overlay.active) overlay.destroy();
    };

    closeXHit
      .on("pointerover", () => closeXBg.setFillStyle(0xd93829, 0.95))
      .on("pointerout", () => closeXBg.setFillStyle(0x1e293b, 0.95))
      .on("pointerdown", close);

    backHit
      .on("pointerover", () => backBtn.setFillStyle(0xc0392b))
      .on("pointerout", () => backBtn.setFillStyle(0xe74c3c))
      .on("pointerdown", close);

    this.closeSettingsOverlay = close;
    this.scale.on(Phaser.Scale.Events.RESIZE, layout);
    this.input.on("wheel", onWheel);
    this.input.on("pointermove", onPointerMove);
    this.input.on("pointerup", onPointerUp);
    this.input.on("pointerupoutside", onPointerUp);
    this.input.keyboard?.on("keydown", onKeyScroll);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, close);
    layout();
  }

  downloadSaveData() {
    // 1. Get data from local storage or current state
    window.UTLW.save(); // Ensure latest state is saved
    const saveData = localStorage.getItem(accountSession.storageKey);

    if (!saveData) {
      console.error("No save data found");
      return;
    }

    // 2. Create a Blob
    const blob = new Blob([saveData], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    // 3. Create invisible anchor and trigger download
    const a = document.createElement("a");
    a.href = url;
    a.download = `utlw_save_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();

    // 4. Cleanup
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    this.showSaveFeedback("SAVE EXPORTADO", "#6ee7b7");
  }

  private showSaveFeedback(message: string, color: string) {
    this.saveFeedback?.destroy();
    const safe = ResponsiveUtils.getSafeBounds(this);
    const txt = this.add.text(480, safe.bottom - 8, message, {
      color, fontSize: "12px", fontStyle: "bold", fontFamily: "system-ui",
    }).setOrigin(.5).setDepth(201);
    this.saveFeedback = txt;
    this.tweens.add({
      targets: txt, alpha: 0, delay: 1200, duration: 450,
      onComplete: () => {
        if (this.saveFeedback === txt) this.saveFeedback = undefined;
        txt.destroy();
      },
    });
  }

  triggerImportSave() {
    // 1. Create invisible file input
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.style.display = "none";
    document.body.appendChild(input);

    // 2. Listen for change
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event: any) => {
        try {
          const json = event.target.result;
          const parsed = JSON.parse(json);

          // Simple validation
          if (parsed.coins !== undefined && Array.isArray(parsed.characters)) {
            localStorage.setItem(accountSession.storageKey, json);

            this.showSaveFeedback("SAVE IMPORTADO", "#6ee7b7");

            setTimeout(() => {
              window.location.reload(); // Reload to apply new save state cleanly
            }, 1000);
          } else {
            throw new Error("Invalid Save File");
          }
        } catch (err) {
          console.error("Import Failed", err);
          this.showSaveFeedback("ARQUIVO INVÁLIDO", "#fca5a5");
        }
      };
      reader.readAsText(file);
      document.body.removeChild(input);
    };

    // 3. Trigger click
    input.click();
  }
}
