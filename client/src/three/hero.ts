// Original chunky characters built from primitives. The chosen avatar decides colours, ears and face.
import * as T from 'three';
import { ball, mat, mesh, type Stage } from './stage';

type Ears = 'point' | 'round' | 'long' | 'floppy' | 'none' | 'horn';
interface Look { fur: number; belly: number; ear: Ears; earColor?: number; patches?: number; beak?: number; topEyes?: boolean }
const LOOKS: Record<string, Look> = {
  '🦊': { fur: 0xf47a2a, belly: 0xfff1e0, ear: 'point', earColor: 0x5a2a14 },
  '🐼': { fur: 0xf6f6f6, belly: 0xffffff, ear: 'round', earColor: 0x222226, patches: 0x222226 },
  '🐸': { fur: 0x62c25a, belly: 0xd9f5b4, ear: 'none', topEyes: true },
  '🐯': { fur: 0xffa53a, belly: 0xfff0d5, ear: 'round', earColor: 0x3a2410 },
  '🐰': { fur: 0xf3e8ee, belly: 0xffffff, ear: 'long', earColor: 0xffa9c4 },
  '🐨': { fur: 0x9aa7b8, belly: 0xe6ebf2, ear: 'round', earColor: 0x75829a },
  '🦄': { fur: 0xfaf0ff, belly: 0xffffff, ear: 'horn', earColor: 0xffd24a },
  '🐙': { fur: 0xe8607a, belly: 0xffb3c0, ear: 'none' },
  '🐧': { fur: 0x2c3350, belly: 0xffffff, ear: 'none', beak: 0xffb02e },
  '🐱': { fur: 0xffc873, belly: 0xfff3dd, ear: 'point', earColor: 0xe89a4a },
  '🐶': { fur: 0xc98d57, belly: 0xf7e3c8, ear: 'floppy', earColor: 0x7a4a28 },
  '🐵': { fur: 0x8a5a3b, belly: 0xf0cfa8, ear: 'round', earColor: 0xf0cfa8 },
  '🤖': { fur: 0x9fb1c9, belly: 0x59e0ff, ear: 'none' },
};

export class Hero {
  root = new T.Group();
  private body = new T.Group();
  private head = new T.Group();
  private armL = new T.Group();
  private armR = new T.Group();
  private tip?: T.Mesh;
  private skins: T.MeshLambertMaterial[] = [];
  private bubble: T.Mesh;
  private ice = new T.Group();
  private bubbles = new T.Group();
  private pose = { lean: 0, lift: 0, raise: 0, push: 0, spin: 0, fall: 0 };
  private flash = 0;
  /** 0 = calm, 1 = scared (holding the spider), 2 = dancing */
  mood = 0;
  private forward: T.Vector3;

