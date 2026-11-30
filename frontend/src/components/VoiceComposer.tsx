
import {
  useRef,
  useState,
  useEffect,
  type FormEvent,
} from "react";

import {
  Mic,
  MicOff,
  Plus,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  request,
  speak,
} from "@/lib/api";


// ==================================================
// VOICE COMPOSER
// ==================================================

export function VoiceComposer({
  onProcessed,
}: {
  onProcessed: () => Promise<void>;
}) {

  const [text, setText] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);

  const recorder =
    useRef<MediaRecorder | null>(null);

  const stream =
    useRef<MediaStream | null>(null);

  const pending = useRef(false);

  const timer =
    useRef<ReturnType<typeof setTimeout> | null>(null);


  // ==================================================
  // CLEANUP
  // ==================================================

  useEffect(() => {

    return () => {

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


  // ==================================================
  // SEND INPUT TO BACKEND
  // ==================================================

  async function submit(form: FormData) {

    // Get time zone directly from Chrome

    const browserTimezone =
      Intl.DateTimeFormat()
        .resolvedOptions()
        .timeZone || "Asia/Kolkata";

    form.set(
      "browser_timezone",
      browserTimezone
    );


    setBusy(true);
    setError("");
    setReply("");

    try {

      const result = await request<{
        reply: string;
      }>("/process", {

        method: "POST",

        body: form,

      });


      // Display assistant response

      setReply(result.reply);

      setText("");


      // Speak using preferred voice from api.ts

      speak(
        result.reply,
        setError
      );


      // Refresh tasks, reminders and chat history

      await onProcessed();

    } catch (e) {

      setError(
        e instanceof Error
          ? e.message
          : "Request failed"
      );

    } finally {

      setBusy(false);

    }

  }


  // ==================================================
  // MICROPHONE RECORDING
  // ==================================================

  async function toggle() {

    // Stop recording and submit audio

    if (
      recorder.current?.state === "recording"
    ) {

      recorder.current.stop();

      return;

    }

    if (pending.current || busy) return;

    pending.current = true;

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


      // Request microphone access

      const s =
        await navigator.mediaDevices.getUserMedia({

          audio: true,

        });

      stream.current = s;


      // Choose supported audio format

      const mime = [

        "audio/webm;codecs=opus",

        "audio/mp4",

        "audio/webm",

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

      r.ondataavailable = event => {

        if (event.data.size) {

          chunks.push(event.data);

        }

      };


      // Handle microphone errors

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

        setRecording(false);

        setError("Audio recording failed.");

      };


      // Send recorded audio after recording stops

      r.onstop = () => {

        if (timer.current) {

          clearTimeout(timer.current);

        }

        s.getTracks().forEach(
          track => track.stop()
        );

        setRecording(false);

        const blob = new Blob(chunks, {

          type: r.mimeType.split(";")[0],

        });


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


      // Start recording

      r.start();

      setRecording(true);


      // Stop automatically after 60 seconds

      timer.current = setTimeout(() => {

        if (r.state === "recording") {

          r.stop();

        }

      }, 60000);


    } catch (e) {

      stream.current?.getTracks().forEach(
        track => track.stop()
      );

      setRecording(false);

      setError(
        e instanceof Error
          ? e.message
          : "Microphone unavailable"
      );

    } finally {

      pending.current = false;

    }

  }


  // ==================================================
  // TYPED MESSAGE
  // ==================================================

  function send(e: FormEvent) {

    e.preventDefault();

    if (
      !text.trim() ||
      busy ||
      recording
    ) return;

    const form = new FormData();

    form.append(
      "text",
      text.trim()
    );

    void submit(form);

  }


  // ==================================================
  // USER INTERFACE
  // ==================================================

  return (

    <section className="aurelia-surface rounded-2xl p-6 sm:p-8">

      <div className="flex flex-col items-center text-center">

        {/* Large microphone */}

        <Button

          type="button"

          variant={
            recording
              ? "voiceActive"
              : "voice"
          }

          disabled={busy}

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


        {/* Microphone status */}

        <p className="mt-4 text-sm font-medium text-primary">

          {busy

            ? "Processing…"

            : recording

              ? "Listening — tap to send"

              : "Tap to speak a task, reminder or message"}

        </p>


        {/* Assistant reply */}

        {reply && (

          <p
            className="mt-3 text-sm"
            role="status"
          >

            {reply}

          </p>

        )}

      </div>


      {/* Enable browser voice */}

      <button

        type="button"

        onClick={() =>
          speak("Voice enabled.", setError)
        }

        className="mx-auto mt-3 block text-xs underline text-primary"

      >

        Test / enable voice

      </button>


      {/* Typed message input */}

      <form

        onSubmit={send}

        className="mt-6 flex gap-3"

      >

        <input

          value={text}

          onChange={e =>
            setText(e.target.value)
          }

          disabled={busy || recording}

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
            !text.trim()
          }

        >

          <Plus />

          Send

        </Button>

      </form>


      {/* Error messages */}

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
