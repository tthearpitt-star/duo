// A small 3D stage: renderer, themed scenery, tweens and particles. No downloaded models or textures.
import * as T from 'three';
import type { Theme } from './themes';

export const mat = (color: number, extra: T.MeshLambertMaterialParameters = {}) => new T.MeshLambertMaterial({ color, ...extra });
export const mesh = (geo: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, parent?: T.Object3D) => {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  parent?.add(o);
  return o;
};
export const ball = (r: number, detail = 14) => new T.SphereGeometry(r, detail, Math.max(8, detail - 4));

function dispose(o: T.Object3D) {
  o.traverse((c) => {
    const m = c as T.Mesh;
    m.geometry?.dispose();
    for (const x of [m.material].flat()) { (x as T.SpriteMaterial | undefined)?.map?.dispose(); x?.dispose(); }
  });
}

interface Tween { t: number; length: number; step(k: number): void; done?(): void }

export class Stage {
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(38, 1, 0.1, 100);
  /** Called every frame with elapsed seconds and the frame delta. */
  updates: ((time: number, dt: number) => void)[] = [];
  private renderer: T.WebGLRenderer;
  private tweens: Tween[] = [];
  private scenery = new T.Group();
  private air?: T.Points;
  private fall = 1;
  private frame = 0;
  private last = performance.now();
  private time = 0;
  private quake = 0;
  private home = new T.Vector3();
  private look = new T.Vector3();
  private observer: ResizeObserver;
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Places where scenery must not be put (the arena, or the road in Yeet). */
  keepClear: (x: number, z: number) => boolean = (x, z) => Math.hypot(x, z) < 5.4;
  /** Places where small ground details (flowers, rocks) must not be put. */
  detailClear: (x: number, z: number) => boolean = (x, z) => Math.hypot(x, z) < 1;
  private clouds: { o: T.Object3D; speed: number }[] = [];
  hemi = new T.HemisphereLight(0xffffff, 0x443366, 1.7);
  sun = new T.DirectionalLight(0xfff0dd, 1.6);

