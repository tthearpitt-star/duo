import * as T from 'three';
import { ROAD, SPIDER, blocker, laneZ, obstacleX, type Obstacle } from '../../../shared/spider';
import type { Difficulty } from '../../../shared/config';
import { Hero } from './hero';
import { Stage, ball, mat, mesh } from './stage';
import { THEMES } from './themes';

function makeSpider() {
  const root = new T.Group(), body = mat(0x3a2468), legs: T.Group[] = [];
  mesh(ball(0.34, 18), body, 0, 0, -0.14, root);
  mesh(ball(0.26, 16), body, 0, 0.02, 0.24, root);
  for (const s of [-1, 1]) {
    mesh(ball(0.1), mat(0xffffff), s * 0.11, 0.1, 0.44, root);
    mesh(ball(0.055), mat(0x111111), s * 0.11, 0.1, 0.52, root);
    mesh(new T.ConeGeometry(0.035, 0.12, 6), mat(0xffffff), s * 0.07, -0.13, 0.46, root).rotation.x = Math.PI;
    for (let i = 0; i < 4; i++) {
      const leg = new T.Group();
      leg.position.set(s * 0.2, 0, (i - 1.5) * 0.15);
      leg.rotation.y = -s * (i - 1.5) * 0.4;
      const upper = mesh(new T.CylinderGeometry(0.04, 0.04, 0.45, 6), body, s * 0.18, 0.12, 0, leg);
      upper.rotation.z = -s * 0.95;
      const lower = mesh(new T.CylinderGeometry(0.03, 0.015, 0.52, 6), body, s * 0.45, 0, 0, leg);
      lower.rotation.z = s * 0.3;
      root.add(leg);
      legs.push(leg);
    }
  }
  return { root, legs };
}

function makeObstacle(kind: Obstacle['kind']) {
  const g = new T.Group();
  const wheel = (x: number, z: number) => { const w = mesh(new T.CylinderGeometry(0.17, 0.17, 0.12, 12), mat(0x17121f), x, 0.17, z, g); w.rotation.x = Math.PI / 2; };
  if (kind === 'barrel') {
    const roll = new T.Group();
    roll.position.y = 0.45;
    const drum = mesh(new T.CylinderGeometry(0.45, 0.45, 0.65, 14), mat(0xc9772e), 0, 0, 0, roll);
    drum.rotation.x = Math.PI / 2;
    for (const z of [-0.2, 0.2]) mesh(new T.TorusGeometry(0.46, 0.04, 6, 20), mat(0x4a3340), 0, 0, z, roll);
    mesh(new T.BoxGeometry(0.7, 0.09, 0.05), mat(0x4a3340), 0, 0, 0.34, roll);
    g.add(roll);
    g.userData.roll = roll;
  } else {
    const truck = kind === 'truck';
    mesh(new T.BoxGeometry(truck ? 1.25 : 1.05, truck ? 0.65 : 0.36, 0.6), mat(truck ? 0x3aa6ff : 0xff4d5e), 0, truck ? 0.62 : 0.4, 0, g);
    mesh(new T.BoxGeometry(truck ? 0.4 : 0.55, 0.32, 0.56), mat(truck ? 0xffd24a : 0xbfefff), truck ? 0.42 : -0.05, truck ? 1.08 : 0.72, 0, g);
    for (const x of [-0.35, 0.35]) for (const z of [-0.3, 0.3]) wheel(x, z);
  }
  return g;
}

const DEPTH = ROAD.lanes * ROAD.laneW + 0.2;   // the road's width across (the long way is left to right)
const KID = 0.5;                                // how big the players are next to the road
const PX = 128;                                  // road texture pixels per world unit

