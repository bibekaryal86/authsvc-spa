import { DEFAULT_PARAMS } from '@constants'
import {
  useInvalidatePermissions,
  useInvalidatePlatforms,
  useInvalidateProfiles,
  useInvalidateRoles,
  useReadPermissionById,
  useReadPlatformById,
  useReadProfileById,
  useReadRoleById,
  useUpdatePermission,
  useUpdatePlatform,
  useUpdateProfile,
  useUpdateRole,
} from '@queries'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createTestQueryClient, mockApi } from '../test/testUtils'

let api: ReturnType<typeof mockApi>
beforeEach(() => {
  api = mockApi()
})

const renderQueryHook = <T,>(hook: () => T) => {
  const queryClient = createTestQueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { ...renderHook(hook, { wrapper }), invalidate }
}

const cases = [
  {
    one: 'platform',
    many: 'platforms',
    useReadById: useReadPlatformById,
    useUpdate: useUpdatePlatform,
    useInvalidate: useInvalidatePlatforms,
  },
  {
    one: 'role',
    many: 'roles',
    useReadById: useReadRoleById,
    useUpdate: useUpdateRole,
    useInvalidate: useInvalidateRoles,
  },
  {
    one: 'permission',
    many: 'permissions',
    useReadById: useReadPermissionById,
    useUpdate: useUpdatePermission,
    useInvalidate: useInvalidatePermissions,
  },
  {
    one: 'profile',
    many: 'profiles',
    useReadById: useReadProfileById,
    useUpdate: useUpdateProfile,
    useInvalidate: useInvalidateProfiles,
  },
]

describe.each(cases)('$one queries', ({ one, many, useReadById, useUpdate, useInvalidate }) => {
  it('does not fetch without an id', () => {
    const { result } = renderQueryHook(() => useReadById(0, DEFAULT_PARAMS))
    expect(result.current.fetchStatus).toBe('idle')
    expect(api.get).not.toHaveBeenCalled()
  })

  it('returns null when nothing matches the id', async () => {
    api.get.mockResolvedValue({ [many]: [] })
    const { result } = renderQueryHook(() => useReadById(7, DEFAULT_PARAMS))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('refreshes the list and the item after an update', async () => {
    const { result, invalidate } = renderQueryHook(() => useUpdate())
    await act(async () => {
      await result.current.mutateAsync({ id: 7, payload: {} })
    })
    expect(invalidate.mock.calls).toEqual([[{ queryKey: [many] }], [{ queryKey: [one, 7] }]])
  })

  it('invalidates one item by id, or the list', () => {
    const item = renderQueryHook(() => useInvalidate(7))
    item.result.current()
    expect(item.invalidate).toHaveBeenCalledWith({ queryKey: [one, 7] })

    const list = renderQueryHook(() => useInvalidate(null))
    list.result.current()
    expect(list.invalidate).toHaveBeenCalledWith({ queryKey: [many] })
  })
})
