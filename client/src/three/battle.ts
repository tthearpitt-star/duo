import * as T from 'three';
import type { Fx } from '../../../shared/spell';
import { Hero } from './hero';
import { Stage, ball, mat, mesh } from './stage';
import { THEMES } from './themes';

/** Spell Duel arena: you on the left, your opponent on the right. */
export function createBattle(host: HTMLElement, theme: number, avatars: [string, string], mine: 0 | 1) {
  const stage = new Stage(host, { width: 5.8, height: 4.1, look: [0, 1.55, 0], tilt: 0.2 });
  stage.setTheme(THEMES[theme % THEMES.length]);
  const make = (seat: 0 | 1) => {
    const left = seat === mine;
    return new Hero(stage, avatars[seat], left ? 0x7b4dff : 0xe0407f, new T.Vector3(left ? -1.85 : 1.85, 0, 0), left ? 1.05 : -1.05, true);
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
