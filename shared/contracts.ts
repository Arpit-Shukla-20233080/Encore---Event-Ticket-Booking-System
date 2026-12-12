export type User = { id: string; name: string; email: string; role: 'admin' | 'user' }
export type Show = {
  id: string
  code: string
  name: string
  venue: string
  category: string
  startsAt: string
  ticketPrice: number
  seatsAvailable: number
  version: number
}
export type Booking = {
  id: string
  userId: string
  event: Show
  tickets: number
  unitPrice: number
  totalPrice: number
  bookedAt: string
  status: 'confirmed' | 'cancelled'
}
