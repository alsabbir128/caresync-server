import { NextResponse } from '@/lib/server/next-server'
import { withClearedSessionCookie } from '@/lib/server/auth'

export async function POST() {
  const response = NextResponse.json({ message: 'You have been signed out.' })
  return withClearedSessionCookie(response)
}
