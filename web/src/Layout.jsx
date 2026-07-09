import Nav from './Nav'

export default function Layout({ children }) {
  return (
    <div style={{ minHeight: '100vh', background: '#fafafa' }}>
      <Nav />
      <main style={{
        maxWidth: '1200px',
        margin: '0 auto',
        padding: '40px 24px 80px',
      }}>
        {children}
      </main>
    </div>
  )
}
