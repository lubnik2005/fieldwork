import fs from 'node:fs'
const inline = (file, type) =>
  'data:' + type + ';base64,' + fs.readFileSync('dist/' + file).toString('base64')
const assets = Object.fromEntries(
  fs
    .readdirSync('dist')
    .filter((f) => /\.(svg|webp)$/.test(f))
    .map((f) => [f, inline(f, f.endsWith('.svg') ? 'image/svg+xml' : 'image/webp')]),
)
const html = fs.readFileSync('dist/index.html', 'utf8')
const script = fs.readFileSync('dist' + html.match(/src="(\/assets\/[^"]+\.js)"/)[1], 'utf8')
const css = fs
  .readFileSync('dist' + html.match(/href="(\/assets\/[^"]+\.css)"/)[1], 'utf8')
  .replace(
    /url\(\/?(assets\/[^)]*?\.woff2?)\)/g,
    (_, file) => 'url(' + inline(file, 'font/' + file.split('.').at(-1)) + ')',
  )
const result = html
  .replace(/<script .*?<\/script>/, '')
  .replace(/<link rel="stylesheet" .*?>/, () => '<style>' + css + '</style>')
  .replace('/fieldwork.svg', assets['fieldwork.svg'])
  .replace(
    '</body>',
    () =>
      '<script>window.fieldworkImages=' +
      JSON.stringify(assets) +
      '</script><script type="module">' +
      script.replaceAll('</script', '<\\/script') +
      '</script></body>',
  )
const notices = fs.readFileSync('dist/THIRD-PARTY-NOTICES.txt', 'utf8')
fs.writeFileSync('Fieldwork.html', result.replace(/^[ 	]+$/gm, '') + '\n<!-- ' + notices.replaceAll('--', '- -') + ' -->')
