import { Permissions, Platforms, Roles } from '@pages'
import { useAlertStore, usePermissionStore } from '@stores'
import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { DELETED_DATE, makePermission, makePlatform, makeRole } from '../test/fixtures'
import { makeAxiosError, mockApi, renderWithProviders, selectOption, setSuperUser } from '../test/testUtils'

import { PermissionsModal } from './Permissions/PermissionsModal'
import { PlatformsModal } from './Platforms/PlatformsModal'
import { RolesModal } from './Roles/RolesModal'

let api: ReturnType<typeof mockApi>
beforeEach(() => {
  api = mockApi()
})

const alertState = () => useAlertStore.getState()

const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]!.textContent)

// Platforms, roles and permissions share the same page design
const entities = [
  {
    one: 'Platform',
    page: <Platforms />,
    Modal: PlatformsModal,
    items: [
      makePlatform({ id: 1, platformName: 'LIVE', platformDesc: 'Old text' }),
      makePlatform({ id: 2, platformName: 'GONE', deletedDate: DELETED_DATE }),
    ],
  },
  {
    one: 'Role',
    page: <Roles />,
    Modal: RolesModal,
    items: [
      makeRole({ id: 1, roleName: 'LIVE', roleDesc: 'Old text' }),
      makeRole({ id: 2, roleName: 'GONE', deletedDate: DELETED_DATE }),
    ],
  },
  {
    one: 'Permission',
    page: <Permissions />,
    Modal: PermissionsModal,
    items: [
      makePermission({ id: 1, permissionName: 'LIVE', permissionDesc: 'Old text' }),
      makePermission({ id: 2, permissionName: 'GONE', deletedDate: DELETED_DATE }),
    ],
  },
]

