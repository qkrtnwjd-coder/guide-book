"use strict";

const narration = (() => {
  const synthesis = window.speechSynthesis;
  const toggle = document.getElementById("auto-read");
  const state = document.getElementById("auto-read-state");
  const status = document.getElementById("auto-read-status");
  let enabled = false;
  let target;
  let timer;
  let playback;

  function stop() {
    clearTimeout(timer);
    target?.removeAttribute("data-reading");
    target = undefined;
    if (playback) {
      playback = undefined;
      synthesis.cancel();
    }
  }

  function speakNext(session) {
    if (playback !== session) return;
    const text = session.chunks.shift();
    if (!text) {
      playback = undefined;
      target?.removeAttribute("data-reading");
      return;
    }
    const utterance = new window.SpeechSynthesisUtterance(text);
    session.utterance = utterance;
    utterance.lang = "ko-KR";
    utterance.rate = 0.95;
    if (session.voice) utterance.voice = session.voice;
    utterance.onend = () => speakNext(session);
    utterance.onerror = ({ error }) => {
      if (playback !== session) return;
      stop();
      status.textContent = /language-unavailable|voice-unavailable|synthesis-unavailable/.test(error)
        ? "기기 또는 브라우저에서 한국어 읽기 음성을 설정해 주세요."
        : "음성을 재생할 수 없습니다. 자동 읽기를 다시 켜 주세요.";
    };
    synthesis.speak(utterance);
  }

  function read(element) {
    const text = element.dataset.narrate || element.textContent;
    const chunks = text.replace(/\s+/g, " ").trim().match(/.{1,150}(?=\s|$)|.{1,150}/gu)
      ?.map((part) => part.trim()).filter(Boolean);
    if (!chunks?.length) return;
    const voices = synthesis.getVoices().filter(({ lang }) => /^ko(?:[-_]|$)/i.test(lang));
    const localVoice = voices.find(({ localService }) => localService);
    if (element.hasAttribute("data-local-voice") && !localVoice) {
      status.textContent = "추가한 문서를 들으려면 기기에 한국어 읽기 음성을 설치해 주세요.";
      return;
    }
    element.setAttribute("data-reading", "");
    playback = { chunks, voice: localVoice || voices[0] };
    speakNext(playback);
  }

  function follow(element) {
    if (!enabled || !element || target === element) return;
    stop();
    target = element;
    status.textContent = "";
    timer = setTimeout(() => {
      if (element.isConnected) read(element);
    }, 420);
  }

  const item = (node) => node instanceof Element ? node.closest("[data-narrate]") : null;
  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "mouse") follow(item(event.target));
  });
  document.addEventListener("pointerout", (event) => {
    if (event.pointerType === "mouse" && target === item(event.target) && target !== item(event.relatedTarget)) stop();
  });
  document.addEventListener("focusin", (event) => {
    if (event.target.matches(":focus-visible")) follow(item(event.target));
  });
  document.addEventListener("focusout", (event) => {
    if (target === item(event.target) && target !== item(event.relatedTarget)) stop();
  });
  document.addEventListener("click", (event) => {
    // Touch users can tap a result row or an expanded question to hear it.
    if (event.pointerType === "touch") follow(item(event.target));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") stop();
  });
  window.addEventListener("pagehide", stop);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });

  toggle.addEventListener("click", () => {
    if (!synthesis || typeof window.SpeechSynthesisUtterance !== "function") {
      status.textContent = "이 브라우저에서는 자동 읽기를 사용할 수 없습니다.";
      return;
    }
    enabled = !enabled;
    toggle.setAttribute("aria-pressed", String(enabled));
    state.textContent = enabled ? "켜짐" : "꺼짐";
    stop();
    status.textContent = "";
  });

  function stopWithin(container) {
    if (target && container.contains(target)) stop();
  }

  return { stop, stopWithin };
})();
