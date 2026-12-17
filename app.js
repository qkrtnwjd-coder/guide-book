"use strict";

const sampleDocuments = [
  ["현장체험학습 안내", "체험학습", "체험학습 준비", "예시 질문 · 체험학습 준비 자료는 어디에서 찾나요?\n예시 문서에서 사전 준비 목록과 참가 안내 항목을 찾아볼 수 있습니다."],
  ["교외체험학습 안내", "체험학습", "신청 서식 확인", "예시 질문 · 교외체험학습 신청 서식은 어디에 있나요?\n예시 문서에서 신청서와 결과보고서에 관한 항목을 확인할 수 있습니다."],
  ["학교생활기록부 안내", "학생 지원", "기재 항목 찾기", "예시 질문 · 생활기록부 기재 항목은 어디에서 확인하나요?\n예시 문서에서 항목별 작성 안내를 찾아볼 수 있습니다."],
  ["보호자 상담 안내", "학생 지원", "상담 준비", "예시 질문 · 보호자 상담을 준비하려면 어떤 자료가 필요한가요?\n예시 문서에서 상담 일정과 준비 자료 항목을 찾아볼 수 있습니다."],
  ["학교 안전교육 안내", "학교 안전", "안전교육 자료 찾기", "예시 질문 · 안전교육 자료는 어디에 있나요?\n예시 문서에서 교육 주제와 수업 자료 항목을 찾아볼 수 있습니다."],
  ["학급 운영 자료 안내", "학급 운영", "학급 운영 서식", "예시 질문 · 학급 운영 서식은 어디에서 확인하나요?\n예시 문서에서 학급 활동과 가정통신문 서식 항목을 확인할 수 있습니다."],
].map(([title, category, heading, body]) => ({
  name: `예시 · ${title}.md`,
  category,
  content: `# ${title}\n\n## ${heading}\n\n${body}`,
}));

const get = (id) => document.getElementById(id);
const query = get("query");
const reader = get("reader");
const results = get("results");
const baseDocuments = window.GUIDELINES.map(({ page, title, category, audiences, text }) => ({
  page,
  name: `서울특별시교육청 가이드라인 · ${page}쪽`,
  title,
  category,
  audiences,
  sections: [{ heading: `PDF ${page}쪽`, text }],
}));
let uploadedDocuments = [];
let category = "";
let audience = "";
const pageSize = 12;
let visibleResults = pageSize;
let lastReadButton;

