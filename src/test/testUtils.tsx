import { useAuthStore } from '@stores'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { apiHelperCore } from '@utils'
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios'
import React from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { vi } from 'vitest'

export const createTestQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })

// Not app code, so fast refresh does not matter here
// eslint-disable-next-line react-refresh/only-export-components
const LocationDisplay: React.FC = () => {
  const { pathname } = useLocation()
  return <div data-testid='location'>{pathname}</div>
}

interface RenderOptions {
  route?: string
  history?: string[]
}

export const renderWithProviders = (ui: React.ReactElement, { route = '/', history = [] }: RenderOptions = {}) => {
  const user = userEvent.setup()
  const queryClient = createTestQueryClient()
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[...history, route]} initialIndex={history.length}>
        {ui}
        <LocationDisplay />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { user, queryClient, ...result }
}

export const currentPath = () => screen.getByTestId('location').textContent

/** Replaces the HTTP layer, leaving services, queries, stores and components real */
export const mockApi = () => ({
  get: vi.spyOn(apiHelperCore, 'get').mockResolvedValue({}),
  post: vi.spyOn(apiHelperCore, 'post').mockResolvedValue({}),
  put: vi.spyOn(apiHelperCore, 'put').mockResolvedValue({}),
  patch: vi.spyOn(apiHelperCore, 'patch').mockResolvedValue({}),
  delete: vi.spyOn(apiHelperCore, 'delete').mockResolvedValue({}),
})

export const setSuperUser = (isSuperUser = true) => useAuthStore.setState({ isAuthenticated: true, isSuperUser })

export const makeAxiosError = (status?: number, errMsg?: string) => {
  const config: InternalAxiosRequestConfig = { headers: new AxiosHeaders() }
  const response =
    status === undefined
      ? undefined
      : {
          status,
          statusText: '',
          headers: {},
          config,
          data: errMsg ? { responseMetadata: { responseStatusInfo: { errMsg } } } : {},
        }
  return new AxiosError('Request failed', undefined, config, {}, response)
}

/** Picks an option from an MUI Select */
export const selectOption = async (user: UserEvent, combobox: HTMLElement, option: string) => {
  await user.click(combobox)
  await user.click(await screen.findByRole('option', { name: option }))
}
