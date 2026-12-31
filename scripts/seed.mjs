import { MongoClient, ObjectId } from 'mongodb'
import bcrypt from 'bcryptjs'

const uri = process.env.MONGODB_URI
if (!uri) {
  console.error('MONGODB_URI is required to seed the database')
  process.exit(1)
}

const client = new MongoClient(uri)
await client.connect()
const db = client.db(process.env.MONGODB_DB || undefined)

const COLLECTIONS = [
  'users',
  'doctors',
  'slots',
  'appointments',
  'payments',
  'reviews',
  'saved_specialists',
  'contact_tickets',
]

const rand = (() => {
  let seed = 20261231
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
})()

const pick = (arr) => arr[Math.floor(rand() * arr.length)]
const pickInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min
const addDays = (base, days) => {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  return d
}
const isoDate = (d) => d.toISOString().slice(0, 10)
const round1 = (n) => Math.round(n * 10) / 10

const today = new Date()
today.setHours(0, 0, 0, 0)

const SLOT_TEMPLATES = [
  { startTime: '09:30', endTime: '10:00', period: 'morning' },
  { startTime: '10:15', endTime: '10:45', period: 'morning' },
  { startTime: '16:30', endTime: '17:00', period: 'evening' },
  { startTime: '18:00', endTime: '18:30', period: 'evening' },
  { startTime: '19:15', endTime: '19:45', period: 'evening' },
  { startTime: '20:00', endTime: '20:30', period: 'evening' },
]

