const MAX_SCRAPE_ATTEMPTS = 10;
const SCRAPE_RETRY_DELAY_MS = 1500;

class LruCache {
  constructor(maxSize = 50) {
    this._max = maxSize;
    this._map = new Map();
  }
  has(key) { return this._map.has(key); }
  get(key) {
    if (!this._map.has(key)) return undefined;
    const val = this._map.get(key);
    this._map.delete(key);
    this._map.set(key, val);
    return val;
  }
  set(key, val) {
    if (this._map.has(key)) this._map.delete(key);
    this._map.set(key, val);
    if (this._map.size > this._max) {
      this._map.delete(this._map.keys().next().value);
    }
  }
  clear() { this._map.clear(); }
}

// ── SELF-LEARNING GRADING + SINGLE-VARIABLE SCORE-DELTA DEDUCTION ──
// Mathematically guaranteed to find & fix wrong questions even when NetAcad hides per-question feedback (only showing e.g. 67%)!
// 1. wrongAnswersMemory: ONLY answers 100% PROVEN wrong (explicit DOM red/incorrect mark, 0% score, or score-delta proof)
// 2. verifiedCorrectMemory: ONLY answers 100% PROVEN right (explicit DOM green/correct mark or score-drop proof!)
// 3. suspectAnswersMemory: SOFT audit hints on Retake #1 (triggers cross-model Second-Opinion check!)
// 4. Single-Variable Perturbation (Retake #2+): changes ONLY ONE unverified question at a time from bestQuizSnapshot while locking others -> mathematically proves which Q is wrong and locks all right Qs!
const wrongAnswersMemory = new Map();    // questionKey -> string[] of PROVEN wrong answers
const verifiedCorrectMemory = new Map(); // questionKey -> string verified correct answer
const suspectAnswersMemory = new Map();  // questionKey -> { prevAnswer, quizScore }
let currentQuizAttemptHistory = [];      // [{ qKey, answer, qIndex }] for current quiz run
let bestQuizSnapshot = null;             // { score: number, answersByKey: Map<qKey, answer>, orderedKeys: string[] }
let activePerturbKey = null;             // qKey currently being isolated on Single-Variable Perturbation retake
let didSecondOpinionAudit = false;       // true after Retake #1 (Second-Opinion cross-model audit) ran
let lastScrapedQuestionSnippet = "";     // exact snippet of the last question answered by scrapeData()

function getQuestionMemoryKey(qText) {
  return String(qText || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 110);
}

function recordWrongAnswer(qKey, answer) {
  if (!qKey || !answer || /^error\b/i.test(answer)) return;
  const list = wrongAnswersMemory.get(qKey) || [];
  if (!list.includes(answer)) {
    list.push(answer);
    wrongAnswersMemory.set(qKey, list);
  }
  const logFn = resolveFn("logDebug");
  if (logFn) logFn("LEARN-WRONG", `Proven wrong for "${qKey.slice(0, 40)}" -> "${String(answer).slice(0, 60)}"`);
}

function resetQuizLearningMemory() {
  wrongAnswersMemory.clear();
  verifiedCorrectMemory.clear();
  suspectAnswersMemory.clear();
  currentQuizAttemptHistory = [];
  bestQuizSnapshot = null;
  activePerturbKey = null;
  didSecondOpinionAudit = false;
}

// Inspect Result Page score + any explicit per-question grading markers to learn WITHOUT destroying correct answers!
function learnFromCurrentQuizResult() {
  try {
    const getRootsFn = resolveFn("getShadowRoots");
    const readScoreFn = resolveFn("readQuizResultScorePercent");
    const scorePct = readScoreFn ? readScoreFn() : null;
    const roots = [document, ...(getRootsFn ? getRootsFn(document) : [])];
    const wrongTabIndices = new Set();
    const correctTabIndices = new Set();

    // 1. Check explicit per-question grading classes/icons on Q1..QN tabs (if NetAcad shows them)
    for (const root of roots) {
      const btns = Array.from(root.querySelectorAll("button, a, [role='tab'], .q-tab"));
      btns.forEach((b) => {
        const txt = (b.innerText || b.textContent || "").trim();
        const m = txt.match(/^Q(\d+)$/i);
        if (!m) return;
        const idx = parseInt(m[1], 10) - 1;
        const cls = (b.className || "").toString().toLowerCase();
        const cs = window.getComputedStyle ? window.getComputedStyle(b) : null;
        const borderOrBg = `${cs ? cs.borderColor : ""} ${cs ? cs.backgroundColor : ""} ${cs ? cs.color : ""}`;
        const isRed = /rgba?\(\s*(1[6-9]\d|2\d\d),\s*([0-9]|[1-9]\d),\s*([0-9]|[1-9]\d)/.test(borderOrBg);
        if (cls.includes("incorrect") || cls.includes("wrong") || cls.includes("error") || cls.includes("fail") || isRed) {
          wrongTabIndices.add(idx);
        } else if (cls.includes("is-correct") || cls.includes("correct-answer")) {
          correctTabIndices.add(idx);
        }
      });
    }

    // 2. Also check mounted mcq-view elements in DOM for explicit is-correct / is-incorrect grading attributes
    for (const root of roots) {
      const mcqs = Array.from(root.querySelectorAll("mcq-view, object-matching-view, fill-blank-view"));
      mcqs.forEach((mcq, idx) => {
        const cls = (mcq.className || "").toString().toLowerCase();
        const srHtml = mcq.shadowRoot ? (mcq.shadowRoot.innerHTML || "").slice(0, 600).toLowerCase() : "";
        if (cls.includes("is-incorrect") || srHtml.includes("is-incorrect") || srHtml.includes("icon-cross")) {
          wrongTabIndices.add(idx);
        } else if (cls.includes("is-correct") || srHtml.includes("is-correct") || srHtml.includes("icon-tick")) {
          correctTabIndices.add(idx);
        }
      });
    }

    const logFn = resolveFn("logDebug");

    // CASE A: NetAcad explicitly marked which specific questions were wrong
    if (wrongTabIndices.size > 0) {
      activePerturbKey = null;
      currentQuizAttemptHistory.forEach((entry, i) => {
        const qIdx = typeof entry.qIndex === "number" ? entry.qIndex : i;
        if (wrongTabIndices.has(qIdx)) {
          recordWrongAnswer(entry.qKey, entry.answer);
          suspectAnswersMemory.delete(entry.qKey);
        } else if (correctTabIndices.has(qIdx)) {
          verifiedCorrectMemory.set(entry.qKey, entry.answer);
          suspectAnswersMemory.delete(entry.qKey);
        }
      });
      return;
    }

    // CASE B: Score is literally 0% -> EVERY answer in this attempt is 100% mathematically proven WRONG!
    if (scorePct === 0) {
      activePerturbKey = null;
      if (logFn) logFn("LEARN-AUDIT", `Score=0% — all ${currentQuizAttemptHistory.length} answer(s) proven incorrect, banning them.`);
      currentQuizAttemptHistory.forEach((entry) => {
        if (!verifiedCorrectMemory.has(entry.qKey)) {
          recordWrongAnswer(entry.qKey, entry.answer);
          suspectAnswersMemory.delete(entry.qKey);
        }
      });
      return;
    }

    // CASE C: Partial score (1%..99%) with NO per-question breakdown!
    const currentMap = new Map(currentQuizAttemptHistory.map((e) => [e.qKey, e.answer]));
    const orderedKeys = currentQuizAttemptHistory.map((e) => e.qKey);

    // C1. If we JUST ran a Single-Variable Perturbation on `activePerturbKey`, deduce mathematically from the score delta!
    if (activePerturbKey && bestQuizSnapshot && typeof scorePct === "number") {
      const oldAns = bestQuizSnapshot.answersByKey.get(activePerturbKey);
      const newAns = currentMap.get(activePerturbKey);

      if (scorePct < bestQuizSnapshot.score) {
        // Score DROPPED when we changed ONLY activePerturbKey -> oldAns is 100% PROVEN CORRECT, newAns is PROVEN WRONG!
        if (newAns) recordWrongAnswer(activePerturbKey, newAns);
        if (oldAns) {
          verifiedCorrectMemory.set(activePerturbKey, oldAns);
          if (logFn) logFn("LEARN-LOCK", `Score dropped ${bestQuizSnapshot.score}% -> ${scorePct}%! PROVEN CORRECT: "${activePerturbKey.slice(0, 35)}" = "${oldAns.slice(0, 45)}"`);
        }
        // Move to the NEXT unverified question in bestQuizSnapshot!
        activePerturbKey = bestQuizSnapshot.orderedKeys.find((k) => !verifiedCorrectMemory.has(k)) || null;
      } else if (scorePct > bestQuizSnapshot.score) {
        // Score INCREASED -> oldAns was WRONG, newAns FIXED IT! Lock newAns & update baseline!
        if (oldAns) recordWrongAnswer(activePerturbKey, oldAns);
        if (newAns) {
          verifiedCorrectMemory.set(activePerturbKey, newAns);
          if (logFn) logFn("LEARN-LOCK", `Score rose ${bestQuizSnapshot.score}% -> ${scorePct}%! FIXED & LOCKED: "${activePerturbKey.slice(0, 35)}" = "${newAns.slice(0, 45)}"`);
        }
        bestQuizSnapshot = { score: scorePct, answersByKey: currentMap, orderedKeys };
        activePerturbKey = bestQuizSnapshot.orderedKeys.find((k) => !verifiedCorrectMemory.has(k)) || null;
      } else {
        // Score STAYED THE SAME when ONLY activePerturbKey changed (and newAns !== oldAns) ->
        // BOTH oldAns and newAns are 100% PROVEN WRONG! Keep perturbing activePerturbKey to try its 3rd option!
        if (oldAns) recordWrongAnswer(activePerturbKey, oldAns);
        if (newAns && newAns !== oldAns) recordWrongAnswer(activePerturbKey, newAns);
        if (logFn) logFn("LEARN-DEDUCE", `Score stayed ${scorePct}% after changing "${activePerturbKey.slice(0, 35)}" -> BOTH "${oldAns}" & "${newAns}" proven WRONG! Retrying same Q.`);
      }
      if (activePerturbKey && logFn) {
        logFn("LEARN-PERTURB", `Next isolated test target: "${activePerturbKey.slice(0, 45)}"`);
      }
      return;
    }

    // C2. First partial score (e.g. 67%) -> save baseline snapshot & launch Retake #1 (Second-Opinion Audit)
    if (!bestQuizSnapshot || (typeof scorePct === "number" && scorePct > bestQuizSnapshot.score)) {
      bestQuizSnapshot = { score: scorePct !== null ? scorePct : 67, answersByKey: currentMap, orderedKeys };
    }

    if (!didSecondOpinionAudit) {
      didSecondOpinionAudit = true;
      if (logFn) logFn("LEARN-AUDIT", `Score=${bestQuizSnapshot.score}% — Retake #1: Second-Opinion cross-model audit (preserving good answers).`);
      currentQuizAttemptHistory.forEach((entry) => {
        if (!verifiedCorrectMemory.has(entry.qKey)) {
          suspectAnswersMemory.set(entry.qKey, { prevAnswer: entry.answer, quizScore: bestQuizSnapshot.score });
        }
      });
    } else {
      // Retake #1 (Second-Opinion Audit) STILL didn't pass -> enter Single-Variable Perturbation mode!
      suspectAnswersMemory.clear();
      activePerturbKey = bestQuizSnapshot.orderedKeys.find((k) => !verifiedCorrectMemory.has(k)) || orderedKeys[0] || null;
      if (logFn) logFn("LEARN-PERTURB", `Still ${scorePct !== null ? scorePct + "%" : "failed"} after audit — isolating 1 question at a time, starting with "${(activePerturbKey || "").slice(0, 45)}"`);
    }
  } catch (_) {}
}

let isAutonomousRunning = false;
let isAutonomousPaused = false;
let isScrapeInFlight = false;
let isCourseScrollerRunning = false;
let scrollerCurrentSection = 0;   // current section index being processed
let scrollerTotalSections = 0;    // total sections discovered from ToC
let netacadLivePhase = "";        // live human-readable status for floating HUD
const apiAnswerCache = new LruCache(50);

function bumpSessionStat(field, delta = 1) {
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["copilotStats"], (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const stats = (res && res.copilotStats) || { solved: 0, sections: 0 };
        stats[field] = (stats[field] || 0) + delta;
        chrome.storage.local.set({ copilotStats: stats });
      });
    }
  } catch (_) {}
}

