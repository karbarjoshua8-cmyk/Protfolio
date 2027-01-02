require('dotenv').config()
const express = require('express')
const cors = require('cors')
const cookieParser = require('cookie-parser')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const multer = require('multer')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')
const { PrismaClient } = require('@prisma/client')
const { z } = require('zod')

const app = express()
const prisma = new PrismaClient()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (req,file,next) => /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype) ? next(null,true) : next(new Error('Only JPEG, PNG, WebP or GIF images are allowed')) })
const cvUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (req,file,next) => file.mimetype === 'application/pdf' ? next(null,true) : next(new Error('Only PDF files are allowed')) })

app.set('trust proxy', 1)
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
const frontendOrigins = new Set([
  'http://localhost:5173',
  'https://protfolio-phi-self.vercel.app',
  ...(process.env.FRONTEND_URL || '').split(',').map(origin => origin.trim().replace(/\/+$/, '')).filter(Boolean),
])
app.use(cors({ origin: [...frontendOrigins], credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 150, standardHeaders: 'draft-7', legacyHeaders: false }))

const authRequired = (req,res,next) => {
  const token = req.cookies?.portfolio_token
  if (!token) return res.status(401).json({ message: 'Authentication required' })
  try { req.admin = jwt.verify(token, process.env.JWT_SECRET); next() }
  catch { return res.status(401).json({ message: 'Invalid or expired session' }) }
}

const publicProfile = (profile) => profile ? {
  id:profile.id,name:profile.name,title:profile.title,email:profile.email,location:profile.location,bio:profile.bio,careerGoals:profile.careerGoals,
  photoUrl:profile.photoBytes ? '/api/profile/photo' : null,
  cvUrl:profile.cvBytes ? '/api/profile/cv' : null,
} : {}

const publicProject = (project) => ({
  ...project,
  imageUrl:project.imageBytes ? `/api/projects/${project.id}/image` : null,
  imageBytes:undefined,imageMime:undefined,
})

const healthResponse = (req,res) => res.json({ status: 'ok', service: 'portfolio-api', timestamp: new Date().toISOString() })
app.get('/', healthResponse)
app.get('/health', healthResponse)
app.get('/api/health', healthResponse)

app.get('/api/auth/setup-status', async (req,res) => {
  try {
    const adminCount = await prisma.adminUser.count()
    res.json({ setupRequired: adminCount === 0, adminConfigured: adminCount > 0 })
  } catch(error) {
    console.error('Unable to check administrator setup:', error.message)
    res.status(500).json({
      setupRequired: false,
      adminConfigured: false,
      message:'Database setup check failed',
      databaseError: error.code || error.name || 'UNKNOWN_DATABASE_ERROR',
    })
  }
})

app.post('/api/auth/setup', async (req,res,next) => {
  try {
    const { email, password } = z.object({
      email: z.string().email(),
      password: z.string().min(8).max(128),
    }).parse(req.body)
    if (await prisma.adminUser.count() > 0) return res.status(403).json({ message:'Administrator setup is already complete' })
    const admin = await prisma.adminUser.create({
      data: { email: email.toLowerCase(), password: await bcrypt.hash(password, 12), name:'Administrator' },
    })
    const token = jwt.sign({ sub:admin.id, email:admin.email }, process.env.JWT_SECRET, { expiresIn:'8h' })
    res.cookie('portfolio_token', token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:process.env.NODE_ENV==='production'?'none':'lax', maxAge:8*60*60*1000 })
    res.status(201).json({ id:admin.id,email:admin.email,name:admin.name })
  } catch(error) { next(error) }
})

