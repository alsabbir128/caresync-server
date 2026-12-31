import { NextResponse } from '@/lib/server/next-server'
import type { Filter } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { escapeRegex, getPagination, ok } from '@/lib/server/http'
import { toPayment } from '@/lib/server/serializers'
import type { PaymentDoc } from '@/lib/server/documents'

export async function GET(request: Request) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const { searchParams } = new URL(request.url)
  const { page, pageSize, skip } = getPagination(searchParams, 10)
  const status = searchParams.get('status')
  const q = searchParams.get('q')?.trim()

  const filter: Filter<PaymentDoc> = {}
  if (status && ['pending', 'paid', 'failed', 'cancelled', 'refunded'].includes(status)) {
    filter.status = status as PaymentDoc['status']
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i')
    filter.$or = [
      { transactionId: rx },
      { bookingRef: rx },
      { patientName: rx },
      { doctorName: rx },
    ]
  }

  const db = await getDb()
  const payments = db.collection<PaymentDoc>(COLLECTIONS.payments)
  const [docs, total, settledAgg] = await Promise.all([
    payments.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize).toArray(),
    payments.countDocuments(filter),
    payments
      .aggregate<{ total: number; count: number }>([
        { $match: { status: 'paid' } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $project: { _id: 0, total: 1, count: 1 } },
      ])
      .toArray(),
  ])

  return ok({
    items: docs.map(toPayment),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    summary: {
      settledTotal: settledAgg[0]?.total ?? 0,
      settledCount: settledAgg[0]?.count ?? 0,
    },
  })
}
