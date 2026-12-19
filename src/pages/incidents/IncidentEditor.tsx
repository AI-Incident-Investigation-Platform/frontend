import { useState } from 'react'
import { useAuthRequest } from '../../features/auth/useAuthRequest'
import { describeHttpError, HttpError } from '../../services/http/errors'
import { severities, type Changes, type IncidentRecord } from '../../services/incidentsApi'
import { Button, Select, TextInput } from '../../shared/ui/controls'
import { Panel } from '../../shared/ui/surfaces'
import { useIncidents, type Catalog } from './useIncidents'

type Props = {
  catalog: Catalog
  initial?: IncidentRecord
  close: () => void
  saved: (item: IncidentRecord) => void
  reconcile: () => void
}

export function IncidentEditor({ catalog, initial, close, saved, reconcile }: Props) {
  const { api } = useIncidents()
  const { run, pending } = useAuthRequest()
  const [base] = useState(initial)
  const [current, setCurrent] = useState(initial)
  const [message, setMessage] = useState('')
  const [blocked, setBlocked] = useState(false)
  const [services, setServices] = useState(initial?.services ?? [])
  const [detected] = useState(() => new Date().toISOString().slice(0, 16))

  async function submit(data: FormData) {
    const title = String(data.get('title')).trim()
    const severity = severities.find((item) => item === data.get('severity'))
    if (!title || !severity) return setMessage('Enter a title and select a severity.')
    const description = String(data.get('description')) || null
    const changes: Partial<Changes> = {}
    if (base?.title !== title) changes.title = title
    if (base?.severity !== severity) changes.severity = severity
    if (base?.description !== description) changes.description = description
    if (base?.services.join() !== services.join()) changes.service_ids = services
    if (!Object.keys(changes).length) return setMessage('No changes to save.')
    setMessage('')
    try {
      const result = await run('save', async (signal) => {
        try {
          return current ? await api.edit(current.id, current.version, changes, signal)
            : await api.create({ title, severity, description, service_ids: services },
              new Date(String(data.get('detected')) + 'Z').toISOString(), signal)
        } catch (error) {
          if (signal.aborted) return
          if (error instanceof HttpError && error.kind === 'http' && error.status !== 412 && (error.status ?? 0) < 500) throw error
          if (!current) {
            setBlocked(true)
            reconcile()
            setMessage('Creation could not be confirmed. Check the registry before starting again.')
            return
          }
          setBlocked(true)
          const latest = await api.detail(current.id, signal)
          if (signal.aborted) return
          setCurrent(latest)
          setMessage(describeHttpError(error, 'Check the latest revision before saving your draft again.'))
          setBlocked(false)
        }
      })
      if (result) saved(result)
    } catch (error) {
      setMessage(describeHttpError(error))
    }
  }

  return <Panel title={initial ? 'Edit incident' : 'New incident'}>
    <form className="project-body" onSubmit={(event) => {
      event.preventDefault()
      if (!pending && !blocked) void submit(new FormData(event.currentTarget))
    }}>
      {current && current !== base && <div>Revision {current.version} · {current.title} · {current.severity}
        <p>{current.description}</p>{current.services.join(', ')}</div>}
      <TextInput name="title" label="Title" defaultValue={base?.title} maxLength={300} required />
      <TextInput name="description" label="Description" defaultValue={base?.description ?? ''} />
      <Select name="severity" label="Severity" defaultValue={base?.severity ?? 'medium'}>
        {severities.map((level) => <option key={level}>{level}</option>)}
      </Select>
      {!base && <TextInput name="detected" label="Detected (UTC)" type="datetime-local" defaultValue={detected} required />}
      <fieldset className="incident-buttons"><legend>Affected services</legend>
        {catalog.items.map((service) => <label key={service.id}>
          <input type="checkbox" checked={services.includes(service.id)} onChange={(event) =>
            setServices(event.target.checked ? [...services, service.id] : services.filter((id) => id !== service.id))} />
          {service.name}
        </label>)}
        {services.filter((id) => !catalog.items.some((item) => item.id === id)).map((id) =>
          <Button key={id} onClick={() => setServices(services.filter((value) => value !== id))}>Remove {id}</Button>)}
        {catalog.more && <Button onClick={catalog.more}>More services</Button>}
        {!catalog.items.length && (catalog.loading ? 'Loading services…' : catalog.error ? 'Catalog unavailable' : 'No services')}
      </fieldset>
      {message && <div role="alert">{message}</div>}
      <div className="incident-buttons">
        <Button type="submit" variant="primary" disabled={!!pending || blocked}>{initial ? 'Save changes' : 'Create incident'}</Button>
        <Button disabled={!!pending} onClick={close}>Cancel</Button>
      </div>
    </form>
  </Panel>
}
