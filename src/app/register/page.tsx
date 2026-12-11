'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import Link from 'next/link'
import { Mail, Phone, AlertCircle, CheckCircle2 } from 'lucide-react'

const GMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i
const PH_MOBILE_REGEX = /^09\d{9}$/

const COMMON_TYPOS: Record<string, string> = {
  'gmal.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gamil.com': 'gmail.com',
}

export default function RegisterPage() {
  const [authMethod, setAuthMethod] = useState<'gmail' | 'phone'>('gmail')
  const [email, setEmail] = useState('')
  const [confirmEmail, setConfirmEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [loading, setLoading] = useState(false)
  const [fbLoading, setFbLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const router = useRouter()

  const [maxBirthDate, setMaxBirthDate] = useState('')
  const minBirthDate = '1900-01-01'

  useEffect(() => {
    const today = new Date()
    const maxAllowedDate = new Date(
      today.getFullYear() - 10,
      today.getMonth(),
      today.getDate()
    )
    setMaxBirthDate(maxAllowedDate.toISOString().split('T')[0])
  }, [])

  const validateGmail = (rawEmail: string): string | null => {
    const trimmed = rawEmail.trim().toLowerCase()
    if (!trimmed.includes('@')) {
      return 'Please enter a valid Gmail address (e.g., juandelacruz@gmail.com).'
    }
    const [localPart, domain] = trimmed.split('@')
    if (domain && COMMON_TYPOS[domain]) {
      return `Did you mean "${localPart}@${COMMON_TYPOS[domain]}"? Please fix the typo in your Gmail address.`
    }
    if (!GMAIL_REGEX.test(trimmed)) {
      return 'Only valid @gmail.com addresses are accepted for Gmail registration (e.g., name@gmail.com).'
    }
    return null
  }

  const handleFacebookSignUp = async () => {
    setError(null)
    setFbLoading(true)
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'facebook',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    })
    if (oauthError) {
      setError(
        'Facebook login is not enabled in Supabase Auth Providers yet. Please register using Gmail or your 09 Mobile Number.'
      )
      setFbLoading(false)
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const cleanName = fullName.trim()
    if (cleanName.length < 2 || /\d/.test(cleanName)) {
      setError('Please enter your real full name (letters only).')
      return
    }

    if (!birthDate) {
      setError('Please enter your date of birth.')
      return
    }

    const selectedDate = new Date(`${birthDate}T00:00:00`)
    const minAgeCutoff = new Date()
    minAgeCutoff.setHours(23, 59, 59, 999)
    minAgeCutoff.setFullYear(minAgeCutoff.getFullYear() - 10)

    if (
      Number.isNaN(selectedDate.getTime()) ||
      selectedDate > minAgeCutoff ||
      birthDate < minBirthDate
    ) {
      setError(
        'Invalid date of birth. Resident must be at least 10 years old (no future years like 2027).'
      )
      return
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }

    if (authMethod === 'gmail') {
      const gmailError = validateGmail(email)
      if (gmailError) {
        setError(gmailError)
        return
      }
      if (email.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()) {
        setError('Gmail addresses do not match. Please re-type your Gmail carefully.')
        return
      }
    } else {
      if (!PH_MOBILE_REGEX.test(phone)) {
        setError('Please enter a valid 11-digit Philippine mobile number starting with 09.')
        return
      }
    }

    setLoading(true)

    if (authMethod === 'gmail') {
      const cleanEmail = email.trim().toLowerCase()
      const { data, error: authError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            full_name: cleanName,
            fullname: cleanName,
            birthday: birthDate,
          },
        },
      })

      if (authError) {
        setError(authError.message)
        setLoading(false)
        return
      }

      // Sync birthday into profiles immediately if row exists
      if (data.user) {
        await supabase
          .from('profiles')
          .update({
            fullname: cleanName,
            birthday: birthDate,
          })
          .eq('id', data.user.id)
      }

      setSuccess(
        data.session
          ? 'Account created! Redirecting to login...'
          : `Verification link sent to ${cleanEmail}! Please check your Gmail inbox before logging in.`
      )
    } else {
      // Register using Philippine Mobile Number (09XXXXXXXXX)
      const formattedPhone = `+63${phone.slice(1)}`
      const { data, error: phoneError } = await supabase.auth.signUp({
        phone: formattedPhone,
        password,
        options: {
          data: {
            full_name: cleanName,
            fullname: cleanName,
            birthday: birthDate,
            contact: phone,
          },
        },
      })

      if (phoneError) {
        setError(
          phoneError.message.includes('Phone')
            ? 'SMS OTP provider is not configured in Supabase yet. Please register using Gmail instead.'
            : phoneError.message
        )
        setLoading(false)
        return
      }

      if (data.user) {
        await supabase
          .from('profiles')
          .update({
            fullname: cleanName,
            birthday: birthDate,
            contact: phone,
          })
          .eq('id', data.user.id)
      }

      setSuccess('Mobile account created! Redirecting to login...')
    }

    setLoading(false)
    setTimeout(() => {
      router.push('/login')
    }, 2500)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-md border border-gray-200">
        <h2 className="text-2xl font-bold text-center text-gray-800 mb-1">
          Create a LamionLink Account
        </h2>
        <p className="text-xs text-center text-gray-500 mb-5">
          Barangay Lamion Resident Portal • Bongao, Tawi-Tawi
        </p>

        {/* Registration Method Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => {
              setAuthMethod('gmail')
              setError(null)
            }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
              authMethod === 'gmail'
                ? 'bg-[#0A3A2A] text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Mail className="w-3.5 h-3.5" /> Gmail Account
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMethod('phone')
              setError(null)
            }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
              authMethod === 'phone'
                ? 'bg-[#0A3A2A] text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Phone className="w-3.5 h-3.5" /> Mobile (09...)
          </button>
        </div>

        {error && (
          <div className="bg-red-50 text-red-700 p-3 rounded-xl mb-4 text-xs border border-red-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="bg-green-50 text-green-800 p-3 rounded-xl mb-4 text-xs font-semibold border border-green-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-green-600" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value.replace(/[0-9]/g, ''))}
              className="block w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
              placeholder="Juan Dela Cruz"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Date of Birth <span className="text-gray-400 font-normal">(Must be 10+ years old)</span>
            </label>
            <input
              type="date"
              required
              value={birthDate}
              min={minBirthDate}
              max={maxBirthDate || undefined}
              onChange={(e) => setBirthDate(e.target.value)}
              className="block w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
            />
          </div>

          {authMethod === 'gmail' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Gmail Address <span className="text-gray-400 font-normal">(@gmail.com only)</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                  placeholder="juandelacruz@gmail.com"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Confirm Gmail Address
                </label>
                <input
                  type="email"
                  required
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                  onPaste={(e) => e.preventDefault()}
                  className={`block w-full px-3 py-2 border rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none ${
                    confirmEmail &&
                    email.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()
                      ? 'border-red-400 bg-red-50/40'
                      : 'border-gray-300'
                  }`}
                  placeholder="Re-type your @gmail.com address"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Philippine Mobile Number <span className="text-gray-400 font-normal">(11 digits)</span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                required
                maxLength={11}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                className="block w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                placeholder="09171234567"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="block w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
              placeholder="At least 6 characters"
            />
          </div>

          <button
            type="submit"
            disabled={loading || Boolean(success)}
            className="w-full bg-[#0A3A2A] text-white py-2.5 px-4 rounded-xl hover:bg-[#155A43] disabled:opacity-50 font-semibold text-sm mt-2 transition-colors"
          >
            {loading ? 'Creating account...' : 'Register Account'}
          </button>
        </form>

        {/* Divider & Facebook Option */}
        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white px-3 text-gray-400">or continue with</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleFacebookSignUp}
          disabled={fbLoading}
          className="w-full flex items-center justify-center gap-2 bg-[#1877F2] hover:bg-[#166FE5] text-white py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
        >
          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z" />
          </svg>
          {fbLoading ? 'Connecting to Facebook...' : 'Continue with Facebook'}
        </button>

        <p className="mt-5 text-center text-xs text-gray-600">
          Already have an account?{' '}
          <Link href="/login" className="text-[#0A3A2A] font-semibold hover:underline">
            Login here
          </Link>
        </p>
      </div>
    </div>
  )
}