import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { hashPassword, signSessionToken, withSessionCookie } from '@/lib/server/auth'
import { fail, isDuplicateKeyError, readJson } from '@/lib/server/http'
import { serializeUser } from '@/lib/server/serializers'
import { registerSchema } from '@/lib/server/validation'
import type { DoctorDoc, UserDoc } from '@/lib/server/documents'

export async function POST(request: Request) {
  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')

  const parsed = registerSchema.safeParse(body)
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? 'Please check the form and try again', 422, {
      field: parsed.error.issues[0]?.path?.join('.'),
    })
  }

  const data = parsed.data
  const db = await getDb()
  const users = db.collection<UserDoc>(COLLECTIONS.users)
  const doctors = db.collection<DoctorDoc>(COLLECTIONS.doctors)

  const existing = await users.findOne({ email: data.email })
  if (existing) {
    return fail('An account with this email already exists. Please sign in instead.', 409)
  }

  const now = new Date()
  const userDoc: UserDoc = {
    _id: new ObjectId(),
    name: data.name,
    email: data.email,
    passwordHash: await hashPassword(data.password),
    role: data.role,
    image: data.image?.trim() || null,
    phone: null,
    bio: data.role === 'operator' ? data.bio : null,
    provider: 'credentials',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  }

  try {
    await users.insertOne(userDoc)
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return fail('An account with this email already exists. Please sign in instead.', 409)
    }
    throw error
  }

  if (data.role === 'operator') {
    const safeDocs = (data.documents ?? [])
      .filter((url) => /^https?:\/\//i.test(url) || /^\/images\//.test(url))
      .slice(0, 4)

    await doctors.insertOne({
      _id: userDoc._id,
      userId: userDoc._id,
      name: data.name,
      email: data.email,
      image: userDoc.image,
      department: data.department,
      specialization: data.specialization,
      qualifications: data.qualifications,
      licenseNumber: data.licenseNumber,
      experienceYears: data.experienceYears,
      consultationFee: data.consultationFee,
      clinic: data.clinic,
      city: data.city,
      address: data.address,
      bio: data.bio,
      languages: ['English', 'Bangla'],
      verified: false,
      verificationStatus: 'pending',
      rejectionReason: null,
      documents: safeDocs.length > 0 ? safeDocs : ['/images/docs/medical-license-sample.png'],
      rating: 0,
      ratingCount: 0,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    })
  }

  const token = await signSessionToken(userDoc)
  const response = NextResponse.json(
    {
      user: serializeUser(userDoc),
      message:
        data.role === 'operator'
          ? 'Application received. Our team will review your credentials within 1–2 business days.'
          : 'Welcome to CareSync. Your patient account is ready.',
    },
    { status: 201 }
  )
  return withSessionCookie(response, token)
}
