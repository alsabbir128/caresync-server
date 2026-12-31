import { fail, ok } from '@/lib/server/http'
import { getDoctorDetail } from '@/lib/server/queries'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const doctor = await getDoctorDetail(id)
  if (!doctor) return fail('Specialist not found or not yet verified.', 404)
  return ok(doctor)
}
