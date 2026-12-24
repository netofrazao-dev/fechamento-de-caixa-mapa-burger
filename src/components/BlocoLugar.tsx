import { useContext, type ReactNode } from 'react'
import { DestinoContext, idDoLugar, type Lugar } from '../lib/destino'

/** Bloco para onde dá para pular a partir da aba Enviar: fica destacado por um instante ao chegar nele. */
export default function BlocoLugar({ lugar, children }: { lugar: Lugar; children: ReactNode }) {
  const aqui = useContext(DestinoContext)?.lugar === lugar
  return (
    <div
      id={idDoLugar(lugar)}
      className={`scroll-mt-28 rounded-2xl transition-shadow duration-500 lg:scroll-mt-3 ${aqui ? 'ring-2 ring-marca-500 ring-offset-2 ring-offset-[#e3e6eb] dark:ring-offset-gray-950' : ''}`}
    >
      {children}
    </div>
  )
}
