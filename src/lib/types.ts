export type Role = 'user' | 'operator' | 'admin'

export type AccountStatus = 'active' | 'suspended'

export type VerificationStatus = 'pending' | 'approved' | 'rejected'

export type AppointmentStatus = 'pending' | 'confirmed' | 'in-progress' | 'completed' | 'cancelled'

export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded'

export type ConsultationMode = 'online' | 'in-person'

export interface SessionUser {
  id: string
  name: string
  email: string
  role: Role
  image?: string | null
  status: AccountStatus
}

export interface DoctorSummary {
  id: string
  userId: string
  name: string
  image: string | null
  department: string
  specialization: string
  qualifications: string
  experienceYears: number
  consultationFee: number
  clinic: string
  city: string
  rating: number
  ratingCount: number
  verified: boolean
  nextAvailable?: string | null
}

export interface DoctorDetail extends DoctorSummary {
  email: string
  licenseNumber: string
  address: string
  bio: string
  languages: string[]
  verificationStatus: VerificationStatus
  rejectionReason?: string | null
  documents: string[]
  status: AccountStatus
  createdAt: string
  slots: Slot[]
  reviews: Review[]
}

export interface Slot {
  id: string
  doctorId: string
  doctorName: string
  clinic: string
  date: string
  startTime: string
  endTime: string
  fee: number
  mode: ConsultationMode
  status: 'open' | 'booked' | 'closed'
  createdAt: string
}

export interface Appointment {
  id: string
  bookingRef: string
  doctorId: string
  doctorName: string
  doctorImage: string | null
  doctorDepartment: string
  doctorSpecialization: string
  clinic: string
  patientId: string
  patientName: string
  patientEmail: string
  patientPhone?: string | null
  slotId: string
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
  attendedAt?: string | null
  transactionId?: string | null
  createdAt: string
  updatedAt: string
}

export interface Payment {
  id: string
  appointmentId: string
  bookingRef: string
  userId: string
  patientName: string
  doctorName: string
  amount: number
  currency: string
  status: PaymentStatus
  gateway: 'sslcommerz' | 'sandbox'
  transactionId: string
  gatewayValidationId?: string | null
  cardType?: string | null
  createdAt: string
  paidAt?: string | null
}

export interface PatientPayment extends Payment {
  appointment: Appointment | null
}

export interface Review {
  id: string
  doctorId: string
  patientId: string
  patientName: string
  patientImage?: string | null
  rating: number
  comment: string
  createdAt: string
}

export interface DepartmentSummary {
  slug: string
  name: string
  tagline: string
  description: string
  conditions: string[]
  icon: string
  doctorCount?: number
  feeFrom?: number
}

export interface ContactTicket {
  id: string
  name: string
  email: string
  subject: string
  message: string
  status: 'open' | 'resolved'
  createdAt: string
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface OperatorAnalytics {
  summary: {
    totalAppointments: number
    paidAppointments: number
    totalRevenue: number
    completed: number
    upcoming: number
    uniquePatients: number
    averageFee: number
  }
  monthly: { year: number; month: number; revenue: number; appointments: number }[]
  rating: { averageRating: number; reviewCount: number }
  statusBreakdown: { status: string; count: number }[]
}

export interface AdminAnalytics {
  totals: {
    totalUsers: number
    totalPatients: number
    totalDoctors: number
    verifiedDoctors: number
    pendingDoctors: number
    totalAppointments: number
    activeAppointments: number
    totalRevenue: number
  }
  monthly: { year: number; month: number; revenue: number; appointments: number }[]
  statusBreakdown: { status: string; count: number }[]
  topDepartments: { department: string; doctors: number; appointments: number; revenue: number }[]
}
