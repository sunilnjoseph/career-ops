import { Link, useLocation } from 'react-router-dom'

const LEFT_ITEMS = [
  { path: '/',        label: 'Pipeline' },
  { path: '/scan',    label: 'Scan'     },
  { path: '/reports', label: 'Reports'  },
  { path: '/resumes', label: 'Resumes'  },
]

const RIGHT_ITEMS = [
  { path: '/profile', label: 'Profile'  },
  { path: '/cv',      label: 'CV'       },
  { path: '/usage',   label: 'Usage'    },
]

const DIVIDER_AFTER = {
  left: ['/scan'],   // pipe after Scan
  right: ['/cv'],    // pipe after CV
}

export default function Nav() {
  const { pathname } = useLocation()

  const isActive = (itemPath) => {
    if (itemPath === '/') return pathname === '/'
    return pathname === itemPath || pathname.startsWith(itemPath + '/')
  }

  const navLink = (item) => {
    const active = isActive(item.path)
    return (
      <Link
        key={item.path}
        to={item.path}
        style={{
          padding: '5px 10px',
          borderRadius: '6px',
          fontSize: '13px',
          fontWeight: active ? 500 : 400,
          color: active ? '#000' : '#666',
          textDecoration: 'none',
          background: active ? '#f2f2f2' : 'transparent',
          transition: 'background 0.1s, color 0.1s',
          lineHeight: '20px',
        }}
        onMouseEnter={e => { if (!active) { e.target.style.background = '#f9f9f9'; e.target.style.color = '#333' } }}
        onMouseLeave={e => { if (!active) { e.target.style.background = 'transparent'; e.target.style.color = '#666' } }}
      >
        {item.label}
      </Link>
    )
  }

  const pipe = (key) => (
    <span key={key} style={{ color: '#d1d5db', fontSize: '13px', userSelect: 'none' }}>|</span>
  )

  const renderGroup = (items, dividerAfter) => {
    const els = []
    items.forEach((item, i) => {
      els.push(navLink(item))
      if (dividerAfter.includes(item.path)) els.push(pipe(`div-${i}`))
    })
    return els
  }

  return (
    <header style={{
      position: 'sticky',
      top: 0,
      zIndex: 100,
      background: '#fff',
      borderBottom: '1px solid #eaeaea',
    }}>
      <div style={{
        maxWidth: '1200px',
        margin: '0 auto',
        padding: '0 24px',
        height: '56px',
        display: 'flex',
        alignItems: 'center',
      }}>
        {/* Brand */}
        <Link to="/" style={{ textDecoration: 'none', marginRight: '24px' }}>
          <span style={{ fontWeight: 700, fontSize: '14px', letterSpacing: '-0.02em', color: '#000' }}>
            career-ops
          </span>
        </Link>

        {/* Left nav */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: '2px', flex: 1 }}>
          {renderGroup(LEFT_ITEMS, DIVIDER_AFTER.left)}
        </nav>

        {/* Right nav */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          {renderGroup(RIGHT_ITEMS, DIVIDER_AFTER.right)}
        </nav>
      </div>
    </header>
  )
}
