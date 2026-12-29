function broadcastProcessPageToTab(tabId) {
  chrome.storage.sync.get(["showAnswers"], (result) => {
    const showAnswers = typeof result.showAnswers === "boolean" ? result.showAnswers : true;
    const msg = { action: "processPage", showAnswers };

    if (chrome.webNavigation) {
      chrome.webNavigation.getAllFrames({ tabId }, (frames) => {
        if (frames && frames.length > 0) {
          frames.forEach((frame) => {
            chrome.tabs.sendMessage(tabId, msg, { frameId: frame.frameId }, () => {
              void chrome.runtime.lastError;
            });
          });
        } else {
          chrome.tabs.sendMessage(tabId, msg, () => {
            void chrome.runtime.lastError;
          });
        }
      });
    } else {
      chrome.tabs.sendMessage(tabId, msg, () => {
        void chrome.runtime.lastError;
      });
    }
  });
}

chrome.commands.onCommand.addListener((command) => {
  if (command === "process-page-command") {
    console.log("Command received: process-page-command");
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length > 0 && tabs[0].id) {
        broadcastProcessPageToTab(tabs[0].id);
      }
    });
  }
});

// Track short-lived auto-close window for Lab/PDF resource tabs opened by Course Scroller
let autoCloseResourceState = { openerTabId: null, expiresAt: 0 };

// ── EXTREME-MODE SCROLLER & QUIZ AUTO-PILOT WATCHDOG ──
// Prevents Course Scroller OR Quiz Auto-Pilot from EVER dying silently when NetAcad reloads iframes (e.g. Q19 -> Q20)!
let watchdogState = {
  activeTabId: null,
  mode: null, // "scroller" | "quiz"
  idleStrikes: 0,
  timerId: null,
};

function stopScrollerWatchdog() {
  watchdogState.activeTabId = null;
  watchdogState.mode = null;
  watchdogState.idleStrikes = 0;
  if (watchdogState.timerId) {
    clearInterval(watchdogState.timerId);
    watchdogState.timerId = null;
  }
}

function startScrollerWatchdog(tabId, mode = "scroller") {
  if (!tabId) return;
  watchdogState.activeTabId = tabId;
  watchdogState.mode = mode;
  watchdogState.idleStrikes = 0;
  if (watchdogState.timerId) clearInterval(watchdogState.timerId);

  watchdogState.timerId = setInterval(() => {
    const targetTabId = watchdogState.activeTabId;
    const activeMode = watchdogState.mode;
    if (!targetTabId || !activeMode) {
      stopScrollerWatchdog();
      return;
    }

    if (!chrome.webNavigation || typeof chrome.webNavigation.getAllFrames !== "function") return;
    chrome.webNavigation.getAllFrames({ tabId: targetTabId }, (frames) => {
      if (chrome.runtime.lastError || !frames || frames.length === 0) {
        stopScrollerWatchdog();
        return;
      }

      let pending = frames.length;
      let anyRunning = false;
      let anyPaused = false;
      let contentFrameId = null;

      frames.forEach((frame) => {
        chrome.tabs.sendMessage(targetTabId, { action: "getStatus" }, { frameId: frame.frameId }, (res) => {
          void chrome.runtime.lastError;
          if (res) {
            if (res.isScrollRunning || res.isAutoRunning) anyRunning = true;
            if (res.isPaused) anyPaused = true;
            if (res.hasAppRoot) contentFrameId = frame.frameId;
          }
          pending--;
          if (pending === 0) {
            if (anyRunning || anyPaused) {
              watchdogState.idleStrikes = 0;
              return;
            }
            watchdogState.idleStrikes++;
            console.log(`NetAcad Watchdog (${activeMode}): No active runner detected (strike ${watchdogState.idleStrikes}/3).`);
            if (contentFrameId !== null) {
              const reviveMsg = activeMode === "quiz"
                ? { action: "processPage", showAnswers: true }
                : { action: "runCourseScroller" };
              chrome.tabs.sendMessage(targetTabId, reviveMsg, { frameId: contentFrameId }, () => {
                void chrome.runtime.lastError;
              });
              watchdogState.idleStrikes = 0;
            } else if (activeMode === "scroller" && watchdogState.idleStrikes >= 3) {
              // Read persisted scrollerVisitedTopics so Watchdog NEVER jumps back to already-visited stuck quizzes (e.g. STP <-> SLAAC ping-pong)!
              chrome.storage.local.get(["scrollerVisitedTopics"], (st) => {
                const visited = Array.isArray(st && st.scrollerVisitedTopics) ? st.scrollerVisitedTopics : [];
                chrome.tabs.sendMessage(targetTabId, { action: "performTopFrameToCAdvance", visitedTopics: visited }, { frameId: 0 }, (navRes) => {
                  void chrome.runtime.lastError;
                  if (navRes && navRes.hasToC && !navRes.navigated) {
                    console.log("NetAcad Watchdog: All topics completed — stopping watchdog.");
                    stopScrollerWatchdog();
                  }
                });
              });
              watchdogState.idleStrikes = 0;
            }
          }
        });
      });
    });
  }, 8000);
}

// Stop watchdog if user closes the tab or manually reloads the top NetAcad page
if (chrome.tabs && chrome.tabs.onRemoved) {
  chrome.tabs.onRemoved.addListener((closedTabId) => {
    if (closedTabId === watchdogState.activeTabId) stopScrollerWatchdog();
  });
}
if (chrome.webNavigation && chrome.webNavigation.onCommitted) {
  chrome.webNavigation.onCommitted.addListener((details) => {
    if (details.tabId === watchdogState.activeTabId && details.frameId === 0 && details.transitionType === "reload") {
      console.log("NetAcad Watchdog: Manual top-frame reload detected — stopping watchdog.");
      stopScrollerWatchdog();
      chrome.storage.local.set({ courseScrollerAutoResume: false, quizAutoPilotAutoResume: false });
    }
  });
}