  constructor(private stage: Stage, avatar: string, robe: number, position: T.Vector3, facing: number, wizard: boolean) {
    const look = LOOKS[avatar] ?? LOOKS['🦊'];
    const robot = avatar === '🤖';
    const skin = (c: number) => { const m = mat(c); this.skins.push(m); return m; };
    const fur = skin(look.fur), belly = skin(look.belly), cloth = skin(robe), dark = mat(0x17121f), white = mat(0xffffff);
    const ear = skin(look.earColor ?? look.fur);

    const shadow = mesh(new T.CircleGeometry(0.7, 24), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }), 0, 0.02, 0, this.root);
    shadow.rotation.x = -Math.PI / 2;
    this.root.add(this.body);
    for (const s of [-1, 1]) mesh(ball(0.19), dark, s * 0.22, 0.14, 0.08, this.body).scale.set(1, 0.75, 1.4);
    mesh(new T.CylinderGeometry(0.28, wizard ? 0.58 : 0.45, 0.8, 16), cloth, 0, 0.65, 0, this.body);
    mesh(ball(0.3), belly, 0, 0.78, 0.17, this.body).scale.set(0.85, 1.05, 0.7);

    this.head.position.y = 1.48;
    this.body.add(this.head);
    if (robot) {
      mesh(new T.BoxGeometry(0.95, 0.8, 0.8), fur, 0, 0, 0, this.head);
      mesh(new T.BoxGeometry(0.72, 0.34, 0.06), dark, 0, 0.04, 0.41, this.head);
      for (const s of [-1, 1]) mesh(ball(0.08), new T.MeshBasicMaterial({ color: look.belly }), s * 0.17, 0.05, 0.45, this.head);
      mesh(new T.CylinderGeometry(0.03, 0.03, 0.3), dark, 0, 0.55, 0, this.head);
    } else {
      mesh(ball(0.52, 20), fur, 0, 0, 0, this.head);
      mesh(ball(0.27), belly, 0, -0.16, 0.34, this.head).scale.set(1.25, 0.8, 0.85);
      for (const s of [-1, 1]) {
        const y = look.topEyes ? 0.46 : 0.06, z = look.topEyes ? 0.28 : 0.44;
        if (look.patches) mesh(ball(0.15), mat(look.patches), s * 0.2, y - 0.01, z - 0.05, this.head).scale.set(1, 1.25, 0.6);
        if (look.topEyes) mesh(ball(0.2), fur, s * 0.25, 0.42, 0.2, this.head);
        mesh(ball(0.105), white, s * 0.2, y, z + 0.02, this.head);
        mesh(ball(0.062), dark, s * 0.19, y, z + 0.1, this.head);
        mesh(ball(0.02, 8), new T.MeshBasicMaterial({ color: 0xffffff }), s * 0.17, y + 0.03, z + 0.16, this.head);
        mesh(ball(0.08), mat(0xff8fa8), s * 0.34, -0.12, 0.38, this.head).scale.z = 0.35;
      }
      if (look.beak) { const b = mesh(new T.ConeGeometry(0.13, 0.28, 10), skin(look.beak), 0, -0.1, 0.62, this.head); b.rotation.x = Math.PI / 2; }
      else mesh(ball(0.06), dark, 0, -0.08, 0.58, this.head);
    }
    for (const s of [-1, 1]) {
      if (look.ear === 'point') { const e = mesh(new T.ConeGeometry(0.19, 0.45, 10), ear, s * 0.36, 0.42, 0, this.head); e.rotation.z = -s * 0.45; }
      if (look.ear === 'round') mesh(ball(0.19), ear, s * 0.42, 0.38, 0, this.head);
      if (look.ear === 'long') { const e = mesh(new T.CapsuleGeometry(0.11, 0.55, 4, 10), ear, s * 0.22, 0.75, -0.08, this.head); e.rotation.z = -s * 0.18; }
      if (look.ear === 'floppy') { const e = mesh(new T.CapsuleGeometry(0.13, 0.32, 4, 10), ear, s * 0.54, 0.02, 0, this.head); e.rotation.z = s * 0.35; }
    }
    if (look.ear === 'horn') mesh(new T.ConeGeometry(0.09, 0.55, 8), ear, 0, 0.5, 0.34, this.head).rotation.x = 0.5;
    if (wizard) {
      const hat = new T.Group();
      hat.position.set(0, 0.4, -0.08);
      hat.rotation.x = -0.18;
      mesh(new T.CylinderGeometry(0.62, 0.62, 0.06, 22), cloth, 0, 0, 0, hat);
      mesh(new T.ConeGeometry(0.4, 0.82, 18), cloth, 0, 0.43, 0, hat);
      mesh(new T.CylinderGeometry(0.39, 0.41, 0.1, 18), mat(0xffd24a), 0, 0.09, 0, hat);
      this.head.add(hat);
    }
    for (const [arm, s] of [[this.armL, -1], [this.armR, 1]] as const) {
      arm.position.set(s * 0.36, 0.98, 0);
      mesh(new T.CapsuleGeometry(0.11, 0.34, 4, 10), cloth, s * 0.08, -0.22, 0, arm);
      mesh(ball(0.13), fur, s * 0.12, -0.47, 0, arm);
      this.body.add(arm);
    }
    if (wizard) {
      const wand = mesh(new T.CylinderGeometry(0.03, 0.045, 0.7, 6), mat(0x7a4a28), 0.14, -0.47, 0.28, this.armR);
      wand.rotation.x = Math.PI / 2;
      this.tip = mesh(new T.OctahedronGeometry(0.11), new T.MeshBasicMaterial({ color: 0xfff3a0 }), 0.14, -0.47, 0.68, this.armR);
    }
    this.bubble = mesh(new T.IcosahedronGeometry(1.25, 1), new T.MeshBasicMaterial({ color: 0x8fe3ff, wireframe: true, transparent: true, opacity: 0.55 }), 0, 1.1, 0, this.root);
    for (let i = 0; i < 6; i++) {
      const c = mesh(new T.OctahedronGeometry(0.17), mat(0xbfefff, { transparent: true, opacity: 0.85, emissive: 0x225577 }), Math.cos(i) * 0.62, 0.15, Math.sin(i) * 0.62, this.ice);
      c.scale.y = 2;
    }
    for (let i = 0; i < 5; i++) mesh(ball(0.09, 8), new T.MeshBasicMaterial({ color: 0x9be84a, transparent: true, opacity: 0.8 }), 0, 0, 0, this.bubbles);
    this.bubble.visible = this.ice.visible = this.bubbles.visible = false;
    this.root.add(this.ice, this.bubbles);

    this.root.position.copy(position);
    this.root.rotation.y = facing;
    this.forward = new T.Vector3(Math.sin(facing), 0, Math.cos(facing));
    this.home = position.clone();
    stage.scene.add(this.root);
    stage.updates.push((time) => this.update(time, robe % 7));
  }

  private home: T.Vector3;
  get chest() { return this.home.clone().add(new T.Vector3(0, 1.05, 0)); }
  get top() { return this.home.clone().add(new T.Vector3(0, 2.65, 0)); }
  get wand() { return this.tip ? this.tip.getWorldPosition(new T.Vector3()) : this.chest; }

  private update(time: number, phase: number) {
    const p = this.pose, t = time + phase;
    const dance = this.mood === 2 ? Math.abs(Math.sin(t * 7)) : 0;
    const scared = this.mood === 1 ? 1 : 0;
    this.body.position.y = Math.sin(t * 2.2) * 0.035 + p.lift + dance * 0.3;
    this.body.position.x = scared * Math.sin(t * 40) * 0.035;
    this.body.rotation.x = p.lean - p.fall * 1.4;
    this.body.rotation.y = p.spin + (this.mood === 2 ? Math.sin(t * 3.5) * 0.5 : 0);
    this.root.position.copy(this.home).addScaledVector(this.forward, p.push);
    this.head.rotation.z = Math.sin(t * 1.3) * 0.05 + scared * Math.sin(t * 22) * 0.07;
    const wave = scared * (2.2 + Math.sin(t * 18) * 0.35) + (this.mood === 2 ? 2.4 + Math.sin(t * 9) * 0.4 : 0);
    this.armL.rotation.z = -0.15 - wave;
    this.armR.rotation.z = 0.15 + wave;
    this.armR.rotation.x = -p.raise;
    if (this.tip) { this.tip.rotation.y = t * 3; this.tip.scale.setScalar(1 + p.raise * 0.7 + Math.sin(t * 5) * 0.12); }
    this.bubble.rotation.y = t * 0.7;
    this.flash = Math.max(0, this.flash - 0.03);
    for (const m of this.skins) m.emissive.setRGB(this.flash, this.flash * 0.1, this.flash * 0.1);
    this.bubbles.children.forEach((b, i) => {
      const k = (time * 0.6 + i / 5) % 1;
      b.position.set(Math.sin(i * 2.4) * 0.55, 0.5 + k * 1.7, Math.cos(i * 2.4) * 0.55);
      b.scale.setScalar(1 - k * 0.6);
    });
  }

  status(shield: number, chilled: boolean, poisoned: boolean) {
    this.bubble.visible = shield > 0;
    this.ice.visible = chilled;
    this.bubbles.visible = poisoned;
  }
  private set(key: keyof Hero['pose'], length: number, curve: (k: number) => number) {
    this.stage.tween(length, (k) => (this.pose[key] = curve(k)));
  }
  cast(strong = false) {
    this.set('raise', 0.55, (k) => Math.sin(k * Math.PI) * 2.2);
    this.set('lean', 0.55, (k) => (k < 0.35 ? -k : Math.sin(((k - 0.35) / 0.65) * Math.PI) * 0.35));
    this.set('push', 0.55, (k) => Math.sin(k * Math.PI) * (strong ? 0.8 : 0.45));
    if (strong) this.set('lift', 0.55, (k) => Math.sin(k * Math.PI) * 0.5);
  }
  hit(strong = false) {
    this.flash = 1;
    this.set('push', 0.5, (k) => -Math.sin(k * Math.PI) * (strong ? 0.8 : 0.4));
    this.set('lean', 0.5, (k) => -Math.sin(k * Math.PI) * (strong ? 0.7 : 0.4));
  }
  cheer() { this.set('lift', 0.7, (k) => Math.sin(k * Math.PI) * 0.45); this.set('spin', 0.7, (k) => (k < 1 ? k * Math.PI * 2 : 0)); }
  die() { this.set('fall', 0.8, (k) => k * k); this.set('lift', 0.8, (k) => k * 0.25); }
  stand() { Object.assign(this.pose, { fall: 0, lift: 0 }); }
}
