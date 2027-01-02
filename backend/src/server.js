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
const cloudinary = require('cloudinary').v2
const { randomUUID } = require('crypto')

const app = express()
const prisma = new PrismaClient()
const cloudinaryCredentials = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
const cloudinaryCredentialCount = cloudinaryCredentials.filter(key => process.env[key]).length
if (cloudinaryCredentialCount && cloudinaryCredentialCount !== cloudinaryCredentials.length && !process.env.CLOUDINARY_URL) {
  throw new Error('Configure CLOUDINARY_URL or all three CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET values')
}
if (cloudinaryCredentialCount === cloudinaryCredentials.length && !process.env.CLOUDINARY_URL) {
  cloudinary.config({
    cloud_name:process.env.CLOUDINARY_CLOUD_NAME,
    api_key:process.env.CLOUDINARY_API_KEY,
    api_secret:process.env.CLOUDINARY_API_SECRET,
    secure:true,
  })
}
const cloudinaryEnabled = Boolean(process.env.CLOUDINARY_URL || cloudinaryCredentialCount === cloudinaryCredentials.length)
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (req,file,next) => /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype) ? next(null,true) : next(new Error('Only JPEG, PNG, WebP or GIF images are allowed')) })
const cvUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (req,file,next) => file.mimetype === 'application/pdf' ? next(null,true) : next(new Error('Only PDF files are allowed')) })

const uploadToCloudinary = (buffer, options) => new Promise((resolve,reject) => {
  cloudinary.uploader.upload_stream(options, (error,result) => error ? reject(error) : resolve(result)).end(buffer)
})
const deleteFromCloudinary = async (publicId, resourceType='image') => {
  if (!publicId || !cloudinaryEnabled) return
  const result = await cloudinary.uploader.destroy(publicId, { resource_type:resourceType })
  if (result.result !== 'ok' && result.result !== 'not found') throw new Error(`Cloudinary deletion failed: ${result.result}`)
}
const projectSlug = (value) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'project'
const projectInputSchema = z.object({
  title:z.string().trim().min(1).max(160),
  description:z.string().trim().min(1).max(1000),
  fullDescription:z.string().max(12000).optional(),
  slug:z.string().max(180).optional(),
  category:z.string().trim().min(1).max(100).optional(),
  technologies:z.string().optional(),
  liveUrl:z.string().url().or(z.literal('')).optional(),
  githubUrl:z.string().url().or(z.literal('')).optional(),
  completionDate:z.string().max(40).optional(),
  status:z.enum(['COMPLETED','IN_PROGRESS','PLANNED']).optional(),
  featured:z.union([z.boolean(),z.enum(['true','false'])]).optional(),
  published:z.union([z.boolean(),z.enum(['true','false'])]).optional(),
})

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
  id:profile.id,name:profile.name,title:profile.title,email:profile.email,phone:profile.phone,location:profile.location,bio:profile.bio,careerGoals:profile.careerGoals,experienceSummary:profile.experienceSummary,
  photoUrl:profile.photoUrl || (profile.photoBytes ? '/api/profile/photo' : null),
  cvUrl:(profile.cvUrl || profile.cvBytes) ? '/api/profile/cv' : null,
} : {}

const publicProject = (project) => ({
  ...project,
  imageUrl:project.imageUrl || (project.imageBytes ? `/api/projects/${project.id}/image` : null),
  images:project.images?.map(({id,url,altText,sortOrder})=>({id,url,altText,sortOrder})),
  imageBytes:undefined,imageMime:undefined,imagePublicId:undefined,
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
    res.cookie('portfolio_token', token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'lax', maxAge:8*60*60*1000 })
    res.status(201).json({ id:admin.id,email:admin.email,name:admin.name })
  } catch(error) { next(error) }
})