describe.each(entities)('$one page', ({ one, page, Modal, items }) => {
  const key = one.toLowerCase()
  const listUrl = `/v1/${key}s`
  const itemUrl = `${listUrl}/${key}`
  const nameField = () => screen.getByLabelText(new RegExp(`${one} Name`))
  const descField = () => screen.getByLabelText(new RegExp(`${one} Description`))
  const payload = (name: string, desc: string) => ({ [`${key}Name`]: name, [`${key}Desc`]: desc })

  const renderPage = async () => {
    api.get.mockResolvedValue({ [`${key}s`]: items, platformNames: [] })
    const result = renderWithProviders(page)
    await screen.findByRole('row', { name: /LIVE/ })
    const clickRowAction = (row: string, action: string) =>
      result.user.click(
        within(screen.getByRole('row', { name: new RegExp(row) })).getByRole('button', { name: `${action} ${key}` }),
      )
    return { ...result, clickRowAction }
  }
  const expectModalClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

  it('shows a loading state, then the list', async () => {
    let finishLoading: (value: unknown) => void = () => {}
    api.get.mockReturnValue(new Promise((resolve) => (finishLoading = resolve)))
    renderWithProviders(page)
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: `Add ${one}` })).not.toBeInTheDocument()

    finishLoading({ [`${key}s`]: items, platformNames: [] })
    expect(await screen.findByRole('button', { name: 'LIVE' })).toBeInTheDocument()
    expect(screen.getByText(`Showing 2 of 2 ${key}s`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Add ${one}` })).toBeInTheDocument()
  })

  it('hides the add button when loading fails', async () => {
    api.get.mockRejectedValue(new Error('down'))
    renderWithProviders(page)
    expect(await screen.findByText(new RegExp(`No ${key}s found`))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: `Add ${one}` })).not.toBeInTheDocument()
  })

  it('says so when nothing matches the filter', async () => {
    api.get.mockResolvedValue({ [`${key}s`]: [items[0]], platformNames: [] })
    const { user } = renderWithProviders(page)
    await screen.findByRole('row', { name: /LIVE/ })
    await selectOption(user, screen.getAllByRole('combobox')[0]!, 'Deleted Only')
    expect(screen.getByText(`No ${key}s match the selected filters.`)).toBeInTheDocument()
  })

  it('filters by status and clears the filter', async () => {
    const { user } = await renderPage()
    const status = () => screen.getAllByRole('combobox')[0]!

    await selectOption(user, status(), 'Active Only')
    expect(screen.getByText(`Showing 1 of 2 ${key}s (filtered)`)).toBeInTheDocument()
    expect(rowNames()).toEqual(['LIVE'])
    await user.click(screen.getByRole('button', { name: 'Clear All' }))
    expect(screen.getByText(`Showing 2 of 2 ${key}s`)).toBeInTheDocument()
    expect(rowNames()).toEqual(['GONE', 'LIVE'])

    await selectOption(user, status(), 'Deleted Only')
    expect(screen.getByText(`Showing 1 of 2 ${key}s (filtered)`)).toBeInTheDocument()
    expect(rowNames()).toEqual(['GONE'])
    await user.click(screen.getByTestId('CancelIcon'))
    expect(screen.getByText(`Showing 2 of 2 ${key}s`)).toBeInTheDocument()
  })

  it('lets only superusers include deleted entities', async () => {
    const { unmount } = await renderPage()
    expect(screen.queryByRole('checkbox', { name: 'Include Deleted' })).not.toBeInTheDocument()
    unmount()

    setSuperUser()
    const { user } = await renderPage()
    await user.click(screen.getByRole('checkbox', { name: 'Include Deleted' }))
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(listUrl, { isIncludeDeleted: true }))
  })

  it('creates', async () => {
    const { user } = await renderPage()
    await user.click(screen.getByRole('button', { name: `Add ${one}` }))
    await user.type(nameField(), 'NEW')
    await user.type(descField(), 'New text')
    await user.click(screen.getByRole('button', { name: `Create ${one}` }))

    await expectModalClosed()
    expect(api.post).toHaveBeenCalledWith(itemUrl, payload('NEW', 'New text'))
    expect(alertState()).toMatchObject({ messageType: 'success', messageText: `${one} created successfully!` })
  })

  it('updates', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('LIVE', 'Edit')
    expect(nameField()).toHaveValue('LIVE')

    await user.clear(descField())
    await user.type(descField(), 'New text')
    await user.click(screen.getByRole('button', { name: `Update ${one}` }))

    await expectModalClosed()
    expect(api.put).toHaveBeenCalledWith(`${itemUrl}/1`, payload('LIVE', 'New text'))
  })

  it('soft deletes for regular users', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('LIVE', 'Delete')
    expect(screen.getByText('Are you sure you want to delete "LIVE"?')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Permanently/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await expectModalClosed()
    expect(api.delete).toHaveBeenCalledWith(`${itemUrl}/1`)
  })

  it('hard deletes and restores for superusers', async () => {
    setSuperUser()
    const { user, clickRowAction } = await renderPage()

    await clickRowAction('GONE', 'Delete')
    await user.click(screen.getByRole('checkbox', { name: /Permanently/ }))
    expect(screen.getByText(/permanently delete "GONE"/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await expectModalClosed()
    expect(api.delete).toHaveBeenCalledWith(`${itemUrl}/2/hard`)

    await clickRowAction('GONE', 'Restore')
    await user.click(screen.getByRole('button', { name: 'Restore' }))
    await expectModalClosed()
    expect(api.patch).toHaveBeenCalledWith(`${itemUrl}/2/restore`, { deletedDate: null })
  })

  it('keeps the form open and explains when saving fails', async () => {
    api.put.mockRejectedValue(makeAxiosError(400, 'Name is taken'))
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('LIVE', 'Edit')
    await user.click(screen.getByRole('button', { name: `Update ${one}` }))

    await waitFor(() => expect(alertState().messageText).toBe(`Failed to update ${key}: Name is taken`))
    expect(nameField()).toBeInTheDocument()
  })

  it('warns before discarding a new entity', async () => {
    const { user } = await renderPage()
    await user.click(screen.getByRole('button', { name: `Add ${one}` }))
    await user.type(nameField(), 'NEW')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    const warning = await screen.findByRole('dialog', { name: 'Unsaved Changes' })
    await user.click(within(warning).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Unsaved Changes' })).not.toBeInTheDocument())
    expect(nameField()).toHaveValue('NEW')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'Discard Changes' }))
    await expectModalClosed()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('warns about edits, but closes an untouched form right away', async () => {
    const { user, clickRowAction } = await renderPage()
    await clickRowAction('LIVE', 'Edit')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await expectModalClosed()

    await clickRowAction('LIVE', 'Edit')
    await user.type(descField(), '!')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('dialog', { name: 'Unsaved Changes' })).toBeInTheDocument()
  })

  it('renders no form without an action', () => {
    renderWithProviders(<Modal />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('permission platform filter', () => {
  it('filters permissions by platform prefix', async () => {
    api.get.mockResolvedValue({
      permissions: [
        makePermission({ id: 1, permissionName: 'AUTHSVC_READ' }),
        makePermission({ id: 2, permissionName: 'TASKSVC_READ' }),
      ],
      platformNames: ['AUTHSVC', 'TASKSVC'],
    })
    const { user } = renderWithProviders(<Permissions />)
    await screen.findByRole('row', { name: /TASKSVC_READ/ })

    await selectOption(user, screen.getAllByRole('combobox')[1]!, 'TASKSVC')
    expect(screen.getByText('Showing 1 of 2 permissions (filtered)')).toBeInTheDocument()
    expect(rowNames()).toEqual(['TASKSVC_READ'])

    await user.click(screen.getByTestId('CancelIcon'))
    expect(usePermissionStore.getState().selectedPlatform).toBe('all')
  })
})
