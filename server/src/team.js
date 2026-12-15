// Shared by the notice board and team chat: only drivers and contractors who belong to a team
export function requireTeam(req, res, next) {
  if (!req.user.contractorId || !['driver', 'contractor'].includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have access to this' });
  }
  next();
}

// Remember when someone last looked at the notices or the chat
export async function markSeen(query, userId, column) {
  await query(
    `INSERT INTO team_seen (user_id, ${column}) VALUES ($1, now())
     ON CONFLICT (user_id) DO UPDATE SET ${column} = now()`,
    [userId]);
}
