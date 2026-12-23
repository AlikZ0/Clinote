/**
 * Pictures for the demo clinic, drawn on the device.
 *
 * Schematic on purpose and marked "DEMO": a drawing nobody could take for a
 * real patient's x-ray, and no photograph whose rights anyone has to clear.
 */
import type { DemoImage } from '~/services/demoData'

const WIDTH = 1200
const HEIGHT = 700
const TEETH = 12

interface Palette {
  background: string
  gum: string
  tooth: string
  root: string
}

const PALETTES: Record<DemoImage, Palette> = {
  xray: { background: '#0b0f14', gum: '#1d252e', tooth: '#c9d3da', root: '#8794a0' },
  before: { background: '#5a1f24', gum: '#c9686c', tooth: '#e2cf9f', root: '#c9686c' },
  after: { background: '#5a1f24', gum: '#d9777b', tooth: '#fbf7ec', root: '#d9777b' },
}

export async function paintDemoImage(kind: DemoImage): Promise<File | null> {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (!context) return null

  const palette = PALETTES[kind]
  context.fillStyle = palette.background
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = palette.gum
  context.fillRect(0, 60, WIDTH, 190)
  context.fillRect(0, 450, WIDTH, 190)

  const step = WIDTH / TEETH
  for (let index = 0; index < TEETH; index += 1) {
    // Front teeth are longer: enough for the row to read as a jaw.
    const middle = 1 - Math.abs(index - (TEETH - 1) / 2) / (TEETH / 2)
    const crown = 85 + middle * 30
    const x = index * step + 8
    const width = step - 16

    if (kind === 'xray') {
      const implant = index === 3
      context.fillStyle = implant ? '#ffffff' : palette.root
      const inset = implant ? width * 0.36 : width * 0.25
      context.fillRect(x + inset, 110, width - inset * 2, 140)
      context.fillStyle = palette.root
      context.fillRect(x + width * 0.25, 450, width * 0.5, 140)
    }

    context.fillStyle = palette.tooth
    // The chipped front tooth is what the crown is for.
    const chip = kind === 'before' && index === 5 ? 45 : 0
    context.beginPath()
    context.roundRect(x, 235, width, crown - chip, [12, 12, 26, 26])
    context.roundRect(x, 465 - crown, width, crown, [26, 26, 12, 12])
    context.fill()
  }

  context.fillStyle = 'rgba(255, 255, 255, 0.75)'
  context.font = '600 34px sans-serif'
  context.fillText('DEMO', 28, 44)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  return blob ? new File([blob], `${kind}.png`, { type: 'image/png' }) : null
}
