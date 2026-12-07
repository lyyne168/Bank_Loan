import AuditLog from '../models/AuditLog.js';

// Never throws: logging must not break the main request
export const logAudit = async ({ req, actor, action, entity, entityId, details }) => {
  try {
    const user = actor || req?.user;
    await AuditLog.create({
      actor: user?._id || user?.id,
      actorRole: user?.role,
      action,
      entity,
      entityId,
      details,
      ip: req?.ip,
      userAgent: req?.headers?.['user-agent'],
    });
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
};
