export const AuditEntityType = { USER: 'user' } as const
export type AuditEntityType = (typeof AuditEntityType)[keyof typeof AuditEntityType]