function parseDocument({ name, category: label, content }) {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  const firstLine = lines.findIndex((line) => line.trim());
  const titleLine = lines[firstLine]?.match(/^#\s+(.+?)\s*#*\s*$/);
  const title = titleLine?.[1] || name.replace(/\.[^.]+$/, "");
  const sections = [];
  let heading = "본문";
  let body = [];
  let fenced = false;
  function saveSection() {
    const text = body.join("\n").trim();
    if (text) sections.push({ heading, text });
    body = [];
  }
  lines.forEach((line, index) => {
    if (titleLine && index === firstLine) return;
    if (/^\s*(?:```|~~~)/.test(line)) {
      fenced = !fenced;
      body.push(line);
      return;
    }
    const match = !fenced && line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
    if (match) {
      saveSection();
      heading = match[1];
    } else {
      body.push(line);
    }
  });
  saveSection();
  if (!sections.length) sections.push({ heading, text: "" });
  return { name, title, category: label || "공식 자료", sections };
}

const samples = sampleDocuments.map(parseDocument);
const questionWords = new Set(["궁금해요", "있는", "어떤", "언제", "어떻게", "무엇", "언제까지", "알려주세요", "있나요", "하나요", "하려면", "되나요", "해야", "되죠", "어디", "어디에", "어디에서", "때", "확인하나요", "찾나요"]);
const particles = /(?:으로부터|에서는|에게서|으로|에서|에게|까지|부터|처럼|께서|에는|에도|은|는|을|를|이|가|의|과|와|도|만|에|로)$/;
const normalize = (value) => value.normalize("NFC").toLocaleLowerCase("ko");

function termsFor(value) {
  const words = normalize(value).match(/[\p{L}\p{N}]+/gu) || [];
  const terms = words.filter((word) => !questionWords.has(word)).map((word) => {
    const stem = word.replace(particles, "");
    return stem.length >= 2 && /^[가-힣]+$/.test(word) ? stem : word;
  });
  return [...new Set(terms.length ? terms : words)];
}

function score(text, terms) {
  const normalized = normalize(text);
  const compact = normalized.replace(/\s+/g, "");
  return terms.reduce((total, term) => total + Number(normalized.includes(term) || compact.includes(term)), 0);
}

function matchDocument(doc, terms) {
  const documentScore = score(`${doc.title} ${doc.name} ${doc.category}`, terms) * 3;
  let best = { index: 0, score: 0 };
  doc.sections.forEach(({ heading, text }, index) => {
    const weight = score(heading, terms) * 2 + score(text, terms);
    if (weight > best.score) best = { index, score: weight };
  });
  return { doc, index: best.index, score: documentScore + best.score };
}

function appendHighlighted(element, value, terms) {
  if (!terms.length) {
    element.textContent = value;
    return;
  }
  const matches = new RegExp([...terms].sort((a, b) => b.length - a.length).join("|"), "giu");
  let start = 0;
  for (const match of value.matchAll(matches)) {
    element.append(value.slice(start, match.index));
    const mark = document.createElement("mark");
    mark.textContent = match[0];
    element.append(mark);
    start = match.index + match[0].length;
  }
  element.append(value.slice(start));
}

function preview(section, terms) {
  const text = section.text.replace(/\s+/g, " ").trim() || section.heading;
  const lower = text.toLocaleLowerCase("ko");
  const hits = terms.map((term) => lower.indexOf(term)).filter((index) => index >= 0);
  const start = hits.length ? Math.max(0, Math.min(...hits) - 32) : 0;
  const end = start + 126;
  return `${start ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

function openDocument(doc, selected, terms, button) {
  narration.stop();
  lastReadButton = button;
  get("reader-title").textContent = doc.title;
  get("reader-source").textContent = doc.name;
  const body = get("reader-body");
  body.replaceChildren();
  doc.sections.forEach(({ heading, text }, index) => {
    const section = document.createElement("section");
    section.className = index === selected ? "reader-section selected" : "reader-section";
    const title = document.createElement("h3");
    appendHighlighted(title, heading, terms);
    const paragraph = document.createElement("p");
    appendHighlighted(paragraph, text, terms);
    section.append(title, paragraph);
    body.append(section);
  });
  const currentSection = doc.sections[selected];
  narration.mount(
    get("reader-controls"),
    `${doc.title} 본문`,
    [doc.title, currentSection.heading, currentSection.text].join(". "),
    { localOnly: !doc.page },
  );
  reader.showModal();
  const selectedSection = body.querySelector(".selected");
  body.scrollTop += selectedSection.getBoundingClientRect().top - body.getBoundingClientRect().top - 12;
}

function render(updateFilters = false) {
  narration.stopWithin(results);
  const official = [...baseDocuments, ...uploadedDocuments];
  const showingSamples = official.length === 0;
  const documents = showingSamples ? samples : official;
  get("sample-notice").hidden = !showingSamples;
  const categories = [...new Set(documents.map((doc) => doc.category))];
  if (!categories.includes(category)) category = "";

  if (updateFilters) {
    const filters = get("filters");
    const suggestions = get("suggestions");
    filters.replaceChildren();
    suggestions.replaceChildren();
    for (const label of ["", ...categories]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label || "전체";
      button.dataset.category = label;
      button.addEventListener("click", () => {
        category = label;
        if (!label) audience = "";
        visibleResults = pageSize;
        render();
      });
      filters.append(button);
    }
    suggestions.append("추천 검색어");
    for (const term of ["개인정보", "도입 절차", "과제 평가"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = term;
      button.addEventListener("click", () => {
        query.value = term;
        category = "";
        audience = "";
        searchFromHero();
      });
      suggestions.append(button);
    }
  }
  for (const button of get("filters").children) {
    button.setAttribute("aria-pressed", String(button.dataset.category === category && (Boolean(category) || !audience)));
  }
  for (const button of get("audience-links").children) {
    button.setAttribute("aria-pressed", String(button.dataset.audience === audience));
  }
  const terms = termsFor(query.value);
  const matches = documents
    .filter((doc) => (!category || doc.category === category) && (!audience || doc.audiences?.includes(audience)))
    .map((doc) => matchDocument(doc, terms))
    .filter((match) => !terms.length || match.score)
    .sort((first, second) => second.score - first.score);
  get("result-count").textContent = `${audience ? audience + " · " : ""}${terms.length ? "검색 결과" : "자료"} ${matches.length}건`;
  get("more").hidden = matches.length <= visibleResults;
  results.replaceChildren();
  if (!matches.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "검색 결과가 없습니다. 핵심 단어 하나로 다시 검색하거나 자료 유형을 ‘전체’로 바꿔 보세요.";
    results.append(empty);
  }
  for (const { doc, index } of matches.slice(0, visibleResults)) {
    const card = get("card").content.cloneNode(true);
    card.querySelector(".tag").textContent = doc.page ? `${doc.category} · ${doc.page}쪽` : doc.category;
    appendHighlighted(card.querySelector("h3"), doc.title, terms);
    appendHighlighted(card.querySelector(".excerpt"), preview(doc.sections[index], terms), terms);
    const button = card.querySelector(".read");
    button.setAttribute("aria-label", `${doc.title} ${doc.page ? doc.page + "쪽 " : ""}본문 미리보기`);
    button.addEventListener("click", () => openDocument(doc, index, terms, button));
    narration.mount(
      card.querySelector(".card-audio"),
      `${doc.title}${doc.page ? " " + doc.page + "쪽" : ""} 검색 결과`,
      [doc.title, doc.page ? `${doc.page}쪽` : "", preview(doc.sections[index], terms)].filter(Boolean).join(". "),
      { localOnly: !doc.page },
    );
    if (doc.page) {
      const link = card.querySelector(".pdf-link");
      link.href = `./assets/guideline.pdf#page=${doc.page}`;
      link.setAttribute("aria-label", `${doc.title} ${doc.page}쪽 PDF 원문 (새 탭)`);
      link.hidden = false;
    }
    results.append(card);
  }
}

function searchFromHero() {
  visibleResults = pageSize;
  render();
  get("library-title").focus();
}

get("search").addEventListener("submit", (event) => {
  event.preventDefault();
  searchFromHero();
});
query.addEventListener("input", () => {
  visibleResults = pageSize;
  render();
});
for (const button of get("audience-links").children) {
  button.addEventListener("click", () => {
    audience = audience === button.dataset.audience ? "" : button.dataset.audience;
    category = "";
    query.value = "";
    searchFromHero();
  });
}
get("more").addEventListener("click", () => {
  const nextIndex = visibleResults;
  visibleResults += pageSize;
  render();
  results.children[nextIndex]?.querySelector("button")?.focus();
});
get("close-reader").addEventListener("click", () => reader.close());
reader.addEventListener("close", () => {
  narration.stop();
  lastReadButton?.focus();
});
for (const item of document.querySelectorAll(".help details")) {
  const question = item.querySelector("summary").textContent;
  const answer = item.querySelector("p").firstChild.textContent.trim();
  const audio = document.createElement("div");
  audio.className = "faq-audio";
  item.append(audio);
  narration.mount(audio, question, `${question} ${answer}`);
  item.addEventListener("toggle", () => {
    if (!item.open) narration.stopWithin(audio);
  });
}
get("upload-button").addEventListener("click", () => get("files").click());

get("files").addEventListener("change", async ({ target }) => {
  const files = [...target.files];
  target.value = "";
  const entries = await Promise.allSettled(files.map(async (file) => {
    if (!/\.(?:md|markdown|txt)$/i.test(file.name)) throw new Error("Unsupported document");
    const content = await file.text();
    if (!content.trim()) throw new Error("Empty document");
    return parseDocument({ name: file.name, category: "내 문서", content });
  }));
  const added = entries.filter((entry) => entry.status === "fulfilled").map((entry) => entry.value);
  const names = new Set(added.map((doc) => doc.name));
  uploadedDocuments = [...uploadedDocuments.filter((doc) => !names.has(doc.name)), ...added];
  const status = get("file-status");
  status.hidden = false;
  status.textContent = [added.length ? `문서 ${added.length}개를 추가했습니다.` : "", entries.length > added.length ? `읽지 못한 파일 ${entries.length - added.length}개가 있습니다. 내용이 있는 Markdown 또는 텍스트 파일을 선택하세요.` : ""].filter(Boolean).join(" ");
  if (added.length) {
    category = "내 문서";
    audience = "";
    visibleResults = pageSize;
    query.value = "";
    render(true);
  }
});

render(true);