app.post('/api/auth/login', async (req,res,next) => {
  try {
    const { email, password } = z.object({ email:z.string().email(), password:z.string().min(8) }).parse(req.body)
    const admin = await prisma.adminUser.findUnique({ where:{ email:email.toLowerCase() } })
    if (!admin || !(await bcrypt.compare(password, admin.password))) return res.status(401).json({ message:'Invalid email or password' })
    const token = jwt.sign({ sub:admin.id, email:admin.email }, process.env.JWT_SECRET, { expiresIn:'8h' })
    res.cookie('portfolio_token', token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'lax', maxAge:8*60*60*1000 })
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
    res.cookie('portfolio_token', token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'lax', maxAge:8*60*60*1000 })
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
  if(profile?.cvUrl) {
    const response=await fetch(profile.cvUrl)
    if(!response.ok)return res.status(502).json({message:'Unable to retrieve CV from media storage'})
    res.set('Content-Type','application/pdf')
    res.set('Content-Disposition','attachment; filename="Joshua-Karbar-CV.pdf"')
    return res.send(Buffer.from(await response.arrayBuffer()))
  }
  if(!profile?.cvBytes)return res.status(404).json({message:'CV not found'})
  res.set('Content-Type','application/pdf')
  res.set('Content-Disposition','attachment; filename="Joshua-Karbar-CV.pdf"')
  res.send(profile.cvBytes)
})
app.put('/api/admin/profile', authRequired, async (req,res,next) => {
  try {
    const data = z.object({
      name:z.string().min(1).max(120).optional(),
      title:z.string().max(160).optional(),
      email:z.union([z.string().email(),z.literal('')]).optional(),
      phone:z.string().max(40).optional(),
      location:z.string().max(160).optional(),
      bio:z.string().max(3000).optional(),
      careerGoals:z.string().max(3000).optional(),
      experienceSummary:z.string().max(3000).optional(),
    }).parse(req.body)
    const existing = await prisma.profile.findFirst()
    const profile=existing ? await prisma.profile.update({where:{id:existing.id},data}) : await prisma.profile.create({data})
    res.json(publicProfile(profile))
  } catch(error){next(error)}
})
app.post('/api/admin/profile/photo', authRequired, upload.single('photo'), async (req,res,next) => {
  try {
    if (!req.file) return res.status(400).json({ message:'Photo file is required' })
    const existing = await prisma.profile.findFirst()
    let photoData
    if (cloudinaryEnabled) {
      const uploaded = await uploadToCloudinary(req.file.buffer, { folder:'portfolio/profile', resource_type:'image' })
      photoData = { photoUrl:uploaded.secure_url,photoPublicId:uploaded.public_id,photoBytes:null,photoMime:null }
    } else {
      photoData = { photoBytes:req.file.buffer,photoMime:req.file.mimetype,photoUrl:null,photoPublicId:null }
    }
    const profile = existing ? await prisma.profile.update({where:{id:existing.id},data:photoData}) : await prisma.profile.create({data:photoData})
    if (existing?.photoPublicId && existing.photoPublicId !== profile.photoPublicId) await deleteFromCloudinary(existing.photoPublicId)
    res.json(publicProfile(profile))
  } catch(error){next(error)}
})
app.delete('/api/admin/profile/photo', authRequired, async (req,res,next) => {
  try {
    const profile=await prisma.profile.findFirst()
    if(!profile)return res.status(404).json({message:'Profile not found'})
    const updated=await prisma.profile.update({where:{id:profile.id},data:{photoBytes:null,photoMime:null,photoUrl:null,photoPublicId:null}})
    await deleteFromCloudinary(profile.photoPublicId)
    res.json(publicProfile(updated))
  } catch(error){next(error)}
})
app.post('/api/admin/profile/cv', authRequired, cvUpload.single('cv'), async (req,res,next) => {
  try {
    if (!req.file) return res.status(400).json({message:'PDF file is required'})
    const profile = await prisma.profile.findFirst()
    let cvData
    if(cloudinaryEnabled) {
      const uploaded=await uploadToCloudinary(req.file.buffer,{folder:'portfolio/resumes',resource_type:'raw',format:'pdf'})
      cvData={cvUrl:uploaded.secure_url,cvPublicId:uploaded.public_id,cvBytes:null,cvMime:null}
    } else {
      cvData={cvUrl:null,cvPublicId:null,cvBytes:req.file.buffer,cvMime:req.file.mimetype}
    }
    const updated=profile ? await prisma.profile.update({where:{id:profile.id},data:cvData}) : await prisma.profile.create({data:cvData})
    if(profile?.cvPublicId && profile.cvPublicId !== updated.cvPublicId) await deleteFromCloudinary(profile.cvPublicId,'raw')
    res.json(publicProfile(updated))
  } catch(error){next(error)}
})
app.delete('/api/admin/profile/cv', authRequired, async (req,res,next) => {
  try {
    const profile=await prisma.profile.findFirst()
    if(!profile)return res.json({})
    const updated=await prisma.profile.update({where:{id:profile.id},data:{cvBytes:null,cvMime:null,cvUrl:null,cvPublicId:null}})
    await deleteFromCloudinary(profile.cvPublicId,'raw')
    res.json(publicProfile(updated))
  } catch(error){next(error)}
})

