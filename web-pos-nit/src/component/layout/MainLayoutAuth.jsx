import { Outlet } from 'react-router-dom'
import "./MainLayoutAuth.css"

function MainLayoutAuth() {
  return (
    <div className="auth-layout">
      <section className="auth-showcase" aria-label="NACHAK TECH">
        <div className="auth-brand" style={{ position: "relative", top: "-35px" ,right: "-20px"}}>
          <div className="auth-logo" aria-hidden="true">
            <svg viewBox="0 0 36 36" role="img">
              <polygon points="10.5,13.5 13.5,11.7 13.5,22 10.5,20.3" fill="#ffffff" />
              <polygon points="13.5,11.7 16.5,13.5 16.5,17 13.5,15.2" fill="rgba(255,255,255,0.68)" />
              <polygon points="16.5,10.2 19.5,8.4 19.5,18.7 16.5,17" fill="#ffffff" />
              <polygon points="19.5,8.4 22.5,10.2 22.5,13.7 19.5,11.9" fill="rgba(255,255,255,0.68)" />
              <polygon points="22.5,6.9 25.5,5.1 25.5,15.4 22.5,13.7" fill="#ffffff" />
              <text
                x="18"
                y="28"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="4.6"
                fontWeight="700"
                letterSpacing="0.55"
                fontFamily="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
              >
                NACHAK
              </text>
              <rect x="11" y="30.2" width="14" height="0.85" rx="0.4" fill="rgba(255,255,255,0.75)" />
            </svg>
          </div>
          <span className="auth-brand-name" style={{ top: "0" }}>NACHAK TECH</span>
        </div>

        <div className="auth-welcome" style={{ position: "relative", top: "-35px" ,right: "-20px"}}>
          <h2>Welcome back.</h2>
          <p>Centralize your business operations in one platform.</p>
        </div>

        <p className="auth-copyright" style={{ position: "relative", top: "-5px" ,right: "-20px"}}>&copy; 2026 NACHAK TECH</p>
      </section>

      <main className="auth-content">
        <Outlet />
      </main>
    </div>
  )
}

export default MainLayoutAuth