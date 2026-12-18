import story from './story.json';

export async function syncSheet(
 db: D1Database,
 roomId: string,
 memberId: string,
 config?: { url?: string; secret?: string },
) {
 if (!config?.url || !config.secret) return;
 if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(config.url)) return;

 try {
  const now = Date.now();
  const pending = await db.prepare(`
   UPDATE game_notes SET sheet_attempt_at=?
   WHERE room_id=? AND member_id=? AND round=(
    SELECT round FROM game_notes
    WHERE room_id=? AND member_id=? AND sheet_synced_at IS NULL
      AND (sheet_attempt_at IS NULL OR sheet_attempt_at<?)
    ORDER BY round LIMIT 1
   )
   RETURNING round,body,evidence,at
  `).bind(now, roomId, memberId, roomId, memberId, now - 45_000)
    .first<{round:number;body:string;evidence:string;at:number}>();
  if (!pending) return;

  const player = await db.prepare(`
   SELECT m.name AS nickname,m.role_id,r.name AS groupName,r.code,r.capacity
   FROM game_members m JOIN game_rooms r ON r.id=m.room_id
   WHERE m.id=? AND r.id=?
  `).bind(memberId, roomId).first<{nickname:string;role_id:string;groupName:string;code:string;capacity:number}>();
  if (!player) return;
  const response = await fetch(config.url, {
   method: 'POST',
   headers: { 'Content-Type': 'application/json' },
   signal: AbortSignal.timeout(8000),
   body: JSON.stringify({
    secret: config.secret,
    key: `${roomId}:${memberId}:${pending.round}`,
    timestamp: pending.at,
    mode: player.capacity === 1 ? '個人闖關' : '小組模式',
    code: player.code,
    group: player.groupName,
    nickname: player.nickname,
    role: story.roles.find(role => role.id === player.role_id)?.name,
    round: pending.round + 1,
    evidence: JSON.parse(pending.evidence),
    choice: pending.body,
   }),
  });
  if (!response.ok || !(await response.json()).ok) return;
  await db.prepare(`UPDATE game_notes SET sheet_synced_at=?
   WHERE room_id=? AND member_id=? AND round=? AND at=?`)
   .bind(Date.now(), roomId, memberId, pending.round, pending.at).run();
 } catch {
  // The saved choice remains in the database and can be retried on the next visit.
 }
}
