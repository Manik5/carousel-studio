import { artworks, paint } from './art.js'
import { defaultStyle, styleFor, fontCache } from './elements.js'

export const themes = {
  Studio: ['#fff6e8', '#1d1b19', '#ff501c', '#c4b5fb'],
  Lagoon: ['#f3f5e3', '#103631', '#1ab99c', '#c7e765'],
  Berry: ['#fff1f4', '#371737', '#df3c79', '#ffc3a0'],
  Indigo: ['#eef4ff', '#101f40', '#8092ff', '#ace2ed'],
  Mono: ['#ffffff', '#111111', '#808080', '#cccccc']
}
export const layouts = ['Below', 'Above', 'Backdrop', 'Text']
export const fonts = ['Editorial', 'Sans', 'Serif', 'Mono']
export const heights = [1350, 1080, 1920]

export function colors(theme, index) {
  const [paper, ink, accent, tint] = themes[theme]
  const [bg, text, detail] = [
    [paper, ink, accent], [accent, ink, paper], [paper, ink, ink],
    [tint, ink, paper], [ink, paper, tint], [paper, ink, accent]
  ][index % 6]
  return { bg, text, detail }
}

export function slide(theme, index, title = '', body = '') {
  return {
    ...colors(theme, index), title, body, align: 'left', layout: 'Below',
    art: artworks[index % 6], photo: '', shade: 40
  }
}

export function example() {
  const copy = [
    ['The art of\nstanding out.', '5 design principles for a memorable\nvisual identity.'],
    ['Start with\ncontrast.', 'Pair something bold with something quiet. Let one element lead the eye.'],
    ['Give it\nspace.', 'Leave a generous margin around the one thing you want people to remember.'],
    ['Make type\ncount.', 'Choose two typefaces with different personalities. Give each a clear role.'],
    ['Own a\ncolor.', 'Pick one unmistakable accent and use it in the moments that matter.'],
    ['Repeat with\npurpose.', 'Bring back a shape, color or rhythm across your posts to make them feel connected.']
  ]
  return {
    name: 'The Art of Standing Out', height: 1350, theme: 'Studio', font: 'Editorial', size: 100,
    brand: 'Studio Forma', handle: '@studioforma', numbers: true, arrow: true,
    slides: copy.map(([title, body], i) => slide('Studio', i, title, body))
  }
}

const sans = '"DM Sans", sans-serif'
const serif = '"Instrument Serif", serif'