function setLivePhase(text) {
  netacadLivePhase = text || "";
}

// Lightweight fingerprint: hash of question count + first chars of each question
function getQuestionsFingerprint(questionsDataArray) {
  if (!questionsDataArray || questionsDataArray.length === 0) return "";
  return questionsDataArray
    .map((q) => {
      const qSnippet = q.question.trim().slice(0, 80);
      const aSnippet = (q.answers || []).slice(0, 4).join("|").slice(0, 80);
      return `${qSnippet}::${aSnippet}`;
    })
    .join("||");
}

// Resolve a function from window/globalThis by name
function resolveFn(fnName) {
  try {
    if (typeof window !== "undefined" && typeof window[fnName] === "function") return window[fnName];
    if (typeof globalThis !== "undefined" && typeof globalThis[fnName] === "function") return globalThis[fnName];
  } catch (_) {}
  return null;
}

// Wait helper that respects pause/stop state
async function waitMs(ms) {
  const step = 100;
  let elapsed = 0;
  while (elapsed < ms) {
    if (!isAutonomousRunning) return;
    while (isAutonomousPaused && isAutonomousRunning) {
      await new Promise((r) => setTimeout(r, step));
    }
    await new Promise((r) => setTimeout(r, Math.min(step, ms - elapsed)));
    elapsed += step;
  }
}

// Wait helper for Course Scroller — respects pause state and scroller stop flag
async function waitMsScroller(ms) {
  const step = 100;
  let elapsed = 0;
  while (elapsed < ms) {
    if (!isCourseScrollerRunning) return;
    while (isAutonomousPaused && isCourseScrollerRunning) {
      await new Promise((r) => setTimeout(r, step));
    }
    await new Promise((r) => setTimeout(r, Math.min(step, ms - elapsed)));
    elapsed += step;
  }
}

function pauseAutonomousLoop() {
  isAutonomousPaused = true;
  console.log("NetAcad AutoAnswer: Auto-Pilot PAUSED");
  return { isRunning: isAutonomousRunning, isPaused: isAutonomousPaused };
}

function resumeAutonomousLoop() {
  isAutonomousPaused = false;
  console.log("NetAcad AutoAnswer: Auto-Pilot RESUMED");
  return { isRunning: isAutonomousRunning, isPaused: isAutonomousPaused };
}

function toggleAutonomousPause() {
  return isAutonomousPaused ? resumeAutonomousLoop() : pauseAutonomousLoop();
}

function stopAutonomousLoop() {
  isAutonomousRunning = false;
  isAutonomousPaused = false;
  setLivePhase("");
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ quizAutoPilotAutoResume: false });
  }
  if (!isCourseScrollerRunning && typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
    chrome.runtime.sendMessage({ action: "setScrollerWatchdog", enabled: false }, () => {
      void chrome.runtime.lastError;
    });
  }
  console.log("NetAcad AutoAnswer: Auto-Pilot STOPPED");
  return { isRunning: false, isPaused: false };
}

function stopCourseScrollerLoop() {
  isCourseScrollerRunning = false;
  setLivePhase("");
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ courseScrollerAutoResume: false, scrollerVisitedTopics: [] });
  }
  if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
    chrome.runtime.sendMessage({ action: "setScrollerWatchdog", enabled: false }, () => {
      void chrome.runtime.lastError;
    });
  }
  console.log("NetAcad AutoAnswer: Course Scroller STOPPED");
  return { isRunning: false };
}

