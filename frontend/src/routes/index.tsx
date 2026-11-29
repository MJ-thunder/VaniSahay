import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bell, CheckSquare, History } from "lucide-react";
import { toast } from "sonner";
import { HistoryList, ReminderList, TodoList } from "@/components/TaskList";
import { VoiceComposer } from "@/components/VoiceComposer";
import { formatStoredDateTime, type HistoryEntry, type ReminderItem, type TodoItem } from "@/lib/aurelia-store";
import { request, speak } from "@/lib/api";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VaniSahay" },
      {
        name: "description",
        content: "Speak to store to-do tasks with exact timestamps and schedule reminders in a refined gold and purple workspace.",
      },
      { property: "og:title", content: "VaniSahay" },
      {
        property: "og:description",
        content: "Speak to store to-do tasks with exact timestamps and schedule reminders in a refined gold and purple workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AureliaApp,
});

type TabId = "todo" | "reminder" | "history";

function AureliaApp() {
  const [activeTab, setActiveTab] = useState<TabId>("todo");
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  async function refresh() {
    const [t,r,h] = await Promise.all([request<TodoItem[]>("/todos"), request<ReminderItem[]>("/reminders"), request<HistoryEntry[]>("/chats")]);
    setTodos(t); setReminders(r); setHistory(h); setHydrated(true);
  }
  useEffect(() => {
    void refresh().catch(e=>toast.error(e.message));
    setNowMs(Date.now());
    const interval=window.setInterval(()=>setNowMs(Date.now()),1000);
    return ()=>window.clearInterval(interval);
  }, []);

  useEffect(() => {

  if (!hydrated) return;

  for (const item of reminders) {

    if (item.completed) continue;

    if (
      notifiedIdsRef.current.has(item.id)
    ) continue;

    const dueMs =
      new Date(item.remindAt).getTime();

    if (
      Number.isFinite(dueMs) &&
      dueMs <= nowMs
    ) {

      notifiedIdsRef.current.add(item.id);

      speak(
        `Reminder: ${item.text}`,
        message => toast.error(message)
      );

      toast("Reminder due", {
        description:
          `${item.text} (${formatStoredDateTime(item.remindAt)})`
      });

    }
  }

}, [hydrated, reminders, nowMs]);

  async function mutate(path:string, options:RequestInit) {
    try { await request(path,options); await refresh(); } catch(e) { toast.error(e instanceof Error?e.message:"Request failed"); }
  }
  const toggle = (id:string, completed:boolean) => void mutate(`/tasks/${id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({completed:!completed})});
  const handleToggleTodo=(id:string)=>toggle(id,todos.find(t=>t.id===id)?.completed??false);
  const handleToggleReminder=(id:string)=>toggle(id,reminders.find(t=>t.id===id)?.completed??false);
  const handleDeleteTodo=(id:string)=>void mutate(`/tasks/${id}`,{method:"DELETE"});
  const handleDeleteReminder=handleDeleteTodo;
  const handleDeleteHistory=(id:string)=>void mutate(`/chats/${id}`,{method:"DELETE"});

  const activeTodoCount = todos.filter((t) => !t.completed).length;
  const activeReminderCount = reminders.filter((r) => !r.completed).length;

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-8">
        <section className="space-y-6">
          <div className="text-center">
           
            <h1 className="mt-2 font-display text-5xl font-medium tracking-tight text-foreground sm:text-6xl">
              VaniSahay
            </h1>
          </div>

          <VoiceComposer onProcessed={refresh} />
        </section>

        <section aria-label="Tasks and reminders" className="space-y-4">
          <div
            role="tablist"
            aria-label="Workspace tabs"
            className="grid grid-cols-3 gap-1.5 rounded-2xl border border-border bg-card/75 p-1.5"
          >
            <button
              type="button"
              role="tab"
              id="tab-todo"
              aria-selected={activeTab === "todo"}
              aria-controls="panel-todo"
              onClick={() => setActiveTab("todo")}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-medium transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                activeTab === "todo"
                  ? "aurelia-gold-gradient text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
              }`}
            >
              <CheckSquare className="size-4 shrink-0" />
              <span>To-Do List</span>
              <span className="tabular-nums opacity-85">({activeTodoCount})</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-reminder"
              aria-selected={activeTab === "reminder"}
              aria-controls="panel-reminder"
              onClick={() => setActiveTab("reminder")}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-medium transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                activeTab === "reminder"
                  ? "aurelia-gold-gradient text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
              }`}
            >
              <Bell className="size-4 shrink-0" />
              <span>Reminders</span>
              <span className="tabular-nums opacity-85">({activeReminderCount})</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-history"
              aria-selected={activeTab === "history"}
              aria-controls="panel-history"
              onClick={() => setActiveTab("history")}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-medium transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                activeTab === "history"
                  ? "aurelia-gold-gradient text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
              }`}
            >
              <History className="size-4 shrink-0" />
              <span>Chat</span>
              <span className="tabular-nums opacity-85">({history.length})</span>
            </button>
          </div>

          <div
            role="tabpanel"
            id={
              activeTab === "todo"
                ? "panel-todo"
                : activeTab === "reminder"
                  ? "panel-reminder"
                  : "panel-history"
            }
            aria-labelledby={
              activeTab === "todo"
                ? "tab-todo"
                : activeTab === "reminder"
                  ? "tab-reminder"
                  : "tab-history"
            }
          >
            {hydrated && activeTab === "todo" && (
              <TodoList
                items={todos}
                onToggle={handleToggleTodo}
                onDelete={handleDeleteTodo}
              />
            )}
            {hydrated && activeTab === "reminder" && (
              <ReminderList
                items={reminders}
                nowMs={nowMs}
                onToggle={handleToggleReminder}
                onDelete={handleDeleteReminder}
              />
            )}
            {hydrated && activeTab === "history" && (
              <HistoryList items={history} onDelete={handleDeleteHistory} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
