export const elements = {
  title: 'Headline', body: 'Description', image: 'Image or artwork',
  logo: 'Logo', brand: 'Display name', handle: 'Username', number: 'Slide number', arrow: 'Swipe arrow'
}
export const families = ['Sans', 'Serif', 'Mono', 'Serif italic']
export const ranges = {
  x: [-1080, 1080], y: [-1920, 1920], width: [10, 2160], height: [10, 3840],
  angle: [-180, 180], opacity: [0, 100], zoom: [100, 500], panX: [0, 100], panY: [0, 100],
  size: [8, 320], weight: [100, 900], tracking: [-15, 50], leading: [70, 220]
}

export function styleFor(deck, slide, key) {
  return { ...deck.styles?.[key], ...slide.styles?.[key] }
}

// Replace changed objects so undo snapshots and duplicate slides keep their original styles.
export function setStyle(deck, slide, key, patch, all) {
  function update(target, clear) {
    const next = { ...target.styles?.[key] }
    for (const [name, value] of Object.entries(patch)) {
      if (clear || value === undefined) delete next[name]
      else next[name] = value
    }
    target.styles = { ...target.styles, [key]: next }
  }
  update(all ? deck : slide, false)
  if (all) for (const s of deck.slides) if (s.styles?.[key]) update(s, true)
}

export function resetStyle(deck, slide, key, all) {
  for (const target of all ? [deck, ...deck.slides] : [slide]) {
    target.styles = { ...target.styles }
    delete target.styles[key]
  }
}

export function defaultStyle(deck, slide, key) {
  const size = Math.round((deck.height === 1080 ? 138 : 164) * deck.size / 100)
  const band = Math.round(deck.height * 0.375)
  const full = slide.layout === 'Backdrop'
  const defaults = {
    title: { size, font: deck.font, weight: deck.font === 'Serif' ? 400 : 750, leading: deck.font === 'Mono' ? 115 : 100, align: slide.align },
    body: { size: 44, weight: 450, leading: 125, align: slide.align },
    brand: { size: 35, weight: 650, label: deck.brand },
    handle: { size: 34, label: deck.handle },
    number: { size: 32, align: 'right' },
    image: { width: 1080, height: full ? deck.height : band },
    logo: { width: 66, height: 66, color: slide.detail, source: 'default', frame: 'circle' },
    arrow: { width: 100, height: 54 }
  }
  const style = {
    x: 0, y: 0, font: 'Sans', weight: 550, color: slide.text, align: 'left', tracking: 0,
    angle: 0, opacity: 100, zoom: 100, panX: 50, panY: 50, fit: 'cover',
    ...defaults[key], ...styleFor(deck, slide, key)
  }
  // Older uploads saved a rectangular fit automatically, before logos had a frame choice.
  if (key === 'logo') style.fit = style.frame
  return style
}

export const fontCache = new Map()
export async function registerFont(data) {
  if (fontCache.has(data)) return
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  const family = 'Upload' + fontCache.size
  const face = await new FontFace(family, bytes).load()
  document.fonts.add(face)
  fontCache.set(data, family)
}
