import { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import { ParakhMark } from '../components/common/ParakhLogo'
import { useAuth } from '../context/AuthContext'

const COMMON_WEAK_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
  'qwerty12', 'qwerty123', 'abc12345', 'admin123', 'welcome1', 'letmein1',
  'iloveyou1', 'parakh123', '00000000', '11111111', 'aaaaaaaa',
])

function hasPredictablePattern(password) {
  if (!password) return false
  const lower = password.toLowerCase()
  if (COMMON_WEAK_PASSWORDS.has(lower)) return true
  if (/^(.)\1+$/.test(password)) return true
  if (/(.)\1{3,}/.test(password)) return true
  if (/(?:012345|123456|234567|345678|456789|abcdef|qwerty)/i.test(password) && password.length < 12) {
    return true
  }
  return false
}

function validateRegistrationPassword(password) {
  if (!password) return 'Password is required.'
  if (password.length < 8) return 'Password must be at least 8 characters long.'
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.'
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return 'This password is too common. Please choose a more unique password.'
  }
  if (/^(.)\1+$/.test(password)) {
    return 'Password cannot consist of a single repeated character.'
  }
  if (/(?:012345|123456|234567|345678|456789|abcdef|qwerty)/i.test(password) && password.length < 12) {
    return 'Avoid predictable sequences like "123456" or "abcdef" in short passwords.'
  }
  return null
}

function evaluatePasswordStrength(password) {
  if (!password) return null

  const hasMinLen = password.length >= 8
  const hasLetter = /[a-zA-Z]/.test(password)
  const hasNumber = /[0-9]/.test(password)
  const hasUpperAndLower = /[a-z]/.test(password) && /[A-Z]/.test(password)
  const hasSymbol = /[^a-zA-Z0-9]/.test(password)
  const predictable = hasPredictablePattern(password)

  if (!hasMinLen || !hasLetter || !hasNumber || predictable) {
    return {
      level: 'Weak',
      bars: 1,
      textClass: 'text-red-600',
      barClass: 'bg-red-500',
      hint: predictable
        ? 'Avoid common words or predictable sequences'
        : 'Use 8+ characters with a letter and a number',
    }
  }

  const isStrong =
    (password.length >= 12 && (hasUpperAndLower || hasSymbol)) ||
    (password.length >= 10 && hasUpperAndLower && hasSymbol)

  if (isStrong) {
    return {
      level: 'Strong',
      bars: 3,
      textClass: 'text-brand-700',
      barClass: 'bg-brand-500',
      hint: 'Strong length and unpredictability',
    }
  }

  return {
    level: 'Medium',
    bars: 2,
    textClass: 'text-amber-700',
    barClass: 'bg-amber-500',
    hint: 'Add length (12+ chars) or symbols to make it stronger',
  }
}

function EyeIcon({ visible }) {
  return visible ? (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
    </svg>
  ) : (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  )
}

function AuthPage({ initialMode = 'signin' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn, signUp } = useAuth()

  const [mode, setMode] = useState(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setMode(initialMode)
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
    setError('')
  }, [initialMode])

  const redirectTo = location.state?.from || '/'

  const strength = useMemo(
    () => (mode === 'signup' ? evaluatePasswordStrength(password) : null),
    [mode, password]
  )

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword

  function handleModeSwitch(nextMode) {
    setMode(nextMode)
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
    setError('')
    navigate(nextMode === 'signup' ? '/signup' : '/signin', {
      replace: true,
      state: location.state,
    })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setError('')

    if (mode === 'signup') {
      const passwordErr = validateRegistrationPassword(password)
      if (passwordErr) {
        setError(passwordErr)
        return
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter your confirmation password.')
        return
      }
    }

    setSubmitting(true)

    try {
      if (mode === 'signup') {
        await signUp({ name: name.trim(), email: email.trim(), password })
      } else {
        await signIn({ email: email.trim(), password })
      }
      navigate(redirectTo, { replace: true })
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Authentication failed. Please try again.'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const inputClass =
    'w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-600 focus:bg-white transition-all'

  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow flex items-center justify-center px-4 sm:px-6 py-10 sm:py-14">
        <div className="w-full max-w-[440px] bg-white rounded-3xl border border-brand-900/10 shadow-card p-7 sm:p-9 animate-slide-up">
          {/* Header */}
          <div className="text-center mb-6">
            <div className="flex justify-center mb-3">
              <ParakhMark size={44} />
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 border border-brand-200/80 text-brand-900 text-[11px] font-semibold uppercase tracking-widest mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
              {mode === 'signup' ? 'Create Account' : 'Welcome Back'}
            </div>
            <h1 className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight">
              {mode === 'signup' ? 'Join PARAKH' : 'Sign in to PARAKH'}
            </h1>
            <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
              {mode === 'signup'
                ? 'Save your skin profile, preferences, and product reports.'
                : 'Sign in to access your personalized reports and history.'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/70 mb-6">
            <button
              type="button"
              onClick={() => handleModeSwitch('signin')}
              className={`py-2 rounded-lg text-xs font-bold transition-all ${
                mode === 'signin'
                  ? 'bg-white text-brand-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('signup')}
              className={`py-2 rounded-lg text-xs font-bold transition-all ${
                mode === 'signup'
                  ? 'bg-white text-brand-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium leading-relaxed">
              <svg className="w-4 h-4 shrink-0 mt-0.5 text-red-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Aayushi Sharma"
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'signup' ? 8 : undefined}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? '8+ chars with a letter & number' : 'Enter your password'}
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 transition-colors"
                >
                  <EyeIcon visible={showPassword} />
                </button>
              </div>

              {/* Contextual Password Strength Indicator (Sign Up only) */}
              {mode === 'signup' && (
                <div className="mt-2 space-y-1.5">
                  {strength ? (
                    <>
                      <div className="flex items-center gap-2">
                        <div className="grid grid-cols-3 gap-1.5 flex-1">
                          {[1, 2, 3].map(idx => (
                            <span
                              key={idx}
                              className={`h-1.5 rounded-full transition-colors ${
                                idx <= strength.bars ? strength.barClass : 'bg-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className={`text-[11px] font-bold shrink-0 ${strength.textClass}`}>
                          {strength.level}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">{strength.hint}</p>
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      Use at least 8 characters including a letter and a number.
                    </p>
                  )}
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(v => !v)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 transition-colors"
                  >
                    <EyeIcon visible={showConfirmPassword} />
                  </button>
                </div>
                {passwordsMatch && (
                  <p className="mt-1.5 text-[11px] font-semibold text-brand-700">
                    ✓ Passwords match
                  </p>
                )}
                {passwordsMismatch && (
                  <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                    Passwords do not match
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full btn-primary py-3 text-sm mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting
                ? 'Please wait…'
                : mode === 'signup' ? 'Create Account' : 'Sign In'}
              {!submitting && (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-500">
              Want to try without an account?{' '}
              <Link to="/analyze" className="text-brand-700 font-semibold hover:text-brand-900 hover:underline">
                Continue as guest →
              </Link>
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default AuthPage
