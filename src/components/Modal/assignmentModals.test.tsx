import { PprModal, PrpModal } from '@components'
import { ACTION_TYPE } from '@constants'
import { useAlertStore, usePermissionStore, usePlatformStore, useProfileStore, useRoleStore } from '@stores'
import { act, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { makePermission, makePlatform, makePpr, makeProfile, makePrp, makeRole } from '../../test/fixtures'
import { makeAxiosError, mockApi, renderWithProviders, selectOption } from '../../test/testUtils'

const lists: Record<string, unknown> = {
  '/v1/platforms': { platforms: [makePlatform()] },
  '/v1/roles': { roles: [makeRole()] },
  '/v1/permissions': { permissions: [makePermission()], platformNames: [] },
  '/v1/profiles': { profiles: [makeProfile()] },
}

let api: ReturnType<typeof mockApi>
beforeEach(() => {
  api = mockApi()
  api.get.mockImplementation(async (url) => lists[url])
})

const names: Record<string, string> = {
  Platform: 'Auth Service',
  Role: 'ADMIN',
  Permission: 'AUTHSVC_READ',
  Profile: 'Doe, Jane',
}

const variants = [
  {
    label: 'PprModal from a platform',
    open: usePlatformStore.getState().openPprModal,
    ui: <PprModal initEntity='platform' selectedEntity={makePlatform()} />,
    fixed: 'Platform',
    picks: ['Profile', 'Role'],
    selected: makePpr(),
    postUrl: '/v1/ppr',
    payload: { platformId: 1, profileId: 4, roleId: 2 },
    deleteUrl: '/v1/ppr/platform/1/profile/4/role/2',
  },
  {
    label: 'PprModal from a profile',
    open: useProfileStore.getState().openPprModal,
    ui: <PprModal initEntity='profile' selectedEntity={makeProfile()} />,
    fixed: 'Profile',
    picks: ['Platform', 'Role'],
    selected: makePpr(),
    postUrl: '/v1/ppr',
    payload: { platformId: 1, profileId: 4, roleId: 2 },
    deleteUrl: '/v1/ppr/platform/1/profile/4/role/2',
  },
  {
    label: 'PprModal from a role',
    open: useRoleStore.getState().openPprModal,
    ui: <PprModal initEntity='role' selectedEntity={makeRole()} />,
    fixed: 'Role',
    picks: ['Platform', 'Profile'],
    selected: makePpr(),
    postUrl: '/v1/ppr',
    payload: { platformId: 1, profileId: 4, roleId: 2 },
    deleteUrl: '/v1/ppr/platform/1/profile/4/role/2',
  },
  {
    label: 'PrpModal from a platform',
    open: usePlatformStore.getState().openPrpModal,
    ui: <PrpModal initEntity='platform' selectedEntity={makePlatform()} />,
    fixed: 'Platform',
    picks: ['Role', 'Permission'],
    selected: makePrp(),
    postUrl: '/v1/prp',
    payload: { platformId: 1, roleId: 2, permissionId: 3 },
    deleteUrl: '/v1/prp/platform/1/role/2/permission/3',
  },
  {
    label: 'PrpModal from a role',
    open: useRoleStore.getState().openPrpModal,
    ui: <PrpModal initEntity='role' selectedEntity={makeRole()} />,
    fixed: 'Role',
    picks: ['Platform', 'Permission'],
    selected: makePrp(),
    postUrl: '/v1/prp',
    payload: { platformId: 1, roleId: 2, permissionId: 3 },
    deleteUrl: '/v1/prp/platform/1/role/2/permission/3',
  },
  {
    label: 'PrpModal from a permission',
    open: usePermissionStore.getState().openPrpModal,
    ui: <PrpModal initEntity='permission' selectedEntity={makePermission()} />,
    fixed: 'Permission',
    picks: ['Platform', 'Role'],
    selected: makePrp(),
    postUrl: '/v1/prp',
    payload: { platformId: 1, roleId: 2, permissionId: 3 },
    deleteUrl: '/v1/prp/platform/1/role/2/permission/3',
  },
]

describe.each(variants)('$label', ({ open, ui, fixed, picks, selected, postUrl, payload, deleteUrl }) => {
  // Each store's open function takes only its own assignment type
  const openModal = open as (action: string, assignment?: unknown) => void

  it('stays closed until opened', () => {
    renderWithProviders(ui)
    expect(screen.queryByRole('button', { name: 'Assign' })).not.toBeInTheDocument()
  })

  it('assigns the picked entities and closes', async () => {
    const { user } = renderWithProviders(ui)
    act(() => openModal(ACTION_TYPE.ASSIGN))

    const submit = await screen.findByRole('button', { name: 'Assign' })
    expect(submit).toBeDisabled()
    expect(screen.getByRole('combobox', { name: new RegExp(fixed) })).toHaveAttribute('aria-disabled', 'true')

    for (const pick of picks) {
      await selectOption(user, screen.getByRole('combobox', { name: new RegExp(pick) }), names[pick]!)
    }
    await user.click(submit)

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Assign' })).not.toBeInTheDocument())
    expect(api.post).toHaveBeenCalledWith(postUrl, payload)
    expect(useAlertStore.getState().messageType).toBe('success')
  })

  it('unassigns, optionally permanently', async () => {
    const { user } = renderWithProviders(ui)

    act(() => openModal(ACTION_TYPE.UNASSIGN, selected))
    await user.click(await screen.findByRole('button', { name: 'Unassign' }))
    await waitFor(() => expect(api.delete).toHaveBeenLastCalledWith(deleteUrl))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Unassign' })).not.toBeInTheDocument())

    act(() => openModal(ACTION_TYPE.UNASSIGN, selected))
    await user.click(await screen.findByRole('checkbox', { name: /Permanently delete/ }))
    expect(screen.getByText(/Are you sure you want to delete/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.delete).toHaveBeenLastCalledWith(`${deleteUrl}/hard`))
  })

  it('stays open and shows the error when the request fails', async () => {
    api.delete.mockRejectedValue(makeAxiosError(400, 'Not allowed'))
    const { user } = renderWithProviders(ui)
    act(() => openModal(ACTION_TYPE.UNASSIGN, selected))
    await user.click(await screen.findByRole('button', { name: 'Unassign' }))

    await waitFor(() =>
      expect(useAlertStore.getState()).toMatchObject({ messageType: 'error', messageText: 'Not allowed' }),
    )
    expect(screen.getByRole('button', { name: 'Unassign' })).toBeEnabled()
  })

  it.each([ACTION_TYPE.ASSIGN, ACTION_TYPE.UNASSIGN])('cancels %s without a request', async (action) => {
    const { user } = renderWithProviders(ui)
    act(() => openModal(action, selected))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
    expect(api.delete).not.toHaveBeenCalled()
  })

  it('disables the pickers while lists load, and names entities missing from them', async () => {
    let finishLoading = () => {}
    const loaded = new Promise<void>((resolve) => (finishLoading = resolve))
    const empty = { platforms: [], roles: [], permissions: [], platformNames: [], profiles: [] }
    api.get.mockImplementation(() => loaded.then(() => empty))
    renderWithProviders(ui)
    act(() => openModal(ACTION_TYPE.ASSIGN))

    for (const pick of picks) {
      expect(screen.getByText(`Loading ${pick.toLowerCase()}s...`)).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: new RegExp(pick) })).toHaveAttribute('aria-disabled', 'true')
    }

    await act(async () => finishLoading())
    expect(await screen.findByText(new RegExp(`^${fixed} \\d+$`))).toBeInTheDocument()
  })
})
