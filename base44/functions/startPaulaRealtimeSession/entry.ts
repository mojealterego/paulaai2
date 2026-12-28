import { createClientFromRequest } from 'npm:@base44/sdk@0.8.68';
import { secrets } from 'base44:runtime';
import { createPaulaRealtimeSessionHandler } from '../../shared/elevenLabsRealtime.js';

const handler = createPaulaRealtimeSessionHandler({ createClientFromRequest, secrets });

export default function(req: Request): Promise<Response> {
  return handler(req);
}
