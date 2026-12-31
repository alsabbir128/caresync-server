import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { created, fail, ok, readJson } from '@/lib/server/http'
import { toReview } from '@/lib/server/serializers'
import { reviewSchema } from '@/lib/server/validation'
import type { AppointmentDoc, DoctorDoc, ReviewDoc } from '@/lib/server/documents'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session
  if (session.role !== 'user') {
    return fail('Only patients can review a specialist.', 403)
  }

  const { id } = await params
  if (!ObjectId.isValid(id)) return fail('Specialist not found.', 404)
  const doctorId = new ObjectId(id)

  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')
  const parsed = reviewSchema.safeParse(body)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Please check your review', 422)

  const db = await getDb()
  const doctor = await db.collection<DoctorDoc>(COLLECTIONS.doctors).findOne({ _id: doctorId })
  if (!doctor || doctor.verificationStatus !== 'approved') {
    return fail('Specialist not found.', 404)
  }

  const patientId = new ObjectId(session.id)
  const completed = await db.collection<AppointmentDoc>(COLLECTIONS.appointments).findOne({
    doctorId,
    patientId,
    status: 'completed',
  })
  if (!completed) {
    return fail('You can review a specialist after a completed consultation.', 403)
  }

  const reviews = db.collection<ReviewDoc>(COLLECTIONS.reviews)
  const now = new Date()

  const existing = await reviews.findOne({ doctorId, patientId })
  let reviewDoc: ReviewDoc

  if (existing) {
    const updated = await reviews.findOneAndUpdate(
      { _id: existing._id },
      { $set: { rating: parsed.data.rating, comment: parsed.data.comment, createdAt: now } },
      { returnDocument: 'after' }
    )
    reviewDoc = updated ?? existing
  } else {
    reviewDoc = {
      _id: new ObjectId(),
      doctorId,
      patientId,
      patientName: session.name,
      patientImage: session.image ?? null,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      createdAt: now,
    }
    try {
      await reviews.insertOne(reviewDoc)
    } catch {
      return fail('You have already reviewed this specialist. Refresh and try again.', 409)
    }
  }

  const [agg] = await reviews
    .aggregate<{ averageRating: number; reviewCount: number }>([
      { $match: { doctorId } },
      { $group: { _id: '$doctorId', averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
      { $project: { _id: 0, averageRating: { $round: ['$averageRating', 1] }, reviewCount: 1 } },
    ])
    .toArray()

  await db.collection<DoctorDoc>(COLLECTIONS.doctors).updateOne(
    { _id: doctorId },
    {
      $set: {
        rating: agg?.averageRating ?? 0,
        ratingCount: agg?.reviewCount ?? 0,
        updatedAt: now,
      },
    }
  )

  return created({
    review: toReview(reviewDoc),
    rating: agg?.averageRating ?? 0,
    ratingCount: agg?.reviewCount ?? 0,
    message: existing ? 'Your review has been updated.' : 'Thank you for sharing your experience.',
  })
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!ObjectId.isValid(id)) return fail('Specialist not found.', 404)
  const db = await getDb()
  const docs = await db
    .collection<ReviewDoc>(COLLECTIONS.reviews)
    .find({ doctorId: new ObjectId(id) })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray()
  return ok({ reviews: docs.map(toReview) })
}
