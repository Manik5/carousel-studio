// The same artwork is scaled to the editor, thumbnails and exported slides.
export const artworks = ['Wave', 'Bloom', 'Orbit', 'Stack', 'Loop', 'Sun', 'None']

function petal(ctx, x, y, angle, width, height, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(0, -height / 2, width / 2, height / 2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function wave(ctx, color, loop) {
  const gradient = ctx.createLinearGradient(-1, -0.5, 1, 0.6)
  gradient.addColorStop(0, '#38080b')
  gradient.addColorStop(0.24, color)
  gradient.addColorStop(0.48, color)
  gradient.addColorStop(0.76, '#ffdda8')
  gradient.addColorStop(1, color)
  for (let i = 0; i <= 275; i++) {
    const t = i / 275
    const a = t * Math.PI * 2
    const x = loop ? 540 + 290 * Math.cos(a) : -180 + t * 1440 - 165 * Math.sin(a * 2)
    const y = loop ? 270 + 120 * Math.sin(a) : 287 - 100 * Math.sin(a * 2 - 0.7)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(loop ? a + 0.55 : a * 1.5 + 0.6)
    ctx.scale(loop ? 130 : 128, loop ? 145 : 199)
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(0, 0, 1, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = 0.024
    ctx.strokeStyle = '#2c070535'
    ctx.stroke()
    ctx.restore()
  }
}

export function paint(ctx, art, color, ink) {
  switch (art) {
    case 'Wave':
    case 'Loop':
      wave(ctx, color, art === 'Loop')
      break
    case 'Bloom':
      for (let i = 0; i < 16; i++) petal(ctx, 540, 270, i * Math.PI / 8, 130, 270, color)
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(540, 270, 68, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'Orbit':
      ctx.strokeStyle = color
      ctx.lineWidth = 9
      for (let i = 0; i < 24; i++) {
        ctx.beginPath()
        ctx.ellipse(340 + i * 18, 270, 252, 143, (i - 12) * 0.098, 0, Math.PI * 2)
        ctx.stroke()
      }
      break
    case 'Stack':
      for (let i = 0; i < 8; i++) {
        ctx.save()
        ctx.translate(540, 270)
        ctx.rotate(-i * 0.105)
        ctx.fillStyle = i % 2 ? ink : color
        ctx.fillRect(-270 + 15 * i, -180 + i * 11, 540 - 30 * i, 360 - i * 22)
        ctx.restore()
      }
      break
    case 'Sun':
      for (let i = 0; i < 32; i++) {
        ctx.save()
        ctx.translate(540, 270)
        ctx.rotate(Math.PI * i / 16)
        ctx.fillStyle = i % 2 ? ink : color
        ctx.fillRect(-15, 60, 30, i % 2 ? 150 : 208)
        ctx.restore()
      }
  }
}
