import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VoiceComposer } from "@/components/VoiceComposer";

class MockRecognition {
  static instances: MockRecognition[] = [];

  lang = "";
  continuous = false;
  interimResults = false;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onresult:
    | ((event: { resultIndex: number; results: SpeechRecognitionResultListLike }) => void)
    | null = null;

  start() {
    MockRecognition.instances.push(this);
    this.onstart?.();
  }

  stop() {
    this.onend?.();
  }

  abort() {}

  emit(transcript: string, isFinal: boolean) {
    const result = Object.assign([{ transcript }], { isFinal });
    const results = Object.assign([result], {});
    this.onresult?.({ resultIndex: 0, results });
  }
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: unknown;
}

beforeEach(() => {
  MockRecognition.instances = [];
  Object.defineProperty(window, "SpeechRecognition", {
    configurable: true,
    value: MockRecognition,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function startListening() {
  fireEvent.click(screen.getByRole("button", { name: "Start voice input" }));
  const recognition = MockRecognition.instances.at(-1);
  if (!recognition) throw new Error("Speech recognition never started");
  return recognition;
}

describe("VoiceComposer auto-save", () => {
  it("stores a spoken task on its own, without pressing the save button", () => {
    const onAddTodo = vi.fn();
    render(
      <VoiceComposer
        mode="todo"
        onAddTodo={onAddTodo}
        onAddReminder={vi.fn()}
        onAddChat={vi.fn()}
      />,
    );

    const recognition = startListening();
    act(() => recognition.emit("  Prepare the evening deck  ", true));

    expect(onAddTodo).toHaveBeenCalledWith("Prepare the evening deck", "voice");
  });

  it("keeps a spoken reminder's typed-in time out of the way and schedules the spoken time", () => {
    const onAddReminder = vi.fn();
    render(
      <VoiceComposer
        mode="reminder"
        onAddTodo={vi.fn()}
        onAddReminder={onAddReminder}
        onAddChat={vi.fn()}
      />,
    );

    const recognition = startListening();
    act(() => recognition.emit("Call Maria tomorrow at 10 am", true));

    expect(onAddReminder).toHaveBeenCalledWith(
      "Call Maria tomorrow at 10 am",
      expect.stringMatching(/T10:00$/),
      "voice",
    );
  });

  it("saves a spoken chat entry straight to history", () => {
    const onAddChat = vi.fn();
    render(
      <VoiceComposer
        mode="history"
        onAddTodo={vi.fn()}
        onAddReminder={vi.fn()}
        onAddChat={onAddChat}
      />,
    );

    const recognition = startListening();
    act(() => recognition.emit("Note from the design review", true));

    expect(onAddChat).toHaveBeenCalledWith("Note from the design review", "voice");
  });

  it("does not store a half-spoken phrase that is still being heard", () => {
    const onAddTodo = vi.fn();
    render(
      <VoiceComposer
        mode="todo"
        onAddTodo={onAddTodo}
        onAddReminder={vi.fn()}
        onAddChat={vi.fn()}
      />,
    );

    const recognition = startListening();
    act(() => recognition.emit("Prepare the", false));

    expect(onAddTodo).not.toHaveBeenCalled();
  });

  it("still saves typed text when the save button is pressed", () => {
    const onAddTodo = vi.fn();
    render(
      <VoiceComposer
        mode="todo"
        onAddTodo={onAddTodo}
        onAddReminder={vi.fn()}
        onAddChat={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Task description"), {
      target: { value: "Type this one instead" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Store Task" }));

    expect(onAddTodo).toHaveBeenCalledWith("Type this one instead", "typed");
  });
});
