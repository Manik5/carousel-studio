import { artworks, paint } from './art.js'
import { themes, colors, layouts, fonts, example, slide, draw } from './slides.js'
import { limit, readProject, fromText, fromTopic, createSlides, openDraft } from './project.js'

const $ = id => document.getElementById(id)
const each = (selector, fn) => document.querySelectorAll(selector).forEach(fn)
const make = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text })
const item = () => deck.slides[index]
const active = (button, value) => button.setAttribute('aria-pressed', value)
const photos = new Map()
const undo = [], redo = []
let deck = example(), index = 0, editing, zoom, db, saving, pending

let toastTimer
function notify(message) {
  const target = document.querySelector('dialog[open] .error') || $('notice')
  target.textContent = message
  target.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { target.hidden = true }, 6000)
}

// Link a single existing project file. The user's desktop client handles cloud transfer.
let linked, paused, checking, fileTimer, stamp, serial = 0
const writeAccess = { mode: 'readwrite' }
const linkButton = make('button', 'Link synced project…')
const unlinkButton = make('button', 'Disconnect file')
const fileStatus = make('p')
linkButton.className = unlinkButton.className = 'outline'
fileStatus.setAttribute('role', 'status')
$('openFile').after(linkButton, unlinkButton, fileStatus)
unlinkButton.hidden = true

function showFileStatus() {
  linkButton.hidden = !!linked && !paused
  linkButton.textContent = linked ? 'Resume file sync' : 'Link synced project…'
  unlinkButton.hidden = !linked
  if (!linked) {
    fileStatus.textContent = 'Link an existing Carousel Studio JSON in a private synced folder. The selected file will open and autosave here.'
    return
  }
  const state = paused ? 'Sync paused' : linked.dirty ? 'Saving file…' : 'File saved'
  $('saved').lastElementChild.textContent = state
  fileStatus.textContent = linked.handle.name + ' · ' + (paused || state + '. Check your drive app for cloud transfer.')
}

function pauseFile(reason) {
  paused = reason
  showFileStatus()
  notify(reason)
}

async function digest(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
}

async function parseFile(raw) {
  const project = readProject(raw)
  for (const slide of project.slides) if (slide.photo) await loadPhoto(slide.photo)
  return project
}

function loadLinked(project) {
  deck = project
  index = 0
  zoom = editing = null
  undo.length = redo.length = 0
  render()
  save(false)
}

function scheduleFileWrite() {
  linked.dirty = true
  serial++
  clearTimeout(fileTimer)
  fileTimer = setTimeout(() => {
    fileTimer = null
    checkFile()
  }, 1500)
}

async function checkFile(force = false) {
  if (!linked || paused || checking || fileTimer) return
  const remote = linked
  const current = serial
  const changed = () => remote !== linked || serial !== current
  checking = true
  try {
    const file = await remote.handle.getFile()
    const version = file.size + '/' + file.lastModified
    if (!force && !remote.dirty && stamp === version) return
    if (file.size > 125000000) throw Error()
    const raw = await file.text()
    const base = await digest(raw)
    if (changed()) return
    if (!remote.dirty) {
      if (base !== remote.base) {
        const updated = await parseFile(raw)
        if (changed() || document.querySelector('dialog[open]')) return
        remote.base = base
        loadLinked(updated)
        notify('Loaded changes from the linked file.')
      }
      stamp = version
      return
    }
    const local = JSON.stringify(deck)
    if (raw !== local) {
      if (base !== remote.base) {
        pauseFile('Both copies changed. Save your edits as a separate project, then disconnect and link the synced file again.')
        return
      }
      const writer = await remote.handle.createWritable()
      try {
        await writer.write(local)
        const latest = await remote.handle.getFile()
        if (changed() || latest.size !== file.size || latest.lastModified !== file.lastModified) {
          await writer.abort()
          return
        }
        await writer.close()
      } catch (e) {
        await writer.abort().catch(() => {})
        throw e
      }
    }
    remote.base = await digest(local)
    remote.dirty = changed()
    stamp = null
    save(false)
  } catch {
    if (linked === remote) pauseFile('Could not access the project file. Check file permissions and drive availability, then resume sync.')
  } finally {
    checking = false
  }
}

