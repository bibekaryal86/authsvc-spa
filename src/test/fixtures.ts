import type {
  AuthToken,
  Permission,
  Platform,
  PlatformProfileRole,
  PlatformRolePermission,
  Profile,
  ProfileAddress,
  ProfilePasswordTokenResponse,
  ResponseMetadata,
  Role,
} from '@types'

const dates = {
  createdDate: new Date('2025-01-10T12:00:00Z'),
  updatedDate: new Date('2025-02-10T12:00:00Z'),
  deletedDate: null,
}

export const DELETED_DATE = new Date('2025-03-10T12:00:00Z')

export const responseMetadata: ResponseMetadata = {
  responseStatusInfo: { errMsg: null },
  responseCrudInfo: { insertedRowsCount: 0, updatedRowsCount: 0, deletedRowsCount: 0, restoredRowsCount: 0 },
  responsePageInfo: { totalItems: 0, totalPages: 0, pageNumber: 0, perPage: 0 },
}

export const makePlatform = (overrides: Partial<Platform> = {}): Platform => ({
  ...dates,
  id: 1,
  platformName: 'Auth Service',
  platformDesc: 'Handles authentication',
  platformProfileRoles: [],
  platformRolePermissions: [],
  history: [],
  ...overrides,
})

export const makeRole = (overrides: Partial<Role> = {}): Role => ({
  ...dates,
  id: 2,
  roleName: 'ADMIN',
  roleDesc: 'Administrators',
  platformProfileRoles: [],
  platformRolePermissions: [],
  history: [],
  ...overrides,
})

export const makePermission = (overrides: Partial<Permission> = {}): Permission => ({
  ...dates,
  id: 3,
  permissionName: 'AUTHSVC_READ',
  permissionDesc: 'Read access',
  platformRolePermissions: [],
  history: [],
  ...overrides,
})

export const makeAddress = (overrides: Partial<ProfileAddress> = {}): ProfileAddress => ({
  ...dates,
  id: 40,
  street: '123 Main St',
  city: 'Denver',
  state: 'CO',
  country: 'US',
  postalCode: '80201',
  ...overrides,
})

export const makeProfile = (overrides: Partial<Profile> = {}): Profile => ({
  ...dates,
  id: 4,
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@example.com',
  phone: '555-0100',
  isValidated: true,
  loginAttempts: 0,
  lastLogin: null,
  profileAddress: null,
  platformProfileRoles: [],
  history: [],
  ...overrides,
})

export const makePpr = (overrides: Partial<PlatformProfileRole> = {}): PlatformProfileRole => ({
  platform: makePlatform(),
  profile: makeProfile(),
  role: makeRole(),
  assignedDate: new Date('2025-01-15T12:00:00Z'),
  unassignedDate: null,
  ...overrides,
})

export const makePrp = (overrides: Partial<PlatformRolePermission> = {}): PlatformRolePermission => ({
  platform: makePlatform(),
  role: makeRole(),
  permission: makePermission(),
  assignedDate: new Date('2025-01-15T12:00:00Z'),
  unassignedDate: null,
  ...overrides,
})

/** Audit events, oldest first, shared by every entity's history */
export const makeAudit = <T>(eventData: T, eventTypes: string[]) =>
  eventTypes.map((eventType, index) => ({
    id: index + 1,
    eventType,
    eventDesc: `Event ${eventType}`,
    createdAt: `2025-01-0${index + 1}T12:00:00Z`,
    createdBy: makeProfile(),
    ipAddress: '127.0.0.1',
    userAgent: 'vitest',
    eventData,
  }))

export const makeAuthToken = (overrides: Partial<AuthToken> = {}): AuthToken => ({
  platform: { id: 99, platformName: 'Auth Service' },
  profile: { id: 4, email: 'jane@example.com' },
  roles: [],
  permissions: [],
  isSuperUser: false,
  ...overrides,
})

export const makeTokenResponse = (
  overrides: Partial<ProfilePasswordTokenResponse> = {},
): ProfilePasswordTokenResponse => ({
  accessToken: 'access-token',
  authToken: makeAuthToken(),
  refreshToken: null,
  csrfToken: null,
  responseMetadata,
  ...overrides,
})
