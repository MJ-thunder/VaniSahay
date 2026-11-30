import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  VoiceComposer,
} from "@/components/VoiceComposer";

import {
  request,
  speak,
} from "@/lib/api";

import type {
  ProcessResult,
  SessionContext,
} from "@/lib/aurelia-store";


vi.mock("@/lib/api", () => ({

  request: vi.fn(),

  speak: vi.fn(),

}));


afterEach(() => {

  cleanup();

  vi.clearAllMocks();

});


describe("VoiceComposer session requests", () => {

  it(
    "sends only the supplied session context and applies the returned action",

    async () => {

      const task = {

        id: "own-task",

        text: "Laundry",

        completed: false,

        source: "typed" as const,

        createdAt: "2026-11-30T10:00:00Z",

      };


      const context: SessionContext = {

        todos: [task],

        reminders: [],

        history: [],

      };


      const result: ProcessResult = {

        kind: "delete_todo",

        task: null,

        target_id: task.id,

        reply: "Okay, removed.",

        history: {

          id: "h1",

          kind: "chat",

          text: "Delete laundry",

          source: "typed",

          createdAt: task.createdAt,

          reply: "Okay, removed.",

        },

      };


      vi.mocked(request).mockResolvedValue(
        result
      );


      const onProcessed = vi.fn();


      render(

        <VoiceComposer

          context={context}

          onProcessed={onProcessed}

        />

      );


      fireEvent.change(

        screen.getByRole("textbox", {

          name: "Message",

        }),

        {

          target: {

            value: "Delete laundry",

          },

        }

      );


      fireEvent.click(

        screen.getByRole("button", {

          name: "Send",

        })

      );


      await waitFor(() =>

        expect(onProcessed)
          .toHaveBeenCalledWith(result)

      );


      const form =

        vi.mocked(request)
          .mock.calls[0]?.[1]?.body as FormData;


      expect(

        JSON.parse(
          String(form.get("session_context"))
        )

      ).toEqual(context);


      expect(

        form.get("browser_timezone")

      ).toBeTruthy();


      expect(speak).toHaveBeenCalledWith(

        result.reply,

        expect.any(Function)

      );

    }

  );

});