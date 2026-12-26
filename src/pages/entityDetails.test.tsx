import { PermissionDetails, PlatformDetails, ProfileDetails, RoleDetails } from '@pages'
import { usePermissionStore, usePlatformStore, useProfileStore, useRoleStore } from '@stores'
import { screen, waitFor, within } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  DELETED_DATE,
  makeAddress,
  makeAudit,
  makePermission,
  makePlatform,
  makePpr,
  makeProfile,
  makePrp,
  makeRole,
} from '../test/fixtures'
import { currentPath, mockApi, renderWithProviders, setSuperUser } from '../test/testUtils'

let api: ReturnType<typeof mockApi>
beforeEach(() => {
  api = mockApi()
})

const renderDetails = (page: React.ReactElement, key: string) =>
  renderWithProviders(
    <Routes>
      <Route path={`/${key}s/:id`} element={page} />
      <Route path='*' element={null} />
    </Routes>,
    { route: `/${key}s/7`, history: ['/previous'] },
  )

const ppr = makePpr()
const prp = makePrp()

const cases = [
  {
    one: 'Platform',
    page: <PlatformDetails />,
    title: 'Auth Service',
    store: usePlatformStore,
    entity: makePlatform({
      id: 7,
      deletedDate: DELETED_DATE,
      platformProfileRoles: [ppr],
      platformRolePermissions: [prp],
      history: makeAudit(makePlatform(), ['PLATFORM_CREATE']),
    }),
    bare: makePlatform({ id: 7 }),
  },
  {
    one: 'Role',
    page: <RoleDetails />,
    title: 'ADMIN',
    store: useRoleStore,
    entity: makeRole({
      id: 7,
      deletedDate: DELETED_DATE,
      platformProfileRoles: [ppr],
      platformRolePermissions: [prp],
      history: makeAudit(makeRole(), ['ROLE_CREATE']),
    }),
    bare: makeRole({ id: 7 }),
  },
  {
    one: 'Permission',
    page: <PermissionDetails />,
    title: 'AUTHSVC_READ',
    store: usePermissionStore,
    entity: makePermission({
      id: 7,
      deletedDate: DELETED_DATE,
      platformRolePermissions: [prp],
      history: makeAudit(makePermission(), ['PERMISSION_CREATE']),
    }),
    bare: makePermission({ id: 7 }),
  },
  {
    one: 'Profile',
    page: <ProfileDetails />,
    title: 'Doe, Jane',
    store: useProfileStore,
    entity: makeProfile({
      id: 7,
      deletedDate: DELETED_DATE,
      platformProfileRoles: [ppr],
      history: makeAudit(makeProfile(), ['PROFILE_CREATE']),
    }),
    bare: makeProfile({ id: 7 }),
  },
]

describe.each(cases)('$one details', ({ one, page, title, store, entity, bare }) => {
  const key = one.toLowerCase()
  const renderEntity = async (data: unknown = entity) => {
    api.get.mockResolvedValue({ platforms: [], roles: [], [`${key}s`]: [data] })
    const result = renderDetails(page, key)
    await screen.findByRole('heading', { level: 1, name: title })
    return result
  }

  it('loads the entity from the url', async () => {
    await renderEntity()
    expect(api.get).toHaveBeenCalledWith(`/v1/${key}s/${key}/7`, {})
    expect(screen.getByText('Deleted Date')).toBeInTheDocument()
    expect(screen.getByText(DELETED_DATE.toLocaleString())).toBeInTheDocument()
  })

  it('leaves out what a new entity does not have', async () => {
    await renderEntity(bare)
    expect(screen.queryByText('Deleted Date')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Assign P/ })).not.toBeInTheDocument()
    expect(screen.getByText(`No history available for this ${key}`)).toBeInTheDocument()
  })

  it('goes back, or to the list', async () => {
    const { user, unmount } = await renderEntity()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(currentPath()).toBe('/previous')
    unmount()

    const second = await renderEntity()
    await second.user.click(screen.getByRole('button', { name: `Back to ${one}s` }))
    expect(currentPath()).toBe(`/${key}s`)
  })

  it('loads and hides the history', async () => {
    const { user } = await renderEntity()
    await user.click(screen.getByRole('button', { name: `View ${one} History` }))
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(`/v1/${key}s/${key}/7`, { isIncludeHistory: true }))
    expect(await screen.findByText(`Event ${key.toUpperCase()}_CREATE`)).toBeVisible()

    await user.click(await screen.findByRole('button', { name: 'Hide History' }))
    expect(store.getState().isShowHistory).toBe(false)
  })

  it('offers superusers a deleted lookup when loading fails', async () => {
    api.get.mockRejectedValue(new Error('Server is down'))
    setSuperUser()
    const { user } = renderDetails(page, key)
    expect(await screen.findByText('Server is down')).toBeInTheDocument()

    api.get.mockResolvedValue({ [`${key}s`]: [] })
    await user.click(screen.getByRole('button', { name: `Lookup Deleted ${one}` }))
    expect(await screen.findByText(`${one} not found`)).toBeInTheDocument()
  })

  it('goes to the list when loading fails', async () => {
    api.get.mockRejectedValue(new Error('Server is down'))
    const { user } = renderDetails(page, key)
    await user.click(await screen.findByRole('button', { name: `Go to ${one}s` }))
    expect(currentPath()).toBe(`/${key}s`)
  })

  it('offers superusers a deleted lookup when nothing is found', async () => {
    api.get.mockResolvedValue({ [`${key}s`]: [] })
    setSuperUser()
    const { user } = renderDetails(page, key)
    expect(await screen.findByText(`${one} not found`)).toBeInTheDocument()

    api.get.mockResolvedValue({ [`${key}s`]: [entity] })
    await user.click(screen.getByRole('button', { name: `Lookup Deleted ${one}` }))
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith(`/v1/${key}s/${key}/7`, { isIncludeDeleted: true })
  })

  it('goes back when nothing is found', async () => {
    api.get.mockResolvedValue({ [`${key}s`]: [] })
    const { user } = renderDetails(page, key)
    await user.click(await screen.findByRole('button', { name: 'Go Back' }))
    expect(currentPath()).toBe('/previous')
  })

  it('does not offer the lookup to regular users', async () => {
    api.get.mockResolvedValue({ [`${key}s`]: [] })
    const { user } = renderDetails(page, key)
    expect(await screen.findByText(`${one} not found`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Lookup Deleted/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: `${one}s` }))
    expect(currentPath()).toBe(`/${key}s`)
  })
})

