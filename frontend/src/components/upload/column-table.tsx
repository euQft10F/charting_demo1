import { ColumnNameInput } from '@/components/upload/column-name-input'
import { ColumnStats } from '@/components/upload/column-stats'
import { RoleSelect } from '@/components/upload/role-select'
import { UploadMessages } from '@/components/upload/upload-messages'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { UploadColumn, UploadDraft, UploadRole } from '@/lib/upload-draft'

interface ColumnTableProps {
  draft: UploadDraft
  onRename: (columnId: string, name: string) => void
  onRoleChange: (columnId: string, role: UploadRole) => void
}

/** Every column of every source, to name and assign. In a narrow card each row stacks its cells. */
export function ColumnTable({ draft, onRename, onRoleChange }: ColumnTableProps) {
  return (
    <Table aria-label="Columns" className="block @2xl:table">
      <TableHeader className="hidden @2xl:table-header-group">
        <TableRow>
          <TableHead className="w-2/5">Name</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Levels</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="block @2xl:table-row-group">
        {draft.sources.flatMap((source) =>
          source.columns.map((column) => (
            <ColumnRow
              key={column.id}
              draft={draft}
              column={column}
              sourceName={source.name}
              onRename={(name) => onRename(column.id, name)}
              onRoleChange={(role) => onRoleChange(column.id, role)}
            />
          )),
        )}
      </TableBody>
    </Table>
  )
}

interface ColumnRowProps {
  draft: UploadDraft
  column: UploadColumn
  sourceName: string
  onRename: (name: string) => void
  onRoleChange: (role: UploadRole) => void
}

function ColumnRow({ draft, column, sourceName, onRename, onRoleChange }: ColumnRowProps) {
  const messagesId = `${column.id}-messages`
  const hasMessages = column.errors.length > 0 || column.warnings.length > 0
  const cell = 'block whitespace-normal @2xl:table-cell @2xl:align-top'
  return (
    <TableRow className="block py-1 @2xl:table-row">
      <TableCell className={cell}>
        <div className="flex flex-col gap-1">
          <ColumnNameInput column={column} onRename={onRename} describedBy={hasMessages ? messagesId : undefined} />
          <p className="text-xs break-words text-muted-foreground">From {sourceName}</p>
          {hasMessages && (
            <div id={messagesId}>
              <UploadMessages tone="error" messages={column.errors} />
              <UploadMessages tone="warning" messages={column.warnings} />
            </div>
          )}
        </div>
      </TableCell>
      <TableCell className={cell}>
        <RoleSelect draft={draft} column={column} onChange={onRoleChange} />
      </TableCell>
      <TableCell className={cell}>
        <ColumnStats column={column} />
      </TableCell>
    </TableRow>
  )
}
