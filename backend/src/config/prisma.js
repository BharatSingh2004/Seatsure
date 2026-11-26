// ONE PrismaClient for the whole process. Prisma keeps a connection pool
// (size = connection_limit in DATABASE_URL). Creating a client per request
// would open a new pool each time and quickly exhaust PostgreSQL's
// max_connections.
const { PrismaClient } = require('@prisma/client');
const env = require('./env');

const prisma = new PrismaClient({
  log: [
    { emit: 'event', level: 'query' },
    { emit: 'stdout', level: 'warn' },
    { emit: 'stdout', level: 'error' },
  ],
});

if (env.PRISMA_LOG_QUERIES) {
  prisma.$on('query', (e) => {
    console.log(`\x1b[36m[prisma:query]\x1b[0m ${e.query}`);
    console.log(`  params: ${e.params}  (${e.duration} ms)`);
  });
}

module.exports = prisma;
