import { imageUrl } from './images'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, DotsThree, Flag, User, X, CaretDown, Plus } from '@phosphor-icons/react'
import { type Person, type Task, crew, type Project } from './model'
import { useApp } from './context'

export function Avatar({ person, size = 28 }: { person?: Person; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.37) }
  return person?.avatar !== undefined ? (
    <img
      className="avatar"
      style={style}
      src={imageUrl('person-' + Number(person.avatar) + '.webp')}
      alt=""
      title={person.name}
    />
  ) : (
    <span className="avatar initials" style={style} title={person?.name}>
      {person ? (
        person.name
          .split(' ')
          .slice(0, 2)
          .map((n) => n[0])
          .join('')
          .toUpperCase()
      ) : (
        <User size={size * 0.6} />
      )}
    </span>
  )
}
export function Crew({ p }: { p: Project }) {
  const people = crew(useApp().data, p)
  return (
    <div className="crew" title={people.map((person) => person.name).join(', ')}>
      {people.slice(0, 3).map((person) => (
        <Avatar key={person.id} person={person} size={28} />
      ))}
      {people.length > 3 && <span>+{people.length - 3}</span>}
      {!people.length && <small>No crew</small>}
    </div>
  )
}
export function Dot({ color }: { color: string }) {
  return <i className="dot" style={{ backgroundColor: color }} />
}
export function Priority({ value }: { value: Task['priority'] }) {
  return (
    <span className={'priority ' + value}>
      <Flag weight="fill" size={15} />
      {value}
    </span>
  )
}
export function Status({ value }: { value: string }) {
  return (
    <span className={'status ' + value.toLowerCase().replaceAll(' ', '-')}>
      <i />
      {value}
    </span>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
export function More() {
  return <DotsThree weight="bold" size={21} />
}
export function Menu({
  label,
  children,
  name,
  styleClass = 'icon-btn',
  align = 'right',
}: {
  label: ReactNode
  children: ReactNode
  name: string
  styleClass?: string
  align?: 'left' | 'right'
}) {
  const [show, toggle] = useState(false),
    ref = useRef<HTMLDivElement>(null)
  const [up, setUp] = useState(false)
  useEffect(() => {
    if (!show) return
    function check(e: Event) {
      if (!ref.current?.contains(e.target as Node)) toggle(false)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        toggle(false)
        ref.current?.querySelector('button')?.focus()
      }
    }
    window.addEventListener('pointerdown', check)
    window.addEventListener('focusin', check)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', check)
      window.removeEventListener('focusin', check)
      window.removeEventListener('keydown', key)
    }
  }, [show])
  return (
    <div className="menu-wrap" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button
        aria-label={name}
        title={name}
        className={styleClass}
        aria-expanded={show}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setUp(innerHeight - r.bottom < 220 && r.top > 230)
          toggle(!show)
        }}
      >
        {label}
      </button>
      {show && (
        <div className={'menu ' + align + (up ? ' up' : '')} onClick={() => toggle(false)}>
          {children}
        </div>
      )}
    </div>
  )
}
export function TaskButton({ projectId }: { projectId?: string }) {
  const { open } = useApp()
  return (
    <div className="split">
      <button onClick={() => open({ type: 'task', projectId })}>
        <Plus size={18} weight="bold" />
        New task
      </button>
      <Menu
        name="More creation options"
        styleClass="split-toggle"
        label={<CaretDown weight="bold" size={15} />}
      >
        <button onClick={() => open({ type: 'project' })}>New project</button>
        <button onClick={() => open({ type: 'log', projectId })}>New daily log</button>
        <button onClick={() => open({ type: 'person' })}>Add team member</button>
        <button onClick={() => open({ type: 'import' })}>Import tasks</button>
      </Menu>
    </div>
  )
}
export function Modal({
  title,
  children,
  wide = false,
}: {
  title: string
  children: ReactNode
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { close, busy, error, clearError } = useApp()
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) close()
      }}
    >
      <div className="modal-body">
        <div className="row modal-title">
          <h2>{title}</h2>
          <button disabled={busy} className="icon-btn" aria-label="Close" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {error && (
          <button className="error" onClick={clearError}>
            {error}
            <X />
          </button>
        )}
        {children}
      </div>
    </dialog>
  )
}
export function Actions({
  onDelete,
  text = 'Save changes',
  confirmText,
}: {
  onDelete?: () => void
  text?: string
  confirmText?: string
}) {
  const { close, busy } = useApp()
  const [confirm, set] = useState(false)
  return (
    <div className="actions">
      {onDelete && (
        <button
          className={'btn red ' + (confirm ? 'confirm' : '')}
          type="button"
          disabled={busy}
          onClick={() => (confirm ? onDelete() : set(true))}
        >
          {confirm ? 'Confirm delete' : 'Delete'}
        </button>
      )}
      {confirm ? (
        <>
          <small>{confirmText || 'This cannot be undone.'}</small>
          <button className="btn push" type="button" onClick={() => set(false)}>
            Cancel
          </button>
        </>
      ) : (
        <>
          <button type="button" className="btn push" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : text}
          </button>
        </>
      )}
    </div>
  )
}
export function Checkmark() {
  return <Check size={16} weight="bold" color="var(--orange)" />
}
