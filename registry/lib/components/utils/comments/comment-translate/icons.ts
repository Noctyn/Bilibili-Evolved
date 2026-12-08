const SVG_NS = 'http://www.w3.org/2000/svg'
const CROP_VIEWBOX = '8.5 7.2 29.5 29.5'

const TRANSLATE_PATHS = [
  'M9.58 15.9c0-0.4 0.34-0.74 0.75-0.74H29.1c0.41 0 0.75 0.33 0.75 0.75 0 0.41-0.34 0.75-0.75 0.75H10.33c-0.41 0-0.75-0.34-0.75-0.75Z',
  'M17.9 11.4c0.33-0.25 0.8-0.18 1.05 0.15l2.93 3.9c0.25 0.34 0.18 0.81-0.15 1.06-0.33 0.25-0.8 0.18-1.05-0.15l-2.93-3.91c-0.25-0.33-0.18-0.8 0.15-1.05Z',
  'M13.06 15.21c0.38-0.15 0.82 0.04 0.97 0.43 2.3 5.88 4.62 9.57 8.7 12.12 0.35 0.22 0.46 0.68 0.24 1.04-0.22 0.35-0.68 0.45-1.04 0.23-4.48-2.8-6.95-6.85-9.3-12.85-0.15-0.38 0.04-0.82 0.43-0.97Z',
  'M31.6 22.03c-0.3-0.73-1.32-0.72-1.6 0l-3.67 9.17c-0.16 0.4-0.6 0.6-0.99 0.43-0.39-0.16-0.56-0.6-0.4-0.98l3.66-9.18c0.8-2 3.62-1.96 4.4 0l3.67 9.2c0.15 0.36-0.03 0.8-0.4 0.96-0.41 0.16-0.84-0.04-1-0.42l-3.66-9.18Z',
  'M26.88 26.62c0-0.41 0.34-0.75 0.75-0.75h6.34c0.41 0 0.75 0.34 0.75 0.75 0 0.42-0.34 0.75-0.75 0.75h-6.34c-0.41 0-0.75-0.33-0.75-0.75Z',
  'M25.47 15.64c0.15-0.39 0.58-0.58 0.97-0.43 0.38 0.15 0.57 0.59 0.42 0.97-1.61 4.14-3.3 7.36-5.67 9.88-2.38 2.54-5.4 4.31-9.63 5.65-0.4 0.13-0.82-0.09-0.94-0.48-0.13-0.4 0.1-0.82 0.49-0.95 4.04-1.28 6.83-2.94 9-5.25 2.17-2.3 3.76-5.32 5.36-9.4Z',
]

const createSvgRoot = (viewBox: string, size: number, cls: string): SVGSVGElement => {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', viewBox)
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('class', cls)
  svg.setAttribute('aria-hidden', 'true')
  return svg
}

export const createTranslateIcon = (size = 16): SVGSVGElement => {
  const svg = createSvgRoot(CROP_VIEWBOX, size, 'bili-trans-icon')
  for (const d of TRANSLATE_PATHS) {
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('fill', 'currentColor')
    path.setAttribute('d', d)
    svg.appendChild(path)
  }
  return svg
}

export const createOriginalIcon = (size = 16): SVGSVGElement => {
  const svg = createSvgRoot(CROP_VIEWBOX, size, 'bili-trans-icon bili-trans-icon--active')
  const aLeg = document.createElementNS(SVG_NS, 'path')
  aLeg.setAttribute('fill', 'currentColor')
  aLeg.setAttribute(
    'd',
    'M15.4 11.4c-0.32-0.78-1.42-0.78-1.74 0l-4.1 10.2c-0.16 0.41 0.04 0.87 0.45 1.03 0.41 0.16 0.87-0.04 1.03-0.45l3.49-8.68 3.49 8.68c0.16 0.41 0.62 0.61 1.03 0.45 0.41-0.16 0.61-0.62 0.45-1.03l-4.1-10.2Z',
  )
  const aBar = document.createElementNS(SVG_NS, 'path')
  aBar.setAttribute('fill', 'currentColor')
  aBar.setAttribute(
    'd',
    'M10.8 18.6c0-0.44 0.36-0.8 0.8-0.8h5.86c0.44 0 0.8 0.36 0.8 0.8s-0.36 0.8-0.8 0.8h-5.86c-0.44 0-0.8-0.36-0.8-0.8Z',
  )

  const wGroup = document.createElementNS(SVG_NS, 'g')
  wGroup.setAttribute('transform', 'translate(10.5, 6.8) scale(0.84)')
  for (const idx of [0, 1, 2, 5]) {
    const p = document.createElementNS(SVG_NS, 'path')
    p.setAttribute('fill', 'currentColor')
    p.setAttribute('d', TRANSLATE_PATHS[idx])
    wGroup.appendChild(p)
  }

  svg.append(aLeg, aBar, wGroup)
  return svg
}

export const createLoadingIcon = (size = 14): SVGSVGElement => {
  const svg = createSvgRoot('0 0 24 24', size, 'bili-trans-icon bili-trans-icon--spin')
  const track = document.createElementNS(SVG_NS, 'circle')
  track.setAttribute('cx', '12')
  track.setAttribute('cy', '12')
  track.setAttribute('r', '9')
  track.setAttribute('fill', 'none')
  track.setAttribute('stroke', 'currentColor')
  track.setAttribute('stroke-width', '2.2')
  track.setAttribute('stroke-opacity', '0.25')

  const arc = document.createElementNS(SVG_NS, 'path')
  arc.setAttribute('fill', 'none')
  arc.setAttribute('stroke', 'currentColor')
  arc.setAttribute('stroke-width', '2.2')
  arc.setAttribute('stroke-linecap', 'round')
  arc.setAttribute('d', 'M12 3a9 9 0 0 1 9 9')

  svg.append(track, arc)
  return svg
}
