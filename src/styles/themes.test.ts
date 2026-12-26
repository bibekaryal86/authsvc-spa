import { COLORS } from '@constants'
import { createAppTheme } from '@styles'
import { describe, expect, it } from 'vitest'

describe('createAppTheme', () => {
  it.each([
    ['light', COLORS.PRIMARY.LIGHT, COLORS.BACKGROUND.LIGHT],
    ['dark', COLORS.PRIMARY.DARK, COLORS.BACKGROUND.DARK],
  ] as const)('uses the %s palette', (mode, primary, background) => {
    const { palette } = createAppTheme(mode)
    expect(palette.mode).toBe(mode)
    expect(palette.primary.main).toBe(primary)
    expect(palette.background.default).toBe(background)
  })
})
