import { useEffect, useId, useRef, useState } from 'react'
import { CONSENT_EVENT, CONSENT_STORAGE_KEY, countConsentedVisit, readConsent, saveConsent, type ConsentState, type StorageChoice } from '../lib/consent'
import './consent.css'

function currentConsent(): ConsentState | null { return readConsent() }

type Notice = { operator: string; contact: string; enabled: boolean }
let notice: Promise<Notice | null> | undefined
function useNotice() {
  const [value, setValue] = useState<Notice | null>(null)
  useEffect(() => {
    notice ??= fetch('/api/v1/privacy', { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(response => response.ok ? response.json() : null).catch(() => null)
    void notice.then(setValue)
  }, [])
  return value
}

function TermsContent({ close, titleId }: { close?: () => void; titleId: string }) {
  const policy = useNotice()
  return <>
    <div className="terms-copy">
      <h2 id={titleId}>Términos, privacidad y cookies</h2>
      <p>Versión 2 · 21 de diciembre de 2026</p>
      <p><strong>Responsable y contacto.</strong> {policy?.operator && policy.contact
        ? <>{policy.operator} · {policy.contact}</>
        : 'Configuración local o sin datos del responsable.'}</p>
      <p><strong>Uso gratuito.</strong> Puedes buscar sin cuenta, sin publicidad y sin aceptar estadísticas. Las coincidencias ELS son exploratorias: no prueban predicciones, intención ni significación estadística.</p>
      <p><strong>Límites y uso aceptable.</strong> Las búsquedas procesan patrones de 3 a 25 letras, saltos de 1 a 10.000 y límites de resultados del servicio. No se permite atacar, saturar, automatizar abusivamente, eludir límites ni enviar datos personales de terceros.</p>
      <p><strong>Cuenta opcional.</strong> Guardamos el alias, un verificador de contraseña con sal, la versión de los términos aceptados y la fecha de aceptación. No pedimos correo ni ofrecemos recuperación. No compartas tu contraseña. Puedes eliminar desde Mi cuenta tus consultas o la cuenta completa, incluidos sus enlaces.</p>
      <p><strong>Privacidad y seguridad.</strong> El servidor procesa tus consultas para calcular los resultados. Solo guarda en tu biblioteca los parámetros que eliges guardar, hasta que los elimines. Usamos temporalmente la dirección IP para limitar el abuso. Podemos limitar solicitudes si el servicio se satura.</p>
      <p><strong>Publicaciones y comunidad.</strong> Una búsqueda publicada usa un enlace no listado. El historial de la comunidad es distinto: solo se aporta después de una confirmación explícita, se muestra sin alias y no publica tu historial local, enlaces privados ni búsquedas automáticamente. Otras personas podrían copiar un aporte o enlace aunque se retire; retirarlo impide nuevos accesos controlados por el servicio, pero no borra copias ya realizadas. No publiques datos personales, tokens, contraseñas, dirección de correo ni el historial completo.</p>
      <p><strong>Cookies y almacenamiento.</strong> Conservamos tu preferencia en este navegador hasta que la cambies o borres. Al iniciar sesión usamos una cookie necesaria, no accesible desde JavaScript, hasta cerrar sesión o durante siete días. Al aportar, valorar o moderar explícitamente en la comunidad, podemos usar un identificador de invitado necesario, también no accesible desde JavaScript, durante 90 días para evitar duplicados y abusos; puedes eliminarlo borrando los datos de este sitio en el mismo navegador. No usamos cookies de seguimiento.</p>
      <p><strong>Historial local.</strong> Solo se guarda automáticamente en este navegador si lo autorizas. La opción “Solo necesarias” detiene el almacenamiento persistente, pero no borra registros anteriores. Puedes cambiar la decisión en “Cambiar preferencias”. Para eliminar los registros locales borra los datos de este sitio en el navegador.</p>
      <p><strong>Estadísticas opcionales.</strong> Si las autorizas, contamos cada carga para conocer el uso del sitio. Calculamos el país aproximado en el servidor con una base local de DB-IP. Solo guardamos la red parcial (IPv4 /24 o IPv6 /48), la hora, el país, el origen general, el dispositivo y el navegador. No guardamos en estadísticas tu IP completa, el alias, enlaces, consultas, URL ni identificadores de seguimiento. Una red no identifica a una persona.</p>
      <p><strong>Acceso y plazos.</strong> El panel es privado del propietario. Se depuran los detalles al registrar o consultar visitas: siete días, hasta 10.000 registros. Los totales cubren 30 días. Los activos son redes con una visita en los últimos cinco minutos. El alojamiento y el proxy procesan las conexiones para servir y proteger el sitio. No vendemos tus datos.</p>
      <p><strong>Tus opciones.</strong> Retira el permiso en “Cambiar preferencias” para no contar nuevas visitas. El cambio no elimina las estadísticas previas. Puedes solicitar información, acceso, corrección, oposición, portabilidad o eliminación al contacto indicado, o avisar de un enlace abusivo. No envíes contraseñas. Las estadísticas no se vinculan con tu cuenta.</p>
    </div>
    {close && <button type="button" className="btn-secondary" onClick={close}>Cerrar</button>}
  </>
}

export function TermsButton() {
  const titleId = `${useId()}-terms-title`
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button type="button" className="consent-link" onClick={() => dialog.current?.showModal()}>Términos y privacidad</button>
    <dialog ref={dialog} className="terms-dialog" aria-labelledby={titleId}>
      <TermsContent titleId={titleId} close={() => dialog.current?.close()} />
    </dialog>
  </>
}

export default function Consent() {
  const [consent, setConsent] = useState<ConsentState | null>(currentConsent)
  const [open, setOpen] = useState(!consent)
  const [history, setHistory] = useState(consent?.storage === 'optional')
  const [analytics, setAnalytics] = useState(consent?.analytics ?? false)
  const policy = useNotice()
  useEffect(() => {
    if (consent?.analytics && policy?.enabled) countConsentedVisit()
  }, [consent, policy])

  useEffect(() => {
    const refresh = () => setConsent(currentConsent())
    const sync = (event: StorageEvent) => {
      if (event.key === CONSENT_STORAGE_KEY || event.key === null) window.dispatchEvent(new Event(CONSENT_EVENT))
    }
    window.addEventListener(CONSENT_EVENT, refresh)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CONSENT_EVENT, refresh)
      window.removeEventListener('storage', sync)
    }
  }, [])

  function choose(storage: StorageChoice, stats = false) {
    setConsent(saveConsent(storage, undefined, stats && !!policy?.enabled))
    setOpen(false)
  }

  if (!open && consent) return <div className="consent-status">
    <span>Historial: {consent.storage === 'optional' ? 'local' : 'temporal'} · Estadísticas: {consent.analytics && policy?.enabled ? 'sí' : 'no'}</span>
    <button type="button" className="consent-link" onClick={() => {
      setAnalytics(consent.analytics); setHistory(consent.storage === 'optional'); setOpen(true)
    }}>Cambiar preferencias</button>
    <TermsButton />
  </div>

  return <section className="consent-panel" aria-label="Preferencias de cookies">
    <div>
      <h2>Preferencias de cookies</h2>
      <p>La sesión usa una cookie necesaria. Puedes elegir el historial local y, por separado, estadísticas de visitas con país aproximado e IP parcial.</p>
      <div className="consent-settings">
        <label><input type="checkbox" checked={history} onChange={e => setHistory(e.target.checked)} /> Historial local</label>
        {policy?.enabled && <label><input type="checkbox" checked={analytics} onChange={e => setAnalytics(e.target.checked)} /> Estadísticas de visitas</label>}
        <button type="button" className="consent-link" onClick={() => choose(history ? 'optional' : 'necessary', analytics)}>Guardar selección</button>
      </div>
    </div>
    <div className="consent-actions">
      <button type="button" className="btn-secondary consent-choice" onClick={() => choose('necessary')}>Solo necesarias</button>
      <button type="button" className="btn-secondary consent-choice" onClick={() => choose('optional', true)}>Aceptar opcionales</button>
      <TermsButton />
    </div>
  </section>
}
