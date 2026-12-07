import Notification from '../models/Notification.js';

export const notify = async (userId, { title, message, type = 'info', link }) => {
  try {
    return await Notification.create({ user: userId, title, message, type, link });
  } catch (err) {
    console.error('Notification failed:', err.message);
  }
};

export const notifyMany = async (userIds, payload) => Promise.all(userIds.map((id) => notify(id, payload)));

import User from '../models/User.js';
export const notifyRole = async (role, payload) => {
  const users = await User.find({ role, isActive: true }).select('_id');
  return notifyMany(users.map((u) => u._id), payload);
};
