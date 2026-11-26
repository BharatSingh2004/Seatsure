const { z } = require('zod');

const idParam = z.object({ id: z.coerce.number().int().positive() });

module.exports = { idParam };
