const { z } = require('zod');

const MAX_PAGE_SIZE = 50;

// Query string for GET /events. Everything arrives as a string, so we coerce.
const listEventsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  category: z.string().trim().max(50).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['date', 'price', 'title', 'seatsLeft']).default('date'),
  order: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).default(1),
  // A client asking for limit=100000 gets capped at 50 rows, never the whole table.
  limit: z.coerce.number().int().min(1).default(10).transform((n) => Math.min(n, MAX_PAGE_SIZE)),
});

const createEventSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(5000).default(''),
  category: z.string().trim().min(2).max(50),
  startsAt: z.coerce.date().refine((d) => d > new Date(), 'startsAt must be in the future'),
  price: z.coerce.number().min(0).max(100000),
  venueId: z.coerce.number().int().positive(),
  // Seat layout: rows A, B, C ... each with seatsPerRow seats.
  rows: z.coerce.number().int().min(1).max(26),
  seatsPerRow: z.coerce.number().int().min(1).max(40),
});

const updateEventSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(5000),
    category: z.string().trim().min(2).max(50),
    startsAt: z.coerce.date().refine((d) => d > new Date(), 'startsAt must be in the future'),
    price: z.coerce.number().min(0).max(100000),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field to update');

const createVenueSchema = z.object({
  name: z.string().trim().min(2).max(150),
  address: z.string().trim().min(2).max(255),
  city: z.string().trim().min(2).max(100),
  capacity: z.coerce.number().int().positive().max(100000),
});

module.exports = { listEventsQuery, createEventSchema, updateEventSchema, createVenueSchema, MAX_PAGE_SIZE };
