import { ObjectId, type Filter, type Sort } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import type {
  AppointmentDoc,
  ContactTicketDoc,
  DoctorDoc,
  PaymentDoc,
  ReviewDoc,
  SlotDoc,
} from '@/lib/server/documents'
import {
  toAppointment,
  toContactTicket,
  toDoctorDetail,
  toDoctorSummary,
  toPayment,
  toReview,
  toSlot,
} from '@/lib/server/serializers'
import { DEPARTMENTS, DEPARTMENT_SLUGS } from '@/lib/constants'
import { escapeRegex } from '@/lib/server/http'
import type {
  AdminAnalytics,
  Appointment,
  ContactTicket,
  DepartmentSummary,
  DoctorDetail,
  DoctorSummary,
  OperatorAnalytics,
  Paginated,
  Payment,
  Slot,
} from '@/lib/types'

export interface DoctorSearchParams {
  q?: string
  department?: string
  city?: string
  minFee?: number
  maxFee?: number
  sort?: string
  page?: number
  pageSize?: number
}

function todayString() {
  return new Date().toISOString().slice(0, 10)
}

function publicDoctorFilter(): Filter<DoctorDoc> {
  return { verificationStatus: 'approved', status: 'active' }
}

async function nextAvailableMap(doctorIds: string[]) {
  const db = await getDb()
  const objectIds = doctorIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id))

  if (objectIds.length === 0) return new Map<string, string>()

  const rows = await db
    .collection<SlotDoc>(COLLECTIONS.slots)
    .aggregate<{ _id: { toString(): string }; date: string; startTime: string }>([
      { $match: { doctorId: { $in: objectIds }, status: 'open', date: { $gte: todayString() } } },
      { $sort: { date: 1, startTime: 1 } },
      { $group: { _id: '$doctorId', date: { $first: '$date' }, startTime: { $first: '$startTime' } } },
    ])
    .toArray()

  return new Map(rows.map((row) => [row._id.toString(), `${row.date}T${row.startTime}`]))
}

export async function searchDoctors(params: DoctorSearchParams): Promise<Paginated<DoctorSummary>> {
  const db = await getDb()
  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.min(24, Math.max(1, params.pageSize ?? 6))
  const filter: Filter<DoctorDoc> = { ...publicDoctorFilter() }

  if (params.department && DEPARTMENT_SLUGS.includes(params.department)) {
    filter.department = params.department
  }

  if (params.city) {
    filter.city = new RegExp(`^${escapeRegex(params.city)}$`, 'i')
  }

  if (typeof params.minFee === 'number' && Number.isFinite(params.minFee)) {
    filter.consultationFee = { ...(filter.consultationFee as object), $gte: params.minFee }
  }
  if (typeof params.maxFee === 'number' && Number.isFinite(params.maxFee)) {
    filter.consultationFee = { ...(filter.consultationFee as object), $lte: params.maxFee }
  }

  if (params.q && params.q.trim()) {
    const rx = new RegExp(escapeRegex(params.q.trim()), 'i')
    filter.$or = [{ name: rx }, { specialization: rx }, { clinic: rx }, { qualifications: rx }]
  }

  let sort: Sort = { rating: -1, ratingCount: -1, experienceYears: -1 }
  switch (params.sort) {
    case 'fee-asc':
      sort = { consultationFee: 1, rating: -1 }
      break
    case 'fee-desc':
      sort = { consultationFee: -1, rating: -1 }
      break
    case 'experience':
      sort = { experienceYears: -1, rating: -1 }
      break
    case 'rating':
    default:
      sort = { rating: -1, ratingCount: -1, experienceYears: -1 }
  }

  const [docs, total] = await Promise.all([
    db
      .collection<DoctorDoc>(COLLECTIONS.doctors)
      .find(filter)
      .sort(sort)
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
    db.collection<DoctorDoc>(COLLECTIONS.doctors).countDocuments(filter),
  ])

  const availability = await nextAvailableMap(docs.map((d) => d._id.toString()))

  return {
    items: docs.map((doc) => toDoctorSummary(doc, availability.get(doc._id.toString()) ?? null)),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  }
}

