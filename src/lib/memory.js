import { base44 } from '@/api/base44Client';

// Moduł pamięci: podsumowania rozmów jako pamięć długoterminowa Pauli.

export function buildMemoryContext(conversations = []) {
  const withSummary = conversations.filter((c) => c.summary).slice(0, 8);
  if (!withSummary.length) return '';
  const lines = withSummary.map((c) => `- ${c.title}: ${c.summary}`).join('\n');
  return `\n\nTwoja pamięć długoterminowa — podsumowania wcześniejszych rozmów:\n${lines}`;
}

export async function summarizeConversation(messages = []) {
  const transcript = messages
    .map((m) => `${m.role === 'user' ? 'Użytkownik' : 'Paula'}: ${m.content}`)
    .join('\n')
    .slice(0, 4000);

  const result = await base44.integrations.Core.InvokeLLM({
    prompt: `Streść poniższą rozmowę w 2-3 zdaniach po polsku. Zapisz najważniejsze fakty o użytkowniku, jego preferencje, emocje i tematy. Zwróć wyłącznie streszczenie, bez wstępu.\n\n${transcript}`,
  });
  return typeof result === 'string' ? result : result?.response || '';
}