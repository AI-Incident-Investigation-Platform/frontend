import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { describeHttpError, HttpError } from '../../services/http/errors'
import type { Environment, EnvironmentFields, MonitoredService, ServiceFields } from '../../services/projects/catalogApi'
import type { ProjectsApi } from '../../services/projects/projectsApi'
import { uncertainOutcome, useCatalogMutation, useCatalogPage } from '../../services/projects/useCatalogPage'
import { useResource } from '../../services/useResource'
import { Button, TextInput } from '../../shared/ui/controls'
import { EmptyState, ErrorState, LoadingState, Panel } from '../../shared/ui/surfaces'
import { CatalogPager } from '../service-map/Deployments'
import '../service-map/service-map.css'

type Named = { id: string; name: string }
type Editor = { kind: 'environment'; item?: Environment } | { kind: 'service'; item?: Named }
type Removal = { kind: Editor['kind']; item: Named }
type Page = Awaited<ReturnType<ProjectsApi['environments']>>

function mutationMessage(error: unknown) {
  const code = error instanceof HttpError ? error.code : undefined
  const messages: Record<string, string> = {
    'environment.slug_taken': 'That environment slug is already in use.',
    'environment.has_services': 'Remove the services from this environment before deleting it.',
    'service.name_taken': 'That service name is already in use in this environment.',
    'service.environment_invalid': 'The environment does not belong to this project.',
  }
  return describeHttpError(error, code ? messages[code] : undefined)
}