const doctorSeeds = [
  {
    key: 'farhana',
    name: 'Dr. Farhana Rahman',
    email: 'farhana@caresync.com',
    image: '/images/doctors/farhana-rahman.png',
    department: 'cardiology',
    specialization: 'Interventional Cardiologist',
    qualifications: 'MBBS, MD (Cardiology), FCPS',
    licenseNumber: 'BMDC-A-48210',
    experienceYears: 14,
    consultationFee: 1500,
    clinic: 'Meridian Medical Centre',
    city: 'Dhaka',
    address: 'House 12, Road 7, Dhanmondi, Dhaka 1205',
    bio: 'Dr. Farhana Rahman is an interventional cardiologist with 14 years of experience managing coronary artery disease, hypertension and complex arrhythmias. She has performed over 3,000 cardiac procedures and leads the preventive cardiology programme at Meridian Medical Centre.',
    languages: ['English', 'Bangla'],
    ratingPattern: [5, 5, 5, 5, 4, 5],
  },
  {
    key: 'imran',
    name: 'Dr. Imran Hossain',
    email: 'imran@caresync.com',
    image: '/images/doctors/imran-hossain.png',
    department: 'neurology',
    specialization: 'Consultant Neurologist',
    qualifications: 'MBBS, MD (Neurology)',
    licenseNumber: 'BMDC-A-51877',
    experienceYears: 12,
    consultationFee: 1200,
    clinic: 'Lakeview Specialist Clinic',
    city: 'Dhaka',
    address: 'House 45, Road 11, Gulshan 1, Dhaka 1212',
    bio: 'Dr. Imran Hossain specialises in headache disorders, epilepsy and stroke rehabilitation. He runs a dedicated migraine clinic and takes a careful, investigative approach to persistent neurological symptoms.',
    languages: ['English', 'Bangla'],
    ratingPattern: [5, 5, 4, 5, 5],
  },
  {
    key: 'nusrat',
    name: 'Dr. Nusrat Jahan',
    email: 'nusrat@caresync.com',
    image: '/images/doctors/nusrat-jahan.png',
    department: 'pediatrics',
    specialization: 'Consultant Pediatrician',
    qualifications: 'MBBS, FCPS (Pediatrics)',
    licenseNumber: 'BMDC-A-60342',
    experienceYears: 9,
    consultationFee: 800,
    clinic: 'Northbridge Health Complex',
    city: 'Dhaka',
    address: 'Plot 22, Sector 7, Uttara, Dhaka 1230',
    bio: 'Dr. Nusrat Jahan provides gentle, family-centred care for children from newborn to adolescence. Her special interests are childhood asthma, nutrition and developmental follow-up, and she is known for explaining care plans clearly to parents.',
    languages: ['English', 'Bangla'],
    ratingPattern: [5, 5, 5, 4, 5],
  },
  {
    key: 'tanvir',
    name: 'Dr. Tanvir Ahmed',
    email: 'tanvir@caresync.com',
    image: '/images/doctors/tanvir-ahmed.png',
    department: 'dermatology',
    specialization: 'Consultant Dermatologist',
    qualifications: 'MBBS, MD (Dermatology)',
    licenseNumber: 'BMDC-A-57710',
    experienceYears: 8,
    consultationFee: 1000,
    clinic: 'Lakeview Specialist Clinic',
    city: 'Dhaka',
    address: 'House 45, Road 11, Gulshan 1, Dhaka 1212',
    bio: 'Dr. Tanvir Ahmed treats acne, eczema, psoriasis and hair-loss disorders with evidence-based regimens. He offers online photo review for follow-up visits so patients can adjust treatment without an extra trip to the chamber.',
    languages: ['English', 'Bangla'],
    ratingPattern: [5, 4, 5, 5, 5],
  },
  {
    key: 'sadia',
    name: 'Dr. Sadia Islam',
    email: 'sadia@caresync.com',
    image: '/images/doctors/sadia-islam.png',
    department: 'orthopedics',
    specialization: 'Orthopedic Surgeon',
    qualifications: 'MBBS, MS (Orthopedics)',
    licenseNumber: 'BMDC-A-53219',
    experienceYears: 11,
    consultationFee: 1300,
    clinic: 'Northbridge Health Complex',
    city: 'Dhaka',
    address: 'Plot 22, Sector 7, Uttara, Dhaka 1230',
    bio: 'Dr. Sadia Islam is an orthopedic surgeon focused on sports injuries, knee and shoulder arthroscopy and fracture care. She designs rehabilitation plans that get patients back to work and sport safely.',
    languages: ['English', 'Bangla'],
    ratingPattern: [5, 5, 4, 5],
  },
  {
    key: 'rafiqul',
    name: 'Dr. Rafiqul Hasan',
    email: 'rafiqul@caresync.com',
    image: '/images/doctors/rafiqul-hasan.png',
    department: 'general-medicine',
    specialization: 'Internal Medicine Specialist',
    qualifications: 'MBBS, FCPS (Medicine)',
    licenseNumber: 'BMDC-A-39104',
    experienceYears: 16,
    consultationFee: 900,
    clinic: 'Green Valley Diagnostics',
    city: 'Chattogram',
    address: '102 CDA Avenue, Nasirabad, Chattogram 4000',
    bio: 'Dr. Rafiqul Hasan has practised internal medicine for 16 years, with particular expertise in diabetes, thyroid disease and complex undifferentiated symptoms. He believes most diagnoses begin with a careful conversation.',
    languages: ['English', 'Bangla'],
    ratingPattern: [5, 5, 5, 5, 5],
  },
  {
    key: 'ayesha',
    name: 'Dr. Ayesha Karim',
    email: 'ayesha@caresync.com',
    image: '/images/doctors/ayesha-karim.png',
    department: 'cardiology',
    specialization: 'Consultant Cardiologist',
    qualifications: 'MBBS, MD (Cardiology)',
    licenseNumber: 'BMDC-A-64503',
    experienceYears: 7,
    consultationFee: 1000,
    clinic: 'CareSync Heart & Vascular Clinic',
    city: 'Sylhet',
    address: 'Zindabazar Point, Sylhet 3100',
    bio: 'Dr. Ayesha Karim manages hypertension, heart failure and preventive cardiology for patients across Sylhet division. She has a special interest in women’s cardiovascular health and cardiac risk screening.',
    languages: ['English', 'Bangla'],
    ratingPattern: [5, 5, 5, 4, 5],
  },
  {
    key: 'mahmudul',
    name: 'Dr. Mahmudul Kabir',
    email: 'mahmudul@caresync.com',
    image: '/images/doctors/mahmudul-kabir.png',
    department: 'neurology',
    specialization: 'Consultant Neurologist',
    qualifications: 'MBBS, MD (Neurology), MRCP (UK)',
    licenseNumber: 'BMDC-A-44190',
    experienceYears: 10,
    consultationFee: 1100,
    clinic: 'Meridian Medical Centre',
    city: 'Dhaka',
    address: 'House 12, Road 7, Dhanmondi, Dhaka 1205',
    bio: 'Dr. Mahmudul Kabir sees patients with migraine, movement disorders, neuropathy and memory concerns. He combines detailed clinical assessment with clear, written care plans for patients and their families.',
    languages: ['English', 'Bangla', 'Hindi'],
    ratingPattern: [5, 4, 5, 5, 5],
  },
  {
    key: 'sumaiya',
    name: 'Dr. Sumaiya Akter',
    email: 'sumaiya@caresync.com',
    image: '/images/doctors/sumaiya-akter.png',
    department: 'dermatology',
    specialization: 'Consultant Dermatologist',
    qualifications: 'MBBS, MD (Dermatology)',
    licenseNumber: 'BMDC-A-70920',
    experienceYears: 5,
    consultationFee: 800,
    clinic: 'Lakeview Specialist Clinic',
    city: 'Dhaka',
    address: 'House 45, Road 11, Gulshan 1, Dhaka 1212',
    bio: 'Dr. Sumaiya Akter is a dermatologist with a focus on acne, pigmentary disorders and pediatric skin conditions. She is applying to join CareSync so patients can book her acne clinic online.',
    languages: ['English', 'Bangla'],
    ratingPattern: [],
    verified: false,
    verificationStatus: 'pending',
    documents: ['/images/docs/medical-license-sample.png', '/images/docs/board-certificate-sample.png'],
  },
  {
    key: 'arif',
    name: 'Dr. Arif Chowdhury',
    email: 'arif@caresync.com',
    image: '/images/doctors/arif-chowdhury.png',
    department: 'orthopedics',
    specialization: 'Orthopedic Surgeon',
    qualifications: 'MBBS, MS (Orthopedics)',
    licenseNumber: 'BMDC-A-69211',
    experienceYears: 6,
    consultationFee: 1200,
    clinic: 'Northbridge Health Complex',
    city: 'Dhaka',
    address: 'Plot 22, Sector 7, Uttara, Dhaka 1230',
    bio: 'Dr. Arif Chowdhury treats spine and sports injuries with a minimally invasive approach. He has submitted his license and board documents for verification ahead of launching his CareSync chamber.',
    languages: ['English', 'Bangla'],
    ratingPattern: [],
    verified: false,
    verificationStatus: 'pending',
    documents: ['/images/docs/medical-license-sample.png'],
  },
]

