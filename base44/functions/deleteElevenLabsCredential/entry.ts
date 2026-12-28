import { createClientFromRequest } from 'npm:@base44/sdk@0.8.68';
import { createDeleteElevenLabsCredentialHandler } from '../../shared/credentialVault.js';

const handler = createDeleteElevenLabsCredentialHandler({ createClientFromRequest });

export default function(req: Request): Promise<Response> {
  return handler(req);
}
