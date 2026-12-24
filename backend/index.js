const { spawnSync } = require('node:child_process')

const prismaCli = require.resolve('prisma/build/index.js')
const migration = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: process.env,
})

if (migration.status !== 0) {
  console.error('Database migrations failed; startup aborted.')
  process.exit(migration.status || 1)
}

require('./src/server')
