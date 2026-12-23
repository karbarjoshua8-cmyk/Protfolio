require('dotenv').config()
const express = require('express')
const cors = require('cors')
const cookieParser = require('cookie-parser')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const multer = require('multer')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')
const cloudinary = require('cloudinary').v2
const { PrismaClient } = require('@prisma/client')
const { z } = require('zod')

const app = express()
const prisma = new PrismaClient()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (req,file,next) => /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype) ? next(null,true) : next(new Error('Only JPEG, PNG, WebP or GIF images are allowed')) })
const cvUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (req,file,next) => file.mimetype === 'application/pdf' ? next(null,true) : next(new Error('Only PDF files are allowed')) })

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

app.set('trust proxy', 1)
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({ origin: process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',') : ['http://localhost:5173'], credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 150, standardHeaders: 'draft-7', legacyHeaders: false }))

const authRequired = (req,res,next) => {
  const token = req.cookies?.portfolio_token
  if (!token) return res.status(401).json({ message: 'Authentication required' })
  try { req.admin = jwt.verify(token, process.env.JWT_SECRET); next() }
  catch { return res.status(401).json({ message: 'Invalid or expired session' }) }
}

const uploadImage = (buffer, folder) => new Promise((resolve,reject) => {
  if (!process.env.CLOUDINARY_CLOUD_NAME) return reject(new Error('Cloudinary is not configured'))
  cloudinary.uploader.upload_stream({ folder, resource_type: 'image', transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }] }, (err,result) => err ? reject(err) : resolve(result)).end(buffer)
})

app.get('/api/health', (req,res) => res.json({ status: 'ok', service: 'portfolio-api', timestamp: new Date().toISOString() }))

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

app.get('/api/profile', async (req,res) => res.json(await prisma.profile.findFirst() || {}))
app.put('/api/admin/profile', authRequired, async (req,res,next) => {
  try {
    const data = z.object({ name:z.string().min(1).optional(), title:z.string().optional(), email:z.union([z.string().email(),z.literal('')]).optional(), location:z.string().optional(), bio:z.string().optional(), careerGoals:z.string().optional() }).parse(req.body)
    const existing = await prisma.profile.findFirst()
    res.json(existing ? await prisma.profile.update({where:{id:existing.id},data}) : await prisma.profile.create({data}))
  } catch(error){next(error)}
})
app.post('/api/admin/profile/photo', authRequired, upload.single('photo'), async (req,res,next) => {
  try {
    if (!req.file) return res.status(400).json({ message:'Photo file is required' })
    const result = await uploadImage(req.file.buffer, 'portfolio/profile')
    const existing = await prisma.profile.findFirst()
    if (existing?.photoPublicId) await cloudinary.uploader.destroy(existing.photoPublicId).catch(()=>{})
    const profile = existing ? await prisma.profile.update({where:{id:existing.id},data:{photoUrl:result.secure_url,photoPublicId:result.public_id}}) : await prisma.profile.create({data:{photoUrl:result.secure_url,photoPublicId:result.public_id}})
    res.json(profile)
  } catch(error){next(error)}
})
app.delete('/api/admin/profile/photo', authRequired, async (req,res,next) => {
  try { const profile=await prisma.profile.findFirst(); if(profile?.photoPublicId)await cloudinary.uploader.destroy(profile.photoPublicId); res.json(await prisma.profile.update({where:{id:profile.id},data:{photoUrl:null,photoPublicId:null}})) } catch(error){next(error)}
})
app.post('/api/admin/profile/cv', authRequired, cvUpload.single('cv'), async (req,res,next) => {
  try {
    if (!req.file) return res.status(400).json({message:'PDF file is required'})
    const result = await new Promise((resolve,reject) => cloudinary.uploader.upload_stream({ folder:'portfolio/cv', resource_type:'raw' }, (err,data) => err ? reject(err) : resolve(data)).end(req.file.buffer))
    const profile = await prisma.profile.findFirst()
    if (profile?.cvPublicId) await cloudinary.uploader.destroy(profile.cvPublicId,{resource_type:'raw'}).catch(()=>{})
    res.json(profile ? await prisma.profile.update({where:{id:profile.id},data:{cvUrl:result.secure_url,cvPublicId:result.public_id}}) : await prisma.profile.create({data:{cvUrl:result.secure_url,cvPublicId:result.public_id}}))
  } catch(error){next(error)}
})
app.delete('/api/admin/profile/cv', authRequired, async (req,res,next) => {
  try {
    const profile=await prisma.profile.findFirst()
    if(profile?.cvPublicId) await cloudinary.uploader.destroy(profile.cvPublicId,{resource_type:'raw'}).catch(()=>{})
    res.json(profile ? await prisma.profile.update({where:{id:profile.id},data:{cvUrl:null,cvPublicId:null}}):{})
  } catch(error){next(error)}
})