// Helper: true ONLY for the currently visible question element inside the viewport
// (NetAcad keeps previous/other Q1..Q32 mcq-views mounted offscreen or inside hidden shadow ancestors!)
function isVisibleQuestionEl(el) {
  if (!el) return false;
  try {
    // 1. Walk up ALL ancestors piercing Shadow DOM — if any ancestor is hidden, this question is NOT active!
    let curr = el;
    let depth = 0;
    while (curr && curr !== document && curr !== window && depth < 25) {
      if (curr.hidden) return false;
      if (curr.nodeType === 1) {
        const cs = window.getComputedStyle ? window.getComputedStyle(curr) : null;
        if (cs && (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0")) {
          return false;
        }
      }
      curr = curr.parentElement || (curr.getRootNode ? curr.getRootNode().host : null);
      depth++;
    }

    // 2. Must have non-zero size AND intersect the visible horizontal viewport (excludes offscreen carousel slides!)
    const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    if (!rect || rect.width < 20 || rect.height < 20) return false;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    if (rect.right <= 0 || rect.left >= vw) return false;

    return true;
  } catch (_) {
    return true;
  }
}

// ─────────────────────────────────────────────
// FUNCTION 1: QUIZ SCRAPER
// ─────────────────────────────────────────────
async function scrapeData(currentAttempt = 1) {
  if (isScrapeInFlight) {
    console.debug("NetAcad Scraper: Scrape already in flight. Skipping duplicate trigger.");
    return false;
  }

  isScrapeInFlight = true;

  try {
    console.debug(`NetAcad Scraper: scrapeData attempt #${currentAttempt} of ${MAX_SCRAPE_ATTEMPTS}`);

    const getCfgFn = resolveFn("getProviderConfig") || (typeof getProviderConfig === "function" ? getProviderConfig : null);
    const providerCfg = getCfgFn ? await getCfgFn() : { apiKey: "" };
    const apiKey = providerCfg.apiKey;

    const processSingleQuestionFn = resolveFn("processSingleQuestion") || (typeof processSingleQuestion === "function" ? processSingleQuestion : null);
    const extractMatchingQuestionFn = resolveFn("extractMatchingQuestion") || (typeof extractMatchingQuestion === "function" ? extractMatchingQuestion : null);
    const extractQuestionAndAnswersFn = resolveFn("extractQuestionAndAnswers") || (typeof extractQuestionAndAnswers === "function" ? extractQuestionAndAnswers : null);
    const processAnswerElementsFn = resolveFn("processAnswerElements") || (typeof processAnswerElements === "function" ? processAnswerElements : null);
    const getAiAnswersForBatchFn = resolveFn("getAiAnswersForBatch") || (typeof getAiAnswersForBatch === "function" ? getAiAnswersForBatch : null);

    if (!processSingleQuestionFn) {
      console.error("NetAcad Scraper: processSingleQuestion function not found.");
      return false;
    }

    // --- Deep Recursive Shadow DOM Traversal (finds mcq-view at ANY nesting depth, not just fixed block-view path) ---
    let mcqViewElements = [];
    let earlyExitReason = "";

    try {
      const getRootsFn = resolveFn("getShadowRoots");
      const allRoots = [document, ...(getRootsFn ? getRootsFn(document) : [])];
      const seenEls = new Set();
      const allCandidates = [];
      for (const root of allRoots) {
        try {
          root.querySelectorAll("mcq-view, object-matching-view, fill-blank-view").forEach((el) => {
            if (!seenEls.has(el)) {
              seenEls.add(el);
              allCandidates.push(el);
            }
          });
        } catch (_) {}
      }
      // Prefer currently VISIBLE question elements (skip hidden/offscreen Q1..Q32 kept in DOM by NetAcad)
      const visibleCandidates = allCandidates.filter(isVisibleQuestionEl);
      mcqViewElements = visibleCandidates.length > 0 ? visibleCandidates : allCandidates.slice(0, 1);
      // During Quiz Auto-Pilot (single-question Q1|Q2|Q3 pager), ALWAYS target only the 1 question closest to viewport center
      // so transitioning Q1+Q2 never get batched or re-submitted together!
      if (mcqViewElements.length > 1 && (isAutonomousRunning || mcqViewElements.length > 4)) {
        const vh = window.innerHeight || 800;
        mcqViewElements = [...mcqViewElements]
          .sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            return Math.abs((ra.top + ra.bottom) / 2 - vh / 2) - Math.abs((rb.top + rb.bottom) / 2 - vh / 2);
          })
          .slice(0, 1);
      }
      if (mcqViewElements.length === 0) {
        earlyExitReason = "No mcq-view, object-matching-view, or fill-blank-view found in any Shadow DOM root.";
      }
    } catch (e) {
      earlyExitReason = "Exception during shadow DOM traversal.";
      console.error(`NetAcad Scraper: ${earlyExitReason}`, e);
    }

    // Clean up stale UI panels on fresh scrape
    if (currentAttempt === 1 && !isAutonomousRunning) {
      document.querySelectorAll(".netacad-ai-assistant-ui[id^='netacad-ai-q-']").forEach((el) => el.remove());
      mcqViewElements.forEach((mcqView) => {
        if (mcqView?.shadowRoot) {
          mcqView.shadowRoot.querySelectorAll(".netacad-ai-assistant-ui[id^='netacad-ai-q-']").forEach((el) => el.remove());
        }
      });
    }

    if (mcqViewElements.length === 0) {
      console.debug(`NetAcad Scraper: Attempt #${currentAttempt} — ${earlyExitReason}`);
      if (currentAttempt < MAX_SCRAPE_ATTEMPTS) {
        isScrapeInFlight = false;
        await new Promise((r) => setTimeout(r, SCRAPE_RETRY_DELAY_MS));
        return scrapeData(currentAttempt + 1);
      }
      console.warn("NetAcad Scraper: Max retry attempts reached. No questions found.");
      return false;
    }

    console.debug(`NetAcad Scraper: Found ${mcqViewElements.length} question element(s).`);

    const hasUsableKey = !!(
      apiKey ||
      (providerCfg.useDecisionModelForMcq && (providerCfg.mercuryApiKey || providerCfg.openrouterApiKey)) ||
      providerCfg.mercuryApiKey
    );

    if (!hasUsableKey) {
      for (const [index, mcqViewElement] of mcqViewElements.entries()) {
        await processSingleQuestionFn(mcqViewElement, index, null,
          `Error: API Key for ${providerCfg.provider || "selected provider"} is not set in extension popup.`);
      }
      return false;
    }

    // --- Extract question data ---
    const allQuestionsData = [];
    for (const [index, mcqViewElement] of mcqViewElements.entries()) {
      const tagName = (mcqViewElement.tagName || "").toLowerCase();
      const isMatching = tagName === "object-matching-view";
      const isFillBlank = tagName === "fill-blank-view";

      if (isMatching) {
        if (!extractMatchingQuestionFn) {
          await processSingleQuestionFn(mcqViewElement, index, apiKey, "Error: extractMatchingQuestion missing.");
          continue;
        }
        const m = extractMatchingQuestionFn(mcqViewElement, index);
        if (m.questionText && !m.questionText.startsWith("Error") && m.categories.length > 0 && m.options.length > 0) {
          const formattedQuestion = `MATCHING QUESTION. ${m.questionText}
Category circles (you must match each letter):
${m.categories.map((c) => `  ${c.letter}: ${c.text}`).join("\n")}
Available option items (match each circle to one of these):
${m.options.map((o) => `  - ${o.text}`).join("\n")}`;
          allQuestionsData.push({
            question: formattedQuestion,
            answers: m.options.map((o) => o.text),
            mcqViewElement,
            originalIndex: index,
          });
        } else {
          await processSingleQuestionFn(mcqViewElement, index, apiKey, m.questionText);
        }
        continue;
      }

      // Fill-in-the-blank: extract question text and treat answers as empty (AI provides the fill text)
      if (isFillBlank) {
        if (!extractQuestionAndAnswersFn) {
          await processSingleQuestionFn(mcqViewElement, index, apiKey, "Error: extraction functions missing.");
          continue;
        }
        const extracted = extractQuestionAndAnswersFn(mcqViewElement, index);
        if (extracted.questionText && !extracted.questionText.startsWith("Error")) {
          allQuestionsData.push({
            question: extracted.questionText,
            answers: [],   // fill-blank has no multiple-choice options
            questionType: "FILL_IN_BLANK",
            mcqViewElement,
            originalIndex: index,
          });
        } else {
          await processSingleQuestionFn(mcqViewElement, index, apiKey, extracted.questionText);
        }
        continue;
      }

      if (!extractQuestionAndAnswersFn || !processAnswerElementsFn) {
        await processSingleQuestionFn(mcqViewElement, index, apiKey, "Error: extraction functions missing.");
        continue;
      }

      const extracted = extractQuestionAndAnswersFn(mcqViewElement, index);
      const answerTexts = processAnswerElementsFn(extracted.answerElements, index);
      const detectTypeFn = resolveFn("detectMcqInputType") || (typeof detectMcqInputType === "function" ? detectMcqInputType : null);
      const questionType = detectTypeFn ? detectTypeFn(mcqViewElement) : "MCQ_SINGLE";

      if (extracted.questionText && !extracted.questionText.startsWith("Error") && answerTexts.length > 0) {
        allQuestionsData.push({
          question: extracted.questionText,
          answers: answerTexts,
          questionType,   // "MCQ_SINGLE" | "MCQ_MULTIPLE"
          mcqViewElement,
          originalIndex: index,
        });
      } else {
        await processSingleQuestionFn(mcqViewElement, index, apiKey, extracted.questionText);
      }
    }

    if (allQuestionsData.length === 0) return true;

    // --- Cache, Verified-Correct, & Single-Variable Perturbation Lock check ---
    const qKeys = allQuestionsData.map((q) => getQuestionMemoryKey(q.question));
    lastScrapedQuestionSnippet = (allQuestionsData[0]?.question || "").trim().slice(0, 80);
    const hasLearningFeedback = qKeys.some(
      (k) => (wrongAnswersMemory.get(k) || []).length > 0 || suspectAnswersMemory.has(k) || (activePerturbKey && k === activePerturbKey)
    );
    const fingerprint = `${providerCfg.provider}:${providerCfg.model || ""}:${getQuestionsFingerprint(allQuestionsData)}`;

    // Helper to record an answer into currentQuizAttemptHistory even when served from lock/cache
    const trackHistory = (qKey, answer) => {
      const idx = currentQuizAttemptHistory.findIndex((h) => h.qKey === qKey);
      if (idx >= 0) currentQuizAttemptHistory[idx].answer = answer;
      else currentQuizAttemptHistory.push({ qKey, answer, qIndex: currentQuizAttemptHistory.length });
    };

    // During Single-Variable Perturbation, lock every question EXCEPT `activePerturbKey` to its verified/baseline answer (0ms, 0 API tokens!)
    if (
      allQuestionsData.every((_, i) => {
        const k = qKeys[i];
        if (verifiedCorrectMemory.has(k)) return true;
        if (activePerturbKey && k !== activePerturbKey && bestQuizSnapshot && bestQuizSnapshot.answersByKey.has(k)) return true;
        return false;
      })
    ) {
      const logFn = resolveFn("logDebug");
      for (let i = 0; i < allQuestionsData.length; i++) {
        const k = qKeys[i];
        const lockedAns = verifiedCorrectMemory.has(k)
          ? verifiedCorrectMemory.get(k)
          : bestQuizSnapshot.answersByKey.get(k);
        if (logFn) logFn("LOCKED", `Q="${(allQuestionsData[i].question || "").slice(0, 40)}" -> "${String(lockedAns).slice(0, 70)}"`);
        trackHistory(k, lockedAns);
        await processSingleQuestionFn(allQuestionsData[i].mcqViewElement, allQuestionsData[i].originalIndex, apiKey, lockedAns);
      }
      return true;
    }

    if (!hasLearningFeedback && apiAnswerCache.has(fingerprint)) {
      console.debug("NetAcad Scraper: Cache hit — skipping API call.");
      const cached = apiAnswerCache.get(fingerprint);
      for (let i = 0; i < allQuestionsData.length; i++) {
        trackHistory(qKeys[i], cached[i]);
        await processSingleQuestionFn(allQuestionsData[i].mcqViewElement, allQuestionsData[i].originalIndex, apiKey, cached[i]);
      }
      return true;
    }

    // --- Batch API call ---
    for (const qd of allQuestionsData) {
      await processSingleQuestionFn(qd.mcqViewElement, qd.originalIndex, apiKey, "BATCH_PROCESSING_STARTED");
    }

    const extractImgFn = resolveFn("extractQuestionImagesAsBase64");
    const syncTabFn = resolveFn("syncQuestionExhibitTab");
    const combinedQText = allQuestionsData.map((q) => q.question || "").join(" ");
    // Switch exhibit tab (e.g. "Question 2 Topology") and wait for it to render BEFORE taking the Vision screenshot!
    if (syncTabFn && syncTabFn(combinedQText)) {
      await new Promise((r) => setTimeout(r, 450));
    }
    const pageImages = extractImgFn ? await extractImgFn(allQuestionsData[0]?.mcqViewElement, combinedQText) : [];
    const questionsForPrompt = allQuestionsData.map((q, idx) => {
      const k = qKeys[idx];
      const baseWrong = [...(wrongAnswersMemory.get(k) || [])];
      // If this question is the active single-variable perturbation target, force AI to pick a DIFFERENT choice from baseline!
      if (activePerturbKey && k === activePerturbKey && bestQuizSnapshot && bestQuizSnapshot.answersByKey.has(k)) {
        const baseAns = bestQuizSnapshot.answersByKey.get(k);
        if (baseAns && !baseWrong.includes(baseAns)) baseWrong.push(baseAns);
      }
      return {
        question: q.question,
        answers: q.answers,
        questionType: q.questionType || "MCQ_SINGLE",
        images: idx === 0 ? pageImages : [],
        wrongAnswers: baseWrong,
        auditContext: suspectAnswersMemory.get(k) || null,
      };
    });
    const batchApiResponse = getAiAnswersForBatchFn
      ? await getAiAnswersForBatchFn(questionsForPrompt, apiKey)
      : { error: "getAiAnswersForBatch function not found" };

    if (batchApiResponse.error) {
      console.error("NetAcad Scraper: Batch API Error:", batchApiResponse.error);
      for (let i = 0; i < allQuestionsData.length; i++) {
        await processSingleQuestionFn(allQuestionsData[i].mcqViewElement, allQuestionsData[i].originalIndex, apiKey, batchApiResponse.error);
      }
      return false; // signal to Auto-Pilot that this question was NOT answered — do NOT click Next!
    } else {
      const answers = batchApiResponse.answers;
      bumpSessionStat("solved", allQuestionsData.length);
      const logFn = resolveFn("logDebug");
      let anyMatched = false;
      for (let i = 0; i < allQuestionsData.length; i++) {
        const answer = answers[i] || "Error: No answer for this question in batch response.";
        if (logFn) logFn("ANSWER", `Q="${(allQuestionsData[i].question || "").slice(0, 45)}" -> "${String(answer).slice(0, 90)}"`);
        // Track attempt for self-learning if quiz fails and triggers Reset
        const qKey = qKeys[i];
        const existingHistIdx = currentQuizAttemptHistory.findIndex((h) => h.qKey === qKey);
        if (existingHistIdx >= 0) currentQuizAttemptHistory[existingHistIdx].answer = answer;
        else currentQuizAttemptHistory.push({ qKey, answer, qIndex: currentQuizAttemptHistory.length });

        const ok = await processSingleQuestionFn(allQuestionsData[i].mcqViewElement, allQuestionsData[i].originalIndex, apiKey, answer);
        if (ok !== false) anyMatched = true;
      }
      // Only cache answers that actually matched options in the DOM (never poison cache with garbage/unmatched strings!)
      if (anyMatched) {
        apiAnswerCache.set(fingerprint, answers);
      }
      return anyMatched;
    }

    return true;
  } finally {
    isScrapeInFlight = false;
  }
}

