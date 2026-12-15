import { Container, Graphics, Sprite, Texture } from "pixi.js";
import type { EyeStyle, Outfit, StaffRole } from "../data/types";
import { fnv } from "./look";
import { getCustomOutfit, hasCharacterSprite, spriteTexture } from "./textures";

const OUT = 0x3b1e0e;
const LINE = { width: 1.4, color: OUT, alpha: 0.9 } as const;
const CHAR_SCALE = 0.54;
const ARM_REST = 0.14;
const LEG_Y = -28;

const hash = fnv;
let preloaded = false;

const ALL_CHAR_SPRITES = [
  "char_body_head", "char_body_torso", "char_body_arm_l", "char_body_arm_r", "char_body_leg_l", "char_body_leg_r",
  "char_face_happy", "char_face_smile_closed", "char_face_smirk", "char_face_excited",
  "char_face_sleepy", "char_face_wink", "char_face_glasses", "char_face_angry", "char_face_dreamy",
  "char_hair_chef", "char_hair_bob", "char_hair_braids",
  "char_outfit_chef", "char_outfit_cafe", "char_outfit_garden",
  "char_shoe_chef_l", "char_shoe_chef_r", "char_shoe_cafe_l", "char_shoe_cafe_r", "char_shoe_garden_l", "char_shoe_garden_r",
] as const;

const HAIR_FIT: Record<string, { width: number; ax: number; ay: number; y: number }> = {
  char_hair_chef: { width: 69, ax: 0.44, ay: 0.96, y: -1 },
  char_hair_bob: { width: 68, ax: 0.5, ay: 0.9, y: -1 },
  char_hair_braids: { width: 68, ax: 0.5, ay: 0.74, y: -1 },
};

export function preloadCharacterSprites() {
  if (preloaded) return;
  preloaded = true;
  for (const id of ALL_CHAR_SPRITES) spriteTexture(id);
}

export interface CharacterLook {
  role: StaffRole | null;
  outfit: Outfit;
  pants: string;
  skin: string;
  hair: string;
  seed: string;
  vip?: boolean;
}

export const lookKey = (l: CharacterLook) => {
  const o = l.outfit;
  return `${l.role}:${o.hat}:${o.shirt}:${o.color}:${o.hairStyle ?? ""}:${o.hairColor ?? ""}:${o.eyeStyle ?? ""}:${o.apronColor ?? ""}:${o.skinTone ?? ""}:${o.customOutfitId ?? ""}:${l.vip ? 1 : 0}:${l.seed}`;
};

type OutfitPreset = "chef" | "cafe" | "garden";

function pickOutfitPreset(look: CharacterLook, h: number): OutfitPreset {
  if (look.role === "CHEF" || look.outfit.hat === "chef") return "chef";
  if (look.role === "CLEANER") return "garden";
  if (look.role === "WAITER" || look.outfit.shirt === "apron" || look.outfit.shirt === "aodai") return "cafe";
  return h % 2 === 0 ? "cafe" : "garden";
}

function pickHairId(look: CharacterLook, preset: OutfitPreset, h: number): string {
  if (preset === "chef") return "char_hair_chef";
  const hs = look.outfit.hairStyle;
  if (hs === "pony" || hs === "bun" || hs === "curly") return "char_hair_braids";
  if (hs === "bob" || hs === "short") return "char_hair_bob";
  return (h >>> 2) % 2 === 0 ? "char_hair_bob" : "char_hair_braids";
}

function pickFaceId(look: CharacterLook, h: number): string {
  const style: EyeStyle | undefined = look.outfit.eyeStyle;
  if (style === "happy") return "char_face_smile_closed";
  if (style === "wink") return "char_face_wink";
  if (style === "lash") return "char_face_dreamy";
  if (look.role === "CHEF") return "char_face_happy";
  if (look.role === "ENTERTAINER") return "char_face_excited";
  const pool = ["char_face_happy", "char_face_excited", "char_face_smirk", "char_face_dreamy", "char_face_smile_closed"];
  return pool[(h >>> 4) % pool.length];
}

