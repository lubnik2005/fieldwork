import type { Transaction } from './ledger'
import { createContext, useContext } from 'react'
import type { Workspace, Person, Task, Project, Log } from './model'
import type { useWorkspace } from './store'
export type Panel =
  | { type: 'task'; item?: Task; projectId?: string; due?: string; status?: Task['status'] }
  | { type: 'project'; item?: Project }
  | { type: 'budget'; item: Project }
  | { type: 'transaction'; project: Project; item?: Transaction }
  | { type: 'person'; item?: Person }
  | { type: 'log'; item?: Log; projectId?: string }
  | {
      type:
        | 'import'
        | 'settings'
        | 'invite'
        | 'account'
        | 'search'
        | 'activity'
        | 'workspace'
        | 'newWorkspace'
        | 'help'
        | 'pins'
        | 'restore'
    }
export type View = 'Dashboard' | 'Projects' | 'Tasks' | 'Schedule' | 'Daily logs' | 'Team'
export type Context = ReturnType<typeof useWorkspace> & {
  data: Workspace
  me: Person
  open: (panel: Panel) => void
  close: () => void
  go: (page: View, filter?: string, projectId?: string) => void
  changeTask: (task: Task) => void
}
export const AppContext = createContext<Context>(null!)
export const useApp = () => useContext(AppContext)
