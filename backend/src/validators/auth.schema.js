const { z } = require('zod');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
  // Self sign-up can only create USER or ORGANISER. ADMIN is never self-assigned.
  role: z.enum(['USER', 'ORGANISER']).default('USER'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(72),
});

module.exports = { registerSchema, loginSchema };