function bindFittedSprite(sp: Sprite, id: string, opts: { height?: number; width?: number }) {
  const apply = (tex: Texture) => {
    sp.texture = tex;
    sp.visible = true;
    if (opts.height && tex.height > 0) sp.scale.set(opts.height / tex.height);
    else if (opts.width && tex.width > 0) sp.scale.set(opts.width / tex.width);
  };
  const tex = spriteTexture(id, apply);
  if (tex) apply(tex);
  else sp.visible = false;
}

export class Chibi {
  root = new Container();
  shadow = new Graphics();
  body = new Container();

  legL = new Container();
  legR = new Container();
  torso = new Container();
  head = new Container();
  eyes = new Container();
  arm = new Container();
  tool = new Graphics();
  carry = new Graphics();
  private carryGroup = new Container();
  private carrySprite = new Sprite(Texture.EMPTY);

  private rig = new Container();
  private armLNode = new Container();
  private armRNode = new Container();
  private legLNode = new Container();
  private legRNode = new Container();
  private torsoNode = new Container();
  private headNode = new Container();
  private faceSprite = new Sprite(Texture.EMPTY);
  private defaultFaceId: string;
  private currentFaceId: string;

  key: string;
  readonly role: StaffRole | null;
  private carryKey = "";
  private blinkAt: number;
  private phase: number;

