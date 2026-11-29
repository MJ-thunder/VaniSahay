
import {
  BellRing,
  Check,
  Clock,
  History as HistoryIcon,
  Mic,
  Trash2,
  ChevronDown,
  CalendarDays,
} from "lucide-react";

import {
  formatStoredDateTime,
  type HistoryEntry,
  type ReminderItem,
  type TodoItem,
} from "@/lib/aurelia-store";


// ==================================================
// TO-DO LIST
// ==================================================

interface TodoListProps {
  items: TodoItem[];
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

export function TodoList({
  items,
  onToggle,
  onDelete,
}: TodoListProps) {

  if (items.length === 0) {
    return (
      <div className="aurelia-surface rounded-2xl px-6 py-12 text-center">

        <p className="font-display text-2xl text-foreground">
          Your to-do list is clear
        </p>

        <p className="mt-1.5 text-sm text-muted-foreground">
          Tap the microphone or type a task to add it.
        </p>

      </div>
    );
  }

  return (
    <ul className="aurelia-surface divide-y divide-border rounded-2xl overflow-hidden">

      {items.map((item) => (

        <li
          key={item.id}
          className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-accent/35 sm:px-6"
        >

          <button
            type="button"
            onClick={() => onToggle(item.id)}
            aria-label={
              item.completed
                ? `Mark "${item.text}" incomplete`
                : `Mark "${item.text}" complete`
            }
            aria-pressed={item.completed}
            className={`mt-0.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all ${
              item.completed
                ? "border-primary bg-primary text-primary-foreground"
                : "border-primary/55 bg-background/40 hover:border-primary"
            }`}
          >

            {item.completed && (
              <Check className="size-3.5 stroke-[2.5]" />
            )}

          </button>


          <div className="min-w-0 flex-1">

            <p
              className={`text-base leading-snug break-words transition-colors ${
                item.completed
                  ? "line-through text-muted-foreground"
                  : "text-foreground"
              }`}
            >
              {item.text}
            </p>


            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">

              <span className="inline-flex items-center gap-1.5">

                <Clock className="size-3.5 text-primary/80" />

                Stored {formatStoredDateTime(item.createdAt)}

              </span>


              {item.source === "voice" && (

                <span className="inline-flex items-center gap-1 text-primary/90">

                  <Mic className="size-3" />

                  Voice

                </span>

              )}

            </div>

          </div>


          <button
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label={`Delete task "${item.text}"`}
            className="mt-0.5 shrink-0 cursor-pointer rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
          >

            <Trash2 className="size-4" />

          </button>

        </li>

      ))}

    </ul>
  );
}


// ==================================================
// REMINDER LIST
// ==================================================

interface ReminderListProps {
  items: ReminderItem[];
  nowMs: number;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

export function ReminderList({
  items,
  nowMs,
  onToggle,
  onDelete,
}: ReminderListProps) {

  if (items.length === 0) {
    return (

      <div className="aurelia-surface rounded-2xl px-6 py-12 text-center">

        <p className="font-display text-2xl text-foreground">
          No reminders scheduled
        </p>

        <p className="mt-1.5 text-sm text-muted-foreground">
          Speak or type a reminder, such as
          &ldquo;Call Anna at 5 PM&rdquo;.
        </p>

      </div>
    );
  }


  const sorted = [...items].sort((a, b) => {

    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }

    return (
      new Date(a.remindAt).getTime() -
      new Date(b.remindAt).getTime()
    );

  });


