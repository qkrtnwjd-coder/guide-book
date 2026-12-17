"use strict";

const narration = (() => {
  const synthesis = window.speechSynthesis;
  let active;

  function finish(message, cancel = false) {
    if (!active) return;
    const { button, labels, status } = active;
    active = undefined;
    button.textContent = "음성 듣기";
    button.setAttribute("aria-label", labels.start);
    status.textContent = message;
    if (cancel) synthesis.cancel();
  }

  function speakNext(playback) {
    if (active !== playback) return;
    const text = playback.chunks.shift();
    if (!text) {
      finish("음성 재생을 마쳤습니다.");
      return;
    }
    const utterance = new window.SpeechSynthesisUtterance(text);
    playback.utterance = utterance;
    utterance.lang = "ko-KR";
    utterance.rate = 0.95;
    if (playback.voice) utterance.voice = playback.voice;
    utterance.onend = () => speakNext(playback);
    utterance.onerror = ({ error }) => {
      if (active !== playback) return;
      const message = /language-unavailable|voice-unavailable|synthesis-unavailable/.test(error)
        ? "기기 또는 브라우저에서 한국어 읽기 음성을 설정해 주세요."
        : "음성을 재생할 수 없습니다. 잠시 후 다시 시도해 주세요.";
      finish(message);
    };
    synthesis.speak(utterance);
  }

  function mount(container, label, text, { localOnly = false } = {}) {
    const button = document.createElement("button");
    const status = document.createElement("span");
    const labels = { start: `${label} 음성 듣기`, stop: `${label} 음성 정지` };
    button.type = "button";
    button.className = "listen";
    button.textContent = "음성 듣기";
    button.setAttribute("aria-label", labels.start);
    status.className = "speech-status";
    status.setAttribute("role", "status");
    container.replaceChildren(button, status);
    button.addEventListener("click", () => {
      if (active?.button === button) {
        finish("음성을 정지했습니다.", true);
        return;
      }
      if (!synthesis || typeof window.SpeechSynthesisUtterance !== "function") {
        status.textContent = "이 브라우저에서는 음성 읽기를 사용할 수 없습니다.";
        return;
      }
      const voices = synthesis.getVoices().filter(({ lang }) => /^ko(?:[-_]|$)/i.test(lang));
      const localVoice = voices.find(({ localService }) => localService);
      if (localOnly && !localVoice) {
        status.textContent = "추가한 문서를 들으려면 기기에 한국어 읽기 음성을 설치해 주세요.";
        return;
      }
      const spokenText = text.replace(/\s+/g, " ").trim();
      const chunks = spokenText.match(/.{1,150}(?=\s|$)|.{1,150}/gu)?.map((part) => part.trim()).filter(Boolean);
      if (!chunks?.length) return;
      finish("", true);
      active = { button, status, labels, chunks, voice: localVoice || voices[0] };
      button.textContent = "음성 정지";
      button.setAttribute("aria-label", labels.stop);
      status.textContent = "재생 중";
      speakNext(active);
    });
  }

  window.addEventListener("pagehide", () => finish("", true));
  function stopWithin(container) {
    if (active && container.contains(active.button)) finish("", true);
  }

  return { mount, stop: () => finish("", true), stopWithin };
})();
