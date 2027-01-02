import { useCallback, useEffect, useMemo, useState } from 'react'
import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Download, Mail, Moon, Sun, Menu, X, ExternalLink, Code2, MapPin, Send, Eye, EyeOff } from 'lucide-react'
import axios from 'axios'
import './App.css'

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim()
const currentYear = new Date().getFullYear()
const isLocalHost = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
const apiBaseUrl = isLocalHost
  ? configuredApiUrl && !configuredApiUrl.includes('localhost')
    ? configuredApiUrl.replace(/\/+$/, '')
    : 'http://localhost:5000'
  : ''
const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 60000,
})
const apiAssetUrl = (url) => url?.startsWith('/api') ? `${api.defaults.baseURL}${url}` : url
const slugify = (value) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'project'

const fallbackProfile = {
  name: 'Joshua Karbar',
  title: 'Web Developer & Digital Creator',
  bio: 'I build modern, responsive and innovative web solutions. Turning ideas into powerful digital experiences.',
  location: 'Available for remote work',
}

function ImagePlaceholder({ className = '' }) {
  return <div className={`placeholder ${className}`}><Code2 size={58} /><span>Upload Profile Photo</span></div>
}

function Nav({ profile, theme, setTheme, settings }) {
  const [open, setOpen] = useState(false)
  const links = [
    ['Home','home'],['About','about'],['Skills','skills'],['Projects','projects'],
    ['Experience','experience'],['Education','education'],['Services','services'],
    ['Socials','socials'],['Contact','contact'],
  ].filter(([,key])=>settings[`section.${key}`]!=='false')
  return (
    <header className="nav">
      <Link to="/" className="brand"><span>{settings.logoUrl?<img src={apiAssetUrl(settings.logoUrl)} alt=""/>:'JK'}</span><b>{settings.siteName || profile.name || 'Joshua Karbar'}</b></Link>
      <nav className={open ? 'navlinks open' : 'navlinks'}>
        {links.map(([item,key]) => <a key={key} href={`#${key}`} onClick={() => setOpen(false)}>{item}</a>)}
        <a className="cv-button" href={profile.cvUrl || '#contact'} download={Boolean(profile.cvUrl)}><Download size={16}/>CV</a>
        <Link className="cv-button" to="/admin" onClick={() => setOpen(false)}>Login</Link>
      </nav>
      <button className="icon-button theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
        {theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}
      </button>
      <button className="icon-button menu" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X/> : <Menu/>}</button>
    </header>
  )
}

