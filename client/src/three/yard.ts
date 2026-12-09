import * as T from 'three';
import { ROAD, SPIDER, blocker, obstacleX, type Obstacle } from '../../../shared/spider';
import type { Difficulty } from '../../../shared/config';
import { Hero } from './hero';
import { Stage, ball, mat, mesh } from './stage';
import { THEMES } from './themes';

function makeSpider() {
  const root = new T.Group(), body = mat(0x2d1a52), legs: T.Group[] = [];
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

const ROAD_Z = -0.1;

/** Yeet the Spider: you in front, your opponent across the road. */
export function createYard(host: HTMLElement, theme: number, avatars: [string, string], mine: 0 | 1) {
  const stage = new Stage(host, { width: 5.4, height: 7.4, look: [0, 0.8, 0], tilt: 0.66 });
  const make = (seat: 0 | 1) => {
    const near = seat === mine;
    const pos = new T.Vector3(near ? -1.45 : 1.35, 0, near ? 2.2 : -2.3);
    // Both turn a little towards the camera so faces stay visible.
    return new Hero(stage, avatars[seat], near ? 0x7b4dff : 0xe0407f, pos, near ? 0.75 : -0.35, false);
  };
  const heroes = [make(0), make(1)] as const;
  const spider = makeSpider();
  spider.root.scale.setScalar(1.15);
  stage.scene.add(spider.root);

  const road = mesh(new T.BoxGeometry(40, 0.04, 1.9), mat(0x3b3f55), 0, 0.03, ROAD_Z, stage.scene);
  for (const z of [-0.98, 0.98]) mesh(new T.BoxGeometry(40, 0.05, 0.07), mat(0xffffff), 0, 0.01, z, road);
  for (let x = -12; x <= 12; x += 1.1) mesh(new T.BoxGeometry(0.5, 0.05, 0.07), mat(0xffd24a), x, 0.012, 0, road);
  // The strip the spider flies over. On easy it shows green or red as a helper.
  const lane = mesh(new T.PlaneGeometry(ROAD.block * 2, 1.9), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false }), 0, 0.07, ROAD_Z, stage.scene);
  lane.rotation.x = -Math.PI / 2;
  let level: Difficulty = 'easy', roundStart = 0, crashes = 0, traffic: { data: Obstacle; model: T.Group }[] = [];
  const setTraffic = (next: Difficulty) => {
    traffic.forEach((t) => stage.remove(t.model));
    level = next;
    traffic = SPIDER[next].obstacles.map((data) => {
      const model = makeObstacle(data.kind);
      model.position.set(obstacleX(data, 0), 0, ROAD_Z + data.lane * 0.55);
      if (data.speed < 0) model.rotation.y = Math.PI;
      stage.scene.add(model);
      return { data, model };
    });
  };
  setTraffic('easy');

  let holder: 0 | 1 = mine, flying = false, playing = false, bpm = 100, shown = -1, pounced = false;
  const perch = (seat: 0 | 1) => heroes[seat].top.add(new T.Vector3(0, 0.05, 0.1));
  const lamps = [0xff3d9a, 0x37d6ff, 0xffe04a].map((c) => { const l = new T.PointLight(c, 0, 14, 1); stage.scene.add(l); return l; });

  stage.updates.push((time, dt) => {
    // Traffic follows the same clock the server judges throws by.
    const ms = playing || roundStart ? performance.now() - roundStart : 0;
    if (roundStart) for (const t of traffic) {
      t.model.position.x = obstacleX(t.data, ms);
      const roll = t.model.userData.roll as T.Group | undefined;
      if (roll) roll.rotation.z -= Math.abs(t.data.speed) * dt * 2.2;
    }
    const paint = lane.material as T.MeshBasicMaterial;
    paint.color.set(!SPIDER[level].guide ? 0xffffff : blocker(level, ms) < 0 ? 0x3dff8b : 0xff4d5e);
    paint.opacity = SPIDER[level].guide ? 0.4 : 0.14;
    const beat = (time * bpm) / 60;
    lamps.forEach((l, i) => {
      l.intensity = playing ? 5 + Math.max(0, Math.sin((beat + i / 3) * Math.PI * 2)) * 14 : 0;
      l.position.set(Math.cos(time + i * 2.1) * 3, 3.2, Math.sin(time + i * 2.1) * 3);
    });
    spider.legs.forEach((leg, i) => (leg.rotation.z = Math.sin(time * (flying ? 30 : 12) + i * 1.7) * (flying ? 0.5 : 0.18)));
    if (!flying) {
      // After the music stops the spider drops onto the loser.
      spider.root.position.copy(pounced ? heroes[holder].chest.add(new T.Vector3(0.1, -0.35, 0.55)) : perch(holder));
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
        const wall = new T.Vector3(0, 0.9, target.model.position.z);
        flying = true;
        thrower.cast();
        stage.tween(0.24, (k) => { spider.root.position.lerpVectors(from, wall, k); spider.root.position.y += Math.sin(k * Math.PI) * 0.6; }, () => {
          stage.shake(0.45);
          stage.burst(wall, 0xffd24a, 22, 3.5);
          stage.popup(new T.Vector3(0, 2.1, ROAD_Z), 'BONK!', '#ffd24a', 1.3);
          stage.tween(0.35, (k) => { spider.root.position.lerpVectors(wall, perch(v.holder), k); spider.root.position.y += Math.sin(k * Math.PI) * 1.2; spider.root.rotation.z = (1 - k) * 6; }, () => { flying = false; thrower.hit(true); });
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
          spider.root.position.y += Math.sin(k * Math.PI) * 1.1;
          spider.root.rotation.x = k * Math.PI * 2;
          if (Math.floor(k * 10) % 3 === 0) stage.burst(spider.root.position, 0xffffff, 1, 0.3, 0.05, 0);
        }, () => { if (holder !== catcher) return; flying = false; heroes[catcher].hit(); stage.ring(perch(catcher), 0xffffff, 0.1, 1.1); if (pass % 5 === 0) stage.popup(heroes[catcher].top.add(new T.Vector3(0, 0.5, 0)), 'EEK!', '#ffd24a'); });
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
        stage.popup(new T.Vector3(0, 3.1, 0), 'CHOMP!', '#ff6b81', 1.6);
        loser.die();
      }
    },
    destroy: () => stage.destroy(),
  };
}
