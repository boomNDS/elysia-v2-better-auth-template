export const AuditEntityType = { USER: 'user', PROJECT: 'project' } as const
export type AuditEntityType = (typeof AuditEntityType)[keyof typeof AuditEntityType]