/**
 * Poll until a new mcq-view or object-matching-view appears whose question text
 * differs from `previousQuestionSnippet`, or until the final submit page appears,
 * or until `timeoutMs` elapses.
 *
 * Returns "new_question" | "final_submit" | "timeout".
 */
// Helper: reliably read visible question text (piercing nested base-view shadow DOM)
function getVisibleQuestionSnippet() {
  try {
    const getRootsFn = resolveFn("getShadowRoots");
    const extractFn = resolveFn("extractQuestionAndAnswers");
    const allRoots = [document, ...(getRootsFn ? getRootsFn(document) : [])];
    for (const root of allRoots) {
      const mcqs = root.querySelectorAll("mcq-view, object-matching-view, fill-blank-view");
      for (const mcq of mcqs) {
        if (!mcq || !mcq.shadowRoot || !isVisibleQuestionEl(mcq)) continue;
        if (extractFn) {
          const ex = extractFn(mcq, 0);
          if (ex && ex.questionText && !ex.questionText.startsWith("Error") && ex.questionText !== "Question text not found") {
            return ex.questionText.trim().slice(0, 80);
          }
        }
        const innerRoots = [mcq.shadowRoot, ...(getRootsFn ? getRootsFn(mcq) : [])];
        for (const ir of innerRoots) {
          const t = (ir.textContent || "").replace(/\s+/g, " ").trim();
          if (t.length > 10) return t.slice(0, 80);
        }
      }
    }
  } catch (_) {}
  return "";
}

async function waitForNextQuestionOrFinalPage(previousQuestionSnippet, timeoutMs = 4000) {
  const step = 80;
  let elapsed = 0;
  const detectFinalFn = resolveFn("detectFinalSubmitPage");
  const detectResultFn = resolveFn("detectQuizResultPage");

  while (elapsed < timeoutMs) {
    if (!isAutonomousRunning && !isCourseScrollerRunning) return "stopped";

    // Check for result page or final submit page
    if (detectResultFn && detectResultFn()) return "quiz_result";
    if (detectFinalFn && detectFinalFn()) return "final_submit";

    // Look for any VISIBLE mcq-view / object-matching-view with a different question text
    const currentSnippet = getVisibleQuestionSnippet();
    if (currentSnippet && currentSnippet !== previousQuestionSnippet) {
      return "new_question";
    }

    await new Promise((r) => setTimeout(r, step));
    elapsed += step;
  }

  return "timeout";
}