app.get('/api/projects', async (req,res) => res.json(await prisma.project.findMany({where:{published:true},orderBy:[{featured:'desc'},{createdAt:'desc'}]})))
app.get('/api/projects/:id', async (req,res) => res.json(await prisma.project.findFirst({where:{id:req.params.id,published:true}})))
app.get('/api/admin/projects', authRequired, async (req,res) => res.json(await prisma.project.findMany({orderBy:{createdAt:'desc'}})))
app.post('/api/admin/projects', authRequired, upload.single('image'), async (req,res,next) => {
  try {
    let imageUrl=null,imagePublicId=null
    if(req.file){const result=await uploadImage(req.file.buffer,'portfolio/projects');imageUrl=result.secure_url;imagePublicId=result.public_id}
    const technologies = typeof req.body.technologies==='string' ? req.body.technologies.split(',').map(x=>x.trim()).filter(Boolean) : req.body.technologies || []
    const project=await prisma.project.create({data:{title:req.body.title,description:req.body.description,category:req.body.category||'Web App',technologies,liveUrl:req.body.liveUrl||null,githubUrl:req.body.githubUrl||null,status:req.body.status||'COMPLETED',featured:req.body.featured==='true'||req.body.featured===true,published:req.body.published==='true'||req.body.published===true,imageUrl,imagePublicId}})
    res.status(201).json(project)
  } catch(error){next(error)}
})
app.put('/api/admin/projects/:id', authRequired, upload.single('image'), async (req,res,next) => {
  try {
    const existing=await prisma.project.findUnique({where:{id:req.params.id}})
    if(!existing)return res.status(404).json({message:'Project not found'})
    let imageUrl=existing.imageUrl,imagePublicId=existing.imagePublicId
    if(req.file){if(imagePublicId)await cloudinary.uploader.destroy(imagePublicId).catch(()=>{});const result=await uploadImage(req.file.buffer,'portfolio/projects');imageUrl=result.secure_url;imagePublicId=result.public_id}
    const technologies=req.body.technologies ? (typeof req.body.technologies==='string'?req.body.technologies.split(',').map(x=>x.trim()).filter(Boolean):req.body.technologies):existing.technologies
    res.json(await prisma.project.update({where:{id:req.params.id},data:{title:req.body.title,description:req.body.description,category:req.body.category,liveUrl:req.body.liveUrl||null,githubUrl:req.body.githubUrl||null,status:req.body.status,featured:req.body.featured!==undefined?(req.body.featured==='true'||req.body.featured===true):existing.featured,published:req.body.published!==undefined?(req.body.published==='true'||req.body.published===true):existing.published,technologies,imageUrl,imagePublicId}}))
  } catch(error){next(error)}
})
app.delete('/api/admin/projects/:id',authRequired,async(req,res,next)=>{try{const p=await prisma.project.findUnique({where:{id:req.params.id}});if(!p)return res.status(404).json({message:'Project not found'});if(p.imagePublicId)await cloudinary.uploader.destroy(p.imagePublicId).catch(()=>{});await prisma.project.delete({where:{id:p.id}});res.status(204).send()}catch(error){next(error)}})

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
