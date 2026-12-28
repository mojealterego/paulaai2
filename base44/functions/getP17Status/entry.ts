import { createClientFromRequest } from "npm:@base44/sdk@0.8.68";
import { secrets } from "base44:runtime";
import { createP17StatusHandler } from "../../shared/p17Status.js";

const handler = createP17StatusHandler({ createClientFromRequest, secrets });

export default function(req: Request): Promise<Response> {
  return handler(req);
}
