import type { DepartmentSummary } from '@/lib/types'

export const SITE = {
  name: 'CareSync',
  tagline: 'Next-Gen Telehealth & Specialist Care Booking',
  url: 'https://caresync-health.vercel.app',
  supportEmail: 'support@caresync.com',
  supportPhone: '+880 1700-000 112',
  emergencyLine: '+880 1700-000 999',
  emergencyNumber: '999',
  address: 'House 12, Road 7, Dhanmondi, Dhaka 1205, Bangladesh',
  adminEmail: 'admin@caresync.com',
} as const

export const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/specialists', label: 'Find Specialists' },
  { href: '/departments', label: 'Clinics & Departments' },
  { href: '/how-it-works', label: 'How It Works' },
  { href: '/ai-assistant', label: 'AI Health Assistant' },
] as const

export const DEPARTMENTS: DepartmentSummary[] = [
  {
    slug: 'cardiology',
    name: 'Cardiology',
    tagline: 'Heart & vascular care',
    description:
      'Diagnosis and long-term management of heart conditions, blood pressure disorders and vascular disease by fellowship-trained cardiologists.',
    conditions: ['Chest pain evaluation', 'Hypertension', 'Arrhythmia', 'Heart failure follow-up'],
    icon: 'heart-pulse',
  },
  {
    slug: 'neurology',
    name: 'Neurology',
    tagline: 'Brain, spine & nerve',
    description:
      'Specialist assessment for headaches, seizures, stroke recovery, movement disorders and peripheral nerve conditions.',
    conditions: ['Migraine & chronic headache', 'Epilepsy', 'Stroke recovery', 'Neuropathy'],
    icon: 'brain',
  },
  {
    slug: 'pediatrics',
    name: 'Pediatrics',
    tagline: 'Child & adolescent health',
    description:
      'Warm, family-centred care for newborns through adolescents, including growth monitoring, immunisation advice and acute illness.',
    conditions: ['Fever & infection', 'Growth & nutrition', 'Asthma & allergy', 'Vaccination schedules'],
    icon: 'baby',
  },
  {
    slug: 'dermatology',
    name: 'Dermatology',
    tagline: 'Skin, hair & nails',
    description:
      'Evidence-based treatment for acne, eczema, pigmentary disorders, hair loss and chronic skin disease, with online photo review available.',
    conditions: ['Acne & scarring', 'Eczema & psoriasis', 'Hair fall', 'Skin allergy'],
    icon: 'sparkles',
  },
  {
    slug: 'orthopedics',
    name: 'Orthopedics',
    tagline: 'Bones, joints & mobility',
    description:
      'Care for sports injuries, joint pain, back and neck pain, fractures and post-operative rehabilitation planning.',
    conditions: ['Knee & shoulder pain', 'Back pain', 'Sports injury', 'Fracture follow-up'],
    icon: 'bone',
  },
  {
    slug: 'general-medicine',
    name: 'General Medicine',
    tagline: 'Whole-person primary care',
    description:
      'Your first stop for unexplained symptoms, diabetes, thyroid disease, seasonal infections and preventive health checks.',
    conditions: ['Diabetes & thyroid', 'Fever & fatigue', 'Respiratory infection', 'Annual health check'],
    icon: 'stethoscope',
  },
]

export const DEPARTMENT_SLUGS = DEPARTMENTS.map((d) => d.slug) as [string, ...string[]]

export const CITIES = ['Dhaka', 'Chattogram', 'Sylhet', 'Khulna', 'Rajshahi'] as const

export const CLINIC_PARTNERS = [
  { name: 'Meridian Medical Centre', area: 'Dhanmondi, Dhaka', beds: 120, departments: 'Cardiology, Neurology, General Medicine' },
  { name: 'Lakeview Specialist Clinic', area: 'Gulshan, Dhaka', beds: 64, departments: 'Neurology, Dermatology' },
  { name: 'Northbridge Health Complex', area: 'Uttara, Dhaka', beds: 90, departments: 'Pediatrics, Orthopedics' },
  { name: 'Green Valley Diagnostics', area: 'Chattogram', beds: 48, departments: 'General Medicine, Cardiology' },
  { name: 'Sunrise Women & Child Clinic', area: 'Sylhet', beds: 36, departments: 'Pediatrics, Dermatology' },
] as const

export const TESTIMONIALS = [
  {
    name: 'Rumana Akter',
    role: 'Patient · Dhaka',
    rating: 5,
    quote:
      'I booked a cardiology consultation at 11 pm and had a confirmed slot by morning. The prescription and receipt were both in my dashboard, which made the follow-up with my family doctor effortless.',
  },
  {
    name: 'Shahriar Kabir',
    role: 'Patient · Chattogram',
    rating: 5,
    quote:
      'The AI assistant pointed me to neurology after I described three weeks of migraines. Dr. Mahmudul reviewed my symptoms before the call, so the consultation started with real answers instead of paperwork.',
  },
  {
    name: 'Nafisa Rahman',
    role: 'Parent · Uttara',
    rating: 5,
    quote:
      'Booking a pediatric slot for my daughter used to mean a morning in a queue. CareSync showed exactly which slots were open at Northbridge, and the visit started on time.',
  },
  {
    name: 'Dr. Tanvir Ahmed',
    role: 'Dermatologist · CareSync Operator',
    rating: 5,
    quote:
      'My schedule, patient queue and earnings live in one place. Digital prescriptions take two minutes to issue, and every appointment has a clear payment record.',
  },
] as const

export const TRUST_METRICS = [
  { value: '10,000+', label: 'Consultations completed' },
  { value: '98.4%', label: 'Patient satisfaction' },
  { value: '450+', label: 'Verified specialists' },
  { value: '6', label: 'Clinical departments' },
] as const

export const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  'in-progress': 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: 'Unpaid',
  pending: 'Pending',
  paid: 'Paid',
  failed: 'Failed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
}

export const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrator',
  operator: 'Specialist',
  user: 'Patient',
}

export function dashboardPath(role: string | null | undefined) {
  if (role === 'admin') return '/dashboard/admin'
  if (role === 'operator') return '/dashboard/operator'
  return '/dashboard/patient'
}

export function getDepartment(slugOrName: string) {
  const key = slugOrName.toLowerCase().replace(/\s+/g, '-')
  return DEPARTMENTS.find((d) => d.slug === key || d.name.toLowerCase() === slugOrName.toLowerCase())
}
