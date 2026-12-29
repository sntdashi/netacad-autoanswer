// Multi-Provider AI Engine for NetAcad Copilot v3.0

// Rolling debug ring-buffer stored in chrome.storage.local (last 80 events) for 1-click Copy Debug Log
// Serialized via promise chain so back-to-back calls in tight loops never overwrite each other!
let logWriteChain = Promise.resolve();
function logDebug(tag, message) {
  try {
    const ts = new Date().toTimeString().slice(0, 8);
    const frameTag = typeof window !== "undefined" && window.top === window ? "TOP" : "IFRAME";
    const line = `[${ts}][${frameTag}][${tag}] ${String(message).slice(0, 260)}`;
    console.debug("NetAcad Copilot:", line);
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      logWriteChain = logWriteChain.then(
        () =>
          new Promise((resolve) => {
            chrome.storage.local.get(["copilotDebugLogs"], (res) => {
              if (chrome.runtime && chrome.runtime.lastError) return resolve();
              const logs = Array.isArray(res && res.copilotDebugLogs) ? res.copilotDebugLogs : [];
              logs.push(line);
              if (logs.length > 80) logs.splice(0, logs.length - 80);
              chrome.storage.local.set({ copilotDebugLogs: logs }, () => resolve());
            });
          })
      );
    }
  } catch (_) {}
}

const DEPRECATED_MODEL_MAP = {
  "gemini-2.5-flash": "gemini-3.5-flash-lite",
  "gemini-2.0-flash": "gemini-3.5-flash-lite",
  "llama-3.1-8b-instant": "openai/gpt-oss-120b",
  "allam-2-7b": "openai/gpt-oss-120b",
  "canopylabs/orpheus-v1-english": "openai/gpt-oss-120b",
  "canopylabs/orpheus-arabic-saudi": "openai/gpt-oss-120b",
};

function sanitizeModelName(model, fallback) {
  if (!model || typeof model !== "string") return fallback;
  const trimmed = model.trim();
  if (DEPRECATED_MODEL_MAP[trimmed]) return DEPRECATED_MODEL_MAP[trimmed];
  if (/(allam|orpheus|whisper|tts|guard)/i.test(trimmed)) return fallback;
  return trimmed || fallback;
}

// Route fetch calls through background service worker with a hard 25s timeout so a stalled request NEVER hangs forever
async function extensionFetch(url, options = {}) {
  const TIMEOUT_MS = 12000;
  if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
    try {
      const proxyRes = await new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error("504 proxyFetch timed out after 25s"));
          }
        }, TIMEOUT_MS);

        chrome.runtime.sendMessage(
          {
            action: "proxyFetch",
            url,
            method: options.method || "POST",
            headers: options.headers || {},
            body: options.body,
          },
          (res) => {
            clearTimeout(timer);
            if (settled) return;
            settled = true;
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              resolve(res);
            }
          }
        );
      });
      if (proxyRes && typeof proxyRes.ok === "boolean") {
        if (proxyRes.error && (proxyRes.status === 0 || proxyRes.status === 504)) {
          throw new Error(`${proxyRes.status} ${proxyRes.error}`);
        }
        return {
          ok: proxyRes.ok,
          status: proxyRes.status,
          text: async () => proxyRes.text || "",
          json: async () => JSON.parse(proxyRes.text || "{}"),
        };
      }
    } catch (proxyErr) {
      if (proxyErr && /504|timed out/i.test(proxyErr.message || "")) {
        throw proxyErr; // propagate timeout so queryAiProvider retries/falls back immediately
      }
      console.debug("NetAcad API Engine: proxyFetch unavailable, falling back to direct fetch:", proxyErr.message);
    }
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const directTimer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
  try {
    return await fetch(url, controller ? { ...options, signal: controller.signal } : options);
  } finally {
    if (directTimer) clearTimeout(directTimer);
  }
}

function getProviderConfig() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(
      [
        "aiProvider",
        "geminiApiKey", "geminiModel",
        "groqApiKey", "groqModel",
        "openaiApiKey", "openaiModel",
        "anthropicApiKey", "anthropicModel",
        "openrouterApiKey", "openrouterModel",
        "mercuryApiKey",
        "useDecisionModelForMcq",
      ],
      (res) => {
        const provider = res.aiProvider || "gemini";
        const keyField = `${provider}ApiKey`;
        const modelField = `${provider}Model`;

        const defaults = {
          gemini: "gemini-3.5-flash-lite",
          groq: "openai/gpt-oss-120b",
          openai: "gpt-4o-mini",
          anthropic: "claude-3-5-haiku-latest",
          openrouter: "google/gemini-2.5-flash",
        };

        const rawModel = res[modelField] || defaults[provider] || "";
        const sanitizedModel = sanitizeModelName(rawModel, defaults[provider] || "");
        const sanitizedGeminiModel = sanitizeModelName(res.geminiModel, defaults.gemini);
        const sanitizedGroqModel = sanitizeModelName(res.groqModel, defaults.groq);

        resolve({
          provider,
          apiKey: res[keyField] || "",
          model: sanitizedModel,
          geminiApiKey: res.geminiApiKey || "",
          geminiModel: sanitizedGeminiModel,
          groqApiKey: res.groqApiKey || "",
          groqModel: sanitizedGroqModel,
          openaiApiKey: res.openaiApiKey || "",
          openaiModel: res.openaiModel || defaults.openai,
          anthropicApiKey: res.anthropicApiKey || "",
          anthropicModel: res.anthropicModel || defaults.anthropic,
          openrouterApiKey: res.openrouterApiKey || (provider === "openrouter" ? res[keyField] : ""),
          openrouterModel: sanitizeModelName(res.openrouterModel, defaults.openrouter),
          mercuryApiKey: res.mercuryApiKey || "",
          useDecisionModelForMcq: res.useDecisionModelForMcq === true,
        });
      }
    );
  });
}

/**
 * Infer the course subject from the browser page title.
 * Returns a short string used in the system prompt to orient the AI.
 */