function paint(width: number, depth: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = Math.round(width * PX); c.height = Math.round(depth * PX);
  const g = c.getContext('2d')!;
  draw(g);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Asphalt with edge lines, lane dividers and a zebra crossing where the spider flies. */
function roadTexture(length: number) {
  return paint(length, DEPTH, (g) => {
    const W = length * PX, H = DEPTH * PX, y = (z: number) => (z + DEPTH / 2) * PX, x = (u: number) => (u + length / 2) * PX;
    g.fillStyle = '#58526f'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,10,40,0.08)'; g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 3, 2); }
    g.fillStyle = '#fff6ef';
    for (const z of [-DEPTH / 2 + 0.07, DEPTH / 2 - 0.07]) g.fillRect(0, y(z) - 3, W, 6);
    // Dashed dividers; the middle one is yellow
    for (let l = 1; l < ROAD.lanes; l++) {
      const z = laneZ(l) - ROAD.laneW / 2;
      g.fillStyle = l === ROAD.lanes / 2 ? '#ffd45e' : 'rgba(255,246,239,0.85)';
      for (let u = -length / 2; u < length / 2; u += 0.62) g.fillRect(x(u), y(z) - 2.5, 0.34 * PX, 5);
    }
    // Zebra crossing exactly where a throw can be blocked
    g.fillStyle = 'rgba(255,246,239,0.92)';
    const bars = 9, span = DEPTH - 0.3, bar = span / (bars * 2 - 1);
    for (let i = 0; i < bars; i++) g.fillRect(x(-ROAD.block), y(-span / 2 + i * bar * 2), ROAD.block * 2 * PX, bar * PX);
  });
}

function pavingTexture(length: number) {
  return paint(length, 0.62, (g) => {
    const W = length * PX, H = 0.62 * PX;
    g.fillStyle = '#efe4da'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(120,90,100,0.22)'; g.lineWidth = 2;
    for (let u = 0; u < W; u += 0.5 * PX) { g.beginPath(); g.moveTo(u, 0); g.lineTo(u, H); g.stroke(); }
    for (let v = 0.2 * PX; v < H; v += 0.2 * PX) { g.beginPath(); g.moveTo(0, v); g.lineTo(W, v); g.stroke(); }
  });
}

function makeLamp(color: number) {
  const g = new T.Group();
  mesh(new T.CylinderGeometry(0.035, 0.05, 1.5, 8), mat(0x5a4a66), 0, 0.75, 0, g);
  mesh(new T.CylinderGeometry(0.1, 0.12, 0.08, 10), mat(0x5a4a66), 0, 0.04, 0, g);
  mesh(ball(0.12, 12), new T.MeshBasicMaterial({ color }), 0, 1.6, 0, g);
  mesh(ball(0.22, 12), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false }), 0, 1.6, 0, g);
  return g;
}

