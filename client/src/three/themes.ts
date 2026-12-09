export interface Theme { name: string; sky: [string, string]; ground: number; ring: number; accent: number; prop: 'tree' | 'crystal' | 'candy' | 'mushroom' | 'pillar' | 'pine'; air: number; fall: number }
// fall: +1 drifts upward (embers, bubbles), -1 drifts downward (snow, petals).
export const THEMES: Theme[] = [
  { name: 'Moonlit Forest', sky: ['#0b1440', '#2e5b78'], ground: 0x1f6b57, ring: 0x2f8f72, accent: 0x8dffcf, prop: 'tree', air: 0xeaff9a, fall: 1 },
  { name: 'Lava Keep', sky: ['#22040f', '#c2431f'], ground: 0x3b2230, ring: 0x5a2c33, accent: 0xff7b2e, prop: 'pillar', air: 0xffa23a, fall: 1 },
  { name: 'Frost Peak', sky: ['#35569e', '#cfeeff'], ground: 0xdcefff, ring: 0xaed3f2, accent: 0x6fd0ff, prop: 'pine', air: 0xffffff, fall: -1 },
  { name: 'Candy Kingdom', sky: ['#8a3f9e', '#ffc2da'], ground: 0xff9ec4, ring: 0xffd6e6, accent: 0xfff07a, prop: 'candy', air: 0xffffff, fall: -1 },
  { name: 'Crystal Cosmos', sky: ['#05031a', '#4a1f7a'], ground: 0x2a1d55, ring: 0x453086, accent: 0xc49bff, prop: 'crystal', air: 0xffffff, fall: 1 },
  { name: 'Mushroom Dusk', sky: ['#2a1650', '#ff9a62'], ground: 0x4d6b3c, ring: 0x6f8f4a, accent: 0xff5d6c, prop: 'mushroom', air: 0xffd9a0, fall: 1 },
];
