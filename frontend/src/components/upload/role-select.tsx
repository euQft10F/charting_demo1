import { ROLE_LABELS } from '@/components/upload/role-labels'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MAX_STRATEGIES } from '@/lib/strategies'
import { canSetRole, type UploadColumn, type UploadDraft, type UploadRole } from '@/lib/upload-draft'

const ROLES: UploadRole[] = ['benchmark', 'strategy', 'excluded']

interface RoleSelectProps {
  draft: UploadDraft
  column: UploadColumn
  onChange: (role: UploadRole) => void
}

/** Picks what a column is for; Strategy is off once the Strategies are full. */
export function RoleSelect({ draft, column, onChange }: RoleSelectProps) {
  return (
    <Select value={column.role} onValueChange={(value) => {
        const role = ROLES.find((r) => r === value)
        if (role !== undefined) onChange(role)
      }}>
      <SelectTrigger className="w-32" aria-label={`Role of ${column.name || 'unnamed column'}`}>
        <SelectValue>{ROLE_LABELS[column.role]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((role) => {
          const allowed = canSetRole(draft, column.id, role)
          return (
            <SelectItem key={role} value={role} disabled={!allowed}>
              {ROLE_LABELS[role]}
              {!allowed && ` (at most ${MAX_STRATEGIES})`}
            </SelectItem>
          )
        })}
      </SelectContent>
    </Select>
  )
}
