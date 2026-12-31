import { NextResponse } from '@/lib/server/next-server'
import type { Filter } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { escapeRegex, getPagination, ok } from '@/lib/server/http'
import { toAppointment } from '@/lib/server/serializers'
import type { AppointmentDoc } from '@/lib/server/documents'

export async function GET(request: Request) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const { searchParams } = new URL(request.url)
  const { page, pageSize, skip } = getPagination(searchParams, 10)
  const status = searchParams.get('status')
  const q = searchParams.get('q')?.trim()

  const filter: Filter<AppointmentDoc> = {}
  if (status && ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled'].includes(status)) {
    filter.status = status as AppointmentDoc['status']
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i')
    filter.$or = [
      { bookingRef: rx },
      { patientName: rx },
      { patientEmail: rx },
      { doctorName: rx },
      { transactionId: rx },
    ]
  }

  const db = await getDb()
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)
  const [docs, total] = await Promise.all([
    appointments.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize).toArray(),
    appointments.countDocuments(filter),
  ])

  return ok({
    items: docs.map(toAppointment),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  })
}