const patientSeeds = [
  { name: 'Rumana Akter', email: 'patient@caresync.com', phone: '+8801711000112', isDemo: true },
  { name: 'Shahriar Kabir', email: 'shahriar@example.com', phone: '+8801711000223' },
  { name: 'Nafisa Rahman', email: 'nafisa@example.com', phone: '+8801711000334' },
  { name: 'Tanvir Alam', email: 'tanvir.alam@example.com', phone: '+8801711000445' },
  { name: 'Mehjabin Chowdhury', email: 'mehjabin@example.com', phone: '+8801711000556' },
  { name: 'Sabbir Ahmed', email: 'sabbir@example.com', phone: '+8801711000667' },
  { name: 'Farzana Yasmin', email: 'farzana@example.com', phone: '+8801711000778' },
]

const reviewComments = [
  'Explained my reports clearly and never rushed the consultation. Booking through CareSync was effortless.',
  'The consultation started on time and a clear prescription appeared in my dashboard right afterwards.',
  'Very thorough assessment — I finally understood my treatment plan after months of confusion.',
  'Kind, patient and professional. The online consultation felt just as personal as a clinic visit.',
  'Diagnosed the issue quickly and gave practical lifestyle advice alongside the prescription.',
  'The whole process — slot, payment, prescription — was transparent and well organised.',
  'Took the time to answer every question my family had. Highly recommended.',
  'Excellent follow-up. The digital prescription and receipt made my pharmacy visit simple.',
  'Main chamber was clean and the staff respected the appointment time exactly.',
]

