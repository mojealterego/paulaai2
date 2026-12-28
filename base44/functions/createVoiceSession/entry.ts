export default function(_req: Request): Response {
  return Response.json(
    { error: 'legacy_voice_provider_disabled', replacement: 'startPaulaRealtimeSession' },
    { status: 410 },
  );
}