function Portfolio() {
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark')
  const [profile, setProfile] = useState(fallbackProfile)
  const [skills, setSkills] = useState([])
  const [projects, setProjects] = useState([])
  const [experience, setExperience] = useState([])
  const [education, setEducation] = useState([])
  const [services, setServices] = useState([])
  const [socials, setSocials] = useState([])
  const [settings, setSettings] = useState({})
  const [resumeUrl,setResumeUrl]=useState(null)
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [sent, setSent] = useState(false)
  const [selectedProject,setSelectedProject]=useState(null)

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(()=>{
    api.get('/api/settings').then(response=>{
      setSettings(response.data||{})
      if(response.data?.theme==='light'||response.data?.theme==='dark')setTheme(response.data.theme)
      if(response.data?.seoTitle||response.data?.siteName)document.title=response.data.seoTitle||response.data.siteName
      const description=response.data?.seoDescription||response.data?.siteDescription
      if(description) {
        let meta=document.querySelector('meta[name="description"]')
        if(!meta){meta=document.createElement('meta');meta.name='description';document.head.appendChild(meta)}
        meta.content=description
      }
      if(response.data?.faviconUrl) {
        let icon=document.querySelector('link[rel~="icon"]')
        if(!icon){icon=document.createElement('link');icon.rel='icon';document.head.appendChild(icon)}
        icon.href=apiAssetUrl(response.data.faviconUrl)
      }
    }).catch(error=>console.error('Unable to load public site settings',error))
  },[])

  useEffect(() => {
    Promise.all([
      api.get('/api/profile').catch(() => ({data:{}})),
      api.get('/api/skills').catch(() => ({data:[]})),
      api.get('/api/projects').catch(() => ({data:[]})),
      api.get('/api/experience').catch(() => ({data:[]})),
      api.get('/api/education').catch(() => ({data:[]})),
      api.get('/api/services').catch(() => ({data:[]})),
      api.get('/api/socials').catch(() => ({data:[]})),
      api.get('/api/resume').catch(() => ({data:null})),
    ]).then(([p,s,pr,e,ed,se,so,r]) => {
      setProfile({...fallbackProfile, ...p.data, photoUrl:apiAssetUrl(p.data?.photoUrl), cvUrl:apiAssetUrl(p.data?.cvUrl)})
      setSkills(s.data || [])
      setProjects((pr.data || []).map(project => ({...project,imageUrl:apiAssetUrl(project.imageUrl)})))
      setExperience(e.data || [])
      setEducation(ed.data || [])
      setServices(se.data || [])
      setSocials(so.data || [])
      setResumeUrl(r.data?.downloadUrl?apiAssetUrl(r.data.downloadUrl):null)
    })
  }, [])

  const categories = ['All', ...new Set(projects.map(p => p.category).filter(Boolean))]
  const visibleProjects = useMemo(() => projects.filter(p =>
    (filter === 'All' || p.category === filter) &&
    `${p.title} ${p.description} ${p.technologies?.join(' ')}`.toLowerCase().includes(search.toLowerCase())
  ), [projects, filter, search])

  const submitContact = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      await api.post('/api/contact', Object.fromEntries(form))
      setSent(true)
      event.currentTarget.reset()
    } catch (error) {
      alert(error.response?.data?.message || 'Unable to send message')
    }
  }
  const sectionEnabled=(key)=>settings[`section.${key}`]!=='false'

  return (
    <div className="site">
      <Nav profile={{...profile,cvUrl:resumeUrl||profile.cvUrl}} theme={theme} setTheme={setTheme} settings={settings}/>
      <main>
        {sectionEnabled('home')&&<section id="home" className="hero-section">
          <div className="hero-copy">
            <p className="eyebrow">WELCOME TO MY PORTFOLIO</p>
            <h1>Hi, I'm <span>{profile.name || settings.siteName || 'Joshua Karbar'}</span></h1>
            <h2>{profile.title || fallbackProfile.title}</h2>
            <p className="intro">{profile.bio || fallbackProfile.bio}</p>
            <div className="actions">
              <a className="primary" href="#projects">View My Projects <ArrowRight size={18}/></a>
              <a className="secondary" href="#contact">Contact Me</a>
            </div>
            <div className="social-row">
              {socials.map(s => <a key={s.id} href={s.url} target="_blank" rel="noreferrer" aria-label={s.platform}>
                <ExternalLink size={18}/>
              </a>)}
            </div>
          </div>
          <div className="hero-photo">
            {profile.photoUrl ? <img src={profile.photoUrl} alt={profile.name}/> : <ImagePlaceholder />}
            <div className="orbit"/><div className="status"><span/>Available for work</div>
          </div>
        </section>}

        {sectionEnabled('about')&&<section id="about" className="section">
          <div className="section-heading"><p>01 / ABOUT</p><h2>Building ideas into <span>digital reality.</span></h2></div>
          <div className="about-grid">
            <div className="about-photo">{profile.photoUrl ? <img src={profile.photoUrl} alt={profile.name}/> : <ImagePlaceholder/>}</div>
            <div className="about-copy">
              <h3>Professional, creative, detail-driven.</h3>
              <p>{profile.bio || fallbackProfile.bio}</p>
              <p>{profile.careerGoals || 'Focused on creating exceptional digital products and growing as a full-stack developer.'}</p>
              <a className="primary" href={resumeUrl||profile.cvUrl||'#contact'} download={Boolean(resumeUrl||profile.cvUrl)}><Download size={18}/> Download CV</a>
            </div>
          </div>
        </section>}

        {sectionEnabled('skills')&&<section id="skills" className="section">
          <div className="section-heading"><p>02 / SKILLS</p><h2>Technical <span>expertise.</span></h2></div>
          {skills.length ? <div className="cards skills-grid">{skills.map(s => <article className="card skill" key={s.id}>
            <div><b>{s.name}</b><span>{s.category}</span></div><strong>{s.proficiency}%</strong>
            <div className="bar"><i style={{width:`${s.proficiency}%`}}/></div>
          </article>)}</div> : <Empty text="Skills will appear here soon."/>}
        </section>}

        {sectionEnabled('projects')&&<section id="projects" className="section">
          <div className="section-heading"><p>03 / PROJECTS</p><h2>Selected <span>work.</span></h2></div>
          <div className="filters">
            {categories.map(c => <button className={filter === c ? 'active' : ''} onClick={() => setFilter(c)} key={c}>{c}</button>)}
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search projects..." />
          </div>
          {visibleProjects.length ? <div className="cards project-grid">{visibleProjects.map(p => <article className="project card" key={p.id}>
            <div className="project-image">{p.imageUrl ? <img src={p.imageUrl} alt={p.title}/> : <Code2 size={42}/>}</div>
            <div className="project-body"><span className="tag">{p.category}</span><h3>{p.title}</h3><p>{p.description}</p>
              <div className="tech">{p.technologies?.map(t => <span key={t}>{t}</span>)}</div>
              <div className="project-actions">
                <button type="button" onClick={()=>setSelectedProject(p)}>Project details <ArrowRight size={15}/></button>
                {p.liveUrl && <a href={p.liveUrl} target="_blank" rel="noreferrer">View Live <ExternalLink size={15}/></a>}
                {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noreferrer"><Code2 size={15}/> Source Code</a>}
              </div>
            </div>
          </article>)}</div> : <Empty text="No projects match this view."/>}
        </section>}

        {selectedProject&&<div className="preview-overlay" role="presentation" onClick={()=>setSelectedProject(null)}><section className="preview-dialog project-detail-dialog" role="dialog" aria-modal="true" aria-label={`${selectedProject.title} project details`} onClick={event=>event.stopPropagation()}>
          <button type="button" onClick={()=>setSelectedProject(null)}>Close details</button>
          {selectedProject.imageUrl&&<img src={selectedProject.imageUrl} alt={selectedProject.title}/>}
          <span>{selectedProject.category} · {selectedProject.status?.replace('_',' ')}</span><h2>{selectedProject.title}</h2>
          <p>{selectedProject.fullDescription||selectedProject.description}</p>
          {selectedProject.images?.length>0&&<div className="project-detail-gallery">{selectedProject.images.map(image=><img key={image.id} src={apiAssetUrl(image.url)} alt={image.altText||selectedProject.title}/>)}</div>}
          <div className="tech">{selectedProject.technologies?.map(tag=><span key={tag}>{tag}</span>)}</div>
          <div className="project-actions">{selectedProject.liveUrl&&<a href={selectedProject.liveUrl} target="_blank" rel="noreferrer">Live website <ExternalLink size={15}/></a>}{selectedProject.githubUrl&&<a href={selectedProject.githubUrl} target="_blank" rel="noreferrer">Source code <Code2 size={15}/></a>}</div>
        </section></div>}

        {(sectionEnabled('experience')||sectionEnabled('education'))&&<section id="experience" className="section">
          <div className="section-heading"><p>04 / JOURNEY</p><h2>Experience & <span>education.</span></h2></div>
          <div className="timeline-grid">
            {sectionEnabled('experience')&&<div><h3>Experience</h3>{experience.map(x => <article className="timeline" key={x.id}><span/><div><b>{x.jobTitle}</b><small>{x.company} · {x.startDate}–{x.isCurrent?'Present':x.endDate||'Present'}</small><p>{x.description||x.responsibilities}</p></div></article>)}</div>}
            {sectionEnabled('education')&&<div id="education"><h3>Education</h3>{education.map(x => <article className="timeline" key={x.id}><span/><div><b>{x.qualification}</b><small>{x.institution} · {x.startDate}–{x.isCurrent?'Present':x.endDate}</small><p>{x.fieldOfStudy} {x.description}</p></div></article>)}</div>}
          </div>
        </section>}

        {sectionEnabled('services')&&<section id="services" className="section">
          <div className="section-heading"><p>05 / SERVICES</p><h2>How I can <span>help.</span></h2></div>
          <div className="cards services-grid">{services.length ? services.map(s => <article className="card service" key={s.id}>{s.imageUrl&&<img src={apiAssetUrl(s.imageUrl)} alt=""/>}<Code2/><h3>{s.title}</h3><p>{s.description}</p></article>) : <Empty text="Services will appear here when published."/>}</div>
        </section>}

        {sectionEnabled('contact')&&<section id="contact" className="section contact-section">
          <div className="section-heading"><p>06 / CONTACT</p><h2>Let's build something <span>great.</span></h2></div>
          <div className="contact-grid">
            <div><h3>Have a project in mind?</h3><p>Send me a message and I'll get back to you as soon as possible.</p><p><Mail size={17}/> {settings.contactEmail || profile.email || 'hello@joshuakarbar.com'}</p><p><MapPin size={17}/> {profile.location || 'Remote worldwide'}</p>{(settings.phone||profile.phone)&&<p>{settings.phone||profile.phone}</p>}</div>
            <form onSubmit={submitContact}>
              {sent && <div className="success">Message sent successfully.</div>}
              <div className="form-row"><input name="fullName" required minLength="2" placeholder="Full name"/><input name="email" type="email" required placeholder="Email address"/></div>
              <input name="subject" required placeholder="Subject"/>
              <textarea name="message" required minLength="10" rows="5" placeholder="Tell me about your project"/>
              <button className="primary" type="submit">Send Message <Send size={17}/></button>
            </form>
          </div>
        </section>}
      </main>
      {sectionEnabled('socials')&&<div id="socials" className="public-socials">{socials.map(s=><a key={s.id} href={s.url} target="_blank" rel="noreferrer">{s.platform}</a>)}</div>}
      <footer><Link to="/" className="brand"><span>{settings.logoUrl?<img src={apiAssetUrl(settings.logoUrl)} alt=""/>:'JK'}</span><b>{settings.siteName||profile.name||'Joshua Karbar'}</b></Link><p>{settings.footerText||`© ${currentYear} ${settings.copyright||'Joshua Karbar'}. All rights reserved.`}</p><a href="#home">Back to top ↑</a></footer>
    </div>
  )
}

