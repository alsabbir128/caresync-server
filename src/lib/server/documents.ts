import type { ObjectId } from 'mongodb'
import type {
  AccountStatus,
  AppointmentStatus,
  ConsultationMode,
  PaymentStatus,
  Role,
  VerificationStatus,
} from '@/lib/types'

export interface UserDoc {
  _id: ObjectId
  name: string
  email: string
  passwordHash: string
  role: Role
  image: string | null
  phone?: string | null
  bio?: string | null
  provider: 'credentials' | 'google'
  status: AccountStatus
  createdAt: Date
  updatedAt: Date
}

export interface DoctorDoc {
  _id: ObjectId
  userId: ObjectId
  name: string
  email: string
  image: string | null
  department: string
  specialization: string
  qualifications: string
  licenseNumber: string
  experienceYears: number
  consultationFee: number
  clinic: string
  city: string
  address: string
  bio: string
  languages: string[]
  verified: boolean
  verificationStatus: VerificationStatus
  rejectionReason?: string | null
  documents: string[]
  rating: number
  ratingCount: number
  status: AccountStatus
  createdAt: Date
  updatedAt: Date
}

export interface SlotDoc {
  _id: ObjectId
  doctorId: ObjectId
  doctorName: string
  clinic: string
  date: string
  startTime: string
  endTime: string
  fee: number
  mode: ConsultationMode
  status: 'open' | 'booked' | 'closed'
  createdAt: Date
  updatedAt: Date
}

export interface AppointmentDoc {
  _id: ObjectId
  bookingRef: string
  doctorId: ObjectId
  doctorName: string
  doctorImage: string | null
  doctorDepartment: string
  doctorSpecialization: string
  clinic: string
  patientId: ObjectId
  patientName: string
  patientEmail: string
  patientPhone?: string | null
  slotId: ObjectId
  date: string
  startTime: string
  endTime: string
  fee: number
  mode: ConsultationMode
  status: AppointmentStatus
  paymentStatus: PaymentStatus
  symptoms?: string | null
  prescription?: string | null
  notesUrl?: string | null
  notesTitle?: string | null
  attended?: boolean | null
  attendedAt?: Date | null
  transactionId?: string | null
  createdAt: Date
  updatedAt: Date
}

export interface PaymentDoc {
  _id: ObjectId
  appointmentId: ObjectId
  bookingRef: string
  userId: ObjectId
  patientName: string
  doctorName: string
  amount: number
  currency: string
  status: PaymentStatus
  gateway: 'sslcommerz' | 'sandbox'
  transactionId: string
  gatewaySessionToken?: string | null
  gatewayValidationId?: string | null
  cardType?: string | null
  createdAt: Date
  paidAt?: Date | null
}

export interface ReviewDoc {
  _id: ObjectId
  doctorId: ObjectId
  patientId: ObjectId
  patientName: string
  patientImage?: string | null
  rating: number
  comment: string
  createdAt: Date
}

export interface SavedDoc {
  _id: ObjectId
  userId: ObjectId
  doctorId: ObjectId
  createdAt: Date
}

export interface ContactTicketDoc {
  _id: ObjectId
  name: string
  email: string
  subject: string
  message: string
  status: 'open' | 'resolved'
  createdAt: Date
}
