const { z } = require('zod');

const createBookingSchema = z.object({
  eventId: z.coerce.number().int().positive(),
  seatIds: z
    .array(z.coerce.number().int().positive())
    .min(1, 'Pick at least one seat')
    .max(10, 'You can book at most 10 seats at once')
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicate seat ids'),
  paymentMethod: z.enum(['UPI', 'CARD', 'NETBANKING']).default('UPI'),
});

const idempotencyHeader = z.string().trim().min(8).max(100).optional();

module.exports = { createBookingSchema, idempotencyHeader };
