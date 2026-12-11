// Everything tunable lives here. Change the brand or balance without touching game code.
export const BRAND = { name: 'DUO', tagline: 'Two players. Endless giggles.' };

export type GameType = 'spell' | 'kart' | 'spider' | 'ztype';
export type Difficulty = 'easy' | 'medium' | 'hard';
export const GAMES: Record<GameType, { name: string; blurb: string; icon: string }> = {
  spell: { name: 'Spell Duel', blurb: 'Magical match-3 battle', icon: '🔮' },
  kart: { name: 'Mini Kart Race', blurb: 'Simple, pure racing', icon: '🏎️' },
  spider: { name: 'Yeet the Spider', blurb: 'Music reaction chaos', icon: '🕷️' },
  ztype: { name: 'Z-Type', blurb: 'Typing space shooter', icon: '🚀' },
};
/** The two playable characters (older accounts may still hold an emoji; those show as the boy). */
export const AVATARS = ['boy', 'girl'];
export const KART_COLORS = ['#ff5d8f', '#4cc9f0', '#ffd166', '#80ed99', '#b794ff', '#ff8c42'];
export const KART_STYLES = ['classic', 'rocket', 'buggy'] as const;
export const REACTIONS = ['❤️', '😂', '😮', '😤', '👏', '🥺', 'Nice one!', 'Rematch?', 'You got lucky', 'Love you', 'Oops!', 'Bring it on'];

export const SPELL = {
  size: 7, turnSeconds: 25, maxHp: 100, maxMana: 50, startMana: 20,
  damage: { fire: 3, lightning: 4, ice: 2 }, heal: 3, shield: 3, maxShield: 40,
  poisonPerTurn: 3, poisonTurns: 3, mana: 4, chill: 0.7,
  potions: { health: 25, shield: 20, mana: 20, uses: 2, cooldown: 3 },
  burst: { cost: 30, damage: 18 },
};
export const ZTYPE = { seconds: 90, health: 5 };
export const INVITE_SECONDS = 30;
export const RECONNECT_SECONDS = 60;
export const THEME_COUNT = 6;