app.post('/api/auth/login', async (req,res,next) => {
  try {
    const { email, password } = z.object({ email:z.string().email(), password:z.string().min(8) }).parse(req.body)
    const admin = await prisma.adminUser.findUnique({ where:{ email:email.toLowerCase() } })
    if (!admin || !(await bcrypt.compare(password, admin.password))) return res.status(401).json({ message:'Invalid email or password' })
    const token = jwt.sign({ sub:admin.id, email:admin.email }, process.env.JWT_SECRET, { expiresIn:'8h' })
    res.cookie('portfolio_token', token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:process.env.NODE_ENV==='production'?'none':'lax', maxAge:8*60*60*1000 })
    res.json({ id:admin.id, email:admin.email, name:admin.name })
  } catch (error) { next(error) }
})
app.post('/api/auth/logout', (req,res) => { res.clearCookie('portfolio_token'); res.json({ message:'Logged out' }) })
app.get('/api/auth/me', authRequired, async (req,res) => {
  const admin = await prisma.adminUser.findUnique({ where:{ id:req.admin.sub }, select:{ id:true,email:true,name:true } })
  res.json(admin)
})
app.post('/api/admin/change-password', authRequired, async (req,res,next) => {
  try {
    const { currentPassword, newPassword } = z.object({
      currentPassword: z.string().min(8),
      newPassword: z.string().min(8).max(128),
    }).parse(req.body)
    if (currentPassword === newPassword) return res.status(400).json({ message:'New password must be different from the current password' })
    const admin = await prisma.adminUser.findUnique({ where:{ id:req.admin.sub } })
    if (!admin || !(await bcrypt.compare(currentPassword, admin.password))) return res.status(401).json({ message:'Current password is incorrect' })
    const password = await bcrypt.hash(newPassword, 12)
    await prisma.adminUser.update({ where:{ id:admin.id }, data:{ password } })
    res.json({ message:'Password changed successfully' })
  } catch(error) { next(error) }
})
app.put('/api/admin/account', authRequired, async (req,res,next) => {
  try {
    const { currentPassword, email, newPassword } = z.object({
      currentPassword: z.string().min(8),
      email: z.string().email().optional(),
      newPassword: z.string().min(8).max(128).optional(),
    }).parse(req.body)
    if (!email && !newPassword) return res.status(400).json({ message:'Provide a new email or password' })

    const admin = await prisma.adminUser.findUnique({ where:{ id:req.admin.sub } })
    if (!admin || !(await bcrypt.compare(currentPassword, admin.password))) return res.status(401).json({ message:'Current password is incorrect' })

    const data = {}
    if (email && email.toLowerCase() !== admin.email) data.email = email.toLowerCase()
    if (newPassword) {
      if (await bcrypt.compare(newPassword, admin.password)) return res.status(400).json({ message:'New password must be different from the current password' })
      data.password = await bcrypt.hash(newPassword, 12)
    }
    if (!Object.keys(data).length) return res.status(400).json({ message:'No account settings changed' })

    const updatedAdmin = await prisma.adminUser.update({
      where:{ id:admin.id },
      data,
      select:{ id:true,email:true,name:true },
    })
    const token = jwt.sign({ sub:updatedAdmin.id, email:updatedAdmin.email }, process.env.JWT_SECRET, { expiresIn:'8h' })
    res.cookie('portfolio_token', token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:process.env.NODE_ENV==='production'?'none':'lax', maxAge:8*60*60*1000 })
    res.json(updatedAdmin)
  } catch(error) { next(error) }
})
app.get('/api/profile', async (req,res) => res.json(publicProfile(await prisma.profile.findFirst())))
app.get('/api/profile/photo', async (req,res) => {
  const profile=await prisma.profile.findFirst()
  if(!profile?.photoBytes)return res.status(404).json({message:'Profile photo not found'})
  res.set('Content-Type',profile.photoMime||'application/octet-stream')
  res.set('Cache-Control','public,max-age=300')
  res.send(profile.photoBytes)
})
app.get('/api/profile/cv', async (req,res) => {
  const profile=await prisma.profile.findFirst()
  if(!profile?.cvBytes)return res.status(404).json({message:'CV not found'})
  res.set('Content-Type','application/pdf')
  res.set('Content-Disposition','attachment; filename="Joshua-Karbar-CV.pdf"')
  res.send(profile.cvBytes)
})
app.put('/api/admin/profile', authRequired, async (req,res,next) => {
  try {
    const data = z.object({ name:z.string().min(1).optional(), title:z.string().optional(), email:z.union([z.string().email(),z.literal('')]).optional(), location:z.string().optional(), bio:z.string().optional(), careerGoals:z.string().optional() }).parse(req.body)
    const existing = await prisma.profile.findFirst()
    const profile=existing ? await prisma.profile.update({where:{id:existing.id},data}) : await prisma.profile.create({data})
    res.json(publicProfile(profile))
  } catch(error){next(error)}
})
app.post('/api/admin/profile/photo', authRequired, upload.single('photo'), async (req,res,next) => {
  try {
    if (!req.file) return res.status(400).json({ message:'Photo file is required' })
    const existing = await prisma.profile.findFirst()
    const profile = existing ? await prisma.profile.update({where:{id:existing.id},data:{photoBytes:req.file.buffer,photoMime:req.file.mimetype}}) : await prisma.profile.create({data:{photoBytes:req.file.buffer,photoMime:req.file.mimetype}})
    res.json(publicProfile(profile))
  } catch(error){next(error)}
})
app.delete('/api/admin/profile/photo', authRequired, async (req,res,next) => {
  try { const profile=await prisma.profile.findFirst(); if(!profile)return res.status(404).json({message:'Profile not found'}); res.json(publicProfile(await prisma.profile.update({where:{id:profile.id},data:{photoBytes:null,photoMime:null}}))) } catch(error){next(error)}
})
app.post('/api/admin/profile/cv', authRequired, cvUpload.single('cv'), async (req,res,next) => {
  try {
    if (!req.file) return res.status(400).json({message:'PDF file is required'})
    const profile = await prisma.profile.findFirst()
    const updated=profile ? await prisma.profile.update({where:{id:profile.id},data:{cvBytes:req.file.buffer,cvMime:req.file.mimetype}}) : await prisma.profile.create({data:{cvBytes:req.file.buffer,cvMime:req.file.mimetype}})
    res.json(publicProfile(updated))
  } catch(error){next(error)}
})
app.delete('/api/admin/profile/cv', authRequired, async (req,res,next) => {
  try {
    const profile=await prisma.profile.findFirst()
    res.json(profile ? publicProfile(await prisma.profile.update({where:{id:profile.id},data:{cvBytes:null,cvMime:null}})):{})
  } catch(error){next(error)}
})

