import { themes, layouts, fonts, heights, slide } from './slides.js'
import { artworks } from './art.js'

export const limit = 20

function validString(value, max) {
  return typeof value === 'string' && value.length <= max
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
  if (!validString(d.name, 70) || !validString(d.brand, 35) || !validString(d.handle, 40)
      || !Object.keys(themes).includes(d.theme) || !fonts.includes(d.font) || !heights.includes(d.height)
      || typeof d.numbers !== 'boolean' || typeof d.arrow !== 'boolean'
      || !Number.isInteger(d.size) || d.size < 55 || d.size > 140
      || !d.slides.every(s => ['left', 'center', 'right'].includes(s.align)
        && layouts.includes(s.layout) && artworks.includes(s.art)
        && Number.isInteger(s.shade) && s.shade >= 0 && s.shade <= 100
        && [s.bg, s.detail, s.text].every(c => validString(c, 7) && /^#[a-f0-9]{6}$/i.test(c))
        && validString(s.photo, 6000000) && (!s.photo || /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s.photo))))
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
