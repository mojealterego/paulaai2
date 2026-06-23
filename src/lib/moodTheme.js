// Mood detection and theme mapping for Paula AI

export const MOODS = {
  flirty: {
    id: 'flirty',
    keywords: ['kocham', 'piękn', 'uwodzi', 'czar', 'flirt', 'serce', 'pocałun', 'tęskn', 'słodk', 'kokiet', 'uwaga', 'blisk', '💋', '😘', '🌸', '💕', 'miłość', 'zakochan'],
    bg: 'from-rose-950 via-pink-900 to-purple-950',
    accent: 'from-pink-400 to-rose-400',
    glow: 'shadow-pink-500/30',
    particle: '🌸',
    bubbleUser: 'from-pink-500 to-rose-500',
    bubbleAssistant: 'bg-pink-950/60 border-pink-800/40',
    headerGlow: 'from-pink-500 to-rose-500',
    pulse: 'animate-pulse',
  },
  intellectual: {
    id: 'intellectual',
    keywords: ['analiz', 'wyjaśnij', 'dlaczego', 'teoria', 'nauka', 'fakt', 'historia', 'filozofi', 'logik', 'matematy', 'kod', 'program', 'techno'],
    bg: 'from-slate-950 via-blue-950 to-indigo-950',
    accent: 'from-blue-400 to-indigo-400',
    glow: 'shadow-blue-500/30',
    particle: '✨',
    bubbleUser: 'from-blue-500 to-indigo-500',
    bubbleAssistant: 'bg-blue-950/60 border-blue-800/40',
    headerGlow: 'from-blue-500 to-indigo-500',
    pulse: '',
  },
  playful: {
    id: 'playful',
    keywords: ['śmiej', 'żart', 'śmieszn', 'haha', 'fun', 'zabaw', 'gra', 'ciekaw', 'super', 'wow', 'hej', '😂', '😄', '🎉'],
    bg: 'from-violet-950 via-purple-900 to-fuchsia-950',
    accent: 'from-violet-400 to-fuchsia-400',
    glow: 'shadow-violet-500/30',
    particle: '✨',
    bubbleUser: 'from-violet-500 to-fuchsia-500',
    bubbleAssistant: 'bg-violet-950/60 border-violet-800/40',
    headerGlow: 'from-violet-500 to-fuchsia-500',
    pulse: '',
  },
  calm: {
    id: 'calm',
    keywords: [],
    bg: 'from-gray-950 via-slate-900 to-gray-950',
    accent: 'from-violet-400 to-pink-400',
    glow: 'shadow-violet-500/20',
    particle: '✨',
    bubbleUser: 'from-violet-500 to-pink-500',
    bubbleAssistant: 'bg-gray-800/60 border-gray-700/40',
    headerGlow: 'from-violet-500 to-pink-500',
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