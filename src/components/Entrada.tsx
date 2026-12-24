import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'

/** Peças das telas de quem ainda não entrou: entrar, pedir o link e criar a senha nova. */

/** O logo, o título e um cartão no meio da tela. */
export function TelaEntrada({ titulo, subtitulo, rodape, children }: { titulo: string; subtitulo: string; rodape?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <header className="flex flex-col items-center gap-3 text-center">
          <img src="/logo-pequeno.jpg" alt="" className="h-20 w-20 rounded-full object-cover shadow-sm ring-4 ring-marca-500/25" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">{titulo}</h1>
            <p className="text-sm text-gray-600 dark:text-gray-300">{subtitulo}</p>
          </div>
        </header>
        <div className="cartao space-y-4 p-5">{children}</div>
        {rodape && <p className="text-center text-xs text-gray-600 dark:text-gray-400">{rodape}</p>}
      </div>
    </main>
  )
}

type PropsCampo = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'className'> & {
  rotulo: string
  value: string
  onChange: (valor: string) => void
}

const ROTULO = 'block text-[13px] font-medium text-gray-600 dark:text-gray-300'
// Letra de 16px: o iPhone não aproxima a tela ao tocar no campo.
const CAMPO = 'campo min-h-12 rounded-xl! px-3.5! text-base!'

export function CampoEmail({ rotulo, onChange, ...resto }: PropsCampo) {
  return (
    <label className="block space-y-1.5">
      <span className={ROTULO}>{rotulo}</span>
      <input
        type="email"
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        {...resto}
        className={CAMPO}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

/** Senha com o olhinho para conferir o que digitou. `children` aparece embaixo (ex.: a força da senha). */
export function CampoSenha({ rotulo, onChange, children, ...resto }: PropsCampo & { children?: ReactNode }) {
  const [ver, setVer] = useState(false)
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={ROTULO}>
        {rotulo}
      </label>
      <div className="relative">
        <input id={id} type={ver ? 'text' : 'password'} required {...resto} className={`${CAMPO} pr-12!`} onChange={(e) => onChange(e.target.value)} />
        <button
          type="button"
          onClick={() => setVer((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100"
          aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}
        >
          {ver ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {children}
    </div>
  )
}
