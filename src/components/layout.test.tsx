import { Alert, Footer, Header, PageLayout, Spinner } from '@components'
import { INVALID_SESSION } from '@constants'
import { authService } from '@services'
import { useAlertStore, useAuthStore, useSpinnerStore, useThemeStore } from '@stores'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { makeTokenResponse } from '../test/fixtures'
import { currentPath, renderWithProviders } from '../test/testUtils'

describe('Header', () => {
  it('hides navigation when signed out', () => {
    renderWithProviders(<Header />)
    expect(screen.getByRole('link', { name: 'Auth Service' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Platforms' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Logout' })).not.toBeInTheDocument()
  })

  it('navigates between sections', async () => {
    useAuthStore.setState({ isAuthenticated: true })
    const { user } = renderWithProviders(<Header />)
    await user.click(screen.getByRole('link', { name: 'Roles' }))
    expect(currentPath()).toBe('/roles')
  })

  it('toggles the theme', async () => {
    useAuthStore.setState({ isAuthenticated: true })
    const { user } = renderWithProviders(<Header />)

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(useThemeStore.getState().mode).toBe('dark')
    expect(screen.getByRole('switch', { name: 'Dark' })).toBeChecked()

    await user.click(screen.getByRole('switch', { name: 'Dark' }))
    expect(useThemeStore.getState().mode).toBe('light')
  })

  it('logs out and returns to the login page', async () => {
    const logout = vi.spyOn(authService, 'logout').mockResolvedValue()
    useAuthStore.getState().login(makeTokenResponse())
    const { user } = renderWithProviders(<Header />, { route: '/roles' })

    await user.click(screen.getByRole('button', { name: 'Logout' }))

    await waitFor(() => expect(currentPath()).toBe('/'))
    expect(logout).toHaveBeenCalledWith(4)
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(useAlertStore.getState().messageText).toBe('Logged out successfully!')
  })
})

describe('Alert', () => {
  afterEach(() => vi.useRealTimers())

  it('renders nothing without a message', () => {
    const { container } = render(<Alert />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows a message and closes it', () => {
    vi.useFakeTimers()
    render(<Alert />)
    act(() => useAlertStore.getState().showAlert('success', 'Saved'))
    expect(screen.getByRole('alert')).toHaveTextContent('Saved')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    act(() => void vi.advanceTimersByTime(300))
    expect(useAlertStore.getState().messageText).toBeNull()
  })

  it.each([
    ['Saved', false],
    [INVALID_SESSION, true],
  ])('after 10 seconds, "%s" is still open: %s', (message, isOpen) => {
    vi.useFakeTimers()
    render(<Alert />)
    act(() => useAlertStore.getState().showAlert('info', message))
    act(() => void vi.advanceTimersByTime(10_000))
    expect(useAlertStore.getState().isOpen).toBe(isOpen)
  })
})

describe('Spinner', () => {
  it.each(['light', 'dark'] as const)('follows the loading state in %s mode', (mode) => {
    useThemeStore.setState({ mode })
    render(<Spinner />)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()

    act(() => useSpinnerStore.getState().showSpinner())
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })
})

describe('Footer', () => {
  it.each(['light', 'dark'] as const)('shows the current year in %s mode', (mode) => {
    useThemeStore.setState({ mode })
    render(<Footer />)
    expect(screen.getByText(new RegExp(`${new Date().getFullYear()}`))).toBeInTheDocument()
  })
})

describe('PageLayout', () => {
  it('renders its children', () => {
    render(
      <PageLayout maxWidth='sm' paperProps={{ id: 'paper', sx: { p: 1 } }}>
        Content
      </PageLayout>,
    )
    expect(screen.getByText('Content')).toHaveAttribute('id', 'paper')
  })
})
