import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { created, fail, readJson } from '@/lib/server/http'
import { toContactTicket } from '@/lib/server/serializers'
import { contactSchema } from '@/lib/server/validation'
import type { ContactTicketDoc } from '@/lib/server/documents'

export async function POST(request: Request) {
  const body = await readJson<unknown>(request)
  if (!body) return fail('Invalid request body')

  const parsed = contactSchema.safeParse(body)
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? 'Please check the form', 422, {
      field: parsed.error.issues[0]?.path?.join('.'),
    })
  }

  const db = await getDb()
  const ticket: ContactTicketDoc = {
    _id: new ObjectId(),
    ...parsed.data,
    status: 'open',
    createdAt: new Date(),
  }
  await db.collection<ContactTicketDoc>(COLLECTIONS.contactTickets).insertOne(ticket)

  return created({
    ticket: toContactTicket(ticket),
    message: 'Thanks for reaching out. Our care team replies within one business day.',
  })
}
