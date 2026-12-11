import * as T from 'three';
import type { Fx } from '../../../shared/spell';
import { Hero } from './hero';
import { Stage, ball, mat, mesh } from './stage';
import { THEMES } from './themes';

/** A glowing rune circle between the players, banner poles behind them and drifting lanterns. */
function arenaDecor(stage: Stage, theme: (typeof THEMES)[number]) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const col = '#' + theme.accent.toString(16).padStart(6, '0');
  g.translate(256, 256);
  g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
  for (const [r, w] of [[240, 6], [214, 2], [150, 3]] as const) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); }
  g.lineWidth = 4;
  for (const turn of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = turn + (i * Math.PI * 2) / 3 - Math.PI / 2; g.lineTo(Math.cos(a) * 150, Math.sin(a) * 150); } g.closePath(); g.stroke(); }
  for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12; g.lineWidth = i % 2 ? 2 : 5; g.beginPath(); g.moveTo(Math.cos(a) * 216, Math.sin(a) * 216); g.lineTo(Math.cos(a) * (i % 2 ? 228 : 238), Math.sin(a) * (i % 2 ? 228 : 238)); g.stroke(); }
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.beginPath(); g.arc(Math.cos(a) * 183, Math.sin(a) * 183, 9, 0, Math.PI * 2); g.fill(); }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const circle = new T.Mesh(new T.PlaneGeometry(4.6, 4.6), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, depthWrite: false }));
  circle.rotation.x = -Math.PI / 2; circle.position.y = 0.03;
  stage.scene.add(circle);
  stage.updates.push((time) => { circle.rotation.z = time * 0.12; (circle.material as T.MeshBasicMaterial).opacity = 0.45 + Math.sin(time * 1.6) * 0.1; });
  // Banner poles at the back, one in each player's colour
  [[-3.5, 0x7b4dff], [3.5, 0xe0407f]].forEach(([x, color], i) => {
    const pole = new T.Group();
    mesh(new T.CylinderGeometry(0.04, 0.05, 2.6, 8), mat(0x6a5a78), 0, 1.3, 0, pole);
    mesh(ball(0.1, 10), mat(0xffd98a, { emissive: 0xffb84a }), 0, 2.65, 0, pole);
    const flag = mesh(new T.BoxGeometry(0.7, 0.9, 0.04), mat(color, { emissive: color }), 0.34 * (i ? 1 : -1), 2.1, 0, pole);
    mesh(new T.ConeGeometry(0.35, 0.3, 3), mat(color, { emissive: color }), 0.34 * (i ? 1 : -1), 1.47, 0, pole).rotation.z = Math.PI;
    pole.position.set(x, 0, -2.1);
    stage.scene.add(pole);
    stage.updates.push((time) => { flag.rotation.y = Math.sin(time * 2 + i) * 0.25; });
  });
  // Floating lanterns
  for (let i = 0; i < 5; i++) {
    const lantern = new T.Group();
    mesh(new T.CylinderGeometry(0.12, 0.09, 0.2, 8), new T.MeshBasicMaterial({ color: theme.accent }), 0, 0, 0, lantern);
    mesh(ball(0.3, 10), new T.MeshBasicMaterial({ color: theme.accent, transparent: true, opacity: 0.18, depthWrite: false }), 0, 0, 0, lantern);
    const x = -3.6 + i * 1.8, y = 3.1 + (i % 2) * 0.5, z = -3 - (i % 3) * 0.8;
    lantern.position.set(x, y, z);
    stage.scene.add(lantern);
    stage.updates.push((time) => { lantern.position.y = y + Math.sin(time * 1.1 + i * 1.7) * 0.18; });
  }
}

