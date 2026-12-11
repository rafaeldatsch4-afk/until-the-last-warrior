import Phaser from "phaser";
import type BattleScene from "../scenes/BattleScene";
import { getAttackSocket } from "../sprites/CombatPoses";
import { freshGear5Ribbon, isGear5RibbonForm, stepGear5Ribbon, type Gear5RibbonState } from "../utils/Gear5RibbonMotion";

export const GEAR5_RIBBON_TEXTURE = "luffy-gear5-ribbon";

export function installLuffyGear5Ribbon(scene:BattleScene) {
  if (!scene.textures.exists(GEAR5_RIBBON_TEXTURE)) return;
  const paired = new Map<Phaser.GameObjects.Sprite, {
    state:Gear5RibbonState; x:number; image:Phaser.GameObjects.Image;
  }>();
  const update = (_time:number, delta:number) => {
    for (const sprite of [scene.player,scene.enemy]) {
      if (!sprite?.active || !sprite.visible || sprite.alpha <= 0 || !isGear5RibbonForm(sprite.texture.key)) {
        const stale=paired.get(sprite);
        if (stale) { stale.image.destroy(); paired.delete(sprite); }
        continue;
      }
      let fx=paired.get(sprite);
      if (!fx) {
        fx={state:freshGear5Ribbon(),x:sprite.x,
          image:scene.add.image(sprite.x,sprite.y,GEAR5_RIBBON_TEXTURE,0)
            .setOrigin(.5,.56).setName("luffy-gear5-ribbon")};
        paired.set(sprite,fx);
      }
      const facing=sprite.flipX?-1:1;
      const frame=sprite.anims.currentAnim?.key ?? "";
      const pose = stepGear5Ribbon(fx.state,delta,sprite.x-fx.x,facing,frame.endsWith("_walk"));
      // Use the torso socket after Phaser applies frame origin and mirroring,
      // so a direction change or contact-corrected stride cannot leave clouds behind.
      const anchor = getAttackSocket(sprite,[96,72]);
      const scaleX=Math.abs(sprite.scaleX), scaleY=Math.abs(sprite.scaleY);
      fx.image.setFrame(pose.cel).setFlipX(sprite.flipX)
        .setPosition(anchor.x+pose.x,anchor.y+pose.y)
        .setDisplaySize(73*scaleX*pose.width,38*scaleY*pose.height)
        .setAngle(pose.angle+sprite.angle)
        .setDepth(sprite.depth-.08)
        .setAlpha(pose.alpha*sprite.alpha);
      fx.x=sprite.x;
      fx.state=pose;
    }
  };
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE,update);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE,update);
    paired.forEach(fx=>fx.image.destroy());
    paired.clear();
  });
}
