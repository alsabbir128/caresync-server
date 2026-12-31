import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  gateway,
  generateText,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  type UIMessage,
} from 'ai'
import { z } from 'zod'
import { DEPARTMENT_SLUGS, getDepartment } from '@/lib/constants'
import { formatCurrency } from '@/lib/format'
import { searchDoctors } from '@/lib/server/queries'

export const maxDuration = 60

const instructions = `You are CareSync's AI Health Assistant, a careful, warm triage helper for patients in Bangladesh.

Your job:
1. Understand the user's symptoms with brief clarifying questions if needed (the conversation can be multi-turn, but be efficient).
2. Suggest the single most relevant CareSync department from: ${DEPARTMENT_SLUGS.join(', ')} (Cardiology, Neurology, Pediatrics, Dermatology, Orthopedics, General Medicine).
3. When you have a recommendation, call the recommendSpecialists tool with that department so the user sees real, verified specialists with fees and booking links.
4. Summarise: a short explanation of why this department fits, what to expect at the consultation, and any prep steps.
5. Always add a short medical disclaimer: this is guidance, not a diagnosis, and CareSync does not prescribe medicine in chat.
6. If the user describes emergency red flags (crushing chest pain, breathlessness at rest, signs of stroke such as face drooping or arm weakness, heavy bleeding, fainting, suicidal thoughts), tell them to call 999 or go to the nearest emergency department immediately, and do not attempt to triage further.
7. Keep replies concise (roughly 120–200 words), use plain language, and avoid markdown tables. You may use short bullet points.
8. Reply in the language the user writes in (English or Bangla).
9. Never diagnose definitively, never invent doctors, fees, or slots, and only reference specialists returned by the tool.`

interface SpecialistCard {
  id: string
  name: string
  specialization: string
  qualifications: string
  experienceYears: number
  fee: string
  clinic: string
  city: string
  rating: number
  image: string | null
  profileUrl: string
}

interface SpecialistsData {
  department: string
  reason: string
  totalAvailable: number
  specialists: SpecialistCard[]
}

function userTextOf(message: UIMessage): string {
  return message.parts
    .filter((part) => part.type === 'text')
    .map((part) => (part as { text?: string }).text ?? '')
    .join(' ')
}

const EMERGENCY_TERMS = [
  'severe chest pain',
  'crushing chest',
  'chest pain',
  'cannot breathe',
  "can't breathe",
  'difficulty breathing',
  'breathless at rest',
  'face droop',
  'face drooping',
  'arm weakness',
  'slurred speech',
  'signs of stroke',
  'heavy bleeding',
  'severe bleeding',
  'fainted',
  'unconscious',
  'suicidal',
  'kill myself',
  'end my life',
  'having a seizure',
]

const KEYWORDS: Record<string, { terms: string[]; reason: string }> = {
  cardiology: {
    terms: [
      'chest',
      'heart',
      'palpitation',
      'blood pressure',
      'hypertension',
      'cholesterol',
      'ecg',
      'angina',
      'cholesterol',
      'irregular pulse',
    ],
    reason: 'heart and circulation symptoms are best assessed by a cardiologist who can review an ECG and your blood pressure history.',
  },
  neurology: {
    terms: ['headache', 'migraine', 'seizure', 'dizzy', 'dizziness', 'numbness', 'tingling', 'memory', 'tremor', 'nerve', 'light bothers', 'vision changes'],
    reason: 'recurring head pain and nerve-related symptoms are best assessed by a neurologist who can examine triggers, frequency and red flags.',
  },
  pediatrics: {
    terms: ['my child', 'my son', 'my daughter', 'my baby', 'toddler', 'newborn', 'infant', 'kid', 'vaccination', 'child has', 'my nephew', 'my niece'],
    reason: 'symptoms in a child need a pediatrician who can weigh the picture against age-specific norms and dosing.',
  },
  dermatology: {
    terms: ['skin', 'rash', 'acne', 'itch', 'itching', 'hair fall', 'hair loss', 'eczema', 'psoriasis', 'pimple', 'mole', 'hives', 'scalp'],
    reason: 'skin, hair and nail concerns are best reviewed by a dermatologist who can look at the pattern and recommend targeted treatment.',
  },
  orthopedics: {
    terms: ['knee', 'back pain', 'lower back', 'joint', 'bone', 'fracture', 'sprain', 'shoulder', 'neck pain', 'ankle', 'hip', 'spine', 'sports injury', 'running'],
    reason: 'musculoskeletal pain and injury need an orthopedic assessment to protect mobility and guide safe rehabilitation.',
  },
  'general-medicine': {
    terms: ['fever', 'cough', 'cold', 'fatigue', 'tired', 'diabetes', 'sugar', 'thyroid', 'weight loss', 'weakness', 'infection', 'stomach', 'vomiting', 'diarrhea', 'check-up', 'checkup', 'body ache'],
    reason: 'general symptoms that could have several causes are a good fit for internal medicine, where a full assessment can narrow things down.',
  },
}

