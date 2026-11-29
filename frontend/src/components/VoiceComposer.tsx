
import {
  useRef,
  useState,
  useEffect,
  type FormEvent
} from 'react';

import {
  Mic,
  MicOff,
  Plus
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { API, request, speak } from '@/lib/api';


export function VoiceComposer({
  onProcessed
}: {
  onProcessed: () => Promise<void>
}) {

  const [text, setText] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const pending = useRef(false);

  const timer =
    useRef<ReturnType<typeof setTimeout> | null>(null);


  useEffect(() => () => {

    if (timer.current) {
      clearTimeout(timer.current);
    }

    if (recorder.current) {
      recorder.current.onstop = null;
    }

    stream.current?.getTracks().forEach(
      t => t.stop()
    );

  }, []);


  async function submit(form: FormData) {

    setBusy(true);
    setError('');
    setReply('');

    try {

      const result = await request<{
        reply: string
      }>('/process', {
        method: 'POST',
        body: form
      });

      setReply(result.reply);
      setText('');

      speak(result.reply, setError);

      await onProcessed();

    } catch (e) {

      setError(
        e instanceof Error
          ? e.message
          : 'Request failed'
      );

    } finally {

      setBusy(false);
    }
  }


  async function toggle() {

    if (recorder.current?.state === 'recording') {

      recorder.current.stop();
      return;
    }

    if (pending.current || busy) return;

    pending.current = true;

    setError('');
    setReply('');

    try {

      if (
        !navigator.mediaDevices?.getUserMedia ||
        !window.MediaRecorder
      ) {
        throw new Error(
          'Microphone unavailable. Use localhost or HTTPS.'
        );
      }

      const s =
        await navigator.mediaDevices.getUserMedia({
          audio: true
        });

      stream.current = s;

      const mime = [
        'audio/webm;codecs=opus',
        'audio/mp4',
        'audio/webm'
      ].find(
        m => MediaRecorder.isTypeSupported(m)
      );

      const r = new MediaRecorder(
        s,
        mime ? { mimeType: mime } : undefined
      );

      recorder.current = r;

      const chunks: Blob[] = [];

      r.ondataavailable = e => {

        if (e.data.size) {
          chunks.push(e.data);
        }
      };


      r.onstop = () => {

        if (timer.current) {
          clearTimeout(timer.current);
        }

        s.getTracks().forEach(
          t => t.stop()
        );

        setRecording(false);

        const blob = new Blob(chunks, {
          type: r.mimeType.split(';')[0]
        });

        if (!blob.size) {

          setError('No audio recorded');
          return;
        }

        const form = new FormData();

        form.append(
          'audio',
          blob,
          blob.type === 'audio/mp4'
            ? 'voice.mp4'
            : 'voice.webm'
        );

        void submit(form);
      };

      r.start();

      setRecording(true);

      timer.current = setTimeout(() => {

        if (r.state === 'recording') {
          r.stop();
        }

      }, 60000);

    } catch (e) {

      stream.current?.getTracks().forEach(
        t => t.stop()
      );

      setError(
        e instanceof Error
          ? e.message
          : 'Microphone unavailable'
      );

    } finally {

      pending.current = false;
    }
  }


  function send(e: FormEvent) {

    e.preventDefault();

    if (
      !text.trim() ||
      busy ||
      recording
    ) return;

    const form = new FormData();

    form.append('text', text.trim());

    void submit(form);
  }


  return (

    <section className="aurelia-surface rounded-2xl p-6 sm:p-8">

      <div className="flex flex-col items-center text-center">

        <Button
          type="button"
          variant={recording ? 'voiceActive' : 'voice'}
          disabled={busy}
          onClick={() => void toggle()}
          aria-label={
            recording
              ? 'Stop voice input'
              : 'Start voice input'
          }
          className="h-32 w-32 [&_svg]:size-14 sm:h-36 sm:w-36"
        >
          {recording ? <MicOff /> : <Mic />}
        </Button>

        <p className="mt-4 text-sm font-medium text-primary">

          {busy
            ? 'Processing…'
            : recording
              ? 'Listening — tap to send'
              : 'Tap to speak a task, reminder or message'}

        </p>

        {reply && (
          <p className="mt-3 text-sm" role="status">
            {reply}
          </p>
        )}

      </div>


      <button
        type="button"
        onClick={() => speak("Voice enabled.", setError)}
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
          onChange={e => setText(e.target.value)}
          disabled={busy || recording}
          placeholder="e.g., Buy flowers before 20 Dec"
          aria-label="Message"
          className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-background/70 px-4"
        />

        <Button
          type="submit"
          variant="gold"
          disabled={busy || recording || !text.trim()}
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


      <a
        className="mt-3 block text-center text-xs underline text-primary"
        href={`${API}/api/calendar/connect`}
      >
        Connect Google Calendar
      </a>

    </section>
  );
}
