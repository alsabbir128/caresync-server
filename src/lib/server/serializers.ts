import type { ObjectId, WithId } from 'mongodb'
import type {
  AppointmentDoc,
  ContactTicketDoc,
  DoctorDoc,
  PaymentDoc,
  ReviewDoc,
  SlotDoc,
  UserDoc,
} from '@/lib/server/documents'
import type {
  Appointment,
  ContactTicket,
  DoctorDetail,
  DoctorSummary,
  Payment,
  Review,
  SessionUser,
  Slot,
} from '@/lib/types'

export function serializeUser(user: WithId<UserDoc> | UserDoc): SessionUser & {
  phone: string | null
  bio: string | null
  createdAt: string
  provider: string
} {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    status: user.status,
    phone: user.phone ?? null,
    bio: user.bio ?? null,
    createdAt: user.createdAt?.toISOString?.() ?? new Date().toISOString(),
    provider: user.provider ?? 'credentials',
  }
}

export function toDoctorSummary(doc: WithId<DoctorDoc> | DoctorDoc, nextAvailable?: string | null): DoctorSummary {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    name: doc.name,
    image: doc.image ?? null,
    department: doc.department,
    specialization: doc.specialization,
    qualifications: doc.qualifications,
    experienceYears: doc.experienceYears,
    consultationFee: doc.consultationFee,
    clinic: doc.clinic,
    city: doc.city,
    rating: doc.rating ?? 0,
    ratingCount: doc.ratingCount ?? 0,
    verified: Boolean(doc.verified),
    nextAvailable: nextAvailable ?? null,
  }
}

export function toSlot(doc: WithId<SlotDoc> | SlotDoc): Slot {
  return {
    id: doc._id.toString(),
    doctorId: doc.doctorId.toString(),
    doctorName: doc.doctorName,
    clinic: doc.clinic,
    date: doc.date,
    startTime: doc.startTime,
    endTime: doc.endTime,
    fee: doc.fee,
    mode: doc.mode,
    status: doc.status,
    createdAt: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
  }
}

export function toReview(doc: WithId<ReviewDoc> | ReviewDoc): Review {
  return {
    id: doc._id.toString(),
    doctorId: doc.doctorId.toString(),
    patientId: doc.patientId.toString(),
    patientName: doc.patientName,
    patientImage: doc.patientImage ?? null,
    rating: doc.rating,
    comment: doc.comment,
    createdAt: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
  }
}

export function toDoctorDetail(
  doc: WithId<DoctorDoc> | DoctorDoc,
  slots: (WithId<SlotDoc> | SlotDoc)[],
  reviews: (WithId<ReviewDoc> | ReviewDoc)[]
): DoctorDetail {
  return {
    ...toDoctorSummary(doc),
    email: doc.email,
    licenseNumber: doc.licenseNumber,
    address: doc.address,
    bio: doc.bio,
    languages: doc.languages ?? [],
    verificationStatus: doc.verificationStatus,
    rejectionReason: doc.rejectionReason ?? null,
    documents: doc.documents ?? [],
    status: doc.status,
    createdAt: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
    slots: slots.map(toSlot),
    reviews: reviews.map(toReview),
  }
}

export function toAppointment(doc: WithId<AppointmentDoc> | AppointmentDoc): Appointment {
  return {
    id: doc._id.toString(),
    bookingRef: doc.bookingRef,
    doctorId: doc.doctorId.toString(),
    doctorName: doc.doctorName,
    doctorImage: doc.doctorImage ?? null,
    doctorDepartment: doc.doctorDepartment,
    doctorSpecialization: doc.doctorSpecialization,
    clinic: doc.clinic,
    patientId: doc.patientId.toString(),
    patientName: doc.patientName,
    patientEmail: doc.patientEmail,
    patientPhone: doc.patientPhone ?? null,
    slotId: doc.slotId.toString(),
    date: doc.date,
    startTime: doc.startTime,
    endTime: doc.endTime,
    fee: doc.fee,
    mode: doc.mode,
    status: doc.status,
    paymentStatus: doc.paymentStatus,
    symptoms: doc.symptoms ?? null,
    prescription: doc.prescription ?? null,
    notesUrl: doc.notesUrl ?? null,
    notesTitle: doc.notesTitle ?? null,
    attended: doc.attended ?? null,
    attendedAt: doc.attendedAt ? doc.attendedAt.toISOString() : null,
    transactionId: doc.transactionId ?? null,
    createdAt: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
    updatedAt: doc.updatedAt?.toISOString?.() ?? new Date().toISOString(),
  }
}

export function toPayment(doc: WithId<PaymentDoc> | PaymentDoc): Payment {
  return {
    id: doc._id.toString(),
    appointmentId: doc.appointmentId.toString(),
    bookingRef: doc.bookingRef,
    userId: doc.userId.toString(),
    patientName: doc.patientName,
    doctorName: doc.doctorName,
    amount: doc.amount,
    currency: doc.currency ?? 'BDT',
    status: doc.status,
    gateway: doc.gateway,
    transactionId: doc.transactionId,
    gatewayValidationId: doc.gatewayValidationId ?? null,
    cardType: doc.cardType ?? null,
    createdAt: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
    paidAt: doc.paidAt ? doc.paidAt.toISOString() : null,
  }
}

export function toContactTicket(doc: WithId<ContactTicketDoc> | ContactTicketDoc): ContactTicket {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    subject: doc.subject,
    message: doc.message,
    status: doc.status,
    createdAt: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
  }
}

export function idString(value: ObjectId | string) {
  return value.toString()
}
