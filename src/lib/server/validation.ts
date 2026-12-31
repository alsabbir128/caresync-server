import { z } from 'zod'
import { DEPARTMENT_SLUGS } from '@/lib/constants'

export const passwordSchema = z
  .string()
  .min(6, 'Password must be at least 6 characters')
  .max(72, 'Password is too long')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')

const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) => value === '' || /^https?:\/\//i.test(value) || /^\/images\//.test(value),
    'Image must be a valid URL'
  )
  .optional()

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time format HH:mm')

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use date format YYYY-MM-DD')

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  password: z.string().min(1, 'Password is required'),
})

export const patientRegisterSchema = z.object({
  role: z.literal('user'),
  name: z.string().trim().min(2, 'Full name is required').max(80),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  password: passwordSchema,
  image: imageUrlSchema,
})

export const doctorRegisterSchema = z.object({
  role: z.literal('operator'),
  name: z.string().trim().min(2, 'Full name is required').max(80),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  password: passwordSchema,
  image: imageUrlSchema,
  department: z.enum(DEPARTMENT_SLUGS),
  specialization: z.string().trim().min(3, 'Specialization is required').max(100),
  qualifications: z.string().trim().min(3, 'Qualifications are required').max(160),
  licenseNumber: z.string().trim().min(4, 'Medical license number is required').max(60),
  experienceYears: z.coerce.number().int().min(0).max(60),
  consultationFee: z.coerce.number().min(100, 'Minimum fee is Tk 100').max(50000, 'Maximum fee is Tk 50,000'),
  clinic: z.string().trim().min(3, 'Clinic affiliation is required').max(120),
  city: z.enum(['Dhaka', 'Chattogram', 'Sylhet', 'Khulna', 'Rajshahi']),
  address: z.string().trim().min(4, 'Chamber address is required').max(200),
  bio: z.string().trim().min(30, 'Please write at least 30 characters').max(1200),
  documents: z.array(z.string().trim().max(500)).max(4).optional(),
})

export const registerSchema = z.discriminatedUnion('role', [patientRegisterSchema, doctorRegisterSchema])

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .max(24)
    .refine((v) => v === '' || /^[+0-9\s-]{6,24}$/.test(v), 'Enter a valid phone number')
    .optional(),
  bio: z.string().trim().max(600).optional(),
  image: imageUrlSchema,
})

export const slotSchema = z
  .object({
    date: dateSchema,
    startTime: timeSchema,
    endTime: timeSchema,
    fee: z.coerce.number().min(100, 'Minimum fee is Tk 100').max(50000, 'Maximum fee is Tk 50,000'),
    mode: z.enum(['online', 'in-person']),
  })
  .refine((v) => v.startTime < v.endTime, { message: 'End time must be after start time', path: ['endTime'] })

export const slotUpdateSchema = slotSchema

export const appointmentSchema = z.object({
  slotId: z.string().min(1),
  symptoms: z.string().trim().max(1000).optional(),
})

export const appointmentUpdateSchema = z.object({
  action: z.enum(['cancel', 'start', 'complete', 'confirm', 'attend', 'no-show', 'prescription', 'notes']),
  prescription: z.string().trim().max(4000).optional(),
  notesUrl: z.string().trim().max(500).optional(),
  notesTitle: z.string().trim().max(120).optional(),
})

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Choose a rating').max(5),
  comment: z.string().trim().min(5, 'Tell other patients about your visit').max(1000),
})

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  subject: z.string().trim().min(3, 'Subject is required').max(140),
  message: z.string().trim().min(10, 'Please share a few more details').max(2000),
})

export const adminDoctorActionSchema = z.object({
  action: z.enum(['approve', 'reject', 'verify', 'unverify', 'suspend', 'reactivate']),
  reason: z.string().trim().max(300).optional(),
})

export const adminUserActionSchema = z.object({
  action: z.enum(['set-role', 'suspend', 'reactivate']),
  role: z.enum(['user', 'operator', 'admin']).optional(),
})

export const sandboxPaymentSchema = z.object({
  ref: z.string().min(4),
  outcome: z.enum(['success', 'fail', 'cancel']),
  token: z.string().min(10),
})
