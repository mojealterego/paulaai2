import { createClientFromRequest } from 'npm:@base44/sdk@0.8.68';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'authentication_required' }, { status: 401 });
    const { sessionId } = await req.json().catch(() => ({}));
    if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > 256) return Response.json({ error: 'invalid_request' }, { status: 400 });
    const records = await base44.asServiceRole.entities.VoiceSession.filter({ owner_id: user.id, session_id: sessionId }, { limit: 1 });
    if (!records.items?.length) return Response.json({ ended: true });
    await base44.asServiceRole.liveSessions.end(sessionId);
    await base44.asServiceRole.entities.VoiceSession.delete(records.items[0].id);
    return Response.json({ ended: true });
  } catch (error) {
    return Response.json({ error: 'session_end_error' }, { status: 500 });
  }
}