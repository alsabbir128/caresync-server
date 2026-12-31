import { NextResponse } from '@/lib/server/next-server'
import { requireSession } from '@/lib/server/auth'
import { fail, ok } from '@/lib/server/http'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

/**
 * Optional avatar upload via ImgBB. Enabled only when IMGBB_API_KEY is configured;
 * otherwise the profile form falls back to pasting an image URL.
 */
export async function POST(request: Request) {
  const session = await requireSession(request)
  if (session instanceof NextResponse) return session

  const apiKey = process.env.IMGBB_API_KEY
  if (!apiKey) {
    return fail(
      'Image hosting is not configured in this environment. Paste an image URL instead.',
      503
    )
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return fail('Upload a valid image file.', 400)
  }

  const file = form.get('image')
  if (!(file instanceof File)) return fail('Choose an image to upload.', 422)
  if (!ALLOWED_TYPES.includes(file.type)) {
    return fail('Only JPG, PNG, WEBP or GIF images are supported.', 415)
  }
  if (file.size > MAX_BYTES) {
    return fail('Images must be 5 MB or smaller.', 413)
  }

  try {
    const upload = new FormData()
    upload.append('image', new Blob([await file.arrayBuffer()], { type: file.type }), file.name || 'avatar.png')
    const response = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      body: upload,
      cache: 'no-store',
    })
    const data = (await response.json()) as { data?: { url?: string; display_url?: string }; error?: { message?: string } }
    const url = data.data?.display_url ?? data.data?.url
    if (!response.ok || !url) {
      return fail(data.error?.message ?? 'Image upload failed. Please try again.', 502)
    }
    return ok({ url, message: 'Image uploaded.' })
  } catch (error) {
    console.log('[v0] ImgBB upload error:', (error as Error).message)
    return fail('Image upload failed. Please try again or paste an image URL.', 502)
  }
}
