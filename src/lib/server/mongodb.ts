import { MongoClient, type Db, type IndexSpecification } from 'mongodb'

const uri = process.env.MONGODB_URI

if (!uri) {
  throw new Error('MONGODB_URI is not configured. Connect the MongoDB Atlas integration.')
}

type MongoGlobal = typeof globalThis & {
  __caresyncClient?: Promise<MongoClient>
  __caresyncIndexes?: Promise<void>
}

const globalForMongo = globalThis as MongoGlobal

function getClient() {
  if (!globalForMongo.__caresyncClient) {
    globalForMongo.__caresyncClient = new MongoClient(uri as string, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10000,
    }).connect()
  }
  return globalForMongo.__caresyncClient
}

export async function getDb(): Promise<Db> {
  const client = await getClient()
  await ensureIndexes()
  return client.db(process.env.MONGODB_DB || undefined)
}

export const COLLECTIONS = {
  users: 'users',
  doctors: 'doctors',
  slots: 'slots',
  appointments: 'appointments',
  payments: 'payments',
  reviews: 'reviews',
  savedSpecialists: 'saved_specialists',
  contactTickets: 'contact_tickets',
  settings: 'system_settings',
} as const

async function createIndexIfNeeded(
  db: Db,
  collection: string,
  keys: IndexSpecification,
  options: Record<string, unknown>
) {
  try {
    await db.collection(collection).createIndex(keys, options as never)
  } catch (error) {
    console.log('[v0] Index warning:', collection, (error as Error).message)
  }
}

async function ensureIndexes() {
  if (globalForMongo.__caresyncIndexes) return globalForMongo.__caresyncIndexes

  globalForMongo.__caresyncIndexes = (async () => {
    const client = await getClient()
    const db = client.db(process.env.MONGODB_DB || undefined)

    await createIndexIfNeeded(db, COLLECTIONS.users, { email: 1 }, { unique: true })
    await createIndexIfNeeded(db, COLLECTIONS.users, { role: 1 }, {})

    await createIndexIfNeeded(db, COLLECTIONS.doctors, { userId: 1 }, { unique: true })
    await createIndexIfNeeded(
      db,
      COLLECTIONS.doctors,
      { verificationStatus: 1, status: 1, department: 1, city: 1, consultationFee: 1, rating: -1 },
      {}
    )

    await createIndexIfNeeded(db, COLLECTIONS.slots, { doctorId: 1, date: 1, startTime: 1 }, { unique: true })
    await createIndexIfNeeded(db, COLLECTIONS.slots, { doctorId: 1, date: 1, status: 1 }, {})

    await createIndexIfNeeded(db, COLLECTIONS.appointments, { bookingRef: 1 }, { unique: true })
    await createIndexIfNeeded(
      db,
      COLLECTIONS.appointments,
      { slotId: 1 },
      {
        unique: true,
        partialFilterExpression: { status: { $in: ['pending', 'confirmed', 'in-progress'] } },
        name: 'active_slot_unique',
      }
    )
    await createIndexIfNeeded(db, COLLECTIONS.appointments, { patientId: 1, createdAt: -1 }, {})
    await createIndexIfNeeded(db, COLLECTIONS.appointments, { doctorId: 1, status: 1 }, {})
    await createIndexIfNeeded(db, COLLECTIONS.appointments, { createdAt: -1 }, {})

    await createIndexIfNeeded(db, COLLECTIONS.payments, { transactionId: 1 }, { unique: true })
    await createIndexIfNeeded(db, COLLECTIONS.payments, { bookingRef: 1 }, {})
    await createIndexIfNeeded(db, COLLECTIONS.payments, { userId: 1, createdAt: -1 }, {})

    await createIndexIfNeeded(db, COLLECTIONS.reviews, { doctorId: 1, patientId: 1 }, { unique: true })
    await createIndexIfNeeded(db, COLLECTIONS.reviews, { doctorId: 1 }, {})

    await createIndexIfNeeded(db, COLLECTIONS.savedSpecialists, { userId: 1, doctorId: 1 }, { unique: true })

    await createIndexIfNeeded(db, COLLECTIONS.contactTickets, { createdAt: -1 }, {})
  })()

  try {
    await globalForMongo.__caresyncIndexes
  } catch (error) {
    globalForMongo.__caresyncIndexes = undefined
    throw error
  }
}
