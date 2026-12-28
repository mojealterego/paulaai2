import { createClientFromRequest } from 'npm:@base44/sdk@0.8.68';
import { secrets } from 'base44:runtime';
import { createSaveElevenLabsCredentialHandler } from '../../shared/credentialVault.js';

const handler = createSaveElevenLabsCredentialHandler({ createClientFromRequest, secrets });

export default function(req: Request): Promise<Response> {
  return handler(req);
}
