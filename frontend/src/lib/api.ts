
export const API =
  import.meta.env.VITE_API_URL ||
  "http://localhost:8000";


// Backend API communication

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
      typeof data.detail === "string"
        ? data.detail
        : "Request failed"
    );
  }

  return data as T;
}


// Keep speech objects active during playback

const utterances =
  new Set<SpeechSynthesisUtterance>();


// Select preferred male voice

function selectVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | undefined {

  const preferredNames = [
    "Microsoft Ravi",
    "Microsoft David",
    "Google UK English Male",
    "Microsoft Mark",
    "Microsoft Guy",
    "Microsoft Ryan",
    "Daniel",
    "Alex"
  ];

  for (const name of preferredNames) {

    const voice = voices.find(v =>
      v.lang.toLowerCase().startsWith("en") &&
      v.name.toLowerCase().includes(
        name.toLowerCase()
      )
    );

    if (voice) return voice;
  }

  return (
    voices.find(v =>
      v.lang.startsWith("en") &&
      /\bmale\b/i.test(v.name)
    ) ||
    voices.find(v => v.lang === "en-IN") ||
    voices.find(v => v.lang.startsWith("en"))
  );
}


// Voice response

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

  const voice = selectVoice(
    synth.getVoices()
  );

  if (voice) {

    msg.voice = voice;
    msg.lang = voice.lang;

  } else {

    msg.lang = "en-IN";

  }


  // Deep and calm voice configuration

  msg.pitch = 0.7;
  msg.rate = 0.9;
  msg.volume = 1;


  // Prevent speech object from being removed early

  utterances.add(msg);


  // Speech completion

  msg.onend = () => {

    utterances.delete(msg);

  };


  // Speech error handling

  msg.onerror = e => {

    utterances.delete(msg);

    onError?.(
      `Voice playback failed: ${e.error}`
    );

  };


  // Play response

  synth.resume();

  synth.speak(msg);

}
