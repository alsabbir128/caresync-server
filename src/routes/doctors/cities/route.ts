import { ok } from '@/lib/server/http'
import { getDoctorCities } from '@/lib/server/queries'

/** GET /api/doctors/cities — distinct cities that have at least one approved, active specialist. */
export async function GET() {
  const cities = await getDoctorCities()
  return ok({ cities })
}