app.get('/api/projects', async (req,res) => {
  const projects=await prisma.project.findMany({where:{published:true},orderBy:[{featured:'desc'},{createdAt:'desc'}]})
  res.json(projects.map(publicProject))
})
app.get('/api/projects/:id', async (req,res) => {
  const project=await prisma.project.findFirst({where:{id:req.params.id,published:true}})
  res.json(project ? publicProject(project) : null)
})
app.get('/api/projects/:id/image', async (req,res) => {
  const project=await prisma.project.findUnique({where:{id:req.params.id}})
  if(!project?.imageBytes)return res.status(404).json({message:'Project image not found'})
  res.set('Content-Type',project.imageMime||'application/octet-stream')
  res.set('Cache-Control','public,max-age=300')
  res.send(project.imageBytes)
})
app.get('/api/admin/projects', authRequired, async (req,res) => {
  const projects=await prisma.project.findMany({orderBy:{createdAt:'desc'}})
  res.json(projects.map(publicProject))
})
app.post('/api/admin/projects', authRequired, upload.single('image'), async (req,res,next) => {
  try {
    const technologies = typeof req.body.technologies==='string' ? req.body.technologies.split(',').map(x=>x.trim()).filter(Boolean) : req.body.technologies || []
    const project=await prisma.project.create({data:{title:req.body.title,description:req.body.description,category:req.body.category||'Web App',technologies,liveUrl:req.body.liveUrl||null,githubUrl:req.body.githubUrl||null,status:req.body.status||'COMPLETED',featured:req.body.featured==='true'||req.body.featured===true,published:req.body.published==='true'||req.body.published===true,imageBytes:req.file?.buffer||null,imageMime:req.file?.mimetype||null}})
    res.status(201).json(publicProject(project))
  } catch(error){next(error)}
})
app.put('/api/admin/projects/:id', authRequired, upload.single('image'), async (req,res,next) => {
  try {
    const existing=await prisma.project.findUnique({where:{id:req.params.id}})
    if(!existing)return res.status(404).json({message:'Project not found'})
    const technologies=req.body.technologies ? (typeof req.body.technologies==='string'?req.body.technologies.split(',').map(x=>x.trim()).filter(Boolean):req.body.technologies):existing.technologies
    const project=await prisma.project.update({where:{id:req.params.id},data:{title:req.body.title,description:req.body.description,category:req.body.category,liveUrl:req.body.liveUrl||null,githubUrl:req.body.githubUrl||null,status:req.body.status,featured:req.body.featured!==undefined?(req.body.featured==='true'||req.body.featured===true):existing.featured,published:req.body.published!==undefined?(req.body.published==='true'||req.body.published===true):existing.published,technologies,imageBytes:req.file?.buffer||existing.imageBytes,imageMime:req.file?.mimetype||existing.imageMime}})
    res.json(publicProject(project))
  } catch(error){next(error)}
})
app.delete('/api/admin/projects/:id',authRequired,async(req,res,next)=>{try{await prisma.project.delete({where:{id:req.params.id}});res.status(204).send()}catch(error){next(error)}})

