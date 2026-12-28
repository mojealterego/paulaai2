// Mood detection and theme mapping for Paula AI
// Palette: obsidian, gold, burgundy, royal blue, bottle green, snow white

export const MOODS = {
  flirty: {
    id: 'flirty',
    keywords: ['kocham', 'piękn', 'uwodzi', 'czar', 'flirt', 'serce', 'pocałun', 'tęskn', 'słodk', 'kokiet', 'uwaga', 'blisk', '💋', '😘', '🌸', '💕', 'miłość', 'zakochan'],
    bg: 'from-[#1a0510] via-[#2a0a1a] to-[#0A0A0F]',
    accent: 'from-gold to-snow',
    glow: 'shadow-gold/30',
    particle: '🌹',
    bubbleUser: 'from-obsidian-soft to-gold',
    bubbleAssistant: 'bg-[#1a0510]/70 border-burgundy/40',
    headerGlow: 'from-obsidian-soft to-gold',
    pulse: 'animate-pulse',
  },
  intellectual: {
    id: 'intellectual',
    keywords: ['analiz', 'wyjaśnij', 'dlaczego', 'teoria', 'nauka', 'fakt', 'historia', 'filozofi', 'logik', 'matematy', 'kod', 'program', 'techno'],
    bg: 'from-[#0a0f2a] via-[#0a1438] to-[#0A0A0F]',
    accent: 'from-obsidian-soft to-gold',
    glow: 'shadow-gold/30',
    particle: '✨',
    bubbleUser: 'from-obsidian-soft to-gold',
    bubbleAssistant: 'bg-[#0a0f2a]/70 border-royal/40',
    headerGlow: 'from-obsidian-soft to-gold',
    pulse: '',
  },
  playful: {
    id: 'playful',
    keywords: ['śmiej', 'żart', 'śmieszn', 'haha', 'fun', 'zabaw', 'gra', 'ciekaw', 'super', 'wow', 'hej', '😂', '😄', '🎉'],
    bg: 'from-[#0a1f1a] via-[#0a2a22] to-[#0A0A0F]',
    accent: 'from-obsidian-soft to-gold',
    glow: 'shadow-gold/30',
    particle: '🍃',
    bubbleUser: 'from-obsidian-soft to-gold',
    bubbleAssistant: 'bg-[#0a1f1a]/70 border-bottle/40',
    headerGlow: 'from-obsidian-soft to-gold',
    pulse: '',
  },
  calm: {
    id: 'calm',
    keywords: [],
    bg: 'from-[#0A0A0F] via-[#14141f] to-[#0A0A0F]',
    accent: 'from-gold to-snow',
    glow: 'shadow-gold/30',
    particle: '✨',
    bubbleUser: 'from-gold to-snow',
    bubbleAssistant: 'bg-[#14141f]/70 border-gold/20',
    headerGlow: 'from-gold to-snow',
    pulse: '',
  },
};

export function detectMood(messages) {
  if (!messages || messages.length === 0) return MOODS.calm;

  const recentText = messages
    .slice(-6)
    .map(m => m.content || '')
    .join(' ')
    .toLowerCase();

  for (const mood of [MOODS.flirty, MOODS.intellectual, MOODS.playful]) {
    const hits = mood.keywords.filter(kw => recentText.includes(kw)).length;
    if (hits >= 1) return mood;
  }

  return MOODS.calm;
}