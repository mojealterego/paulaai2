import { createClientFromRequest } from "npm:@base44/sdk@0.8.68";
import { secrets } from "base44:runtime";
import { createP17GatewayHandler } from "../../shared/p17Gateway.js";

export default async function(req: Request): Promise<Response> {
  const handler = createP17GatewayHandler({ createClientFromRequest, secrets });
  return handler(req);
}
