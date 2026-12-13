import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'material-symbols'
import './tailwind.css'
import './design-system.css'
// import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