  constructor(look: CharacterLook, key = "") {
    preloadCharacterSprites();
    this.key = key;
    this.role = look.role;
    const h = hash(look.seed);
    this.phase = (h % 1000) / 160;
    this.blinkAt = 1.4 + (h % 400) / 100;

    const preset = pickOutfitPreset(look, h);
    const customOutfit = look.outfit.customOutfitId ? getCustomOutfit(look.outfit.customOutfitId) : undefined;
    const customOutfitSpId = customOutfit && hasCharacterSprite(`char_co_${customOutfit.id}_outfit`) ? `char_co_${customOutfit.id}_outfit` : null;
    const customHairSpId = customOutfit && hasCharacterSprite(`char_co_${customOutfit.id}_hair`) ? `char_co_${customOutfit.id}_hair` : null;
    const customShoeLSpId = customOutfit && hasCharacterSprite(`char_co_${customOutfit.id}_shoe_l`) ? `char_co_${customOutfit.id}_shoe_l` : null;
    const customShoeRSpId = customOutfit && hasCharacterSprite(`char_co_${customOutfit.id}_shoe_r`) ? `char_co_${customOutfit.id}_shoe_r` : null;
    const hairId = customHairSpId ?? pickHairId(look, preset, h);
    this.defaultFaceId = pickFaceId(look, h);
    this.currentFaceId = this.defaultFaceId;

    this.shadow.ellipse(0, 0, 11, 4.5).fill({ color: 0x3b1e0e, alpha: 0.22 });

    // Chân + giày chạm sát mặt sàn y = 0
    const legLSp = new Sprite(Texture.EMPTY);
    legLSp.anchor.set(0.56, 0.12);
    bindFittedSprite(legLSp, "char_body_leg_l", { height: 34 });

    const shoeLSp = new Sprite(Texture.EMPTY);
    shoeLSp.anchor.set(0.5, 0.88);
    shoeLSp.position.set(-2, 30);
    bindFittedSprite(shoeLSp, customShoeLSpId ?? `char_shoe_${preset}_l`, { height: preset === "garden" && !customShoeLSpId ? 16 : 13 });
    this.legLNode.addChild(legLSp, shoeLSp);
    this.legLNode.position.set(-5.5, LEG_Y);

    const legRSp = new Sprite(Texture.EMPTY);
    legRSp.anchor.set(0.44, 0.12);
    bindFittedSprite(legRSp, "char_body_leg_r", { height: 34 });

    const shoeRSp = new Sprite(Texture.EMPTY);
    shoeRSp.anchor.set(0.5, 0.88);
    shoeRSp.position.set(2, 30);
    bindFittedSprite(shoeRSp, customShoeRSpId ?? `char_shoe_${preset}_r`, { height: preset === "garden" && !customShoeRSpId ? 16 : 13 });
    this.legRNode.addChild(legRSp, shoeRSp);
    this.legRNode.position.set(5.5, LEG_Y);

    // 2 tay đặt đúng khớp vai để thò ra từ ống tay áo
    const armLSp = new Sprite(Texture.EMPTY);
    armLSp.anchor.set(0.84, 0.14);
    bindFittedSprite(armLSp, "char_body_arm_l", { height: 25 });
    this.armLNode.addChild(armLSp);
    this.armLNode.position.set(-12, -47);
    this.armLNode.rotation = -ARM_REST;

    const armRSp = new Sprite(Texture.EMPTY);
    armRSp.anchor.set(0.16, 0.14);
    bindFittedSprite(armRSp, "char_body_arm_r", { height: 25 });
    this.armRNode.addChild(armRSp);
    this.armRNode.position.set(12, -47);
    this.armRNode.rotation = ARM_REST;

    if (look.role === "CHEF") {
      this.tool.moveTo(0, 2).lineTo(2, -16).stroke({ width: 2.6, color: 0x9a5b2c, cap: "round" });
      this.tool.ellipse(2.5, -19, 4.2, 5.4).fill(0xc48045).stroke(LINE);
      this.tool.position.set(14, 18);
      this.armRNode.addChild(this.tool);
    } else if (look.role === "CLEANER") {
      this.tool.moveTo(0, 6).lineTo(4, -28).stroke({ width: 2.6, color: 0x92400e, cap: "round" });
      this.tool.poly([-2, 5, 7, 5, 9, 13, -4, 13]).fill(0xfacc15).stroke(LINE);
      this.tool.position.set(14, 18);
      this.armRNode.addChild(this.tool);
    } else if (look.vip) {
      this.tool.roundRect(-4, -5, 9, 11, 2).fill(0x7c2d12).stroke(LINE);
      this.tool.rect(-2.5, -3.5, 6, 8).fill(0xfef3c7);
      this.tool.position.set(14, 18);
      this.armRNode.addChild(this.tool);
    }

    // Thân + trang phục
    const torsoSp = new Sprite(Texture.EMPTY);
    torsoSp.anchor.set(0.5, 0.85);
    torsoSp.position.set(0, -10);
    bindFittedSprite(torsoSp, "char_body_torso", { height: 22 });

    const outfitSp = new Sprite(Texture.EMPTY);
    outfitSp.anchor.set(0.5, 0.52);
    outfitSp.position.set(0, -13);
    const outfitH = preset === "cafe" ? 42 : 46;
    bindFittedSprite(outfitSp, customOutfitSpId ?? `char_outfit_${preset}`, { height: customOutfitSpId ? 45 : outfitH });

    this.torsoNode.addChild(torsoSp, outfitSp);
    this.torsoNode.position.set(0, -27);

    // Đầu + Biểu cảm + Tóc
    const headSp = new Sprite(Texture.EMPTY);
    headSp.anchor.set(0.5, 0.9);
    bindFittedSprite(headSp, "char_body_head", { height: 43 });

    this.faceSprite.anchor.set(0.5, 0.5);
    this.faceSprite.position.set(0, -17);
    bindFittedSprite(this.faceSprite, this.defaultFaceId, { width: 23 });

    const hf = HAIR_FIT[hairId] ?? { width: 68, ax: 0.5, ay: 0.9, y: -1 };
    const hairSp = new Sprite(Texture.EMPTY);
    hairSp.anchor.set(hf.ax, hf.ay);
    hairSp.position.set(0, hf.y);
    bindFittedSprite(hairSp, hairId, { width: hf.width });

    this.headNode.addChild(headSp, this.faceSprite, hairSp);
    if (look.vip) {
      const crown = new Graphics();
      crown.poly([-10, -40, -11, -52, -5, -45, 0, -55, 5, -45, 11, -52, 10, -40]).fill(0xfacc15).stroke({ width: 1.4, color: 0xa16207 });
      crown.rect(-10, -42, 20, 3).fill(0xeab308);
      crown.circle(0, -44, 2).fill(0xe11d48);
      this.headNode.addChild(crown);
    }
    this.headNode.position.set(0, -53);

    this.rig.addChild(
      this.legLNode,
      this.legRNode,
      this.armLNode,
      this.armRNode,
      this.torsoNode,
      this.headNode,
    );
    this.rig.scale.set(CHAR_SCALE);

    this.carrySprite.anchor.set(0.5, 0.68);
    this.carrySprite.visible = false;
    this.carryGroup.addChild(this.carry, this.carrySprite);
    this.body.addChild(this.rig, this.carryGroup);
    this.root.addChild(this.shadow, this.body);
  }