function Empty({text}) { return <div className="empty">{text}</div> }

function Admin() {
  const [user, setUser] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('overview')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [setupRequired,setSetupRequired]=useState(false)
  const [setupLoaded,setSetupLoaded]=useState(false)
  const [showSetup,setShowSetup]=useState(false)
  const [setupEmail,setSetupEmail]=useState('')
  const [setupPassword,setSetupPassword]=useState('')
  const [error, setError] = useState('')
  const [setupError,setSetupError]=useState('')
  const navigate = useNavigate()
  const adminSections = [
    ['Overview','overview'],['Profile','profile'],['Projects','projects'],
    ['Skills','skills'],['Education','education'],['Experience','experience'],
    ['Services','services'],['Socials','socials'],['Messages','messages'],
    ['Media','media'],['Resume','resume'],['Website settings','settings'],
    ['Security','security'],
  ]
  const selectSection = (section) => {
    setActiveSection(section)
    setSidebarOpen(false)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    api.get('/api/auth/me').then(r => setUser(r.data)).catch(() => {})
    api.get('/api/auth/setup-status')
      .then(r => setSetupRequired(r.data.setupRequired))
      .catch(err => setSetupError(err.code === 'ERR_NETWORK'
        ? `Cannot reach the API at ${api.defaults.baseURL}. Check the Render deployment and FRONTEND_URL CORS setting.`
        : err.response?.data?.message || 'Unable to check administrator setup'))
      .finally(() => setSetupLoaded(true))
  }, [])

  const login = async (e) => {
    e.preventDefault(); setError(''); setSetupError('')
    let loginError
    try { await api.post('/api/auth/login',{email,password}); const r=await api.get('/api/auth/me'); setUser(r.data) }
    catch (err) {
      loginError = err
      if (err.code === 'ECONNABORTED' || err.code === 'ERR_NETWORK') {
        try {
          await api.post('/api/auth/login',{email,password},{timeout:90000})
          const r=await api.get('/api/auth/me',{timeout:30000})
          setUser(r.data)
          return
        } catch (retryError) {
          loginError = retryError
        }
      }
      if (loginError.response?.data?.message) setError(loginError.response.data.message)
      else if (loginError.code === 'ERR_NETWORK') setError(`Cannot reach the API at ${api.defaults.baseURL}. Check VITE_API_URL, the Render deployment, and its FRONTEND_URL CORS setting.`)
      else setError('Login failed')
    }
  }
  const logout = async () => { await api.post('/api/auth/logout'); setUser(null); navigate('/admin') }
  const setupAdmin = async (e) => {
    e.preventDefault()
    setSetupError('')
    try {
      await api.post('/api/auth/setup',{email:setupEmail,password:setupPassword})
      const r=await api.get('/api/auth/me')
      setUser(r.data)
      setSetupRequired(false)
      setShowSetup(false)
    } catch(error) {
      setSetupError(error.response?.data?.message || (error.code === 'ERR_NETWORK'
        ? `Cannot reach the API at ${api.defaults.baseURL}. Check the Render deployment and FRONTEND_URL CORS setting.`
        : 'Unable to create administrator'))
    }
  }
  const toggleSetup = async () => {
    setSetupError('')
    if (showSetup && setupRequired) {
      setShowSetup(false)
      return
    }
    try {
      const { data } = await api.get('/api/auth/setup-status')
      setSetupLoaded(true)
      setSetupRequired(data.setupRequired)
      if (data.setupRequired) {
        setShowSetup(true)
      } else {
        setShowSetup(false)
        setSetupError('An administrator account is already set up. Please sign in.')
      }
    } catch (err) {
      setSetupError(err.code === 'ERR_NETWORK'
        ? `Cannot reach the API at ${api.defaults.baseURL}. Check the Render deployment and FRONTEND_URL CORS setting.`
        : err.response?.data?.message || 'Unable to check administrator setup')
    }
  }
  if (!user) return <div className="login-page"><form className="login-card" onSubmit={login}>
    <Link to="/" className="brand"><span>JK</span></Link>
    <h1>Admin login</h1>
    <p>Manage your portfolio</p>
    {error && <div className="error">{error}</div>}
    <input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="Email" />
    <div className="password-field">
      <input type={showPassword ? 'text' : 'password'} value={password} onChange={e=>setPassword(e.target.value)} required placeholder="Password" />
      <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
    </div>
    <button className="primary" type="submit">Login</button>
    <button className="secondary setup-toggle" type="button" onClick={toggleSetup}>
      {showSetup ? 'Cancel admin setup' : 'Set up admin account'}
    </button>
    {setupError && !showSetup && <div className="error">{setupError}</div>}
  </form>
  {setupLoaded && showSetup && setupRequired && <form className="login-card first-admin-card" onSubmit={setupAdmin}>
    <h2>Create Administrator</h2>
    <p>First-time setup — create your administrator account and password</p>
    {setupError && <div className="error">{setupError}</div>}
    <input type="email" value={setupEmail} onChange={e=>setSetupEmail(e.target.value)} required placeholder="Administrator email" />
    <div className="password-field">
      <input type={showPassword ? 'text' : 'password'} value={setupPassword} onChange={e=>setSetupPassword(e.target.value)} required minLength="8" maxLength="128" autoComplete="new-password" placeholder="Create admin password" />
      <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
    </div>
    <button className="primary" type="submit">Create Admin Account</button>
  </form>}</div>

  return <div className="admin">
    <button className="admin-menu-toggle" type="button" aria-expanded={sidebarOpen} aria-controls="admin-sidebar" onClick={()=>setSidebarOpen(!sidebarOpen)}>
      {sidebarOpen?<X size={20}/>:<Menu size={20}/>}<span>{sidebarOpen?'Close menu':'Menu'}</span>
    </button>
    {sidebarOpen&&<button className="admin-sidebar-backdrop" type="button" aria-label="Close admin menu" onClick={()=>setSidebarOpen(false)}/>}
    <aside id="admin-sidebar" className={sidebarOpen?'admin-sidebar open':'admin-sidebar'}><Link to="/" className="brand" onClick={()=>setSidebarOpen(false)}><span>JK</span><b>Portfolio Admin</b></Link>
      <nav><b>Manage</b>{adminSections.map(([label,section])=><button type="button" key={section} className={activeSection===section?'active':''} aria-current={activeSection===section?'page':undefined} onClick={()=>selectSection(section)}>{label}</button>)}</nav><button onClick={logout}>Logout</button></aside>
    <AdminPanel user={user} onAccountUpdated={setUser} activeSection={activeSection}/>
  </div>
}

