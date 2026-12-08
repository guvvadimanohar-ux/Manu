import { motion } from 'framer-motion'
import { SOCIAL_ICONS } from './SocialIcons'
import { FOCUS_POINTS } from '../data/focusPoints'

const SOCIAL_LINKS = [
  {
    id: 'github',
    label: 'GitHub',
    href: 'https://github.com/guvvadimanohar-ux',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/manoharguvvadi2528/',
  },
  {
    id: 'email',
    label: 'Email',
    href: 'mailto:guvvadimanohar@gmail.com',
  },
  {
    id: 'phone',
    label: 'Phone',
    href: 'tel:+919652476905',
  },
]

interface ResumeGroup {
  heading?: string
  logo?: string
  logoImg?: string
  sub?: string
  link?: string
  items?: string[]
  links?: { id: string; label: string; href: string }[]
}

interface ResumeEntry {
  period: string
  place: string
  role?: string
  logo?: { src: string; alt: string }
  points?: string[]
  groups?: ResumeGroup[]
}

const RESUME: { title: string; entries: ResumeEntry[] } = {
  title: 'Experience & Education',
  entries: [
    {
      period: '2022 – 2026',
      place: 'SVS Group Of Institutions · Telangana',
      role: 'B.Tech in Computer Science and Engineering · CGPA: 7.84',
      points: [
        'Coursework & Fundamentals: Python, OOP, DBMS, and Computer Networking',
        'Academic & Campus Skills: Technical Communication and Problem-Solving',
      ],
    },
    {
      period: 'July 2026 – August 2026',
      place: 'Kulture Hire · Hyderabad',
      role: 'Data Analyst Intern (AI)',
      points: [
        'Conducted end-to-end research on Gen Z workplace expectations, from problem statement documentation to final presentation, addressing the gap between employer practices and employee expectations',
        'Designed and deployed surveys using Google Forms to collect primary data on career aspirations across Gen Z respondents',
        'Performed data cleaning, standardization, and exploratory data analysis to prepare raw survey data for analysis',
        'Wrote SQL queries in MySQL to extract insights on workplace trends and preferences from structured datasets',
        'Built executive dashboards in Excel and Power BI to visualize key findings and deliver actionable recommendations for improving Gen Z retention and engagement strategies',
      ],
    },
    {
      period: '2025 – 2026',
      place: 'AI & Data Engineering Focus',
      role: 'Generative AI · AI/ML · Data Science',
      points: [
        'Hands-on Python, SQL, EDA, and relational analytics across MySQL and SQLite',
        'Working knowledge of Generative AI, LLMs, RAG, prompt engineering, LangGraph, Pydantic, Numpy, and Qdrant',
        'Backend & BI tooling: Node.js, REST APIs, LLM API Integration, Power BI, Excel, Git, Linux',
      ],
    },
    {
      period: '2025 – 2026',
      place: 'Certifications',
      role: 'Verified Credentials',
      points: [
        'Python for Everybody – Coursera',
        'SQL (Intermediate) – HackerRank',
        'Introduction to Generative AI – Google Cloud',
        'AI Fundamentals – IBM SkillsBuild',
      ],
    },
    {
      period: 'Connect',
      place: 'Get In Touch',
      role: 'Hyderabad, Telangana',
      groups: [
        {
          heading: 'Contact Details',
          sub: 'Open to GenAI, AI/ML & Data Science Roles',
          items: [
            'Phone: +91 9652476905',
            'Email: guvvadimanohar@gmail.com',
            'Location: Hyderabad, Telangana',
          ],
          links: SOCIAL_LINKS,
        },
      ],
    },
  ],
}

const POINT_ORDER = FOCUS_POINTS

const EASE = [0.22, 1, 0.36, 1]
const containerV = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.04 } },
}
const itemV = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0, transition: { duration: 0.75, ease: EASE } },
}

function Group({ group }: { group: ResumeGroup }) {
  const heading = group.link ? (
    <a className="about-link" href={group.link} target="_blank" rel="noopener noreferrer">
      {group.heading}
    </a>
  ) : (
    <span>{group.heading}</span>
  )

  return (
    <motion.div className="tl-group" variants={itemV}>
      <div className="tl-group-head">
        {group.logoImg && (
          <span className="tl-group-logo">
            <img src={group.logoImg} alt={group.heading || ''} loading="lazy" />
          </span>
        )}
        {heading}
        {group.sub && <span className="tl-group-sub">{group.sub}</span>}
      </div>
      {group.items && (
        <ul className="tl-points">
          {group.items.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ul>
      )}
      {group.links && (
        <div className="tl-logos">
          {group.links.map((l) => {
            const Icon = SOCIAL_ICONS[l.id as keyof typeof SOCIAL_ICONS]
            if (!Icon) return null
            return (
              <a
                key={l.id}
                className="tl-logo"
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={l.label}
                title={l.label}
              >
                <Icon />
              </a>
            )
          })}
        </div>
      )}
    </motion.div>
  )
}

function Entry({ entry, index }: { entry: ResumeEntry; index: number }) {
  return (
    <motion.div
      className="tl-entry"
      data-point={POINT_ORDER[index]}
      variants={containerV}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '-12% 0px -12% 0px' }}
    >
      <motion.span className="tl-dot" variants={itemV} aria-hidden="true" />
      <div className="tl-body">
        <motion.div className="tl-period" variants={itemV}>
          {entry.period}
        </motion.div>
        <motion.div className="tl-head" variants={itemV}>
          {entry.logo && (
            <span className="tl-logo-chip">
              <img src={entry.logo.src} alt={entry.logo.alt} loading="lazy" />
            </span>
          )}
          <h3 className="tl-place">{entry.place}</h3>
        </motion.div>
        {entry.role && (
          <motion.div className="tl-role" variants={itemV}>
            {entry.role}
          </motion.div>
        )}
        {entry.points && (
          <motion.ul className="tl-points" variants={itemV}>
            {entry.points.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </motion.ul>
        )}
        {entry.groups && entry.groups.map((g, i) => <Group key={i} group={g} />)}
      </div>
    </motion.div>
  )
}

export default function Resume() {
  const data = RESUME
  return (
    <section className="resume">
      <motion.h2
        className="resume-title"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-10% 0px' }}
        transition={{ duration: 0.7, ease: EASE }}
      >
        {data.title}
      </motion.h2>
      <div className="timeline">
        {data.entries.map((e, i) => (
          <Entry key={i} entry={e} index={i} />
        ))}
      </div>
    </section>
  )
}
