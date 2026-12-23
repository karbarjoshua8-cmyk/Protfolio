require('dotenv').config()
const bcrypt = require('bcryptjs')
const { PrismaClient } = require('@prisma/client')

async function main() {
  const prisma = new PrismaClient()
  const email = process.env.ADMIN_EMAIL?.toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password || password.length < 8) throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters')
  const passwordHash = await bcrypt.hash(password, 12)
  await prisma.adminUser.upsert({ where:{email}, update:{password:passwordHash}, create:{email,password:passwordHash,name:'Administrator'} })
  console.log(`Administrator ready: ${email}`)
  await prisma.$disconnect()
}
main().catch(error => { console.error(error.message); process.exit(1) })