app.get('/api/resume', async(req,res) => {
  const resume=await prisma.resume.findFirst({where:{isActive:true},select:{id:true,title:true}})
  res.json(resume ? {...resume,downloadUrl:'/api/resume/download'} : null)
})
const sendActiveResume = async(req,res,attachment) => {
  const resume=await prisma.resume.findFirst({where:{isActive:true}})
  if(!resume)return res.status(404).json({message:'No active resume is available'})
  res.set('Content-Type','application/pdf')
  res.set('Content-Disposition',`${attachment?'attachment':'inline'}; filename="${resume.title.replace(/[^a-z0-9._-]/gi,'_')}.pdf"`)
  if(resume.fileBytes)return res.send(resume.fileBytes)
  if(!resume.url)return res.status(404).json({message:'Resume file is unavailable'})
  const response=await fetch(resume.url)
  if(!response.ok)return res.status(502).json({message:'Unable to retrieve resume from media storage'})
  return res.send(Buffer.from(await response.arrayBuffer()))
}
app.get('/api/resume/download', async(req,res) => sendActiveResume(req,res,true))
app.get('/api/resume/preview', async(req,res) => sendActiveResume(req,res,false))
app.get('/api/admin/resumes', authRequired, async(req,res) => {
  const resumes=await prisma.resume.findMany({
    orderBy:{createdAt:'desc'},
    select:{id:true,title:true,isActive:true,createdAt:true,url:true},
  })
  res.json(resumes)
})
app.post('/api/admin/resumes', authRequired, cvUpload.single('cv'), async(req,res,next) => {
  try {
    if(!req.file)return res.status(400).json({message:'PDF file is required'})
    const title=z.string().trim().min(1).max(100).parse(req.body.title||'Resume')
    let url=null
    let publicId=null
    let fileBytes=req.file.buffer
    if(cloudinaryEnabled) {
      const uploaded=await uploadToCloudinary(req.file.buffer,{folder:'portfolio/resumes',resource_type:'raw',format:'pdf'})
      url=uploaded.secure_url;publicId=uploaded.public_id;fileBytes=null
    }
    const resume=await prisma.$transaction(async tx=>{
      await tx.resume.updateMany({data:{isActive:false}})
      return tx.resume.create({data:{title,url,publicId,fileBytes,fileMime:req.file.mimetype,isActive:true}})
    })
    res.status(201).json({id:resume.id,title:resume.title,isActive:resume.isActive,createdAt:resume.createdAt})
  } catch(error){next(error)}
})
app.put('/api/admin/resumes/:id/active', authRequired, async(req,res,next) => {
  try {
    const resume=await prisma.resume.findUnique({where:{id:req.params.id}})
    if(!resume)return res.status(404).json({message:'Resume not found'})
    await prisma.$transaction([
      prisma.resume.updateMany({data:{isActive:false}}),
      prisma.resume.update({where:{id:resume.id},data:{isActive:true}}),
    ])
    res.json({id:resume.id,title:resume.title,isActive:true})
  } catch(error){next(error)}
})
app.delete('/api/admin/resumes/:id', authRequired, async(req,res,next) => {
  try {
    const resume=await prisma.resume.findUnique({where:{id:req.params.id}})
    if(!resume)return res.status(404).json({message:'Resume not found'})
    await prisma.resume.delete({where:{id:resume.id}})
    await deleteFromCloudinary(resume.publicId,'raw')
    res.status(204).send()
  } catch(error){next(error)}
})