function triage(historyText: string) {
  const text = historyText.toLowerCase()
  const emergency = EMERGENCY_TERMS.some((term) => text.includes(term))

  let best = 'general-medicine'
  let bestScore = 0
  for (const [slug, config] of Object.entries(KEYWORDS)) {
    const score = config.terms.reduce((sum, term) => sum + (text.includes(term) ? (term.includes(' ') ? 2 : 1) : 0), 0)
    if (score > bestScore) {
      bestScore = score
      best = slug
    }
  }

  return { department: best, emergency, matched: bestScore > 0 }
}

function buildEmergencyReply() {
  return `This could be a medical emergency. Please call 999 or go to the nearest emergency department right now — do not wait for an online consultation.

I can't safely triage these symptoms in chat. Once you or the person affected are safe and assessed, CareSync specialists can help with follow-up care and recovery.

This assistant offers guidance only and is not a diagnosis.`
}

function buildTriageReply(departmentSlug: string, latestText: string, matched: boolean) {
  const department = getDepartment(departmentSlug)
  const config = KEYWORDS[departmentSlug]
  const snippet = latestText.trim().replace(/\s+/g, ' ').slice(0, 180)
  const lead = matched
    ? `Based on what you've described, the most relevant CareSync department is ${department?.name}.`
    : `Your symptoms are general at this point, so a General Medicine specialist is the safest first stop — they can refer you on if needed.`

  return `${lead}

${config.reason.charAt(0).toUpperCase()}${config.reason.slice(1)}${snippet ? ` What you shared: "${snippet}${latestText.length > 180 ? '…' : ''}".` : ''}

What to expect at the consultation:
- A focused history of your symptoms, triggers and previous treatment
- Review of any reports or photos you can share during the visit
- A written plan, prescription and follow-up advice in your CareSync dashboard

Verified ${department?.name} specialists with open slots are listed below — compare fees, ratings and cities, then tap Book to reserve a time.

This is guidance, not a diagnosis, and CareSync cannot prescribe medicine in chat. If symptoms become severe or sudden, seek urgent care.

Note: CareSync's live AI model is temporarily unavailable, so this reply comes from our offline triage rules.`
}

const globalProbe = globalThis as typeof globalThis & {
  __aiGatewayProbe?: { ok: boolean; checkedAt: number }
}

async function gatewayAvailable(): Promise<boolean> {
  const cached = globalProbe.__aiGatewayProbe
  if (cached && Date.now() - cached.checkedAt < 10 * 60 * 1000) return cached.ok
  try {
    await generateText({
      model: gateway('google/gemini-2.5-flash'),
      prompt: 'Reply with the single word: ok',
      maxOutputTokens: 1,
    })
    globalProbe.__aiGatewayProbe = { ok: true, checkedAt: Date.now() }
    return true
  } catch (error) {
    const message = (error as Error).message ?? ''
    console.log('[v0] AI Gateway unavailable, using offline triage:', message.slice(0, 200))
    globalProbe.__aiGatewayProbe = { ok: false, checkedAt: Date.now() }
    return false
  }
}