/** Yeet the Spider: you in front, your opponent across a four-lane road. */
export function createYard(host: HTMLElement, theme: number, avatars: [string, string], mine: 0 | 1) {
  const stage = new Stage(host, { width: 4.9, height: 6.9, look: [0, 0.3, 0.1], tilt: 0.72 });
  stage.keepClear = (x, z) => Math.abs(z) < 4.2 || (z > 3.4 && Math.abs(x) < 4);
  stage.detailClear = (x, z) => Math.abs(z) < 2.1 || Math.hypot(Math.abs(x) - 0.85, Math.abs(z) - 2.85) < 0.7;
  const make = (seat: 0 | 1) => {
    const near = seat === mine;
    const pos = new T.Vector3(near ? -0.85 : 0.85, 0, near ? 2.85 : -2.85);
    // Both turn a little towards the camera so faces stay visible.
    return new Hero(stage, avatars[seat], near ? 0x7b4dff : 0xe0407f, pos, near ? 0.25 : -0.25, false, KID);
  };
  const heroes = [make(0), make(1)] as const;
  const spider = makeSpider();
  spider.root.scale.setScalar(0.6);
  stage.scene.add(spider.root);

  const LENGTH = 16;
  const asphalt = new T.Mesh(new T.PlaneGeometry(LENGTH, DEPTH), new T.MeshStandardMaterial({ map: roadTexture(LENGTH), roughness: 1 }));
  asphalt.rotation.x = -Math.PI / 2; asphalt.position.y = 0.02;
  stage.scene.add(asphalt);
  for (const side of [-1, 1]) {
    const z = side * (DEPTH / 2 + 0.31);
    mesh(new T.BoxGeometry(LENGTH, 0.08, 0.62), mat(0xe2d4cb), 0, 0.04, z, stage.scene);
    const top = new T.Mesh(new T.PlaneGeometry(LENGTH, 0.62), new T.MeshStandardMaterial({ map: pavingTexture(LENGTH), roughness: 1 }));
    top.rotation.x = -Math.PI / 2; top.position.set(0, 0.082, z);
    stage.scene.add(top);
    mesh(new T.BoxGeometry(LENGTH, 0.1, 0.06), mat(0xffa6c1), 0, 0.05, side * (DEPTH / 2 + 0.03), stage.scene);
  }
  [-2.15, 2.15].forEach((x, i) => { for (const side of [-1, 1]) { const lamp = makeLamp([0xffd98a, 0xffb3d1][i]); lamp.position.set(x, 0.08, side * (DEPTH / 2 + 0.5)); stage.scene.add(lamp); } });

  // The strip the spider flies over. On easy it shows green or red as a helper.
  const strip = mesh(new T.PlaneGeometry(ROAD.block * 2, DEPTH), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false }), 0, 0.04, 0, stage.scene);
  strip.rotation.x = -Math.PI / 2;
  let level: Difficulty = 'easy', roundStart = 0, crashes = 0, traffic: { data: Obstacle; model: T.Group }[] = [];
  const setTraffic = (next: Difficulty) => {
    traffic.forEach((t) => stage.remove(t.model));
    level = next;
    traffic = SPIDER[next].obstacles.map((data) => {
      const model = makeObstacle(data.kind);
      model.scale.setScalar(0.82);
      model.position.set(obstacleX(data, 0), 0.03, laneZ(data.lane));
      if (data.speed < 0) model.rotation.y = Math.PI;
      stage.scene.add(model);
      return { data, model };
    });
  };
  setTraffic('easy');

  let holder: 0 | 1 = mine, flying = false, playing = false, bpm = 100, shown = -1, pounced = false;
  const perch = (seat: 0 | 1) => heroes[seat].top.add(new T.Vector3(0, 0.2, -0.02));
  const lamps = [0xff3d9a, 0x37d6ff, 0xffe04a].map((c) => { const l = new T.PointLight(c, 0, 14, 1); stage.scene.add(l); return l; });

  stage.updates.push((time, dt) => {
    // Traffic follows the same clock the server judges throws by.
    const ms = playing || roundStart ? performance.now() - roundStart : 0;
    if (roundStart) for (const t of traffic) {
      t.model.position.x = obstacleX(t.data, ms);
      const roll = t.model.userData.roll as T.Group | undefined;
      if (roll) roll.rotation.z -= Math.abs(t.data.speed) * dt * 2.2;
    }
    const glow = strip.material as T.MeshBasicMaterial;
    glow.color.set(!SPIDER[level].guide ? 0xffffff : blocker(level, ms) < 0 ? 0x3dff8b : 0xff4d5e);
    glow.opacity = SPIDER[level].guide ? 0.4 : 0.1;
    const beat = (time * bpm) / 60;
    lamps.forEach((l, i) => {
      l.intensity = playing ? 5 + Math.max(0, Math.sin((beat + i / 3) * Math.PI * 2)) * 14 : 0;
      l.position.set(Math.cos(time + i * 2.1) * 3, 3.2, Math.sin(time + i * 2.1) * 3.4);
    });
    spider.legs.forEach((leg, i) => (leg.rotation.z = Math.sin(time * (flying ? 30 : 12) + i * 1.7) * (flying ? 0.5 : 0.18)));
    if (!flying) {
      // After the music stops the spider drops onto the loser.
      spider.root.position.copy(pounced ? heroes[holder].chest.add(new T.Vector3(0.05, -0.15, 0.28)) : perch(holder));
      spider.root.position.y += playing ? Math.abs(Math.sin(beat * Math.PI)) * 0.15 : 0;
      spider.root.rotation.set(0, Math.sin(time * 2) * 0.4, 0);
    }
  });

  return {
    update(v: { phase: string; holder: 0 | 1; passes: number; round: number; level: Difficulty; clock: number; crashes: number; crashed: number; fake: boolean; loser: 0 | 1 | null }, at: number) {
      bpm = SPIDER[v.level].bpm;
      if (v.level !== level) setTraffic(v.level);
      // Freeze the traffic where it is once the round ends.
      roundStart = v.phase === 'playing' ? at - v.clock : 0;
      if (v.crashes > crashes && v.phase === 'playing') {
        const target = traffic[v.crashed], from = perch(v.holder), thrower = heroes[v.holder];
        const wall = new T.Vector3(target.model.position.x, 0.5, target.model.position.z);
        flying = true;
        thrower.cast();
        stage.tween(0.24, (k) => { spider.root.position.lerpVectors(from, wall, k); spider.root.position.y += Math.sin(k * Math.PI) * 0.5; }, () => {
          stage.shake(0.45);
          stage.burst(wall, 0xffd24a, 22, 3.5);
          stage.popup(new T.Vector3(0, 1.5, wall.z), 'BONK!', '#ffd24a', 1.2);
          stage.tween(0.35, (k) => { spider.root.position.lerpVectors(wall, perch(v.holder), k); spider.root.position.y += Math.sin(k * Math.PI) * 1.0; spider.root.rotation.z = (1 - k) * 6; }, () => { flying = false; thrower.hit(true); });
        });
      }
      crashes = v.crashes;
      const themeIndex = (theme + v.round) % THEMES.length;
      if (themeIndex !== shown) { shown = themeIndex; stage.setTheme(THEMES[themeIndex]); }
      const wasPlaying = playing;
      playing = v.phase === 'playing' && !v.fake;
      pounced = v.phase === 'result';
      stage.hemi.intensity = v.fake ? 0.5 : v.phase === 'result' ? 1 : 1.7;

      if (v.holder !== holder && v.phase === 'playing') {
        const from = spider.root.position.clone(), to = perch(v.holder), thrower = heroes[holder];
        holder = v.holder;
        flying = true;
        thrower.cast();
        const catcher = holder, pass = v.passes;
        stage.tween(0.38, (k) => {
          spider.root.position.lerpVectors(from, to, k);
          spider.root.position.y += Math.sin(k * Math.PI) * 0.9;
          spider.root.rotation.x = k * Math.PI * 2;
          if (Math.floor(k * 10) % 3 === 0) stage.burst(spider.root.position, 0xffffff, 1, 0.3, 0.05, 0);
        }, () => { if (holder !== catcher) return; flying = false; heroes[catcher].hit(); stage.ring(perch(catcher), 0xffffff, 0.1, 0.8); if (pass % 5 === 0) stage.popup(heroes[catcher].top.add(new T.Vector3(0, 0.4, 0)), 'EEK!', '#ffd24a'); });
      } else if (v.phase !== 'playing') { holder = v.holder; flying = false; }

      heroes.forEach((h, seat) => {
        if (v.phase === 'result') h.mood = seat === v.loser ? 1 : 2;
        else { h.mood = v.phase === 'playing' && seat === v.holder ? 1 : 0; h.stand(); }
      });
      if (v.phase === 'result' && wasPlaying !== playing && v.loser !== null) {
        const loser = heroes[v.loser];
        stage.shake(0.8);
        stage.burst(loser.chest, 0xff3d6e, 34, 4.5);
        stage.ring(loser.chest.setY(0.1), 0xff3d6e, 0.3, 3);
        stage.popup(new T.Vector3(0, loser.top.y + 0.5, loser.top.z * 0.55), 'CHOMP!', '#ff6b81', 1.0);
        loser.die();
      }
    },
    destroy: () => stage.destroy(),
  };
}
