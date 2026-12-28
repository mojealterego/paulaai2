import { createClientFromRequest } from 'npm:@base44/sdk@0.8.68';
import { createEndVoiceSessionHandler } from '../../shared/voiceSessions.js';

const handler = createEndVoiceSessionHandler({ createClientFromRequest });

export default function(req: Request): Promise<Response> {
  return handler(req);
}