export async function getFeaturedDoctors(limit = 6): Promise<DoctorSummary[]> {
  const result = await searchDoctors({ sort: 'rating', page: 1, pageSize: limit })
  return result.items
}

export async function getDoctorCities(): Promise<string[]> {
  const db = await getDb()
  const cities = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .distinct('city', publicDoctorFilter())
  return (cities as string[]).sort()
}

export async function getDepartmentStats(): Promise<DepartmentSummary[]> {
  const db = await getDb()
  const rows = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .aggregate<{ _id: string; doctors: number; feeFrom: number }>([
      { $match: publicDoctorFilter() },
      { $group: { _id: '$department', doctors: { $sum: 1 }, feeFrom: { $min: '$consultationFee' } } },
    ])
    .toArray()

  const map = new Map(rows.map((r) => [r._id, r]))
  return DEPARTMENTS.map((dept) => ({
    ...dept,
    doctorCount: map.get(dept.slug)?.doctors ?? 0,
    feeFrom: map.get(dept.slug)?.feeFrom ?? undefined,
  }))
}

export async function getDoctorDetail(id: string): Promise<DoctorDetail | null> {
  const db = await getDb()
  if (!ObjectId.isValid(id)) return null
  const objectId = new ObjectId(id)

  const doctor = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .findOne({ _id: objectId, ...publicDoctorFilter() })
  if (!doctor) return null

  const [slots, reviews] = await Promise.all([
    db
      .collection<SlotDoc>(COLLECTIONS.slots)
      .find({ doctorId: doctor._id, status: 'open', date: { $gte: todayString() } })
      .sort({ date: 1, startTime: 1 })
      .limit(30)
      .toArray(),
    db
      .collection<ReviewDoc>(COLLECTIONS.reviews)
      .find({ doctorId: doctor._id })
      .sort({ createdAt: -1 })
      .limit(8)
      .toArray(),
  ])

  return toDoctorDetail(doctor, slots, reviews)
}

export async function getDoctorSlots(doctorId: string, includeBooked = false): Promise<Slot[]> {
  const db = await getDb()
  if (!ObjectId.isValid(doctorId)) return []
  const filter: Filter<SlotDoc> = {
    doctorId: new ObjectId(doctorId),
    date: { $gte: todayString() },
  }
  if (!includeBooked) filter.status = 'open'
  const slots = await db
    .collection<SlotDoc>(COLLECTIONS.slots)
    .find(filter)
    .sort({ date: 1, startTime: 1 })
    .limit(100)
    .toArray()
  return slots.map(toSlot)
}

export async function getDoctorByUserId(userId: string) {
  if (!ObjectId.isValid(userId)) return null
  const db = await getDb()
  return db.collection<DoctorDoc>(COLLECTIONS.doctors).findOne({ userId: new ObjectId(userId) })
}

function emptySummary() {
  return {
    totalAppointments: 0,
    paidAppointments: 0,
    totalRevenue: 0,
    completed: 0,
    upcoming: 0,
    uniquePatients: 0,
    averageFee: 0,
  }
}

/**
 * Challenge 1 — MongoDB aggregation pipeline for operator analytics.
 * Uses $match, $group and $project across appointments, monthly revenue and patient ratings.
 */
