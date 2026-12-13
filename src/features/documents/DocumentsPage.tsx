import { useState } from 'react'
import { useApp } from '../../lib/context'
import { FILE_CATEGORIES, type CarFile } from '../../lib/types'
import { Chips } from '../../ui/Sheet'
import { FileSheet, FileTile, UploadForm } from './FileViews'

export function DocumentsPage() {
  const { data } = useApp()
  const [filter, setFilter] = useState<CarFile['category'] | 'todo'>('todo')
  const [open, setOpen] = useState<CarFile | 'subir' | null>(null)
  const files = data.files.filter((f) => filter === 'todo' || f.category === filter)
  return (
    <>
      <header className="page-head">
        <h1>Papeles y fotos</h1>
        <button className="btn" onClick={() => setOpen('subir')}>Subir</button>
      </header>
      <Chips value={filter} options={{ todo: 'Todo', ...FILE_CATEGORIES }} onChange={setFilter} />
      {files.length ? (
        <div className="tiles">{files.map((f) => <FileTile key={f.id} file={f} onOpen={() => setOpen(f)} />)}</div>
      ) : (
        <p className="empty">
          {filter === 'todo' ? 'Sube el seguro, el permiso de circulación o la ficha técnica para tenerlos siempre a mano.' : 'No hay nada de este tipo.'}
        </p>
      )}
      {open === 'subir' ? <UploadForm onClose={() => setOpen(null)} /> : open && <FileSheet file={open} onClose={() => setOpen(null)} />}
    </>
  )
}
