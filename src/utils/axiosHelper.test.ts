import { setAccessToken, useAlertStore, useAuthStore, useSpinnerStore } from '@stores'
import { apiHelperCore, extractAxiosErrorMessage } from '@utils'
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { describe, expect, it, vi } from 'vitest'

import { makeAxiosError } from '../test/testUtils'

const respond = (config: InternalAxiosRequestConfig, status = 200, data: unknown = { ok: true }): AxiosResponse => ({
  config,
  status,
  data,
  statusText: '',
  headers: {},
})

const okAdapter = () => vi.fn(async (config: InternalAxiosRequestConfig) => respond(config))

const failingAdapter = (status: number) =>
  vi.fn(async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    throw new AxiosError('failed', undefined, config, {}, respond(config, status, {}))
  })

const mockRefresh = (isSuccess: boolean) => {
  const refreshTokens = vi.fn(async () => {
    if (isSuccess) setAccessToken('new-token')
    return isSuccess
  })
  useAuthStore.setState({ refreshTokens })
  return refreshTokens
}

describe('extractAxiosErrorMessage', () => {
  it('prefers the message sent by the API', () => {
    expect(extractAxiosErrorMessage(makeAxiosError(400, 'Name is taken'))).toBe('Name is taken')
  })

  it.each([
    [401, 'Unauthorized - Please login again'],
    [403, 'Forbidden - You do not have permission'],
    [404, 'Resource not found'],
    [418, 'Client error - Please check your request'],
    [500, 'Server error - Please try again later'],
    [502, 'Bad gateway - Service temporarily unavailable'],
    [503, 'Service unavailable - Please try again later'],
    [504, 'Gateway timeout - Service took too long to respond'],
    [599, 'Server error - Please try again later'],
    [302, 'An unexpected error occurred'],
  ])('maps status %i to "%s"', (status, message) => {
    expect(extractAxiosErrorMessage(makeAxiosError(status))).toBe(message)
  })

  it('reports a network error when there was no response', () => {
    expect(extractAxiosErrorMessage(makeAxiosError())).toBe('Network error - Please check your connection')
  })

  it.each([[null], [new Error('boom')], [new AxiosError('no request')]])('falls back for %o', (error) => {
    expect(extractAxiosErrorMessage(error)).toBe('An unexpected error occurred')
  })
})

describe('apiHelperCore requests', () => {
  it('sends each method with its url, data and params', async () => {
    const adapter = okAdapter()

    await expect(apiHelperCore.get('/a', { q: 1 }, { adapter })).resolves.toEqual({ ok: true })
    await apiHelperCore.post('/b', { x: 1 }, { adapter })
    await apiHelperCore.put('/c', { x: 2 }, { adapter })
    await apiHelperCore.patch('/d', { x: 3 }, { adapter })
    await apiHelperCore.delete('/e', { adapter })

    const sent = adapter.mock.calls.map(([{ method, baseURL, url, data, params }]) => ({
      method,
      url: `${baseURL}${url}`,
      data,
      params,
    }))
    expect(sent).toEqual([
      { method: 'get', url: '/api/a', data: undefined, params: { q: 1 } },
      { method: 'post', url: '/api/b', data: '{"x":1}', params: undefined },
      { method: 'put', url: '/api/c', data: '{"x":2}', params: undefined },
      { method: 'patch', url: '/api/d', data: '{"x":3}', params: undefined },
      { method: 'delete', url: '/api/e', data: undefined, params: undefined },
    ])
  })

  it('fills in the platform id and sends the app id header', async () => {
    const adapter = okAdapter()
    await apiHelperCore.get('/platform/{platformId}/login', undefined, { adapter })

    const config = adapter.mock.calls[0]![0]
    expect(config.url).toBe('/platform/99/login')
    expect(config.headers.get('x-auth-appid')).toBe('99')
  })

  it('sends the access token unless noAuth is set', async () => {
    setAccessToken('my-token')
    const adapter = okAdapter()
    await apiHelperCore.get('/a', undefined, { adapter })
    await apiHelperCore.get('/a', undefined, { adapter, noAuth: true, withCredentials: true })

    expect(adapter.mock.calls[0]![0].headers.get('Authorization')).toBe('Bearer my-token')
    expect(adapter.mock.calls[1]![0].headers.has('Authorization')).toBe(false)
    expect(adapter.mock.calls[1]![0].withCredentials).toBe(true)
  })

  it.each([
    [undefined, true],
    [true, true],
    [false, false],
  ])('with showSpinner %s, shows the spinner during the request: %s', async (showSpinner, expected) => {
    let isLoadingDuringRequest: boolean | undefined
    await apiHelperCore.get('/a', undefined, {
      ...(showSpinner === undefined ? {} : { showSpinner }),
      adapter: async (config) => {
        isLoadingDuringRequest = useSpinnerStore.getState().isLoading
        return respond(config)
      },
    })

    expect(isLoadingDuringRequest).toBe(expected)
    expect(useSpinnerStore.getState().isLoading).toBe(false)
  })
})

describe('apiHelperCore errors', () => {
  it('shows an alert, hides the spinner and rethrows', async () => {
    await expect(apiHelperCore.get('/a', undefined, { adapter: failingAdapter(404) })).rejects.toThrow('failed')

    expect(useAlertStore.getState()).toMatchObject({ messageType: 'error', messageText: 'Resource not found' })
    expect(useSpinnerStore.getState().isLoading).toBe(false)
  })

  it('does not show an alert when showError is false', async () => {
    await expect(
      apiHelperCore.get('/a', undefined, { adapter: failingAdapter(404), showError: false }),
    ).rejects.toThrow()

    expect(useAlertStore.getState().isOpen).toBe(false)
  })
})

describe('token refresh on 401', () => {
  it('refreshes and retries with the new token', async () => {
    setAccessToken('old-token')
    const refreshTokens = mockRefresh(true)
    const sentTokens: unknown[] = []
    const adapter = async (config: InternalAxiosRequestConfig) => {
      sentTokens.push(config.headers.get('Authorization'))
      if (sentTokens.length === 1) throw new AxiosError('failed', undefined, config, {}, respond(config, 401, {}))
      return respond(config)
    }

    await expect(apiHelperCore.get('/a', undefined, { adapter })).resolves.toEqual({ ok: true })
    expect(refreshTokens).toHaveBeenCalledOnce()
    expect(sentTokens).toEqual(['Bearer old-token', 'Bearer new-token'])
  })

  it('gives up after two retries', async () => {
    const refreshTokens = mockRefresh(true)
    const adapter = failingAdapter(401)

    await expect(apiHelperCore.get('/a', undefined, { adapter })).rejects.toThrow()
    expect(refreshTokens).toHaveBeenCalledTimes(2)
    expect(adapter).toHaveBeenCalledTimes(3)
  })

  it('does not retry when the refresh fails', async () => {
    mockRefresh(false)
    const adapter = failingAdapter(401)

    await expect(apiHelperCore.get('/a', undefined, { adapter })).rejects.toThrow()
    expect(adapter).toHaveBeenCalledOnce()
  })

  it.each(['/logout', '/refresh'])('does not refresh when %s itself fails', async (url) => {
    const refreshTokens = mockRefresh(true)

    await expect(apiHelperCore.get(url, undefined, { adapter: failingAdapter(401) })).rejects.toThrow()
    expect(refreshTokens).not.toHaveBeenCalled()
  })
})