function disconnectFile() {
  if (!linked) return true
  if (checking) {
    notify('The file is updating. Try again in a moment.')
    return false
  }
  if (linked.dirty && !confirm('This draft has changes still waiting to be written. Disconnect anyway? Save an editable backup first to keep them.')) return false
  clearTimeout(fileTimer)
  fileTimer = stamp = linked = paused = null
  showFileStatus()
  save(false)
  return true
}

unlinkButton.onclick = disconnectFile
linkButton.onclick = async () => {
  if (!window.showOpenFilePicker) return notify('File sync requires desktop Chrome or Edge over HTTPS.')
  if (!db) return notify('Allow browser storage before linking a file.')
  linkButton.disabled = true
  try {
    if (linked) {
      if (await linked.handle.requestPermission(writeAccess) !== 'granted') throw Error()
      paused = null
      showFileStatus()
      $('project').close()
      await checkFile(true)
      return
    }
    const [handle] = await showOpenFilePicker({
      types: [{ description: 'Carousel Studio project', accept: { 'application/json': ['.json'] } }]
    })
    if (await handle.requestPermission(writeAccess) !== 'granted') throw Error()
    const file = await handle.getFile()
    if (file.size > 125000000) throw Error()
    const raw = await file.text()
    const project = await parseFile(raw)
    const base = await digest(raw)
    if (!$('project').open) return
    if (JSON.stringify(project) !== JSON.stringify(deck) &&
        !confirm('Open “' + project.name + '” and replace this browser draft? Save an editable backup first if you need the current draft.')) return
    linked = { handle, base, dirty: false }
    $('project').close()
    loadLinked(project)
  } catch (e) {
    if (e.name !== 'AbortError') notify('Choose a valid Carousel Studio project and allow read and write access.')
  } finally {
    linkButton.disabled = false
  }
}