if (chrome.tabs && chrome.tabs.onCreated) {
  chrome.tabs.onCreated.addListener((tab) => {
    if (
      autoCloseResourceState.openerTabId &&
      Date.now() <= autoCloseResourceState.expiresAt &&
      tab.openerTabId === autoCloseResourceState.openerTabId &&
      tab.id !== autoCloseResourceState.openerTabId
    ) {
      const openerId = autoCloseResourceState.openerTabId;
      const spawnedTabId = tab.id;
      // Immediately keep focus on the NetAcad course tab so Course Scroller doesn't stall
      chrome.tabs.update(openerId, { active: true }, () => {
        void chrome.runtime.lastError;
      });
      // Close the spawned Lab/PDF tab shortly after so completion registers without tab clutter
      setTimeout(() => {
        chrome.tabs.remove(spawnedTabId, () => {
          void chrome.runtime.lastError;
        });
      }, 350);
    }
  });
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request && request.action === "setScrollerWatchdog") {
    const tabId = sender.tab && sender.tab.id;
    if (request.enabled && tabId) {
      startScrollerWatchdog(tabId, request.mode || "scroller");
      sendResponse({ success: true });
    } else {
      stopScrollerWatchdog();
      sendResponse({ success: true });
    }
    return true;
  }

  if (request && request.action === "armAutoCloseResourceTabs") {
    const tabId = sender.tab && sender.tab.id;
    const durationMs = typeof request.durationMs === "number" ? request.durationMs : 4000;
    if (tabId && durationMs > 0) {
      autoCloseResourceState = { openerTabId: tabId, expiresAt: Date.now() + durationMs };
      sendResponse({ success: true });
    } else {
      autoCloseResourceState = { openerTabId: null, expiresAt: 0 };
      sendResponse({ success: false });
    }
    return true;
  }

  if (request && request.action === "advanceTopFrameToC") {
    const tabId = sender.tab && sender.tab.id;
    if (!tabId) {
      sendResponse({ navigated: false, hasToC: false });
      return false;
    }
    chrome.tabs.sendMessage(
      tabId,
      { action: "performTopFrameToCAdvance", visitedTopics: request.visitedTopics || [] },
      { frameId: 0 },
      (res) => {
        if (chrome.runtime.lastError || !res) {
          sendResponse({ navigated: false, hasToC: false });
        } else {
          sendResponse(res);
        }
      }
    );
    return true;
  }

  if (request && request.action === "broadcastProcessPage") {
    const tabId = sender.tab && sender.tab.id;
    if (tabId) {
      broadcastProcessPageToTab(tabId);
      sendResponse({ success: true });
    } else {
      sendResponse({ success: false, error: "No tab ID" });
    }
    return true;
  }

  // Capture the active tab's visible viewport as a JPEG screenshot so Vision AI sees exhibits, SVGs, topologies, and tables directly!
  if (request && request.action === "captureTabScreenshot") {
    const windowId = sender.tab && typeof sender.tab.windowId === "number" ? sender.tab.windowId : null;
    chrome.tabs.captureVisibleTab(windowId, { format: "jpeg", quality: 82 }, (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        sendResponse({ ok: false, error: chrome.runtime.lastError ? chrome.runtime.lastError.message : "Capture failed" });
        return;
      }
      const b64 = dataUrl.split(",")[1];
      if (!b64) {
        sendResponse({ ok: false, error: "Empty screenshot data" });
        return;
      }
      sendResponse({ ok: true, mimeType: "image/jpeg", data: b64 });
    });
    return true;
  }

  // Proxy binary image fetch as base64 data for multimodal AI (bypasses canvas CORS taint)
  if (request && request.action === "proxyFetchImageBase64") {
    const { url } = request;
    if (!url || typeof url !== "string") {
      sendResponse({ ok: false, error: "Missing URL" });
      return false;
    }
    fetch(url)
      .then(async (res) => {
        if (!res.ok) {
          sendResponse({ ok: false, status: res.status });
          return;
        }
        const mimeType = res.headers.get("content-type") || "image/png";
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = "";
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
        }
        const data = btoa(binary);
        sendResponse({ ok: true, mimeType: mimeType.split(";")[0].trim(), data });
      })
      .catch((err) => {
        sendResponse({ ok: false, error: err ? err.message : String(err) });
      });
    return true;
  }

  // Proxy AI API fetch requests from content scripts to bypass page CSP/CORS restrictions
  if (request && request.action === "proxyFetch") {
    const { url, method = "POST", headers = {}, body } = request;
    if (!url || typeof url !== "string") {
      sendResponse({ ok: false, status: 0, text: "", error: "Missing URL for proxyFetch" });
      return false;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 11000);

    fetch(url, {
      method,
      headers,
      body: typeof body === "string" ? body : (body ? JSON.stringify(body) : undefined),
      signal: controller.signal,
    })
      .then(async (response) => {
        clearTimeout(timeoutId);
        const text = await response.text();
        sendResponse({ ok: response.ok, status: response.status, text });
      })
      .catch((err) => {
        clearTimeout(timeoutId);
        const msg = err && err.name === "AbortError" ? "API request timed out (11s)" : (err ? err.message : String(err));
        sendResponse({ ok: false, status: 504, text: "", error: msg });
      });

    return true; // keep message channel open for async response
  }

  return false;
});
