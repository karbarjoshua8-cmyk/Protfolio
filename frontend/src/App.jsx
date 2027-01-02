import { useEffect, useMemo, useState } from 'react'
import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Download, Mail, Moon, Sun, Menu, X, ExternalLink, Code2, MapPin, Send, Eye, EyeOff } from 'lucide-react'
import axios from 'axios'
import './App.css'

const productionApiUrl = 'https://protfolio-qbjk.onrender.com'
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim()
const isLocalHost = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
const apiBaseUrl = configuredApiUrl && !configuredApiUrl.includes('localhost')
  ? configuredApiUrl.replace(/\/+$/, '')
  : isLocalHost ? 'http://localhost:5000' : productionApiUrl
const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 60000,
})
const apiAssetUrl = (url) => url?.startsWith('/api') ? `${api.defaults.baseURL}${url}` : url

const fallbackProfile = {
  name: 'Joshua Karbar',
  title: 'Web Developer & Digital Creator',
  bio: 'I build modern, responsive and innovative web solutions. Turning ideas into powerful digital experiences.',
  location: 'Available for remote work',
}

function ImagePlaceholder({ className = '' }) {
  return <div className={`placeholder ${className}`}><Code2 size={58} /><span>Upload Profile Photo</span></div>
}

function Nav({ profile, theme, setTheme }) {
  const [open, setOpen] = useState(false)
  const links = ['Home','About','Skills','Projects','Experience','Services','Contact']
  return (
    <header className="nav">
      <Link to="/" className="brand"><span>JK</span><b>{profile.name || 'Joshua Karbar'}</b></Link>
      <nav className={open ? 'navlinks open' : 'navlinks'}>
        {links.map(item => <a key={item} href={`#${item.toLowerCase()}`} onClick={() => setOpen(false)}>{item}</a>)}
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
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    Promise.all([
      api.get('/api/profile').catch(() => ({data:{}})),
      api.get('/api/skills').catch(() => ({data:[]})),
      api.get('/api/projects').catch(() => ({data:[]})),
      api.get('/api/experience').catch(() => ({data:[]})),
      api.get('/api/education').catch(() => ({data:[]})),
      api.get('/api/services').catch(() => ({data:[]})),
      api.get('/api/socials').catch(() => ({data:[]})),
    ]).then(([p,s,pr,e,ed,se,so]) => {
      setProfile({...fallbackProfile, ...p.data, photoUrl:apiAssetUrl(p.data?.photoUrl), cvUrl:apiAssetUrl(p.data?.cvUrl)})
      setSkills(s.data || [])
      setProjects((pr.data || []).map(project => ({...project,imageUrl:apiAssetUrl(project.imageUrl)})))
      setExperience(e.data || [])
      setEducation(ed.data || [])
      setServices(se.data || [])
      setSocials(so.data || [])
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

  return (
    <div className="site">
      <Nav profile={profile} theme={theme} setTheme={setTheme}/>
      <main>
        <section id="home" className="hero-section">
          <div className="hero-copy">
            <p className="eyebrow">WELCOME TO MY PORTFOLIO</p>
            <h1>Hi, I'm <span>{profile.name || 'Joshua Karbar'}</span></h1>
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
        </section>

        <section id="about" className="section">
          <div className="section-heading"><p>01 / ABOUT</p><h2>Building ideas into <span>digital reality.</span></h2></div>
          <div className="about-grid">
            <div className="about-photo">{profile.photoUrl ? <img src={profile.photoUrl} alt={profile.name}/> : <ImagePlaceholder/>}</div>
            <div className="about-copy">
              <h3>Professional, creative, detail-driven.</h3>
              <p>{profile.bio || fallbackProfile.bio}</p>
              <p>{profile.careerGoals || 'Focused on creating exceptional digital products and growing as a full-stack developer.'}</p>
              <a className="primary" href={profile.cvUrl || '#contact'} download={Boolean(profile.cvUrl)}><Download size={18}/> Download CV</a>
            </div>
          </div>
        </section>

        <section id="skills" className="section">
          <div className="section-heading"><p>02 / SKILLS</p><h2>Technical <span>expertise.</span></h2></div>
          {skills.length ? <div className="cards skills-grid">{skills.map(s => <article className="card skill" key={s.id}>
            <div><b>{s.name}</b><span>{s.category}</span></div><strong>{s.proficiency}%</strong>
            <div className="bar"><i style={{width:`${s.proficiency}%`}}/></div>
          </article>)}</div> : <Empty text="Skills will appear here soon."/>}
        </section>

        <section id="projects" className="section">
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
                {p.liveUrl && <a href={p.liveUrl} target="_blank" rel="noreferrer">View Live <ExternalLink size={15}/></a>}
                {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noreferrer"><Code2 size={15}/> Source Code</a>}
              </div>
            </div>
          </article>)}</div> : <Empty text="No projects match this view."/>}
        </section>

        <section id="experience" className="section">
          <div className="section-heading"><p>04 / JOURNEY</p><h2>Experience & <span>education.</span></h2></div>
          <div className="timeline-grid">
            <div><h3>Experience</h3>{experience.map(x => <article className="timeline" key={x.id}><span/><div><b>{x.jobTitle}</b><small>{x.company} · {x.startDate}–{x.endDate || 'Present'}</small><p>{x.description}</p></div></article>)}</div>
            <div><h3>Education</h3>{education.map(x => <article className="timeline" key={x.id}><span/><div><b>{x.qualification}</b><small>{x.institution} · {x.startDate}–{x.endDate}</small><p>{x.description}</p></div></article>)}</div>
          </div>
        </section>

        <section id="services" className="section">
          <div className="section-heading"><p>05 / SERVICES</p><h2>How I can <span>help.</span></h2></div>
          <div className="cards services-grid">{services.length ? services.map(s => <article className="card service" key={s.id}><Code2/><h3>{s.title}</h3><p>{s.description}</p></article>) : <article className="card service"><Code2/><h3>Web Development</h3><p>Modern, responsive and scalable web applications built for real business goals.</p></article>}</div>
        </section>

        <section id="contact" className="section contact-section">
          <div className="section-heading"><p>06 / CONTACT</p><h2>Let's build something <span>great.</span></h2></div>
          <div className="contact-grid">
            <div><h3>Have a project in mind?</h3><p>Send me a message and I'll get back to you as soon as possible.</p><p><Mail size={17}/> {profile.email || 'hello@joshuakarbar.com'}</p><p><MapPin size={17}/> {profile.location || 'Remote worldwide'}</p></div>
            <form onSubmit={submitContact}>
              {sent && <div className="success">Message sent successfully.</div>}
              <div className="form-row"><input name="fullName" required minLength="2" placeholder="Full name"/><input name="email" type="email" required placeholder="Email address"/></div>
              <input name="subject" required placeholder="Subject"/>
              <textarea name="message" required minLength="10" rows="5" placeholder="Tell me about your project"/>
              <button className="primary" type="submit">Send Message <Send size={17}/></button>
            </form>
          </div>
        </section>
      </main>
      <footer><Link to="/" className="brand"><span>JK</span><b>Joshua Karbar</b></Link><p>© {new Date().getFullYear()} Joshua Karbar. All rights reserved.</p><a href="#home">Back to top ↑</a></footer>
    </div>
  )
}

function Empty({text}) { return <div className="empty">{text}</div> }

function Admin() {
  const [user, setUser] = useState(null)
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

  return <div className="admin"><aside><Link to="/" className="brand"><span>JK</span><b>Portfolio Admin</b></Link>
    <nav><b>Overview</b><a href="#profile">Profile</a><a href="#projects-admin">Projects</a><a href="#skills-admin">Skills</a><a href="#messages-admin">Messages</a></nav><button onClick={logout}>Logout</button></aside>
    <AdminPanel user={user} onAccountUpdated={setUser}/>
  </div>
}

function AdminPanel({user,onAccountUpdated}) {
  const [stats,setStats]=useState({})
  const [profile,setProfile]=useState({})
  const [projects,setProjects]=useState([])
  const [messages,setMessages]=useState([])
  const [accountForm,setAccountForm]=useState({email:user.email||'',currentPassword:'',newPassword:'',confirmPassword:''})
  const [accountError,setAccountError]=useState('')
  const [accountSuccess,setAccountSuccess]=useState('')
  const [newProject,setNewProject]=useState({title:'',description:'',category:'Web App',technologies:'',liveUrl:'',githubUrl:'',status:'COMPLETED',published:true,featured:false})
  const [photoFile,setPhotoFile]=useState(null)
  const [cvFile,setCvFile]=useState(null)
  const [projectFile,setProjectFile]=useState(null)

  const load=async()=>{const [s,p,pr,m]=await Promise.all([api.get('/api/admin/stats'),api.get('/api/profile'),api.get('/api/admin/projects'),api.get('/api/admin/messages').catch(()=>({data:[]}))]);setStats(s.data);setProfile({...p.data,photoUrl:apiAssetUrl(p.data?.photoUrl),cvUrl:apiAssetUrl(p.data?.cvUrl)});setProjects((pr.data||[]).map(project=>({...project,imageUrl:apiAssetUrl(project.imageUrl)})));setMessages(m.data||[])}
  useEffect(()=>{load()},[])
  const saveProfile = async (e) => {e.preventDefault();await api.put('/api/admin/profile',profile);alert('Profile saved')}
  const uploadPhoto = async () => {if(!photoFile)return;const fd=new FormData();fd.append('photo',photoFile);const r=await api.post('/api/admin/profile/photo',fd);setProfile({...profile,photoUrl:apiAssetUrl(r.data.photoUrl)});setPhotoFile(null)}
  const removePhoto = async () => {await api.delete('/api/admin/profile/photo');setProfile({...profile,photoUrl:null})}
  const uploadCv = async () => {if(!cvFile)return;const fd=new FormData();fd.append('cv',cvFile);const r=await api.post('/api/admin/profile/cv',fd);setProfile({...profile,cvUrl:apiAssetUrl(r.data.cvUrl)});setCvFile(null)}
  const removeCv = async () => {await api.delete('/api/admin/profile/cv');setProfile({...profile,cvUrl:null})}
  const createProject = async (e) => {e.preventDefault();const fd=new FormData();Object.entries({...newProject,technologies:newProject.technologies.split(',').map(x=>x.trim()).filter(Boolean)}).forEach(([k,v])=>fd.append(k,typeof v==='boolean'?String(v):v));if(projectFile)fd.append('image',projectFile);await api.post('/api/admin/projects',fd);setNewProject({title:'',description:'',category:'Web App',technologies:'',liveUrl:'',githubUrl:'',status:'COMPLETED',published:true,featured:false});setProjectFile(null);load()}
  const deleteProject = async (id) => {if(confirm('Delete this project?')){await api.delete(`/api/admin/projects/${id}`);load()}}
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
  return <main className="admin-main">
    <div className="admin-head"><div><p>CONTROL CENTER</p><h1>Dashboard Overview</h1></div><Link to="/">View website ↗</Link></div>
    <div className="stat-grid">{[['Total projects',stats.projects],['Published',stats.publishedProjects],['Skills',stats.skills],['Messages',stats.messages]].map(([l,v])=><div key={l}><span>{l}</span><strong>{v||0}</strong></div>)}</div>
    <section id="profile" className="admin-section"><h2>Profile Management</h2><div className="profile-admin">
      <div className="photo-admin">{profile.photoUrl?<img src={profile.photoUrl} alt="Profile"/>:<ImagePlaceholder/>}<input type="file" accept="image/*" onChange={e=>setPhotoFile(e.target.files[0])}/><div><button onClick={uploadPhoto}>Upload / Replace</button><button className="danger" onClick={removePhoto}>Remove</button></div></div>
      <form onSubmit={saveProfile}>{['name','title','email','location','careerGoals','bio'].map(f=>f==='bio'||f==='careerGoals'?<textarea key={f} value={profile[f]||''} onChange={e=>setProfile({...profile,[f]:e.target.value})} placeholder={f}/>:<input key={f} value={profile[f]||''} onChange={e=>setProfile({...profile,[f]:e.target.value})} placeholder={f}/>)}<button className="primary">Save Profile</button></form>
    </div><div className="cv-admin"><h3>CV / Resume</h3><input type="file" accept="application/pdf" onChange={e=>setCvFile(e.target.files[0])}/><button onClick={uploadCv}>Upload PDF</button>{profile.cvUrl&&<button className="danger" onClick={removeCv}>Remove CV</button>}</div></section>
    <section id="projects-admin" className="admin-section"><h2>Projects</h2><form className="project-form" onSubmit={createProject}>
      {['title','description','category','technologies','liveUrl','githubUrl'].map(f=><input key={f} required={['title','description'].includes(f)} value={newProject[f]} onChange={e=>setNewProject({...newProject,[f]:e.target.value})} placeholder={f}/>)}
      <label>Screenshot <input type="file" accept="image/*" onChange={e=>setProjectFile(e.target.files[0])}/></label>
      <label>Published <input type="checkbox" checked={newProject.published} onChange={e=>setNewProject({...newProject,published:e.target.checked})}/></label>
      <label>Featured <input type="checkbox" checked={newProject.featured} onChange={e=>setNewProject({...newProject,featured:e.target.checked})}/></label>
      <button className="primary">Add Project</button>
    </form><div className="project-table">{projects.map(p=><div key={p.id}><span>{p.imageUrl?<img src={p.imageUrl} alt=""/>:<Code2/>}</span><b>{p.title}</b><small>{p.category}</small><span>{p.published?'Published':'Draft'}</span><button className="danger" onClick={()=>deleteProject(p.id)}>Delete</button></div>)}</div></section>
    <section id="messages-admin" className="admin-section"><h2>Contact Messages</h2>{messages.length?<div className="messages">{messages.map(m=><article key={m.id}><b>{m.fullName}</b><span>{m.email}</span><h3>{m.subject}</h3><p>{m.message}</p></article>)}</div>:<Empty text="No messages yet."/>}</section>
    <section className="admin-section"><h2>Account Settings</h2><p>Change your admin email or password. Confirm changes with your current password.</p><form className="password-change-form" onSubmit={updateAccount}>
      {accountError && <div className="error">{accountError}</div>}
      {accountSuccess && <div className="success">{accountSuccess}</div>}
      <input type="email" required value={accountForm.email} onChange={e=>setAccountForm({...accountForm,email:e.target.value})} placeholder="Admin email" autoComplete="email"/>
      <input type="password" required minLength="8" value={accountForm.currentPassword} onChange={e=>setAccountForm({...accountForm,currentPassword:e.target.value})} placeholder="Current password" autoComplete="current-password"/>
      <input type="password" minLength="8" maxLength="128" value={accountForm.newPassword} onChange={e=>setAccountForm({...accountForm,newPassword:e.target.value})} placeholder="New password (optional)" autoComplete="new-password"/>
      <input type="password" maxLength="128" value={accountForm.confirmPassword} onChange={e=>setAccountForm({...accountForm,confirmPassword:e.target.value})} placeholder="Confirm new password" autoComplete="new-password"/>
      <button className="primary" type="submit">Save Account Settings</button>
    </form></section>
  </main>
}

export default function App() {
  return <BrowserRouter><Routes><Route path="/" element={<Portfolio/>}/><Route path="/admin" element={<Admin/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></BrowserRouter>
}
