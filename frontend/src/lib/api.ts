
export const API =
  import.meta.env.VITE_API_URL ||
  'http://localhost:8000';


export async function request<T>(
  path: string,
  options?: RequestInit
): Promise<T> {

  const response = await fetch(
    `${API}/api${path}`,
    options
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'Request failed'
    );
  }

  return data as T;
}


const utterances =
  new Set<SpeechSynthesisUtterance>();


export function speak(
  text: string,
  onError?: (message: string) => void
) {

  if (!text.trim()) return;

  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window)
  ) {
    onError?.(
      "Speech is unavailable in this browser."
    );
    return;
  }

  const synth = window.speechSynthesis;

  const msg =
    new SpeechSynthesisUtterance(text);

  msg.lang = "en-IN";
  msg.volume = 1;
  msg.rate = 1;
  msg.pitch = 1;

  const voices = synth.getVoices();

  const voice =
    voices.find(v => v.lang === "en-IN") ||
    voices.find(v => v.lang.startsWith("en"));

  if (voice) {
    msg.voice = voice;
    msg.lang = voice.lang;
  }

  utterances.add(msg);

  msg.onend = () => {
    utterances.delete(msg);
  };

  msg.onerror = e => {
    utterances.delete(msg);

    onError?.(
      `Voice playback failed: ${e.error}`
    );
  };

  synth.resume();
  synth.speak(msg);
}
