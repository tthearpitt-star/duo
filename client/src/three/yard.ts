import * as T from 'three';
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

/** Yeet the Spider: you in front, your opponent across the yard. */
export function createYard(host: HTMLElement, theme: number, avatars: [string, string], mine: 0 | 1) {
  const stage = new Stage(host, { width: 5.4, height: 6.4, look: [0, 1.25, 0], tilt: 0.42 });
  const make = (seat: 0 | 1) => {
    const near = seat === mine;
    const pos = new T.Vector3(near ? -0.7 : 0.8, 0, near ? 1.5 : -1.8);
    // Both turn a little towards the camera so faces stay visible.
    return new Hero(stage, avatars[seat], near ? 0x7b4dff : 0xe0407f, pos, near ? 0.75 : -0.35, false);
  };
  const heroes = [make(0), make(1)] as const;
  const spider = makeSpider();
  spider.root.scale.setScalar(1.15);
  stage.scene.add(spider.root);

  let holder: 0 | 1 = mine, flying = false, playing = false, bpm = 100, shown = -1, pounced = false;
  const perch = (seat: 0 | 1) => heroes[seat].top.add(new T.Vector3(0, 0.05, 0.1));
  const lamps = [0xff3d9a, 0x37d6ff, 0xffe04a].map((c) => { const l = new T.PointLight(c, 0, 14, 1); stage.scene.add(l); return l; });

  stage.updates.push((time) => {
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
    update(v: { phase: string; holder: 0 | 1; passes: number; round: number; fake: boolean; loser: 0 | 1 | null }, tempo: number) {
      bpm = tempo;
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
          spider.root.position.y += Math.sin(k * Math.PI) * 1.6;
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
    fumble(seat: 0 | 1) { heroes[seat].hit(); stage.shake(0.2); stage.popup(heroes[seat].top.add(new T.Vector3(0, 0.5, 0)), 'OOPS!', '#9be7ff'); },
    destroy: () => stage.destroy(),
  };
}
