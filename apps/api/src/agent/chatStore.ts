import type { SqliteDb } from "../db/index.js";
import { makeId } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import type {
  ChatMessageView,
  ChatSessionSummary,
  PersistedAssistantMessageContent,
  PersistedToolMessageContent,
  PersistedUserMessageContent,
} from "./types.js";

interface SessionRow {
  id: string;
  user_id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  session_id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  created_at: string;
}

function makeTitleFromMessage(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "New Chat";
  return clean.length > 48 ? `${clean.slice(0, 45).trim()}...` : clean;
}

export function createChatSession(db: SqliteDb, userId: string, title?: string): SessionRow {
  const id = makeId("chat", 10);
  const now = new Date().toISOString();
  const finalTitle = title?.trim() ? makeTitleFromMessage(title) : "New Chat";
  db.prepare(`
    INSERT INTO chat_sessions (id, user_id, title, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, userId, finalTitle, now, now);
  return { id, user_id: userId, title: finalTitle, created_at: now, updated_at: now };
}

export function ensureChatSession(
  db: SqliteDb,
  userId: string,
  sessionId: string | undefined,
  initialUserText: string,
): { session: SessionRow; isNew: boolean } {
  if (sessionId) {
    const existing = db
      .prepare(`SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?`)
      .get(sessionId, userId) as SessionRow | undefined;
    if (existing) {
      if (!existing.title || existing.title === "New Chat") {
        const title = makeTitleFromMessage(initialUserText);
        db.prepare(`UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ?`).run(
          title,
          new Date().toISOString(),
          existing.id,
        );
        existing.title = title;
      }
      return { session: existing, isNew: false };
    }
    throw new AppError(404, "SESSION_NOT_FOUND", `Chat session "${sessionId}" was not found.`);
  }
  return { session: createChatSession(db, userId, initialUserText), isNew: true };
}

export function touchChatSession(db: SqliteDb, sessionId: string): void {
  db.prepare(`UPDATE chat_sessions SET updated_at = ? WHERE id = ?`).run(
    new Date().toISOString(),
    sessionId,
  );
}

export function saveChatMessage(
  db: SqliteDb,
  sessionId: string,
  role: "user" | "assistant" | "tool",
  content:
    | PersistedUserMessageContent
    | PersistedAssistantMessageContent
    | PersistedToolMessageContent,
): ChatMessageView {
  const id = makeId("msg", 10);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO chat_messages (id, session_id, role, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, sessionId, role, JSON.stringify(content), now);
  touchChatSession(db, sessionId);
  return {
    id,
    session_id: sessionId,
    role,
    content,
    created_at: now,
  };
}

export function listChatSessions(db: SqliteDb, userId: string): ChatSessionSummary[] {
  const sessions = db
    .prepare(`
      SELECT s.id, s.title, s.created_at, s.updated_at,
             (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id AND m.role IN ('user','assistant')) AS msg_count,
             (SELECT m.content FROM chat_messages m WHERE m.session_id = s.id AND m.role IN ('user','assistant') ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_content
      FROM chat_sessions s
      WHERE s.user_id = ?
      ORDER BY s.updated_at DESC
      LIMIT 40
    `)
    .all(userId) as Array<{
    id: string;
    title: string | null;
    created_at: string;
    updated_at: string;
    msg_count: number;
    last_content: string | null;
  }>;

  return sessions.map((s) => {
    let preview = "";
    if (s.last_content) {
      try {
        const parsed = JSON.parse(s.last_content) as { text?: string };
        if (typeof parsed.text === "string") {
          const clean = parsed.text.replace(/\s+/g, " ").trim();
          preview = clean.length > 72 ? `${clean.slice(0, 69)}...` : clean;
        }
      } catch {
        preview = "";
      }
    }
    return {
      id: s.id,
      title: s.title ?? "New Chat",
      message_count: s.msg_count,
      last_message_preview: preview,
      created_at: s.created_at,
      updated_at: s.updated_at,
    };
  });
}

export function getChatSessionWithMessages(
  db: SqliteDb,
  userId: string,
  sessionId: string,
): { session: SessionRow; messages: ChatMessageView[] } {
  const session = db
    .prepare(`SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?`)
    .get(sessionId, userId) as SessionRow | undefined;
  if (!session) {
    throw new AppError(404, "SESSION_NOT_FOUND", `Chat session "${sessionId}" was not found.`);
  }

  const rows = db
    .prepare(`
      SELECT id, session_id, role, content, created_at
      FROM chat_messages
      WHERE session_id = ?
      ORDER BY rowid ASC
    `)
    .all(sessionId) as MessageRow[];

  const messages: ChatMessageView[] = rows.map((r) => {
    let parsed: ChatMessageView["content"] = { text: "" };
    try {
      parsed = JSON.parse(r.content) as ChatMessageView["content"];
    } catch {
      parsed = { text: r.content };
    }
    return {
      id: r.id,
      session_id: r.session_id,
      role: r.role,
      content: parsed,
      created_at: r.created_at,
    };
  });

  return { session, messages };
}

export function deleteChatSession(db: SqliteDb, userId: string, sessionId: string): boolean {
  const res = db
    .prepare(`DELETE FROM chat_sessions WHERE id = ? AND user_id = ?`)
    .run(sessionId, userId);
  return res.changes > 0;
}

export function listRecentGuardrailLogs(db: SqliteDb, userId: string, limit = 30) {
  const rows = db
    .prepare(`
      SELECT id, source, tool_or_route, code, entity_id, details, created_at
      FROM guardrail_audit_logs
      WHERE user_id = ?
      ORDER BY id DESC
      LIMIT ?
    `)
    .all(userId, limit) as Array<{
    id: number;
    source: string;
    tool_or_route: string;
    code: string;
    entity_id: string | null;
    details: string;
    created_at: string;
  }>;

  return rows.map((r) => {
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(r.details) as Record<string, unknown>;
    } catch {
      details = {};
    }
    return {
      id: r.id,
      source: r.source,
      tool_or_route: r.tool_or_route,
      code: r.code,
      entity_id: r.entity_id,
      details,
      created_at: r.created_at,
    };
  });
}