app.get('/api/admin/media', authRequired, async(req,res) => {
  const assets=await prisma.mediaAsset.findMany({
    orderBy:{createdAt:'desc'},
    select:{id:true,url:true,publicId:true,fileName:true,mimeType:true,size:true,createdAt:true},
  })
  res.json(assets)
})
app.post('/api/admin/media', authRequired, upload.single('file'), async(req,res,next) => {
  try {
    if(!req.file)return res.status(400).json({message:'Image file is required'})
    const id=randomUUID()
    let url=`/api/media/${id}`
    let publicId=null
    let fileBytes=req.file.buffer
    if(cloudinaryEnabled) {
      const uploaded=await uploadToCloudinary(req.file.buffer,{folder:'portfolio/media',resource_type:'image'})
      url=uploaded.secure_url
      publicId=uploaded.public_id
      fileBytes=null
    }
    const fileName=req.file.originalname.replace(/[^\w.-]+/g,'_').slice(0,200) || 'portfolio-image'
    const asset=await prisma.mediaAsset.create({
      data:{id,url,publicId,fileName,mimeType:req.file.mimetype,size:req.file.size,fileBytes},
      select:{id:true,url:true,publicId:true,fileName:true,mimeType:true,size:true,createdAt:true},
    })
    res.status(201).json(asset)
  } catch(error){next(error)}
})
app.get('/api/media/:id', async(req,res) => {
  const asset=await prisma.mediaAsset.findUnique({where:{id:req.params.id}})
  if(!asset)return res.status(404).json({message:'Media asset not found'})
  if(asset.fileBytes) {
    res.set('Content-Type',asset.mimeType)
    res.set('Cache-Control','public,max-age=300')
    return res.send(asset.fileBytes)
  }
  if(asset.url)return res.redirect(asset.url)
  res.status(404).json({message:'Media file is unavailable'})
})
app.delete('/api/admin/media/:id', authRequired, async(req,res,next) => {
  try {
    const asset=await prisma.mediaAsset.findUnique({where:{id:req.params.id}})
    if(!asset)return res.status(404).json({message:'Media asset not found'})
    const [galleryUsage,projectUsage,serviceUsage,certificateUsage,profileUsage,settingUsage]=await Promise.all([
      prisma.projectImage.count({where:{url:asset.url}}),
      prisma.project.count({where:{imageUrl:asset.url}}),
      prisma.service.count({where:{imageUrl:asset.url}}),
      prisma.education.count({where:{certificateUrl:asset.url}}),
      prisma.profile.count({where:{OR:[{photoUrl:asset.url},{cvUrl:asset.url}]}}),
      prisma.siteSetting.count({where:{value:asset.url}}),
    ])
    if(galleryUsage+projectUsage+serviceUsage+certificateUsage+profileUsage+settingUsage>0) {
      return res.status(409).json({message:'This media file is in use. Remove its references before deleting it.'})
    }
    await prisma.mediaAsset.delete({where:{id:asset.id}})
    await deleteFromCloudinary(asset.publicId)
    res.status(204).send()
  } catch(error){next(error)}
})