function inferCourseSubject() {
  try {
    if (typeof document === "undefined") return "Cisco networking";
    const title = (document.title || "").toLowerCase();
    if (title.includes("python") || title.includes("pcap") || title.includes("pcep")) return "Python programming";
    if (title.includes("cyber") || title.includes("security") || title.includes("ensa")) return "Cisco cybersecurity / ENSA";
    if (title.includes("devnet") || title.includes("devasc")) return "Cisco DevNet / network automation";
    if (title.includes("linux") || title.includes("ndg")) return "Linux / NDG";
    if (title.includes("itn") || title.includes("ccna")) return "Cisco CCNA networking";
    if (title.includes("srwe") || title.includes("ensa")) return "Cisco networking and security";
  } catch (_) {}
  return "Cisco networking";
}

function extractRequiredChoiceCount(questionText) {
  const txt = (questionText || "").toLowerCase();
  if (/choose\s+two|select\s+two|which\s+two|pilih\s+dua|\(2\)/.test(txt)) return 2;
  if (/choose\s+three|select\s+three|which\s+three|pilih\s+tiga|\(3\)/.test(txt)) return 3;
  if (/choose\s+four|select\s+four|which\s+four|pilih\s+empat|\(4\)/.test(txt)) return 4;
  return null;
}

function buildSinglePrompt(question, answers, questionType = null, hasImages = false, wrongAnswers = [], auditContext = null) {
  const isMatching = question.toLowerCase().includes("matching question") || question.toLowerCase().includes("order");
  const reqCount = extractRequiredChoiceCount(question);
  const inferredType = isMatching ? "OBJECT_MATCHING" : (reqCount ? "MCQ_MULTIPLE" : (questionType || "MCQ_SINGLE"));
  const subject = inferCourseSubject();
  const countRule = reqCount ? `\nIMPORTANT: This question requires EXACTLY ${reqCount} correct option(s) separated by ' /// '.\n` : "";
  const wrongRule = Array.isArray(wrongAnswers) && wrongAnswers.length > 0
    ? `\nPROVEN WRONG ANSWER(S) (DO NOT REPEAT THESE!):\n${wrongAnswers.map((w) => `- "${w}" -> DEFINITELY INCORRECT!`).join("\n")}\nYou MUST choose a DIFFERENT answer or combination from the Options list.\n`
    : "";
  const auditRule = auditContext && auditContext.prevAnswer
    ? `\nSECOND-OPINION AUDIT: A prior attempt on this quiz scored ${auditContext.quizScore}% (meaning some questions were CORRECT and at least one was WRONG). Earlier answer for this question: "${auditContext.prevAnswer}".\nCarefully verify from official Cisco CCNA specs: KEEP "${auditContext.prevAnswer}" if it is 100% technically correct; FIX it ONLY if there is an actual technical mistake or wrong/missing option!\n`
    : "";
  const visionNote = hasImages
    ? `\nVISUAL EXHIBIT ATTACHED: Carefully inspect the attached screenshot/topology diagram(s) — read all device names, VLANs, ports, IP addresses, MAC tables, and connections BEFORE answering.\n`
    : "";
  return `You are a certified Cisco CCNA / Networking Academy expert in ${subject}. Verify every technical detail from official Cisco CCNA curriculum before picking an answer (e.g., RSTP has 3 states: Discarding, Learning, Forwarding — Discarding merges Disabled+Blocking+Listening, NOT Learning; DHCPv4 DORA & T1=50%/T2=87.5%; SLAAC/DHCPv6 M&O flags; EtherChannel LACP/PAgP; HSRP default priority=100; PortFast/BPDU Guard).${visionNote}${countRule}${wrongRule}${auditRule}
Question:
${question}

Options / Available items:
${answers.map((a, i) => `${i + 1}. ${a}`).join("\n")}

INSTRUCTIONS:
1. Write a concise technical verification in "reason" (max 30 words), checking each option carefully.
2. Confirm question type in "type" (hint: "${inferredType}"; valid: "MCQ_SINGLE", "MCQ_MULTIPLE", "OBJECT_MATCHING", "FILL_IN_BLANK").
3. Put the exact final answer in "answer" using EXACT text copied verbatim from the Options list:
   - MCQ_SINGLE: exact option text of the single best answer.
   - MCQ_MULTIPLE: ALL ${reqCount ? reqCount + " " : ""}correct options separated by ' /// '.
   - OBJECT_MATCHING: 'A: <exact text> /// B: <exact text>'.
   - FILL_IN_BLANK: exact text to type.

Output ONLY valid JSON:
{"reason":"max 30 words","type":"${inferredType}","answer":"exact answer string"}`;
}

function buildBatchPrompt(questionsWithAnswers, hasImages = false) {
  const formattedQuestions = questionsWithAnswers
    .map((q, idx) => {
      const isMatching = q.question.toLowerCase().includes("matching question") || q.question.toLowerCase().includes("order");
      const reqCount = extractRequiredChoiceCount(q.question);
      const typeHint = isMatching ? "OBJECT_MATCHING" : (reqCount ? "MCQ_MULTIPLE" : (q.questionType || "MCQ_SINGLE"));
      const countHint = reqCount ? ` [SELECT EXACTLY ${reqCount} OPTIONS]` : "";
      const wrongHint = Array.isArray(q.wrongAnswers) && q.wrongAnswers.length > 0
        ? `\nPROVEN INCORRECT (DO NOT REPEAT! Pick a DIFFERENT answer/combination):\n${q.wrongAnswers.map((w) => `  X "${w}"`).join("\n")}`
        : "";
      const auditHint = q.auditContext && q.auditContext.prevAnswer
        ? `\nSECOND-OPINION AUDIT (previous quiz score was ${q.auditContext.quizScore}% — some answers were right, at least one was wrong). Earlier answer: "${q.auditContext.prevAnswer}". Re-verify carefully from official Cisco CCNA specs: KEEP it if 100% accurate; FIX it ONLY if technically wrong!`
        : "";
      return `[QUESTION ${idx + 1}] (DOM-DETECTED TYPE: ${typeHint}${countHint})
${q.question}
Options / Items:
${q.answers.map((a, i) => `${i + 1}. ${a}`).join("\n")}${wrongHint}${auditHint}`;
    })
    .join("\n\n");

  const subject = inferCourseSubject();
  const visionNote = hasImages
    ? `\nVISUAL EXHIBIT ATTACHED: Carefully inspect the attached screenshot/topology diagram(s) BEFORE answering.\n`
    : "";
  return `You are a certified Cisco CCNA / Networking Academy expert in ${subject}. Verify every technical detail from official Cisco CCNA curriculum before answering (RSTP states = Discarding, Learning, Forwarding, where Discarding merges Disabled+Blocking+Listening, NOT Learning; DHCPv4 DORA & T1=50%/T2=87.5%; DHCPv6/SLAAC M&O flags; EtherChannel LACP/PAgP; HSRP default priority=100; PortFast/BPDU Guard; subnetting; CLI syntax).${visionNote}
${formattedQuestions}

CRITICAL INSTRUCTIONS:
- Write a careful technical verification in "reason" (max 30 words) BEFORE "answer" — verify every option against official Cisco CCNA facts.
- Honor "DOM-DETECTED TYPE", "[SELECT EXACTLY N OPTIONS]", never repeat PROVEN INCORRECT answers, and during SECOND-OPINION AUDIT keep accurate answers while fixing any mistake.
- Copy option text VERBATIM from the Options list (do not paraphrase).
- MCQ_SINGLE: exact option text. MCQ_MULTIPLE: ALL correct options separated by ' /// '. OBJECT_MATCHING: 'A: <exact text> /// B: <exact text>'.
- Return ONLY valid JSON with ${questionsWithAnswers.length} item(s) in order:
{"results":[{"reason":"max 30 words","type":"MCQ_SINGLE","answer":"exact option text"}]}`;
}