const crudRoutes = [
  ['skills','skill'],['education','education'],['experience','experience'],['services','service'],['socials','socialLink']
]
crudRoutes.forEach(([publicName,model])=>{
  app.get(`/api/${publicName}`, async(req,res)=>res.json(await prisma[model].findMany({orderBy: publicName==='skills'?{displayOrder:'asc'}:{displayOrder:'asc'}})))
  app.post(`/api/admin/${publicName}`, authRequired, async(req,res,next)=>{try{res.status(201).json(await prisma[model].create({data:req.body}))}catch(e){next(e)}})
  app.put(`/api/admin/${publicName}/:id`, authRequired, async(req,res,next)=>{try{res.json(await prisma[model].update({where:{id:req.params.id},data:req.body}))}catch(e){next(e)}})
  app.delete(`/api/admin/${publicName}/:id`, authRequired, async(req,res,next)=>{try{await prisma[model].delete({where:{id:req.params.id}});res.status(204).send()}catch(e){next(e)}})
})

app.post('/api/contact', rateLimit({windowMs:60*60*1000,limit:5}), async(req,res,next)=>{
  try {
    const data=z.object({fullName:z.string().trim().min(2).max(100),email:z.string().trim().email(),subject:z.string().trim().min(2).max(150),message:z.string().trim().min(10).max(3000)}).parse(req.body)
    res.status(201).json(await prisma.contactMessage.create({data}))
  } catch(error){next(error)}
})
app.get('/api/admin/messages',authRequired,async(req,res)=>res.json(await prisma.contactMessage.findMany({orderBy:{createdAt:'desc'}})))
app.patch('/api/admin/messages/:id/read',authRequired,async(req,res,next)=>{try{res.json(await prisma.contactMessage.update({where:{id:req.params.id},data:{isRead:true}}))}catch(e){next(e)}})
app.get('/api/admin/stats',authRequired,async(req,res)=>res.json({projects:await prisma.project.count(),publishedProjects:await prisma.project.count({where:{published:true}}),skills:await prisma.skill.count(),messages:await prisma.contactMessage.count()}))

app.use((error,req,res,next)=>{
  console.error(error)
  if(error instanceof z.ZodError)return res.status(400).json({message:'Invalid input',issues:error.issues})
  if(error.code==='P2002')return res.status(409).json({message:'A record with that value already exists'})
  if(error.code==='P2025')return res.status(404).json({message:'Record not found'})
  res.status(error.status||500).json({message:error.message||'Internal server error'})
})

const port=process.env.PORT||5000
app.listen(port,()=>console.log(`Portfolio API listening on port ${port}`))