const managerDefinitions = [
  {
    resource:'skills',title:'Skills Management',primary:'name',
    initial:{name:'',category:'Frontend Development',icon:'',proficiency:80,displayOrder:0,visible:true},
    fields:[
      {name:'name',label:'Skill name',required:true},
      {name:'category',label:'Category',type:'select',options:['Frontend Development','Backend Development','Database Management','Programming Languages','Development Tools','Other Technical Skills']},
      {name:'icon',label:'Icon name or URL'},
      {name:'proficiency',label:'Proficiency (%)',type:'number',min:0,max:100},
      {name:'displayOrder',label:'Display order',type:'number'},
      {name:'visible',label:'Show publicly',type:'checkbox'},
    ],
  },
  {
    resource:'education',title:'Education Management',primary:'qualification',
    initial:{institution:'',qualification:'',fieldOfStudy:'',startDate:'',endDate:'',description:'',certificateUrl:'',isCurrent:false,visible:true,displayOrder:0},
    fields:[
      {name:'institution',label:'Institution',required:true},
      {name:'qualification',label:'Qualification',required:true},
      {name:'fieldOfStudy',label:'Field of study'},
      {name:'startDate',label:'Start date',required:true},
      {name:'endDate',label:'End date'},
      {name:'description',label:'Description',type:'textarea'},
      {name:'certificateUrl',label:'Certificate image URL',type:'url'},
      {name:'isCurrent',label:'Currently studying',type:'checkbox'},
      {name:'visible',label:'Show publicly',type:'checkbox'},
      {name:'displayOrder',label:'Display order',type:'number'},
    ],
  },
  {
    resource:'experience',title:'Experience Management',primary:'jobTitle',
    initial:{company:'',jobTitle:'',employmentType:'',location:'',startDate:'',endDate:'',description:'',responsibilities:'',isCurrent:false,visible:true,displayOrder:0},
    fields:[
      {name:'jobTitle',label:'Job title',required:true},
      {name:'company',label:'Company',required:true},
      {name:'employmentType',label:'Employment type'},
      {name:'location',label:'Location'},
      {name:'startDate',label:'Start date',required:true},
      {name:'endDate',label:'End date'},
      {name:'description',label:'Description',type:'textarea'},
      {name:'responsibilities',label:'Responsibilities',type:'textarea'},
      {name:'isCurrent',label:'Current position',type:'checkbox'},
      {name:'visible',label:'Show publicly',type:'checkbox'},
      {name:'displayOrder',label:'Display order',type:'number'},
    ],
  },
  {
    resource:'services',title:'Services Management',primary:'title',
    initial:{title:'',description:'',icon:'Code2',imageUrl:'',published:true,displayOrder:0},
    fields:[
      {name:'title',label:'Service name',required:true},
      {name:'description',label:'Description',type:'textarea',required:true},
      {name:'icon',label:'Icon name'},
      {name:'imageUrl',label:'Image URL',type:'url'},
      {name:'published',label:'Published',type:'checkbox'},
      {name:'displayOrder',label:'Display order',type:'number'},
    ],
  },
  {
    resource:'socials',title:'Social Media Management',primary:'platform',
    initial:{platform:'',url:'',displayOrder:0},
    fields:[
      {name:'platform',label:'Platform',required:true},
      {name:'url',label:'Profile URL',type:'url',required:true},
      {name:'displayOrder',label:'Display order',type:'number'},
    ],
  },
]

function ContentManager({definition}) {
  const [records,setRecords]=useState([])
  const [form,setForm]=useState({...definition.initial})
  const [editingId,setEditingId]=useState(null)
  const [search,setSearch]=useState('')
  const [error,setError]=useState('')
  const [success,setSuccess]=useState('')
  const load=useCallback(async()=> {
    try { setRecords((await api.get(`/api/admin/${definition.resource}`)).data) }
    catch(err) { setError(err.response?.data?.message || `Unable to load ${definition.title.toLowerCase()}`) }
  },[definition.resource,definition.title])
  useEffect(()=>{
    let active=true
    api.get(`/api/admin/${definition.resource}`)
      .then(response=>{if(active)setRecords(response.data)})
      .catch(err=>{if(active)setError(err.response?.data?.message||`Unable to load ${definition.title.toLowerCase()}`)})
    return ()=>{active=false}
  },[definition.resource,definition.title])
  const reset=()=>{setForm({...definition.initial});setEditingId(null)}
  const save=async(event)=>{
    event.preventDefault()
    setError('');setSuccess('')
    const data={...form}
    for(const field of definition.fields)if(field.type==='number')data[field.name]=Number(data[field.name]||0)
    try {
      if(editingId)await api.put(`/api/admin/${definition.resource}/${editingId}`,data)
      else await api.post(`/api/admin/${definition.resource}`,data)
      reset()
      setSuccess(`${definition.title.replace(' Management','')} saved`)
      await load()
    } catch(err) { setError(err.response?.data?.message || 'Unable to save this item') }
  }
  const edit=(record)=>{
    const next={...definition.initial}
    for(const field of definition.fields)next[field.name]=record[field.name] ?? next[field.name]
    setForm(next);setEditingId(record.id);setError('');setSuccess('')
  }
  const remove=async(record)=>{
    if(!confirm(`Delete ${record[definition.primary]}?`))return
    try { await api.delete(`/api/admin/${definition.resource}/${record.id}`);await load() }
    catch(err) { setError(err.response?.data?.message || 'Unable to delete this item') }
  }
  const visible=records.filter(record=>JSON.stringify(record).toLowerCase().includes(search.toLowerCase()))
  return <section id={definition.resource} className="admin-section">
    <h2>{definition.title}</h2>
    <form className="manager-form" onSubmit={save}>
      {error&&<div className="error">{error}</div>}
      {success&&<div className="success">{success}</div>}
      {definition.fields.map(field=>field.type==='checkbox'
        ? <label className="manager-checkbox" key={field.name}><input type="checkbox" checked={Boolean(form[field.name])} onChange={event=>setForm({...form,[field.name]:event.target.checked})}/>{field.label}</label>
        : field.type==='textarea'
          ? <textarea key={field.name} required={field.required} value={form[field.name]||''} onChange={event=>setForm({...form,[field.name]:event.target.value})} placeholder={field.label}/>
          : field.type==='select'
            ? <select key={field.name} value={form[field.name]} onChange={event=>setForm({...form,[field.name]:event.target.value})}>{field.options.map(option=><option key={option}>{option}</option>)}</select>
            : <input key={field.name} type={field.type||'text'} min={field.min} max={field.max} required={field.required} value={form[field.name]??''} onChange={event=>setForm({...form,[field.name]:event.target.value})} placeholder={field.label}/>)}
      <div className="manager-actions"><button className="primary" type="submit">{editingId?'Save Changes':'Add Item'}</button>{editingId&&<button type="button" onClick={reset}>Cancel</button>}</div>
    </form>
    <input className="manager-search" value={search} onChange={event=>setSearch(event.target.value)} placeholder={`Search ${definition.title.toLowerCase()}...`}/>
    <div className="manager-list">{visible.map(record=><article key={record.id}>
      <div><b>{record[definition.primary]}</b><span>{record.category||record.institution||record.company||record.platform||''}</span><small>{record.visible===false||record.published===false?'Hidden':'Visible'} · Order {record.displayOrder||0}</small></div>
      <div><button type="button" onClick={()=>edit(record)}>Edit</button><button type="button" className="danger" onClick={()=>remove(record)}>Delete</button></div>
    </article>)}</div>
  </section>
}

