// Save a file to the device: fetch as blob, then trigger an anchor download.
async function toBlob(target) {
  if (target instanceof Blob) return target
  const res = await fetch(target)
  if (!res.ok) throw new Error('download failed')
  return res.blob()
}

async function save(target, filename) {
  const blob = await toBlob(target)
  const file = new File([blob], filename, { type: blob.type })
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  if (isIOS && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return } catch { /* fall through */ }
  }
  const a = document.createElement('a')
  const href = URL.createObjectURL(blob)
  a.href = href
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 10000)
}

export const download = {
  saveFile: save,
  saveImage: (url, filename = 'image.png') => save(url, filename),
}
