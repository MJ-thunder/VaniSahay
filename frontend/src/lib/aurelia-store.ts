import { format, isValid } from "date-fns";

export type InputSource = "voice" | "typed";

export type HistoryKind =
  "todo" |
  "reminder" |
  "chat";

export type IntentKind =
  | "todo"
  | "reminder"
  | "chat"
  | "clarify"
  | "delete_todo"
  | "delete_reminder"
  | "complete_todo"
  | "complete_reminder";


// To-do structure

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
  source: InputSource;
}


// Reminder structure

export interface ReminderItem {
  id: string;
  text: string;
  remindAt: string;
  createdAt: string;
  completed: boolean;
  source: InputSource;
}


// Chat history structure

export interface HistoryEntry {
  reply?: string;
  taskId?: string;
  action?: IntentKind;
  id: string;
  text: string;
  createdAt: string;
  source: InputSource;
  kind: HistoryKind;
  remindAt?: string;
}


// Independent browser session

export interface SessionContext {
  todos: TodoItem[];
  reminders: ReminderItem[];
  history: HistoryEntry[];
}


// Backend response structure

export type ProcessResult = {

  reply: string;

  history: HistoryEntry;

} & (

  | {
      kind: "todo";
      task: TodoItem;
      target_id: null;
    }

  | {
      kind: "reminder";
      task: ReminderItem;
      target_id: null;
    }

  | {
      kind:
        | "delete_todo"
        | "delete_reminder"
        | "complete_todo"
        | "complete_reminder";

      task: null;

      target_id: string;
    }

  | {
      kind: "chat" | "clarify";
      task: null;
      target_id: null;
    }

);


// Legacy storage keys

export const TODOS_STORAGE_KEY =
  "aurelia_todos_v1";

export const REMINDERS_STORAGE_KEY =
  "aurelia_reminders_v1";

export const HISTORY_STORAGE_KEY =
  "aurelia_history_v1";


// Legacy initial sample data

export function createInitialTodos(
  now = new Date()
): TodoItem[] {

  const t1 = new Date(
    now.getTime() - 2 * 60 * 60 * 1000
  ).toISOString();

  const t2 = new Date(
    now.getTime() - 48 * 60 * 1000
  ).toISOString();

  const t3 = new Date(
    now.getTime() - 12 * 60 * 1000
  ).toISOString();

  return [

    {
      id: "sample-todo-1",
      text: "Confirm guest list for Friday evening dinner",
      completed: false,
      createdAt: t1,
      source: "voice"
    },

    {
      id: "sample-todo-2",
      text: "Review Q4 design proposal before noon",
      completed: false,
      createdAt: t2,
      source: "typed"
    },

    {
      id: "sample-todo-3",
      text: "Pick up saffron and jasmine tea on the way home",
      completed: true,
      createdAt: t3,
      source: "voice"
    },

  ];

}


export function createInitialReminders(
  now = new Date()
): ReminderItem[] {

  const inOneHour = new Date(
    now.getTime() + 60 * 60 * 1000
  ).toISOString();

  const inFourHours = new Date(
    now.getTime() + 4 * 60 * 60 * 1000
  ).toISOString();

  const tomorrowMorning = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    9,
    30
  ).toISOString();

  const createdEarlier = new Date(
    now.getTime() - 35 * 60 * 1000
  ).toISOString();

  return [

    {
      id: "sample-rem-1",
      text: "Call studio architect about lighting samples",
      remindAt: inOneHour,
      createdAt: createdEarlier,
      completed: false,
      source: "voice"
    },

    {
      id: "sample-rem-2",
      text: "Send final itinerary to Sophia",
      remindAt: inFourHours,
      createdAt: createdEarlier,
      completed: false,
      source: "typed"
    },

    {
      id: "sample-rem-3",
      text: "Morning check-in and weekly priorities",
      remindAt: tomorrowMorning,
      createdAt: createdEarlier,
      completed: false,
      source: "voice"
    },

  ];

}


