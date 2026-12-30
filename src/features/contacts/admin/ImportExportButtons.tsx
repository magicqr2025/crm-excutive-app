import { useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { useAuthStore, useIsAdminOrManager } from '@/store/useAuthStore'
import type { ExportQuery } from './contactExport'
import { ContactExportDialog } from './ContactExportDialog'

/** Import (admins) and Export (owner, admin, manager) on the Contacts page. */
export function ImportExportButtons({ current }: { current: ExportQuery | null }) {
  const navigate = useNavigate()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const canExport = useIsAdminOrManager()
  const [exporting, setExporting] = useState(false)
  if (!isAdmin && !canExport) return null

  return (
    <div className="flex gap-2">
      {isAdmin && (
        <Button variant="secondary" size="sm" onClick={() => navigate('/contacts/import')}>
          <Upload size={14} /> Import
        </Button>
      )}
      {canExport && (
        <Button variant="secondary" size="sm" onClick={() => setExporting(true)}>
          <Download size={14} /> Export
        </Button>
      )}
      {exporting && <ContactExportDialog current={current} onClose={() => setExporting(false)} />}
    </div>
  )
}
