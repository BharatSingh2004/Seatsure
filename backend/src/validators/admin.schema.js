const { z } = require('zod');

const updateUserSchema = z
  .object({
    role: z.enum(['USER', 'ORGANISER', 'ADMIN']),
    isActive: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Provide role or isActive');

const eventStatusSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'CANCELLED']),
});

const adminEventsQuery = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
});

module.exports = { updateUserSchema, eventStatusSchema, adminEventsQuery };