export async function getOperatorAnalytics(doctorObjectId: ObjectId): Promise<OperatorAnalytics> {
  const db = await getDb()

  const [appointmentFacets] = await db
    .collection<AppointmentDoc>(COLLECTIONS.appointments)
    .aggregate<{
      summary: OperatorAnalytics['summary'][]
      monthly: OperatorAnalytics['monthly']
      statusBreakdown: OperatorAnalytics['statusBreakdown']
    }>([
      { $match: { doctorId: doctorObjectId } },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalAppointments: { $sum: 1 },
                paidAppointments: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] } },
                paidRevenue: {
                  $sum: {
                    $cond: [
                      { $and: [{ $eq: ['$paymentStatus', 'paid'] }, { $ne: ['$status', 'cancelled'] }] },
                      '$fee',
                      0,
                    ],
                  },
                },
                completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                upcoming: {
                  $sum: { $cond: [{ $in: ['$status', ['pending', 'confirmed', 'in-progress']] }, 1, 0] },
                },
                patients: { $addToSet: '$patientId' },
              },
            },
            {
              $project: {
                _id: 0,
                totalAppointments: 1,
                paidAppointments: 1,
                totalRevenue: '$paidRevenue',
                completed: 1,
                upcoming: 1,
                uniquePatients: { $size: '$patients' },
                averageFee: { $round: [{ $divide: ['$paidRevenue', { $max: ['$paidAppointments', 1] }] }, 2] },
              },
            },
          ],
          monthly: [
            { $match: { paymentStatus: 'paid', status: { $ne: 'cancelled' } } },
            {
              $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                revenue: { $sum: '$fee' },
                appointments: { $sum: 1 },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            { $project: { _id: 0, year: '$_id.year', month: '$_id.month', revenue: 1, appointments: 1 } },
          ],
          statusBreakdown: [
            { $group: { _id: '$status', count: { $sum: 1 } } },
            { $project: { _id: 0, status: '$_id', count: 1 } },
          ],
        },
      },
    ])
    .toArray()

  const [ratingAgg] = await db
    .collection<ReviewDoc>(COLLECTIONS.reviews)
    .aggregate<{ averageRating: number; reviewCount: number }>([
      { $match: { doctorId: doctorObjectId } },
      {
        $group: {
          _id: '$doctorId',
          averageRating: { $avg: '$rating' },
          reviewCount: { $sum: 1 },
        },
      },
      { $project: { _id: 0, averageRating: { $round: ['$averageRating', 1] }, reviewCount: 1 } },
    ])
    .toArray()

  return {
    summary: appointmentFacets?.summary?.[0] ?? emptySummary(),
    monthly: appointmentFacets?.monthly ?? [],
    statusBreakdown: appointmentFacets?.statusBreakdown ?? [],
    rating: ratingAgg ?? { averageRating: 0, reviewCount: 0 },
  }
}

