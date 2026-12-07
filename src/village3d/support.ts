/** Small, dependency-free checks used before the 3-D village (and Three.js) is loaded. */
/** True when this browser can create a WebGL context (and the page was not told to pretend otherwise). */
export function webglAvailable(): boolean {
  try {
    if (new URLSearchParams(location.search).has('nowebgl') || localStorage.getItem('ccv:forceNoWebGL') === '1') return false
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}

/** Starting graphics quality for 'auto': low on small touch screens, high elsewhere (the engine may still drop to low). */
export function autoQuality(): 'high' | 'low' {
  try {
    const coarse = matchMedia('(pointer: coarse)').matches
    const small = Math.min(screen.width, screen.height) < 600
    const cores = navigator.hardwareConcurrency || 4
    return (coarse && small) || cores <= 2 ? 'low' : 'high'
  } catch { return 'high' }
}
