import { Outlet } from 'react-router-dom'
import "./MainLayoutAuth.css"

function MainLayoutAuth() {
  return (
    <div className="auth-layout">
      <section className="auth-showcase" aria-label="C|S">
        <div className="auth-brand" style={{ position: "relative", top: "-35px" ,right: "-20px"}}>
          <div className="auth-logo" aria-hidden="true">
            <svg viewBox="0 0 40 40" role="img">
              <path d="M10 10h20v20H10z" />
              <path d="M15 14v12M15 14l10 12M25 14v12" />
            </svg>
          </div>
          <span className="auth-brand-name" style={{ top: "0" }}>C|S</span>
        </div>

        <div className="auth-welcome" style={{ position: "relative", top: "-35px" ,right: "-20px"}}>
          <h2>Welcome back.</h2>
          <p>Centralize your business operations in one platform.</p>
        </div>

        <p className="auth-copyright" style={{ position: "relative", top: "-5px" ,right: "-20px"}}>&copy; 2026 C|S</p>
      </section>

      <main className="auth-content">
        <Outlet />
      </main>
    </div>
  )
}

export default MainLayoutAuth