export function createInitialHistory(
  now = new Date()
): HistoryEntry[] {

  const t1 = new Date(
    now.getTime() - 2 * 60 * 60 * 1000
  ).toISOString();

  const t2 = new Date(
    now.getTime() - 48 * 60 * 1000
  ).toISOString();

  const t3 = new Date(
    now.getTime() - 35 * 60 * 1000
  ).toISOString();

  const inOneHour = new Date(
    now.getTime() + 60 * 60 * 1000
  ).toISOString();

  return [

    {
      id: "sample-hist-1",
      text: "Call studio architect about lighting samples",
      createdAt: t3,
      source: "voice",
      kind: "reminder",
      remindAt: inOneHour
    },

    {
      id: "sample-hist-2",
      text: "Review Q4 design proposal before noon",
      createdAt: t2,
      source: "typed",
      kind: "todo"
    },

    {
      id: "sample-hist-3",
      text: "Confirm guest list for Friday evening dinner",
      createdAt: t1,
      source: "voice",
      kind: "todo"
    },

  ];

}


// Legacy loading and saving helpers
// Not used by the new session-based index.tsx

export function loadTodos(
  storage: Pick<Storage, "getItem"> =
    window.localStorage
): TodoItem[] {

  const raw = storage.getItem(
    TODOS_STORAGE_KEY
  );

  if (raw === null) {
    return createInitialTodos();
  }

  try {

    const parsed: unknown =
      JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isTodoItem);

  } catch {

    return [];

  }

}


export function saveTodos(
  items: TodoItem[],
  storage: Pick<Storage, "setItem"> =
    window.localStorage
): void {

  storage.setItem(
    TODOS_STORAGE_KEY,
    JSON.stringify(items)
  );

}


export function loadReminders(
  storage: Pick<Storage, "getItem"> =
    window.localStorage
): ReminderItem[] {

  const raw = storage.getItem(
    REMINDERS_STORAGE_KEY
  );

  if (raw === null) {
    return createInitialReminders();
  }

  try {

    const parsed: unknown =
      JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isReminderItem);

  } catch {

    return [];

  }

}


export function saveReminders(
  items: ReminderItem[],
  storage: Pick<Storage, "setItem"> =
    window.localStorage
): void {

  storage.setItem(
    REMINDERS_STORAGE_KEY,
    JSON.stringify(items)
  );

}


export function loadHistory(
  storage: Pick<Storage, "getItem"> =
    window.localStorage
): HistoryEntry[] {

  const raw = storage.getItem(
    HISTORY_STORAGE_KEY
  );

  if (raw === null) {
    return createInitialHistory();
  }

  try {

    const parsed: unknown =
      JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isHistoryEntry);

  } catch {

    return [];

  }

}


export function saveHistory(
  items: HistoryEntry[],
  storage: Pick<Storage, "setItem"> =
    window.localStorage
): void {

  storage.setItem(
    HISTORY_STORAGE_KEY,
    JSON.stringify(items)
  );

}


// Validate records

function isTodoItem(
  value: unknown
): value is TodoItem {

  if (
    typeof value !== "object" ||
    value === null
  ) return false;

  const v =
    value as Record<string, unknown>;

  return (

    typeof v["id"] === "string" &&

    typeof v["text"] === "string" &&

    typeof v["completed"] === "boolean" &&

    typeof v["createdAt"] === "string"

  );

}


function isReminderItem(
  value: unknown
): value is ReminderItem {

  if (
    typeof value !== "object" ||
    value === null
  ) return false;

  const v =
    value as Record<string, unknown>;

  return (

    typeof v["id"] === "string" &&

    typeof v["text"] === "string" &&

    typeof v["remindAt"] === "string" &&

    typeof v["createdAt"] === "string" &&

    typeof v["completed"] === "boolean"

  );

}


function isHistoryEntry(
  value: unknown
): value is HistoryEntry {

  if (
    typeof value !== "object" ||
    value === null
  ) return false;

  const v =
    value as Record<string, unknown>;

  return (

    typeof v["id"] === "string" &&

    typeof v["text"] === "string" &&

    typeof v["createdAt"] === "string" &&

    (
      v["source"] === "voice" ||
      v["source"] === "typed"
    ) &&

    (
      v["kind"] === "todo" ||
      v["kind"] === "reminder" ||
      v["kind"] === "chat"
    )

  );

}