describe('assignment changes', () => {
  const renderAssignments = async ({ page, one, entity }: (typeof cases)[number], isSuperUser = true) => {
    const key = one.toLowerCase()
    api.get.mockImplementation(async (url) =>
      url.endsWith('/7')
        ? { [`${key}s`]: [entity] }
        : {
            platforms: [ppr.platform],
            roles: [ppr.role],
            profiles: [ppr.profile],
            permissions: [prp.permission],
            platformNames: [],
          },
    )
    setSuperUser(isSuperUser)
    const { user } = renderDetails(page, key)
    await screen.findByRole('heading', { level: 1 })
    return user
  }

  // On the entity's own page, its id (7) replaces the one in the assignment
  it.each([
    ['Platform', 'PRP', 'Role Permission', 0, 0, '/v1/prp/platform/7/role/2/permission/3'],
    ['Platform', 'PPR', 'Profile Role', 0, 1, '/v1/ppr/platform/7/profile/4/role/2'],
    ['Role', 'PRP', 'Role Permission', 1, 0, '/v1/prp/platform/1/role/7/permission/3'],
    ['Role', 'PPR', 'Profile Role', 1, 1, '/v1/ppr/platform/1/profile/4/role/7'],
    ['Permission', 'PRP', 'Role Permission', 2, 0, '/v1/prp/platform/1/role/2/permission/7'],
    ['Profile', 'PPR', 'Profile Role', 3, 0, '/v1/ppr/platform/1/profile/7/role/2'],
  ] as const)('from a %s, opens the %s dialogs and unassigns', async (_, type, name, index, table, deleteUrl) => {
    const user = await renderAssignments(cases[index]!)

    await user.click(screen.getByRole('button', { name: `Assign ${type}` }))
    expect(await screen.findByRole('heading', { name: `Assign Platform ${name}` })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument())

    await user.click(within(screen.getAllByRole('table')[table]!).getByRole('button', { name: /Delete/ }))
    expect(await screen.findByRole('heading', { name: `Unassign Platform ${name}` })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Unassign' }))
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith(deleteUrl))
  })

  it.each(cases)('does not let regular users change them from a $one', async (details) => {
    await renderAssignments(details, false)
    expect(screen.queryByRole('button', { name: /^Assign P/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
  })
})

describe('profile fields', () => {
  const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent
  const renderProfile = async (overrides: Parameters<typeof makeProfile>[0]) => {
    api.get.mockResolvedValue({ profiles: [makeProfile({ id: 7, ...overrides })] })
    renderDetails(<ProfileDetails />, 'profile')
    await screen.findByRole('heading', { level: 1 })
  }

  it('shows contact, login and address details', async () => {
    const lastLogin = new Date('2025-04-01T12:00:00Z')
    await renderProfile({ lastLogin, loginAttempts: 2, profileAddress: makeAddress() })

    expect(valueOf('Phone')).toBe('555-0100')
    expect(valueOf('Validated')).toBe('Yes')
    expect(valueOf('Login Attempts')).toBe('2')
    expect(valueOf('Last Login Date')).toBe(lastLogin.toLocaleString())
    expect(valueOf('Street')).toBe('123 Main St')
    expect(valueOf('City, State, Postal Code')).toBe('Denver, CO 80201')
    expect(valueOf('Country')).toBe('US')
    expect(valueOf('Profile Address ID')).toBe('40')
  })

  it('falls back when details are missing', async () => {
    await renderProfile({
      email: '',
      phone: null,
      isValidated: false,
      profileAddress: makeAddress({ id: 0, country: '' }),
    })

    expect(valueOf('Email')).toBe('Not provided')
    expect(valueOf('Phone')).toBe('Not provided')
    expect(valueOf('Validated')).toBe('No')
    expect(valueOf('Login Attempts')).toBe('0')
    expect(valueOf('Last Login Date')).toBe('Never')
    expect(valueOf('Country')).toBe('Not specified')
    expect(valueOf('Profile Address ID')).toBe('None')
  })
})