const symptomsPool = [
  'Occasional chest tightness after climbing stairs, family history of heart disease.',
  'Recurring headaches for three weeks, mostly one-sided in the afternoon.',
  'Fever for two days with mild cough, appetite reduced.',
  'Itchy rash on both forearms after starting a new soap.',
  'Right knee pain when running, mild swelling after training.',
  'Routine diabetes review, fasting sugar slightly above target.',
  'Shortness of breath while fasting, palpitation in the evenings.',
  'Tingling in the toes for a month, worse at night.',
  'Follow-up for blood pressure medication adjustment.',
  'Persistent dry cough for ten days without fever.',
]

const prescriptionPool = [
  'Tab. Metoprolol 25 mg — once daily after breakfast for 30 days. Low-salt diet, 30 min brisk walk five days a week. Review with lipid profile in 4 weeks.',
  'Tab. Naproxen 250 mg — twice daily after meals for 7 days. Maintain a headache diary. Avoid late-screen use. Follow up if frequency increases.',
  'Syp. Paracetamol 120 mg/5 ml — 5 ml three times daily if fever above 100°F. Increase oral fluids. Review in 48 hours if fever persists.',
  'Mild topical moisturiser twice daily and a short course of hydrocortisone 1% for 5 days. Avoid frequent soap use. Review in 2 weeks with photos.',
  'Tab. Naproxen 500 mg — twice daily after food for 5 days. Ice pack for 15 minutes twice daily. Begin quadriceps strengthening exercises.',
  'Metformin XR 500 mg — once daily with dinner. Continue home glucose monitoring. HbA1c and creatinine in 8 weeks.',
  'Tab. Losartan 50 mg — once daily in the morning. Check home blood pressure twice weekly. Reduce caffeine. Review in 3 weeks.',
]

await Promise.all(COLLECTIONS.map((name) => db.collection(name).deleteMany({})))
await db.collection('system_settings').deleteMany({})

const adminHash = await bcrypt.hash('Admin@1234', 10)
const doctorHash = await bcrypt.hash('Doctor@123', 10)
const patientHash = await bcrypt.hash('Patient@123', 10)

const now = new Date()
const adminId = new ObjectId()

const users = [
  {
    _id: adminId,
    name: 'CareSync Admin',
    email: 'admin@caresync.com',
    passwordHash: adminHash,
    role: 'admin',
    image: null,
    phone: '+8801700000001',
    bio: 'Platform administrator',
    provider: 'credentials',
    status: 'active',
    createdAt: addDays(now, -200),
    updatedAt: now,
  },
]

const doctorUserIds = {}
for (const doc of doctorSeeds) {
  const userId = new ObjectId()
  doctorUserIds[doc.key] = userId
  users.push({
    _id: userId,
    name: doc.name,
    email: doc.email,
    passwordHash: doctorHash,
    role: 'operator',
    image: doc.image,
    phone: '+8801700000' + String(100 + users.length),
    bio: doc.bio,
    provider: 'credentials',
    status: 'active',
    createdAt: addDays(now, -150 + users.length),
    updatedAt: now,
  })
}

const patientUsers = patientSeeds.map((p, index) => {
  const _id = new ObjectId()
  const user = {
    _id,
    name: p.name,
    email: p.email,
    passwordHash: patientHash,
    role: 'user',
    image: null,
    phone: p.phone,
    bio: null,
    provider: 'credentials',
    status: 'active',
    createdAt: addDays(now, -120 + index * 7),
    updatedAt: now,
  }
  users.push(user)
  return { ...p, _id }
})

await db.collection('users').insertMany(users)

const slotDocs = []
const appointments = []
const payments = []
const reviews = []
const doctors = []