function wrap(ctx, text, width) {
  const lines = []
  for (const paragraph of text.trim().split(/\n+/)) {
    let line = ''
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + ' ' + word : word
      if (ctx.measureText(next).width <= width) {
        line = next
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const char of word) {
        if (ctx.measureText(line + char).width > width) {
          lines.push(line)
          line = ''
        }
        line += char
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

function type(ctx, deck, style, px, tracking = 0) {
  const family = style.font
  const serifFace = family === 'Serif' || family === 'Serif italic'
  const name = Number.isInteger(family) ? fontCache.get(deck.typefaces[family].data)
    : serifFace ? serif : family === 'Mono' ? 'monospace' : sans
  ctx.font = (family === 'Serif italic' ? 'italic ' : '') + style.weight + ' ' + px + 'px ' + name
  ctx.letterSpacing = (tracking * px + style.tracking) + 'px'
  ctx.fillStyle = style.color
  ctx.textAlign = style.align
}

function lettering(ctx, deck, item, start, space, boxes) {
  const head = item.title.trim().split(/\n+/)
  const title = defaultStyle(deck, item, 'title')
  const body = defaultStyle(deck, item, 'body')
  const autoTitle = !styleFor(deck, item, 'title').size
  const autoBody = !styleFor(deck, item, 'body').size
  const lines = []
  let size = title.size
  let height, wide
  do {
    height = 0
    wide = false
    lines.length = 0
    function add(str, key, style, px, tracking) {
      type(ctx, deck, style, px, tracking)
      if (key === 'title' && size > 65 && str.split(/\s+/).some(word => ctx.measureText(word).width > 914))
        wide = true
      for (const text of wrap(ctx, str, 914)) {
        const width = ctx.measureText(text).width
        lines.push({ text, key, style, px, tracking, width, top: height })
        height += px * style.leading / 100
      }
    }
    head.forEach((str, i) => {
      const px = autoTitle ? size : title.size
      if (title.font === 'Editorial' && i && i === head.length - 1) {
        add(str, 'title', { ...title, font: 'Serif italic',
          weight: styleFor(deck, item, 'title').weight ?? 400 }, px * 1.18, -0.015)
      } else {
        const tracking = title.font === 'Serif' ? -0.025 : ['Sans', 'Mono', 'Editorial'].includes(title.font) ? -0.065 : 0
        add(str, 'title', title, px, tracking)
      }
    })
    if (height && item.body.trim()) height += 40
    add(item.body, 'body', body, autoTitle && autoBody ? Math.min(44, size * 0.57) : body.size, -0.015)
    size -= 3
  } while (size > 0 && autoTitle && (wide || (height > space && autoBody)))
  for (const { text, key, style, px, tracking, width, top } of lines) {
    type(ctx, deck, style, px, tracking)
    const x = { left: 80, center: 540, right: 1000 }[style.align] + style.x
    const y = start + (space - height) / 2 + top + style.y
    ctx.fillText(text, x, y + px * 0.79)
    const left = x - width * ({ left: 0, center: 0.5, right: 1 }[style.align])
    const box = boxes.find(b => b.key === key)
    if (!box) boxes.push({ key, x: left, y, w: width, h: px, size: Math.max(8, Math.round(px)) })
    else {
      const end = Math.max(box.x + box.w, left + width)
      box.x = Math.min(box.x, left)
      box.w = end - box.x
      box.h = y + px - box.y
    }
  }
}

function picture(ctx, img, s) {
  const scale = (s.fit === 'contain' ? Math.min : Math.max)(s.width / img.width, s.height / img.height) * s.zoom / 100
  const w = img.width * scale, h = img.height * scale
  ctx.drawImage(img, (s.width - w) * s.panX / 100, (s.height - h) * s.panY / 100, w, h)
}

export function draw(canvas, deck, index, photos) {
  const item = deck.slides[index]
  const h = deck.height
  const ctx = canvas.getContext('2d')
  canvas.height = canvas.width * h / 1080
  ctx.scale(canvas.width / 1080, canvas.width / 1080)
  ctx.fillStyle = item.bg
  ctx.fillRect(0, 0, 1080, h)
  const boxes = []
  const style = key => defaultStyle(deck, item, key)
  function graphic(key, cx, cy, paintGraphic) {
    const s = style(key)
    const { width: w, height, angle } = s
    cx += s.x
    cy += s.y
    boxes.push({ key, x: cx - w / 2, y: cy - height / 2, w, h: height, angle })
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(angle * Math.PI / 180)
    ctx.translate(-w / 2, -height / 2)
    ctx.globalAlpha = s.opacity / 100
    ctx.beginPath()
    ctx.rect(0, 0, w, height)
    ctx.clip()
    ctx.fillStyle = ctx.strokeStyle = s.color
    paintGraphic(s)
    ctx.restore()
  }

  const { layout, art, text, detail } = item
  const photo = photos.get(item.photo)
  const backdrop = layout === 'Backdrop'
  const separate = layout !== 'Text' && !backdrop && (photo || art !== 'None')
  const band = separate ? h * 0.375 : 0
  const top = layout === 'Above'
  if (separate || (backdrop && (photo || art !== 'None'))) {
    graphic('image', 540, backdrop ? h / 2 : top ? 150 + band / 2 : h - 150 - band / 2, s => {
      if (backdrop) ctx.globalAlpha *= 1 - item.shade / 100
      if (photo) return picture(ctx, photo, s)
      // Composite the full illustration before applying transparency to its overlapping strokes.
      const layer = document.createElement('canvas')
      layer.width = canvas.width
      layer.height = Math.round((backdrop ? h : band) * canvas.width / 1080)
      const brush = layer.getContext('2d')
      const scale = (backdrop ? h : band) / 540
      brush.translate(layer.width / 2, layer.height / 2)
      brush.scale((art === 'Wave' ? 1 : Math.min(scale, 1.16)) * layer.width / 1080, layer.height / 540)
      brush.translate(-540, -270)
      paint(brush, art, detail, text)
      const z = s.zoom / 100
      ctx.drawImage(layer, (1 - z) * s.width * s.panX / 100, (1 - z) * s.height * s.panY / 100, s.width * z, s.height * z)
    })
  }
  lettering(ctx, deck, item, 155 + (top ? band : 0), h - 310 - band, boxes)
  ctx.textBaseline = 'middle'
  function label(key, value, left, cy, maxWidth) {
    if (!value) return
    const s = style(key)
    type(ctx, deck, s, s.size)
    const width = Math.min(ctx.measureText(value).width, maxWidth)
    const align = { left: 0, center: 0.5, right: 1 }[s.align]
    const x = left + s.x + maxWidth * align
    ctx.fillText(value, x, cy + s.y, maxWidth)
    boxes.push({ key, x: x - width * align, y: cy + s.y - s.size / 2, w: width, h: s.size })
  }
  const logo = style('logo')
  const brand = style('brand').label
  const showLogo = logo.source !== 'none' && (brand || logo.source !== 'default')
  if (showLogo) graphic('logo', 105, 94, s => {
    if (s.source !== 'default') {
      const img = photos.get(s.source)
      if (s.fit !== 'circle') return picture(ctx, img, s)
      const size = Math.min(s.width, s.height)
      ctx.translate((s.width - size) / 2, (s.height - size) / 2)
      ctx.beginPath()
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
      ctx.clip()
      picture(ctx, img, { ...s, width: size, height: size })
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = size / 15 // Clipping leaves the inner half of the stroke visible.
      return ctx.stroke()
    }
    ctx.scale(s.width / 66, s.height / 66)
    ctx.translate(33, 33)
    for (let n = 0; n < 12; n++) {
      ctx.rotate(Math.PI / 6)
      ctx.fillRect(-6, -33, 12, 34)
    }
  })
  label('brand', brand, showLogo ? 154 : 80, 96, 635)
  if (deck.numbers) {
    const pad = n => String(n).padStart(2, '0')
    label('number', pad(index + 1) + ' / ' + pad(deck.slides.length), 800, 96, 200)
  }
  label('handle', style('handle').label, 80, h - 87, 760)
  if (deck.arrow && index < deck.slides.length - 1) {
    graphic('arrow', 951, h - 89, s => {
      ctx.scale(s.width / 100, s.height / 54)
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(0, 27)
      ctx.lineTo(96, 27)
      ctx.moveTo(71, 2)
      ctx.lineTo(96, 27)
      ctx.lineTo(71, 52)
      ctx.stroke()
    })
  }
  return boxes
}