  private setFace(id: string) {
    if (this.currentFaceId === id) return;
    this.currentFaceId = id;
    bindFittedSprite(this.faceSprite, id, { width: 23 });
  }

  setCarry(
    key: string,
    draw: (g: Graphics) => void,
    sprite?: { tex: Texture; x: number; y: number; size: number } | null
  ) {
    if (key === this.carryKey) return;
    this.carryKey = key;
    this.carry.clear();
    if (key) draw(this.carry);
    if (sprite) {
      this.carrySprite.texture = sprite.tex;
      this.carrySprite.position.set(sprite.x, sprite.y);
      this.carrySprite.width = sprite.size;
      this.carrySprite.height = sprite.size;
      this.carrySprite.visible = true;
    } else {
      this.carrySprite.visible = false;
    }
  }

  animate(
    time: number,
    s: { walking: boolean; sitting: boolean; waving: boolean; stirring: boolean; sweeping: boolean; trayUp: boolean; asleep: boolean }
  ) {
    const t = time + this.phase;

    this.setFace(s.asleep ? "char_face_sleepy" : this.defaultFaceId);
    const cycle = t % (this.blinkAt + 2.4);
    const blinkScale = !s.asleep && cycle < 0.11 ? 0.16 : 1;
    const baseFaceScaleX = Math.abs(this.faceSprite.scale.x) || 1;
    this.faceSprite.scale.y = baseFaceScaleX * blinkScale;

    // Reset vị trí chân mặc định trước khi tính frame
    this.legLNode.y = LEG_Y;
    this.legRNode.y = LEG_Y;
    this.legLNode.scale.set(1, 1);
    this.legRNode.scale.set(1, 1);
    this.rig.rotation = 0;

    let sx = 1;
    let sy = 1;

    if (s.walking) {
      const step = Math.sin(t * 9.5);
      const liftL = Math.max(0, step);
      const liftR = Math.max(0, -step);
      const bounce = Math.abs(step);

      // Bước dọc luân phiên cho góc chính diện (không xoạc chữ V)
      this.legLNode.y = LEG_Y - liftL * 5.5;
      this.legRNode.y = LEG_Y - liftR * 5.5;
      this.legLNode.scale.set(1, 1 - liftL * 0.14);
      this.legRNode.scale.set(1, 1 - liftR * 0.14);
      this.legLNode.rotation = -0.05 + step * 0.05;
      this.legRNode.rotation = 0.05 + step * 0.05;

      this.armLNode.rotation = -ARM_REST + step * 0.16;
      this.armRNode.rotation = s.trayUp ? -1.8 : ARM_REST + step * 0.16;
      this.torsoNode.rotation = step * 0.04;
      this.headNode.rotation = Math.sin(t * 9.5 - 0.5) * 0.05;
      this.headNode.y = -53 + bounce * 1;
      this.rig.rotation = step * 0.045;
      this.rig.y = -bounce * 2.5;
      sx = 1 - bounce * 0.025;
      sy = 1 + bounce * 0.03;
      this.body.rotation = 0;
    } else if (s.sitting) {
      const breath = Math.sin(t * 2.6);
      this.legLNode.rotation = -0.08;
      this.legRNode.rotation = 0.08;
      this.armLNode.rotation = -ARM_REST + breath * 0.03;
      this.armRNode.rotation = ARM_REST - breath * 0.03;
      this.torsoNode.rotation = 0;
      this.headNode.rotation = s.asleep ? 0.2 : Math.sin(t * 2.0) * 0.035;
      this.headNode.y = -53 + breath * 0.7;
      this.rig.y = 3;
      this.body.rotation = 0;
    } else if (s.waving) {
      const w = Math.sin(t * 9);
      const hop = Math.abs(Math.sin(t * 4.5));
      this.legLNode.rotation = -0.04;
      this.legRNode.rotation = 0.04;
      this.armLNode.rotation = -ARM_REST;
      this.armRNode.rotation = -1.6 + w * 0.35;
      this.torsoNode.rotation = Math.sin(t * 4.5) * 0.06;
      this.headNode.rotation = Math.sin(t * 4.5 - 0.4) * 0.07;
      this.headNode.y = -53 - hop * 1.2;
      this.rig.y = -hop * 3;
      this.body.rotation = 0;
    } else if (s.stirring) {
      const chop = Math.sin(t * 12);
      const pulse = Math.abs(chop);
      this.legLNode.rotation = -0.04;
      this.legRNode.rotation = 0.04;
      this.armLNode.rotation = -0.05 + chop * 0.12;
      this.armRNode.rotation = -0.45 + chop * 0.32;
      this.torsoNode.rotation = 0.03 + chop * 0.04;
      this.headNode.rotation = 0.05 + Math.sin(t * 12 - 0.5) * 0.04;
      this.headNode.y = -53 + pulse * 1;
      this.rig.y = -pulse * 1.8;
      this.body.rotation = 0;
    } else if (s.sweeping) {
      const sw = Math.sin(t * 8.5);
      this.legLNode.rotation = -0.04;
      this.legRNode.rotation = 0.04;
      this.armLNode.rotation = -0.05 + sw * 0.22;
      this.armRNode.rotation = 0.05 + sw * 0.24;
      this.torsoNode.rotation = sw * 0.06;
      this.headNode.rotation = sw * 0.04;
      this.headNode.y = -53;
      this.rig.y = -Math.abs(sw) * 1.5;
      this.body.rotation = 0;
    } else {
      const breath = Math.sin(t * 3.0);
      this.legLNode.rotation = -0.04;
      this.legRNode.rotation = 0.04;
      this.armLNode.rotation = -ARM_REST + breath * 0.05;
      this.armRNode.rotation = s.trayUp ? -1.8 : ARM_REST - breath * 0.05;
      this.torsoNode.rotation = Math.sin(t * 1.6) * 0.02;
      this.headNode.rotation = s.asleep ? 0.2 : Math.sin(t * 1.6 - 0.5) * 0.04;
      this.headNode.y = -53 + breath * 0.9;
      this.rig.y = -breath * 1.0;
      sx = 1 + breath * 0.015;
      sy = 1 - breath * 0.015;
      this.body.rotation = 0;
    }

    this.rig.scale.set(CHAR_SCALE * sx, CHAR_SCALE * sy);
    this.tool.rotation = s.stirring ? Math.sin(t * 12) * 0.25 : 0;
    this.carryGroup.position.set(s.trayUp ? -2 : 2, s.trayUp ? -32 : 0);
  }
}
