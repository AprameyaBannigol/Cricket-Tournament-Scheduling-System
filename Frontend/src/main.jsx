import { StrictMode, Component } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import './index.css'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { applyTheme, getSavedTheme } from './theme'

// Shows a readable message instead of a blank page if a component crashes while rendering.
class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('TournamentHub crashed while rendering:', error, errorInfo)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="crash-screen">
          <h1>Something went wrong</h1>
          <p>{this.state.error.message || 'The page could not be displayed.'}</p>
          <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>
            Reload the page
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

// Apply the saved theme before the first render so the page does not flash.
applyTheme(getSavedTheme())
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (getSavedTheme() === 'system') applyTheme('system')
})

// Everything under /demo runs the browser-only demo workspace instead of the live API.
const isDemo = /^\/demo(?:\/|$)/.test(window.location.pathname)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      {/* reducedMotion="user" turns off movement for people who ask their OS to reduce motion */}
      <MotionConfig reducedMotion="user">
        <BrowserRouter basename={isDemo ? '/demo' : '/'}>
          {isDemo ? <App demo /> : <AuthProvider><App /></AuthProvider>}
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  </StrictMode>,
)
