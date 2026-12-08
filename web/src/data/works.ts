// 作品集数据（双语）。4 大板块 → 点击展开作品详情。
// 纯数据驱动：增删板块 / 作品只改本文件，Works.jsx 仅负责渲染。

export interface WorkListItem {
  name: string
  meta?: string
  tags?: string[]
  link?: string
  slug?: string
}

export interface WorkGroup {
  heading: string
  items: string[]
}

export interface WorkSection {
  id: string
  no: string
  title: string
  tagline: string
  items?: WorkListItem[]
  groups?: WorkGroup[]
  awards?: string[]
  footer?: string
}

export interface WorksData {
  title: string
  closeLabel: string
  openLabel: string
  hint: string
  awardsLabel: string
  visitLabel: string
  detailPlaceholder: string
  phImageLabel: string
  phButtonLabel: string
  countLabel: (n: number) => string
  sections: WorkSection[]
}

export const WORKS: WorksData = {
  title: 'Featured Works & Skills',
  closeLabel: 'Back',
  openLabel: 'View Details',
  hint: 'Keep scrolling',
  awardsLabel: 'Highlights',
  visitLabel: 'Visit Project',
  detailPlaceholder: 'Project description and technical breakdown.',
  phImageLabel: 'Project Preview',
  phButtonLabel: 'View GitHub',
  countLabel: (n) => `${n} items`,
  sections: [
      {
        id: 'projects',
        no: '01',
        title: 'Projects',
        tagline: 'AI, Full-Stack, SQL & Analytics Repositories',
        items: [
          {
            name: 'Hisab AI',
            meta: 'Sep 2026 – Oct 2026',
            tags: ['Python', 'Node.js', 'SQLite', 'AI Integration'],
            slug: 'hisab-ai',
            link: 'https://github.com/guvvadimanohar-ux/hisab',
          },
          {
            name: 'Smart Campus Buddy',
            meta: 'Dec 2025 – May 2026',
            tags: ['HTML', 'Node.js', 'Express.js', 'MongoDB'],
            slug: 'smart-campus-buddy',
            link: 'https://github.com/guvvadimanohar-ux/smart-campus-buddy',
          },
          {
            name: 'CodeImpact AI',
            meta: 'Impact Analyzer',
            tags: ['FastAPI', 'Python AST', 'React', 'Groq'],
            slug: 'codeimpact-ai',
            link: 'https://github.com/guvvadimanohar-ux/CodeImpact-AI',
          },
          {
            name: 'AI Engineering Lab (guvv-ai-eng)',
            meta: '7-Week Lab',
            tags: ['Python', 'LangGraph', 'RAG', 'MCP'],
            slug: 'guvv-ai-eng',
            link: 'https://github.com/guvvadimanohar-ux/guvv-ai-eng',
          },
          {
            name: 'Smart Delivery Analytics (SDA)',
            meta: 'SQL & BI',
            tags: ['SQL', 'EDA', 'Stored Procedures', 'Excel'],
            slug: 'smart-delivery-analytics',
            link: 'https://github.com/guvvadimanohar-ux/SDA',
          },
          {
            name: 'Banking Management System',
            meta: 'Database & SQL',
            tags: ['SQL', 'ER Schema', 'Reporting', 'Excel'],
            slug: 'banking-management-system',
            link: 'https://github.com/guvvadimanohar-ux/BankingManagmentSystem',
          },
        ],
        footer: 'Python · SQL · Node.js · FastAPI · LangGraph · SQLite · MongoDB',
      },
      {
        id: 'analytics',
        no: '02',
        title: 'Internship',
        tagline: 'Data Analyst Intern (AI) · Kulture Hire',
        items: [
          {
            name: 'Gen Z Workplace Expectations Research',
            meta: 'July 2026 – August 2026',
            tags: ['Google Forms', 'EDA', 'MySQL', 'Kulture Hire'],
            slug: 'kulture-hire-analytics',
          },
          {
            name: 'Executive Power BI & Excel Dashboards',
            meta: 'Kulture Hire · Hyderabad',
            tags: ['Power BI', 'Excel', 'MySQL'],
            slug: 'powerbi-dashboards',
          },
        ],
        footer: 'Python · SQL · MySQL · Excel · Power BI · Google Forms',
      },
      {
        id: 'skills',
        no: '03',
        title: 'Technical Skills',
        tagline: 'Languages · AI/GenAI · Databases · Tools',
        groups: [
          {
            heading: 'Programming & Frontend',
            items: ['Python, C, SQL', 'HTML, CSS'],
          },
          {
            heading: 'Backend & AI / GenAI',
            items: ['Node.js, REST APIs, LLM API Integration', 'Generative AI, LLMs, RAG, Prompt Engineering, AI Agents'],
          },
          {
            heading: 'Databases & Vector Stores',
            items: ['MySQL, SQLite, MongoDB, Qdrant'],
          },
          {
            heading: 'Tools, Libraries & Core',
            items: [
              'Git, GitHub, Excel, Linux, Claude Code, Power BI',
              'LangGraph, Pydantic, Numpy',
              'OOP, DBMS · Problem-Solving, Communication',
            ],
          },
        ],
        footer: 'Generative AI · AI/ML · Data Science · Backend & Databases',
      },
      {
        id: 'credentials',
        no: '04',
        title: 'Certifications',
        tagline: 'Verified Credentials',
        items: [
          {
            name: 'Python for Everybody – Coursera',
            meta: 'Coursera',
            tags: ['Python', 'SQLite'],
            slug: 'python-coursera',
          },
          {
            name: 'SQL (Intermediate) – HackerRank',
            meta: 'HackerRank',
            tags: ['SQL', 'Queries'],
            slug: 'sql-hackerrank',
          },
          {
            name: 'Introduction to Generative AI – Google Cloud',
            meta: 'Google Cloud',
            tags: ['Generative AI', 'LLMs'],
            slug: 'intro-genai-google',
          },
          {
            name: 'AI Fundamentals – IBM SkillsBuild',
            meta: 'IBM SkillsBuild',
            tags: ['AI', 'ML'],
            slug: 'ai-fundamentals-ibm',
          },
        ],
        footer: 'Coursera · HackerRank · Google Cloud · IBM SkillsBuild',
      },
  ],
}

// 板块配图（横向画廊每张卡片左侧的整高封面）。放到 public/works/covers/ 下。
export const SECTION_COVERS: Record<string, string> = {
  projects: `${import.meta.env.BASE_URL}works/covers/projects.jpg`,
  analytics: `${import.meta.env.BASE_URL}works/covers/internship.jpg`,
  skills: `${import.meta.env.BASE_URL}works/covers/skills.jpg`,
  credentials: `${import.meta.env.BASE_URL}works/covers/certifications.jpg`,
}

// 统计一个板块的作品数（items 或 groups 求和），用于索引行 hover 显示
export function sectionCount(section: WorkSection): number {
  if (section.items) return section.items.length
  if (section.groups) return section.groups.reduce((n, g) => n + g.items.length, 0)
  return 0
}
