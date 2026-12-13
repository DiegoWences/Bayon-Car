import { useState } from 'react'
import { backend } from '../../lib/backend'
import { useApp } from '../../lib/context'
import { fmtDay } from '../../lib/dates'
import { prepareFile } from '../../lib/images'
import { FILE_CATEGORIES, type CarFile } from '../../lib/types'
import { Icon } from '../../ui/Icon'
import { Field, Form, Select, Sheet } from '../../ui/Sheet'

const isImage = (f: CarFile) => f.mime.startsWith('image/')

export function FileTile({ file, onOpen }: { file: CarFile; onOpen: () => void }) {
  return (
    <button type="button" className="tile" onClick={onOpen}>
      {isImage(file) ? <img src={backend.fileUrl(file)} alt="" loading="lazy" /> : <span className="thumb"><Icon name="file" />PDF</span>}
      <strong>{file.name}</strong>
      <small>{FILE_CATEGORIES[file.category]}{file.expires_on && ` · vence ${fmtDay(file.expires_on)}`}</small>
    </button>
  )
}

export function FileSheet({ file, onClose }: { file: CarFile; onClose: () => void }) {
  const { refresh } = useApp()
  const url = backend.fileUrl(file)
  const [category, setCategory] = useState(file.category)
  const [expires, setExpires] = useState(file.expires_on ?? '')
  return (
    <Sheet title={file.name} onClose={onClose}>
      {isImage(file) && <img className="preview" src={url} alt={file.name} />}
      <div className="links">
        <a className="btn-quiet" href={url} target="_blank" rel="noreferrer">Abrir</a>
        <a className="btn-quiet" href={backend.fileUrl(file, true)} download={file.name}>Descargar</a>
      </div>
      <Form
        onSubmit={async () => {
          await backend.update('files', file.id, { category, expires_on: expires || null })
          await refresh()
          onClose()
        }}
        onDelete={async () => {
          await backend.remove('files', file.id)
          await refresh()
          onClose()
        }}
      >
        <div className="pair">
          <Field label="Tipo"><Select value={category} options={FILE_CATEGORIES} onChange={setCategory} /></Field>
          <Field label="Vence (opcional)"><input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} /></Field>
        </div>
      </Form>
    </Sheet>
  )
}

export function UploadForm({ initial, onClose }: { initial: CarFile['category']; onClose: () => void }) {
  const { refresh } = useApp()
  const [files, setFiles] = useState<File[]>([])
  const [category, setCategory] = useState(initial)
  const [expires, setExpires] = useState('')
  return (
    <Sheet title="Subir papeles o fotos" onClose={onClose}>
      <Form
        submitLabel="Subir"
        onSubmit={async () => {
          if (!files.length) throw new Error('Elige al menos un archivo')
          const ready = await Promise.all(files.map(prepareFile))
          for (const [i, f] of ready.entries()) {
            await backend.upload(f, { category, expires_on: expires || null, event_id: null })
            setFiles(files.slice(i + 1)) // si falla a mitad, reintentar sube solo los que faltan
          }
          await refresh()
          onClose()
        }}
      >
        <FilePicker files={files} onChange={setFiles} />
        <div className="pair">
          <Field label="Tipo"><Select value={category} options={FILE_CATEGORIES} onChange={setCategory} /></Field>
          <Field label="Vence (opcional)"><input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} /></Field>
        </div>
      </Form>
    </Sheet>
  )
}

export function FilePicker({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  return (
    <label className="picker">
      <Icon name="plus" />
      <span>{files.length ? files.map((f) => f.name).join(', ') : 'Elegir fotos o PDF'}</span>
      <input type="file" multiple accept="image/*,application/pdf" onChange={(e) => onChange([...(e.target.files ?? [])])} />
    </label>
  )
}
