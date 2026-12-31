import { NextResponse } from '@/lib/server/next-server'
import type { Filter } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { escapeRegex, ok } from '@/lib/server/http'
import { toDoctorDetail } from '@/lib/server/serializers'
import type { DoctorDoc } from '@/lib/server/documents'

export async function GET(request: Request) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status')
  const q = searchParams.get('q')?.trim()

  const filter: Filter<DoctorDoc> = {}
  if (status && ['pending', 'approved', 'rejected'].includes(status)) {
    filter.verificationStatus = status as DoctorDoc['verificationStatus']
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i')
    filter.$or = [{ name: rx }, { email: rx }, { licenseNumber: rx }, { department: rx }]
  }

  const db = await getDb()
  const doctors = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .find(filter)
    .sort({ verificationStatus: 1, createdAt: -1 })
    .limit(200)
    .toArray()

  return ok({ doctors: doctors.map((doc) => toDoctorDetail(doc, [], [])) })
}
