import { NextResponse } from '@/lib/server/next-server'
import { requireSession } from '@/lib/server/auth'
import { ok } from '@/lib/server/http'
import { getContactTickets } from '@/lib/server/queries'

export async function GET(request: Request) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const tickets = await getContactTickets()
  return ok({ tickets })
}