function ResumeManagement() {
  const [resumes,setResumes]=useState([])
  const [title,setTitle]=useState('Resume')
  const [file,setFile]=useState(null)
  const [error,setError]=useState('')
  const [success,setSuccess]=useState('')
  const load=useCallback(async()=>{try{setResumes((await api.get('/api/admin/resumes')).data)}catch(err){setError(err.response?.data?.message||'Unable to load resumes')}},[])
  useEffect(()=>{
    let active=true
    api.get('/api/admin/resumes')
      .then(response=>{if(active)setResumes(response.data)})
      .catch(err=>{if(active)setError(err.response?.data?.message||'Unable to load resumes')})
    return ()=>{active=false}
  },[])
  const upload=async(event)=>{
    event.preventDefault()
    if(!file)return
    const formElement=event.currentTarget
    const data=new FormData();data.append('title',title);data.append('cv',file)
    setError('');setSuccess('')
    try { await api.post('/api/admin/resumes',data);setFile(null);formElement.reset();setTitle('Resume');setSuccess('Resume uploaded and made active');await load() }
    catch(err){setError(err.response?.data?.message||'Unable to upload resume')}
  }
  const activate=async(resume)=>{
    try{await api.put(`/api/admin/resumes/${resume.id}/active`);setSuccess(`${resume.title} is now active`);await load()}
    catch(err){setError(err.response?.data?.message||'Unable to activate resume')}
  }
  const remove=async(resume)=>{
    if(!confirm(`Delete ${resume.title}?`))return
    try{await api.delete(`/api/admin/resumes/${resume.id}`);await load()}
    catch(err){setError(err.response?.data?.message||'Unable to delete resume')}
  }
  const active=resumes.find(resume=>resume.isActive)
  return <section id="resume" className="admin-section">
    <h2>Resume / CV Management</h2>
    <form className="media-upload" onSubmit={upload}>
      <input value={title} onChange={event=>setTitle(event.target.value)} required maxLength="100" placeholder="Resume title"/>
      <input type="file" accept="application/pdf" onChange={event=>setFile(event.target.files?.[0]||null)} required/>
      <button className="primary" disabled={!file}>Upload and activate</button>
    </form>
    {error&&<div className="error">{error}</div>}{success&&<div className="success">{success}</div>}
    {active&&<iframe className="resume-preview" src={apiAssetUrl('/api/resume/preview')} title={`${active.title} preview`}/>}
    <div className="manager-list">{resumes.map(resume=><article key={resume.id}>
      <div><b>{resume.title}</b><small>{new Date(resume.createdAt).toLocaleDateString()} · {resume.isActive?'Active':'Inactive'}</small></div>
      <div>{!resume.isActive&&<button type="button" onClick={()=>activate(resume)}>Set active</button>}<button type="button" className="danger" onClick={()=>remove(resume)}>Delete</button></div>
    </article>)}</div>
  </section>
}

function MediaLibrary() {
  const [assets,setAssets]=useState([])
  const [file,setFile]=useState(null)
  const [search,setSearch]=useState('')
  const [error,setError]=useState('')
  const [progress,setProgress]=useState(0)
  const load=useCallback(async()=>{try{setAssets((await api.get('/api/admin/media')).data)}catch(err){setError(err.response?.data?.message||'Unable to load media library')}},[])
  useEffect(()=>{
    let active=true
    api.get('/api/admin/media')
      .then(response=>{if(active)setAssets(response.data)})
      .catch(err=>{if(active)setError(err.response?.data?.message||'Unable to load media library')})
    return ()=>{active=false}
  },[])
  const upload=async(event)=>{
    event.preventDefault()
    if(!file)return
    const formElement=event.currentTarget
    setError('');setProgress(0)
    const data=new FormData();data.append('file',file)
    try {
      await api.post('/api/admin/media',data,{onUploadProgress:event=>event.total&&setProgress(Math.round(event.loaded*100/event.total))})
      setFile(null);formElement.reset();await load()
    } catch(err) { setError(err.response?.data?.message||'Unable to upload image') }
  }
  const remove=async(asset)=>{
    if(!confirm(`Delete ${asset.fileName}?`))return
    try{await api.delete(`/api/admin/media/${asset.id}`);await load()}catch(err){setError(err.response?.data?.message||'Unable to delete image')}
  }
  const visible=assets.filter(asset=>asset.fileName.toLowerCase().includes(search.toLowerCase()))
  return <section id="media" className="admin-section">
    <h2>Media Library</h2>
    <form className="media-upload" onSubmit={upload}>
      {error&&<div className="error">{error}</div>}
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>setFile(event.target.files?.[0]||null)} required/>
      <button className="primary" disabled={!file}>Upload image</button>
      {progress>0&&progress<100&&<progress value={progress} max="100"/>}
    </form>
    <input className="manager-search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search media..."/>
    <div className="media-grid">{visible.map(asset=><article key={asset.id}>
      <img src={apiAssetUrl(asset.url)} alt={asset.fileName}/>
      <b>{asset.fileName}</b><small>{asset.mimeType} · {(asset.size/1024).toFixed(0)} KB</small>
      <div><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(new URL(apiAssetUrl(asset.url),window.location.origin).href)}catch{setError('Clipboard access is unavailable')}}}>Copy URL</button><button type="button" className="danger" onClick={()=>remove(asset)}>Delete</button></div>
    </article>)}</div>
  </section>
}

const websiteSettingsInitial={
  siteName:'Joshua Karbar Portfolio',logoUrl:'',faviconUrl:'',siteDescription:'',seoTitle:'',seoDescription:'',
  contactEmail:'',phone:'',footerText:'',copyright:'',theme:'dark',
  'section.home':true,'section.about':true,'section.skills':true,'section.projects':true,
  'section.experience':true,'section.education':true,'section.services':true,'section.contact':true,'section.socials':true,
}

function WebsiteSettings() {
  const [form,setForm]=useState(websiteSettingsInitial)
  const [error,setError]=useState('')
  const [success,setSuccess]=useState('')
  useEffect(()=>{api.get('/api/settings').then(response=>setForm(current=>({...current,...response.data,...Object.fromEntries(Object.keys(websiteSettingsInitial).filter(key=>key.startsWith('section.')).map(key=>[key,response.data[key]!== 'false']))}))).catch(err=>setError(err.response?.data?.message||'Unable to load website settings'))},[])
  const save=async(event)=>{
    event.preventDefault();setError('');setSuccess('')
    try { await api.put('/api/admin/settings',{settings:form});setSuccess('Website settings saved') }
    catch(err){setError(err.response?.data?.message||'Unable to save website settings')}
  }
  return <section id="settings" className="admin-section">
    <h2>Website Settings</h2>
    <form className="manager-form" onSubmit={save}>
      {error&&<div className="error">{error}</div>}{success&&<div className="success">{success}</div>}
      {[
        ['siteName','Website name'],['logoUrl','Logo URL'],['faviconUrl','Favicon URL'],['siteDescription','Website description'],
        ['seoTitle','SEO title'],['seoDescription','SEO description'],['contactEmail','Contact email'],['phone','Phone'],
        ['footerText','Footer text'],['copyright','Copyright'],
      ].map(([key,label])=><input key={key} type={key==='contactEmail'?'email':key.endsWith('Url')?'url':'text'} value={form[key]||''} onChange={event=>setForm({...form,[key]:event.target.value})} placeholder={label}/>)}
      <select value={form.theme} onChange={event=>setForm({...form,theme:event.target.value})}><option value="dark">Dark theme</option><option value="light">Light theme</option></select>
      <h3>Public sections</h3>
      {['home','about','skills','projects','experience','education','services','contact','socials'].map(key=><label className="manager-checkbox" key={key}><input type="checkbox" checked={Boolean(form[`section.${key}`])} onChange={event=>setForm({...form,[`section.${key}`]:event.target.checked})}/>{key[0].toUpperCase()+key.slice(1)}</label>)}
      <button className="primary" type="submit">Save Website Settings</button>
    </form>
  </section>
}