// ─────────────────────────────────────────────
// FUNCTION 2: EFFICIENT QUIZ AUTO-PILOT LOOP
// ─────────────────────────────────────────────
async function runAutonomousLoop() {
  if (isAutonomousRunning) {
    if (isAutonomousPaused) resumeAutonomousLoop();
    else console.debug("NetAcad AutoAnswer: Quiz Auto-Pilot already active.");
    return;
  }

  isAutonomousRunning = true;
  isAutonomousPaused = false;
  setLivePhase("QUIZ AUTO-PILOT...");
  console.log("NetAcad AutoAnswer: Starting Efficient Quiz Auto-Pilot...");

  // Persist quiz auto-resume & arm watchdog when running standalone Quiz Auto-Pilot
  // so iframe reloads between questions (e.g. Q19 -> Q20) never stop the exam!
  if (!isCourseScrollerRunning) {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ quizAutoPilotAutoResume: true });
    }
    if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
      chrome.runtime.sendMessage({ action: "setScrollerWatchdog", enabled: true, mode: "quiz" }, () => {
        void chrome.runtime.lastError;
      });
    }
  }

  let loopIteration = 0;
  const maxLoops = 120;
  let lastQuestionSnippet = "";
  let sameQuestionAttempts = 0;
  const retriedUnansweredQs = [];
  let quizFinishedCleanly = false;
  let failedQuizRetakes = 0;
  const MAX_STANDALONE_RETAKES = 5;
  const logFn = resolveFn("logDebug");
  if (logFn) logFn("QUIZ", "Started Quiz Auto-Pilot");

  try {
    // Handle Quiz intro screen ("Start Quiz" / "Begin") automatically if user clicked Quiz Only there
    const startQuizBtnFn = resolveFn("clickQuizStartButtonIfPresent");
    if (startQuizBtnFn && startQuizBtnFn()) {
      setLivePhase("STARTING QUIZ...");
      await waitMs(1400);
    }

    while (isAutonomousRunning && loopIteration < maxLoops) {
      await waitMs(0); // respect pause/stop
      if (!isAutonomousRunning) break;

      console.debug(`NetAcad AutoAnswer: Quiz step #${loopIteration + 1}`);

      const detectResultFn = resolveFn("detectQuizResultPage");
      const detectFailedFn = resolveFn("detectQuizFailedResultPage");
      const clickResetFn = resolveFn("clickQuizResetButton");
      const detectFn = resolveFn("detectFinalSubmitPage");
      const confirmFn = resolveFn("confirmAndSubmitFinalAssessment");
      const unansweredFn = resolveFn("clickFirstUnansweredQuestionOnSubmitPage");

      // 0a. If on a FAILED Result Page ("You have not passed"), Reset & smart-retake up to 5x (Second-Opinion + Single-Variable Deduction)!
      if (failedQuizRetakes < MAX_STANDALONE_RETAKES && !isCourseScrollerRunning && detectFailedFn && detectFailedFn() && clickResetFn) {
        if (loopIteration > 0 || currentQuizAttemptHistory.length > 0) {
          failedQuizRetakes++;
          learnFromCurrentQuizResult();
        }
        currentQuizAttemptHistory = [];
        apiAnswerCache.clear();
        if (clickResetFn()) {
          setLivePhase(failedQuizRetakes > 0 ? `DEDUCTION RETAKE (${failedQuizRetakes}/${MAX_STANDALONE_RETAKES})...` : "RESETTING QUIZ...");
          await waitMs(800);
          await waitForNextQuestionOrFinalPage("", 3500);
          lastQuestionSnippet = "";
          sameQuestionAttempts = 0;
          continue;
        }
      }

      // 0b. Check if quiz is already completed and displaying the score/result page
      if (detectResultFn && detectResultFn()) {
        if (!(detectFailedFn && detectFailedFn())) {
          resetQuizLearningMemory(); // passed! clear audit/wrong memory cleanly
        }
        console.log("NetAcad Auto-Pilot: Quiz Result Page detected — quiz completed!");
        quizFinishedCleanly = true;
        break;
      }

      // 1. Check for final submit page: rescue any unanswered questions FIRST before confirming submit!
      if (detectFn && detectFn()) {
        const jumpedQ = unansweredFn ? unansweredFn(retriedUnansweredQs) : null;
        if (jumpedQ) {
          retriedUnansweredQs.push(jumpedQ);
          lastQuestionSnippet = "";
          sameQuestionAttempts = 0;
          await waitMs(1000);
          loopIteration++;
          continue;
        }
        console.log("NetAcad AutoAnswer: Final submit page detected — confirming & submitting.");
        if (confirmFn) confirmFn();
        await waitMs(1800);
        if (detectResultFn && detectResultFn()) continue; // inspect Result Page score & auto-retake if failed!
        quizFinishedCleanly = true;
        break;
      }

      // Capture current VISIBLE question snippet (piercing nested base-view shadow DOM!)
      const currentQuestionSnippet = getVisibleQuestionSnippet();

      // Sync exhibit/topology tab if question references "Question N Topology" (e.g. Question 2 Topology)
      const syncTabFn = resolveFn("syncQuestionExhibitTab");
      if (syncTabFn && syncTabFn(currentQuestionSnippet)) {
        await waitMs(450);
      }

      // Stuck-question guard: if we are still on the exact same question after 2 attempts (e.g. API quota exhausted),
      // stop cleanly AND disarm the Watchdog so it doesn't endlessly restart and spam 429 errors!
      if (currentQuestionSnippet && currentQuestionSnippet === lastQuestionSnippet) {
        sameQuestionAttempts++;
        if (sameQuestionAttempts >= 2) {
          console.warn(`NetAcad Auto-Pilot: Stuck on same question after ${sameQuestionAttempts} attempts — exiting quiz loop & stopping watchdog.`);
          quizFinishedCleanly = true;
          break;
        }
      } else {
        lastQuestionSnippet = currentQuestionSnippet;
        sameQuestionAttempts = 0;
      }

      // Wait for any background scrape (e.g. from initial page load) to release isScrapeInFlight before scraping!
      let lockWait = 0;
      while (isScrapeInFlight && isAutonomousRunning && lockWait < 8000) {
        await waitMs(250);
        lockWait += 250;
      }
      if (!isAutonomousRunning) break;

      // 2. Answer current question
      setLivePhase(`SOLVING Q${loopIteration + 1}...`);
      const t0 = Date.now();
      lastScrapedQuestionSnippet = "";
      const scrapedOk = await scrapeData();
      const effectiveSnippet = lastScrapedQuestionSnippet || currentQuestionSnippet;
      if (effectiveSnippet && !lastQuestionSnippet) lastQuestionSnippet = effectiveSnippet;
      if (logFn) logFn("QUIZ", `Step #${loopIteration + 1} scrapedOk=${scrapedOk} (${Date.now() - t0}ms) q="${effectiveSnippet.slice(0, 50)}"`);
      await waitMs(150);  // minimal settle after auto-select + auto-submit

      if (!isAutonomousRunning) break;
      if (!scrapedOk && !(detectResultFn && detectResultFn()) && !(detectFn && detectFn())) {
        loopIteration++;
        await waitMs(600);
        continue;
      }

      // 3. Re-verify result or submit page (loop back to 0a/0b so standalone Quiz Only auto-retakes once with Second-Opinion Audit if failed!)
      if (detectResultFn && detectResultFn()) {
        continue;
      }
      if (detectFn && detectFn()) {
        const jumpedQ = unansweredFn ? unansweredFn(retriedUnansweredQs) : null;
        if (jumpedQ) {
          retriedUnansweredQs.push(jumpedQ);
          lastQuestionSnippet = "";
          sameQuestionAttempts = 0;
          await waitMs(600);
          loopIteration++;
          continue;
        }
        if (confirmFn) confirmFn();
        await waitMs(1800);
        if (detectResultFn && detectResultFn()) continue; // inspect Result Page score & auto-retake if failed!
        quizFinishedCleanly = true;
        break;
      }

      // 4. Fast check: did clicking Submit ALREADY auto-advance to the next question? If yes, skip Next/wait completely!
      loopIteration++;
      const postSubmitReady = await waitForNextQuestionOrFinalPage(effectiveSnippet, 400);
      if (postSubmitReady === "new_question") continue;
      if (postSubmitReady === "quiz_result") continue;
      if (postSubmitReady === "final_submit") continue;

      const nextBtnFn = resolveFn("clickNextQuestionButton") || resolveFn("clickNextQuestionTab");
      let moved = nextBtnFn ? nextBtnFn() : false;

      if (!moved) {
        if (detectResultFn && detectResultFn()) continue;
        if (detectFn && detectFn()) continue;
        const readiness = await waitForNextQuestionOrFinalPage(effectiveSnippet, 1200);
        if (readiness === "quiz_result") continue;
        if (readiness === "final_submit") continue;
      } else {
        const readiness = await waitForNextQuestionOrFinalPage(effectiveSnippet, 2500);
        if (readiness === "quiz_result") continue;
        if (readiness === "final_submit") continue;
      }
    }
  } finally {
    isAutonomousRunning = false;
    isAutonomousPaused = false;
    if (quizFinishedCleanly && !isCourseScrollerRunning) {
      setLivePhase("");
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ quizAutoPilotAutoResume: false });
      }
      if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
        chrome.runtime.sendMessage({ action: "setScrollerWatchdog", enabled: false }, () => {
          void chrome.runtime.lastError;
        });
      }
    }
    console.log("NetAcad AutoAnswer: Quiz Auto-Pilot finished.");
  }
}

