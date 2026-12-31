import { ok } from '@/lib/server/http'
import { sslcommerzConfigured } from '@/lib/server/payments'

/** GET /api/payments/config — tells the client whether to use the live gateway or the sandbox simulator. */
export async function GET() {
  return ok({ sandboxMode: !sslcommerzConfigured() })
}
