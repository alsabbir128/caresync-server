import { ok } from '@/lib/server/http'
import { getDepartmentStats } from '@/lib/server/queries'

export async function GET() {
  const departments = await getDepartmentStats()
  return ok({ departments })
}