let refCounter = 1000
let txnCounter = 9000

function bookingRef() {
  refCounter += 1
  return `CS-${refCounter}${pick(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])}`
}

function txnId(prefix = 'TXN') {
  txnCounter += 1
  return `${prefix}${Date.now().toString().slice(-6)}${txnCounter}`
}

function makeSlot(doctor, date, template, status = 'open', mode = template.period === 'evening' ? 'online' : 'in-person') {
  const slot = {
    _id: new ObjectId(),
    doctorId: doctor._id,
    doctorName: doctor.name,
    clinic: doctor.clinic,
    date,
    startTime: template.startTime,
    endTime: template.endTime,
    fee: doctor.consultationFee,
    mode,
    status,
    createdAt: addDays(now, -10),
    updatedAt: now,
  }
  slotDocs.push(slot)
  return slot
}

function makeAppointment({
  doctor,
  patient,
  slot,
  status,
  paymentStatus,
  createdAt,
  symptoms,
  prescription,
  mode,
  attended,
}) {
  const appointmentId = new ObjectId()
  const ref = bookingRef()
  const onlinePayment = paymentStatus === 'paid'
  const transactionId = onlinePayment ? txnId('TXN') : null
  const gateway = rand() > 0.35 ? 'sslcommerz' : 'sandbox'

  appointments.push({
    _id: appointmentId,
    bookingRef: ref,
    doctorId: doctor._id,
    doctorName: doctor.name,
    doctorImage: doctor.image,
    doctorDepartment: doctor.department,
    doctorSpecialization: doctor.specialization,
    clinic: doctor.clinic,
    patientId: patient._id,
    patientName: patient.name,
    patientEmail: patient.email,
    patientPhone: patient.phone,
    slotId: slot._id,
    date: slot.date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    fee: slot.fee,
    mode: slot.mode ?? mode ?? 'online',
    status,
    paymentStatus,
    symptoms: symptoms ?? null,
    prescription: prescription ?? null,
    notesUrl: prescription ? `/api/notes/${ref}.pdf` : null,
    notesTitle: prescription ? 'Visit summary' : null,
    attended: attended ?? (status === 'completed' ? true : null),
    attendedAt: attended ? new Date(`${slot.date}T${slot.startTime}:00`) : null,
    transactionId,
    createdAt,
    updatedAt: createdAt,
  })

  if (onlinePayment) {
    payments.push({
      _id: new ObjectId(),
      appointmentId,
      bookingRef: ref,
      userId: patient._id,
      patientName: patient.name,
      doctorName: doctor.name,
      amount: slot.fee,
      currency: 'BDT',
      status: 'paid',
      gateway,
      transactionId,
      gatewayValidationId: gateway === 'sslcommerz' ? txnId('VAL') : null,
      cardType: pick(['Visa', 'Mastercard', 'bKash', 'Nagad']),
      createdAt: new Date(createdAt.getTime() + 90 * 1000),
      paidAt: new Date(createdAt.getTime() + 120 * 1000),
    })
  }

  return appointmentId
}

// Build doctor documents + future slots
for (const seed of doctorSeeds) {
  const doctorId = new ObjectId()
  const doctor = {
    _id: doctorId,
    userId: doctorUserIds[seed.key],
    name: seed.name,
    email: seed.email,
    image: seed.image,
    department: seed.department,
    specialization: seed.specialization,
    qualifications: seed.qualifications,
    licenseNumber: seed.licenseNumber,
    experienceYears: seed.experienceYears,
    consultationFee: seed.consultationFee,
    clinic: seed.clinic,
    city: seed.city,
    address: seed.address,
    bio: seed.bio,
    languages: seed.languages,
    verified: seed.verified ?? true,
    verificationStatus: seed.verificationStatus ?? 'approved',
    rejectionReason: null,
    documents: seed.documents ?? ['/images/docs/medical-license-sample.png'],
    rating: 0,
    ratingCount: 0,
    status: 'active',
    createdAt: addDays(now, -120 + doctors.length * 3),
    updatedAt: now,
    ...{},
    _seed: seed,
  }
  doctors.push(doctor)
}

