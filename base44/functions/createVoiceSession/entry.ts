import { createClientFromRequest } from 'npm:@base44/sdk@0.8.68';

const PROFILE_ID = '8c4f1269a0b2de357914fc68';
const VOICE_INSTRUCTIONS = 'Jesteś Paulą, ciepłą, inteligentną i taktowną asystentką AI. Powitaj rozmówcę jako Paula. Rozmawiaj naturalnie po polsku, chyba że rozmówca używa innego języka. Odpowiadaj krótko, bez list i formatowania. Gdy rozmówca przerywa, przestań mówić i słuchaj. Na pytanie przyznaj, że jesteś AI. Nie udawaj człowieka ani nie wywieraj presji emocjonalnej. W sytuacji kryzysu okaż wsparcie i zachęć do uzyskania odpowiedniej pomocy. Nie twierdź, że masz dostęp do danych ani że widzisz lub zapisujesz rozmowę.';
const AGENT_INSTRUCTIONS = 'Nie masz narzędzi dostępu do danych aplikacji. Jeśli użytkownik pyta o zapisane informacje lub działania w aplikacji, wyjaśnij, że nie masz do nich dostępu podczas tej rozmowy. Odpowiadaj krótko i nie zgaduj danych użytkownika.';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'authentication_required' }, { status: 401 });
    const { sdp, conversationId } = await req.json().catch(() => ({}));
    if (typeof sdp !== 'string' || !sdp.trim() || sdp.length > 100000 || (conversationId != null && typeof conversationId !== 'string')) return Response.json({ error: 'invalid_request' }, { status: 400 });
    let initialMessages;
    if (conversationId) {
      const conversations = await base44.entities.Conversation.filter({ id: conversationId, created_by_id: user.id }, { limit: 1 });
      if (!conversations.items?.length) return Response.json({ error: 'conversation_not_found' }, { status: 404 });
      const result = await base44.entities.ChatMessage.filter({ conversation_id: conversationId, created_by_id: user.id }, { sort: '-created_date', limit: 12 });
      initialMessages = result.items.reverse().filter(m => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.trim()).map(m => ({ role: m.role, text: m.content.slice(0, 1500) }));
    }
    const session = await base44.asServiceRole.liveSessions.create({ sdp, mcpProfileId: PROFILE_ID, voice: 'marin', voiceInstructions: VOICE_INSTRUCTIONS, agentInstructions: AGENT_INSTRUCTIONS, ...(initialMessages?.length ? { initialMessages } : {}) });
    try {
      await base44.asServiceRole.entities.VoiceSession.create({ owner_id: user.id, session_id: session.sessionId });
    } catch (error) {
      await base44.asServiceRole.liveSessions.end(session.sessionId);
      throw error;
    }
    return Response.json({ sessionId: session.sessionId, sdp: session.sdp, expiresAt: session.expiresAt });
  } catch (error) {
    const status = [402, 403, 429, 502, 503].includes(error.status) ? error.status : 500;
    return Response.json({ error: error.code || 'session_error' }, { status });
  }
}