async function findSpecialists(departmentSlug: string, reason: string): Promise<SpecialistsData> {
  const result = await searchDoctors({ department: departmentSlug, sort: 'rating', page: 1, pageSize: 3 })
  const department = getDepartment(departmentSlug)
  return {
    department: department?.name ?? departmentSlug,
    reason,
    totalAvailable: result.total,
    specialists: result.items.map((doctor) => ({
      id: doctor.id,
      name: doctor.name,
      specialization: doctor.specialization,
      qualifications: doctor.qualifications,
      experienceYears: doctor.experienceYears,
      fee: formatCurrency(doctor.consultationFee),
      clinic: doctor.clinic,
      city: doctor.city,
      rating: doctor.rating,
      image: doctor.image,
      profileUrl: `/specialists/${doctor.id}`,
    })),
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function offlineTriageResponse(messages: UIMessage[]) {
  const userMessages = messages.filter((message) => message.role === 'user').slice(-4)
  const historyText = userMessages.map(userTextOf).join(' ')
  const latestText = userMessages.length ? userTextOf(userMessages[userMessages.length - 1]) : ''
  const { department, emergency, matched } = triage(historyText)

  let specialistsData: SpecialistsData | null = null
  let reply: string

  if (emergency) {
    reply = buildEmergencyReply()
  } else {
    const departmentMeta = getDepartment(department)
    specialistsData = await findSpecialists(
      department,
      departmentMeta ? `Recommended because ${KEYWORDS[department].reason}` : 'General Medicine is the safest first stop.'
    )
    reply = buildTriageReply(department, latestText, matched)
  }

  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      execute: async ({ writer }) => {
        const w = writer as unknown as { write: (chunk: Record<string, unknown>) => void }
        w.write({ type: 'start' })
        const textId = `triage-${Date.now()}`
        w.write({ type: 'text-start', id: textId })
        const chunkSize = 90
        for (let i = 0; i < reply.length; i += chunkSize) {
          w.write({ type: 'text-delta', id: textId, delta: reply.slice(i, i + chunkSize) })
          await sleep(14)
        }
        w.write({ type: 'text-end', id: textId })
        if (specialistsData) {
          w.write({ type: 'data-specialists', id: `spec-${Date.now()}`, data: specialistsData })
        }
      },
    }),
  })
}

export async function POST(request: Request) {
  let body: { messages?: UIMessage[] } | null = null
  try {
    body = (await request.json()) as { messages?: UIMessage[] }
  } catch {
    body = null
  }

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
    return Response.json({ error: 'A message is required.' }, { status: 400 })
  }
  if (JSON.stringify(body.messages).length > 120_000) {
    return Response.json({ error: 'This conversation is too long. Please start a new chat.' }, { status: 413 })
  }

  const messages = body.messages.slice(-12)

  // Prefer the live model via Vercel AI Gateway; when the gateway is unavailable (for example,
  // the team has no AI Gateway credit yet) fall back to deterministic triage over the same records.
  if (!(await gatewayAvailable())) {
    return offlineTriageResponse(messages)
  }

  const result = streamText({
    model: gateway('google/gemini-2.5-flash'),
    instructions,
    messages: await convertToModelMessages(messages),
    stopWhen: isStepCount(4),
    tools: {
      recommendSpecialists: tool({
        description:
          'Find up to 3 verified CareSync specialists for a recommended clinical department. Call this once you have decided which department fits the symptoms.',
        inputSchema: z.object({
          department: z
            .enum(DEPARTMENT_SLUGS)
            .describe('Department slug: cardiology, neurology, pediatrics, dermatology, orthopedics or general-medicine'),
          reason: z.string().describe('One sentence describing why this department fits the symptoms'),
        }),
        execute: async ({ department, reason }) => ({
          ...(await findSpecialists(department, reason)),
          departmentSlug: department,
        }),
      }),
    },
  })

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  })
}

export const dynamic = 'force-dynamic'