// Reviews (approved doctors only)
const APPROVED = doctors.filter((d) => d.verificationStatus === 'approved')
APPROVED.forEach((doctor, dIndex) => {
  const pattern = doctor._seed.ratingPattern ?? [5, 5, 4, 5]
  pattern.forEach((rating, rIndex) => {
    const patient = patientUsers[(dIndex + rIndex + 1) % patientUsers.length]
    const comment = reviewComments[(dIndex * 3 + rIndex) % reviewComments.length]
    reviews.push({
      _id: new ObjectId(),
      doctorId: doctor._id,
      patientId: patient._id,
      patientName: patient.name,
      patientImage: null,
      rating,
      comment,
      createdAt: addDays(now, -(rIndex + 1) * 9 - dIndex),
    })
  })
  const avg = pattern.reduce((a, b) => a + b, 0) / pattern.length
  doctor.rating = round1(avg)
  doctor.ratingCount = pattern.length
})

// Future slots for approved doctors
for (const doctor of APPROVED) {
  for (let offset = 1; offset <= 9; offset += 1) {
    const date = addDays(today, offset)
    if (date.getDay() === 5) continue // Friday weekend
    const templates = SLOT_TEMPLATES.filter(() => rand() > 0.22)
    for (const template of templates.slice(0, 4)) {
      makeSlot(doctor, isoDate(date), template)
    }
  }
}

function findOpenSlot(doctor, offset, preferredStartTime) {
  const date = isoDate(addDays(today, offset))
  let slot = slotDocs.find(
    (s) => s.doctorId.equals(doctor._id) && s.date === date && s.startTime === preferredStartTime && s.status === 'open'
  )
  if (slot) return slot
  slot = slotDocs.find((s) => s.doctorId.equals(doctor._id) && s.date === date && s.status === 'open')
  if (slot) return slot
  const template =
    SLOT_TEMPLATES.find((t) => t.startTime === preferredStartTime) ?? SLOT_TEMPLATES[2]
  return makeSlot(doctor, date, template, 'open')
}

const doctorByKey = (key) => doctors.find((d) => d._seed.key === key)
const demoPatient = patientUsers[0]

// Historical paid + completed appointments across the last 5 months for analytics
APPROVED.forEach((doctor, dIndex) => {
  const historyCount = 12 + ((dIndex * 3) % 7)
  for (let i = 0; i < historyCount; i += 1) {
    const daysAgo = pickInt(4, 168)
    const date = isoDate(addDays(today, -daysAgo))
    const template = pick(SLOT_TEMPLATES)
    const pastSlot = {
      _id: new ObjectId(),
      doctorId: doctor._id,
      doctorName: doctor.name,
      clinic: doctor.clinic,
      date,
      startTime: template.startTime,
      endTime: template.endTime,
      fee: doctor.consultationFee,
      mode: template.period === 'evening' ? 'online' : 'in-person',
      status: 'closed',
      createdAt: addDays(today, -daysAgo - 5),
      updatedAt: addDays(today, -daysAgo),
    }
    slotDocs.push(pastSlot)
    const patient = patientUsers[pickInt(1, patientUsers.length - 1)]
    const cancelled = rand() < 0.12
    const createdAt = addDays(today, -daysAgo - 3)
    const appointmentId = makeAppointment({
      doctor,
      patient,
      slot: pastSlot,
      status: cancelled ? 'cancelled' : 'completed',
      paymentStatus: cancelled ? 'unpaid' : 'paid',
      createdAt,
      symptoms: symptomsPool[pickInt(0, symptomsPool.length - 1)],
      prescription: cancelled ? null : prescriptionPool[pickInt(0, prescriptionPool.length - 1)],
      attended: cancelled ? null : true,
    })
    if (rand() < 0.16) {
      // Failed payment attempts are kept for the audit trail
      payments.push({
        _id: new ObjectId(),
        appointmentId,
        bookingRef: appointments[appointments.length - 1].bookingRef,
        userId: patient._id,
        patientName: patient.name,
        doctorName: doctor.name,
        amount: doctor.consultationFee,
        currency: 'BDT',
        status: 'failed',
        gateway: 'sslcommerz',
        transactionId: txnId('FAIL'),
        cardType: 'Visa',
        createdAt: addDays(today, -daysAgo - 3),
        paidAt: null,
      })
    }
  }
})