async function startFileSync() {
  showFileStatus()
  if (!db) return
  try {
    linked = await new Promise((resolve, reject) => {
      const r = db.transaction('projects').objectStore('projects').get('linked-file')
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    if (linked) {
      if (await linked.handle.queryPermission(writeAccess) !== 'granted') {
        pauseFile('Choose Resume file sync in the project menu to allow access.')
      } else {
        showFileStatus()
        await checkFile(true)
      }
    }
  } catch {
    if (linked) pauseFile('Reconnect your project from the project menu.')
  }
  window.addEventListener('focus', () => checkFile(true))
  setInterval(() => { if (!document.hidden) checkFile() }, 5000)
  window.addEventListener('beforeunload', e => {
    if (linked?.dirty) {
      e.preventDefault()
      e.returnValue = true
    }
  })
}

function save(edited = true) {
  if (edited && linked) scheduleFileWrite()
  const status = $('saved').lastElementChild
  function failed() {
    status.textContent = 'Save failed'
    notify('Browser storage unavailable. Download an editable project from the project menu.')
  }
  if (!db) return failed()
  if (saving) {
    pending = true
    return
  }
  try {
    status.textContent = 'Saving…'
    const tx = db.transaction('projects', 'readwrite')
    tx.objectStore('projects').put(deck, 'draft')
    if (linked) tx.objectStore('projects').put(linked, 'linked-file')
    else tx.objectStore('projects').delete('linked-file')
    saving = true
    tx.oncomplete = tx.onabort = event => {
      saving = false
      if (pending) {
        pending = false
        save(false)
      } else if (event.type === 'abort') failed()
      else if (linked) showFileStatus()
      else status.textContent = 'Saved locally'
    }
  } catch {
    failed()
  }
}

function snapshot() {
  return { index, deck: { ...deck, slides: deck.slides.map(s => ({ ...s })) } }
}

function change(edit, field) {
  if (!field || editing !== field) {
    undo.push(snapshot())
    if (undo.length > 40) undo.shift()
  }
  editing = field
  redo.length = 0
  edit()
  if (!field && photos.size) {
    const used = new Set([deck, ...undo.map(state => state.deck)].flatMap(d => d.slides.map(s => s.photo)))
    for (const src of photos.keys()) if (!used.has(src)) photos.delete(src)
  }
  render(field)
  save()
}

function restore(from, to) {
  if (!from.length) return
  to.push(snapshot())
  const state = from.pop()
  deck = state.deck
  index = state.index
  editing = zoom = null
  render()
  save()
}

function go(i) {
  if (i < 0 || i >= deck.slides.length) return
  editing = null
  index = i
  render()
}

function move(i, to) {
  if (i === to || to < 0 || to >= deck.slides.length) return
  change(() => {
    deck.slides.splice(to, 0, deck.slides.splice(i, 1)[0])
    index = to
  })
}

function insert(duplicate) {
  if (deck.slides.length >= limit) return
  change(() => {
    const next = duplicate ? { ...item() } : slide(deck.theme, index + 1)
    deck.slides.splice(++index, 0, next)
  })
  if ($('content').hidden) document.querySelector('[data-tab=content]').click()
  if (!duplicate) $('title').focus({ preventScroll: true })
}

function thumbnail(i) {
  const button = make('button')
  button.className = 'thumb'
  button.draggable = true
  const mini = make('canvas')
  mini.width = 180
  button.append(mini, make('span', i + 1))
  button.onclick = () => go(i)
  button.ondragstart = e => {
    e.dataTransfer.setData('application/x-slide', i)
    e.dataTransfer.effectAllowed = 'move'
  }
  button.ondragover = e => {
    if (!e.dataTransfer.types.includes('application/x-slide')) return
    e.preventDefault()
    button.classList.add('target')
  }
  button.ondragleave = () => button.classList.remove('target')
  button.ondrop = e => {
    e.preventDefault()
    button.classList.remove('target')
    const source = e.dataTransfer.getData('application/x-slide')
    if (/^\d+$/.test(source) && deck.slides[+source]) move(+source, i)
  }
  $('slides').append(button)
}

function resize() {
  const view = $('viewport')
  const fit = Math.min((view.clientWidth - (innerWidth <= 740 ? 88 : 144)) / 1080,
    (view.clientHeight - 28) / deck.height)
  const scale = zoom || Math.max(fit, 0.1)
  $('canvas').style.width = 1080 * scale + 'px'
  $('canvas').style.height = deck.height * scale + 'px'
  view.parentElement.style.setProperty('--half', 540 * scale + 'px')
  $('amount').textContent = Math.round(scale * 100) + '%'
  $('minus').disabled = scale <= 0.1
  $('plus').disabled = scale >= 1.5
}

const globals = ['brand', 'handle', 'arrow', 'numbers', 'name', 'font', 'size', 'height']
const locals = ['title', 'body', 'bg', 'text', 'detail', 'shade']
function render(field) {
  const s = item(), n = deck.slides.length
  const list = $('slides')
  while (list.childElementCount > n) list.lastChild.remove()
  while (list.childElementCount < n) thumbnail(list.childElementCount)
  deck.slides.forEach((entry, i) => {
    if (field && locals.includes(field) && index !== i) return
    const button = list.children[i]
    button.title = 'Slide ' + (i + 1) + ' · ' + entry.title.replaceAll('\n', ' ')
    button.setAttribute('aria-label', button.title)
    button.classList.toggle('active', index === i)
    button.setAttribute('aria-current', index === i)
    draw(button.firstChild, deck, i, photos.get(entry.photo))
  })
  const label = 'Slide ' + (index + 1)
  $('position').textContent = label + ' of ' + n
  $('slideTitle').textContent = label
  $('role').textContent = index === 0 ? 'Cover' : index === n - 1 ? 'End' : 'Content'
  $('resolution').textContent = n + (n === 1 ? ' slide' : ' slides') + ' · PNG · 1080 × ' + deck.height + ' px'
  const canvas = $('viewer').open ? $('full') : $('canvas')
  draw(canvas, deck, index, photos.get(s.photo))
  canvas.setAttribute('aria-label', [label, s.title, s.body].join(' · '))
  $('progress').textContent = (index + 1) + ' / ' + n

  if (!field) {
    for (const id of [...globals, ...locals]) {
      const input = $(id)
      input[input.type === 'checkbox' ? 'checked' : 'value'] = (globals.includes(id) ? deck : s)[id]
    }
    each('[data-align]', b => active(b, b.dataset.align === s.align))
    each('[data-layout]', b => active(b, b.dataset.layout === s.layout))
    each('[data-art]', b => active(b, !s.photo && b.dataset.art === s.art))
    $('overlay').hidden = s.layout !== 'Backdrop'
    $('mediaHint').hidden = !$('overlay').hidden
    $('clearPhoto').hidden = !s.photo
    $('add').disabled = $('duplicate').disabled = n === limit
    $('remove').disabled = n === 1
    $('earlier').disabled = index === 0
    $('later').disabled = index === n - 1
    if (!$('viewer').open) list.children[index].scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  each('[data-theme]', b => active(b, b.dataset.theme === deck.theme))
  $('undo').disabled = !undo.length
  $('redo').disabled = !redo.length
  $('typeHint').hidden = deck.font !== 'Editorial'
  for (const id of ['size', 'shade']) $(id + 'Value').value = $(id).value + '%'
  for (const id of ['title', 'body']) $(id + 'Count').textContent = s[id].length + ' / ' + $(id).maxLength
  const measure = $('canvas').getContext('2d')
  measure.font = '600 15px "DM Sans"'
  $('name').style.width = Math.ceil(measure.measureText(deck.name || $('name').placeholder).width + 4) + 'px'
  resize()
}

for (const id of [...globals, ...locals]) {
  const input = $(id)
  input.oninput = () => change(() => {
    const target = globals.includes(id) ? deck : item()
    if (id === 'height') zoom = null
    if (input.type === 'checkbox') target[id] = input.checked
    else target[id] = ['size', 'height', 'shade'].includes(id) ? Number(input.value) : input.value
  }, id)
  input.onchange = () => { editing = null }
}

each('[data-tab]', tab => {
  tab.onclick = () => {
    each('[data-tab]', other => {
      active(other, other === tab)
      $(other.dataset.tab).hidden = other !== tab
    })
    document.querySelector('.panels').scrollTop = 0
  }
})

each('[data-align]', b => {
  b.onclick = () => change(() => { item().align = b.dataset.align })
})
const textBars = '<rect x="2" y="3" width="26" height="3" rx="1"/><rect x="2" y="9" width="18" height="3" rx="1"/>'
const picture = '<rect x="2" y="15" width="26" height="17" rx="2" opacity=".4"/><path d="M3 30l7-9 5 5 4-4 8 8Z"/>'
for (const layout of layouts) {
  const button = make('button')
  button.title = 'Media below text'
  let diagram = textBars + picture
  if (layout === 'Above') {
    button.title = 'Media above text'
    diagram = '<g transform="translate(0 -12)">' + picture + '</g><g transform="translate(0 20)">' + textBars + '</g>'
  } else if (layout === 'Backdrop') {
    button.title = 'Full background'
    diagram = '<rect x="1" y="2" width="28" height="31" rx="3" opacity=".35"/><g transform="translate(3 11) scale(.8)">' + textBars + '</g>'
  } else if (layout === 'Text') {
    button.title = 'Text only'
    diagram = '<g transform="translate(0 4)">' + textBars + '</g><g transform="translate(0 16)">' + textBars + '</g>'
  }
  button.innerHTML = '<svg viewBox="0 0 30 35">' + diagram + '</svg>'
  button.setAttribute('aria-label', button.title)
  button.dataset.layout = layout
  button.onclick = () => change(() => { item().layout = layout })
  $('layouts').append(button)
}
for (const [name, palette] of Object.entries(themes)) {
  const b = make('button')
  b.dataset.theme = name
  b.append(make('b', name))
  for (const color of palette) {
    const swatch = make('span')
    swatch.style.background = color
    b.append(swatch)
  }
  b.onclick = () => change(() => {
    deck.theme = name
    deck.slides.forEach((s, i) => Object.assign(s, colors(name, i)))
  })
  $('themes').append(b)
}
for (const font of fonts) $('font').add(new Option(font))
for (const name of artworks) {
  const b = make('button')
  b.dataset.art = name
  if (name !== 'None') {
    const c = make('canvas')
    c.width = 240
    c.height = 120
    const ctx = c.getContext('2d')
    ctx.scale(2 / 9, 2 / 9)
    paint(ctx, name, '#ff501c', '#242128')
    b.append(c)
  }
  b.append(name)
  b.onclick = () => change(() => {
    item().photo = ''
    item().art = name
    if (item().layout === 'Text') item().layout = 'Below'
  })
  $('artworks').append(b)
}

$('undo').onclick = () => restore(undo, redo)
$('redo').onclick = () => restore(redo, undo)
$('add').onclick = () => insert(false)
$('duplicate').onclick = () => insert(true)
$('remove').onclick = () => change(() => {
  deck.slides.splice(index, 1)
  index = Math.min(index, deck.slides.length - 1)
})
$('earlier').onclick = () => move(index, index - 1)
$('later').onclick = () => move(index, index + 1)
each('.prev', b => { b.onclick = () => go((index + deck.slides.length - 1) % deck.slides.length) })
each('.next', b => { b.onclick = () => go((index + 1) % deck.slides.length) })
$('fit').onclick = $('amount').onclick = () => { zoom = null; resize() }
for (const id of ['minus', 'plus']) {
  $(id).onclick = () => {
    zoom = Math.min(1.5, Math.max(.1, parseInt($('amount').textContent) / 100 + (id === 'plus' ? .1 : -.1)))
    resize()
    const view = $('viewport')
    view.scrollTo((view.scrollWidth - view.clientWidth) / 2, (view.scrollHeight - view.clientHeight) / 2)
  }
}
new ResizeObserver(resize).observe($('viewport'))
window.onkeydown = e => {
  if (e.target.matches('input, textarea, select') || document.querySelector('dialog[open]:not(#viewer)')) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const dir = e.key === 'ArrowLeft' ? -1 : 1
    if (e.altKey && !$('viewer').open) move(index, index + dir)
    else document.querySelector(dir === -1 ? '.prev' : '.next').click()
    e.preventDefault()
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !$('viewer').open) {
    $(e.shiftKey ? 'redo' : 'undo').click()
    e.preventDefault()
  }
}

each('dialog', dialog => {
  const close = make('button')
  close.className = 'close'
  close.setAttribute('aria-label', 'Close')
  close.innerHTML = '<i data-icon="x"></i>'
  close.onclick = () => dialog.close()
  const error = make('p')
  error.hidden = true
  error.className = 'error'
  error.setAttribute('role', 'alert')
  dialog.append(close, error)
  dialog.addEventListener('close', () => { error.hidden = true })
})
each('[data-icon]', node => {
  node.outerHTML = '<svg aria-hidden="true"><use href="assets/icons.svg#' + node.dataset.icon + '"/></svg>'
})

$('files').onclick = () => $('project').showModal()
$('generate').onclick = () => $('builder').showModal()
$('export').onclick = () => $('download').showModal()
$('preview').onclick = () => { $('viewer').showModal(); render() }
$('viewer').onclose = () => render()
let startX
$('full').ontouchstart = e => { startX = e.touches[0].clientX }
$('full').ontouchend = e => {
  const dx = e.changedTouches[0].clientX - startX
  if (Math.abs(dx) > 40) document.querySelector(dx < 0 ? '.next' : '.prev').click()
}

function replace(next, newFile = false) {
  if (newFile && !disconnectFile()) return
  change(() => { deck = next; index = 0; zoom = null })
  document.querySelector('dialog[open]')?.close()
  document.querySelector('[data-tab=content]').click()
}

$('new').onclick = () => replace({ ...deck, name: 'Untitled carousel', slides: [slide(deck.theme, 0)] }, true)
$('paste').onclick = $('topic').onclick = e => {
  const ai = e.currentTarget === $('topic')
  $('pasted').hidden = ai
  $('prompt').hidden = !ai
  active($('paste'), !ai)
  active($('topic'), ai)
}

let generation
$('builder').onclose = () => generation?.abort()
$('build').onclick = async () => {
  const ai = $('pasted').hidden
  generation = new AbortController()
  const { signal } = generation
  $('build').disabled = $('topic').disabled = $('paste').disabled = true
  $('build').textContent = 'Creating slides…'
  try {
    const copy = ai ? await fromTopic($('idea').value, +$('total').value, signal) : fromText($('source').value)
    const slides = createSlides(deck.theme, copy)
    if (!signal.aborted) replace({ ...deck, name: slides[0].title.slice(0, 70), slides })
  } catch (e) {
    if (!signal.aborted) notify(ai && e instanceof TypeError ? 'Cannot reach Ollama. See “Set up local AI” above.' : e.message)
  } finally {
    $('build').textContent = 'Create slides'
    $('build').disabled = $('topic').disabled = $('paste').disabled = false
  }
}

async function loadPhoto(src) {
  if (photos.has(src)) return
  const image = new Image()
  image.src = src
  await image.decode()
  photos.set(src, image)
}

$('upload').onclick = () => $('photoFile').click()
$('clearPhoto').onclick = () => change(() => { item().photo = '' })
$('photoFile').onchange = async e => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  if (file.size > 15 * 1024 ** 2 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    return notify('Choose a JPG, PNG or WebP under 15 MB.')
  const target = item()
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
    const c = make('canvas')
    c.width = Math.max(1, Math.round(bitmap.width * scale))
    c.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = c.getContext('2d')
    ctx.fillStyle = target.bg
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(bitmap, 0, 0, c.width, c.height)
    bitmap.close()
    const src = c.toDataURL('image/jpeg', .9)
    await loadPhoto(src)
    if (deck.slides.includes(target)) change(() => {
      target.photo = src
      if (target.layout === 'Text') target.layout = 'Below'
    })
  } catch {
    notify('Unable to read this image. Try a different file.')
  }
}

$('openFile').onclick = () => $('projectFile').click()
$('projectFile').onchange = async e => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    if (file.size > 125000000) throw Error()
    const next = await parseFile(await file.text())
    if ($('project').open) replace(next, true)
  } catch {
    notify('Could not open this project. Choose a valid Carousel Studio JSON file.')
  }
}