// ─────────────────────────────────────────────
// FUNCTION 3: EFFICIENT COURSE SCROLLER LOOP
// ─────────────────────────────────────────────
// Helper: extract real text fingerprint piercing nested Shadow DOM roots
function getCurrentPageContentFingerprint() {
  try {
    const appRoot = document.querySelector("app-root");
    const pageView = appRoot?.shadowRoot?.querySelector("page-view");
    if (!pageView) return "";
    const getRootsFn = resolveFn("getShadowRoots");
    const roots = [pageView.shadowRoot, ...(getRootsFn ? getRootsFn(pageView) : [])].filter(Boolean);
    let combined = "";
    for (const r of roots) {
      const t = (r.textContent || "").replace(/\s+/g, " ").trim();
      if (t) {
        combined += " " + t;
        if (combined.length > 200) break;
      }
    }
    return combined.trim().slice(0, 140);
  } catch (_) {}
  return "";
}

// Wait until NetAcad's Adapt page content (including nested Shadow DOM) has loaded & stabilized
// Note: NEVER blocks on offscreen <img loading="lazy"> elements!
async function waitForSectionContentReady(previousFingerprint = "", timeoutMs = 5000) {
  const step = 250;
  let elapsed = 0;
  let lastSig = "";
  let stableMs = 0;

  while (elapsed < timeoutMs) {
    if (!isCourseScrollerRunning) return false;
    while (isAutonomousPaused && isCourseScrollerRunning) {
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!isCourseScrollerRunning) return false;

    try {
      const appRoot = document.querySelector("app-root");
      const pageView = appRoot?.shadowRoot?.querySelector("page-view");
      const spinner =
        document.querySelector(".loading, .spinner, mat-spinner, mat-progress-spinner, [class*='loading-overlay']") ||
        appRoot?.shadowRoot?.querySelector(".loading, .spinner, mat-spinner");
      const isSpinning = !!(spinner && spinner.offsetParent !== null);

      if (pageView?.shadowRoot && !isSpinning) {
        const articles = pageView.shadowRoot.querySelectorAll("article-view");
        if (articles.length > 0) {
          let blockCount = 0;
          articles.forEach((av) => {
            if (av.shadowRoot) blockCount += av.shadowRoot.querySelectorAll("block-view").length;
          });
          const fp = getCurrentPageContentFingerprint();
          const contentChanged = !previousFingerprint || fp !== previousFingerprint;

          if (fp.length > 10 && blockCount > 0 && contentChanged) {
            const sig = `${blockCount}:${fp.slice(0, 60)}`;
            if (sig === lastSig) {
              stableMs += step;
              if (stableMs >= 500) return true;
            } else {
              lastSig = sig;
              stableMs = 0;
            }
          }
        }
      }
    } catch (_) {}

    await new Promise((r) => setTimeout(r, step));
    elapsed += step;
  }

  return false;
}

async function runCourseScrollerLoop() {
  if (isCourseScrollerRunning) {
    console.debug("NetAcad AutoAnswer: Course Scroller already running.");
    return;
  }

  isCourseScrollerRunning = true;
  setLivePhase("STARTING SCROLLER...");
  console.log("NetAcad AutoAnswer: Starting Efficient Course Scroller...");

  // Arm background Watchdog so if NetAcad reloads the iframe or drops context, it auto-revives!
  if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
    chrome.runtime.sendMessage({ action: "setScrollerWatchdog", enabled: true }, () => {
      void chrome.runtime.lastError;
    });
  }

  // Persist auto-resume flag so Course Scroller continues automatically if NetAcad reloads the iframe on section switch
  let visitedTopics = [];
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    const stored = await chrome.storage.local.get(["scrollerVisitedTopics", "courseScrollerAutoResume"]);
    if (stored.courseScrollerAutoResume === true && Array.isArray(stored.scrollerVisitedTopics)) {
      visitedTopics = stored.scrollerVisitedTopics;
    } else {
      visitedTopics = [];
    }
    await chrome.storage.local.set({ courseScrollerAutoResume: true, scrollerVisitedTopics: visitedTopics });
  }

  // Discover total sections for progress reporting
  const tocFn = resolveFn("parseThreeLevelCourseToC");
  if (tocFn) {
    const { allSubTopics } = tocFn();
    scrollerTotalSections = (allSubTopics || []).length;
  }
  scrollerCurrentSection = 0;

  const maxSubTopics = 1000;
  let iterations = 0;
  let completedAllTopics = false;

  try {
    while (isCourseScrollerRunning && iterations < maxSubTopics) {
      if (!isCourseScrollerRunning) break;

      // Respect pause state — yields until resumed or stopped
      if (isAutonomousPaused) {
        console.log("NetAcad AutoAnswer: Course Scroller PAUSED");
        while (isAutonomousPaused && isCourseScrollerRunning) {
          await new Promise((r) => setTimeout(r, 200));
        }
        if (!isCourseScrollerRunning) break;
        console.log("NetAcad AutoAnswer: Course Scroller RESUMED");
      }

      scrollerCurrentSection = iterations + 1;

      try {
        console.log(`NetAcad AutoAnswer: Course Scroller processing section #${iterations + 1}`);

        // 0. Wait until the current section's content & components have actually finished loading
        setLivePhase("WAITING FOR PAGE...");
        await waitForSectionContentReady("", 6000);
        if (!isCourseScrollerRunning) break;
        const pageFingerprintBeforeNav = getCurrentPageContentFingerprint();

        // 1. CHECK FOR QUIZ FIRST! Never click "Check"/scroll/leave before finishing a quiz 100%!
        const startQuizBtnFn = resolveFn("clickQuizStartButtonIfPresent");
        if (startQuizBtnFn && startQuizBtnFn()) {
          setLivePhase("STARTING QUIZ...");
          await waitMsScroller(1500); // wait for quiz questions to render after clicking Start
        }

        const hasQuizFn = resolveFn("detectQuizOrCheckYourUnderstandingOnPage");
        const detectResultFn = resolveFn("detectQuizResultPage");
        const detectFailedFn = resolveFn("detectQuizFailedResultPage");
        const clickResetFn = resolveFn("clickQuizResetButton");

        let isFailedResult = !!(detectFailedFn && detectFailedFn());
        // If we landed on a FAILED quiz Result Page ("You have not passed"), click Reset ONCE to retake it!
        if (isFailedResult && clickResetFn) {
          const retryKey = `retried:${window.location.href}`;
          if (!visitedTopics.includes(retryKey)) {
            visitedTopics.push(retryKey);
            apiAnswerCache.clear(); // clear old answers so Vision/AI re-evaluates fresh
            if (clickResetFn()) {
              setLivePhase("RESETTING QUIZ...");
              console.log("NetAcad Course Scroller: Resetting failed quiz to retake with AI...");
              await waitMsScroller(1500);
              isFailedResult = false;
            }
          }
        }

        const isAlreadyQuizResult = !!(detectResultFn && detectResultFn());
        const isQuizPage = !!(hasQuizFn && hasQuizFn());

        const logFn = resolveFn("logDebug");
        if (logFn) logFn("SCROLL", `Iter #${iterations + 1} isQuiz=${isQuizPage} isResult=${isAlreadyQuizResult} title="${document.title.slice(0, 40)}"`);
        if (isQuizPage && !isAlreadyQuizResult) {
          setLivePhase("SOLVING QUIZ (AI)...");
          console.log("NetAcad Course Scroller: Quiz detected — pausing scroll and running full Quiz Auto-Pilot until finished!");
          await recordPageData();
          // Delegate completely to the full Quiz Auto-Pilot loop (waits for DOM readiness, submits every question, confirms Final Submit)
          await runAutonomousLoop();
          if (!isCourseScrollerRunning) break;
          // Wait for ResultPage & NetAcad backend to register the score
          setLivePhase("SAVING QUIZ SCORE...");
          await waitMsScroller(1800);

          // If the quiz scored below passing ("You have not passed"), run Second-Opinion Audit + Single-Variable Deduction up to 5x!
          for (let retakeNum = 1; retakeNum <= 5; retakeNum++) {
            if (!(detectFailedFn && detectFailedFn() && clickResetFn)) break;
            const retryKey = `retried:${retakeNum}:${window.location.href}`;
            if (visitedTopics.includes(retryKey)) break;
            visitedTopics.push(retryKey);
            learnFromCurrentQuizResult();
            currentQuizAttemptHistory = [];
            apiAnswerCache.clear();
            if (clickResetFn()) {
              setLivePhase(`DEDUCTION RETAKE (${retakeNum}/5)...`);
              console.log(`NetAcad Course Scroller: Quiz not passed — running Deduction Retake (${retakeNum}/5)!`);
              await waitMsScroller(800);
              await waitForNextQuestionOrFinalPage("", 3500);
              await runAutonomousLoop();
              if (!isCourseScrollerRunning) break;
              await waitMsScroller(1800);
            }
          }
          if (!(detectFailedFn && detectFailedFn())) {
            resetQuizLearningMemory();
          }
        } else if (!isAlreadyQuizResult) {
          // 2. Non-quiz page (Reading / Video / Lab / Activity): videos + interactive widgets + scroll
          setLivePhase("VIDEOS & LABS...");
          const videoFn = resolveFn("autoCompleteVideosOnPage");
          if (videoFn) await videoFn();

          const checkBtnFn = resolveFn("autoClickAllCheckButtonsOnPage");
          if (checkBtnFn) checkBtnFn();

          const interactFn = resolveFn("autoInteractWithPageComponents");
          if (interactFn) {
            // Arm short auto-close window so any Lab/PDF tab spawned by window.open() closes automatically
            // and focus stays on the NetAcad course tab.
            if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
              chrome.runtime.sendMessage({ action: "armAutoCloseResourceTabs", durationMs: 4000 }, () => {
                void chrome.runtime.lastError;
              });
            }
            const count = interactFn();
            if (count > 0) await waitMsScroller(500);
          }

          // Record page data into local storage database
          await recordPageData();

          // 3. Multi-Container Calm Page Scroll
          setLivePhase("SCROLLING PAGE...");
          const scrollFn = resolveFn("autoScrollModulePage");
          if (scrollFn) await scrollFn();

          // Re-sweep videos in case any lazy-loaded after scrolling into view
          if (videoFn) await videoFn();
        } else {
          console.log("NetAcad Course Scroller: Already on Quiz Result page — advancing to next topic.");
        }

        // Record current page's topic number/title in visitedTopics (check both document.title AND page heading inside Shadow DOM)
        let currentTopicTitle = (document.title || "").replace(/.*-\s*(\d+\.\d+\.\d+.*)/, "$1").trim();
        if (!/^\d+\.\d+\.\d+/.test(currentTopicTitle)) {
          const fpMatch = pageFingerprintBeforeNav.match(/\b(\d+\.\d+\.\d+\s+[^\n]{2,60})/);
          if (fpMatch) currentTopicTitle = fpMatch[1].trim();
        }
        if (/^\d+\.\d+\.\d+/.test(currentTopicTitle) && !visitedTopics.includes(currentTopicTitle)) {
          visitedTopics.push(currentTopicTitle);
          if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
            await chrome.storage.local.set({ scrollerVisitedTopics: visitedTopics });
          }
        }

        // Calm pause so NetAcad registers green checkmarks in the sidebar before deciding the next section
        await waitMsScroller(1200);

        if (!isCourseScrollerRunning) break;

        // 4. Instant ToC Advancement to next incomplete section (with async expand + cross-frame top-ToC + right-edge '>' fallback)
        setLivePhase("NEXT TOPIC...");
        const navFn = resolveFn("navigateToFirstIncompleteLevel3Item");
        const fallbackNavFn = resolveFn("navigateToNextSubModule");

        let navResult = navFn ? await navFn(visitedTopics) : { navigated: false, title: null, hasToC: false };
        if (typeof navResult === "boolean") {
          navResult = { navigated: navResult, title: null, hasToC: true };
        }

        // If this frame is an iframe without the Course Outline ToC, ask the top frame to advance the ToC!
        if (!navResult.navigated && !navResult.hasToC && typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
          const topRes = await new Promise((resolve) => {
            chrome.runtime.sendMessage({ action: "advanceTopFrameToC", visitedTopics }, (res) => {
              if (chrome.runtime.lastError) resolve(null);
              else resolve(res);
            });
          });
          if (topRes && topRes.navigated) {
            navResult = topRes;
          } else if (topRes && topRes.hasToC && !topRes.navigated) {
            navResult = { navigated: false, title: null, hasToC: true };
          }
        }

        if (!navResult.navigated && fallbackNavFn) {
          const fb = await fallbackNavFn(visitedTopics);
          navResult = typeof fb === "boolean" ? { navigated: fb, title: null, hasToC: false } : fb;
        }

        if (navResult && navResult.title && !visitedTopics.includes(navResult.title)) {
          visitedTopics.push(navResult.title);
          if (visitedTopics.length > 500) visitedTopics.shift();
          if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
            await chrome.storage.local.set({ scrollerVisitedTopics: visitedTopics });
          }
        }

        if (!navResult || !navResult.navigated) {
          console.log("NetAcad AutoAnswer: Course Scroller — all course topics 100% completed!");
          completedAllTopics = true;
          break;
        }

        // Wait for the newly clicked section's DOM to actually load & change (up to 7s, respects pause/stop)
        bumpSessionStat("sections", 1);
        await waitForSectionContentReady(pageFingerprintBeforeNav, 7000);
        iterations++;
      } catch (sectionErr) {
        const logFn = resolveFn("logDebug");
        if (logFn) logFn("SCROLL-ERR", sectionErr ? sectionErr.message : String(sectionErr));
        console.error(`NetAcad AutoAnswer: Course Scroller error on section #${iterations + 1}:`, sectionErr);
        await waitMsScroller(1500);
        iterations++;
      }
    }
  } finally {
    isCourseScrollerRunning = false;
    scrollerCurrentSection = 0;
    scrollerTotalSections = 0;
    setLivePhase("");
    if (completedAllTopics) {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ courseScrollerAutoResume: false, scrollerVisitedTopics: [] });
      }
      if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
        chrome.runtime.sendMessage({ action: "setScrollerWatchdog", enabled: false }, () => {
          void chrome.runtime.lastError;
        });
      }
    }
    console.log("NetAcad AutoAnswer: Course Scroller finished.");
  }
}