/** Spell Duel arena: you on the left, your opponent on the right. */
export function createBattle(host: HTMLElement, theme: number, avatars: [string, string], mine: 0 | 1) {
  const stage = new Stage(host, { width: 6.3, height: 4.4, look: [0, 1.75, 0], tilt: 0.19 });
  const look = THEMES[theme % THEMES.length];
  // Keep ground details out from under the two players' feet
  stage.detailClear = (x, z) => Math.hypot(Math.abs(x) - 1.85, z) < 1.05 || z > 0.9 || (Math.abs(x) < 1 && Math.abs(z) < 0.5);
  stage.setTheme(look);
  arenaDecor(stage, look);
  const make = (seat: 0 | 1) => {
    const left = seat === mine;
    return new Hero(stage, avatars[seat], left ? 0x7b4dff : 0xe0407f, new T.Vector3(left ? -1.85 : 1.85, 0, 0), left ? 0.7 : -0.7, true);
  };
  const heroes = [make(0), make(1)] as const;

  // Combat text sits in front of the character, clear of the health bars.
  const label = (who: Hero) => who.chest.add(new T.Vector3(0, 0.35, 0.9));
  const damage = (target: Hero, amount: number, color: number, big: boolean) => {
    target.hit(big);
    stage.shake(big ? 0.55 : 0.25);
    stage.burst(target.chest, color, big ? 30 : 16, big ? 4.5 : 3);
    stage.popup(label(target), amount > 0 ? `-${amount}` : 'BLOCKED', amount > 0 ? '#ff6b81' : '#9be7ff', big ? 1.35 : 1);
  };
  const aura = (who: Hero, color: number, text: string, css: string) => {
    who.cheer();
    stage.ring(who.chest.setY(0.1), color, 0.3, 1.8);
    for (let i = 0; i < 3; i++) stage.later(i * 0.15, () => stage.burst(who.chest, color, 10, 1.4, 0.1, -3));
    stage.popup(label(who), text, css);
  };

  function play(f: Fx) {
    const me = heroes[f.by], foe = heroes[1 - f.by];
    const big = f.big;
    switch (f.kind) {
      case 'fire':
        me.cast(big);
        for (let i = 0; i < (big ? 3 : 1); i++) stage.later(0.18 + i * 0.1, () => stage.projectile(me.wand, foe.chest, 0xff6a1f, { size: big ? 0.32 : 0.25, arc: 0.8 + i * 0.4, onHit: () => { stage.ring(foe.chest, 0xffa83a, 0.2, big ? 2.4 : 1.4); if (i === 0) damage(foe, f.amount, 0xff8a2a, big); else stage.burst(foe.chest, 0xffd24a, 14); } }));
        break;
      case 'lightning':
        me.cast(big);
        stage.later(0.28, () => {
          for (let i = 0; i < (big ? 3 : 1); i++) stage.later(i * 0.09, () => stage.bolt(foe.chest, 0xfff36b));
          damage(foe, f.amount, 0xfff36b, big);
          stage.hemi.intensity = 5;
          stage.tween(0.3, (k) => (stage.hemi.intensity = 5 - 3.3 * k));
        });
        break;
      case 'ice':
        me.cast(big);
        for (let i = 0; i < (big ? 6 : 3); i++) stage.later(0.15 + i * 0.07, () => stage.projectile(me.wand, foe.chest.add(new T.Vector3(0, (i % 3) * 0.2 - 0.2, 0)), 0xaeeaff, { shape: new T.OctahedronGeometry(0.2), size: 0.14, arc: 0.3 + (i % 3) * 0.3, onHit: () => { if (i === 0) damage(foe, f.amount, 0xcdf4ff, big); } }));
        break;
      case 'poison':
        me.cast(big);
        for (let i = 0; i < 4; i++) stage.later(0.15 + i * 0.09, () => stage.projectile(me.wand, foe.chest, 0x86e02e, { size: 0.15, arc: 1.2 + (i % 2) * 0.7, time: 0.55, onHit: () => { stage.burst(foe.chest, 0x9be84a, 8, 2); if (i === 0) { foe.hit(); stage.popup(label(foe), 'POISONED', '#b6f36a'); } } }));
        break;
      case 'poisonTick': damage(foe, f.amount, 0x86e02e, false); break;
      case 'heal': case 'potion-health': aura(me, 0x52f08a, `+${f.amount} HP`, '#7dffb0'); break;
      case 'mana': case 'potion-mana':
        aura(me, 0x4aa8ff, `+${f.amount} MP`, '#8ccaff');
        for (let i = 0; i < 6; i++) stage.later(i * 0.05, () => stage.projectile(me.chest.add(new T.Vector3(Math.cos(i) * 1.5, 0.8, Math.sin(i) * 1.5)), me.chest, 0x4aa8ff, { size: 0.09, arc: 0.5 }));
        break;
      case 'shield': case 'potion-shield': {
        me.cheer();
        const dome = mesh(ball(1.3, 20), new T.MeshBasicMaterial({ color: 0x8fe3ff, transparent: true, opacity: 0.5, depthWrite: false }), 0, 0, 0);
        dome.position.copy(me.chest);
        stage.scene.add(dome);
        stage.tween(0.7, (k) => { dome.scale.setScalar(0.2 + Math.sin(Math.min(1, k * 1.5) * Math.PI / 2)); (dome.material as T.MeshBasicMaterial).opacity = 0.5 * (1 - k); }, () => stage.remove(dome));
        stage.popup(label(me), `SHIELD +${f.amount}`, '#9be7ff');
        break;
      }
      case 'burst': {
        me.cast(true);
        const orb = mesh(ball(0.5), mat(0xc77dff, { emissive: 0x9b30ff }), 0, 0, 0);
        orb.position.copy(me.top);
        stage.scene.add(orb);
        stage.tween(0.4, (k) => { orb.scale.setScalar(0.2 + k * 1.2); orb.rotation.y += 0.4; }, () => {
          stage.remove(orb);
          stage.projectile(me.top, foe.chest, 0xc77dff, { size: 0.55, arc: 0.4, time: 0.3, onHit: () => { stage.ring(foe.chest, 0xe0aaff, 0.3, 3.2); stage.burst(foe.chest, 0xffffff, 30, 5); damage(foe, f.amount, 0xc77dff, true); } });
        });
        break;
      }
    }
  }

  return {
    play,
    status(seat: 0 | 1, shield: number, chilled: boolean, poisoned: boolean) { heroes[seat].status(shield, chilled, poisoned); },
    finish(winner: 0 | 1) {
      const loser = heroes[1 - winner], champ = heroes[winner];
      loser.die();
      champ.mood = 2;
      stage.popup(label(loser), 'K.O.!', '#ffd24a', 1.8);
      for (let i = 0; i < 6; i++) stage.later(i * 0.3, () => stage.burst(champ.top, [0xff5d8f, 0xffd24a, 0x4cc9f0][i % 3], 24, 3));
    },
    destroy: () => stage.destroy(),
  };
}