// Robust JSON Extractor & Sanitizer
function safeParseJsonResponse(rawText) {
  if (!rawText || typeof rawText !== "string") {
    throw new Error("Empty response received from AI provider.");
  }

  let clean = rawText.trim();
  // Strip <think>...</think> blocks produced by reasoning models (e.g. DeepSeek-R1, Nemotron, Qwen)
  clean = clean.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (clean.includes("```")) {
    clean = clean.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
  }

  const firstBrace = clean.indexOf("{");
  const lastBrace = clean.lastIndexOf("}");
  const firstBracket = clean.indexOf("[");
  const lastBracket = clean.lastIndexOf("]");

  let jsonStr = clean;
  if (firstBrace !== -1 && lastBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    jsonStr = clean.slice(firstBrace, lastBrace + 1);
  } else if (firstBracket !== -1 && lastBracket !== -1) {
    jsonStr = clean.slice(firstBracket, lastBracket + 1);
  }

  try {
    return JSON.parse(jsonStr);
  } catch (err) {
    console.error("NetAcad API Engine: Failed to parse JSON response:", rawText);
    throw new Error(`Invalid JSON output from AI provider: ${err.message}`);
  }
}

// --- Provider Implementations with Structured Output (JSON mode) ---

async function callGeminiApi(prompt, apiKey, modelName, useJsonMode = false, images = []) {
  const model = sanitizeModelName(modelName, "gemini-3.5-flash-lite");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const parts = [{ text: prompt }];
  if (Array.isArray(images) && images.length > 0) {
    images.slice(0, 3).forEach((img) => {
      if (img && img.data && img.mimeType) {
        parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
      }
    });
  }

  // Disable hidden thinking tokens on flash models for instant (~0.8s) responses; auto-retry without it if 400
  const isFlashModel = /flash/i.test(model);
  const buildPayload = (disableThinking) => ({
    contents: [{ parts }],
    generationConfig: {
      temperature: 0.0,
      ...(useJsonMode ? { responseMimeType: "application/json" } : {}),
      ...(disableThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  });

  let response = await extensionFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildPayload(isFlashModel)),
  });

  if (!response.ok && response.status === 400 && isFlashModel) {
    // Fallback if this specific model does not support thinkingBudget: 0
    response = await extensionFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildPayload(false)),
    });
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Invalid response format from Gemini API.");
  return text.trim();
}

async function callGroqApi(prompt, apiKey, modelName, useJsonMode = false) {
  const model = modelName || "openai/gpt-oss-120b";
  const url = "https://api.groq.com/openai/v1/chat/completions";

  const payload = {
    model: model,
    messages: [
      {
        role: "system",
        content: "You are a Cisco Certified CCNA instructor and exam grader. Always double-check technical facts carefully before selecting options and return strictly valid JSON.",
      },
      { role: "user", content: prompt },
    ],
    temperature: 0.0,
  };

  if (useJsonMode) {
    payload.response_format = { type: "json_object" };
  }

  let response = await extensionFetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok && response.status === 400 && useJsonMode) {
    delete payload.response_format;
    response = await extensionFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Groq API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Invalid response format from Groq API.");
  return text.trim();
}

async function callOpenAiApi(prompt, apiKey, modelName, useJsonMode = false, images = []) {
  const model = sanitizeModelName(modelName, "gpt-4o-mini");
  const url = "https://api.openai.com/v1/chat/completions";

  const isReasoningModel = /^o[134](?:-|$)/i.test(model);
  let userContent = prompt;
  if (Array.isArray(images) && images.length > 0) {
    userContent = [
      { type: "text", text: prompt },
      ...images.slice(0, 3).filter((i) => i && i.data).map((img) => ({
        type: "image_url",
        image_url: { url: `data:${img.mimeType || "image/jpeg"};base64,${img.data}` },
      })),
    ];
  }
  const payload = {
    model: model,
    messages: [{ role: "user", content: userContent }],
  };

  if (!isReasoningModel) {
    payload.temperature = 0.1;
  }

  if (useJsonMode) {
    payload.response_format = { type: "json_object" };
  }

  let response = await extensionFetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok && response.status === 400 && useJsonMode) {
    delete payload.response_format;
    response = await extensionFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Invalid response format from OpenAI API.");
  return text.trim();
}