app.get('/api/projects', async (req,res) => {
  const projects=await prisma.project.findMany({where:{published:true},orderBy:[{featured:'desc'},{createdAt:'desc'}],include:{images:{orderBy:{sortOrder:'asc'}}}})
  res.json(projects.map(publicProject))
})
app.get('/api/projects/:id', async (req,res) => {
  const project=await prisma.project.findFirst({where:{OR:[{id:req.params.id},{slug:req.params.id}],published:true},include:{images:{orderBy:{sortOrder:'asc'}}}})
  res.json(project ? publicProject(project) : null)
})
app.get('/api/projects/:id/image', async (req,res) => {
  const project=await prisma.project.findUnique({where:{id:req.params.id}})
  if(project?.imageUrl)return res.redirect(project.imageUrl)
  if(!project?.imageBytes)return res.status(404).json({message:'Project image not found'})
  res.set('Content-Type',project.imageMime||'application/octet-stream')
  res.set('Cache-Control','public,max-age=300')
  res.send(project.imageBytes)
})
app.post('/api/admin/projects/:id/images', authRequired, upload.array('images',8), async(req,res,next) => {
  try {
    const project=await prisma.project.findUnique({where:{id:req.params.id}})
    if(!project)return res.status(404).json({message:'Project not found'})
    if(!req.files?.length)return res.status(400).json({message:'Select at least one project image'})
    const existingCount=await prisma.projectImage.count({where:{projectId:project.id}})
    const images=[]
    for(const [index,file] of req.files.entries()) {
      let url
      let publicId=null
      if(cloudinaryEnabled) {
        const uploaded=await uploadToCloudinary(file.buffer,{folder:`portfolio/projects/${project.id}`,resource_type:'image'})
        url=uploaded.secure_url
        publicId=uploaded.public_id
      } else {
        const id=randomUUID()
        const fileName=file.originalname.replace(/[^\w.-]+/g,'_').slice(0,200)||'project-image'
        const asset=await prisma.mediaAsset.create({data:{
          id,url:`/api/media/${id}`,fileName,mimeType:file.mimetype,size:file.size,fileBytes:file.buffer,
        }})
        url=asset.url
      }
      images.push(await prisma.projectImage.create({data:{
        projectId:project.id,url,publicId,altText:`${project.title} image`,sortOrder:existingCount+index,
      }}))
    }
    res.status(201).json(images.map(({id,url,altText,sortOrder})=>({id,url,altText,sortOrder})))
  } catch(error){next(error)}
})
app.delete('/api/admin/projects/:projectId/images/:imageId', authRequired, async(req,res,next) => {
  try {
    const image=await prisma.projectImage.findFirst({where:{id:req.params.imageId,projectId:req.params.projectId}})
    if(!image)return res.status(404).json({message:'Project image not found'})
    await prisma.projectImage.delete({where:{id:image.id}})
    await deleteFromCloudinary(image.publicId)
    if(image.url.startsWith('/api/media/')) {
      const mediaId=image.url.split('/').pop()
      await prisma.mediaAsset.deleteMany({where:{id:mediaId}})
    }
    res.status(204).send()
  } catch(error){next(error)}
})
app.get('/api/admin/projects', authRequired, async (req,res) => {
  const where={}
  if(typeof req.query.search==='string' && req.query.search.trim()) {
    where.OR=[
      {title:{contains:req.query.search.trim(),mode:'insensitive'}},
      {description:{contains:req.query.search.trim(),mode:'insensitive'}},
      {category:{contains:req.query.search.trim(),mode:'insensitive'}},
    ]
  }
  if(['COMPLETED','IN_PROGRESS','PLANNED'].includes(req.query.status))where.status=req.query.status
  if(req.query.published==='true')where.published=true
  if(req.query.published==='false')where.published=false
  const projects=await prisma.project.findMany({where,orderBy:{updatedAt:'desc'},include:{images:{orderBy:{sortOrder:'asc'}}}})
  res.json(projects.map(publicProject))
})
app.post('/api/admin/projects', authRequired, upload.single('image'), async (req,res,next) => {
  try {
    const input=projectInputSchema.parse(req.body)
    const technologies=(input.technologies||'').split(',').map(value=>value.trim()).filter(Boolean)
    const slugBase=projectSlug(input.slug || input.title)
    let slug=slugBase
    let suffix=2
    while(await prisma.project.findUnique({where:{slug}}))slug=`${slugBase}-${suffix++}`
    let imageData={}
    if(req.file) {
      if(cloudinaryEnabled) {
        const uploaded=await uploadToCloudinary(req.file.buffer,{folder:'portfolio/projects',resource_type:'image'})
        imageData={imageUrl:uploaded.secure_url,imagePublicId:uploaded.public_id,imageBytes:null,imageMime:null}
      } else {
        imageData={imageUrl:null,imagePublicId:null,imageBytes:req.file.buffer,imageMime:req.file.mimetype}
      }
    }
    const project=await prisma.project.create({data:{
      title:input.title,slug,description:input.description,fullDescription:input.fullDescription||null,
      category:input.category||'Web App',technologies,liveUrl:input.liveUrl||null,githubUrl:input.githubUrl||null,
      completionDate:input.completionDate||null,status:input.status||'COMPLETED',
      featured:input.featured===true||input.featured==='true',published:input.published===true||input.published==='true',
      ...imageData,
    }})
    res.status(201).json(publicProject(project))
  } catch(error){next(error)}
})
app.put('/api/admin/projects/:id', authRequired, upload.single('image'), async (req,res,next) => {
  try {
    const existing=await prisma.project.findUnique({where:{id:req.params.id}})
    if(!existing)return res.status(404).json({message:'Project not found'})
    const input=projectInputSchema.parse(req.body)
    const slugBase=projectSlug(input.slug || input.title)
    let slug=slugBase
    let suffix=2
    while(true) {
      const conflict=await prisma.project.findUnique({where:{slug}})
      if(!conflict || conflict.id===existing.id)break
      slug=`${slugBase}-${suffix++}`
    }
    let imageData={}
    if(req.file) {
      if(cloudinaryEnabled) {
        const uploaded=await uploadToCloudinary(req.file.buffer,{folder:'portfolio/projects',resource_type:'image'})
        imageData={imageUrl:uploaded.secure_url,imagePublicId:uploaded.public_id,imageBytes:null,imageMime:null}
      } else {
        imageData={imageUrl:null,imagePublicId:null,imageBytes:req.file.buffer,imageMime:req.file.mimetype}
      }
    }
    const project=await prisma.project.update({where:{id:req.params.id},data:{
      title:input.title,slug,description:input.description,fullDescription:input.fullDescription||null,
      category:input.category||'Web App',liveUrl:input.liveUrl||null,githubUrl:input.githubUrl||null,
      completionDate:input.completionDate||null,status:input.status||existing.status,
      featured:input.featured===undefined?existing.featured:input.featured===true||input.featured==='true',
      published:input.published===undefined?existing.published:input.published===true||input.published==='true',
      technologies:input.technologies===undefined?existing.technologies:input.technologies.split(',').map(value=>value.trim()).filter(Boolean),
      ...imageData,
    }})
    if(req.file && existing.imagePublicId && existing.imagePublicId!==project.imagePublicId)await deleteFromCloudinary(existing.imagePublicId)
    res.json(publicProject(project))
  } catch(error){next(error)}
})
app.delete('/api/admin/projects/:id',authRequired,async(req,res,next)=>{
  try {
    const project=await prisma.project.findUnique({where:{id:req.params.id},include:{images:true}})
    if(!project)return res.status(404).json({message:'Project not found'})
    await prisma.project.delete({where:{id:req.params.id}})
    await deleteFromCloudinary(project.imagePublicId)
    for(const image of project.images) {
      await deleteFromCloudinary(image.publicId)
      if(image.url.startsWith('/api/media/'))await prisma.mediaAsset.deleteMany({where:{id:image.url.split('/').pop()}})
    }
    res.status(204).send()
  } catch(error){next(error)}
})