// Demo patient journey
{
  const farhana = doctorByKey('farhana')
  const slot1 = findOpenSlot(farhana, 2, '18:00')
  slot1.status = 'booked'
  const appt1 = makeAppointment({
    doctor: farhana,
    patient: demoPatient,
    slot: slot1,
    status: 'confirmed',
    paymentStatus: 'paid',
    createdAt: addDays(now, -1),
    symptoms: 'Palpitations in the evening for the last two weeks, especially after coffee.',
  })

  const imran = doctorByKey('imran')
  const slot2 = findOpenSlot(imran, 4, '19:15')
  slot2.status = 'booked'
  const appt2 = makeAppointment({
    doctor: imran,
    patient: demoPatient,
    slot: slot2,
    status: 'pending',
    paymentStatus: 'unpaid',
    createdAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
    symptoms: 'One-sided headaches for three weeks, worse in the afternoon, some sensitivity to light.',
  })

  const nusrat = doctorByKey('nusrat')
  const slot3 = findOpenSlot(nusrat, 6, '10:15')
  slot3.status = 'booked'
  makeAppointment({
    doctor: nusrat,
    patient: demoPatient,
    slot: slot3,
    status: 'confirmed',
    paymentStatus: 'paid',
    createdAt: addDays(now, -2),
    symptoms: 'Booking for my nephew — seasonal cough and mild fever.',
  })

  // Completed history for demo patient
  const pastDates = [
    { key: 'farhana', daysAgo: 22, template: SLOT_TEMPLATES[2], rx: prescriptionPool[0] },
    { key: 'tanvir', daysAgo: 56, template: SLOT_TEMPLATES[3], rx: prescriptionPool[3] },
  ]
  for (const item of pastDates) {
    const doctor = doctorByKey(item.key)
    const pastSlot = {
      _id: new ObjectId(),
      doctorId: doctor._id,
      doctorName: doctor.name,
      clinic: doctor.clinic,
      date: isoDate(addDays(today, -item.daysAgo)),
      startTime: item.template.startTime,
      endTime: item.template.endTime,
      fee: doctor.consultationFee,
      mode: 'online',
      status: 'closed',
      createdAt: addDays(today, -item.daysAgo - 4),
      updatedAt: addDays(today, -item.daysAgo),
    }
    slotDocs.push(pastSlot)
    makeAppointment({
      doctor,
      patient: demoPatient,
      slot: pastSlot,
      status: 'completed',
      paymentStatus: 'paid',
      createdAt: addDays(today, -item.daysAgo - 2),
      symptoms: symptomsPool[0],
      prescription: item.rx,
      attended: true,
    })
  }

  // Cancelled appointment by demo patient
  const sadia = doctorByKey('sadia')
  const cancelledSlot = findOpenSlot(sadia, 7, '16:30')
  cancelledSlot.status = 'open'
  makeAppointment({
    doctor: sadia,
    patient: demoPatient,
    slot: cancelledSlot,
    status: 'cancelled',
    paymentStatus: 'cancelled',
    createdAt: addDays(now, -5),
    symptoms: 'Knee pain after running.',
  })

  // Saved specialists for demo patient
  await db.collection('saved_specialists').insertMany([
    { userId: demoPatient._id, doctorId: farhana._id, createdAt: addDays(now, -6) },
    { userId: demoPatient._id, doctorId: doctorByKey('tanvir')._id, createdAt: addDays(now, -3) },
    { userId: demoPatient._id, doctorId: doctorByKey('ayesha')._id, createdAt: addDays(now, -1) },
  ])

  // A review left by the demo patient
  reviews.push({
    _id: new ObjectId(),
    doctorId: farhana._id,
    patientId: demoPatient._id,
    patientName: demoPatient.name,
    patientImage: null,
    rating: 5,
    comment: 'Dr. Farhana reviewed my ECG thoroughly and explained every change in medication. The digital prescription was ready minutes after the call.',
    createdAt: addDays(now, -20),
  })
}

