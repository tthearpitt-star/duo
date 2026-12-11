// The red-hoodie couple, built from primitives: oversized hoodie, baggy jeans, white sneakers.
// 'boy' has short messy waves, 'girl' has long waves. The only face mark is a mole on the upper left lip.
import * as T from 'three';
import { ball, mat, mesh, type Stage } from './stage';

const SKIN = 0xf8d2bf, HAIR = 0x1b1014, RED = 0xb01223, RED_DARK = 0x86101c, JEANS = 0x3d4f7a, JEANS_DARK = 0x2d3b60, SHOE = 0xf5f0f0, INK = 0x24120f;

export class Hero {
  root = new T.Group();
  private body = new T.Group();
  private head = new T.Group();
  private armL = new T.Group();
  private armR = new T.Group();
  private wandGroup = new T.Group();
  private tip?: T.Mesh;
  private skins: T.MeshLambertMaterial[] = [];
  private hands: T.Object3D[] = [];
  private bubble: T.Mesh;
  private ice = new T.Group();
  private bubbles = new T.Group();
  private pose = { lean: 0, lift: 0, raise: 0, push: 0, spin: 0, fall: 0 };
  private flash = 0;
  /** 0 = calm, 1 = scared (holding the spider), 2 = dancing */
  mood = 0;
  private forward: T.Vector3;
  private home: T.Vector3;
  private size: number;