const crudRoutes = [
  ['skills','skill'],['education','education'],['experience','experience'],['services','service'],['socials','socialLink']
]
const resourceSchemas = {
  skills:z.object({
    name:z.string().trim().min(1).max(100),
    category:z.string().trim().max(80).default('Technical'),
    icon:z.string().max(100).optional(),
    proficiency:z.coerce.number().int().min(0).max(100).default(80),
    displayOrder:z.coerce.number().int().default(0),
    visible:z.boolean().default(true),
  }),
  education:z.object({
    institution:z.string().trim().min(1).max(180),
    qualification:z.string().trim().min(1).max(180),
    fieldOfStudy:z.string().max(180).optional(),
    startDate:z.string().min(1).max(40),
    endDate:z.string().max(40).optional(),
    description:z.string().max(4000).optional(),
    certificateUrl:z.string().url().or(z.literal('')).optional(),
    isCurrent:z.boolean().default(false),
    visible:z.boolean().default(true),
    displayOrder:z.coerce.number().int().default(0),
  }),
  experience:z.object({
    company:z.string().trim().min(1).max(180),
    jobTitle:z.string().trim().min(1).max(180),
    employmentType:z.string().max(80).optional(),
    location:z.string().max(160).optional(),
    startDate:z.string().min(1).max(40),
    endDate:z.string().max(40).optional(),
    description:z.string().max(4000).optional(),
    responsibilities:z.string().max(4000).optional(),
    isCurrent:z.boolean().default(false),
    visible:z.boolean().default(true),
    displayOrder:z.coerce.number().int().default(0),
  }),
  services:z.object({
    title:z.string().trim().min(1).max(140),
    description:z.string().trim().min(1).max(2000),
    icon:z.string().max(100).optional(),
    imageUrl:z.string().url().or(z.literal('')).optional(),
    published:z.boolean().default(true),
    displayOrder:z.coerce.number().int().default(0),
  }),
  socials:z.object({
    platform:z.string().trim().min(1).max(80),
    url:z.string().url(),
    displayOrder:z.coerce.number().int().default(0),
  }),
}
crudRoutes.forEach(([publicName,model])=>{
  app.get(`/api/${publicName}`, async(req,res)=>{
    const where=publicName==='skills'?{visible:true}:publicName==='services'?{published:true}:['education','experience'].includes(publicName)?{visible:true}:{}
    res.json(await prisma[model].findMany({where,orderBy:{displayOrder:'asc'}}))
  })
  app.get(`/api/admin/${publicName}`, authRequired, async(req,res)=>res.json(await prisma[model].findMany({orderBy:{displayOrder:'asc'}})))
  app.post(`/api/admin/${publicName}`, authRequired, async(req,res,next)=>{
    try { res.status(201).json(await prisma[model].create({data:resourceSchemas[publicName].parse(req.body)})) }
    catch(e){next(e)}
  })
  app.put(`/api/admin/${publicName}/:id`, authRequired, async(req,res,next)=>{
    try { res.json(await prisma[model].update({where:{id:req.params.id},data:resourceSchemas[publicName].partial().parse(req.body)})) }
    catch(e){next(e)}
  })
  app.delete(`/api/admin/${publicName}/:id`, authRequired, async(req,res,next)=>{try{await prisma[model].delete({where:{id:req.params.id}});res.status(204).send()}catch(e){next(e)}})
})

