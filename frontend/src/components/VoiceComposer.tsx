
import {
  useRef,
  useState,
  useEffect,
  type FormEvent,
} from "react";

import { Mic, MicOff, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { request, speak } from "@/lib/api";

import type {
  ProcessResult,
  SessionContext,
} from "@/lib/aurelia-store";


export function VoiceComposer({
  context,
  onProcessed,
}: {
  context: SessionContext;
  onProcessed: (result: ProcessResult) => void;
}) {

  const [text, setText] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);

  const pending = useRef(false);
  const processing = useRef(false);
  const mounted = useRef(false);

  const abort = useRef<AbortController | null>(null);

  const timer = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);

  const contextRef = useRef(context);


  // Update browser session context

  useEffect(() => {

    contextRef.current = context;

  }, [context]);


  // Clean up when the component closes

  useEffect(() => {

    mounted.current = true;

    return () => {

      mounted.current = false;

      abort.current?.abort();

      if (timer.current) {
        clearTimeout(timer.current);
      }

      if (recorder.current) {

        recorder.current.onstop = null;

        if (recorder.current.state !== "inactive") {
          recorder.current.stop();
        }

      }

      stream.current?.getTracks().forEach(
        track => track.stop()
      );

    };

  }, []);


  // Send voice or text to backend

  async function submit(form: FormData) {

    if (
      processing.current ||
      !mounted.current
    ) return;

    processing.current = true;

    setBusy(true);
    setError("");
    setReply("");

    const controller = new AbortController();

    abort.current = controller;

    try {

      // Obtain browser timezone

      form.set(
        "browser_timezone",
        Intl.DateTimeFormat()
          .resolvedOptions()
          .timeZone || "Asia/Kolkata"
      );


      // Send only the current user's session

      const current = contextRef.current;

      form.set(
        "session_context",
        JSON.stringify({
          todos: current.todos,
          reminders: current.reminders,
          history: current.history.slice(0, 8)
        })
      );


      const result = await request<ProcessResult>(
        "/process",
        {
          method: "POST",
          body: form,
          signal: controller.signal,
          cache: "no-store"
        }
      );

      if (!mounted.current) return;


      // Detect outdated backend

      if (
        !result.history ||
        !("target_id" in result)
      ) {

        throw new Error(
          "Backend is not updated. Deploy the latest main.py."
        );

      }


      // Apply task creation, deletion or completion

      onProcessed(result);

      setReply(result.reply);
      setText("");


      // Speak assistant response

      speak(result.reply, setError);

    } catch (e) {

      if (mounted.current) {

        setError(
          e instanceof Error
            ? e.message
            : "Request failed"
        );

      }

    } finally {

      processing.current = false;

      if (mounted.current) {
        setBusy(false);
      }

    }

  }


  // Start or stop microphone recording

  async function toggle() {

    if (
      recorder.current?.state === "recording"
    ) {

      recorder.current.stop();
      return;

    }

    if (
      pending.current ||
      processing.current ||
      recording
    ) return;

    pending.current = true;

    setStarting(true);
    setError("");
    setReply("");

    try {

      if (
        !navigator.mediaDevices?.getUserMedia ||
        !window.MediaRecorder
      ) {

        throw new Error(
          "Microphone unavailable. Use localhost or HTTPS."
        );

      }


      const s =
        await navigator.mediaDevices.getUserMedia({
          audio: true
        });

      if (!mounted.current) {

        s.getTracks().forEach(
          track => track.stop()
        );

        return;

      }

      stream.current = s;


      // Select audio format

      const mime = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/webm"
      ].find(
        type => MediaRecorder.isTypeSupported(type)
      );


      const r = new MediaRecorder(
        s,
        mime ? { mimeType: mime } : undefined
      );

      recorder.current = r;

      const chunks: Blob[] = [];


      // Collect recorded audio

      r.ondataavailable = e => {

        if (e.data.size) {
          chunks.push(e.data);
        }

      };


      // Handle recording errors

      r.onerror = () => {

        if (timer.current) {
          clearTimeout(timer.current);
        }

        r.onstop = null;

        if (r.state !== "inactive") {
          r.stop();
        }

        s.getTracks().forEach(
          track => track.stop()
        );

        if (mounted.current) {

          setRecording(false);
          setError("Audio recording failed.");

        }

      };


      // Submit recorded audio

      r.onstop = () => {

        if (timer.current) {
          clearTimeout(timer.current);
        }

        s.getTracks().forEach(
          track => track.stop()
        );

        if (!mounted.current) return;

        setRecording(false);

        const blob = new Blob(
          chunks,
          {
            type:
              r.mimeType.split(";")[0]
              || "audio/webm"
          }
        );

        if (!blob.size) {

          setError("No audio recorded");
          return;

        }

        const form = new FormData();

        form.append(
          "audio",
          blob,
          blob.type === "audio/mp4"
            ? "voice.mp4"
            : "voice.webm"
        );

        void submit(form);

      };


      // Begin recording

      r.start();

      setRecording(true);


      // Automatically stop after 60 seconds

      timer.current = setTimeout(() => {

        if (r.state === "recording") {
          r.stop();
        }

      }, 60000);

    } catch (e) {

      stream.current?.getTracks().forEach(
        track => track.stop()
      );

      if (mounted.current) {

        setRecording(false);

        setError(
          e instanceof Error
            ? e.message
            : "Microphone unavailable"
        );

      }

    } finally {

      pending.current = false;

      if (mounted.current) {
        setStarting(false);
      }

    }

  }


  // Submit typed message

  function send(e: FormEvent) {

    e.preventDefault();

    if (
      !text.trim() ||
      processing.current ||
      pending.current ||
      recording
    ) return;

    const form = new FormData();

    form.append("text", text.trim());

    void submit(form);

  }


  // User interface

  return (

    <section className="aurelia-surface rounded-2xl p-6 sm:p-8">

      <div className="flex flex-col items-center text-center">

        <Button
          type="button"
          variant={
            recording
              ? "voiceActive"
              : "voice"
          }
          disabled={busy || starting}
          onClick={() => void toggle()}
          aria-label={
            recording
              ? "Stop voice input"
              : "Start voice input"
          }
          className="h-32 w-32 [&_svg]:size-14 sm:h-36 sm:w-36"
        >

          {recording
            ? <MicOff />
            : <Mic />}

        </Button>


        <p className="mt-4 text-sm font-medium text-primary">

          {busy
            ? "Processing…"
            : starting
              ? "Opening microphone…"
              : recording
                ? "Listening — tap to send"
                : "Tap to speak a task, reminder or message"}

        </p>


        {reply && (

          <p
            className="mt-3 text-sm"
            role="status"
          >

            {reply}

          </p>

        )}

      </div>


      <button
        type="button"
        onClick={() =>
          speak("Voice enabled.", setError)
        }
        className="mx-auto mt-3 block text-xs underline text-primary"
      >

        Test / enable voice

      </button>


      <form
        onSubmit={send}
        className="mt-6 flex gap-3"
      >

        <input
          value={text}
          onChange={e =>
            setText(e.target.value)
          }
          disabled={
            busy ||
            recording ||
            starting
          }
          placeholder="e.g., Remind me to call tomorrow at 5 PM"
          aria-label="Message"
          className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-background/70 px-4"
        />


        <Button
          type="submit"
          variant="gold"
          disabled={
            busy ||
            recording ||
            starting ||
            !text.trim()
          }
        >

          <Plus />

          Send

        </Button>

      </form>


      {error && (

        <p
          role="alert"
          className="mt-3 text-sm text-primary"
        >

          {error}

        </p>

      )}

    </section>

  );

}