export async function getAdminAnalytics(): Promise<AdminAnalytics> {
  const db = await getDb()
  const users = db.collection(COLLECTIONS.users)
  const doctors = db.collection<DoctorDoc>(COLLECTIONS.doctors)
  const appointments = db.collection<AppointmentDoc>(COLLECTIONS.appointments)
  const payments = db.collection<PaymentDoc>(COLLECTIONS.payments)

  const [
    totalPatients,
    totalDoctors,
    verifiedDoctors,
    pendingDoctors,
    totalAppointments,
    activeAppointments,
    revenueAgg,
    monthly,
    statusBreakdown,
    departmentStats,
    appointmentDeptStats,
  ] = await Promise.all([
    users.countDocuments({ role: 'user' }),
    doctors.countDocuments({}),
    doctors.countDocuments({ verified: true }),
    doctors.countDocuments({ verificationStatus: 'pending' }),
    appointments.countDocuments({}),
    appointments.countDocuments({ status: { $in: ['pending', 'confirmed', 'in-progress'] } }),
    appointments
      .aggregate<{ total: number }>([
        { $match: { paymentStatus: 'paid', status: { $ne: 'cancelled' } } },
        { $group: { _id: null, total: { $sum: '$fee' } } },
        { $project: { _id: 0, total: 1 } },
      ])
      .toArray(),
    appointments
      .aggregate<{ year: number; month: number; revenue: number; appointments: number }>([
        { $match: { paymentStatus: 'paid', status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
            revenue: { $sum: '$fee' },
            appointments: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
        { $project: { _id: 0, year: '$_id.year', month: '$_id.month', revenue: 1, appointments: 1 } },
      ])
      .toArray(),
    appointments
      .aggregate<{ status: string; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ])
      .toArray(),
    doctors
      .aggregate<{ department: string; doctors: number }>([
        { $group: { _id: '$department', doctors: { $sum: 1 } } },
        { $project: { _id: 0, department: '$_id', doctors: 1 } },
      ])
      .toArray(),
    appointments
      .aggregate<{ department: string; appointments: number; revenue: number }>([
        {
          $group: {
            _id: '$doctorDepartment',
            appointments: { $sum: 1 },
            revenue: {
              $sum: { $cond: [{ $and: [{ $eq: ['$paymentStatus', 'paid'] }, { $ne: ['$status', 'cancelled'] }] }, '$fee', 0] },
            },
          },
        },
        { $project: { _id: 0, department: '$_id', appointments: 1, revenue: 1 } },
      ])
      .toArray(),
  ])

  const doctorMap = new Map(departmentStats.map((d) => [d.department, d.doctors]))
  const deptMap = new Map(appointmentDeptStats.map((d) => [d.department, d]))

  const topDepartments = DEPARTMENTS.map((dept) => ({
    department: dept.name,
    slug: dept.slug,
    doctors: doctorMap.get(dept.slug) ?? 0,
    appointments: deptMap.get(dept.slug)?.appointments ?? 0,
    revenue: deptMap.get(dept.slug)?.revenue ?? 0,
  }))
    .sort((a, b) => b.appointments - a.appointments)
    .slice(0, 6)

  const totalRevenue = revenueAgg[0]?.total ?? 0

  return {
    totals: {
      totalUsers: totalPatients,
      totalPatients,
      totalDoctors,
      verifiedDoctors,
      pendingDoctors,
      totalAppointments,
      activeAppointments,
      totalRevenue,
    },
    monthly,
    statusBreakdown,
    topDepartments,
  }
}

export async function getPatientAppointments(patientId: ObjectId): Promise<Appointment[]> {
  const db = await getDb()
  const docs = await db
    .collection<AppointmentDoc>(COLLECTIONS.appointments)
    .find({ patientId })
    .sort({ date: -1, startTime: -1 })
    .limit(100)
    .toArray()
  return docs.map(toAppointment)
}

export async function getPatientPayments(patientId: ObjectId): Promise<Payment[]> {
  const db = await getDb()
  const docs = await db
    .collection<PaymentDoc>(COLLECTIONS.payments)
    .find({ userId: patientId })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray()
  return docs.map(toPayment)
}

export async function getSavedSpecialists(userId: ObjectId): Promise<DoctorSummary[]> {
  const db = await getDb()
  const saved = await db
    .collection(COLLECTIONS.savedSpecialists)
    .find({ userId })
    .sort({ createdAt: -1 })
    .toArray()
  const ids = saved.map((s) => s.doctorId).filter(Boolean)
  if (ids.length === 0) return []
  const doctors = await db
    .collection<DoctorDoc>(COLLECTIONS.doctors)
    .find({ _id: { $in: ids }, ...publicDoctorFilter() })
    .toArray()
  const availability = await nextAvailableMap(doctors.map((d) => d._id.toString()))
  const order = new Map(ids.map((id, i) => [id.toString(), i]))
  return doctors
    .map((doc) => toDoctorSummary(doc, availability.get(doc._id.toString()) ?? null))
    .sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
}

export async function getReviewsList(limit = 30) {
  const db = await getDb()
  const docs = await db
    .collection<ReviewDoc>(COLLECTIONS.reviews)
    .find({})
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()
  return docs.map(toReview)
}

export async function getContactTickets(): Promise<ContactTicket[]> {
  const db = await getDb()
  const docs = await db
    .collection<ContactTicketDoc>(COLLECTIONS.contactTickets)
    .find({})
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray()
  return docs.map(toContactTicket)
}
