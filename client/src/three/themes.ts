export interface Theme {
  name: string; sky: [string, string]; ground: number; ring: number; accent: number; air: number;
  /** +1 drifts upward (embers, bubbles), -1 drifts downward (snow, petals). */
  fall: number;
  prop: 'tree' | 'crystal' | 'candy' | 'mushroom' | 'pillar' | 'pine';
  night: boolean; hills: [number, number]; shape: 'dome' | 'peak'; cap?: boolean;
  /** The sun, moon or planet in the sky. */
  body: number; planet?: boolean; cloud: number;
  detail: 'flowers' | 'rocks' | 'snow' | 'sprinkles' | 'shards' | 'shrooms';
}
export const THEMES: Theme[] = [
  { name: 'Moonlit Forest', sky: ['#0b1440', '#2e5b78'], ground: 0x1f6b57, ring: 0x2f8f72, accent: 0x8dffcf, prop: 'tree', air: 0xeaff9a, fall: 1, night: true, hills: [0x123a52, 0x1b5a55], shape: 'dome', body: 0xfff6c8, cloud: 0x6f94b8, detail: 'flowers' },
  { name: 'Lava Keep', sky: ['#22040f', '#c2431f'], ground: 0x3b2230, ring: 0x5a2c33, accent: 0xff7b2e, prop: 'pillar', air: 0xffa23a, fall: 1, night: true, hills: [0x3a0f1a, 0x6a2220], shape: 'peak', body: 0xff7a3a, cloud: 0x7a2a2a, detail: 'rocks' },
  { name: 'Frost Peak', sky: ['#35569e', '#cfeeff'], ground: 0xdcefff, ring: 0xaed3f2, accent: 0x6fd0ff, prop: 'pine', air: 0xffffff, fall: -1, night: false, hills: [0x8fb4dc, 0xc4def2], shape: 'peak', cap: true, body: 0xffffff, cloud: 0xffffff, detail: 'snow' },
  { name: 'Candy Kingdom', sky: ['#8a3f9e', '#ffc2da'], ground: 0xff9ec4, ring: 0xffd6e6, accent: 0xfff07a, prop: 'candy', air: 0xffffff, fall: -1, night: false, hills: [0xd89be0, 0xffb3d1], shape: 'dome', body: 0xfff0a8, cloud: 0xffe6f1, detail: 'sprinkles' },
  { name: 'Crystal Cosmos', sky: ['#05031a', '#4a1f7a'], ground: 0x2a1d55, ring: 0x453086, accent: 0xc49bff, prop: 'crystal', air: 0xffffff, fall: 1, night: true, hills: [0x2a1760, 0x4a2a8a], shape: 'peak', body: 0xff9ad5, planet: true, cloud: 0x6a3fa0, detail: 'shards' },
  { name: 'Mushroom Dusk', sky: ['#2a1650', '#ff9a62'], ground: 0x4d6b3c, ring: 0x6f8f4a, accent: 0xff5d6c, prop: 'mushroom', air: 0xffd9a0, fall: 1, night: false, hills: [0x5a3a6e, 0x7a5a6a], shape: 'dome', body: 0xffc98a, cloud: 0xffc9a0, detail: 'shrooms' },
];