function AdminPanel({user,onAccountUpdated,activeSection}) {
  const [stats,setStats]=useState({})
  const [profile,setProfile]=useState({})
  const [projects,setProjects]=useState([])
  const [messages,setMessages]=useState([])
  const [accountForm,setAccountForm]=useState({email:user.email||'',currentPassword:'',newPassword:'',confirmPassword:''})
  const [accountError,setAccountError]=useState('')
  const [accountSuccess,setAccountSuccess]=useState('')
  const [messageSearch,setMessageSearch]=useState('')
  const [messageFilter,setMessageFilter]=useState('all')
  const [adminError,setAdminError]=useState('')
  const [newProject,setNewProject]=useState({title:'',slug:'',description:'',fullDescription:'',category:'Web App',technologies:'',liveUrl:'',githubUrl:'',completionDate:'',status:'COMPLETED',published:true,featured:false})
  const [editingProjectId,setEditingProjectId]=useState(null)
  const [projectSearch,setProjectSearch]=useState('')
  const [projectVisibility,setProjectVisibility]=useState('all')
  const [projectSort,setProjectSort]=useState('updated')
  const [previewProject,setPreviewProject]=useState(null)
  const [photoFile,setPhotoFile]=useState(null)
  const [cvFile,setCvFile]=useState(null)
  const [projectFile,setProjectFile]=useState(null)
  const [projectGalleryFiles,setProjectGalleryFiles]=useState([])
  const [projectPreviewUrl,setProjectPreviewUrl]=useState('')

  useEffect(()=>{
    if(projectPreviewUrl)return ()=>URL.revokeObjectURL(projectPreviewUrl)
  },[projectPreviewUrl])
  const updateProjectImage=(file)=>{
    const url=file?URL.createObjectURL(file):''
    setProjectFile(file)
    setProjectPreviewUrl(url)
  }

  const load=useCallback(async()=>{
    try {
      const [s,p,pr,m]=await Promise.all([api.get('/api/admin/stats'),api.get('/api/profile'),api.get('/api/admin/projects'),api.get('/api/admin/messages')])
      setStats(s.data);setProfile({...p.data,photoUrl:apiAssetUrl(p.data?.photoUrl),cvUrl:apiAssetUrl(p.data?.cvUrl)})
      setProjects((pr.data||[]).map(project=>({...project,imageUrl:apiAssetUrl(project.imageUrl),images:project.images?.map(image=>({...image,url:apiAssetUrl(image.url)}))||[]})));setMessages(m.data||[]);setAdminError('')
    } catch(error) { setAdminError(error.response?.data?.message || 'Unable to load dashboard data') }
  },[])
  useEffect(()=>{
    let active=true
    Promise.all([api.get('/api/admin/stats'),api.get('/api/profile'),api.get('/api/admin/projects'),api.get('/api/admin/messages')])
      .then(([s,p,pr,m])=>{
        if(!active)return
        setStats(s.data);setProfile({...p.data,photoUrl:apiAssetUrl(p.data?.photoUrl),cvUrl:apiAssetUrl(p.data?.cvUrl)})
        setProjects((pr.data||[]).map(project=>({...project,imageUrl:apiAssetUrl(project.imageUrl),images:project.images?.map(image=>({...image,url:apiAssetUrl(image.url)}))||[]})));setMessages(m.data||[]);setAdminError('')
      })
      .catch(error=>{if(active)setAdminError(error.response?.data?.message||'Unable to load dashboard data')})
    return ()=>{active=false}
  },[])
  const saveProfile = async (e) => {e.preventDefault();try{const response=await api.put('/api/admin/profile',profile);setProfile(current=>({...current,...response.data}));setAdminError('')}catch(error){setAdminError(error.response?.data?.message||'Unable to save profile')}}
  const uploadPhoto = async () => {if(!photoFile)return;try{const fd=new FormData();fd.append('photo',photoFile);const r=await api.post('/api/admin/profile/photo',fd);setProfile(current=>({...current,photoUrl:apiAssetUrl(r.data.photoUrl)}));setPhotoFile(null);setAdminError('')}catch(error){setAdminError(error.response?.data?.message||'Unable to upload profile photo')}}
  const removePhoto = async () => {try{await api.delete('/api/admin/profile/photo');setProfile(current=>({...current,photoUrl:null}));setAdminError('')}catch(error){setAdminError(error.response?.data?.message||'Unable to remove profile photo')}}
  const uploadCv = async () => {if(!cvFile)return;try{const fd=new FormData();fd.append('cv',cvFile);const r=await api.post('/api/admin/profile/cv',fd);setProfile(current=>({...current,cvUrl:apiAssetUrl(r.data.cvUrl)}));setCvFile(null);setAdminError('')}catch(error){setAdminError(error.response?.data?.message||'Unable to upload CV')}}
  const removeCv = async () => {try{await api.delete('/api/admin/profile/cv');setProfile(current=>({...current,cvUrl:null}));setAdminError('')}catch(error){setAdminError(error.response?.data?.message||'Unable to remove CV')}}
  const clearProjectForm=()=>{setNewProject({title:'',slug:'',description:'',fullDescription:'',category:'Web App',technologies:'',liveUrl:'',githubUrl:'',completionDate:'',status:'COMPLETED',published:true,featured:false});updateProjectImage(null);setProjectGalleryFiles([]);setEditingProjectId(null)}
  const createProject = async (e) => {
    e.preventDefault()
    const isDraft=e.nativeEvent.submitter?.value==='draft'
    const fd=new FormData()
    const projectData={...newProject,published:isDraft?false:newProject.published}
    for(const key of ['title','slug','description','fullDescription','category','technologies','liveUrl','githubUrl','completionDate','status','published','featured']) {
      const value=projectData[key]
      if(value!==undefined)fd.append(key,typeof value==='boolean'?String(value):value)
    }
    if(projectFile)fd.append('image',projectFile)
    try {
      const response=editingProjectId
        ? await api.put(`/api/admin/projects/${editingProjectId}`,fd)
        : await api.post('/api/admin/projects',fd)
      if(projectGalleryFiles.length) {
        const gallery=new FormData()
        projectGalleryFiles.forEach(file=>gallery.append('images',file))
        await api.post(`/api/admin/projects/${response.data.id}/images`,gallery)
      }
      clearProjectForm();await load()
    } catch(error) { setAdminError(error.response?.data?.message || 'Unable to save project') }
  }
  const editProject=(project)=>{
    setNewProject({...project,technologies:Array.isArray(project.technologies)?project.technologies.join(', '):'',published:project.published!==false,images:project.images||[]})
    updateProjectImage(null);setEditingProjectId(project.id)
    document.getElementById('project-editor')?.scrollIntoView({behavior:'smooth',block:'start'})
  }
  const duplicateProject=(project)=>{
    const {id:_id,...projectData}=project
    setNewProject({...projectData,title:`${project.title} copy`,slug:`${project.slug||slugify(project.title)}-copy`,published:false,technologies:Array.isArray(project.technologies)?project.technologies.join(', '):''})
    setEditingProjectId(null);updateProjectImage(null)
    document.getElementById('project-editor')?.scrollIntoView({behavior:'smooth',block:'start'})
  }
  const deleteProject = async (id) => {if(confirm('Delete this project?')){try{await api.delete(`/api/admin/projects/${id}`);await load()}catch(error){setAdminError(error.response?.data?.message||'Unable to delete project')}}}
  const deleteProjectImage=async(image)=>{
    if(!editingProjectId)return
    try {
      await api.delete(`/api/admin/projects/${editingProjectId}/images/${image.id}`)
      setNewProject(current=>({...current,images:current.images.filter(item=>item.id!==image.id)}))
    } catch(error) {setAdminError(error.response?.data?.message||'Unable to delete project image')}
  }
  const setMessageRead = async(message)=>{
    try {
      const path=message.isRead?'unread':'read'
      const response=await api.patch(`/api/admin/messages/${message.id}/${path}`)
      setMessages(current=>current.map(item=>item.id===message.id?response.data:item))
      setStats(current=>({...current,unreadMessages:Math.max(0,(current.unreadMessages||0)+(message.isRead?1:-1))}))
    } catch(error) { setAdminError(error.response?.data?.message || 'Unable to update message status') }
  }
  const deleteMessage = async(message)=>{
    if(!confirm(`Delete the message from ${message.fullName}?`))return
    try { await api.delete(`/api/admin/messages/${message.id}`);setMessages(current=>current.filter(item=>item.id!==message.id));setStats(current=>({...current,messages:Math.max(0,(current.messages||0)-1),unreadMessages:Math.max(0,(current.unreadMessages||0)-(message.isRead?0:1))})) }
    catch(error) { setAdminError(error.response?.data?.message || 'Unable to delete message') }
  }
  const updateAccount = async (e) => {
    e.preventDefault()
    setAccountError('')
    setAccountSuccess('')
    if(accountForm.newPassword !== accountForm.confirmPassword) {
      setAccountError('New password and confirmation do not match')
      return
    }
    const email = accountForm.email.trim().toLowerCase()
    const changes = {}
    if(email !== user.email.toLowerCase()) changes.email = email
    if(accountForm.newPassword) changes.newPassword = accountForm.newPassword
    if(!Object.keys(changes).length) {
      setAccountError('Enter a different email or a new password')
      return
    }
    try {
      const response = await api.put('/api/admin/account', {
        currentPassword: accountForm.currentPassword,
        ...changes,
      })
      onAccountUpdated(response.data)
      setAccountSuccess('Account settings updated successfully')
      setAccountForm({email:response.data.email,currentPassword:'',newPassword:'',confirmPassword:''})
    } catch(error) {
      setAccountError(error.response?.data?.message || 'Unable to update account settings')
    }
  }
  const filteredMessages=messages.filter(message=>(messageFilter==='all'||(messageFilter==='unread'?!message.isRead:message.isRead))&&`${message.fullName} ${message.email} ${message.subject} ${message.message}`.toLowerCase().includes(messageSearch.toLowerCase()))
  const visibleProjects=projects
    .filter(project=>(projectVisibility==='all'||(projectVisibility==='published'?project.published:!project.published))&&`${project.title} ${project.description} ${project.category}`.toLowerCase().includes(projectSearch.toLowerCase()))
    .sort((a,b)=>projectSort==='title'?a.title.localeCompare(b.title):projectSort==='created'?new Date(b.createdAt)-new Date(a.createdAt):new Date(b.updatedAt)-new Date(a.updatedAt))
  const sectionTitles={
    overview:'Dashboard Overview',profile:'Profile Management',projects:'Projects Management',
    skills:'Skills Management',education:'Education Management',experience:'Experience Management',
    services:'Services Management',socials:'Social Media Management',messages:'Contact Messages',
    media:'Media Library',resume:'Resume / CV Management',settings:'Website Settings',security:'Security Settings',
  }
  return <main className="admin-main">
    <div className="admin-head"><div><p>CONTROL CENTER</p><h1>{sectionTitles[activeSection]}</h1></div><Link to="/">View website ↗</Link></div>
    {adminError&&<div className="error">{adminError}</div>}
    {activeSection==='overview'&&<div className="stat-grid">{[['Total projects',stats.projects],['Published',stats.publishedProjects],['Drafts',stats.draftProjects],['Skills',stats.skills],['Messages',stats.messages],['Unread messages',stats.unreadMessages]].map(([l,v])=><div key={l}><span>{l}</span><strong>{v||0}</strong></div>)}</div>}
    {activeSection==='profile'&&<section className="admin-section"><h2>Profile Management</h2><div className="profile-admin">
      <div className="photo-admin">{profile.photoUrl?<img src={profile.photoUrl} alt="Profile"/>:<ImagePlaceholder/>}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e=>setPhotoFile(e.target.files[0])}/><div><button type="button" onClick={uploadPhoto}>Upload / Replace</button><button type="button" className="danger" onClick={removePhoto}>Remove</button></div></div>
      <form onSubmit={saveProfile}>{['name','title','email','phone','location','careerGoals','experienceSummary','bio'].map(f=>f==='bio'||f==='careerGoals'||f==='experienceSummary'?<textarea key={f} value={profile[f]||''} onChange={e=>setProfile({...profile,[f]:e.target.value})} placeholder={f}/>:<input key={f} type={f==='email'?'email':'text'} value={profile[f]||''} onChange={e=>setProfile({...profile,[f]:e.target.value})} placeholder={f}/>)}<button className="primary">Save Profile</button></form>
    </div><div className="cv-admin"><h3>CV / Resume</h3><input type="file" accept="application/pdf" onChange={e=>setCvFile(e.target.files[0])}/><button onClick={uploadCv}>Upload PDF</button>{profile.cvUrl&&<button className="danger" onClick={removeCv}>Remove CV</button>}</div></section>}
    {activeSection==='projects'&&<><section className="admin-section"><h2>Projects Management</h2><form id="project-editor" className="project-form" onSubmit={createProject}>
      <input required maxLength="160" value={newProject.title} onChange={e=>setNewProject({...newProject,title:e.target.value,slug:newProject.slug||slugify(e.target.value)})} placeholder="Project title"/>
      <input value={newProject.slug||''} onChange={e=>setNewProject({...newProject,slug:slugify(e.target.value)})} placeholder="Project slug"/>
      <input required maxLength="1000" value={newProject.description} onChange={e=>setNewProject({...newProject,description:e.target.value})} placeholder="Short description"/>
      <textarea value={newProject.fullDescription||''} onChange={e=>setNewProject({...newProject,fullDescription:e.target.value})} placeholder="Full description"/>
      <input required value={newProject.category} onChange={e=>setNewProject({...newProject,category:e.target.value})} placeholder="Category"/>
      <input value={newProject.technologies} onChange={e=>setNewProject({...newProject,technologies:e.target.value})} placeholder="Technologies (comma separated)"/>
      <input type="url" value={newProject.liveUrl||''} onChange={e=>setNewProject({...newProject,liveUrl:e.target.value})} placeholder="Live website URL"/>
      <input type="url" value={newProject.githubUrl||''} onChange={e=>setNewProject({...newProject,githubUrl:e.target.value})} placeholder="GitHub repository URL"/>
      <input type="date" value={newProject.completionDate||''} onChange={e=>setNewProject({...newProject,completionDate:e.target.value})} aria-label="Completion date"/>
      <select value={newProject.status} onChange={e=>setNewProject({...newProject,status:e.target.value})}><option value="COMPLETED">Completed</option><option value="IN_PROGRESS">In progress</option><option value="PLANNED">Planned</option></select>
      <label>Thumbnail <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e=>{const file=e.target.files?.[0];if(file&&file.size>5*1024*1024){setAdminError('Project images must be 5 MB or smaller');e.target.value='';return}updateProjectImage(file||null)}}/></label>
      {(projectPreviewUrl||newProject.imageUrl)&&<img className="project-editor-preview" src={projectPreviewUrl||newProject.imageUrl} alt="Project thumbnail preview"/>}
      <label>Additional images <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{const files=Array.from(e.target.files||[]);if(files.length>8||files.some(file=>file.size>5*1024*1024)){setAdminError('Choose up to 8 images, each 5 MB or smaller');e.target.value='';return}setProjectGalleryFiles(files)}}/></label>
      {newProject.images?.length>0&&<div className="project-gallery-editor">{newProject.images.map(image=><div key={image.id}><img src={image.url} alt={image.altText||''}/><button type="button" className="danger" onClick={()=>deleteProjectImage(image)}>Remove</button></div>)}</div>}
      <label className="manager-checkbox"><input type="checkbox" checked={Boolean(newProject.featured)} onChange={e=>setNewProject({...newProject,featured:e.target.checked})}/>Featured project</label>
      <label className="manager-checkbox"><input type="checkbox" checked={Boolean(newProject.published)} onChange={e=>setNewProject({...newProject,published:e.target.checked})}/>Published</label>
      <div className="manager-actions"><button className="primary" type="submit" value="publish">{editingProjectId?'Save Project':'Publish Project'}</button><button type="submit" value="draft">Save as Draft</button>{editingProjectId&&<button type="button" onClick={clearProjectForm}>Cancel edit</button>}</div>
    </form>
    <div className="message-filters"><input value={projectSearch} onChange={e=>setProjectSearch(e.target.value)} placeholder="Search projects..."/><select value={projectVisibility} onChange={e=>setProjectVisibility(e.target.value)}><option value="all">All projects</option><option value="published">Published</option><option value="draft">Drafts</option></select><select value={projectSort} onChange={e=>setProjectSort(e.target.value)}><option value="updated">Recently updated</option><option value="created">Recently added</option><option value="title">Title</option></select></div>
    <div className="project-table">{visibleProjects.map(p=><div key={p.id}><span>{p.imageUrl?<img src={p.imageUrl} alt=""/>:<Code2/>}</span><b>{p.title}</b><small>{p.category}</small><span>{p.published?'Published':'Draft'}</span><div className="project-row-actions"><button type="button" onClick={()=>setPreviewProject(p)}>Preview</button><button type="button" onClick={()=>editProject(p)}>Edit</button><button type="button" onClick={()=>duplicateProject(p)}>Duplicate</button><button type="button" className="danger" onClick={()=>deleteProject(p.id)}>Delete</button></div></div>)}</div></section>
    {previewProject&&<div className="preview-overlay" role="presentation" onClick={()=>setPreviewProject(null)}><section className="preview-dialog" role="dialog" aria-modal="true" aria-label="Project preview" onClick={event=>event.stopPropagation()}><button type="button" onClick={()=>setPreviewProject(null)}>Close preview</button>{previewProject.imageUrl&&<img src={previewProject.imageUrl} alt={previewProject.title}/>}<span>{previewProject.category}</span><h2>{previewProject.title}</h2><p>{previewProject.fullDescription||previewProject.description}</p><div className="tech">{previewProject.technologies?.map(tag=><span key={tag}>{tag}</span>)}</div><div className="project-actions">{previewProject.liveUrl&&<a href={previewProject.liveUrl} target="_blank" rel="noopener noreferrer">Live website</a>}{previewProject.githubUrl&&<a href={previewProject.githubUrl} target="_blank" rel="noopener noreferrer">GitHub repository</a>}</div></section></div>}</>}
    {managerDefinitions.filter(definition=>definition.resource===activeSection).map(definition=><ContentManager key={definition.resource} definition={definition}/>)}
    {activeSection==='resume'&&<ResumeManagement/>}
    {activeSection==='media'&&<MediaLibrary/>}
    {activeSection==='settings'&&<WebsiteSettings/>}
    {activeSection==='messages'&&<section className="admin-section"><h2>Contact Messages</h2>
      <div className="message-filters"><input value={messageSearch} onChange={event=>setMessageSearch(event.target.value)} placeholder="Search messages..."/><select value={messageFilter} onChange={event=>setMessageFilter(event.target.value)}><option value="all">All messages</option><option value="unread">Unread</option><option value="read">Read</option></select></div>
      {filteredMessages.length?<div className="messages">{filteredMessages.map(m=><article key={m.id}><b>{m.fullName}</b><span>{m.email}</span><h3>{m.subject}</h3><p>{m.message}</p><small>{new Date(m.createdAt).toLocaleString()}</small><div className="message-actions"><button type="button" onClick={()=>setMessageRead(m)}>{m.isRead?'Mark unread':'Mark read'}</button><button type="button" className="danger" onClick={()=>deleteMessage(m)}>Delete</button></div></article>)}</div>:<Empty text="No messages match this view."/>}
    </section>}
    {activeSection==='security'&&<section className="admin-section"><h2>Security Settings</h2><p>Change your admin email or password. Confirm changes with your current password.</p><form className="password-change-form" onSubmit={updateAccount}>
      {accountError && <div className="error">{accountError}</div>}
      {accountSuccess && <div className="success">{accountSuccess}</div>}
      <input type="email" required value={accountForm.email} onChange={e=>setAccountForm({...accountForm,email:e.target.value})} placeholder="Admin email" autoComplete="email"/>
      <input type="password" required minLength="8" value={accountForm.currentPassword} onChange={e=>setAccountForm({...accountForm,currentPassword:e.target.value})} placeholder="Current password" autoComplete="current-password"/>
      <input type="password" minLength="8" maxLength="128" value={accountForm.newPassword} onChange={e=>setAccountForm({...accountForm,newPassword:e.target.value})} placeholder="New password (optional)" autoComplete="new-password"/>
      <input type="password" maxLength="128" value={accountForm.confirmPassword} onChange={e=>setAccountForm({...accountForm,confirmPassword:e.target.value})} placeholder="Confirm new password" autoComplete="new-password"/>
      <button className="primary" type="submit">Save Account Settings</button>
    </form></section>}
  </main>
}

export default function App() {
  return <BrowserRouter><Routes><Route path="/" element={<Portfolio/>}/><Route path="/admin" element={<Admin/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></BrowserRouter>
}
