import { artworks, paint } from './art.js'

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

function lettering(ctx, deck, item, space) {
  const lines = []
  const { font } = deck
  const head = item.title.trim().split(/\n+/)
  let size = Math.round((deck.height === 1080 ? 138 : 164) * deck.size / 100)
  let height, wide
  do {
    height = 0
    wide = false
    lines.length = 0
    function add(str, face, px, spacing, leading, headline = true) {
      ctx.font = face
      ctx.letterSpacing = spacing * px + 'px'
      if (headline && size > 65 && str.split(/\s+/).some(word => ctx.measureText(word).width > 914))
        wide = true
      for (const text of wrap(ctx, str, 914)) {
        lines.push({ text, face, spacing: ctx.letterSpacing, y: height + px * 0.79 })
        height += px * leading
      }
    }
    head.forEach((str, i) => {
      if (font === 'Editorial' && i && i === head.length - 1) {
        add(str, 'italic ' + size * 1.18 + 'px ' + serif, size * 1.18, -0.015, 1)
      } else if (font === 'Serif') {
        add(str, size + 'px ' + serif, size, -0.025, 1.04)
      } else {
        const mono = font === 'Mono'
        add(str, '750 ' + size + 'px ' + (mono ? 'monospace' : sans), size, -0.065, mono ? 1.15 : 1)
      }
    })
    if (height && item.body.trim()) height += 40
    const px = Math.min(44, size * 0.57)
    add(item.body, '450 ' + px + 'px ' + sans, px, -0.015, 1.25, false)
    size -= 3
  } while ((wide || height > space) && size > 0)
  ctx.textAlign = item.align
  const x = { left: 80, center: 540, right: 1000 }[item.align]
  for (const line of lines) {
    ctx.font = line.face
    ctx.letterSpacing = line.spacing
    ctx.fillText(line.text, x, line.y + (space - height) / 2)
  }
}

function cover(ctx, img, y, h) {
  const scale = Math.max(1080 / img.width, h / img.height)
  const w = 1080 / scale
  const crop = h / scale
  ctx.drawImage(img, (img.width - w) / 2, (img.height - crop) / 2, w, crop, 0, y, 1080, h)
}

export function draw(canvas, deck, index, photo) {
  const item = deck.slides[index]
  const h = deck.height
  const ctx = canvas.getContext('2d')
  canvas.height = canvas.width * h / 1080
  ctx.scale(canvas.width / 1080, canvas.width / 1080)
  ctx.fillStyle = item.bg
  ctx.fillRect(0, 0, 1080, h)
  const { layout, art, text, detail } = item
  const backdrop = layout === 'Backdrop'
  const separate = layout !== 'Text' && !backdrop && (photo || art !== 'None')
  const band = separate ? h * 0.375 : 0
  const top = layout === 'Above'
  if (separate || backdrop) {
    const y = top ? 150 : h - 150 - band
    if (photo) {
      cover(ctx, photo, backdrop ? 0 : y, backdrop ? h : band)
      if (backdrop) {
        ctx.fillStyle = item.bg
        ctx.globalAlpha = item.shade / 100
        ctx.fillRect(0, 0, 1080, h)
        ctx.globalAlpha = 1
      }
    } else {
      ctx.save()
      if (backdrop) ctx.globalAlpha = 1 - item.shade / 100
      const scale = backdrop ? h / 540 : band / 540
      ctx.translate(540, backdrop ? h / 2 : y + band / 2)
      ctx.scale(art === 'Wave' ? 1 : Math.min(scale, 1.16), scale)
      ctx.translate(-540, -270)
      paint(ctx, art, detail, text)
      ctx.restore()
    }
  }

  ctx.fillStyle = text
  ctx.save()
  ctx.translate(0, 155 + (top ? band : 0))
  lettering(ctx, deck, item, h - 310 - band)
  ctx.restore()
  ctx.font = '650 35px ' + sans
  ctx.textBaseline = 'middle'
  if (deck.brand) {
    ctx.save()
    ctx.translate(105, 94)
    ctx.fillStyle = detail
    for (let n = 0; n < 12; n++) {
      ctx.rotate(Math.PI / 6)
      ctx.fillRect(-6, -33, 12, 34)
    }
    ctx.restore()
    ctx.fillText(deck.brand, 154, 96, 635)
  }
  if (deck.numbers) {
    ctx.textAlign = 'right'
    const pad = n => String(n).padStart(2, '0')
    ctx.font = '550 32px ' + sans
    ctx.fillText(pad(index + 1) + ' / ' + pad(deck.slides.length), 1000, 96)
  }
  ctx.textAlign = 'left'
  ctx.font = '550 34px ' + sans
  ctx.fillText(deck.handle, 80, h - 87, 760)
  if (deck.arrow && index < deck.slides.length - 1) {
    ctx.translate(951, h - 89)
    ctx.strokeStyle = text
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(-52, 0)
    ctx.lineTo(47, 0)
    ctx.moveTo(20, -27)
    ctx.lineTo(47, 0)
    ctx.lineTo(20, 27)
    ctx.stroke()
  }
}
