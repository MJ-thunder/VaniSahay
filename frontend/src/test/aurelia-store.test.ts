import { describe, expect, it } from "vitest";
import {
  createHistoryEntry,
  createReminderRecord,
  createTodoRecord,
  formatStoredDateTime,
  loadHistory,
  loadReminders,
  loadTodos,
  parseSpokenReminderTime,
  saveHistory,
  saveReminders,
  saveTodos,
} from "@/lib/aurelia-store";

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe("Aurelia task and reminder store", () => {
  it("stores exact date and time when a to-do task is created", () => {
    const fixedNow = new Date(2026, 10, 29, 17, 45, 0);
    const todo = createTodoRecord("  Prepare evening agenda  ", "voice", fixedNow);

    expect(todo).not.toBeNull();
    expect(todo?.text).toBe("Prepare evening agenda");
    expect(todo?.source).toBe("voice");
    expect(todo?.createdAt).toBe(fixedNow.toISOString());
    expect(formatStoredDateTime(todo!.createdAt)).toBe("Nov 29, 2026 · 5:45 PM");
  });

  it("rejects blank tasks and reminders with missing or invalid dates", () => {
    expect(createTodoRecord("   ", "typed")).toBeNull();
    expect(createReminderRecord("   ", "2026-11-30T10:00", "typed")).toBeNull();
    expect(createReminderRecord("Call Alex", "", "typed")).toBeNull();
    expect(createReminderRecord("Call Alex", "not-a-date", "typed")).toBeNull();
  });

  it("seeds sample items only once and preserves an emptied list across reloads", () => {
    const storage = makeMemoryStorage();

    const firstTodos = loadTodos(storage);
    expect(firstTodos.length).toBe(3);

    saveTodos([], storage);
    expect(loadTodos(storage)).toEqual([]);

    const firstReminders = loadReminders(storage);
    expect(firstReminders.length).toBe(3);

    saveReminders([], storage);
    expect(loadReminders(storage)).toEqual([]);

    const firstHistory = loadHistory(storage);
    expect(firstHistory.length).toBe(3);

    saveHistory([], storage);
    expect(loadHistory(storage)).toEqual([]);
  });

  it("stores chat history entries with exact date and time and rejects blank messages", () => {
    const fixedNow = new Date(2026, 10, 29, 18, 12, 0);
    const entry = createHistoryEntry("  Spoken design note  ", "voice", "chat", fixedNow);

    expect(entry).not.toBeNull();
    expect(entry?.text).toBe("Spoken design note");
    expect(entry?.kind).toBe("chat");
    expect(entry?.source).toBe("voice");
    expect(formatStoredDateTime(entry!.createdAt)).toBe("Nov 29, 2026 · 6:12 PM");
    expect(createHistoryEntry("   ", "typed", "chat")).toBeNull();
  });

  it("parses spoken reminder times for explicit and relative phrases", () => {
    const base = new Date(2026, 10, 29, 14, 0, 0);

    const inThirty = parseSpokenReminderTime("Remind me to stretch in 30 minutes", base);
    expect(inThirty?.getHours()).toBe(14);
    expect(inThirty?.getMinutes()).toBe(30);

    const tomorrowNine = parseSpokenReminderTime("Call studio tomorrow at 9:15 am", base);
    expect(tomorrowNine?.getDate()).toBe(30);
    expect(tomorrowNine?.getHours()).toBe(9);
    expect(tomorrowNine?.getMinutes()).toBe(15);
  });
});