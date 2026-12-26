import { Login } from '@pages'
import { useAlertStore, useAuthStore } from '@stores'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { makeTokenResponse } from '../../test/fixtures'
import { currentPath, makeAxiosError, mockApi, renderWithProviders } from '../../test/testUtils'

let api: ReturnType<typeof mockApi>
beforeEach(() => {
  api = mockApi()
})

const alertState = () => useAlertStore.getState()

describe('signing in', () => {
  it('logs in and goes home', async () => {
    api.post.mockResolvedValue(makeTokenResponse())
    const { user } = renderWithProviders(<Login />)

    await user.type(screen.getByLabelText(/Username/), 'jane@example.com')
    await user.type(screen.getByLabelText(/Password/), 'secret')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    await waitFor(() => expect(currentPath()).toBe('/home'))
    expect(api.post.mock.calls[0]![1]).toEqual({ email: 'jane@example.com', password: 'secret' })
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
    expect(alertState().messageText).toBe('Login successful!')
  })

  it('lets the user try again after a failed login', async () => {
    api.post.mockRejectedValue(makeAxiosError(401))
    const { user } = renderWithProviders(<Login />)
    await user.type(screen.getByLabelText(/Username/), 'jane@example.com')
    await user.type(screen.getByLabelText(/Password/), 'wrong{Enter}')

    await waitFor(() => expect(api.post).toHaveBeenCalledOnce())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled())
    expect(screen.getByLabelText(/Username/)).toHaveValue('jane@example.com')
    expect(currentPath()).toBe('/')
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })

  it('locks the form while the request is pending', async () => {
    api.post.mockReturnValue(new Promise(() => {}))
    const { user } = renderWithProviders(<Login />)

    await user.type(screen.getByLabelText(/Username/), 'jane@example.com')
    await user.type(screen.getByLabelText(/Password/), 'secret{Enter}')

    expect(screen.getByLabelText(/Username/)).toBeDisabled()
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })
})

describe('starting a reset', () => {
  it('requests a reset email and returns to sign in', async () => {
    const { user } = renderWithProviders(<Login />)
    await user.click(screen.getByRole('button', { name: /Need to reset/ }))
    expect(screen.getByText('Enter your email to reset')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Email/), 'jane@example.com')
    await user.click(screen.getByRole('button', { name: 'Reset Account' }))

    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(api.get.mock.calls[0]![0]).toContain('/reset_init')
    expect(api.get.mock.calls[0]![1]).toEqual({ email: 'jane@example.com' })
    expect(alertState().messageText).toMatch(/Password reset initiated/)
  })
})

describe('finishing a reset', () => {
  const fillReset = async (newPassword: string, confirmPassword: string) => {
    const { user } = renderWithProviders(<Login />, { route: '/?is_reset=true' })
    await user.type(screen.getByLabelText(/Email/), 'jane@example.com')
    await user.type(screen.getByLabelText(/^New Password/), newPassword)
    await user.type(screen.getByLabelText(/Confirm New Password/), confirmPassword)
    await user.click(screen.getByRole('button', { name: 'Reset Account' }))
  }

  it('saves the new password', async () => {
    await fillReset('password1', 'password1')

    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(api.post.mock.calls[0]![1]).toEqual({ email: 'jane@example.com', password: 'password1' })
    expect(alertState().messageText).toMatch(/Password reset successful/)
  })

  it('stays on the form when the reset fails', async () => {
    api.post.mockRejectedValue(makeAxiosError(500))
    await fillReset('password1', 'password1')

    await waitFor(() => expect(screen.getByRole('button', { name: 'Reset Account' })).toBeEnabled())
    expect(api.post).toHaveBeenCalledOnce()
    expect(screen.getByLabelText(/Email/)).toHaveValue('jane@example.com')
    expect(alertState().isOpen).toBe(false)
  })

  it.each([
    ['password1', 'password2', 'Passwords do not match.'],
    ['short', 'short', 'Password must be at least 8 characters long.'],
  ])('rejects "%s" confirmed as "%s"', async (newPassword, confirmPassword, message) => {
    await fillReset(newPassword, confirmPassword)
    expect(alertState()).toMatchObject({ messageType: 'error', messageText: message })
    expect(api.post).not.toHaveBeenCalled()
  })
})

describe('messages from email links', () => {
  it.each([
    ['is_validated=true', 'Profile Validated Successfully!', 'Sign In'],
    ['is_validated=false', 'Profile could not be validated!', 'Sign In'],
    ['is_reset=true', 'Profile Reset Started Successfully!', 'Reset Password'],
    ['is_reset=false', 'Profile could not be reset!', 'Reset Password'],
  ])('explains %s and can be dismissed', async (search, message, heading) => {
    const { user } = renderWithProviders(<Login />, { route: `/?${search}` })
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.getByText(message)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText(message)).not.toBeInTheDocument()
  })

  it('does not ask for a new password after a failed reset link', () => {
    renderWithProviders(<Login />, { route: '/?is_reset=false' })
    expect(screen.queryByLabelText(/New Password/)).not.toBeInTheDocument()
  })

  it('clears the message when returning to sign in', async () => {
    const { user } = renderWithProviders(<Login />, { route: '/?is_reset=false' })
    await user.click(screen.getByRole('button', { name: 'Back to Sign In' }))
    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