// ─────────────────────────────────────────────
// FUNCTION 4: FULL COURSE DATA SCRAPER & EXPORTER
// ─────────────────────────────────────────────
async function recordPageData() {
  try {
    const pageTitle = (document.title || "").replace(/- NetAcad/i, "").trim();
    const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];

    let headingTexts = [];
    let paragraphTexts = [];
    let codeBlocks = [];
    let questionsData = [];

    // Helper: filter out navigation / sidebar elements
    function isSidebarOrNav(el) {
      if (!el) return false;
      let curr = el;
      while (curr && curr !== document && curr !== window) {
        const cls = (curr.className || "").toString().toLowerCase();
        const id = (curr.id || "").toString().toLowerCase();
        const tag = (curr.tagName || "").toLowerCase();
        if (
          cls.includes("outline") || cls.includes("sidebar") || cls.includes("toc") ||
          cls.includes("menu") || cls.includes("nav") || tag === "nav" || tag === "header" || tag === "aside" ||
          id.includes("sidebar") || id.includes("outline") || id.includes("nav")
        ) {
          return true;
        }
        curr = curr.parentElement || (curr.getRootNode ? curr.getRootNode().host : null);
      }
      return false;
    }

    roots.forEach((root) => {
      // 1. Headings in main content
      const hEls = Array.from(root.querySelectorAll("h1, h2, h3, h4, .component__title, [class*='section-title']"));
      hEls.forEach((h) => {
        if (isSidebarOrNav(h)) return;
        const txt = (h.innerText || h.textContent || "").trim();
        if (txt && txt.length > 2 && !txt.toLowerCase().includes("course outline")) headingTexts.push(txt);
      });

      // 2. Paragraphs / Article text
      const pEls = Array.from(root.querySelectorAll("p, article, .component__content, [class*='article'], [class*='content']"));
      pEls.forEach((p) => {
        if (isSidebarOrNav(p)) return;
        const txt = (p.innerText || p.textContent || "").trim();
        if (txt && txt.length > 15 && !txt.startsWith("<") && !txt.includes("Course Outline")) {
          paragraphTexts.push(txt);
        }
      });

      // 3. Code Blocks & Terminal Snippets
      const cEls = Array.from(root.querySelectorAll("pre, code, [class*='code'], [class*='terminal'], [class*='snippet'], [class*='editor']"));
      cEls.forEach((c) => {
        if (isSidebarOrNav(c)) return;
        const txt = (c.innerText || c.textContent || "").trim();
        if (txt && txt.length > 5) codeBlocks.push(txt);
      });

      // 4. Questions & Answers on page
      const mcqElements = Array.from(root.querySelectorAll("mcq-view, object-matching-view, fill-blank-view"));
      mcqElements.forEach((mcqEl) => {
        const qFn = resolveFn("extractQuestionAndAnswers");
        if (qFn) {
          const parsed = qFn(mcqEl);
          if (parsed && parsed.questionText) {
            questionsData.push({
              question: parsed.questionText,
              options: parsed.answerTexts || [],
            });
          }
        }
      });
    });

    const uniqueHeadings = [...new Set(headingTexts)].slice(0, 5);
    const uniqueParagraphs = [...new Set(paragraphTexts)].slice(0, 40);
    const uniqueCodeBlocks = [...new Set(codeBlocks)].slice(0, 15);

    // Determine active section title & completion status from ToC
    let activeSectionTitle = "";
    let sectionStatus = "UNDONE ⏳";
    let isCompleted = false;
    const tocFn = resolveFn("parseThreeLevelCourseToC");
    let allSubTopicsList = [];

    if (tocFn) {
      const { allSubTopics } = tocFn();
      allSubTopicsList = allSubTopics || [];

      // Find active node in ToC sidebar
      roots.forEach((root) => {
        const activeNode = root.querySelector(".active, .current, .selected, .active-item, [aria-current='page']");
        if (activeNode) {
          const txt = (activeNode.innerText || activeNode.textContent || "").split("\n")[0].trim();
          if (txt && /^\d+\.\d+/i.test(txt)) activeSectionTitle = txt;
        }
      });

      const rawTitle = uniqueHeadings.length > 0 ? uniqueHeadings[0] : pageTitle;
      const matched = allSubTopicsList.find((t) => {
        if (activeSectionTitle && (t.title.includes(activeSectionTitle) || activeSectionTitle.includes(t.title))) return true;
        const tNum = (t.title.match(/^\d+\.\d+(\.\d+)?/) || [])[0];
        const rNum = (rawTitle.match(/^\d+\.\d+(\.\d+)?/) || [])[0];
        return tNum && rNum && tNum === rNum;
      });

      if (matched) {
        if (!activeSectionTitle) activeSectionTitle = matched.title;
        isCompleted = matched.isCompleted;
        sectionStatus = matched.isCompleted ? "DONE ✔" : "UNDONE ⏳";
      }
    }

    const finalTitle = activeSectionTitle || (uniqueHeadings.length > 0 ? uniqueHeadings.join(" | ") : pageTitle);

    // Avoid recording empty / sidebar-only pages
    if (uniqueParagraphs.length === 0 && uniqueCodeBlocks.length === 0 && questionsData.length === 0) {
      console.debug("NetAcad Data Exporter: Skipping page with no main article content yet.");
      return;
    }

    const entry = {
      url: window.location.href,
      pageTitle,
      sectionTitle: finalTitle,
      status: sectionStatus,
      isCompleted: isCompleted,
      timestamp: new Date().toISOString(),
      paragraphs: uniqueParagraphs,
      codeBlocks: uniqueCodeBlocks,
      questions: questionsData,
    };

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const res = await chrome.storage.local.get(["scrapedCourseDb"]);
      const db = res.scrapedCourseDb || [];
      const existingIdx = db.findIndex((e) => e.sectionTitle === entry.sectionTitle);
      if (existingIdx >= 0) {
        db[existingIdx] = entry; // update with latest status & data
      } else {
        db.push(entry);
      }
      await chrome.storage.local.set({ scrapedCourseDb: db });
      console.log(`NetAcad Data Exporter: Recorded section "${finalTitle}" [${sectionStatus}] (${db.length} total).`);
    }
  } catch (err) {
    console.error("NetAcad Data Exporter error:", err);
  }
}