function download(blob, extension) {
  const a = make('a')
  a.href = URL.createObjectURL(blob)
  a.download = (deck.name.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'carousel') + extension
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
$('saveFile').onclick = () => {
  download(new Blob([JSON.stringify(deck)], { type: 'application/json' }), '.json')
  $('project').close()
}
const number = i => String(i + 1).padStart(2, '0')
$('single').onclick = () => {
  $('canvas').toBlob(blob => blob ? download(blob, '-' + number(index) + '.png') : notify('Could not export image.'))
  $('download').close()
}
$('all').onclick = async () => {
  const files = {}
  const canvas = make('canvas')
  canvas.width = 1080
  $('single').disabled = $('all').disabled = true
  const original = $('all').innerHTML
  try {
    for (let i = 0; i < deck.slides.length; i++) {
      $('all').textContent = 'Exporting ' + (i + 1) + ' of ' + deck.slides.length
      draw(canvas, deck, i, photos.get(deck.slides[i].photo))
      const blob = await new Promise(resolve => canvas.toBlob(resolve))
      if (!$('download').open) return
      files[number(i) + '.png'] = new Uint8Array(await blob.arrayBuffer())
    }
    const zip = window.fflate.zipSync(files, { level: 0 })
    download(new Blob([zip], { type: 'application/zip' }), '.zip')
    $('download').close()
  } catch {
    notify('Could not export all slides. Try downloading one slide at a time.')
  } finally {
    $('all').innerHTML = original
    $('single').disabled = $('all').disabled = false
  }
}

try {
  const result = await openDraft()
  db = result.db
  if (result.draft) {
    for (const s of result.draft.slides) if (s.photo) await loadPhoto(s.photo)
    deck = result.draft
  }
} catch {
  $('saved').lastElementChild.textContent = 'Draft unavailable'
  notify('Could not load browser storage. Save a project file to keep your changes.')
}
await Promise.all([document.fonts.load('700 16px "DM Sans"'), document.fonts.load('italic 16px "Instrument Serif"'), document.fonts.load('16px "Instrument Serif"')])
render()
await startFileSync()
