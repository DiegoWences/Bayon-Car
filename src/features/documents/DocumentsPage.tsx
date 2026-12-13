import { useState } from 'react'
import { fmtBytes, storageLevel } from '../../lib/car'
import { useApp } from '../../lib/context'
import { KEY_CATEGORIES, latest } from '../../lib/offline'
import { FILE_CATEGORIES, type CarFile } from '../../lib/types'
import { Icon } from '../../ui/Icon'
import { Chips } from '../../ui/Sheet'
import { FileSheet, FileTile, UploadForm } from './FileViews'

type Category = CarFile['category']

export function DocumentsPage() {
  const { data } = useApp()
  const [filter, setFilter] = useState<Category | 'todo'>('todo')
  const [file, setFile] = useState<CarFile | null>(null)
  const [upload, setUpload] = useState<Category | null>(null)
  const files = data.files.filter((f) => filter === 'todo' || f.category === filter)
  const { used, limit } = data.storage
  return (
    <>
      <header className="page-head">
        <h1>Papeles y fotos</h1>
        <button className="btn" onClick={() => setUpload(filter === 'todo' ? 'seguro' : filter)}>Subir</button>
      </header>

      <section>
        <h2>A mano, también sin conexión</h2>
        <ul className="keydocs">
          {KEY_CATEGORIES.map((c) => {
            const doc = latest(data.files, c)
            return (
              <li key={c}>
                <button className={doc ? undefined : 'missing'} onClick={() => (doc ? setFile(doc) : setUpload(c))}>
                  <Icon name={doc ? 'file' : 'plus'} />
                  <strong>{FILE_CATEGORIES[c]}</strong>
                  <small>{doc ? 'Ver' : 'Falta'}</small>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <Chips value={filter} options={{ todo: 'Todo', ...FILE_CATEGORIES }} onChange={setFilter} />
      {files.length ? (
        <div className="tiles">{files.map((f) => <FileTile key={f.id} file={f} onOpen={() => setFile(f)} />)}</div>
      ) : (
        <p className="empty">{filter === 'todo' ? 'Aún no has subido nada.' : 'No hay nada de este tipo.'}</p>
      )}

      <section className={`storage ${storageLevel(data) ?? ''}`}>
        <span id="espacio">Espacio usado: {fmtBytes(used)} de {fmtBytes(limit)}</span>
        <progress aria-labelledby="espacio" max={limit} value={used} />
      </section>

      {upload && <UploadForm initial={upload} onClose={() => setUpload(null)} />}
      {file && <FileSheet file={file} onClose={() => setFile(null)} />}
    </>
  )
}
