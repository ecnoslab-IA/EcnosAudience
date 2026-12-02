import { useState, type FormEvent } from 'react'
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import ecnosIcon from '../assets/ecnos-icone.png'

interface LoginViewProps {
  onBackToLanding?: () => void
}

export function LoginView({ onBackToLanding }: LoginViewProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    setLoading(false)
    if (authErr) {
      setError('E-mail ou senha inválidos. Verifique suas credenciais ou contate o administrador.')
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F6F2] px-4">
      <div className="w-full max-w-md">
        {onBackToLanding && (
          <button
            type="button"
            onClick={onBackToLanding}
            className="pressable mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#525B6C] hover:text-[#0B1220] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar para a apresentação</span>
          </button>
        )}

        <div className="w-full bg-white border border-[#0B1220]/12 rounded-2xl shadow-sm p-8">
        <div className="flex items-center gap-3 mb-6">
          <img
            src={ecnosIcon}
            alt="Ecnos"
            className="h-10 w-10 rounded-xl object-contain bg-slate-900 p-1"
          />
          <div>
            <h1 className="text-lg font-semibold text-slate-900">EcnosAudience</h1>
            <p className="text-xs text-slate-500">Inteligência Comercial & Resgate no WhatsApp</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">E-mail corporativo</label>
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="nome@empresa.com.br"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Senha</label>
            <input
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="pressable w-full rounded-lg bg-[#0B1220] text-white py-2.5 text-sm font-medium hover:bg-[#172136] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {loading ? 'Entrando...' : 'Entrar com segurança'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p>
            Acesso isolado por empresa (RLS) e em conformidade com a <strong>LGPD (Lei nº 13.709/2018)</strong>.
            Este aplicativo opera em modo <strong>100% passivo</strong> e nunca dispara mensagens automáticas.
          </p>
        </div>
        </div>
      </div>
    </div>
  )
}
