import { authService } from '@services'
import { getAccessToken, setAccessToken, useAuthStore, usePlatformStore } from '@stores'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { makeAuthToken, makeTokenResponse } from '../test/fixtures'
import { makeAxiosError } from '../test/testUtils'

import { getCookie } from './useAuthStore'

const auth = () => useAuthStore.getState()

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('getCookie', () => {
  it('reads a cookie by name', () => {
    document.cookie = 'first=1'
    document.cookie = 'second=2'
    expect(getCookie('second')).toBe('2')
    expect(getCookie('missing')).toBeNull()
  })

  it('treats an empty cookie as missing', () => {
    document.cookie = 'blank='
    expect(getCookie('blank')).toBeNull()
  })
})

describe('login', () => {
  it('stores the token and session', () => {
    auth().login(makeTokenResponse({ authToken: makeAuthToken({ isSuperUser: true }) }))

    expect(getAccessToken()).toBe('access-token')
    expect(auth()).toMatchObject({ isAuthenticated: true, isSuperUser: true })
    expect(auth().authToken?.profile.id).toBe(4)
  })

  it('stays logged out without tokens', () => {
    auth().login(makeTokenResponse({ accessToken: null, authToken: null }))
    expect(auth()).toMatchObject({ isAuthenticated: false, isSuperUser: false, authToken: null })
  })

  it('persists the session but not the loading flag', () => {
    auth().login(makeTokenResponse())
    auth().setLoading(true)

    const persisted = JSON.parse(localStorage.getItem('auth-storage')!)
    expect(Object.keys(persisted.state).sort()).toEqual(['authToken', 'isAuthenticated', 'isSuperUser'])
  })
})

describe('logout', () => {
  it('calls the API and clears session, token, cookies and other stores', async () => {
    const logout = vi.spyOn(authService, 'logout').mockResolvedValue()
    auth().login(makeTokenResponse())
    document.cookie = 'csrf_token=csrf; path=/'
    usePlatformStore.getState().setSelectedStatus('active')

    await auth().logout()

    expect(logout).toHaveBeenCalledWith(4)
    expect(auth()).toMatchObject({ isAuthenticated: false, isSuperUser: false, authToken: null })
    expect(getAccessToken()).toBe('')
    expect(getCookie('csrf_token')).toBeNull()
    expect(usePlatformStore.getState().selectedStatus).toBe('all')
  })

  it('clears the session even when the API call fails', async () => {
    vi.spyOn(authService, 'logout').mockRejectedValue(new Error('down'))
    auth().login(makeTokenResponse())

    await auth().logout()
    expect(auth().isAuthenticated).toBe(false)
  })

  it('skips the API call when there is no profile', async () => {
    const logout = vi.spyOn(authService, 'logout').mockResolvedValue()
    await auth().logout()
    expect(logout).not.toHaveBeenCalled()
  })
})

describe('refreshTokens', () => {
  it('stores the new token', async () => {
    const refresh = vi
      .spyOn(authService, 'refreshToken')
      .mockResolvedValue(makeTokenResponse({ accessToken: 'refreshed' }))
    auth().login(makeTokenResponse())
    document.cookie = 'csrf_token=csrf; path=/'

    await expect(auth().refreshTokens()).resolves.toBe(true)
    expect(refresh).toHaveBeenCalledWith(4, 'csrf')
    expect(getAccessToken()).toBe('refreshed')
    expect(auth().isLoading).toBe(false)
  })

  it('logs out when the refresh token is rejected', async () => {
    vi.spyOn(authService, 'logout').mockResolvedValue()
    vi.spyOn(authService, 'refreshToken').mockRejectedValue(makeAxiosError(401))
    auth().login(makeTokenResponse())

    await expect(auth().refreshTokens()).resolves.toBe(false)
    expect(auth().isAuthenticated).toBe(false)
  })

  it.each([
    ['a server error', makeAxiosError(503)],
    ['a network error', makeAxiosError()],
    ['an unknown error', new Error('boom')],
  ])('keeps the session after %s', async (_, error) => {
    vi.spyOn(authService, 'refreshToken').mockRejectedValue(error)
    setAccessToken('old')
    useAuthStore.setState({ isAuthenticated: true })

    await expect(auth().refreshTokens()).resolves.toBe(false)
    expect(auth()).toMatchObject({ isAuthenticated: true, isLoading: false })
    expect(getAccessToken()).toBe('old')
  })
})
