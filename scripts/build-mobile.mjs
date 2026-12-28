// Rebuild BotFather snippets and keep the offline copy page in sync with tgcloud/.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { minify } from 'terser'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const check = process.argv.includes('--check')
const page = 'MediaBot_Setup.html'
let html = await readFile(page, 'utf8')
const files = ['lib/media.js', 'lib/sources.js', 'lib/bot.js', 'handlers/message.js', 'handlers/callback_query.js']
const generated = new Map()
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
for (const file of files) {
  const input = await readFile('tgcloud/' + file, 'utf8')
  const {code} = await minify(input, {
    ecma: 2022, module: true, mangle: true,
    compress: file === 'lib/bot.js' ? { booleans: false, passes: 2 } : false
  })
  if (!code || code.includes('\n') || code.length >= 20000)
    throw new Error('Check the size or line breaks of ' + file)
  if (file === 'lib/bot.js' && !code.includes('settings={owner:0,personal:false,helper:"",secret:""}'))
    throw new Error('Build mobile files from the public defaults before setting up a private bot.')
  generated.set('compact/' + file, code)
  const label = 'aria-label="Код ' + basename(file) + '">'
  const index = html.indexOf(label)
  const start = index + label.length
  const end = html.indexOf('</textarea>', start)
  if (index < 0 || end < 0 || index !== html.lastIndexOf(label))
    throw new Error('Missing or duplicate code panel for ' + file)
  html = html.slice(0, start) + escape(code) + html.slice(end)
}
generated.set(page, html)
for (const [name, value] of generated) {
  if (check) {
    if (await readFile(name, 'utf8') !== value) throw new Error('Out of date: ' + name)
  } else {
    await mkdir(dirname(name), { recursive: true })
    await writeFile(name, value)
  }
  console.log(check ? 'Verified' : 'Built', name)
}
