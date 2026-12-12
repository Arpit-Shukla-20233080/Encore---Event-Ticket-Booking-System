export type User = {
  id: string
  name: string
  email: string
  role: 'admin' | 'user'
  orgId?: string
  orgName?: string
  workspaceRole?: 'owner' | 'staff'
}
export type Show = {
  id: string
  code: string
  name: string
  venue: string
  category: string
  startsAt: string
  ticketPrice: number
  seatsAvailable: number
  description?: string
  policy?: string
  orgId?: string | null
  version: number
}
export type Booking = {
  payment: Payment | null
  id: string
  userId: string
  event: Show
  tickets: number
  unitPrice: number
  totalPrice: number
  bookedAt: string
  status: 'confirmed' | 'cancelled'
}

export type Payment = {
  reference: string
  instrument: string
  amount: number
  discount: number
  coupon: string | null
  status: 'captured' | 'refunded'
}
export type Quote = {
  id: string
  tickets: number
  subtotal: number
  discount: number
  due: number
  coupon: string | null
  expiresAt: string
}
export type Promotion = {
  code: string
  percent: number
  minSpend: number
  limit: number
  used: number
  active: boolean
  eventId: string | null
}
export type Venue = {
  name: string
  address: string
  neighborhood?: string
  transit?: string
  lat?: number | null
  lng?: number | null
  stepFree?: number
  arrival: string
  accessibility: string
  events: number
}
export type Preferences = { categories: string[]; maxPrice: number | null }
export type Feed = {
  preferences: Preferences
  saved: string[]
  recommended: { event: Show; reason: string }[]
  trending: { event: Show; tickets: number }[]
}
export type Guest = {
  id: string
  name: string
  email: string
  eventName: string
  eventId: string
  tickets: number
  status: 'confirmed' | 'cancelled'
  admittedAt: string | null
}
export type Overview = {
  confirmedTickets: number
  bookedValue: number
  admittedTickets: number
  upcoming: number
  days: { day: string; value: number }[]
  performance: { id: string; name: string; sold: number; available: number; value: number }[]
}
