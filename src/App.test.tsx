import { useAuthStore } from '@stores'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import App from './App'
import { makePlatform } from './test/fixtures'
import { mockApi } from './test/testUtils'

beforeEach(() => window.history.pushState({}, '', '/'))

describe('App', () => {
  it('shows the login page to signed out users, even on protected urls', async () => {
    window.history.pushState({}, '', '/platforms')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  it('takes signed in users home and lets them navigate', async () => {
    mockApi().get.mockResolvedValue({ platforms: [makePlatform()] })
    useAuthStore.setState({ isAuthenticated: true })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Auth Service Dashboard' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: 'Platforms' }))
    expect(await screen.findByRole('button', { name: 'Auth Service' })).toBeInTheDocument()
  })

  it('shows the not found page for unknown urls', async () => {
    window.history.pushState({}, '', '/nope')
    render(<App />)
    expect(await screen.findByText('Page Not Found')).toBeInTheDocument()
  })
})