function EditorActions({ kind, busy, close, error, validation, blocked }: {
  kind: Editor['kind']; busy: boolean; blocked: boolean; close: () => void; error: unknown; validation: string
}) {
  return <>
    {validation && <p role="alert">{validation}</p>}
    {!!error && <p role="alert">{mutationMessage(error)} {blocked && 'Refresh the catalog and check the result before saving again.'}</p>}
    <div className="catalog-actions">
      <Button variant="primary" type="submit" disabled={busy || blocked}>Save {kind}</Button>
      <Button onClick={close} disabled={busy}>Cancel</Button>
    </div>
  </>
}
function EnvironmentEditor({ api, projectId, initial, done, close }: {
  api: ProjectsApi; projectId: string; initial?: Environment; done: () => void; close: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [slug, setSlug] = useState(initial?.slug ?? '')
  const [production, setProduction] = useState(initial?.production ?? false)
  const [validation, setValidation] = useState('')
  const mutation = useCatalogMutation()
  const blocked = uncertainOutcome(mutation.error)
  const slugTaken = mutation.error instanceof HttpError && mutation.error.code === 'environment.slug_taken'
  function submit(event: FormEvent) {
    event.preventDefault()
    if (blocked) return
    const values: EnvironmentFields = { name: name.trim(), slug: slug.trim(), is_production: production }
    if (!values.name || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(values.slug)) {
      setValidation('Enter a name and a slug using lowercase letters, digits and hyphens.')
      return
    }
    const patch: Partial<EnvironmentFields> = {}
    if (name !== initial?.name && values.name !== initial?.name) patch.name = values.name
    if (slug !== initial?.slug && values.slug !== initial?.slug) patch.slug = values.slug
    if (values.is_production !== initial?.production) patch.is_production = values.is_production
    if (initial && !Object.keys(patch).length) { close(); return }
    setValidation('')
    void mutation.run((signal) => initial ? api.updateEnvironment(projectId, initial.id, patch, signal)
      : api.createEnvironment(projectId, values, signal), done)
  }
  return <form className="catalog-form" onSubmit={submit} onKeyDown={(event) => {
    if (event.key === 'Escape' && !mutation.pending) { event.preventDefault(); close() }
  }}>
    <h3>{initial ? 'Edit environment' : 'New environment'}</h3>
    <TextInput label="Environment name" autoFocus value={name} onChange={(event) => setName(event.currentTarget.value)}
      required maxLength={120} disabled={mutation.pending} />
    <TextInput label="Environment slug" value={slug} onChange={(event) => {
      setSlug(event.currentTarget.value)
      if (slugTaken) mutation.clearError()
    }} aria-invalid={slugTaken || undefined} required maxLength={80} disabled={mutation.pending} />
    <label className="catalog-check"><input type="checkbox" checked={production} onChange={(event) => setProduction(event.currentTarget.checked)}
      disabled={mutation.pending} /> Production environment</label>
    <EditorActions kind="environment" busy={mutation.pending} blocked={blocked} close={close} error={mutation.error} validation={validation} />
  </form>
}
function TextArea({ label, value, change, disabled, maxLength }: {
  label: string; value: string; change: (value: string) => void; disabled: boolean; maxLength?: number
}) {
  const id = useId()
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <textarea id={id} rows={3} value={value} onChange={(event) => change(event.currentTarget.value)} disabled={disabled} maxLength={maxLength} />
  </div>
}

function validUrl(url: string | null) {
  if (url === null) return true
  try {
    return url.length <= 2048 && /^https?:\/\/\S+$/.test(url) && !!new URL(url).hostname
  } catch { return false }
}
function ServiceEditor({ api, projectId, environmentId, initial, done, close }: {
  api: ProjectsApi; projectId: string; environmentId: string; initial?: MonitoredService; done: () => void; close: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [aliases, setAliases] = useState(initial?.external_names.join('\n') ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [repository, setRepository] = useState(initial?.repository_url ?? '')
  const [health, setHealth] = useState(initial?.health_url ?? '')
  const [validation, setValidation] = useState('')
  const mutation = useCatalogMutation()
  const blocked = uncertainOutcome(mutation.error)
  const nameTaken = mutation.error instanceof HttpError && mutation.error.code === 'service.name_taken'
  const [invalidUrl, setInvalidUrl] = useState<'repository' | 'health'>()

  function submit(event: FormEvent) {
    event.preventDefault()
    if (blocked) return
    const values: ServiceFields = { name: name.trim(), external_names: aliases.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      description, repository_url: repository || null, health_url: health || null }
    const invalid = !validUrl(values.repository_url) ? 'repository' : !validUrl(values.health_url) ? 'health' : undefined
    setInvalidUrl(invalid)
    if (invalid) {
      setValidation('Enter a valid http:// or https:// ' + invalid + ' URL without spaces.')
      return
    }
    if (!values.name || values.external_names.length > 50 || values.external_names.some((alias) => alias.length > 160)) {
      setValidation('Enter a name and at most 50 external names (160 characters each).')
      return
    }
    const patch: Partial<ServiceFields> = {}
    if (name !== initial?.name && values.name !== initial?.name) patch.name = values.name
    if (aliases !== initial?.external_names.join('\n')
      && JSON.stringify(values.external_names) !== JSON.stringify(initial?.external_names)) patch.external_names = values.external_names
    if (description !== initial?.description) patch.description = values.description
    if (repository !== (initial?.repository_url ?? '') && values.repository_url !== initial?.repository_url) patch.repository_url = values.repository_url
    if (health !== (initial?.health_url ?? '') && values.health_url !== initial?.health_url) patch.health_url = values.health_url
    if (initial && !Object.keys(patch).length) { close(); return }
    setValidation('')
    const scope = { projectId, environmentId }
    void mutation.run((signal) => initial ? api.updateService(scope, initial.id, patch, signal)
      : api.createService(scope, values, signal), done)
  }
  return <form className="catalog-form" onSubmit={submit} onKeyDown={(event) => {
    if (event.key === 'Escape' && !mutation.pending) { event.preventDefault(); close() }
  }}>
    <h3>{initial ? 'Edit service' : 'New service'}</h3>
    <TextInput label="Service name" autoFocus value={name} onChange={(event) => {
      setName(event.currentTarget.value)
      if (nameTaken) mutation.clearError()
    }} aria-invalid={nameTaken || undefined} required maxLength={160} disabled={mutation.pending} />
    <TextArea label="External names (one per line)" value={aliases} change={setAliases} disabled={mutation.pending} />
    <TextArea label="Description" value={description} change={setDescription} disabled={mutation.pending} maxLength={2000} />
    <TextInput label="Repository URL" value={repository} onChange={(event) => {
      setRepository(event.currentTarget.value)
      if (invalidUrl === 'repository') { setInvalidUrl(undefined); setValidation('') }
    }} inputMode="url" aria-invalid={invalidUrl === 'repository' || undefined} maxLength={2048} disabled={mutation.pending} />
    <TextInput label="Health URL" value={health} onChange={(event) => {
      setHealth(event.currentTarget.value)
      if (invalidUrl === 'health') { setInvalidUrl(undefined); setValidation('') }
    }} inputMode="url" aria-invalid={invalidUrl === 'health' || undefined} maxLength={2048} disabled={mutation.pending} />
    <EditorActions kind="service" busy={mutation.pending} blocked={blocked} close={close} error={mutation.error} validation={validation} />
  </form>
}
function LoadServiceEditor({ api, projectId, environmentId, item, close, done }: {
  api: ProjectsApi; projectId: string; environmentId: string; item?: Named; close: () => void; done: () => void
}) {
  const id = item?.id
  const load = useCallback((signal: AbortSignal) => api.service({ projectId, environmentId }, id ?? '', signal),
    [api, id, projectId, environmentId])
  const service = useResource(id ? load : null)
  if (service.error) return <ErrorState title="Service details unavailable" description={describeHttpError(service.error)}
    action={<><Button onClick={service.reload}>Retry details</Button><Button onClick={close}>Cancel</Button></>} />
  if (service.loading) return <LoadingState title="Loading service details…" />
  return <ServiceEditor api={api} projectId={projectId} environmentId={environmentId} initial={service.data} close={close} done={done} />
}
function ConfirmRemoval({ api, projectId, environmentId, removal, done, close }: {
  api: ProjectsApi; projectId: string; environmentId?: string; removal: Removal; done: () => void; close: () => void
}) {
  const title = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  const mutation = useCatalogMutation()
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [checked, setChecked] = useState(false)
  const { item, kind } = removal
  async function check(signal: AbortSignal) {
    for (let page = 1; ; page++) {
      const current = kind === 'environment' ? await api.environments(projectId, page, signal)
        : await api.services(projectId, environmentId ?? '', page, signal)
      if (current.items.some(({ id }) => id === item.id)) return true
      if (current.page !== page) throw new Error('Unexpected catalog page')
      if (page >= current.pages) return false
    }
  }
  function reconcile() {
    void mutation.run(check, (exists) => {
      if (!exists) done()
      else { setUnconfirmed(false); setChecked(true) }
    })
  }
  function remove() {
    if (unconfirmed) return
    setChecked(false)
    void mutation.run(async (signal) => {
      // A reopened confirmation must verify that a previous, unconfirmed deletion did not succeed.
      if (!await check(signal)) return
      if (kind === 'environment') await api.deleteEnvironment(item.id, signal)
      else await api.deleteService(item.id, signal)
    }, done, (error) => { if (uncertainOutcome(error)) setUnconfirmed(true) })
  }
  return <section className="catalog-editor" aria-labelledby={title} onKeyDown={(event) => {
    if (event.key === 'Escape' && !mutation.pending) { event.preventDefault(); close() }
  }}>
    <h3 id={title} tabIndex={-1} ref={heading}>Delete {item.name}?</h3>
    <p>{kind === 'environment' ? 'An environment with services cannot be deleted.' : 'This removes the service from the catalog.'}</p>
    {!!mutation.error && <p role="alert">{mutationMessage(mutation.error)}</p>}
    {unconfirmed && <p>The result is unknown. Check the current catalog before repeating the deletion.</p>}
    {checked && <p role="status">{item.name} still exists. Confirm again to retry.</p>}
    <div className="catalog-actions">
      {unconfirmed ? <Button onClick={reconcile} disabled={mutation.pending}>Check current state</Button>
        : <Button onClick={remove} disabled={mutation.pending}>Confirm deletion</Button>}
      <Button onClick={close} disabled={mutation.pending}>Cancel</Button>
    </div>
  </section>
}
export function CatalogSettings({ api, projectId, selected, environments, page, setPage, refreshEnvironments }: {
  api: ProjectsApi; projectId: string; selected?: Environment | null; environments: Page; page: number
  setPage: (page: number) => void; refreshEnvironments: (removed?: string) => void
}) {
  const catalog = useCatalogPage(api, projectId, selected?.id)
  const [editor, setEditor] = useState<Editor>()
  const [removal, setRemoval] = useState<Removal>()
  const trigger = useRef<HTMLButtonElement>(null)
  function restoreFocus() {
    requestAnimationFrame(() => {
      if (trigger.current?.isConnected && !trigger.current.disabled) trigger.current.focus()
      else document.getElementById('main-content')?.focus()
    })
  }
  function closeEditor() { setEditor(undefined); restoreFocus() }
  function closeRemoval() { setRemoval(undefined); restoreFocus() }
  const rows = selected && !environments.items.some(({ id }) => id === selected.id)
    ? [selected, ...environments.items] : environments.items
  const working = !!editor || !!removal
  const actions = (kind: Editor['kind'], item: Named) => <div className="catalog-actions">
    <Button disabled={working} onClick={(event) => {
      trigger.current = event.currentTarget
      if (kind === 'service') setEditor({ kind, item })
      else {
        const environment = rows.find(({ id }) => id === item.id)
        if (environment) setEditor({ kind, item: environment })
      }
    }}>Edit {item.name}</Button>
    <Button disabled={working} onClick={(event) => {
      trigger.current = event.currentTarget
      setRemoval({ kind, item })
    }}>Delete {item.name}</Button>
  </div>
  function done(kind: Editor['kind'], removed?: string) {
    setRemoval(undefined)
    setEditor(undefined)
    restoreFocus()
    if (kind === 'environment') refreshEnvironments(removed)
    else catalog.reset()
  }
  return <div id="service-catalog" className="catalog-page">
    <Panel title="Environments" meta={environments.total + ' total'}>
      <div className="catalog-content">
        <Button disabled={working} onClick={(event) => {
          trigger.current = event.currentTarget
          setEditor({ kind: 'environment' })
        }}>New environment</Button>
        {rows.length ? <ul className="catalog-links catalog-manager">{rows.map((item) =>
          <li key={item.id}><span>{item.name} · <code>{item.slug}</code>{item.production && ' · Production'}</span>
            {actions('environment', item)}</li>)}</ul> : <p>No environments configured.</p>}
        <CatalogPager label="environments" page={page} pages={environments.pages} disabled={working} change={setPage} />
        {editor?.kind === 'environment' && <EnvironmentEditor key={editor.item?.id ?? 'new'} api={api} projectId={projectId}
          initial={editor.item} done={() => done('environment')} close={closeEditor} />}
        {removal?.kind === 'environment' && <ConfirmRemoval api={api} projectId={projectId} removal={removal}
          done={() => done('environment', removal.item.id)} close={closeRemoval} />}
      </div>
    </Panel>
    <Panel title="Services" meta={selected?.name}>
      {selected ? <div className="catalog-content">
        <Button disabled={working} onClick={(event) => {
          trigger.current = event.currentTarget
          setEditor({ kind: 'service' })
        }}>New service</Button>
        {catalog.loading ? <LoadingState title="Loading services…" />
          : catalog.error ? <ErrorState title="Services unavailable" description={describeHttpError(catalog.error)}
            action={<Button onClick={catalog.reload}>Retry services</Button>} />
          : catalog.data?.items.length ? <ul className="catalog-links catalog-manager">{catalog.data.items.map((item) =>
            <li key={item.id}><span>{item.name}</span>{actions('service', item)}</li>)}</ul>
            : <p>No services in this environment.</p>}
        <CatalogPager label="services" page={catalog.page} pages={catalog.data?.pages ?? 0}
          disabled={working || catalog.refreshing} change={catalog.setPage} />
        {editor?.kind === 'service' && <LoadServiceEditor key={editor.item?.id ?? 'new'} api={api} projectId={projectId}
          environmentId={selected.id} item={editor.item} done={() => done('service')} close={closeEditor} />}
        {removal?.kind === 'service' && <ConfirmRemoval api={api} projectId={projectId} environmentId={selected.id} removal={removal}
          done={() => done('service')} close={closeRemoval} />}
      </div> : <EmptyState title="Select an environment to manage its services" />}
    </Panel>
  </div>
}
