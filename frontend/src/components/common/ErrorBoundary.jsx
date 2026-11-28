import React from 'react'

/**
 * ErrorBoundary — React error boundary for PARAKH (Phase 9)
 * Catches unhandled JavaScript render errors in child components and prevents
 * blank white screens, providing user-friendly recovery options.
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary] Caught render error:', error, errorInfo)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
    window.location.href = '/'
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null })
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 text-slate-800">
          <div className="w-full max-w-md bg-white rounded-3xl border border-red-100 shadow-card p-8 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-500 text-2xl">
              ⚠️
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Something went wrong</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                An unexpected display error occurred. Your previously saved reports and data remain safe.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                onClick={this.handleReload}
                className="btn-primary text-xs py-2.5 flex-1"
              >
                Reload Page
              </button>
              <button
                onClick={this.handleReset}
                className="btn-secondary text-xs py-2.5 flex-1"
              >
                Go to Home
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
