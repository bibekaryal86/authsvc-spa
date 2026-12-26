import { DEFAULT_PARAMS } from '@constants'
import {
  authService,
  permissionService,
  platformService,
  pprService,
  profileService,
  prpService,
  roleService,
} from '@services'
import type { ProfileRequest } from '@types'
import { beforeEach, describe, expect, it } from 'vitest'

import { mockApi } from '../test/testUtils'

let api: ReturnType<typeof mockApi>
beforeEach(() => {
  api = mockApi()
})

const withDeleted = { ...DEFAULT_PARAMS, isIncludeDeleted: true }

const entityServices = [
  {
    name: 'platform',
    base: '/v1/platforms',
    payload: { platformName: 'A', platformDesc: 'B' },
    readAll: platformService.readPlatforms,
    readOne: platformService.readPlatform,
    update: platformService.updatePlatform,
    remove: platformService.deletePlatform,
    restore: platformService.restorePlatform,
  },
  {
    name: 'role',
    base: '/v1/roles',
    payload: { roleName: 'A', roleDesc: 'B' },
    readAll: roleService.readRoles,
    readOne: roleService.readRole,
    update: roleService.updateRole,
    remove: roleService.deleteRole,
    restore: roleService.restoreRole,
  },
  {
    name: 'permission',
    base: '/v1/permissions',
    payload: { permissionName: 'A', permissionDesc: 'B' },
    readAll: permissionService.readPermissions,
    readOne: permissionService.readPermission,
    update: permissionService.updatePermission,
    remove: permissionService.deletePermission,
    restore: permissionService.restorePermission,
  },
  {
    name: 'profile',
    base: '/v1/profiles',
    payload: { firstName: 'A' },
    readAll: profileService.readProfiles,
    readOne: profileService.readProfile,
    update: profileService.updateProfile,
    remove: profileService.deleteProfile,
    restore: profileService.restoreProfile,
  },
]

describe.each(entityServices)('$name service', ({ name, base, payload, readAll, readOne, ...service }) => {
  const itemUrl = `${base}/${name}`

  it('reads all and one, with and without params', async () => {
    await readAll()
    await readAll(withDeleted)
    await readOne(7)
    await readOne(7, withDeleted)

    expect(api.get.mock.calls).toEqual([
      [base, {}],
      [base, { isIncludeDeleted: true }],
      [`${itemUrl}/7`, {}],
      [`${itemUrl}/7`, { isIncludeDeleted: true }],
    ])
  })

  it('updates', async () => {
    await service.update(7, payload)
    expect(api.put).toHaveBeenCalledWith(`${itemUrl}/7`, payload)
  })

  it('soft and hard deletes', async () => {
    await service.remove(7, false)
    await service.remove(7, true)
    expect(api.delete.mock.calls).toEqual([[`${itemUrl}/7`], [`${itemUrl}/7/hard`]])
  })

  it('restores', async () => {
    await service.restore(7)
    expect(api.patch).toHaveBeenCalledWith(`${itemUrl}/7/restore`, { deletedDate: null })
  })
})

describe('creating entities', () => {
  it('posts to each entity', async () => {
    const platform = { platformName: 'A', platformDesc: 'B' }
    const role = { roleName: 'A', roleDesc: 'B' }
    const permission = { permissionName: 'A', permissionDesc: 'B' }
    await platformService.createPlatform(platform)
    await roleService.createRole(role)
    await permissionService.createPermission(permission)

    expect(api.post.mock.calls).toEqual([
      ['/v1/platforms/platform', platform],
      ['/v1/roles/role', role],
      ['/v1/permissions/permission', permission],
    ])
  })
})

describe('profile credentials', () => {
  it('updates email and password', async () => {
    const email = { oldEmail: 'a@b.c', newEmail: 'd@e.f' }
    const password = { email: 'a@b.c', password: 'password1' }
    await profileService.updateProfileEmail(7, email)
    await profileService.updateProfilePassword(7, password)

    expect(api.put.mock.calls).toEqual([
      ['/v1/profiles/platform/{platformId}/profile/7/email', email],
      ['/v1/profiles/platform/{platformId}/profile/7/password', password],
    ])
  })
})

describe('assignment services', () => {
  it('assigns and unassigns platform profile roles', async () => {
    const request = { platformId: 1, profileId: 2, roleId: 3 }
    await pprService.assignPpr(request)
    await pprService.unassignPpr(request, false)
    await pprService.unassignPpr(request, true)

    expect(api.post).toHaveBeenCalledWith('/v1/ppr', request)
    expect(api.delete.mock.calls).toEqual([
      ['/v1/ppr/platform/1/profile/2/role/3'],
      ['/v1/ppr/platform/1/profile/2/role/3/hard'],
    ])
  })

  it('assigns and unassigns platform role permissions', async () => {
    const request = { platformId: 1, roleId: 2, permissionId: 3 }
    await prpService.assignPrp(request)
    await prpService.unassignPrp(request, false)
    await prpService.unassignPrp(request, true)

    expect(api.post).toHaveBeenCalledWith('/v1/prp', request)
    expect(api.delete.mock.calls).toEqual([
      ['/v1/prp/platform/1/role/2/permission/3'],
      ['/v1/prp/platform/1/role/2/permission/3/hard'],
    ])
  })
})

describe('auth service', () => {
  const noAuth = { noAuth: true }

  it('logs in with credentials', async () => {
    await authService.login('a@b.c', 'secret')
    expect(api.post).toHaveBeenCalledWith(
      '/v1/cors/platform/{platformId}/login',
      { email: 'a@b.c', password: 'secret' },
      { withCredentials: true, noAuth: true },
    )
  })

  it('refreshes with the csrf token', async () => {
    await authService.refreshToken(7, 'csrf')
    expect(api.get).toHaveBeenCalledWith('/v1/cors/platform/{platformId}/profile/7/refresh', undefined, {
      withCredentials: true,
      headers: { 'x-auth-csrf': 'csrf' },
      noAuth: true,
    })
  })

  it('logs out, and starts validation and reset', async () => {
    await authService.logout(7)
    await authService.validateProfileInit('a@b.c')
    await authService.resetProfileInit('a@b.c')

    expect(api.get.mock.calls).toEqual([
      ['/v1/cors/platform/{platformId}/profile/7/logout', {}, noAuth],
      ['/v1/ba_profiles/platform/{platformId}/validate_init', { email: 'a@b.c' }, noAuth],
      ['/v1/ba_profiles/platform/{platformId}/reset_init', { email: 'a@b.c' }, noAuth],
    ])
  })

  it('creates and resets profiles', async () => {
    const profile = { firstName: 'Jane' } as ProfileRequest
    const password = { email: 'a@b.c', password: 'password1' }
    await authService.createProfile(profile)
    await authService.resetProfile(password)

    expect(api.post.mock.calls).toEqual([
      ['/v1/auth/platform/{platformId}/create', profile, noAuth],
      ['/v1/ba_profiles/platform/{platformId}/reset', password, noAuth],
    ])
  })
})