async function callAnthropicApi(prompt, apiKey, modelName, useJsonMode = false, images = []) {
  const model = sanitizeModelName(modelName, "claude-3-5-haiku-latest");
  const url = "https://api.anthropic.com/v1/messages";

  let userContent = prompt;
  if (Array.isArray(images) && images.length > 0) {
    userContent = [
      ...images.slice(0, 3).filter((i) => i && i.data).map((img) => ({
        type: "image",
        source: { type: "base64", media_type: img.mimeType || "image/jpeg", data: img.data },
      })),
      { type: "text", text: prompt },
    ];
  }

  const response = await extensionFetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: model,
      max_tokens: 4096,
      messages: [{ role: "user", content: userContent }],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const text = data.content?.[0]?.text;
  if (!text) throw new Error("Invalid response format from Anthropic API.");
  return text.trim();
}

async function callOpenRouterApi(prompt, apiKey, modelName, useJsonMode = false, images = []) {
  const model = modelName || "google/gemini-2.5-flash";
  const url = "https://openrouter.ai/api/v1/chat/completions";

  let userContent = prompt;
  if (Array.isArray(images) && images.length > 0) {
    userContent = [
      { type: "text", text: prompt },
      ...images.slice(0, 3).filter((i) => i && i.data).map((img) => ({
        type: "image_url",
        image_url: { url: `data:${img.mimeType || "image/jpeg"};base64,${img.data}` },
      })),
    ];
  }

  const payload = {
    model: model,
    messages: [{ role: "user", content: userContent }],
    temperature: 0.1,
  };

  if (useJsonMode) {
    payload.response_format = { type: "json_object" };
  }

  let response = await extensionFetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer": "https://netacad.com",
      "X-Title": "NetAcad AutoAnswer",
    },
    body: JSON.stringify(payload),
  });

  // Many OpenRouter :free models reject response_format: json_object (400) OR reject image_url on text-only models (404/400)
  if (!response.ok && (response.status === 400 || response.status === 404)) {
    const firstErr = await response.text();
    const isImageUnsupported = /image\s*input|image\s*support|vision|multimodal/i.test(firstErr);
    let retried = false;
    if (isImageUnsupported && Array.isArray(payload.messages[0].content)) {
      payload.messages = [{ role: "user", content: prompt }];
      retried = true;
    }
    if (response.status === 400 && payload.response_format) {
      delete payload.response_format;
      retried = true;
    }
    if (retried) {
      response = await extensionFetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": "https://netacad.com",
          "X-Title": "NetAcad AutoAnswer",
        },
        body: JSON.stringify(payload),
      });
    } else {
      throw new Error(`OpenRouter API error (${response.status}): ${firstErr}`);
    }
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenRouter API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Invalid response format from OpenRouter API.");
  return text.trim();
}

function parseRateLimitDelayMs(errorMsg) {
  if (!errorMsg || typeof errorMsg !== "string") return 6000;
  const matchSec = errorMsg.match(/try again in\s+([0-9\.]+)\s*s/i) || errorMsg.match(/in\s+([0-9\.]+)\s*s/i);
  if (matchSec && matchSec[1]) {
    const seconds = parseFloat(matchSec[1]);
    if (!isNaN(seconds) && seconds > 0) {
      return Math.ceil(seconds * 1000) + 1000;
    }
  }
  return 6000;
}

// Remember quota-exhausted models for 5 minutes so we don't waste 12s+ retrying dead models on every single question!
const quotaCooldownMap = new Map();
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000;

async function tryBackupProviders(cfg, primaryProvider, prompt, useJsonMode, images) {
  const now = Date.now();
  const backupCandidates = [
    { p: "groq", key: cfg.groqApiKey, m: sanitizeModelName(cfg.groqModel, "openai/gpt-oss-120b") },
    { p: "groq", key: cfg.groqApiKey, m: "qwen/qwen3.8-27b" },
    { p: "gemini", key: cfg.geminiApiKey, m: "gemini-3.5-flash-lite" },
    { p: "openrouter", key: cfg.openrouterApiKey, m: sanitizeModelName(cfg.openrouterModel, "google/gemini-2.5-flash") },
    { p: "openai", key: cfg.openaiApiKey, m: sanitizeModelName(cfg.openaiModel, "gpt-4o-mini") },
    { p: "anthropic", key: cfg.anthropicApiKey, m: sanitizeModelName(cfg.anthropicModel, "claude-3-5-haiku-latest") },
  ].filter((b) => (b.p !== primaryProvider || b.m !== cfg.model) && b.key && (quotaCooldownMap.get(`${b.p}:${b.m}`) || 0) <= now);

  for (const backup of backupCandidates) {
    try {
      logDebug("FAILOVER", `${primaryProvider} -> backup ${backup.p}/${backup.m}`);
      switch (backup.p) {
        case "groq": return await callGroqApi(prompt, backup.key, backup.m, useJsonMode);
        case "openai": return await callOpenAiApi(prompt, backup.key, backup.m, useJsonMode, images);
        case "anthropic": return await callAnthropicApi(prompt, backup.key, backup.m, useJsonMode, images);
        case "openrouter": return await callOpenRouterApi(prompt, backup.key, backup.m, useJsonMode, images);
        case "gemini": return await callGeminiApi(prompt, backup.key, backup.m, useJsonMode, images);
      }
    } catch (backupErr) {
      const bMsg = (backupErr && backupErr.message) || "";
      if (bMsg.includes("429") || bMsg.includes("404") || bMsg.includes("401")) {
        quotaCooldownMap.set(`${backup.p}:${backup.m}`, Date.now() + QUOTA_COOLDOWN_MS);
      }
      logDebug("FAILOVER-ERR", `${backup.p}/${backup.m} failed: ${bMsg.slice(0, 100)}`);
    }
  }
  return null;
}

