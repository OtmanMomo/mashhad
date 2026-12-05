// PDF export without a server: renders the text in a hidden frame and opens the browser's
// print dialog (choose "Save as PDF"). Keeps Arabic shaping and RTL exactly right.
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))

export const docs = {
  async pdf({ title = 'نص', body = '' }) {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
    document.body.appendChild(frame)
    const d = frame.contentDocument
    d.open()
    d.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>@page{margin:20mm}body{font-family:'Tajawal','Segoe UI',Tahoma,sans-serif;color:#111;line-height:1.9;font-size:14pt}
h1{font-size:24pt;margin:0 0 12pt;border-bottom:2px solid #c9922c;padding-bottom:6pt}p{white-space:pre-wrap;margin:0}</style></head>
<body><h1>${esc(title)}</h1><p>${esc(body)}</p></body></html>`)
    d.close()
    await new Promise((r) => setTimeout(r, 400))
    frame.contentWindow.focus()
    frame.contentWindow.print()
    setTimeout(() => frame.remove(), 60000)
  },
}