const siteSettingKeys = new Set([
  'siteName','logoUrl','faviconUrl','siteDescription','seoTitle','seoDescription','contactEmail',
  'phone','footerText','copyright','theme','section.home','section.about','section.skills',
  'section.projects','section.experience','section.education','section.services','section.contact','section.socials',
])
app.get('/api/settings', async(req,res) => {
  const rows=await prisma.siteSetting.findMany()
  res.json(Object.fromEntries(rows.map(row=>[row.key,row.value])))
})
app.put('/api/admin/settings', authRequired, async(req,res,next) => {
  try {
    const { settings }=z.object({
      settings:z.record(z.string(),z.union([z.string().max(4000),z.boolean()])),
    }).parse(req.body)
    const invalidKeys=Object.keys(settings).filter(key=>!siteSettingKeys.has(key))
    if(invalidKeys.length)return res.status(400).json({message:`Unsupported setting: ${invalidKeys[0]}`})
    await prisma.$transaction(Object.entries(settings).map(([key,value])=>prisma.siteSetting.upsert({
      where:{key},
      update:{value:String(value)},
      create:{key,value:String(value)},
    })))
    res.json(Object.fromEntries(Object.entries(settings).map(([key,value])=>[key,String(value)])))
  } catch(error){next(error)}
})

