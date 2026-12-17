import { themes, layouts, fonts, heights, slide } from './slides.js'
import { artworks } from './art.js'
import { elements, families, ranges } from './elements.js'

export const limit = 20
export const projectLimit = 200000000

function validString(value, max) {
  return typeof value === 'string' && value.length <= max
}

function validStyles(styles, faces) {
  if (styles === undefined) return true
  if (!styles || typeof styles !== 'object' || Array.isArray(styles)) return false
  return Object.entries(styles).every(([key, style]) => {
    if (!Object.hasOwn(elements, key) || !style || typeof style !== 'object' || Array.isArray(style)) return false
    return Object.entries(style).every(([name, value]) => {
      if (Object.hasOwn(ranges, name)) {
        const [min, max] = ranges[name]
        return Number.isInteger(value) && value >= min && value <= max
      }
      if (name === 'font') return families.includes(value) || (key === 'title' && value === 'Editorial')
        || (Number.isInteger(value) && value >= 0 && value < faces.length)
      if (name === 'label') return ['brand', 'handle'].includes(key) && validString(value, key === 'brand' ? 35 : 40)
      if (name === 'source') return key === 'logo' && (['none', 'default'].includes(value)
        || (validString(value, 1600000) && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)))
      if (name === 'align') return ['left', 'center', 'right'].includes(value)
      if (name === 'frame') return key === 'logo' && ['circle', 'cover', 'contain'].includes(value)
      if (name === 'fit') return ['cover', 'contain'].includes(value) || (key === 'logo' && value === 'circle')
      return name === 'color' && validString(value, 7) && /^#[a-f0-9]{6}$/i.test(value)
    })
  })
}

function checkCopy(slides) {
  if (!Array.isArray(slides) || !slides.length || slides.length > limit)
    throw Error('Use 1 to 20 slides per carousel.')
  if (!slides.every(s => s && validString(s.title, 100) && validString(s.body, 400)))
    throw Error('Each slide needs a headline of up to 100 characters and a description of up to 400.')
}

export function readProject(json) {
  const d = JSON.parse(json)
  checkCopy(d.slides)
  const faces = d.typefaces === undefined ? [] : d.typefaces
  if (!Array.isArray(faces) || faces.length > 6 || !faces.every(face => face && validString(face.name, 100)
      && validString(face.data, 5600000) && /^[A-Za-z0-9+/]+=*$/.test(face.data))
      || !validStyles(d.styles, faces)
      || !validString(d.name, 70) || !validString(d.brand, 35) || !validString(d.handle, 40)
      || !Object.keys(themes).includes(d.theme) || !fonts.includes(d.font) || !heights.includes(d.height)
      || typeof d.numbers !== 'boolean' || typeof d.arrow !== 'boolean'
      || !Number.isInteger(d.size) || d.size < 55 || d.size > 140
      || !d.slides.every(s => ['left', 'center', 'right'].includes(s.align)
        && layouts.includes(s.layout) && artworks.includes(s.art)
        && Number.isInteger(s.shade) && s.shade >= 0 && s.shade <= 100
        && [s.bg, s.detail, s.text].every(c => validString(c, 7) && /^#[a-f0-9]{6}$/i.test(c))
        && validStyles(s.styles, faces)
        && validString(s.photo, 6000000) && (!s.photo || /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(s.photo))))
    throw Error('Choose a valid Carousel Studio project file.')
  return d
}

export function fromText(source) {
  const parts = source.trim().split(/\r?\n\s*\r?\n/)
  return parts.map(part => {
    const [title, ...lines] = part.trim().split(/\r?\n/)
    return { title, body: lines.join('\n') }
  })
}

export function createSlides(theme, copy) {
  checkCopy(copy)
  if (copy.some(s => !s.title.trim())) throw Error('Enter a headline for each slide.')
  return copy.map(({ title, body }, i) => slide(theme, i, title, body))
}

export async function fromTopic(idea, total, signal) {
  if (!idea.trim() || !Number.isInteger(total) || total < 2 || total > limit)
    throw Error('Enter a topic and choose 2 to 20 slides.')
  const response = await fetch('http://127.0.0.1:11434/api/generate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({
      model: 'qwen2.5:1.5b', stream: false,
      prompt: 'Return a JSON array of ' + total + ' Instagram slides including a cover. Each needs a short title and a concise body. Use the language of the topic. Topic: ' + idea,
      format: {
        type: 'array', minItems: total, maxItems: total,
        items: {
          type: 'object', required: ['title', 'body'],
          properties: { title: { type: 'string', maxLength: 80 }, body: { type: 'string', maxLength: 250 } }
        }
      }
    })
  })
  if (!response.ok) throw Error('Check that the local Ollama model is installed.')
  const slides = JSON.parse((await response.json()).response)
  if (slides.length !== total) throw Error('The model returned an incomplete carousel. Try again.')
  return slides
}

export function openDraft() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('carousel-studio', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('projects')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const draft = db.transaction('projects').objectStore('projects').get('draft')
      draft.onerror = () => reject(draft.error)
      draft.onsuccess = () => resolve({ db, draft: draft.result })
    }
  })
}
