import { useCallback, useEffect, useRef, useState } from 'react'
import { describeHttpError, HttpError } from '../services/http/errors'
import type { ProjectsApi } from '../services/projects/projectsApi'
import { useResource } from '../services/useResource'
import { Button, TextInput } from '../shared/ui/controls'
import { Panel } from '../shared/ui/surfaces'

type Props = {
  api: ProjectsApi
  userId: string
  onJoined: (id: string) => void
  onRefresh: () => void
}

export function ProjectActions({ api, userId, onJoined, onRefresh }: Props) {
  const invites = useResource(useCallback((signal: AbortSignal) => api.invitations(userId, signal), [api, userId]))
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function submit(work: (signal: AbortSignal) => Promise<{ id: string } | void>, creating = false) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setMessage('')
    try {
      const project = await work(controller.signal)
      if (controller.signal.aborted) return
      if (project) onJoined(project.id)
      else invites.reload()
    } catch (error) {
      if (controller.signal.aborted) return
      const status = error instanceof HttpError ? error.status : undefined
      const reason = status === 409 ? (creating ? 'Project slug already in use.' : 'Invitation conflict.')
        : status === 410 ? 'Invitation expired or withdrawn.'
        : status === 404 ? 'Resource not found.'
        : !status || status >= 500 ? 'Outcome unknown. Check the refreshed list before retrying.' : undefined
      setMessage(describeHttpError(error, reason))
      if (status !== 422) {
        if (!creating) invites.reload()
        onRefresh()
      }
    } finally {
      active.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <div className="project-actions">
    {message && <p role="alert">{message}</p>}
    <Panel title="Incoming invitations">
      <div className="project-body">
        {invites.loading && <span role="status">Loading invitations…</span>}
        {!!invites.error && <div role="alert">{describeHttpError(invites.error)} <Button onClick={invites.reload}>Retry invitations</Button></div>}
        {invites.data?.length === 0 && 'No pending invitations.'}
        {invites.data?.map((invite) => <div className="invite-row" key={invite.id}>
          <span>{invite.project.name} · {invite.project.slug} · {invite.role}</span>
          <Button disabled={busy} onClick={() => void submit((signal) => api.accept(userId, invite, signal))}>Accept</Button>
          <Button disabled={busy} onClick={() => void submit((signal) => api.decline(invite.id, signal))}>Decline</Button>
        </div>)}
      </div>
    </Panel>
    <Panel title="New project">
      <form className="project-body" onSubmit={(event) => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        const name = String(fields.get('name')).trim()
        const slug = String(fields.get('slug'))
        const description = String(fields.get('description')).trim() || undefined
        if (!name) return setMessage('Enter a project name.')
        void submit((signal) => api.create({ name, slug, description }, signal), true)
      }}>
        <TextInput name="name" label="Project name" required maxLength={160} />
        <TextInput name="slug" label="Slug" required minLength={2} maxLength={80}
          pattern="[a-z0-9][a-z0-9\-]{1,79}" title="2–80 lowercase letters, digits or hyphens. Start with a letter or digit." />
        <TextInput name="description" label="Description (optional)" maxLength={2000} />
        <div><Button type="submit" variant="primary" disabled={busy}>Create project</Button></div>
      </form>
    </Panel>
  </div>
}