  constructor(private host: HTMLElement, private framing: { width: number; height: number; look: [number, number, number]; tilt: number }) {
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    host.appendChild(this.renderer.domElement);
    this.sun.position.set(3, 8, 5);
    this.scene.add(this.hemi, this.sun, this.scenery);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.updates.push((_t, dt) => { for (const c of this.clouds) { c.o.position.x += c.speed * dt; if (c.o.position.x > 36) c.o.position.x = -36; } });
    this.loop();
  }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Pull back far enough that the whole action fits on narrow and short screens alike.
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const dist = Math.max(this.framing.height / 2 / tan, this.framing.width / 2 / (tan * this.camera.aspect));
    this.look.set(...this.framing.look);
    this.home.set(0, Math.sin(this.framing.tilt) * dist, Math.cos(this.framing.tilt) * dist).add(this.look);
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    for (const tw of this.tweens.slice()) {
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.length);
      tw.step(k);
      if (k >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.done?.(); }
    }
    this.updates.forEach((u) => u(this.time, dt));
    if (this.air) {
      const p = this.air.geometry.attributes.position as T.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) + this.fall * dt * (0.25 + (i % 5) * 0.08);
        if (y > 7) y = 0; if (y < 0) y = 7;
        p.setY(i, y);
      }
      p.needsUpdate = true;
    }
    this.quake = Math.max(0, this.quake - dt * 1.6);
    const j = this.calm ? 0 : this.quake * this.quake;
    this.camera.position.copy(this.home);
    this.camera.position.x += (Math.random() - 0.5) * j;
    this.camera.position.y += (Math.random() - 0.5) * j;
    this.camera.lookAt(this.look);
    this.renderer.render(this.scene, this.camera);
  };

  shake(power: number) { this.quake = Math.max(this.quake, power); }
  tween(length: number, step: (k: number) => void, done?: () => void) { this.tweens.push({ t: 0, length, step, done }); }
  later(seconds: number, fn: () => void) { this.tween(Math.max(0.001, seconds), () => {}, fn); }
  remove(o: T.Object3D) { this.scene.remove(o); dispose(o); }

  private spot(): [number, number, number, number] {
    for (let n = 0; n < 40; n++) {
      // Most details go where the camera looks; the rest scatter further out.
      const wide = Math.random() < 0.3;
      const x = (Math.random() - 0.5) * (wide ? 34 : 9), z = wide ? -20 + Math.random() * 29 : -5 + Math.random() * 9;
      if (!this.detailClear(x, z)) return [x, z, 0.7 + Math.random() * 0.9, Math.random() * 6.28];
    }
    return [40, -40, 1, 0];
  }

  /** Many copies of one small thing in a single draw call. */
  private inst(spots: [number, number, number, number][], geo: T.BufferGeometry, material: T.Material, lift: number, colors?: number[], flat = false, stretch = 1) {
    const im = new T.InstancedMesh(geo, material, spots.length);
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(), c = new T.Color();
    spots.forEach(([x, z, k, ry], i) => {
      e.set(flat ? -Math.PI / 2 : 0, flat ? 0 : ry, flat ? ry : 0);
      q.setFromEuler(e);
      p.set(x, flat ? 0.025 : lift * k * stretch, z);
      s.set(k, k * stretch, k);
      im.setMatrixAt(i, m.compose(p, q, s));
      if (colors) im.setColorAt(i, c.setHex(colors[i % colors.length]));
    });
    this.scenery.add(im);
    return im;
  }

  private decorate(theme: Theme) {
    const spots = Array.from({ length: 110 }, () => this.spot());
    const shifted = spots.map(([x, z, k, r]) => [x + 0.45, z + 0.3, k, r] as [number, number, number, number]);
    const d = theme.detail;
    if (d === 'flowers') {
      this.inst(spots, new T.CylinderGeometry(0.012, 0.012, 0.28, 4), mat(0x3f9b5a), 0.14);
      this.inst(spots, ball(0.075, 8), mat(0xffffff), 0.3, [0xff8fb3, 0xffe066, 0xffffff, 0xc9a7ff, 0xffa95c]);
      this.inst(shifted, new T.ConeGeometry(0.1, 0.32, 5), mat(0x2f8f55), 0.16);
    }
    if (d === 'rocks') {
      this.inst(spots, new T.DodecahedronGeometry(0.3, 0), mat(0xffffff), 0.3, [0x3a2a33, 0x4a343c, 0x2a1f26], false, 0.6);
      this.inst(spots.slice(0, 16), new T.CircleGeometry(0.6, 12), new T.MeshBasicMaterial({ color: 0xff7b2e }), 0, undefined, true);
    }
    if (d === 'snow') {
      this.inst(spots, ball(0.4, 8), mat(0xffffff), 0.4, undefined, false, 0.5);
      this.inst(spots.slice(0, 34), new T.OctahedronGeometry(0.18), mat(0xbfe9ff, { emissive: 0x123a55 }), 0.5, undefined, false, 2.2);
    }
    if (d === 'sprinkles') {
      this.inst(spots, new T.CapsuleGeometry(0.025, 0.16, 2, 4).rotateZ(Math.PI / 2), mat(0xffffff), 0.04, [0xff4d8d, 0x66d9ff, 0xffe066, 0x8cf28c, 0xb794ff]);
      this.inst(spots.slice(0, 40), new T.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffffff), 0, [0xff8fb3, 0x8fd8ff, 0xffe38a, 0xb9f0b0]);
    }
    if (d === 'shards') this.inst(spots, new T.OctahedronGeometry(0.22), mat(0xffffff, { emissive: 0x1a0a3a }), 0.4, [0xb17bff, 0x6fd6ff, 0xff8ad8], false, 1.8);
    if (d === 'shrooms') {
      this.inst(spots, new T.CylinderGeometry(0.05, 0.07, 0.25, 6), mat(0xf3e3c8), 0.125);
      this.inst(spots, new T.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffffff), 0.25, [0xe8455a, 0xff9f43, 0xff8fb3, 0xf5d76e]);
    }
  }

  setTheme(theme: Theme) {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, theme.sky[0]);
    grad.addColorStop(0.75, theme.sky[1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 128);
    (this.scene.background as T.Texture | null)?.dispose?.();
    const sky = new T.CanvasTexture(c);
    sky.colorSpace = T.SRGBColorSpace;
    this.scene.background = sky;
    this.scene.fog = new T.Fog(new T.Color(theme.sky[1]), 24, 70);

    dispose(this.scenery);
    this.scenery.clear();
    this.clouds = [];
    const S = this.scenery;
    const glow = (color: number, extra: T.MeshBasicMaterialParameters = {}) => new T.MeshBasicMaterial({ color, fog: false, ...extra });
    mesh(new T.CylinderGeometry(60, 60, 0.2, 40), mat(theme.ground), 0, -0.2, 0, S);
    mesh(new T.CylinderGeometry(4.4, 4.7, 0.18, 40), mat(theme.ring), 0, -0.09, 0, S);
    const rim = mesh(new T.TorusGeometry(4.4, 0.06, 6, 60), new T.MeshBasicMaterial({ color: theme.accent }), 0, 0.02, 0, S);
    rim.rotation.x = Math.PI / 2;

    // Far hills or mountains, hazy with distance
    const far = new T.Color(theme.hills[0]), near = new T.Color(theme.hills[1]);
    for (let i = 0; i < 20; i++) {
      const a = Math.PI * (0.78 + (i / 19) * 1.44), r = 30 + (i % 4) * 4;
      const peak = theme.shape === 'peak';
      const h = peak ? 9 + ((i * 7) % 6) * 1.6 : 4 + ((i * 5) % 4);
      const w = peak ? 6 + (i % 3) * 1.5 : 8 + (i % 3) * 3;
      const colour = far.clone().lerp(near, (i % 4) / 3).getHex();
      const hill = mesh(peak ? new T.ConeGeometry(w, h, 6) : new T.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(colour), Math.cos(a) * r, peak ? h / 2 - 0.2 : -0.2, Math.sin(a) * r, S);
      if (!peak) hill.scale.set(w, h, w * 0.8);
      if (theme.cap) mesh(new T.ConeGeometry(w * 0.34, h * 0.34, 6), mat(0xffffff), 0, h * 0.33, 0, hill);
    }
    // Sun, moon or ringed planet, with a soft halo
    const sun = new T.Group();
    sun.position.set(-11, 8.5, -38);
    mesh(ball(2.3, 20), glow(theme.body), 0, 0, 0, sun);
    mesh(ball(3.8, 16), glow(theme.body, { transparent: true, opacity: 0.18, depthWrite: false }), 0, 0, 0, sun);
    if (theme.planet) { const ringMesh = mesh(new T.TorusGeometry(3.8, 0.13, 6, 40), glow(0xffd6f0), 0, 0, 0, sun); ringMesh.rotation.x = 1.2; ringMesh.rotation.y = 0.3; }
    S.add(sun);
    if (theme.night) {
      const pts = new Float32Array(220 * 3);
      for (let i = 0; i < 220; i++) {
        const a = Math.random() * Math.PI * 2, el = 0.12 + Math.random() * 0.9;
        pts.set([Math.cos(a) * Math.cos(el) * 58, Math.sin(el) * 58, -Math.abs(Math.sin(a)) * Math.cos(el) * 58 - 4], i * 3);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pts, 3));
      S.add(new T.Points(geo, new T.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false })));
    }
    // Drifting clouds
    for (let i = 0; i < 8; i++) {
      const cloud = new T.Group();
      const material = glow(theme.cloud, { transparent: true, opacity: 0.88 });
      for (let k = 0; k < 4; k++) mesh(ball(1.2 + (k % 2) * 0.5, 10), material, k * 1.5 - 2, (k % 2) * 0.3, 0, cloud).scale.y = 0.6;
      cloud.position.set(-34 + i * 9.5, 6 + (i % 3) * 3, -28 - (i % 2) * 6);
      S.add(cloud);
      this.clouds.push({ o: cloud, speed: 0.25 + (i % 3) * 0.15 });
    }
    // Scenery props in a horseshoe, with extra small ones to fill the gaps
    for (let i = 0; i < 32; i++) {
      const angle = Math.PI * (0.88 + (i / 31) * 1.24);
      const radius = 6 + (i % 3) * 1.7 + (i % 2) * 0.8;
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
      if (this.keepClear(x, z)) continue;
      const prop = makeProp(theme, i);
      prop.position.set(x, 0, z);
      prop.scale.setScalar((i % 4 === 3 ? 0.55 : 0.8) + ((i * 37) % 10) / 14);
      S.add(prop);
    }
    this.decorate(theme);
    const pts = new Float32Array(120 * 3);
    for (let i = 0; i < 120; i++) pts.set([(Math.random() - 0.5) * 18, Math.random() * 7, (Math.random() - 0.6) * 14], i * 3);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pts, 3));
    this.air = new T.Points(geo, new T.PointsMaterial({ color: theme.air, size: 0.07, transparent: true, opacity: 0.85 }));
    this.fall = theme.fall;
    S.add(this.air);
  }

  // ---- effects ----
  burst(at: T.Vector3, color: number, count = 18, speed = 3, size = 0.09, gravity = 5) {
    const group = new T.Group();
    const geo = new T.TetrahedronGeometry(size);
    const material = new T.MeshBasicMaterial({ color, transparent: true });
    const bits = Array.from({ length: count }, () => {
      const o = mesh(geo, material, at.x, at.y, at.z, group);
      const v = new T.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      return { o, v };
    });
    this.scene.add(group);
    let previous = 0;
    this.tween(0.8, (k) => {
      const dt = (k - previous) * 0.8;
      previous = k;
      for (const b of bits) { b.v.y -= gravity * dt; b.o.position.addScaledVector(b.v, dt); b.o.rotation.x += dt * 8; b.o.scale.setScalar(1 - k * 0.7); }
      material.opacity = 1 - k * k;
    }, () => this.remove(group));
  }

  projectile(from: T.Vector3, to: T.Vector3, color: number, o: { size?: number; arc?: number; time?: number; shape?: T.BufferGeometry; onHit?(): void } = {}) {
    const body = mesh(o.shape ?? ball(o.size ?? 0.22), new T.MeshBasicMaterial({ color }));
    const glow = mesh(ball((o.size ?? 0.22) * 1.9, 10), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }), 0, 0, 0, body);
    body.position.copy(from);
    this.scene.add(body);
    let trail = 0;
    this.tween(o.time ?? 0.42, (k) => {
      body.position.lerpVectors(from, to, k);
      body.position.y += Math.sin(k * Math.PI) * (o.arc ?? 0.8);
      body.rotation.z += 0.3;
      glow.scale.setScalar(1 + Math.sin(k * 30) * 0.15);
      if (k > trail) { trail += 0.12; this.burst(body.position, color, 3, 0.6, 0.06, 1); }
    }, () => { this.remove(body); o.onHit?.(); });
  }

  bolt(at: T.Vector3, color: number) {
    const group = new T.Group();
    const material = new T.MeshBasicMaterial({ color, transparent: true });
    let p = new T.Vector3(at.x + (Math.random() - 0.5), at.y + 4.5, at.z);
    for (let i = 1; i <= 7; i++) {
      const next = new T.Vector3(i === 7 ? at.x : at.x + (Math.random() - 0.5) * 0.9, at.y + 4.5 * (1 - i / 7), at.z + (Math.random() - 0.5) * 0.4);
      const seg = mesh(new T.CylinderGeometry(0.055, 0.055, p.distanceTo(next), 5), material, 0, 0, 0, group);
      seg.position.lerpVectors(p, next, 0.5);
      seg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), next.clone().sub(p).normalize());
      p = next;
    }
    this.scene.add(group);
    this.tween(0.4, (k) => { material.opacity = Math.floor(k * 8) % 2 ? 0.25 : 1 - k * 0.5; }, () => this.remove(group));
  }

  ring(at: T.Vector3, color: number, from = 0.2, to = 2) {
    const material = new T.MeshBasicMaterial({ color, transparent: true, side: T.DoubleSide, depthWrite: false });
    const r = mesh(new T.RingGeometry(0.8, 1, 36), material, at.x, at.y, at.z);
    r.rotation.x = -Math.PI / 2;
    this.scene.add(r);
    this.tween(0.6, (k) => { r.scale.setScalar(from + (to - from) * k); material.opacity = 1 - k; }, () => this.remove(r));
  }

  /** Floating combat text such as -12 or +9. */
  popup(at: T.Vector3, text: string, color: string, size = 1) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const g = c.getContext('2d')!;
    g.font = '900 56px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 10;
    g.strokeStyle = '#12061f';
    g.strokeText(text, 128, 48, 244);
    g.fillStyle = color;
    g.fillText(text, 128, 48, 244);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const material = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new T.Sprite(material);
    sprite.position.copy(at);
    this.scene.add(sprite);
    this.tween(1.3, (k) => {
      const pop = Math.min(1, k * 7);
      sprite.scale.set(2 * size * pop, 0.75 * size * pop, 1);
      sprite.position.y = at.y + k * 0.9;
      material.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    }, () => this.remove(sprite));
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    dispose(this.scene);
    (this.scene.background as T.Texture | null)?.dispose?.();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