  /** `ring` is the colour of the circle under the feet, so two identical characters can be told apart. */
  constructor(private stage: Stage, avatar: string, ring: number, position: T.Vector3, facing: number, wizard: boolean, scale = 1) {
    this.size = scale;
    const robot = avatar === '🤖';
    const girl = avatar === 'girl';
    const part = (c: number) => { const m = mat(c); this.skins.push(m); return m; };
    const skin = part(SKIN), hair = part(HAIR), red = part(RED), redDark = part(RED_DARK), jeans = part(JEANS), jeansDark = part(JEANS_DARK), shoe = part(SHOE);
    const ink = mat(INK), basic = (c: number, extra: T.MeshBasicMaterialParameters = {}) => new T.MeshBasicMaterial({ color: c, ...extra });

    const shadow = mesh(new T.CircleGeometry(0.78, 24), basic(0x000000, { transparent: true, opacity: 0.25, depthWrite: false }), 0, 0.02, 0, this.root);
    shadow.rotation.x = -Math.PI / 2;
    const base = mesh(new T.RingGeometry(0.74, 0.88, 36), basic(ring, { transparent: true, opacity: 0.9, depthWrite: false, side: T.DoubleSide }), 0, 0.035, 0, this.root);
    base.rotation.x = -Math.PI / 2;
    this.root.add(this.body);

    // Baggy jeans and chunky sneakers
    for (const s of [-1, 1]) {
      mesh(new T.CylinderGeometry(0.27, 0.39, 0.66, 16), jeans, s * 0.21, 0.4, 0, this.body);
      mesh(new T.CylinderGeometry(0.395, 0.405, 0.1, 16), jeansDark, s * 0.21, 0.13, 0, this.body);
      mesh(ball(0.3, 14), shoe, s * 0.21, 0.1, 0.16, this.body).scale.set(0.95, 0.5, 1.35);
    }
    // Oversized hoodie: body, hem, bunched hood, kangaroo pocket, drawstrings
    mesh(new T.CylinderGeometry(0.43, 0.54, 0.78, 22), red, 0, 1.0, 0, this.body);
    mesh(new T.TorusGeometry(0.53, 0.06, 8, 24), redDark, 0, 0.62, 0, this.body).rotation.x = Math.PI / 2;
    mesh(new T.TorusGeometry(0.34, 0.15, 10, 22), red, 0, 1.36, -0.02, this.body).rotation.x = Math.PI / 2;
    mesh(ball(0.36, 14), redDark, 0, 1.3, -0.3, this.body).scale.set(1.15, 0.8, 0.75);
    const pocket = mesh(new T.CylinderGeometry(0.525, 0.535, 0.26, 20, 1, true, -0.8, 1.6), new T.MeshLambertMaterial({ color: RED_DARK, side: T.DoubleSide }), 0, 0.82, 0, this.body);
    pocket.material = redDark.clone(); (pocket.material as T.MeshLambertMaterial).side = T.DoubleSide;
    for (const s of [-1, 1]) {
      const cord = mesh(new T.CylinderGeometry(0.014, 0.014, 0.34, 6), basic(0xf2e8e8), s * 0.11, 1.12, 0.455, this.body);
      cord.rotation.z = s * 0.05;
      mesh(new T.CylinderGeometry(0.022, 0.022, 0.06, 8), basic(0xbfc3cc), s * 0.115, 0.94, 0.455, this.body);
    }

    // Head
    this.head.position.y = 1.58;
    this.body.add(this.head);
    if (robot) {
      mesh(new T.BoxGeometry(0.95, 0.8, 0.8), part(0x9fb1c9), 0, 0, 0, this.head);
      mesh(new T.BoxGeometry(0.72, 0.34, 0.06), ink, 0, 0.04, 0.41, this.head);
      for (const s of [-1, 1]) mesh(ball(0.08), basic(0x59e0ff), s * 0.17, 0.05, 0.45, this.head);
      mesh(new T.CylinderGeometry(0.03, 0.03, 0.3), ink, 0, 0.55, 0, this.head);
    } else {
      mesh(ball(0.52, 24), skin, 0, 0, 0, this.head).scale.set(1.04, 0.98, 1);
      for (const s of [-1, 1]) {
        mesh(ball(0.09, 10), skin, s * 0.53, -0.02, -0.02, this.head);
        // Big dark eyes with highlights and a lash line
        mesh(ball(0.1, 14), ink, s * 0.19, -0.01, 0.455, this.head).scale.set(0.92, 1.22, 0.5);
        mesh(ball(0.03, 8), basic(0xffffff), s * 0.19 + 0.035, 0.045, 0.5, this.head);
        mesh(ball(0.017, 8), basic(0xffffff), s * 0.19 - 0.03, -0.045, 0.5, this.head);
        mesh(new T.TorusGeometry(0.105, girl ? 0.014 : 0.012, 6, 14, Math.PI), ink, s * 0.19, 0.0, 0.47, this.head);
        const brow = mesh(new T.CapsuleGeometry(girl ? 0.014 : 0.022, 0.12, 3, 6), hair, s * 0.2, girl ? 0.2 : 0.18, 0.43, this.head);
        brow.rotation.z = Math.PI / 2 + s * (girl ? -0.08 : 0.1);
        mesh(ball(0.09, 8), basic(0xff7f96, { transparent: true, opacity: 0.55 }), s * 0.31, -0.12, 0.405, this.head).scale.z = 0.3;
      }
      mesh(ball(0.035, 8), part(0xeeb09c), 0, -0.075, 0.515, this.head);
      const smile = mesh(new T.TorusGeometry(0.05, 0.011, 6, 14, Math.PI), basic(0xd9707a), 0, -0.17, 0.488, this.head);
      smile.rotation.z = Math.PI;
      // The one mole: upper left lip (the character's left, which is +x)
      mesh(ball(0.027, 8), basic(0x3a2019), 0.04, -0.153, 0.494, this.head).scale.z = 0.5;

      const wave = (x: number, y: number, z: number, r: number, sy = 1.15, tilt = 0) => {
        const h = mesh(ball(r, 9), hair, x, y, z, this.head);
        h.scale.set(1, sy, 0.9);
        h.rotation.z = tilt;
        return h;
      };
      const cap = mesh(new T.SphereGeometry(0.58, 24, 16, 0, Math.PI * 2, 0, Math.PI * (girl ? 0.54 : 0.5)), hair, 0, 0.03, -0.03, this.head);
      cap.rotation.x = girl ? -0.3 : -0.35;
      cap.scale.set(1.06, 1.02, 1.04);
      if (!girl) {
        // Short messy waves on top, with a fringe over the forehead
        ([[0, .58, .02, .17], [.27, .53, .08, .15], [-.27, .54, .08, .15], [.42, .38, .02, .14], [-.42, .38, .02, .14], [.12, .5, .32, .13], [-.16, .52, .3, .13], [0, .44, -.34, .17], [.33, .42, -.2, .14], [-.33, .43, -.2, .14]] as const)
          .forEach(([x, y, z, r], i) => wave(x, y, z, r, 1.15, (i % 3 - 1) * 0.3));
        ([[-.3, .3, .42, .1], [-.14, .33, .44, .11], [.04, .32, .45, .1], [.2, .31, .43, .11], [.34, .27, .39, .1]] as const)
          .forEach(([x, y, z, r], i) => { const h = wave(x, y, z, r, 1.3, i % 2 ? 0.25 : -0.25); h.scale.z = 0.55; });
        for (const s of [-1, 1]) wave(s * 0.5, 0.1, 0.04, 0.09, 1.5);
      } else {
        // Long waves behind and framing the face, with curtain bangs
        wave(0, -0.3, -0.26, 0.56, 1.6).scale.set(0.98, 1.6, 0.82);
        for (let i = 0; i < 6; i++) wave((i - 2.5) * 0.17, -1.0 - (i % 2) * 0.08, -0.28, 0.17, 1.3, (i % 2 ? 1 : -1) * 0.2);
        for (const s of [-1, 1]) {
          ([[.47, -.25, .26], [.5, -.55, .24], [.46, -.85, .22]] as const).forEach(([x, y, z], i) => wave(s * x, y, z, 0.15, 1.75, s * (i % 2 ? -0.12 : 0.12)));
          const curtain = wave(s * 0.3, 0.12, 0.4, 0.14, 1.9, -s * 0.35);
          curtain.scale.z = 0.5;
        }
        ([[-.1, .31, .44, .1], [.08, .32, .45, .1], [.02, .36, .42, .09]] as const).forEach(([x, y, z, r]) => { const h = wave(x, y, z, r, 1.2); h.scale.z = 0.55; });
        for (const [x, y, z, r] of [[0, .58, 0, .17], [.3, .52, .05, .15], [-.3, .52, .05, .15], [0, .45, -.34, .16]]) wave(x, y, z, r);
      }
    }

    // Sleeves: hands rest in the pocket until something happens
    for (const [arm, s] of [[this.armL, -1], [this.armR, 1]] as const) {
      arm.position.set(s * 0.5, 1.3, 0);
      mesh(ball(0.19, 12), red, 0, 0, 0, arm);
      mesh(new T.CapsuleGeometry(0.165, 0.34, 4, 12), red, 0, -0.27, 0, arm);
      mesh(new T.TorusGeometry(0.16, 0.04, 6, 14), redDark, 0, -0.5, 0, arm).rotation.x = Math.PI / 2;
      this.hands.push(mesh(ball(0.1, 10), skin, 0, -0.56, 0, arm));
      this.body.add(arm);
    }
    if (wizard) {
      // The wand only appears while casting
      this.wandGroup.position.set(0, -0.56, 0);
      this.armR.add(this.wandGroup);
      mesh(new T.CylinderGeometry(0.025, 0.04, 0.7, 6), mat(0x7a4a28), 0, -0.3, 0, this.wandGroup);
      this.tip = mesh(new T.OctahedronGeometry(0.11), basic(0xfff3a0), 0, -0.7, 0, this.wandGroup);
      this.wandGroup.visible = false;
    }
    this.bubble = mesh(new T.IcosahedronGeometry(1.25, 1), basic(0x8fe3ff, { wireframe: true, transparent: true, opacity: 0.55 }), 0, 1.1, 0, this.root);
    for (let i = 0; i < 6; i++) {
      const c = mesh(new T.OctahedronGeometry(0.17), mat(0xbfefff, { transparent: true, opacity: 0.85, emissive: 0x225577 }), Math.cos(i) * 0.62, 0.15, Math.sin(i) * 0.62, this.ice);
      c.scale.y = 2;
    }
    for (let i = 0; i < 5; i++) mesh(ball(0.09, 8), basic(0x9be84a, { transparent: true, opacity: 0.8 }), 0, 0, 0, this.bubbles);
    this.bubble.visible = this.ice.visible = this.bubbles.visible = false;
    this.root.add(this.ice, this.bubbles);

    this.root.scale.setScalar(scale * (girl ? 0.95 : 1));
    this.root.position.copy(position);
    this.root.rotation.y = facing;
    this.forward = new T.Vector3(Math.sin(facing), 0, Math.cos(facing));
    this.home = position.clone();
    stage.scene.add(this.root);
    stage.updates.push((time) => this.update(time, ring % 7));
  }

