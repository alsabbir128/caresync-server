import { ok } from '@/lib/server/http'

/** GET /api/auth/providers — which sign-in methods the API has credentials configured for. */
export async function GET() {
  const google = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
  return ok({ google })
}
