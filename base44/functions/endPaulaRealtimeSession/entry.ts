import { createClientFromRequest } from 'npm:@base44/sdk@0.8.68';
import { createEndPaulaRealtimeSessionHandler } from '../../shared/elevenLabsRealtime.js';

const handler = createEndPaulaRealtimeSessionHandler({ createClientFromRequest });

export default function(req: Request): Promise<Response> {
  return handler(req);
}
