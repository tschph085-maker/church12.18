import { sqliteTable, text, integer, uniqueIndex, primaryKey, index } from 'drizzle-orm/sqlite-core';
export const rooms=sqliteTable('game_rooms',{id:text('id').primaryKey(),code:text('code').notNull(),name:text('name').notNull(),setCode:text('set_code'),capacity:integer('capacity').notNull(),phase:text('phase').notNull().default('lobby'),round:integer('round').notNull().default(0),step:text('step').notNull().default('share'),hint:integer('hint').notNull().default(0),version:integer('version').notNull().default(0),createdAt:integer('created_at').notNull(),changedAt:integer('changed_at').notNull()},t=>[uniqueIndex('game_rooms_code').on(t.code)]);
export const members=sqliteTable('game_members',{id:text('id').primaryKey(),roomId:text('room_id').notNull().references(()=>rooms.id,{onDelete:'cascade'}),tokenHash:text('token_hash').notNull(),name:text('name').notNull(),roleId:text('role_id'),ready:integer('ready').notNull().default(0),joinedAt:integer('joined_at').notNull(),lastSeen:integer('last_seen').notNull()},t=>[uniqueIndex('game_member_token').on(t.tokenHash),uniqueIndex('game_member_role').on(t.roomId,t.roleId),uniqueIndex('game_member_name').on(t.roomId,t.name),index('game_member_room').on(t.roomId)]);
export const progress=sqliteTable('game_progress',{roomId:text('room_id').notNull().references(()=>rooms.id,{onDelete:'cascade'}),memberId:text('member_id').notNull().references(()=>members.id,{onDelete:'cascade'}),kind:text('kind').notNull(),round:integer('round').notNull(),at:integer('at').notNull()},t=>[primaryKey({columns:[t.roomId,t.memberId,t.kind,t.round]})]);
export const notes=sqliteTable('game_notes',{roomId:text('room_id').notNull().references(()=>rooms.id,{onDelete:'cascade'}),memberId:text('member_id').notNull().references(()=>members.id,{onDelete:'cascade'}),round:integer('round').notNull(),body:text('body').notNull(),evidence:text('evidence').notNull(),at:integer('at').notNull(),sheetSyncedAt:integer('sheet_synced_at'),sheetAttemptAt:integer('sheet_attempt_at')},t=>[primaryKey({columns:[t.roomId,t.memberId,t.round]})]);
export const rate=sqliteTable('game_rate',{id:text('id').primaryKey(),count:integer('count').notNull().default(0)});
export const visits=sqliteTable('game_visits',{
 id:text('id').primaryKey(),
 roomId:text('room_id').notNull().references(()=>rooms.id,{onDelete:'cascade'}),
 memberId:text('member_id').notNull().references(()=>members.id,{onDelete:'cascade'}),
 kind:text('kind').notNull(),
 phase:text('phase').notNull(),
 round:integer('round').notNull(),
 step:text('step').notNull(),
 at:integer('at').notNull(),
},t=>[index('game_visit_room_at').on(t.roomId,t.at)]);
