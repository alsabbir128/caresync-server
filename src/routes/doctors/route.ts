import { NextRequest } from '@/lib/server/next-server'
import { ok } from '@/lib/server/http'
import { searchDoctors } from '@/lib/server/queries'

/**
 * Challenge 4 — compound search with filtering, sorting and pagination.
 * GET /api/doctors?q=&department=&city=&minFee=&maxFee=&sort=&page=&pageSize=
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const toNumber = (key: string) => {
    const raw = searchParams.get(key)
    if (raw === null || raw === '') return undefined
    const value = Number(raw)
    return Number.isFinite(value) ? value : undefined
  }

  const result = await searchDoctors({
    q: searchParams.get('q') ?? undefined,
    department: searchParams.get('department') ?? undefined,
    city: searchParams.get('city') ?? undefined,
    minFee: toNumber('minFee'),
    maxFee: toNumber('maxFee'),
    sort: searchParams.get('sort') ?? undefined,
    page: toNumber('page') ?? 1,
    pageSize: toNumber('pageSize') ?? 6,
  })

  return ok(result)
}
