import type { PostProcessorModule } from 'i18next'

/**
 * Pseudo-locale for layout tests: wraps each translated string in RTL isolate
 * marks and lengthens it by roughly 40%, so overflow and bidi survive the
 * strings being translated later.
 */
export const qpsRtl: PostProcessorModule = {
  type: 'postProcessor',
  name: 'qps',
  process(value: string) {
    if (typeof value !== 'string' || value.length === 0) return value
    const padding = '·'.repeat(Math.max(2, Math.ceil(value.length * 0.4)))
    return `\u2067${value} ${padding}\u2069`
  },
}