async function trySecondOpinionModel(cfg, primaryProvider, primaryModel, prompt, useJsonMode, images) {
  const now = Date.now();
  // Prefer a DIFFERENT model family on retake so blind spots of the first model get caught immediately!
  const candidates = [];
  if (cfg.groqApiKey) {
    if (primaryProvider !== "groq" || primaryModel !== "qwen/qwen3.8-27b") {
      candidates.push({ p: "groq", key: cfg.groqApiKey, m: "qwen/qwen3.8-27b" });
    }
    if (primaryProvider !== "groq" || primaryModel !== "openai/gpt-oss-120b") {
      candidates.push({ p: "groq", key: cfg.groqApiKey, m: "openai/gpt-oss-120b" });
    }
  }
  if (cfg.geminiApiKey && primaryProvider !== "gemini") {
    candidates.push({ p: "gemini", key: cfg.geminiApiKey, m: sanitizeModelName(cfg.geminiModel, "gemini-3.5-flash-lite") });
  }
  if (cfg.openrouterApiKey && primaryProvider !== "openrouter") {
    candidates.push({ p: "openrouter", key: cfg.openrouterApiKey, m: sanitizeModelName(cfg.openrouterModel, "google/gemini-2.5-flash") });
  }

  for (const cand of candidates) {
    if ((quotaCooldownMap.get(`${cand.p}:${cand.m}`) || 0) > now) continue;
    try {
      logDebug("SECOND-OPINION", `Retake verification using ${cand.p}/${cand.m}`);
      switch (cand.p) {
        case "groq": return await callGroqApi(prompt, cand.key, cand.m, useJsonMode);
        case "gemini": return await callGeminiApi(prompt, cand.key, cand.m, useJsonMode, images);
        case "openrouter": return await callOpenRouterApi(prompt, cand.key, cand.m, useJsonMode, images);
      }
    } catch (err) {
      const msg = (err && err.message) || "";
      if (msg.includes("429") || msg.includes("404") || msg.includes("503") || msg.includes("504")) {
        quotaCooldownMap.set(`${cand.p}:${cand.m}`, Date.now() + 3 * 60 * 1000);
      }
      logDebug("SECOND-OPINION-ERR", `${cand.p}/${cand.m}: ${msg.slice(0, 90)}`);
    }
  }
  return null;
}

async function queryAiProvider(prompt, overrideApiKey = null, useJsonMode = false, retries = 3, images = [], preferSecondOpinion = false) {
  const cfg = await getProviderConfig();
  const apiKey = overrideApiKey || cfg.apiKey;
  const provider = cfg.provider;
  const model = cfg.model;

  if (!apiKey) {
    throw new Error(`API Key for ${provider} is missing. Please set it in extension popup.`);
  }

  // On retake after a partial score (e.g. 67%), try a DIFFERENT model family first for genuine second-opinion verification!
  if (preferSecondOpinion && (!Array.isArray(images) || images.length === 0)) {
    const secondOp = await trySecondOpinionModel(cfg, provider, model, prompt, useJsonMode, images);
    if (secondOp !== null) return secondOp;
  }

  // Build Gemini fallback chain, putting non-cooled-down models FIRST
  const now = Date.now();
  const rawChain = provider === "gemini"
    ? [...new Set([model, "gemini-3.5-flash", "gemini-3.5-flash-lite"].filter(Boolean))]
    : [model];
  const activeChain = rawChain.filter((m) => (quotaCooldownMap.get(`${provider}:${m}`) || 0) <= now);

  // FAST PATH (0ms): If ALL models of the primary provider are already in quota cooldown, jump straight to backup provider!
  if (activeChain.length === 0) {
    const fastBackup = await tryBackupProviders(cfg, provider, prompt, useJsonMode, images);
    if (fastBackup !== null) return fastBackup;
  }

  const geminiChain = activeChain.length > 0 ? activeChain : [rawChain[rawChain.length - 1]];

  for (let attempt = 0; attempt <= retries; attempt++) {
    const activeModel =
      provider === "gemini"
        ? geminiChain[Math.min(attempt, geminiChain.length - 1)]
        : model;
    const nextModel =
      provider === "gemini"
        ? geminiChain[Math.min(attempt + 1, geminiChain.length - 1)]
        : model;
    const willSwitchModel = activeModel !== nextModel;

    try {
      switch (provider) {
        case "groq":
          return await callGroqApi(prompt, apiKey, activeModel, useJsonMode);
        case "openai":
          return await callOpenAiApi(prompt, apiKey, activeModel, useJsonMode, images);
        case "anthropic":
          return await callAnthropicApi(prompt, apiKey, activeModel, useJsonMode, images);
        case "openrouter":
          return await callOpenRouterApi(prompt, apiKey, activeModel, useJsonMode, images);
        case "gemini":
        default:
          return await callGeminiApi(prompt, apiKey, activeModel, useJsonMode, images);
      }
    } catch (err) {
      const errMsg = err ? err.message || "" : "";
      const lowerErr = errMsg.toLowerCase();
      const isRateLimit = errMsg.includes("429") || lowerErr.includes("rate_limit") || lowerErr.includes("rate limit") || lowerErr.includes("exceeded your current quota");
      const isHardQuotaExhausted = lowerErr.includes("exceeded your current quota") || lowerErr.includes("billing");
      const isModelNotFound = provider === "gemini" && (errMsg.includes("404") || lowerErr.includes("not_found") || lowerErr.includes("no longer available"));
      const isTransientServer =
        errMsg.includes("503") ||
        errMsg.includes("500") ||
        errMsg.includes("502") ||
        errMsg.includes("504") ||
        lowerErr.includes("unavailable") ||
        lowerErr.includes("high demand") ||
        lowerErr.includes("overloaded") ||
        lowerErr.includes("timed out");

      // Cooldown ANY broken model (429 quota, 404 not found, 503 high demand, or 504 timeout) so we NEVER waste 40-60s retrying it on every question!
      if (isRateLimit || isModelNotFound || isTransientServer) {
        const cooldownDuration = isTransientServer && !isRateLimit ? 3 * 60 * 1000 : QUOTA_COOLDOWN_MS;
        quotaCooldownMap.set(`${provider}:${activeModel}`, Date.now() + cooldownDuration);
      }

      // If switching to another model in the same provider, do it immediately (100ms).
      // If NOT switching models and a backup provider is configured, fail over IMMEDIATELY (0ms) instead of wasting 30-60s retrying a 503/504/429 server!
      if (!willSwitchModel && (isHardQuotaExhausted || isTransientServer || isRateLimit)) {
        const backupResult = await tryBackupProviders(cfg, provider, prompt, useJsonMode, images);
        if (backupResult !== null) return backupResult;
      }

      if ((isRateLimit || isTransientServer || isModelNotFound) && attempt < retries && (!isHardQuotaExhausted || willSwitchModel)) {
        const waitMs = willSwitchModel
          ? 100
          : (isRateLimit ? parseRateLimitDelayMs(errMsg) : (attempt + 1) * 1500);
        logDebug("API-RETRY", `${provider}/${activeModel} -> ${nextModel} (${waitMs}ms) err=${errMsg.slice(0, 80)}`);
        await new Promise((r) => setTimeout(r, waitMs));
      } else {
        logDebug("API-ERR", `${provider}/${activeModel} FAILED: ${errMsg.slice(0, 140)}`);

        const backupResult = await tryBackupProviders(cfg, provider, prompt, useJsonMode, images);
        if (backupResult !== null) return backupResult;

        if (isRateLimit) {
          const waitMs = parseRateLimitDelayMs(errMsg);
          const waitSec = Math.round(waitMs / 1000);
          throw new Error(`Rate limit exceeded for ${provider} (${activeModel}). Please wait ~${waitSec}s or switch provider in extension popup.`);
        }
        throw err;
      }
    }
  }
}

