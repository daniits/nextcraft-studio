import { z } from "zod";
import { ApiError, handle, ok, parseBody } from "@/lib/server/api";
import { RenewError, renewPackage } from "@/lib/server/wa-package";
import { kickQueue, waLog } from "@/lib/server/whatsapp";

/** { code } — renew the message package with a code from the owner (when it can't come over WhatsApp). */
export const POST = handle(async (req: Request) => {
  const { code } = await parseBody(req, z.object({ code: z.string().min(1).max(2000) }));
  try {
    const pkg = await renewPackage(code);
    waLog(`package renewed (typed code): ${pkg.limit} messages`);
    kickQueue();
    return ok(pkg);
  } catch (e) {
    if (e instanceof RenewError) throw new ApiError(400, e.message);
    throw e;
  }
});
