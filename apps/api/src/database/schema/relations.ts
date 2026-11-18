import { relations } from 'drizzle-orm';
import { auditLogs } from './audit-logs.schema';
import { notifications } from './notifications.schema';
import { organizationDocuments, organizationMembers, organizations } from './organizations.schema';
import { areas } from './reference-data.schema';
import { notificationPreferences, userPrivateDetails, users } from './users.schema';

// Relations power the relational query API (`db.query.*.findFirst({ with })`); they add no
// database constraints, which live in the SQL migrations.

export const usersRelations = relations(users, ({ one, many }) => ({
  privateDetails: one(userPrivateDetails),
  notificationPreferences: many(notificationPreferences),
  organizationMemberships: many(organizationMembers),
  ownedOrganizations: many(organizations, { relationName: 'organizationOwner' }),
  reviewedOrganizations: many(organizations, { relationName: 'organizationReviewer' }),
  notifications: many(notifications),
  auditLogs: many(auditLogs),
}));

export const userPrivateDetailsRelations = relations(userPrivateDetails, ({ one }) => ({
  user: one(users, { fields: [userPrivateDetails.userId], references: [users.id] }),
  area: one(areas, { fields: [userPrivateDetails.areaId], references: [areas.id] }),
}));

export const notificationPreferencesRelations = relations(notificationPreferences, ({ one }) => ({
  user: one(users, { fields: [notificationPreferences.userId], references: [users.id] }),
}));

export const areasRelations = relations(areas, ({ many }) => ({
  organizations: many(organizations),
  userPrivateDetails: many(userPrivateDetails),
}));

export const organizationsRelations = relations(organizations, ({ one, many }) => ({
  owner: one(users, {
    fields: [organizations.ownerUserId],
    references: [users.id],
    relationName: 'organizationOwner',
  }),
  reviewer: one(users, {
    fields: [organizations.reviewedBy],
    references: [users.id],
    relationName: 'organizationReviewer',
  }),
  area: one(areas, { fields: [organizations.areaId], references: [areas.id] }),
  documents: many(organizationDocuments),
  members: many(organizationMembers),
}));

export const organizationDocumentsRelations = relations(organizationDocuments, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationDocuments.organizationId],
    references: [organizations.id],
  }),
}));

export const organizationMembersRelations = relations(organizationMembers, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationMembers.organizationId],
    references: [organizations.id],
  }),
  user: one(users, { fields: [organizationMembers.userId], references: [users.id] }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, { fields: [auditLogs.actorId], references: [users.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
}));
