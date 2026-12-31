import { NextResponse } from './next-server'
import { ObjectId } from 'mongodb'

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status })
}

export function created<T>(data: T) {
  return NextResponse.json(data, { status: 201 })
}

export function fail(message: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status })
}

export function toObjectId(id: string | undefined | null): ObjectId | null {
  if (!id || !ObjectId.isValid(id)) return null
  return new ObjectId(id)
}

export async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}

export function getPagination(searchParams: URLSearchParams, defaultPageSize = 6) {
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const rawSize = Number.parseInt(searchParams.get('pageSize') ?? String(defaultPageSize), 10) || defaultPageSize
  const pageSize = Math.min(48, Math.max(1, rawSize))
  return { page, pageSize, skip: (page - 1) * pageSize }
}

export function isDuplicateKeyError(error: unknown) {
  return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code?: number }).code === 11000)
}

export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
