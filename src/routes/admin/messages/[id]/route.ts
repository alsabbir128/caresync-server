import { NextResponse } from '@/lib/server/next-server'
import { ObjectId } from 'mongodb'
import { COLLECTIONS, getDb } from '@/lib/server/mongodb'
import { requireSession } from '@/lib/server/auth'
import { fail, ok, readJson } from '@/lib/server/http'
import { toContactTicket } from '@/lib/server/serializers'
import type { ContactTicketDoc } from '@/lib/server/documents'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(request, ['admin'])
  if (session instanceof NextResponse) return session

  const { id } = await params
  if (!ObjectId.isValid(id)) return fail('Message not found.', 404)

  const body = await readJson<{ status?: string }>(request)
  if (!body?.status || !['open', 'resolved'].includes(body.status)) {
    return fail('Choose a valid ticket status.', 422)
  }

  const db = await getDb()
  const updated = await db
    .collection<ContactTicketDoc>(COLLECTIONS.contactTickets)
    .findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { status: body.status as ContactTicketDoc['status'] } },
      { returnDocument: 'after' }
    )
  if (!updated) return fail('Message not found.', 404)

  return ok({ ticket: toContactTicket(updated), message: 'Ticket updated.' })
}