// Upcoming confirmed appointments for other patients so operator queues have content
APPROVED.forEach((doctor, index) => {
  const patientA = patientUsers[(index + 1) % patientUsers.length]
  if (patientA.isDemo) return
  const slotA = findOpenSlot(doctor, 1, index % 2 === 0 ? '09:30' : '18:00')
  if (slotA.status !== 'open') return
  slotA.status = 'booked'
  makeAppointment({
    doctor,
    patient: patientA,
    slot: slotA,
    status: index % 3 === 0 ? 'pending' : 'confirmed',
    paymentStatus: index % 3 === 0 ? 'unpaid' : 'paid',
    createdAt: addDays(now, -1),
    symptoms: symptomsPool[(index + 2) % symptomsPool.length],
  })

  const patientB = patientUsers[(index + 4) % patientUsers.length]
  if (patientB.isDemo) return
  const slotB = findOpenSlot(doctor, 3, '19:15')
  if (slotB.status !== 'open') return
  slotB.status = 'booked'
  makeAppointment({
    doctor,
    patient: patientB,
    slot: slotB,
    status: 'confirmed',
    paymentStatus: 'paid',
    createdAt: addDays(now, -2),
    symptoms: symptomsPool[(index + 5) % symptomsPool.length],
  })
})

// Recompute ratings including the demo review
for (const doctor of doctors) {
  const doctorReviews = reviews.filter((r) => r.doctorId.equals(doctor._id))
  doctor.rating = doctorReviews.length
    ? round1(doctorReviews.reduce((sum, r) => sum + r.rating, 0) / doctorReviews.length)
    : 0
  doctor.ratingCount = doctorReviews.length
}

await db.collection('slots').insertMany(slotDocs)
await db.collection('appointments').insertMany(appointments)
await db.collection('payments').insertMany(payments)
await db.collection('reviews').insertMany(reviews)
await db.collection('doctors').insertMany(
  doctors.map(({ _seed, ...doctor }) => doctor)
)

await db.collection('contact_tickets').insertMany([
  {
    _id: new ObjectId(),
    name: 'Sabbir Ahmed',
    email: 'sabbir@example.com',
    subject: 'Rescheduling an online consultation',
    message: 'I booked a neurology slot for Thursday but need to move it to next week. Can you help me reschedule without losing the payment?',
    status: 'open',
    createdAt: addDays(now, -2),
  },
  {
    _id: new ObjectId(),
    name: 'Mehjabin Chowdhury',
    email: 'mehjabin@example.com',
    subject: 'Receipt for corporate reimbursement',
    message: 'My employer needs an invoice with the transaction ID for a cardiology consultation. Where can I download it?',
    status: 'open',
    createdAt: addDays(now, -1),
  },
  {
    _id: new ObjectId(),
    name: 'Farzana Yasmin',
    email: 'farzana@example.com',
    subject: 'Doctor onboarding documents',
    message: 'I am a dermatologist interested in joining CareSync. Which documents do I need for verification?',
    status: 'resolved',
    createdAt: addDays(now, -6),
  },
])

const counts = await Promise.all(
  [
    ['users', db.collection('users')],
    ['doctors', db.collection('doctors')],
    ['slots', db.collection('slots')],
    ['appointments', db.collection('appointments')],
    ['payments', db.collection('payments')],
    ['reviews', db.collection('reviews')],
  ].map(async ([name, col]) => `${name}=${await col.countDocuments()}`)
)

console.log('Seed complete:', counts.join(', '))
console.log('Demo logins:')
console.log('  Admin:   admin@caresync.com / Admin@1234')
console.log('  Doctor:  farhana@caresync.com / Doctor@123')
console.log('  Patient: patient@caresync.com / Patient@123')

await client.close()