  return (

    <ul className="aurelia-surface divide-y divide-border rounded-2xl overflow-hidden">

      {sorted.map((item) => {

        const dueMs =
          new Date(item.remindAt).getTime();

        const isDue =
          !item.completed &&
          Number.isFinite(dueMs) &&
          dueMs <= nowMs;


        return (

          <li
            key={item.id}
            className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-accent/35 sm:px-6"
          >

            <button
              type="button"
              onClick={() => onToggle(item.id)}
              aria-label={
                item.completed
                  ? `Mark reminder "${item.text}" active`
                  : `Dismiss reminder "${item.text}"`
              }
              aria-pressed={item.completed}
              className={`mt-0.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all ${
                item.completed
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-primary/55 bg-background/40 hover:border-primary"
              }`}
            >

              {item.completed && (
                <Check className="size-3.5 stroke-[2.5]" />
              )}

            </button>


            <div className="min-w-0 flex-1">

              <p
                className={`text-base leading-snug break-words ${
                  item.completed
                    ? "line-through text-muted-foreground"
                    : "text-foreground"
                }`}
              >

                {item.text}

              </p>


              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">

                <span className="inline-flex items-center gap-1.5 font-medium text-primary">

                  <BellRing className="size-3.5" />

                  {isDue ? "Due · " : "Remind "}

                  {formatStoredDateTime(item.remindAt)}

                </span>


                <span className="inline-flex items-center gap-1.5 text-muted-foreground">

                  <Clock className="size-3.5 text-muted-foreground/80" />

                  Stored {formatStoredDateTime(item.createdAt)}

                </span>


                {item.source === "voice" && (

                  <span className="inline-flex items-center gap-1 text-primary/90">

                    <Mic className="size-3" />

                    Voice

                  </span>

                )}

              </div>

            </div>


            <button
              type="button"
              onClick={() => onDelete(item.id)}
              aria-label={`Delete reminder "${item.text}"`}
              className="mt-0.5 shrink-0 cursor-pointer rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
            >

              <Trash2 className="size-4" />

            </button>

          </li>

        );

      })}

    </ul>

  );
}


// ==================================================
// CHAT HISTORY
// ==================================================

interface HistoryListProps {
  items: HistoryEntry[];
  onDelete: (id: string) => void;
}


const KIND_LABELS: Record<HistoryEntry["kind"], string> = {

  todo: "To-Do",

  reminder: "Reminder",

  chat: "Chat",

};


// Date formatter using Indian Standard Time

const dateFormatter = new Intl.DateTimeFormat(
  "en-GB",
  {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "long",
    year: "numeric",
  }
);


// Time formatter using Indian Standard Time

const timeFormatter = new Intl.DateTimeFormat(
  "en-IN",
  {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }
);


// ==================================================
// DATE-WISE CHAT GROUPING
// ==================================================

export function HistoryList({
  items,
  onDelete,
}: HistoryListProps) {

  // Empty chat history

  if (items.length === 0) {

    return (

      <div className="aurelia-surface rounded-2xl px-6 py-12 text-center">

        <HistoryIcon className="mx-auto mb-4 size-10 text-primary" />

        <p className="font-display text-2xl text-foreground">
          No chats yet
        </p>

        <p className="mt-1.5 text-sm text-muted-foreground">
          Your conversations with VaniSahay will appear here.
        </p>

      </div>

    );
  }


  // Sort chats by newest first

  const sortedItems = [...items].sort(

    (a, b) => {

      const aTime = new Date(a.createdAt).getTime();

      const bTime = new Date(b.createdAt).getTime();

      return (
        (Number.isFinite(bTime) ? bTime : -Infinity) -
        (Number.isFinite(aTime) ? aTime : -Infinity)
      );

    }

  );


  // Group chats by creation date

  const groupedChats = new Map<string, HistoryEntry[]>();


  for (const item of sortedItems) {

    const timestamp = new Date(item.createdAt);

    const dateKey = Number.isFinite(timestamp.getTime())
      ? dateFormatter.format(timestamp)
      : "Unknown date";


    if (!groupedChats.has(dateKey)) {

      groupedChats.set(dateKey, []);

    }


    groupedChats.get(dateKey)!.push(item);

  }


  return (

    <div className="space-y-4">

      {Array.from(groupedChats.entries()).map(

        ([chatDate, chats]) => (

          <details
            key={chatDate}
            className="group aurelia-surface overflow-hidden rounded-2xl"
          >

            {/* Clickable date heading */}

            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 transition-colors hover:bg-accent/35 [&::-webkit-details-marker]:hidden">

              <div className="flex items-center gap-3">

                <CalendarDays className="size-5 text-primary" />


                <div>

                  <h3 className="font-medium text-foreground">

                    {chatDate}

                  </h3>


                  <p className="mt-1 text-xs text-muted-foreground">

                    {chats.length}

                    {chats.length === 1
                      ? " conversation"
                      : " conversations"}

                  </p>

                </div>

              </div>


              <ChevronDown className="size-5 text-primary transition-transform group-open:rotate-180" />

            </summary>


            {/* Conversations of selected date */}

            <div className="space-y-6 border-t border-border px-5 py-5">

              {[...chats].reverse().map((item) => {

                const timestamp =
                  new Date(item.createdAt);


                const chatTime =
                  Number.isFinite(timestamp.getTime())
                    ? timeFormatter.format(timestamp)
                    : "Unknown time";


                return (

                  <div
                    key={item.id}
                    className="space-y-3"
                  >

                    {/* Chat time, category and deletion */}

                    <div className="flex items-center justify-between">


                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">

                        <Clock className="size-3.5" />

                        {chatTime}

                      </span>


                      <div className="flex items-center gap-2">


                        <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs text-primary">

                          {KIND_LABELS[item.kind]}

                        </span>


                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Delete chat "${item.text}"`}
                          className="cursor-pointer rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                        >

                          <Trash2 className="size-4" />

                        </button>

                      </div>

                    </div>


                    {/* User message */}

                    <div className="flex justify-end">

                      <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-primary/20 bg-primary/10 px-4 py-3">

                        <p className="mb-1 text-xs font-medium text-primary">

                          You

                        </p>


                        <p className="break-words text-sm leading-relaxed text-foreground">

                          {item.text}

                        </p>


                        {item.source === "voice" && (

                          <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">

                            <Mic className="size-3" />

                            Voice

                          </p>

                        )}

                      </div>

                    </div>


                    {/* VaniSahay response */}

                    {item.reply && (

                      <div className="flex justify-start">

                        <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-border bg-accent/40 px-4 py-3">

                          <p className="mb-1 text-xs font-medium text-primary">

                            VaniSahay

                          </p>


                          <p className="break-words text-sm leading-relaxed text-foreground">

                            {item.reply}

                          </p>

                        </div>

                      </div>

                    )}


                    {/* Associated reminder details */}

                    {item.remindAt && (

                      <p className="flex items-center gap-2 text-xs text-muted-foreground">

                        <BellRing className="size-3.5 text-primary" />

                        Reminder for{" "}

                        {formatStoredDateTime(item.remindAt)}

                      </p>

                    )}

                  </div>

                );

              })}

            </div>

          </details>

        )

      )}

    </div>

  );
}
