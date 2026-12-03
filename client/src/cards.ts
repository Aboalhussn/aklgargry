import raw from './cards.json';

export type CardDef = {
  id: string; nameAr: string; nameEn: string; type: string; element: string; power: number; mpCost: number;
  goldPrice: number; target: string; chance?: number; duration?: number; blocks: string[]; effectAr: string; effectEn: string; rarity: string;
};
export const CARDS: Record<string, CardDef> = Object.fromEntries((raw as CardDef[]).map((c) => [c.id, c]));

export const TYPE_COLOR: Record<string, string> = {
  attack: '#A8352C', attackPlus: '#B5582A', defense: '#7A6420', magic: '#2F6CA8', curse: '#5E3C91',
  gold: '#8C6E18', special: '#23776A', guardian: '#3E6B37', legendary: '#9C7A1C',
};
export const EL_COLOR: Record<string, string> = {
  fire: '#FF8A5C', water: '#6FB6F2', earth: '#D2A86A', wind: '#8FE0C6', light: '#F6DE8D', dark: '#B99AF0', neutral: '#C9C2B0',
};
export const TYPE_ICON: Record<string, string> = {
  attack: 'M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2',
  attackPlus: 'M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M19 3v6M16 6h6',
  defense: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  magic: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 3 2 4 3 4 0-3-2-5 0-9z',
  curse: 'M12 3a7 7 0 0 0-7 7c0 3 2 4 2 6v2h10v-2c0-2 2-3 2-6a7 7 0 0 0-7-7zM9.5 11h.01M14.5 11h.01M10 21h4',
  gold: 'M8 4h8l-2 3h-4zM7 9h10c2 3 3 6 3 8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4c0-2 1-5 3-8zM12 12v6',
  special: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
  guardian: 'M12 2l3 4 5 1-3 4 1 6-6-3-6 3 1-6-3-4 5-1zM12 9v4',
  legendary: 'M3 8l4 4 5-7 5 7 4-4-2 11H5zM5 21h14',
};
export const STATUS_ICON: Record<string, { d: string; c: string; bg: string }> = {
  poison: { d: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11zM10 14h.01M14 16h.01', c: '#A6E08F', bg: '#16261A' },
  burn: { d: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 3 2 4 3 4 0-3-2-5 0-9z', c: '#FF9A6A', bg: '#2E1408' },
  fog: { d: 'M5 11a5 5 0 0 1 9.6-1.8A4 4 0 1 1 17 17H6a3 3 0 0 1-1-6zM6 21h12', c: '#C3CCD8', bg: '#1E242C' },
  freeze: { d: 'M12 2v20M4 7l16 10M20 7L4 17M9 4l3 3 3-3M9 20l3-3 3 3', c: '#A9DBFF', bg: '#0F2233' },
  wither: { d: 'M12 21c-4-3-6-7-6-11a6 6 0 0 1 12 0c0 4-2 8-6 11zM12 7v8M9 11l3 4 3-4', c: '#D8C27A', bg: '#262012' },
  mute: { d: 'M11 5L6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6', c: '#F2C4C4', bg: '#2A1616' },
  leech: { d: 'M12 3a7 7 0 0 0-7 7c0 3 2 4 2 6v2h10v-2c0-2 2-3 2-6a7 7 0 0 0-7-7zM9.5 11h.01M14.5 11h.01M10 21h4', c: '#C9AEF0', bg: '#2A1A40' },
  doom: { d: 'M6 2h12M6 22h12M7 2c0 5 5 6 5 10s-5 5-5 10M17 2c0 5-5 6-5 10s5 5 5 10', c: '#FF7A6E', bg: '#2A0E0C' },
};

export const artUrl = (id: string) => `./cards/${id}.jpg`;
export const cardName = (id: string, lang: string) => (lang === 'ar' ? CARDS[id]?.nameAr : CARDS[id]?.nameEn) ?? id;
