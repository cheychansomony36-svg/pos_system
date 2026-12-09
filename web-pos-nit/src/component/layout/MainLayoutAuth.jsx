import { Outlet } from 'react-router-dom'
import "./MainLayoutAuth.css"

function MainLayoutAuth() {
  return (
     <div className="auth-layout">
        <header className="auth-header">
          {/* <img className="auth-logo" src={Logo} alt="NIT POS-SYSTEM logo" /> */}
          <div className="auth-brand">
            <div className="auth-brand-name">C|S</div>
            {/* <div className="auth-brand-description">Computer &amp; Phone Shop</div> */}
          </div>
        </header>
        <main className="auth-content">
            <Outlet />
        </main>
    </div>
  )
}

export default MainLayoutAuth