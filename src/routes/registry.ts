// Generated route table: every Next.js-style route handler under src/routes mounted on Express paths.
import type { WebHandler } from '@/lib/server/node-adapter'

import * as route0 from './auth/google/callback/route'
import * as route1 from './admin/appointments/route'
import * as route2 from './admin/doctors/route'
import * as route3 from './admin/messages/route'
import * as route4 from './admin/transactions/route'
import * as route5 from './admin/users/route'
import * as route6 from './ai/assistant/route'
import * as route7 from './analytics/admin/route'
import * as route8 from './analytics/operator/route'
import * as route9 from './auth/google/route'
import * as route10 from './auth/login/route'
import * as route11 from './auth/logout/route'
import * as route12 from './auth/me/route'
import * as route13 from './auth/providers/route'
import * as route14 from './auth/register/route'
import * as route15 from './doctors/cities/route'
import * as route16 from './payments/config/route'
import * as route17 from './payments/initiate/route'
import * as route18 from './payments/lookup/route'
import * as route19 from './payments/sandbox/route'
import * as route20 from './upload/imgbb/route'
import * as route21 from './appointments/route'
import * as route22 from './contact/route'
import * as route23 from './departments/route'
import * as route24 from './doctors/route'
import * as route25 from './payments/route'
import * as route26 from './profile/route'
import * as route27 from './saved/route'
import * as route28 from './slots/route'
import * as route29 from './admin/doctors/[id]/route'
import * as route30 from './admin/messages/[id]/route'
import * as route31 from './admin/users/[id]/route'
import * as route32 from './doctors/[id]/reviews/route'
import * as route33 from './doctors/[id]/viewer/route'
import * as route34 from './payments/sandbox/[transactionId]/route'
import * as route35 from './payments/sslcommerz/[action]/route'
import * as route36 from './appointments/[id]/route'
import * as route37 from './doctors/[id]/route'
import * as route38 from './prescriptions/[id]/route'
import * as route39 from './slots/[id]/route'

export interface RouteEntry {
  path: string
  module: Record<string, unknown>
}

export const routes: RouteEntry[] = [
  { path: '/api/auth/google/callback', module: route0 as Record<string, unknown> },
  { path: '/api/admin/appointments', module: route1 as Record<string, unknown> },
  { path: '/api/admin/doctors', module: route2 as Record<string, unknown> },
  { path: '/api/admin/messages', module: route3 as Record<string, unknown> },
  { path: '/api/admin/transactions', module: route4 as Record<string, unknown> },
  { path: '/api/admin/users', module: route5 as Record<string, unknown> },
  { path: '/api/ai/assistant', module: route6 as Record<string, unknown> },
  { path: '/api/analytics/admin', module: route7 as Record<string, unknown> },
  { path: '/api/analytics/operator', module: route8 as Record<string, unknown> },
  { path: '/api/auth/google', module: route9 as Record<string, unknown> },
  { path: '/api/auth/login', module: route10 as Record<string, unknown> },
  { path: '/api/auth/logout', module: route11 as Record<string, unknown> },
  { path: '/api/auth/me', module: route12 as Record<string, unknown> },
  { path: '/api/auth/providers', module: route13 as Record<string, unknown> },
  { path: '/api/auth/register', module: route14 as Record<string, unknown> },
  { path: '/api/doctors/cities', module: route15 as Record<string, unknown> },
  { path: '/api/payments/config', module: route16 as Record<string, unknown> },
  { path: '/api/payments/initiate', module: route17 as Record<string, unknown> },
  { path: '/api/payments/lookup', module: route18 as Record<string, unknown> },
  { path: '/api/payments/sandbox', module: route19 as Record<string, unknown> },
  { path: '/api/upload/imgbb', module: route20 as Record<string, unknown> },
  { path: '/api/appointments', module: route21 as Record<string, unknown> },
  { path: '/api/contact', module: route22 as Record<string, unknown> },
  { path: '/api/departments', module: route23 as Record<string, unknown> },
  { path: '/api/doctors', module: route24 as Record<string, unknown> },
  { path: '/api/payments', module: route25 as Record<string, unknown> },
  { path: '/api/profile', module: route26 as Record<string, unknown> },
  { path: '/api/saved', module: route27 as Record<string, unknown> },
  { path: '/api/slots', module: route28 as Record<string, unknown> },
  { path: '/api/admin/doctors/:id', module: route29 as Record<string, unknown> },
  { path: '/api/admin/messages/:id', module: route30 as Record<string, unknown> },
  { path: '/api/admin/users/:id', module: route31 as Record<string, unknown> },
  { path: '/api/doctors/:id/reviews', module: route32 as Record<string, unknown> },
  { path: '/api/doctors/:id/viewer', module: route33 as Record<string, unknown> },
  { path: '/api/payments/sandbox/:transactionId', module: route34 as Record<string, unknown> },
  { path: '/api/payments/sslcommerz/:action', module: route35 as Record<string, unknown> },
  { path: '/api/appointments/:id', module: route36 as Record<string, unknown> },
  { path: '/api/doctors/:id', module: route37 as Record<string, unknown> },
  { path: '/api/prescriptions/:id', module: route38 as Record<string, unknown> },
  { path: '/api/slots/:id', module: route39 as Record<string, unknown> },
]

export type { WebHandler }