app.post('/api/contact', rateLimit({windowMs:60*60*1000,limit:5}), async(req,res,next)=>{
  try {
    const data=z.object({fullName:z.string().trim().min(2).max(100),email:z.string().trim().email(),subject:z.string().trim().min(2).max(150),message:z.string().trim().min(10).max(3000)}).parse(req.body)
    res.status(201).json(await prisma.contactMessage.create({data}))
  } catch(error){next(error)}
})
app.get('/api/admin/messages',authRequired,async(req,res)=>{
  const where={}
  if(req.query.read==='true')where.isRead=true
  if(req.query.read==='false')where.isRead=false
  if(typeof req.query.search==='string' && req.query.search.trim()) {
    const search=req.query.search.trim()
    where.OR=[
      {fullName:{contains:search,mode:'insensitive'}},
      {email:{contains:search,mode:'insensitive'}},
      {subject:{contains:search,mode:'insensitive'}},
      {message:{contains:search,mode:'insensitive'}},
    ]
  }
  res.json(await prisma.contactMessage.findMany({where,orderBy:{createdAt:'desc'}}))
})
app.patch('/api/admin/messages/:id/read',authRequired,async(req,res,next)=>{try{res.json(await prisma.contactMessage.update({where:{id:req.params.id},data:{isRead:true}}))}catch(e){next(e)}})
app.patch('/api/admin/messages/:id/unread',authRequired,async(req,res,next)=>{try{res.json(await prisma.contactMessage.update({where:{id:req.params.id},data:{isRead:false}}))}catch(e){next(e)}})
app.delete('/api/admin/messages/:id',authRequired,async(req,res,next)=>{try{await prisma.contactMessage.delete({where:{id:req.params.id}});res.status(204).send()}catch(e){next(e)}})
app.get('/api/admin/stats',authRequired,async(req,res)=>{
  const [projects,publishedProjects,draftProjects,skills,messages,unreadMessages]=await Promise.all([
    prisma.project.count(),prisma.project.count({where:{published:true}}),prisma.project.count({where:{published:false}}),
    prisma.skill.count({where:{visible:true}}),prisma.contactMessage.count(),prisma.contactMessage.count({where:{isRead:false}}),
  ])
  res.json({projects,publishedProjects,draftProjects,skills,messages,unreadMessages})
})

app.use((error,req,res,next)=>{
  console.error(error)
  if(error instanceof z.ZodError)return res.status(400).json({message:'Invalid input',issues:error.issues})
  if(error.code==='P2002')return res.status(409).json({message:'A record with that value already exists'})
  if(error.code==='P2025')return res.status(404).json({message:'Record not found'})
  res.status(error.status||500).json({message:error.message||'Internal server error'})
})

const port=process.env.PORT||5000
app.listen(port,()=>console.log(`Portfolio API listening on port ${port}`))
