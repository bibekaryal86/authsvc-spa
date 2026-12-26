import { Home, NotFound } from '@pages'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { currentPath, renderWithProviders } from '../test/testUtils'

describe('Home', () => {
  it.each(['Platforms', 'Profiles', 'Roles', 'Permissions'])('links to %s', async (title) => {
    const { user } = renderWithProviders(<Home />)
    await user.click(screen.getByRole('heading', { name: title }))
    expect(currentPath()).toBe(`/${title.toLowerCase()}`)
  })
})

describe('NotFound', () => {
  it('offers ways out', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const { user } = renderWithProviders(<NotFound />, { route: '/nope' })

    await user.click(screen.getByRole('button', { name: 'Go Back' }))
    expect(back).toHaveBeenCalledOnce()

    await user.click(screen.getByRole('link', { name: 'Go Home' }))
    expect(currentPath()).toBe('/')
  })
})
