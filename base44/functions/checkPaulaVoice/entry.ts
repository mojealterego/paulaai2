import { createClientFromRequest } from 'npm:@base44/sdk@0.8.68';
import { secrets } from 'base44:runtime';
import { createPaulaVoiceStatusHandler } from '../../shared/elevenLabs.js';

const handler = createPaulaVoiceStatusHandler({ createClientFromRequest, secrets });

export default function(req: Request): Promise<Response> {
  return handler(req);
}
