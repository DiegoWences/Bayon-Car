const MAX_SIDE = 1600
const MAX_BYTES = 20 * 1024 * 1024

/** Reduce las fotos en el móvil antes de subirlas; los PDF van tal cual. */
export async function prepareFile(file: File): Promise<File> {
  if (file.type === 'application/pdf') {
    if (file.size > MAX_BYTES) throw new Error(`«${file.name}» pesa más de 20 MB`)
    return file
  }
  if (!file.type.startsWith('image/')) throw new Error(`«${file.name}» no es una foto ni un PDF`)

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`No se puede leer «${file.name}». Prueba con una foto JPG o PNG`)
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // los PNG transparentes saldrían en negro al pasar a JPG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.8))
  if (!blob) throw new Error(`No se pudo preparar «${file.name}»`)
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
}