function cleanOptionPrefix(str) {
  if (!str || typeof str !== "string") return str;
  const trimmed = str.trim();
  // Preserve object-matching pairs like "A: text" — never strip
  if (/^[A-Z]:\s+/i.test(trimmed)) return trimmed;
  // Only strip numbered list prefixes (1–2 digit number followed by ). or ]. or ): or -  then space)
  // NOT values like "128 bits", "10.0.0.1" etc.
  return trimmed
    .replace(/^\d{1,2}[\.\)\:\-]\s+/, "")  // "1. " "99) " etc — at most 2 digits
    .replace(/^[a-zA-Z][\.\)\:\-]\s+/, "") // "A. " "b) " etc — single letter
    .replace(/^[\-\*]\s+/, "")             // "- " "* " bullet points
    .trim();
}

// ─────────────────────────────────────────────
// OpenRouter Structured Decision Model Support (inception/mercury-decide:free)
// ─────────────────────────────────────────────

async function callOpenRouterDecisionsApi(state, questionsDict, apiKey, modelName = "inception/mercury-decide:free") {
  const model = modelName || "inception/mercury-decide:free";
  const url = "https://openrouter.ai/api/alpha/decisions";

  const payload = {
    model: model,
    state: state,
    questions: questionsDict,
  };

  let response = await extensionFetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer": "https://netacad.com",
      "X-Title": "NetAcad AutoAnswer",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenRouter Decisions API error (${response.status}): ${errorText}`);
  }

  return await response.json();
}

function buildDecisionCriteria(answers) {
  const criteria = {};
  const letters = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
  (answers || []).forEach((ans, idx) => {
    const l = letters[idx] || `opt_${idx + 1}`;
    criteria[`option_${l}`] = ans;
  });
  return criteria;
}

function extractDecisionConfidence(ansData) {
  if (!ansData || typeof ansData !== "object") return 0;
  if (typeof ansData.confidence === "number") return ansData.confidence;
  if (ansData.probabilities && typeof ansData.probabilities === "object") {
    const values = Object.values(ansData.probabilities).map(Number).filter((n) => !isNaN(n));
    if (values.length > 0) return Math.max(...values);
  }
  return 0;
}

function mapDecisionChoiceToAnswer(ansData, answers, criteria) {
  if (!ansData || !answers || answers.length === 0) return null;

  let choice = ansData.choice;
  if (!choice && ansData.probabilities && typeof ansData.probabilities === "object") {
    let maxP = -1;
    for (const [k, p] of Object.entries(ansData.probabilities)) {
      const val = Number(p);
      if (!isNaN(val) && val > maxP) {
        maxP = val;
        choice = k;
      }
    }
  }

  if (!choice || typeof choice !== "string") return null;
  const choiceTrimmed = choice.trim();
  const choiceLower = choiceTrimmed.toLowerCase();

  // Pattern 1: "option_a", "Option A", "a", "option a"
  const letterMatch = choiceLower.match(/^(?:option[_\s]*)?([a-z])\b/i);
  if (letterMatch) {
    const letter = letterMatch[1].toLowerCase();
    const idx = letter.charCodeAt(0) - 97;
    if (idx >= 0 && idx < answers.length) {
      return answers[idx];
    }
  }

  // Pattern 2: Criteria keys or values
  if (criteria && typeof criteria === "object") {
    for (const [k, v] of Object.entries(criteria)) {
      if (k.toLowerCase() === choiceLower || (typeof v === "string" && v.trim().toLowerCase() === choiceLower)) {
        return v;
      }
    }
  }

  // Pattern 3: Exact answer option
  for (const ans of answers) {
    if (ans.trim().toLowerCase() === choiceLower) {
      return ans;
    }
  }

  return null;
}

/**
 * Fallback to Gemini when confidence < 70% or when Decision Model fails.
 * Prefers direct Google Gemini API if key is present, otherwise falls back to Gemini via OpenRouter.
 */
async function answerWithGeminiFallback(question, answers, questionType = "MCQ_SINGLE", cfg = null, overrideApiKey = null) {
  const config = cfg || (await getProviderConfig());
  const prompt = buildSinglePrompt(question, answers, questionType);

  // 1. Native Gemini API
  if (config.geminiApiKey) {
    try {
      console.log("NetAcad Decision Engine: Falling back to native Google Gemini API...");
      const raw = await callGeminiApi(prompt, config.geminiApiKey, config.geminiModel || "gemini-3.5-flash-lite", true);
      const parsed = safeParseJsonResponse(raw);
      if (parsed && typeof parsed.answer === "string") return cleanOptionPrefix(parsed.answer);
      if (typeof parsed === "string") return cleanOptionPrefix(parsed);
      return cleanOptionPrefix(raw);
    } catch (err) {
      console.warn("NetAcad Decision Engine: Direct Gemini API fallback failed, attempting OpenRouter Gemini...", err);
    }
  }

  // 2. OpenRouter Gemini Flash fallback
  const orKey = overrideApiKey || config.mercuryApiKey || config.openrouterApiKey || (config.provider === "openrouter" ? config.apiKey : "");
  if (orKey) {
    console.log("NetAcad Decision Engine: Falling back to Gemini via OpenRouter (google/gemini-2.5-flash)...");
    const raw = await callOpenRouterApi(prompt, orKey, "google/gemini-2.5-flash", true);
    const parsed = safeParseJsonResponse(raw);
    if (parsed && typeof parsed.answer === "string") return cleanOptionPrefix(parsed.answer);
    if (typeof parsed === "string") return cleanOptionPrefix(parsed);
    return cleanOptionPrefix(raw);
  }

  // 3. Fallback to primary configured provider (e.g., Groq, OpenAI, Anthropic)
  if (config.apiKey) {
    const raw = await queryAiProvider(prompt, config.apiKey, true);
    const parsed = safeParseJsonResponse(raw);
    if (parsed && typeof parsed.answer === "string") return cleanOptionPrefix(parsed.answer);
    if (typeof parsed === "string") return cleanOptionPrefix(parsed);
    return cleanOptionPrefix(raw);
  }

  throw new Error("Fallback failed: No Gemini, OpenRouter, or primary provider API key is configured.");
}

async function getAiAnswer(questionText, answerTexts, overrideApiKey = null, questionType = null, images = [], wrongAnswers = []) {
  try {
    const cfg = await getProviderConfig();
    const hasImages = Array.isArray(images) && images.length > 0;
    const isMcqSingle = !hasImages &&
                        (questionType === "MCQ_SINGLE" || !questionType) &&
                        answerTexts && answerTexts.length >= 2 &&
                        !questionText.toLowerCase().includes("matching question") &&
                        !questionText.toLowerCase().includes("order");

    const shouldUseDecision = isMcqSingle && (
      (cfg.provider === "openrouter" && (cfg.model || "").includes("decide")) ||
      cfg.useDecisionModelForMcq === true
    );

    if (shouldUseDecision) {
      const orApiKey = overrideApiKey || cfg.mercuryApiKey || cfg.openrouterApiKey || (cfg.provider === "openrouter" ? cfg.apiKey : "");
      if (orApiKey) {
        const decModel = (cfg.provider === "openrouter" && (cfg.model || "").includes("decide"))
          ? cfg.model
          : "inception/mercury-decide:free";
        const subject = inferCourseSubject();
        const state = `Cisco Networking Academy assessment for ${subject}. Evaluate the following technical multiple choice question against the criteria options to select the single strictly accurate answer.`;
        const criteria = buildDecisionCriteria(answerTexts);

        try {
          console.log(`NetAcad Decision Engine: Querying ${decModel} for multiple choice question...`);
          const decResult = await callOpenRouterDecisionsApi(
            state,
            {
              question_1: {
                type: "choice",
                instructions: questionText,
                criteria: criteria,
              },
            },
            orApiKey,
            decModel
          );

          const qAns = decResult.answers?.question_1 || Object.values(decResult.answers || {})[0];
          const confidence = extractDecisionConfidence(qAns);
          console.log(`NetAcad Decision Engine: Question confidence: ${(confidence * 100).toFixed(1)}%`);

          if (confidence >= 0.70) {
            const chosenAnswer = mapDecisionChoiceToAnswer(qAns, answerTexts, criteria);
            if (chosenAnswer) {
              console.log(`NetAcad Decision Engine: Answer accepted with ${(confidence * 100).toFixed(1)}% confidence: "${chosenAnswer}"`);
              return cleanOptionPrefix(chosenAnswer);
            }
          }

          console.log(`NetAcad Decision Engine: Confidence ${(confidence * 100).toFixed(1)}% is under 70% threshold. Falling back to Gemini...`);
          return await answerWithGeminiFallback(questionText, answerTexts, "MCQ_SINGLE", cfg, overrideApiKey);
        } catch (decErr) {
          console.warn("NetAcad Decision Engine: Decision API error, falling back to Gemini:", decErr);
          return await answerWithGeminiFallback(questionText, answerTexts, "MCQ_SINGLE", cfg, overrideApiKey);
        }
      }
    }

    const prompt = buildSinglePrompt(questionText, answerTexts, questionType, hasImages, wrongAnswers);
    const rawResponse = await queryAiProvider(prompt, overrideApiKey, true, 2, images);

    try {
      const parsed = safeParseJsonResponse(rawResponse);
      if (parsed && typeof parsed === "object") {
        if (parsed.type) {
          console.debug(`NetAcad AI Engine: Analyzed Question Type "${parsed.type}"`);
        }
        if (typeof parsed.answer === "string") {
          return cleanOptionPrefix(parsed.answer);
        }
      }
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === "string") {
        return cleanOptionPrefix(parsed[0]);
      }
    } catch (_) {
      return cleanOptionPrefix(rawResponse.replace(/```json/g, "").replace(/```/g, ""));
    }
    return cleanOptionPrefix(rawResponse.replace(/```json/g, "").replace(/```/g, ""));
  } catch (error) {
    console.error("NetAcad API Engine: Single question error:", error);
    return `Error: AI API call failed — ${error.message}`;
  }
}

async function getAiAnswersForBatch(questionsWithAnswers, overrideApiKey = null) {
  try {
    const cfg = await getProviderConfig();
    const batchImages = [];
    (questionsWithAnswers || []).forEach((q) => {
      if (Array.isArray(q.images)) {
        q.images.forEach((img) => {
          if (img && img.data && batchImages.length < 3) batchImages.push(img);
        });
      }
    });
    const hasImages = batchImages.length > 0;
    const isDecisionConfigured = !hasImages && (
      (cfg.provider === "openrouter" && (cfg.model || "").includes("decide")) ||
      cfg.useDecisionModelForMcq === true
    );
    const orApiKey = overrideApiKey || cfg.mercuryApiKey || cfg.openrouterApiKey || (cfg.provider === "openrouter" ? cfg.apiKey : "");

    if (isDecisionConfigured && orApiKey) {
      const decModel = (cfg.provider === "openrouter" && (cfg.model || "").includes("decide"))
        ? cfg.model
        : "inception/mercury-decide:free";

      const subject = inferCourseSubject();
      const state = `Cisco Networking Academy assessment for ${subject}. Evaluate the following technical multiple choice question against the criteria options to select the single strictly accurate answer.`;

      // Partition questions into decision-eligible vs fallback
      const decisionEligible = [];
      const answersArray = new Array(questionsWithAnswers.length).fill(null);
      const questionsDict = {};

      questionsWithAnswers.forEach((q, idx) => {
        const isMcqSingle = (q.questionType === "MCQ_SINGLE" || !q.questionType) &&
                            q.answers && q.answers.length >= 2 &&
                            !q.question.toLowerCase().includes("matching question") &&
                            !q.question.toLowerCase().includes("order");
        if (isMcqSingle) {
          const criteria = buildDecisionCriteria(q.answers);
          const qKey = `question_${idx + 1}`;
          questionsDict[qKey] = {
            type: "choice",
            instructions: q.question,
            criteria: criteria,
          };
          decisionEligible.push({ idx, qKey, criteria, q });
        }
      });

      const fallbackIndices = [];

      // If we have questions eligible for decision model:
      if (decisionEligible.length > 0) {
        try {
          console.log(`NetAcad Decision Engine: Querying ${decModel} for ${decisionEligible.length} MCQ question(s)...`);
          const decResult = await callOpenRouterDecisionsApi(state, questionsDict, orApiKey, decModel);
          const ansDict = decResult.answers || {};

          for (const item of decisionEligible) {
            const qAns = ansDict[item.qKey];
            const confidence = extractDecisionConfidence(qAns);
            console.log(`NetAcad Decision Engine: Q${item.idx + 1} confidence: ${(confidence * 100).toFixed(1)}%`);

            if (confidence >= 0.70) {
              const chosen = mapDecisionChoiceToAnswer(qAns, item.q.answers, item.criteria);
              if (chosen) {
                console.log(`NetAcad Decision Engine: Q${item.idx + 1} decided: "${chosen}" (Confidence: ${(confidence * 100).toFixed(1)}%)`);
                answersArray[item.idx] = cleanOptionPrefix(chosen);
                continue;
              }
            }

            console.log(`NetAcad Decision Engine: Q${item.idx + 1} confidence ${(confidence * 100).toFixed(1)}% < 70%. Enqueuing for Gemini fallback.`);
            fallbackIndices.push(item.idx);
          }
        } catch (decErr) {
          console.warn("NetAcad Decision Engine: Batch Decision API error, routing all eligible to Gemini fallback:", decErr);
          decisionEligible.forEach((item) => fallbackIndices.push(item.idx));
        }
      }

      // Add non-MCQ questions (matching, fill-in-blank, multi-select) to fallback
      questionsWithAnswers.forEach((_, idx) => {
        if (!answersArray[idx] && !fallbackIndices.includes(idx)) {
          fallbackIndices.push(idx);
        }
      });

      // Execute Gemini fallback for questions that need it
      if (fallbackIndices.length > 0) {
        console.log(`NetAcad Decision Engine: Executing Gemini fallback for ${fallbackIndices.length} question(s)...`);
        for (const fIdx of fallbackIndices) {
          try {
            const q = questionsWithAnswers[fIdx];
            const ans = await answerWithGeminiFallback(q.question, q.answers, q.questionType, cfg, overrideApiKey);
            answersArray[fIdx] = cleanOptionPrefix(ans);
          } catch (fbErr) {
            console.error(`NetAcad Decision Engine: Gemini fallback failed for question ${fIdx + 1}:`, fbErr);
            answersArray[fIdx] = `Error: ${fbErr.message}`;
          }
        }
      }

      return { answers: answersArray };
    }

    const prompt = buildBatchPrompt(questionsWithAnswers, hasImages);
    const preferSecondOpinion = (questionsWithAnswers || []).some((q) => !!(q && q.auditContext));
    const rawResponseText = await queryAiProvider(prompt, overrideApiKey, true, 2, batchImages, preferSecondOpinion);

    const parsed = safeParseJsonResponse(rawResponseText);
    let items = [];

    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed && Array.isArray(parsed.results)) {
      items = parsed.results;
    } else if (parsed && Array.isArray(parsed.answers)) {
      items = parsed.answers;
    } else if (parsed && Array.isArray(parsed.questions)) {
      items = parsed.questions;
    } else if (parsed && typeof parsed === "object" && typeof parsed.answer === "string" && questionsWithAnswers.length === 1) {
      items = [parsed];
    } else if (parsed && typeof parsed === "object") {
      // Fallback: handle keyed objects like { "question_1": { answer: "..." }, "question_2": ... }
      const objValues = Object.values(parsed);
      if (objValues.length > 0 && objValues.every((v) => typeof v === "string" || (v && typeof v === "object" && typeof v.answer === "string"))) {
        items = objValues;
      } else {
        throw new Error("AI response did not contain a valid results/answers array.");
      }
    } else {
      throw new Error("AI response did not contain a valid results/answers array.");
    }

    const answersArray = items.map((item) => {
      if (item && typeof item === "object") {
        if (item.type) {
          console.debug(`NetAcad AI Engine: Analyzed Question Type "${item.type}"`);
        }
        if (typeof item.answer === "string") return cleanOptionPrefix(item.answer);
      }
      if (typeof item === "string") return cleanOptionPrefix(item);
      return cleanOptionPrefix(String(item || ""));
    });

    // Validate length matches — pad with error string if AI returned fewer answers
    while (answersArray.length < questionsWithAnswers.length) {
      answersArray.push("Error: AI did not return an answer for this question.");
    }

    return { answers: answersArray };
  } catch (error) {
    logDebug("BATCH-ERR", error ? error.message : String(error));
    console.error("NetAcad API Engine: Batch question error:", error);
    return { error: `Error: AI API call failed — ${error.message}` };
  }
}

const apiExports = {
  logDebug,
  getProviderConfig,
  getAiAnswer,
  getAiAnswersForBatch,
  queryAiProvider,
  callOpenRouterDecisionsApi,
  answerWithGeminiFallback,
  safeParseJsonResponse,
};

if (typeof window !== "undefined") {
  Object.assign(window, apiExports);
}

if (typeof globalThis !== "undefined") {
  Object.assign(globalThis, apiExports);
}
