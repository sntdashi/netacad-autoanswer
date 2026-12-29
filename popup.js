document.addEventListener("DOMContentLoaded", () => {
  const providerSelect   = document.getElementById("aiProvider");
  const apiKeyLabel      = document.getElementById("apiKeyLabel");
  const apiKeyInput      = document.getElementById("apiKey");
  const toggleKeyVis     = document.getElementById("toggleKeyVis");
  const detectModelsBtn  = document.getElementById("detectModelsBtn");
  const modelSearchInput = document.getElementById("modelSearchInput");
  const modelCountHint   = document.getElementById("modelCountHint");
  const modelSelect      = document.getElementById("modelSelect");
  const customModelGroup = document.getElementById("customModelGroup");
  const customModelInput = document.getElementById("customModelInput");
  const saveBtn          = document.getElementById("saveKey");
  const smartStartBtn    = document.getElementById("smartStartBtn");
  const processPageBtn   = document.getElementById("processPage");
  const autoScrollBtn    = document.getElementById("autoScrollBtn");
  const pauseBtn         = document.getElementById("pauseBtn");
  const stopBtn          = document.getElementById("stopBtn");
  const statusDiv        = document.getElementById("status");
  const settingsDrawer   = document.getElementById("settingsDrawer");
  const activeSummary    = document.getElementById("activeModelSummary");

  const autoSelectToggle      = document.getElementById("autoSelectToggle");
  const autoSubmitToggle      = document.getElementById("autoSubmitToggle");
  const showAnswersToggle     = document.getElementById("showAnswersToggle");
  const processOnSwitchToggle = document.getElementById("processOnSwitchToggle");

  const MODEL_PRESETS = {
    gemini: [
      { value: "gemini-3.5-flash",       label: "gemini-3.5-flash (Recommended)" },
      { value: "gemini-3.5-flash-lite",  label: "gemini-3.5-flash-lite (Fastest)" },
      { value: "gemini-3.6-flash",       label: "gemini-3.6-flash" },
      { value: "gemini-3.1-pro-preview", label: "gemini-3.1-pro-preview (Smartest)" },
    ],
    groq: [
      { value: "llama-3.3-70b-versatile",       label: "llama-3.3-70b (Fastest)" },
      { value: "llama-3.1-8b-instant",          label: "llama-3.1-8b-instant" },
      { value: "openai/gpt-oss-120b",           label: "gpt-oss-120b" },
      { value: "deepseek-r1-distill-llama-70b", label: "deepseek-r1-llama-70b" },
    ],
    openai: [
      { value: "gpt-4o-mini",   label: "gpt-4o-mini (Fast)" },
      { value: "gpt-4o",        label: "gpt-4o (Vision + Smart)" },
      { value: "gpt-5.6-terra", label: "gpt-5.6-terra" },
      { value: "o4-mini",       label: "o4-mini" },
      { value: "o3-mini",       label: "o3-mini" },
    ],
    anthropic: [
      { value: "claude-3-5-haiku-latest",  label: "claude-3.5-haiku" },
      { value: "claude-3-7-sonnet-latest", label: "claude-3.7-sonnet" },
      { value: "claude-sonnet-5",          label: "claude-sonnet-5" },
      { value: "claude-opus-4-8",          label: "claude-opus-4.8" },
    ],
    openrouter: [
      { value: "google/gemini-2.5-flash",           label: "gemini-2.5-flash" },
      { value: "openai/gpt-4o-mini",                label: "gpt-4o-mini" },
      { value: "anthropic/claude-3.7-sonnet",       label: "claude-3.7-sonnet" },
      { value: "meta-llama/llama-3.3-70b-instruct", label: "llama-3.3-70b" },
      { value: "deepseek/deepseek-chat",            label: "deepseek-v3" },
    ],
  };

  const PROVIDER_LABELS = {
    gemini: "Gemini",
    groq: "Groq",
    openai: "OpenAI",
    anthropic: "Claude",
    openrouter: "OpenRouter",
  };

  let storage = {};
  let detectedModelsByProvider = {}; // { gemini: [{value, label}, ...], ... }

  function updateSummary(provider, model) {
    if (!activeSummary) return;
    const pLabel = PROVIDER_LABELS[provider] || provider;
    const shortModel = (model || "").replace(/^.*\//, "");
    activeSummary.textContent = shortModel ? `${pLabel} · ${shortModel}` : pLabel;
  }

  function getActiveModelList(provider) {
    const detected = detectedModelsByProvider[provider];
    if (Array.isArray(detected) && detected.length > 0) return detected;
    return MODEL_PRESETS[provider] || [];
  }

  function renderModelOptions(provider, filterText = "", preferValue = null) {
    const allModels = getActiveModelList(provider);
    const query = (filterText || "").trim().toLowerCase();
    const filtered = query
      ? allModels.filter((m) => m.value.toLowerCase().includes(query) || m.label.toLowerCase().includes(query))
      : allModels;

    const prevSelected = preferValue !== null ? preferValue : (modelSelect.value || storage[`${provider}Model`] || "");
    modelSelect.innerHTML = "";

    filtered.forEach(({ value, label }) => {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      modelSelect.appendChild(opt);
    });

    const customOpt = document.createElement("option");
    customOpt.value = "custom";
    customOpt.textContent = "Custom model...";
    modelSelect.appendChild(customOpt);

    if (prevSelected && filtered.some((m) => m.value === prevSelected)) {
      modelSelect.value = prevSelected;
      customModelGroup.style.display = "none";
    } else if (filtered.length > 0) {
      modelSelect.value = filtered[0].value;
      customModelGroup.style.display = "none";
    } else {
      modelSelect.value = "custom";
      customModelGroup.style.display = "block";
    }

    if (modelCountHint) {
      const isLive = Array.isArray(detectedModelsByProvider[provider]) && detectedModelsByProvider[provider].length > 0;
      modelCountHint.textContent = query
        ? `Menampilkan ${filtered.length} dari ${allModels.length} model${isLive ? " (live dari API key)" : ""}`
        : `${allModels.length} model tersedia${isLive ? " (live dari API key)" : " (preset — klik Detect Models untuk scan key)"}`;
    }
    updateSummary(provider, modelSelect.value === "custom" ? customModelInput.value : modelSelect.value);
  }

  async function fetchModelsForProvider(provider, apiKey) {
    if (!apiKey) {
      setStatus(`Masukkan ${PROVIDER_LABELS[provider]} API key dulu untuk detect model.`, "#fca5a5");
      return;
    }

    let url = "";
    let headers = { "Content-Type": "application/json" };

    switch (provider) {
      case "gemini":
        url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`;
        break;
      case "groq":
        url = "https://api.groq.com/openai/v1/models";
        headers.Authorization = `Bearer ${apiKey}`;
        break;
      case "openai":
        url = "https://api.openai.com/v1/models";
        headers.Authorization = `Bearer ${apiKey}`;
        break;
      case "anthropic":
        url = "https://api.anthropic.com/v1/models";
        headers["x-api-key"] = apiKey;
        headers["anthropic-version"] = "2023-06-01";
        headers["anthropic-dangerous-direct-browser-access"] = "true";
        break;
      case "openrouter":
        url = "https://openrouter.ai/api/v1/models";
        headers.Authorization = `Bearer ${apiKey}`;
        break;
      default:
        return;
    }

    if (detectModelsBtn) detectModelsBtn.textContent = "⏳ Scanning...";
    setStatus(`Mendeteksi model ${PROVIDER_LABELS[provider]}...`, "#93c5fd", 0);

    try {
      const proxyRes = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ action: "proxyFetch", url, method: "GET", headers }, (res) => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve(res);
        });
      });

      if (!proxyRes || !proxyRes.ok) {
        throw new Error(`HTTP ${proxyRes ? proxyRes.status : 0}: ${(proxyRes && (proxyRes.error || proxyRes.text) || "API key tidak valid").slice(0, 120)}`);
      }

      const data = JSON.parse(proxyRes.text || "{}");
      let models = [];

      if (provider === "gemini") {
        models = (data.models || [])
          .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
          .map((m) => {
            const id = (m.name || "").replace(/^models\//, "");
            return { value: id, label: m.displayName ? `${id} — ${m.displayName}` : id };
          })
          .filter((m) => m.value && !m.value.includes("embedding") && !m.value.includes("aqa"));
      } else if (provider === "openrouter") {
        models = (data.data || [])
          .map((m) => {
            const isFree = m.id.endsWith(":free") || (m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0);
            return {
              value: m.id,
              label: isFree ? `[FREE] ${m.id}` : m.id,
              isFree,
            };
          })
          .sort((a, b) => (b.isFree ? 1 : 0) - (a.isFree ? 1 : 0) || a.value.localeCompare(b.value))
          .map(({ value, label }) => ({ value, label }));
      } else if (provider === "openai") {
        models = (data.data || [])
          .map((m) => m.id)
          .filter((id) => /^(gpt-|o[134]|chatgpt)/i.test(id) && !/(audio|realtime|transcribe|tts|whisper|image|dall|embedding)/i.test(id))
          .sort()
          .map((id) => ({ value: id, label: id }));
      } else if (provider === "groq") {
        const scoreGroq = (id) => {
          if (id.includes("llama-3.3-70b")) return 100;
          if (id.includes("llama-4")) return 90;
          if (id.includes("gpt-oss")) return 80;
          if (id.includes("qwen")) return 70;
          if (id.includes("deepseek")) return 60;
          if (id.includes("llama")) return 50;
          return 10;
        };
        models = (data.data || [])
          .map((m) => m.id)
          .filter((id) => !/(whisper|tts|guard|allam|orpheus)/i.test(id))
          .sort((a, b) => scoreGroq(b) - scoreGroq(a) || a.localeCompare(b))
          .map((id) => ({ value: id, label: id }));
      } else if (provider === "anthropic") {
        models = (data.data || [])
          .map((m) => ({ value: m.id, label: m.display_name ? `${m.id} — ${m.display_name}` : m.id }));
      }

      if (models.length === 0) {
        throw new Error("Tidak ada model chat ditemukan untuk API key ini.");
      }

      detectedModelsByProvider[provider] = models;
      chrome.storage.local.set({ [`detectedModels_${provider}`]: models });
      renderModelOptions(provider, modelSearchInput ? modelSearchInput.value : "", storage[`${provider}Model`] || models[0].value);
      setStatus(`✓ ${models.length} model ${PROVIDER_LABELS[provider]} terdeteksi!`, "#6ee7b7");
    } catch (err) {
      setStatus(`Gagal detect model: ${err.message}`, "#fca5a5", 5000);
    } finally {
      if (detectModelsBtn) detectModelsBtn.textContent = "🔍 Detect Models";
    }
  }

  function updateProviderUI(provider) {
    apiKeyLabel.textContent = `${PROVIDER_LABELS[provider] || provider} API Key`;
    apiKeyInput.placeholder = `Paste ${PROVIDER_LABELS[provider] || provider} API Key...`;
    apiKeyInput.value = storage[`${provider}ApiKey`] || "";
    if (modelSearchInput) modelSearchInput.value = "";

    const saved = storage[`${provider}Model`];
    renderModelOptions(provider, "", saved || null);

    if (saved && !getActiveModelList(provider).some((o) => o.value === saved)) {
      modelSelect.value = "custom";
      customModelInput.value = saved;
      customModelGroup.style.display = "block";
      updateSummary(provider, saved);
    }
  }

  // Load stored settings (100% compatible with existing storage keys)
  const KEYS = [
    "aiProvider",
    "geminiApiKey", "geminiModel",
    "groqApiKey", "groqModel",
    "openaiApiKey", "openaiModel",
    "anthropicApiKey", "anthropicModel",
    "openrouterApiKey", "openrouterModel",
    "autoSelect", "autoSubmit", "showAnswers", "processOnSwitch",
  ];

  chrome.storage.local.get(
    ["detectedModels_gemini", "detectedModels_groq", "detectedModels_openai", "detectedModels_anthropic", "detectedModels_openrouter"],
    (localRes) => {
      if (localRes) {
        ["gemini", "groq", "openai", "anthropic", "openrouter"].forEach((p) => {
          if (Array.isArray(localRes[`detectedModels_${p}`])) {
            detectedModelsByProvider[p] = localRes[`detectedModels_${p}`];
          }
        });
      }
      chrome.storage.sync.get(KEYS, (res) => {
        storage = res || {};
        const provider = res.aiProvider || "gemini";
        providerSelect.value = provider;
        updateProviderUI(provider);

        autoSelectToggle.checked      = res.autoSelect !== false;
        autoSubmitToggle.checked      = res.autoSubmit === true;
        showAnswersToggle.checked     = res.showAnswers !== false;
        processOnSwitchToggle.checked = res.processOnSwitch !== false;

        // Auto-open Settings drawer only if API key isn't set yet
        if (!storage[`${provider}ApiKey`] && settingsDrawer) {
          settingsDrawer.open = true;
        }
      });
    }
  );

  if (detectModelsBtn) {
    detectModelsBtn.addEventListener("click", () => {
      fetchModelsForProvider(providerSelect.value, apiKeyInput.value.trim());
    });
  }

  // Auto-detect models automatically when user pastes a new API key!
  apiKeyInput.addEventListener("paste", () => {
    setTimeout(() => {
      const val = apiKeyInput.value.trim();
      if (val.length >= 16) {
        fetchModelsForProvider(providerSelect.value, val);
      }
    }, 80);
  });

  if (modelSearchInput) {
    modelSearchInput.addEventListener("input", () => {
      renderModelOptions(providerSelect.value, modelSearchInput.value, null);
    });
  }

  providerSelect.addEventListener("change", () => updateProviderUI(providerSelect.value));

  modelSelect.addEventListener("change", () => {
    if (modelSelect.value === "custom") {
      customModelGroup.style.display = "block";
      customModelInput.focus();
    } else {
      customModelGroup.style.display = "none";
      updateSummary(providerSelect.value, modelSelect.value);
    }
  });

  toggleKeyVis.addEventListener("click", () => {
    const isHidden = apiKeyInput.type === "password";
    apiKeyInput.type = isHidden ? "text" : "password";
    toggleKeyVis.textContent = isHidden ? "Hide" : "Show";
  });

  autoSelectToggle.addEventListener("change", () => chrome.storage.sync.set({ autoSelect: autoSelectToggle.checked }));
  autoSubmitToggle.addEventListener("change", () => chrome.storage.sync.set({ autoSubmit: autoSubmitToggle.checked }));
  showAnswersToggle.addEventListener("change", () => chrome.storage.sync.set({ showAnswers: showAnswersToggle.checked }));
  processOnSwitchToggle.addEventListener("change", () => chrome.storage.sync.set({ processOnSwitch: processOnSwitchToggle.checked }));

  let statusTimer;
  function setStatus(msg, color = "#94a3b8", duration = 3500) {
    clearTimeout(statusTimer);
    statusDiv.style.color = color;
    statusDiv.textContent = msg;
    if (duration > 0) statusTimer = setTimeout(() => (statusDiv.textContent = ""), duration);
  }

  function sendToAllFrames(tabId, msg, onDone) {
    if (chrome.webNavigation && typeof chrome.webNavigation.getAllFrames === "function") {
      chrome.webNavigation.getAllFrames({ tabId }, (frames) => {
        if (chrome.runtime.lastError || !frames || frames.length === 0) {
          chrome.tabs.sendMessage(tabId, msg, (res) => {
            if (chrome.runtime.lastError) onDone([], chrome.runtime.lastError.message);
            else onDone(res ? [res] : [], null);
          });
          return;
        }
        const responses = [];
        let pending = frames.length;
        let lastErr = null;
        frames.forEach((frame) => {
          chrome.tabs.sendMessage(tabId, msg, { frameId: frame.frameId }, (res) => {
            if (chrome.runtime.lastError) {
              lastErr = chrome.runtime.lastError.message;
            } else if (res) {
              responses.push(res);
            }
            pending--;
            if (pending === 0) {
              onDone(responses, responses.length === 0 ? lastErr : null);
            }
          });
        });
      });
    } else {
      chrome.tabs.sendMessage(tabId, msg, (res) => {
        if (chrome.runtime.lastError) onDone([], chrome.runtime.lastError.message);
        else onDone(res ? [res] : [], null);
      });
    }
  }

  function sendToTab(msg, onResponse) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs.length || !tabs[0].id) {
        setStatus("Buka halaman NetAcad dulu.", "#fca5a5");
        return;
      }
      sendToAllFrames(tabs[0].id, msg, (responses, err) => {
        if (err && responses.length === 0) {
          setStatus("Tab NetAcad belum siap — coba refresh tab.", "#fca5a5");
        } else if (onResponse) {
          const best = responses.find((r) => r && r.success) || responses[0] || { success: false, error: "Halaman NetAcad tidak terdeteksi." };
          onResponse(best);
        }
      });
    });
  }

  function pollTabStatus() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs.length || !tabs[0].id) return;
      sendToAllFrames(tabs[0].id, { action: "getStatus" }, (responses) => {
        if (!responses || responses.length === 0) return;
        const textEl = document.getElementById("popupStatusText");
        const badgeEl = document.getElementById("popupStatusBadge");
        if (!textEl || !badgeEl) return;

        const isAutoRunning = responses.some((r) => r.isAutoRunning);
        const isScrollRunning = responses.some((r) => r.isScrollRunning);
        const isPaused = responses.some((r) => r.isPaused);
        const activeFrame = responses.find((r) => r.livePhase) || {};
        const phase = activeFrame.livePhase || "";

        pauseBtn.textContent = isPaused ? "▶ Resume" : "⏸ Pause";
        badgeEl.classList.remove("active", "paused");

        if (isPaused && (isAutoRunning || isScrollRunning)) {
          badgeEl.classList.add("paused");
          textEl.textContent = "Paused";
        } else if (isAutoRunning || isScrollRunning) {
          badgeEl.classList.add("active");
          textEl.textContent = phase || (isAutoRunning ? "Quiz Active" : "Scroller Active");
        } else {
          textEl.textContent = "Ready";
        }
      });
    });
  }

  function refreshStats() {
    chrome.storage.local.get(["copilotStats"], (res) => {
      const stats = (res && res.copilotStats) || { solved: 0, sections: 0 };
      const sEl = document.getElementById("statSolved");
      const secEl = document.getElementById("statSections");
      if (sEl) sEl.textContent = String(stats.solved || 0);
      if (secEl) secEl.textContent = String(stats.sections || 0);
    });
  }

  refreshStats();
  pollTabStatus();
  setInterval(() => {
    pollTabStatus();
    refreshStats();
  }, 1000);

  const resetStatsBtn = document.getElementById("resetStatsBtn");
  if (resetStatsBtn) {
    resetStatsBtn.addEventListener("click", () => {
      chrome.storage.local.set({ copilotStats: { solved: 0, sections: 0 } }, () => {
        refreshStats();
        setStatus("Stats di-reset.", "#94a3b8", 2000);
      });
    });
  }

  // Save settings
  saveBtn.addEventListener("click", () => {
    const provider = providerSelect.value;
    const apiKey = apiKeyInput.value.trim();
    let model = modelSelect.value;

    if (!apiKey) {
      setStatus(`Masukkan ${PROVIDER_LABELS[provider]} API key dulu.`, "#fca5a5");
      return;
    }

    if (model === "custom") {
      model = customModelInput.value.trim();
      if (!model) {
        setStatus("Masukkan nama custom model.", "#fca5a5");
        return;
      }
    }

    const saveObj = {
      aiProvider: provider,
      [`${provider}ApiKey`]: apiKey,
      [`${provider}Model`]: model,
      autoSelect: autoSelectToggle.checked,
      autoSubmit: autoSubmitToggle.checked,
      showAnswers: showAnswersToggle.checked,
      processOnSwitch: processOnSwitchToggle.checked,
    };

    storage[`${provider}ApiKey`] = apiKey;
    storage[`${provider}Model`] = model;

    chrome.storage.sync.set(saveObj, () => {
      updateSummary(provider, model);
      setStatus("Settings tersimpan!", "#6ee7b7");
      if (settingsDrawer) settingsDrawer.open = false;
    });
  });

  // 1-Click Smart Auto-Pilot
  smartStartBtn.addEventListener("click", () => {
    setStatus("Starting Smart Auto-Pilot...", "#93c5fd", 0);
    sendToTab({ action: "smartAutoPilot", showAnswers: showAnswersToggle.checked }, (res) => {
      if (res?.success) {
        const modeLabel = res.mode === "quiz" ? "Quiz Auto-Pilot aktif!" : "Course Auto-Completer aktif!";
        setStatus(modeLabel, "#6ee7b7");
      } else {
        setStatus(res?.error || "Gagal memulai Smart Auto-Pilot.", "#fca5a5");
      }
    });
  });

  // Force Quiz Only
  processPageBtn.addEventListener("click", () => {
    setStatus("Starting Quiz Auto-Pilot...", "#93c5fd", 0);
    sendToTab({ action: "processPage", showAnswers: showAnswersToggle.checked }, (res) => {
      if (res?.success) setStatus("Quiz Auto-Pilot aktif!", "#6ee7b7");
      else setStatus(res?.error || "Quiz tidak ditemukan di halaman ini.", "#fca5a5");
    });
  });

  // Force Course Scroller
  autoScrollBtn.addEventListener("click", () => {
    setStatus("Starting Course Scroller...", "#93c5fd", 0);
    sendToTab({ action: "runCourseScroller" }, (res) => {
      if (res?.success) setStatus("Course Scroller aktif!", "#6ee7b7");
      else setStatus(res?.error || "Halaman modul tidak ditemukan.", "#fca5a5");
    });
  });

  // Pause / Resume
  pauseBtn.addEventListener("click", () => {
    sendToTab({ action: "toggleAutoPilotPause" }, (res) => {
      if (res?.isPaused) {
        pauseBtn.textContent = "▶ Resume";
        setStatus("Paused", "#fcd34d");
      } else {
        pauseBtn.textContent = "⏸ Pause";
        setStatus("Resumed", "#6ee7b7");
      }
    });
  });

  // Stop All
  stopBtn.addEventListener("click", () => {
    sendToTab({ action: "stopAutoPilot" }, () => {
      pauseBtn.textContent = "⏸ Pause";
      setStatus("Stopped", "#fca5a5");
    });
  });

  // 1-Click Copy Debug Log
  const copyLogBtn = document.getElementById("copyLogBtn");
  if (copyLogBtn) {
    copyLogBtn.addEventListener("click", () => {
      chrome.storage.local.get(["copilotDebugLogs"], (res) => {
        const logs = Array.isArray(res && res.copilotDebugLogs) ? res.copilotDebugLogs : [];
        if (logs.length === 0) {
          setStatus("Belum ada debug log tercatat.", "#94a3b8");
          return;
        }
        const header = `=== NetAcad Copilot v3.0 Debug Log (${providerSelect.value}/${modelSelect.value}) ===\n`;
        navigator.clipboard.writeText(header + logs.join("\n")).then(() => {
          setStatus(`Copied ${logs.length} log baris! Paste ke chat.`, "#6ee7b7");
        }).catch(() => {
          setStatus("Gagal copy ke clipboard.", "#fca5a5");
        });
      });
    });
  }

  const clearLogBtn = document.getElementById("clearLogBtn");
  if (clearLogBtn) {
    clearLogBtn.addEventListener("click", () => {
      chrome.storage.local.set({ copilotDebugLogs: [] }, () => {
        setStatus("Debug log dibersihkan.", "#94a3b8", 2000);
      });
    });
  }

  // Export utilities
  const exportMdBtn = document.getElementById("exportMdBtn");
  const exportJsonBtn = document.getElementById("exportJsonBtn");
  if (exportMdBtn) {
    exportMdBtn.addEventListener("click", () => {
      setStatus("Exporting Markdown...", "#94a3b8", 2000);
      sendToTab({ action: "exportCourseData", format: "markdown" });
    });
  }
  if (exportJsonBtn) {
    exportJsonBtn.addEventListener("click", () => {
      setStatus("Exporting JSON...", "#94a3b8", 2000);
      sendToTab({ action: "exportCourseData", format: "json" });
    });
  }
});