function makeProp(theme: Theme, i: number): T.Group {
  const g = new T.Group();
  const cone = (r: number, h: number, c: number, y: number) => mesh(new T.ConeGeometry(r, h, 7), mat(c), 0, y, 0, g);
  const trunk = (r: number, h: number, c: number) => mesh(new T.CylinderGeometry(r * 0.8, r, h, 8), mat(c), 0, h / 2, 0, g);
  if (theme.prop === 'tree') { trunk(0.18, 1, 0x5b3a29); cone(0.9, 1.6, 0x1f8a5f, 1.5); cone(0.65, 1.3, 0x2aa772, 2.2); }
  if (theme.prop === 'pine') { trunk(0.16, 0.7, 0x6b4a3a); cone(0.85, 1.4, 0x3d7a8c, 1.2); cone(0.62, 1.1, 0x5c9fb0, 1.9); cone(0.38, 0.7, 0xffffff, 2.5); }
  if (theme.prop === 'pillar') { trunk(0.4, 1.4 + (i % 3) * 0.7, 0x4a3340); mesh(ball(0.22), new T.MeshBasicMaterial({ color: theme.accent }), 0, 1.75 + (i % 3) * 0.7, 0, g); }
  if (theme.prop === 'candy') {
    trunk(0.08, 1.5, 0xffffff);
    const colors = [0xff4d8d, 0x66d9ff, 0xffe066, 0x8cf28c];
    mesh(ball(0.6), mat(colors[i % 4]), 0, 1.8, 0, g).scale.z = 0.45;
    mesh(new T.TorusGeometry(0.35, 0.08, 6, 20), mat(0xffffff), 0, 1.8, 0.27, g);
  }
  if (theme.prop === 'crystal') {
    for (let k = 0; k < 3; k++) {
      const c = mesh(new T.OctahedronGeometry(0.4 - k * 0.07), mat([0xb17bff, 0x6fd6ff, 0xff8ad8][(i + k) % 3], { emissive: 0x221144 }), (k - 1) * 0.4, 0.8 - k * 0.15, k * 0.1, g);
      c.scale.y = 2.4;
      c.rotation.z = (1 - k) * 0.25;
    }
  }
  if (theme.prop === 'mushroom') {
    trunk(0.25, 1.1, 0xf3e3c8);
    mesh(new T.SphereGeometry(0.85, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(i % 2 ? 0xe8455a : 0xff9f43), 0, 1.05, 0, g);
    for (let k = 0; k < 4; k++) mesh(ball(0.11, 8), mat(0xffffff), Math.cos(k * 1.7) * 0.5, 1.65, Math.sin(k * 1.7) * 0.5, g);
  }
  return g;
}
