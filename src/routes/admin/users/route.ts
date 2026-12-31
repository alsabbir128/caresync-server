import { NextResponse } from '@/lib/server/next-server'
import type { Filter } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { escapeRegex, ok } from '@/lib/server/http'
import { serializeUser } from '@/lib/server/serializers'
import type { DoctorDoc, UserDoc } from '@/lib/server/documents'

export async function GET(request: Request) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')?.trim()
  const role = searchParams.get('role')
  const status = searchParams.get('status')

  const filter: Filter<UserDoc> = {}
  if (role && ['user', 'operator', 'admin'].includes(role)) filter.role = role as UserDoc['role']
  if (status && ['active', 'suspended'].includes(status)) filter.status = status as UserDoc['status']
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i')
    filter.$or = [{ name: rx }, { email: rx }]
  }

  const db = await getDb()
  const users = await db
    .collection<UserDoc>(COLLECTIONS.users)
    .find(filter, { projection: { passwordHash: 0 } })
    .sort({ createdAt: -1 })
    .limit(300)
    .toArray()

  const operatorIds = users.filter((u) => u.role === 'operator').map((u) => u._id)
  const doctorRows = operatorIds.length
    ? await db
        .collection<DoctorDoc>(COLLECTIONS.doctors)
        .find({ userId: { $in: operatorIds } }, { projection: { userId: 1, verificationStatus: 1, department: 1 } })
        .toArray()
    : []
  const doctorMap = new Map(doctorRows.map((d) => [d.userId.toString(), d]))

  return ok({
    users: users.map((user) => {
      const doctor = doctorMap.get(user._id.toString())
      return {
        ...serializeUser(user),
        doctorVerification: doctor?.verificationStatus ?? null,
        department: doctor?.department ?? null,
      }
    }),
  })
}