// Create unique ID

function makeId(prefix: string): string {

  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {

    return `${prefix}-${crypto.randomUUID()}`;

  }

  return (
    `${prefix}-${Date.now()}-` +
    Math.random().toString(36).slice(2, 8)
  );

}


// Create to-do record

export function createTodoRecord(
  text: string,
  source: InputSource,
  now = new Date()
): TodoItem | null {

  const trimmed = text.trim();

  if (!trimmed) return null;

  return {

    id: makeId("todo"),

    text: trimmed,

    completed: false,

    createdAt: now.toISOString(),

    source,

  };

}


// Create reminder record

export function createReminderRecord(
  text: string,
  remindAtValue: string,
  source: InputSource,
  now = new Date()
): ReminderItem | null {

  const trimmed = text.trim();

  if (!trimmed || !remindAtValue) {
    return null;
  }

  const parsedDate =
    new Date(remindAtValue);

  if (!isValid(parsedDate)) {
    return null;
  }

  return {

    id: makeId("rem"),

    text: trimmed,

    remindAt: parsedDate.toISOString(),

    createdAt: now.toISOString(),

    completed: false,

    source,

  };

}


// Create chat record

export function createHistoryEntry(
  text: string,
  source: InputSource,
  kind: HistoryKind,
  now = new Date(),
  remindAt?: string
): HistoryEntry | null {

  const trimmed = text.trim();

  if (!trimmed) return null;

  const entry: HistoryEntry = {

    id: makeId("hist"),

    text: trimmed,

    createdAt: now.toISOString(),

    source,

    kind,

  };

  if (remindAt) {

    entry.remindAt = remindAt;

  }

  return entry;

}


// Format stored date and time

export function formatStoredDateTime(
  iso: string
): string {

  const date = new Date(iso);

  if (!isValid(date)) {

    return "Unknown time";

  }

  return format(
    date,
    "MMM d, yyyy · h:mm a"
  );

}


export function toDateTimeLocalValue(
  date: Date
): string {

  return format(
    date,
    "yyyy-MM-dd'T'HH:mm"
  );

}


export function defaultReminderInputValue(
  now = new Date()
): string {

  return toDateTimeLocalValue(

    new Date(
      now.getTime() + 60 * 60 * 1000
    )

  );

}


// Legacy spoken reminder parser

export function parseSpokenReminderTime(
  transcript: string,
  now = new Date()
): Date | null {

  const lower = transcript.toLowerCase();

  const relativeMatch = lower.match(
    /\bin\s+(\d{1,3})\s*(minute|minutes|min|mins|hour|hours|hr|hrs)\b/
  );

  if (relativeMatch) {

    const amount =
      Number(relativeMatch[1]);

    const unit =
      relativeMatch[2] ?? "";

    if (
      Number.isFinite(amount) &&
      amount > 0
    ) {

      const ms =
        unit.startsWith("h")

          ? amount * 60 * 60 * 1000

          : amount * 60 * 1000;

      return new Date(
        now.getTime() + ms
      );

    }

  }


  const timeMatch = lower.match(
    /\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\b/
  );

  if (!timeMatch) return null;

  let hours = Number(timeMatch[1]);

  const minutes = timeMatch[2]
    ? Number(timeMatch[2])
    : 0;

  const meridiem =
    timeMatch[3]?.replace(/\./g, "");

  if (

    !Number.isFinite(hours) ||

    !Number.isFinite(minutes) ||

    minutes > 59 ||

    hours > 23

  ) return null;


  if (
    meridiem === "pm" &&
    hours < 12
  ) {

    hours += 12;

  }

  if (
    meridiem === "am" &&
    hours === 12
  ) {

    hours = 0;

  }


  const target = new Date(now);

  if (lower.includes("tomorrow")) {

    target.setDate(
      target.getDate() + 1
    );

  }

  target.setHours(
    hours,
    minutes,
    0,
    0
  );

  if (
    !lower.includes("tomorrow") &&
    target.getTime() <= now.getTime()
  ) {

    target.setDate(
      target.getDate() + 1
    );

  }

  return target;

}