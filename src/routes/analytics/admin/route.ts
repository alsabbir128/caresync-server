import { NextResponse } from '@/lib/server/next-server'
import { requireSession } from '@/lib/server/auth'
import { ok } from '@/lib/server/http'
import { getAdminAnalytics } from '@/lib/server/queries'

export async function GET(request: Request) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const analytics = await getAdminAnalytics()
  return ok({ analytics })
}
