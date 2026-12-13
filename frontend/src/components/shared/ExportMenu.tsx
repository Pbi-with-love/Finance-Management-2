import { ChevronDown, Download, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export interface ExportMenuProps {
  fileName: string
  onPrint?: () => void
}

export function ExportMenu({ fileName, onPrint }: ExportMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" className="cursor-pointer">
          <Download className="size-4" />
          <span>Xuất</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          className="cursor-pointer"
          onSelect={() => {
            toast.success(`Đã xuất ${fileName}.pdf (bản mẫu)`)
          }}
        >
          <FileText className="size-4" />
          <span>Xuất PDF</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer"
          onSelect={() => {
            toast.success(`Đã xuất ${fileName}.xlsx (bản mẫu)`)
          }}
        >
          <FileSpreadsheet className="size-4" />
          <span>Xuất Excel</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer"
          onSelect={() => {
            if (onPrint) {
              onPrint()
            } else {
              window.print()
            }
          }}
        >
          <Printer className="size-4" />
          <span>In</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