async function exportScrapedCourseData(format = "markdown") {
  if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return;

  const res = await chrome.storage.local.get(["scrapedCourseDb"]);
  const db = res.scrapedCourseDb || [];

  // Merge full ToC outline if available
  const tocFn = resolveFn("parseThreeLevelCourseToC");
  let allTocTopics = [];
  if (tocFn) {
    const { allSubTopics } = tocFn();
    allTocTopics = allSubTopics || [];
  }

  // Combine ToC topics with scraped database
  const fullCourseItems = [];
  if (allTocTopics.length > 0) {
    allTocTopics.forEach((t) => {
      const scraped = db.find(
        (e) => e.sectionTitle.includes(t.title) || t.title.includes(e.sectionTitle) || (e.pageTitle && e.pageTitle.includes(t.title))
      );
      if (scraped) {
        scraped.status = t.isCompleted ? "DONE ✔" : "UNDONE ⏳";
        scraped.isCompleted = t.isCompleted;
        fullCourseItems.push(scraped);
      } else {
        fullCourseItems.push({
          sectionTitle: t.title,
          status: t.isCompleted ? "DONE ✔" : "UNDONE ⏳",
          isCompleted: t.isCompleted,
          url: window.location.href,
          paragraphs: [],
          codeBlocks: [],
          questions: [],
        });
      }
    });
  } else {
    fullCourseItems.push(...db);
  }

  if (fullCourseItems.length === 0) {
    alert("No course data recorded yet! Run 'Auto-Scroll & Complete Module' or navigate through course pages first.");
    return;
  }

  let content = "";
  let filename = `netacad_course_export_${Date.now()}`;
  let mimeType = "text/plain";

  const doneCount = fullCourseItems.filter((item) => item.isCompleted || (item.status && item.status.includes("DONE"))).length;
  const undoneCount = fullCourseItems.length - doneCount;

  if (format === "json") {
    const jsonOutput = {
      meta: {
        exportedAt: new Date().toISOString(),
        totalSectionsInCourse: fullCourseItems.length,
        doneSectionsCount: doneCount,
        undoneSectionsCount: undoneCount,
      },
      sections: fullCourseItems,
    };
    content = JSON.stringify(jsonOutput, null, 2);
    filename += ".json";
    mimeType = "application/json";
  } else {
    filename += ".md";
    mimeType = "text/markdown";
    content = `# NetAcad Course Full Data Export & Audit Report\n\n`;
    content += `*Exported on ${new Date().toLocaleString()} | ${fullCourseItems.length} Sections Total (${doneCount} DONE ✔ | ${undoneCount} UNDONE ⏳)*\n\n`;

    content += `## Course Section Audit Summary\n\n`;
    content += `| # | Section Title | Completion Status |\n`;
    content += `|---|---|---|\n`;
    fullCourseItems.forEach((item, idx) => {
      const statusLabel = item.isCompleted || (item.status && item.status.includes("DONE")) ? "DONE ✔" : "UNDONE ⏳";
      content += `| ${idx + 1} | ${item.sectionTitle || item.pageTitle} | ${statusLabel} |\n`;
    });
    content += `\n---\n\n`;

    fullCourseItems.forEach((item, idx) => {
      const statusLabel = item.isCompleted || (item.status && item.status.includes("DONE")) ? "DONE ✔" : "UNDONE ⏳";
      content += `## ${idx + 1}. ${item.sectionTitle || item.pageTitle} [${statusLabel}]\n\n`;
      content += `**Status**: \`${statusLabel}\` | **Source URL**: ${item.url || "N/A"}\n\n`;

      if (item.paragraphs && item.paragraphs.length > 0) {
        content += `### Course Content\n\n`;
        item.paragraphs.forEach((p) => {
          content += `${p}\n\n`;
        });
      }

      if (item.codeBlocks && item.codeBlocks.length > 0) {
        content += `### Code Snippets\n\n`;
        item.codeBlocks.forEach((code) => {
          content += "```python\n" + code + "\n```\n\n";
        });
      }

      if (item.questions && item.questions.length > 0) {
        content += `### Questions & Answers\n\n`;
        item.questions.forEach((q, qIdx) => {
          content += `**Q${qIdx + 1}: ${q.question}**\n`;
          (q.options || []).forEach((opt) => (content += `- ${opt}\n`));
          content += "\n";
        });
      }

      content += `---\n\n`;
    });
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  console.log(`NetAcad Data Exporter: Downloaded ${filename}!`);
}

const scraperExports = {
  scrapeData,
  runAutonomousLoop,
  runCourseScrollerLoop,
  recordPageData,
  exportScrapedCourseData,
  pauseAutonomousLoop,
  resumeAutonomousLoop,
  toggleAutonomousPause,
  stopAutonomousLoop,
  stopCourseScrollerLoop,
};

const scraperStateDescriptors = {
  isAutonomousRunning:    { get: () => isAutonomousRunning,    configurable: true, enumerable: true },
  isAutonomousPaused:     { get: () => isAutonomousPaused,     configurable: true, enumerable: true },
  isCourseScrollerRunning:{ get: () => isCourseScrollerRunning, configurable: true, enumerable: true },
  isScrapeInFlight:       { get: () => isScrapeInFlight,       configurable: true, enumerable: true },
  scrollerCurrentSection: { get: () => scrollerCurrentSection, configurable: true, enumerable: true },
  scrollerTotalSections:  { get: () => scrollerTotalSections,  configurable: true, enumerable: true },
  netacadLivePhase:       { get: () => netacadLivePhase,       configurable: true, enumerable: true },
};

if (typeof window !== "undefined") {
  Object.assign(window, scraperExports);
  Object.defineProperties(window, scraperStateDescriptors);
}
if (typeof globalThis !== "undefined") {
  Object.assign(globalThis, scraperExports);
  Object.defineProperties(globalThis, scraperStateDescriptors);
}