  get chest() { return this.home.clone().add(new T.Vector3(0, 1.05 * this.size, 0)); }
  get top() { return this.home.clone().add(new T.Vector3(0, 2.65 * this.size, 0)); }
  get wand() { return this.tip ? this.tip.getWorldPosition(new T.Vector3()) : this.chest; }

  private update(time: number, phase: number) {
    const p = this.pose, t = time + phase;
    const dance = this.mood === 2 ? Math.abs(Math.sin(t * 7)) : 0;
    const scared = this.mood === 1 ? 1 : 0;
    this.body.position.y = Math.sin(t * 2.2) * 0.035 + p.lift + dance * 0.3;
    this.body.position.x = scared * Math.sin(t * 40) * 0.035;
    this.body.rotation.x = p.lean - p.fall * 1.4;
    this.body.rotation.y = p.spin + (this.mood === 2 ? Math.sin(t * 3.5) * 0.5 : 0);
    this.root.position.copy(this.home).addScaledVector(this.forward, p.push * this.size);
    this.head.rotation.z = Math.sin(t * 1.3) * 0.05 + scared * Math.sin(t * 22) * 0.07;
    const wave = scared * (2.2 + Math.sin(t * 18) * 0.35) + (this.mood === 2 ? 2.4 + Math.sin(t * 9) * 0.4 : 0);
    // 1 = hands tucked in the pocket, 0 = arms free
    const tuck = Math.max(0, Math.min(1, 1 - wave * 0.5 - p.raise * 0.8));
    this.armR.rotation.x = -0.6 * tuck - p.raise;
    this.armR.rotation.z = -0.5 * tuck + 0.15 * (1 - tuck) + wave;
    this.armL.rotation.x = -0.6 * tuck;
    this.armL.rotation.z = 0.5 * tuck - 0.15 * (1 - tuck) - wave;
    // Hands disappear into the pocket until the arms come out
    this.hands.forEach((h) => (h.visible = tuck < 0.6));
    this.wandGroup.visible = !!this.tip && p.raise > 0.04;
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
