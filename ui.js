function getShadowRoots(root = document) {
  const shadowRoots = [];
  function traverse(node) {
    if (!node) return;
    if (node.shadowRoot) {
      shadowRoots.push(node.shadowRoot);
      traverse(node.shadowRoot);
    }
    const children = node.children || [];
    for (let i = 0; i < children.length; i++) {
      traverse(children[i]);
    }
  }
  traverse(root);
  return shadowRoots;
}

function buildAnswerNode(labelText, answers) {
  const wrapper = document.createDocumentFragment();
  const label = document.createElement("b");
  label.textContent = labelText;
  wrapper.appendChild(label);

  if (answers.length === 1) {
    wrapper.appendChild(document.createTextNode(" " + answers[0]));
  } else {
    answers.forEach((ans) => {
      wrapper.appendChild(document.createElement("br"));
      wrapper.appendChild(document.createTextNode("- " + ans));
    });
  }
  return wrapper;
}

function createAiAssistantUI(uiContainerId, index) {
  const uiContainer = document.createElement("div");
  uiContainer.id = uiContainerId;
  uiContainer.className = "netacad-ai-assistant-ui";
  Object.assign(uiContainer.style, {
    marginTop: "12px",
    marginBottom: "12px",
    padding: "16px",
    border: "1px solid #d8e1e9",
    borderRadius: "14px",
    backgroundColor: "#ffffff",
    color: "#10243e",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    fontSize: "13px",
    boxShadow: "0 1px 2px rgba(7, 28, 51, 0.05), 0 10px 24px rgba(7, 28, 51, 0.05)",
  });

  const headerDiv = document.createElement("div");
  Object.assign(headerDiv.style, {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: "10px",
  });

  const headerLeft = document.createElement("div");
  Object.assign(headerLeft.style, {
    display: "flex",
    alignItems: "center",
    gap: "8px",
  });

  const aiTile = document.createElement("div");
  aiTile.textContent = "AI";
  Object.assign(aiTile.style, {
    width: "30px",
    height: "30px",
    borderRadius: "8px",
    backgroundColor: "#071c33",
    color: "#ffffff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: "700",
    fontSize: "12px",
    letterSpacing: "-0.01em",
    flexShrink: "0",
  });

  const titleElement = document.createElement("span");
  titleElement.textContent = "AI Assistant";
  Object.assign(titleElement.style, {
    fontWeight: "650",
    color: "#071c33",
    fontSize: "13px",
  });

  headerLeft.appendChild(aiTile);
  headerLeft.appendChild(titleElement);

  const headerRight = document.createElement("div");
  Object.assign(headerRight.style, {
    display: "flex",
    alignItems: "center",
    gap: "8px",
  });

  const badge = document.createElement("span");
  badge.className = "ai-status-badge";
  badge.textContent = "Working";
  Object.assign(badge.style, {
    fontSize: "11px",
    padding: "2px 8px",
    borderRadius: "4px",
    backgroundColor: "#f4f4f4",
    color: "#525252",
    border: "1px solid #d8d8d8",
    transition: "background-color 200ms, color 200ms, border-color 200ms",
  });

  const toggleBtn = document.createElement("button");
  toggleBtn.className = "ai-toggle-btn";
  toggleBtn.textContent = "▼";
  toggleBtn.title = "Collapse / Expand AI Panel";
  toggleBtn.setAttribute("aria-label", "Collapse or expand answer panel");
  toggleBtn.setAttribute("aria-expanded", "true");
  Object.assign(toggleBtn.style, {
    background: "none",
    border: "none",
    color: "#52677d",
    cursor: "pointer",
    fontSize: "12px",
    padding: "0 4px",
    lineHeight: "1",
  });

  headerRight.appendChild(badge);
  headerRight.appendChild(toggleBtn);
  headerDiv.appendChild(headerLeft);
  headerDiv.appendChild(headerRight);
  uiContainer.appendChild(headerDiv);

  const runningBanner = document.createElement("div");
  runningBanner.className = "ai-running-banner";
  runningBanner.style.display = "none";
  runningBanner.innerHTML = `<span class="netacad-running-dot"></span> Quiz Auto-Pilot is Running... Please do not switch or close this tab!`;
  uiContainer.appendChild(runningBanner);

  const aiAnswerDisplay = document.createElement("div");
  aiAnswerDisplay.className = "ai-answer-display";
  aiAnswerDisplay.setAttribute("aria-live", "polite");
  Object.assign(aiAnswerDisplay.style, {
    margin: "10px 0",
    padding: "12px",
    backgroundColor: "#f2f7fa",
    borderRadius: "10px",
    border: "1px solid #dce8ef",
    lineHeight: "1.5",
    wordBreak: "break-word",
    color: "#10243e",
    maxHeight: "160px",
    overflowY: "auto",
    fontSize: "12px",
  });
  aiAnswerDisplay.textContent = "Waiting for an answer.";
  uiContainer.appendChild(aiAnswerDisplay);

  const btnRow = document.createElement("div");
  Object.assign(btnRow.style, {
    display: "flex",
    gap: "8px",
    marginTop: "10px",
  });

  let isCollapsed = false;
  toggleBtn.addEventListener("click", () => {
    isCollapsed = !isCollapsed;
    aiAnswerDisplay.style.display = isCollapsed ? "none" : "block";
    btnRow.style.display = isCollapsed ? "none" : "flex";
    toggleBtn.textContent = isCollapsed ? "▲" : "▼";
    toggleBtn.setAttribute("aria-expanded", String(!isCollapsed));
    uiContainer.style.marginBottom = isCollapsed ? "4px" : "12px";
  });

  const refreshButton = document.createElement("button");
  refreshButton.className = "ai-refresh-button";
  refreshButton.textContent = "Refresh";
  Object.assign(refreshButton.style, {
    height: "30px",
    padding: "0 12px",
    border: "1px solid #0875a6",
    borderRadius: "8px",
    backgroundColor: "#0875a6",
    color: "#ffffff",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "600",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    boxSizing: "border-box",
    transition: "background-color 0.15s, border-color 0.15s",
  });
  refreshButton.addEventListener("mouseover", () => {
    if (!refreshButton.disabled) refreshButton.style.backgroundColor = "#065e87";
  });
  refreshButton.addEventListener("mouseout", () => {
    if (!refreshButton.disabled) refreshButton.style.backgroundColor = "#0875a6";
  });

  const autoSelectButton = document.createElement("button");
  autoSelectButton.className = "ai-autoselect-button";
  autoSelectButton.textContent = "Auto-Select";
  Object.assign(autoSelectButton.style, {
    height: "30px",
    padding: "0 12px",
    border: "1px solid #071c33",
    borderRadius: "8px",
    backgroundColor: "#071c33",
    color: "#ffffff",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "600",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    boxSizing: "border-box",
    transition: "background-color 0.15s, border-color 0.15s",
  });
  autoSelectButton.addEventListener("mouseover", () => {
    if (!autoSelectButton.disabled) autoSelectButton.style.backgroundColor = "#0a294d";
  });
  autoSelectButton.addEventListener("mouseout", () => {
    if (!autoSelectButton.disabled) autoSelectButton.style.backgroundColor = "#071c33";
  });

  const copyButton = document.createElement("button");
  copyButton.className = "ai-copy-button";
  copyButton.textContent = "Copy";
  Object.assign(copyButton.style, {
    height: "30px",
    padding: "0 12px",
    border: "1px solid #d8e1e9",
    borderRadius: "8px",
    backgroundColor: "#ffffff",
    color: "#10243e",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "600",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    boxSizing: "border-box",
    transition: "background-color 0.15s, border-color 0.15s",
  });
  copyButton.addEventListener("mouseover", () => {
    if (!copyButton.disabled) copyButton.style.backgroundColor = "#f8fafc";
  });
  copyButton.addEventListener("mouseout", () => {
    if (!copyButton.disabled) copyButton.style.backgroundColor = "#ffffff";
  });

  btnRow.appendChild(refreshButton);
  btnRow.appendChild(autoSelectButton);
  btnRow.appendChild(copyButton);
  uiContainer.appendChild(btnRow);

  return { uiContainer, aiAnswerDisplay, refreshButton, autoSelectButton, copyButton, badge };
}

// --- Extract visible exhibit / topology images near the active question as Base64 for Vision AI ---
// Also captures a real tab screenshot when the question references an exhibit/topology/diagram/figure
// so Vision AI can see SVGs, canvases, tables, and diagrams with 100% reliability!
async function extractQuestionImagesAsBase64(mcqViewElement, questionText = "") {
  const results = [];
  try {
    const appRoot = document.querySelector("app-root");
    const pageView = appRoot?.shadowRoot?.querySelector("page-view");
    const roots = [];
    if (mcqViewElement) {
      if (mcqViewElement.shadowRoot) roots.push(mcqViewElement.shadowRoot);
      roots.push(...getShadowRoots(mcqViewElement));
    }
    if (pageView) {
      if (pageView.shadowRoot) roots.push(pageView.shadowRoot);
      roots.push(...getShadowRoots(pageView));
    }

    const seenSrc = new Set();
    const imgEls = [];
    for (const root of roots) {
      try {
        root.querySelectorAll("img").forEach((img) => {
          if (!img.src || seenSrc.has(img.src)) return;
          if (img.offsetParent === null) return; // skip hidden tabs (e.g., inactive Topology tabs)
          const rect = img.getBoundingClientRect();
          // Skip tiny icons/banners; keep actual exhibit/topology diagrams (>= 120x80)
          if (rect.width < 120 || rect.height < 80) return;
          seenSrc.add(img.src);
          imgEls.push(img);
        });
      } catch (_) {}
    }

    for (const img of imgEls.slice(0, 2)) {
      let encoded = null;
      // 1. Try fast local canvas draw (works for same-origin / data URLs)
      try {
        if (img.complete && img.naturalWidth > 0) {
          const maxW = 1024;
          const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.naturalWidth * scale);
          canvas.height = Math.round(img.naturalHeight * scale);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          const b64 = dataUrl.split(",")[1];
          if (b64) encoded = { mimeType: "image/jpeg", data: b64 };
        }
      } catch (_) {}

      // 2. Fallback: fetch via background service worker (bypasses CORS canvas taint)
      if (!encoded && img.src && img.src.startsWith("http") && typeof chrome !== "undefined" && chrome.runtime) {
        encoded = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ action: "proxyFetchImageBase64", url: img.src }, (res) => {
            if (chrome.runtime.lastError || !res || !res.ok || !res.data) resolve(null);
            else resolve({ mimeType: res.mimeType || "image/png", data: res.data });
          });
        });
      }

      if (encoded) results.push(encoded);
    }

    // 3. Smart Vision Screenshot: ONLY capture tab screenshot when the question actually references
    // a visual exhibit/topology/diagram/figure/table OR when a visible diagram image/SVG exists!
    // (Avoids wasting Vision tokens & hitting Gemini 429 rate limits on pure text-only questions.)
    const needsVisualContext =
      /\b(exhibit|topology|diagram|graphic|figure|shown|refer to|image|table|output|screenshot|picture|chart)\b/i.test(questionText || "");
    if ((needsVisualContext || imgEls.length > 0) && typeof chrome !== "undefined" && chrome.runtime) {
      if (needsVisualContext && imgEls.length > 0) {
        try {
          imgEls[0].scrollIntoView({ behavior: "instant", block: "center" });
          await new Promise((r) => setTimeout(r, 150));
        } catch (_) {}
      }
      const shot = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ action: "captureTabScreenshot" }, (res) => {
          if (chrome.runtime.lastError || !res || !res.ok || !res.data) resolve(null);
          else resolve({ mimeType: res.mimeType || "image/jpeg", data: res.data });
        });
      });
      if (shot) {
        results.unshift(shot);
      }
    }
  } catch (err) {
    console.debug("NetAcad UI: extractQuestionImagesAsBase64 error:", err);
  }
  return results.slice(0, 2);
}

function zoomOutExtractContext(element, promptText) {
  const codeSnippets = [];

  const allRoots = [
    element ? element.shadowRoot : null,
    element && element.getRootNode ? element.getRootNode() : null,
    ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : []),
    document,
  ].filter((r) => r && r instanceof Node);

  allRoots.forEach((root) => {
    const codeSelectors = [
      "pre",
      "code",
      "[class*='code']",
      "[class*='snippet']",
      "[class*='terminal']",
      "[class*='editor']",
      "[class*='syntax']",
      ".code-block",
      ".syntax-highlighter",
      ".formatted-code",
      "table",
      "textarea",
      "figure",
    ].join(", ");

    const elements = Array.from(root.querySelectorAll(codeSelectors));
    elements.forEach((el) => {
      // Ignore AI Assistant panel and MCQ choice options
      if (el.closest && (el.closest(".ai-assistant-panel") || el.closest(".mcq__item") || el.closest("mat-radio-button") || el.closest("mat-checkbox"))) {
        return;
      }

      const text = (el.innerText || el.textContent || "").trim();
      const isCodeLike =
        text.includes("\n") ||
        /\b(class|def|return|print|import|from|if|else|elif|for|while|try|except|pass|var|let|const|function|issubclass)\b/.test(text) ||
        /[\{\}\(\)\[\];\=]/.test(text);

      if (text.length > 5 && isCodeLike && !promptText.includes(text) && !codeSnippets.some((s) => s.includes(text) || text.includes(s))) {
        codeSnippets.push(text);
      }
    });

    const imgEls = Array.from(root.querySelectorAll("img[alt]"));
    imgEls.forEach((img) => {
      const alt = (img.getAttribute("alt") || "").trim();
      if (alt && alt.length > 3 && !promptText.includes(alt) && !codeSnippets.includes(`[Image Description: ${alt}]`)) {
        codeSnippets.push(`[Image Description: ${alt}]`);
      }
    });
  });

  return codeSnippets;
}

function extractQuestionAndAnswers(mcqViewElement, index) {
  let questionText = "Question text not found";
  let answerElements = [];
  let questionTextElement = null;

  try {
    if (mcqViewElement && mcqViewElement.shadowRoot) {
      const baseView = mcqViewElement.shadowRoot.querySelector('base-view[type="component"]');
      const root = (baseView && baseView.shadowRoot) ? baseView.shadowRoot : mcqViewElement.shadowRoot;

      questionTextElement =
        root.querySelector("div.component__body-inner.mcq__body-inner") ||
        root.querySelector("div.component__body") ||
        root.querySelector(".mcq__prompt") ||
        root.querySelector(".prompt");

      let promptText = "";
      if (questionTextElement) {
        promptText = questionTextElement.innerText.trim();
      } else {
        // Tighter fallback: search only elements with semantic content classes,
        // excluding option/button/nav elements that are not the question prompt.
        const FALLBACK_SELECTORS = [
          ".component__body-inner",
          ".component__body",
          ".mcq__body",
          "[class*='prompt']",
          "[class*='question']",
          "[class*='body']",
          "p",
        ];
        const EXCLUDE_CLOSEST = ".mcq__item, .component__option, .objectMatching-option-item, button, nav, header, aside, .netacad-ai-assistant-ui";

        for (const sel of FALLBACK_SELECTORS) {
          const candidates = Array.from(root.querySelectorAll(sel));
          for (const el of candidates) {
            // Skip if inside an option, button, nav, or our own AI panel
            if (typeof el.closest === "function" && el.closest(EXCLUDE_CLOSEST)) continue;
            const text = (el.innerText || "").trim();
            if (text.length > 25 && text.length < 2000) {
              promptText = text;
              questionTextElement = el;
              break;
            }
          }
          if (promptText) break;
        }
      }

      // Zoom out search scope to extract all code blocks, syntax highlighters & context across document & shadow DOMs
      const codeSnippets = zoomOutExtractContext(mcqViewElement, promptText);

      if (codeSnippets.length > 0) {
        questionText = `${promptText}\n\nCode / Context:\n${codeSnippets.join("\n\n")}`;
      } else {
        questionText = promptText || "Question text not found";
      }

      answerElements = mcqViewElement.shadowRoot.querySelectorAll(".mcq__item-label.js-item-label, .mcq__item, label");
      if (answerElements.length === 0 && baseView && baseView.shadowRoot) {
        answerElements = baseView.shadowRoot.querySelectorAll(".mcq__item-label.js-item-label, .mcq__item, label");
      }
    } else {
      questionText = "Error: MCQ View element not accessible.";
    }
  } catch (e) {
    console.error(`NetAcad UI: Error extracting Q&A for question ${index + 1}:`, e);
    questionText = `Error extracting data. Check console.`;
  }
  console.debug(`NetAcad UI: Q${index + 1} extracted — "${questionText.slice(0, 60).replace(/\n/g, " ")}..." | ${answerElements.length} answer elements`);
  return { questionText, answerElements, questionTextElement };
}

function extractMatchingQuestion(omvElement, index) {
  let questionText = "Question text not found";
  let categories = [];
  let options = [];
  let questionTextElement = null;

  try {
    if (!omvElement || !omvElement.shadowRoot) {
      return { questionText: "Error: object-matching-view shadowRoot missing.", categories, options, questionTextElement };
    }
    const sr = omvElement.shadowRoot;
    const baseView = sr.querySelector('base-view[type="component"]');
    const root = (baseView && baseView.shadowRoot) ? baseView.shadowRoot : sr;

    questionTextElement =
      root.querySelector("div.component__body-inner") ||
      root.querySelector(".objectMatching__prompt") ||
      root.querySelector(".prompt") ||
      sr.querySelector(".objectMatching__title") ||
      sr.querySelector(".component__title");

    if (questionTextElement) questionText = questionTextElement.innerText.trim();

    const categoryEls = Array.from(
      sr.querySelectorAll(".objectMatching-category-item, .objectMatching__category-item, .category-item, [class*='category']")
    );

    categoryEls.forEach((btn, i) => {
      const textEl = btn.querySelector(
        ".category-item-text, [class*='text']:not([class*='number']):not([class*='letter'])"
      ) || btn;

      let rawLetter = "";
      const numEl = btn.querySelector(
        ".category-item-number, .category-number, .category-letter, " +
        "[class*='number'], [class*='letter'], [class*='circle']"
      );
      if (numEl) {
        rawLetter = numEl.innerText.trim();
      }

      rawLetter = rawLetter.replace(/[^A-Za-z0-9]/g, "").trim();

      if (!rawLetter || rawLetter.length > 2) {
        const leaves = Array.from(btn.querySelectorAll("*")).filter(
          (el) => el.children.length === 0 && /^[A-Z]$/i.test((el.innerText || "").trim())
        );
        rawLetter = leaves.length > 0 ? leaves[0].innerText.trim().toUpperCase() : String.fromCharCode(65 + i);
      }

      const letter = rawLetter.toUpperCase();
      const text = textEl.innerText.trim();

      if (text && !categories.some((c) => c.letter === letter)) {
        categories.push({ text, letter, element: btn });
      }
    });

    const optionEls = Array.from(
      sr.querySelectorAll(".objectMatching-option-item, .objectMatching__option-item, .option-item, [class*='option']")
    );

    optionEls.forEach((btn) => {
      const text = btn.innerText.trim();
      if (text && !options.some((o) => o.text === text)) {
        options.push({ text, element: btn });
      }
    });
  } catch (e) {
    console.error(`NetAcad UI: Error extracting matching Q ${index + 1}:`, e);
    questionText = "Error extracting matching data. Check console.";
  }
  return { questionText, categories, options, questionTextElement };
}

function processAnswerElements(answerElements, index) {
  const answerTexts = [];
  const seen = new Set();
  answerElements.forEach((answer) => {
    const ansText = (answer.innerText || "")
      .replace(/\s*\b\d+\s+of\s+\d+\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    if (ansText && !seen.has(ansText)) {
      seen.add(ansText);
      answerTexts.push(ansText);
    }
  });
  return answerTexts;
}

/**
 * Infer the question input type from the MCQ DOM element.
 * Returns "MCQ_MULTIPLE" if checkboxes are found, "MCQ_SINGLE" otherwise.
 */
function detectMcqInputType(mcqViewElement) {
  if (!mcqViewElement) return "MCQ_SINGLE";
  try {
    const sr = mcqViewElement.shadowRoot;
    const baseView = sr ? sr.querySelector('base-view[type="component"]') : null;
    const searchRoots = [
      sr,
      baseView && baseView.shadowRoot ? baseView.shadowRoot : null,
    ].filter(Boolean);

    for (const root of searchRoots) {
      const checkboxes = root.querySelectorAll(
        "mat-checkbox, input[type='checkbox']"
      );
      if (checkboxes.length > 0) return "MCQ_MULTIPLE";
      const radios = root.querySelectorAll(
        "mat-radio-button, input[type='radio']"
      );
      if (radios.length > 0) return "MCQ_SINGLE";
    }
  } catch (_) {}
  return "MCQ_SINGLE";
}


function dispatchFullClickSequence(targetElement) {
  if (!targetElement) return;
  try {
    const opts = { bubbles: true, cancelable: true, view: window, buttons: 1 };
    targetElement.dispatchEvent(new PointerEvent("pointerdown", opts));
    targetElement.dispatchEvent(new MouseEvent("mousedown", opts));
    if (typeof targetElement.focus === "function") targetElement.focus();
    targetElement.dispatchEvent(new MouseEvent("mouseup", opts));
    targetElement.dispatchEvent(new PointerEvent("pointerup", opts));
    // NOTE: .click() ALREADY dispatches a bubbling MouseEvent('click')!
    // Firing a second dispatchEvent(new MouseEvent('click')) immediately toggles checkboxes/accordions back OFF!
    targetElement.click();
  } catch (err) {
    try {
      targetElement.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    } catch (_) {}
  }
}

function findExactMatchingElements(sr, categoryLetter, targetOptionText) {
  let exactCategoryNode = null;
  let exactCategoryClickTarget = null;
  let exactOptionNode = null;
  let exactOptionClickTarget = null;

  const catCards = Array.from(
    sr.querySelectorAll(".objectMatching-category-item, .objectMatching__category-item, .category-item, [class*='category']")
  );

  for (const catCard of catCards) {
    const letterCircleNode = catCard.querySelector(
      ".category-item-number, .category-number, [class*='number'], [class*='letter'], [class*='circle'], .circle"
    );
    const textStr = (letterCircleNode ? letterCircleNode.innerText : catCard.innerText || "").trim().toUpperCase();

    if (textStr === categoryLetter || textStr.startsWith(categoryLetter) || catCard.dataset?.id === categoryLetter) {
      exactCategoryNode = catCard;
      exactCategoryClickTarget = letterCircleNode || catCard;
      break;
    }
  }

  if (!exactCategoryNode) {
    const allEls = Array.from(sr.querySelectorAll("*"));
    const catCircleEl = allEls.find((el) => {
      const txt = (el.innerText || "").trim().toUpperCase();
      return txt === categoryLetter && el.children.length === 0;
    });
    if (catCircleEl) {
      exactCategoryClickTarget = catCircleEl;
      exactCategoryNode = catCircleEl.closest("[class*='category']") || catCircleEl.parentElement || catCircleEl;
    }
  }

  const optCards = Array.from(
    sr.querySelectorAll(".objectMatching-option-item, .objectMatching__option-item, .option-item, [class*='option']")
  );

  for (const optCard of optCards) {
    const fullText = (optCard.innerText || "").trim().toLowerCase();
    if (!fullText) continue;

    const isExact = fullText === targetOptionText;
    const isPrefix = fullText.startsWith(targetOptionText);
    const isContained = fullText.length >= 6 && targetOptionText.includes(fullText);

    if (isExact || isPrefix || isContained) {
      exactOptionNode = optCard;
      const circleNode = optCard.querySelector(
        ".option-item-circle, .option-circle, .option-target, " +
        "[class*='circle'], [class*='target']"
      );
      exactOptionClickTarget = circleNode || optCard;
      break;
    }
  }

  if (!exactOptionNode) {
    const candidates = Array.from(sr.querySelectorAll("div, p, span, button, label"));
    for (const el of candidates) {
      const txt = (el.innerText || "").trim().toLowerCase();
      if (!txt) continue;
      const isExact = txt === targetOptionText;
      const isPrefix = txt.startsWith(targetOptionText);
      const isContained = txt.length >= 6 && targetOptionText.includes(txt);
      if (isExact || isPrefix || isContained) {
        exactOptionNode = el.closest("[class*='option']") || el.parentElement || el;
        const circleNode = exactOptionNode.querySelector(
          ".option-item-circle, .option-circle, .option-target, [class*='circle'], [class*='target']"
        );
        exactOptionClickTarget = circleNode || exactOptionNode;
        break;
      }
    }
  }

  return { exactCategoryNode, exactCategoryClickTarget, exactOptionNode, exactOptionClickTarget };
}

async function processMatchingPairsSequentially(sr, pairs) {
  for (const pair of pairs) {
    const parts = pair.split(":");
    if (parts.length < 2) continue;

    const categoryLetter = parts[0].trim().toUpperCase();
    const targetOptionText = parts.slice(1).join(":").trim().toLowerCase();

    const { exactCategoryNode, exactCategoryClickTarget, exactOptionNode, exactOptionClickTarget } =
      findExactMatchingElements(sr, categoryLetter, targetOptionText);

    if (exactCategoryClickTarget && exactOptionClickTarget) {
      console.debug(`NetAcad AutoAnswer: Exact DOM match '${categoryLetter}' → '${targetOptionText}'`);

      // --- Click category circle ---
      dispatchFullClickSequence(exactCategoryClickTarget);
      if (exactCategoryNode && exactCategoryNode !== exactCategoryClickTarget) {
        dispatchFullClickSequence(exactCategoryNode);
      }
      exactCategoryNode.style.outline = "2px solid #38bdf8";

      await new Promise((res) => setTimeout(res, 350));

      // --- Click option ---
      dispatchFullClickSequence(exactOptionClickTarget);
      if (exactOptionNode && exactOptionNode !== exactOptionClickTarget) {
        dispatchFullClickSequence(exactOptionNode);
      }

      await new Promise((res) => setTimeout(res, 400));

      // --- Verify the connection was registered ---
      const connectedSignals = ["is-connected", "selected", "matched", "active", "correct", "answered"];
      const isConnected =
        connectedSignals.some((cls) => exactCategoryNode.classList.contains(cls) || exactOptionNode.classList.contains(cls)) ||
        exactCategoryNode.getAttribute("aria-pressed") === "true" ||
        exactOptionNode.getAttribute("aria-pressed") === "true" ||
        exactCategoryNode.getAttribute("aria-selected") === "true" ||
        exactOptionNode.getAttribute("aria-selected") === "true";

      if (!isConnected) {
        console.debug(`NetAcad AutoAnswer: No connection signal detected for '${categoryLetter}'; retrying...`);
        await new Promise((res) => setTimeout(res, 500));
        dispatchFullClickSequence(exactCategoryClickTarget);
        await new Promise((res) => setTimeout(res, 400));
        dispatchFullClickSequence(exactOptionClickTarget);
        await new Promise((res) => setTimeout(res, 400));
      }

      exactOptionNode.style.outline = "2px solid #10b981";
      exactCategoryNode.style.outline = "2px solid #10b981";
      exactOptionNode.style.backgroundColor = "rgba(16, 185, 129, 0.15)";
      exactCategoryNode.style.backgroundColor = "rgba(16, 185, 129, 0.15)";

      await new Promise((res) => setTimeout(res, 200));
    } else {
      console.warn(
        `NetAcad AutoAnswer: Could not find DOM targets for '${categoryLetter}' → '${targetOptionText}'` +
        ` | categoryFound=${!!exactCategoryClickTarget} | optionFound=${!!exactOptionClickTarget}`
      );
    }
  }
}

// --- Interactive "Check" / Flipcard Button Clicker Feature ---
function autoClickAllCheckButtonsOnPage() {
  const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
  let clickedCount = 0;

  roots.forEach((root) => {
    const candidateBtns = Array.from(
      root.querySelectorAll("button, input[type='button'], mat-button, .flip-card, [class*='check'], [class*='flip'], [class*='reveal'], [class*='card']")
    );

    candidateBtns.forEach((btn) => {
      try {
        const text = (btn.innerText || btn.value || btn.getAttribute("aria-label") || btn.title || "").trim().toLowerCase();
        const isNavBtn = text.includes("next") || text.includes("prev") || text.includes("submit my assessment") || text.includes("lanjut");

        if (isNavBtn || btn.disabled || btn.offsetParent === null) return;

        const isCheckTarget =
          text === "check" ||
          text === "check answer" ||
          text === "check answers" ||
          text === "show answer" ||
          text === "show me" ||
          text === "flip" ||
          text === "reveal" ||
          text === "verify" ||
          text === "periksa" ||
          text === "jawab" ||
          text.includes("check") ||
          text.includes("show me") ||
          text.includes("flip") ||
          btn.classList.contains("flip-card") ||
          btn.classList.contains("check-btn");

        if (isCheckTarget) {
          dispatchFullClickSequence(btn);
          clickedCount++;
          console.debug(`NetAcad AutoAnswer: Clicked interactive check/flipcard button ("${text}")`);
        }
      } catch (err) {
        console.error("NetAcad UI: Error clicking check button:", err);
      }
    });
  });

  return clickedCount;
}

// --- NetAcad Interactive Component & Lab/PDF Resource Completer ---
// Scoped strictly inside `page-view` -> `article-view` -> `block-view` so it never clicks sidebar/header navigation.
function autoInteractWithPageComponents() {
  let interactedCount = 0;
  try {
    const appRoot = document.querySelector("app-root");
    const pageView = appRoot?.shadowRoot?.querySelector("page-view");
    if (!pageView?.shadowRoot) return 0;

    const blockViews = [];
    pageView.shadowRoot.querySelectorAll("article-view").forEach((av) => {
      if (av.shadowRoot) {
        av.shadowRoot.querySelectorAll("block-view").forEach((bv) => blockViews.push(bv));
      }
    });

    const SKIP_TEXT_RE = /\b(next|prev|previous|submit|skip|reset|back|close|cancel|lanjut|kembali)\b/i;

    for (const bv of blockViews) {
      if (!bv.shadowRoot) continue;
      // Skip quiz blocks — those are handled by the AI quiz solver
      if (bv.shadowRoot.querySelector("mcq-view, object-matching-view, fill-blank-view")) continue;

      const blockRoots = [bv.shadowRoot, ...getShadowRoots(bv)];
      for (const root of blockRoots) {
        // 1. Lab / Packet Tracer / PDF resource links & cards (e.g., "Configure Basic Router Settings")
        const resourceLinks = Array.from(
          root.querySelectorAll(
            "a[href], [class*='link'] button, [class*='resource'] button, [class*='download'] button, [class*='document'] button, [class*='pdf'] button, [class*='lab'] button, [class*='file'] button, [class*='card'] a, [class*='card'] button"
          )
        );

        for (const el of resourceLinks) {
          try {
            if (el.disabled || el.offsetParent === null) continue;
            if (el.dataset && el.dataset.netacadAutoClicked === "1") continue;
            const text = (el.innerText || el.getAttribute("aria-label") || el.title || "").trim();
            if (SKIP_TEXT_RE.test(text)) continue;

            // Prevent default browser navigation/download so NetAcad's JS click handler marks completion
            // without opening dozens of PDF tabs or downloading .pka files to disk.
            const isAnchor = el.tagName && el.tagName.toLowerCase() === "a";
            if (isAnchor) {
              const blockNav = (e) => e.preventDefault();
              el.addEventListener("click", blockNav, { once: true });
              el.click();
              el.removeEventListener("click", blockNav);
            } else {
              // Skip explicit file-download buttons if they aren't anchors (avoid triggering downloads)
              const href = el.getAttribute("href") || "";
              const isDownloadOnly = el.hasAttribute("download") || /\.(pka|pkt|zip|rar)$/i.test(href) || el.querySelector("[class*='download'], [icon*='download']");
              if (isDownloadOnly) continue;
              dispatchFullClickSequence(el);
            }

            if (el.dataset) el.dataset.netacadAutoClicked = "1";
            interactedCount++;
            console.debug(`NetAcad AutoAnswer: Interacted with resource/lab item ("${text.slice(0, 60)}")`);
          } catch (_) {}
        }

        // 2. Accordions, Tabs, Hotgraphic pins, Flipcards inside content blocks
        const interactiveControls = Array.from(
          root.querySelectorAll(
            "[aria-expanded='false'], [role='tab'][aria-selected='false'], .accordion__item-btn, .tabs__nav-item-btn, .hotgraphic__pin, .flipcard__item, [class*='accordion'] button, [class*='tab'] button"
          )
        );

        for (const ctrl of interactiveControls) {
          try {
            if (ctrl.disabled || ctrl.offsetParent === null) continue;
            if (ctrl.dataset && ctrl.dataset.netacadAutoClicked === "1") continue;
            const text = (ctrl.innerText || ctrl.getAttribute("aria-label") || "").trim();
            if (SKIP_TEXT_RE.test(text)) continue;

            dispatchFullClickSequence(ctrl);
            if (ctrl.dataset) ctrl.dataset.netacadAutoClicked = "1";
            interactedCount++;
          } catch (_) {}
        }
      }
    }
  } catch (err) {
    console.error("NetAcad UI: Error in autoInteractWithPageComponents:", err);
  }
  return interactedCount;
}

// --- Quiz / "Check Your Understanding" Section Detector ---
function detectQuizOrCheckYourUnderstandingOnPage() {
  const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];

  for (const root of roots) {
    const quizViews = root.querySelectorAll("mcq-view, object-matching-view, fill-blank-view, [class*='mcq'], [class*='matching']");
    if (quizViews.length > 0) return true;

    const headings = Array.from(root.querySelectorAll("h1, h2, h3, h4, .component__title, [class*='title'], [class*='prompt']"));
    const hasQuizHeading = headings.some((h) => {
      const txt = (h.innerText || h.textContent || "").toLowerCase();
      return txt.includes("check your understanding") || txt.includes("section quiz") || txt.includes("module test") || txt.includes("quiz");
    });
    if (hasQuizHeading) return true;
  }
  return false;
}

// --- Video Auto-Completer Feature (Mute -> Start -> Wait metadata -> Seek to end -> Ended) ---
async function autoCompleteVideosOnPage() {
  const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
  let videosProcessed = 0;

  // 1. Click any video Play overlay buttons (e.g., Adapt media-view green play circle) so lazy <video> initializes
  for (const root of roots) {
    try {
      const playOverlays = Array.from(
        root.querySelectorAll(
          ".mejs__overlay-button, .mejs__overlay-play, .vjs-big-play-button, .plyr__control--overlaid, media-view button[aria-label*='Play' i], [class*='media'] button[aria-label*='Play' i], [class*='video'] button[aria-label*='Play' i], [class*='play-button'], [class*='play-btn']"
        )
      );
      for (const btn of playOverlays) {
        if (btn.disabled || btn.offsetParent === null) continue;
        if (btn.dataset && btn.dataset.netacadVideoClicked === "1") continue;
        dispatchFullClickSequence(btn);
        if (btn.dataset) btn.dataset.netacadVideoClicked = "1";
      }
    } catch (_) {}
  }

  // Re-collect shadow roots in case clicking Play mounted a <video>
  const postClickRoots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
  const videos = [];
  for (const root of postClickRoots) {
    try {
      root.querySelectorAll("video").forEach((v) => {
        if (!videos.includes(v)) videos.push(v);
      });
    } catch (_) {}
  }

  for (const video of videos) {
    try {
      // Mute first so Chrome autoplay policy never blocks programmatic play()
      video.muted = true;
      video.setAttribute("muted", "");
      if (video.preload === "none") video.preload = "metadata";

      try {
        await video.play();
      } catch (_) {}
      video.dispatchEvent(new Event("play", { bubbles: true }));
      video.dispatchEvent(new Event("playing", { bubbles: true }));

      // Wait up to 2.5s for video.duration to load if not ready yet
      let waited = 0;
      while ((!video.duration || isNaN(video.duration) || !isFinite(video.duration) || video.duration <= 0) && waited < 2500) {
        await new Promise((r) => setTimeout(r, 150));
        waited += 150;
      }

      if (video.duration && !isNaN(video.duration) && isFinite(video.duration) && video.duration > 0) {
        // Start -> seek to near end -> let it finish naturally / fire ended
        video.currentTime = Math.max(0, video.duration - 0.15);
        video.dispatchEvent(new Event("seeking", { bubbles: true }));
        video.dispatchEvent(new Event("seeked", { bubbles: true }));
        video.dispatchEvent(new Event("timeupdate", { bubbles: true }));

        await new Promise((r) => setTimeout(r, 300));

        video.currentTime = video.duration;
        video.dispatchEvent(new Event("timeupdate", { bubbles: true }));
        video.dispatchEvent(new Event("ended", { bubbles: true }));
        videosProcessed++;
        console.debug(`NetAcad AutoAnswer: Video completion triggered at ${video.duration}s.`);
      } else {
        video.dispatchEvent(new Event("timeupdate", { bubbles: true }));
        video.dispatchEvent(new Event("ended", { bubbles: true }));
        videosProcessed++;
      }
    } catch (err) {
      console.error("NetAcad UI: Video fast-forward error:", err);
    }
  }

  return videosProcessed;
}

// --- Module Smooth Auto-Scroller Feature (scrolls window + all inner/Shadow DOM scroll containers) ---
async function autoScrollModulePage() {
  console.debug("NetAcad AutoAnswer: Starting multi-container module auto-scroll...");

  const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
  const scrollables = new Set();

  for (const root of roots) {
    try {
      const candidates = root.querySelectorAll(
        "main, section, article, page-view, app-root, [class*='scroll'], [class*='content'], [class*='page'], [class*='wrapper'], div"
      );
      for (const el of candidates) {
        if (!el || el.clientHeight < 100) continue;
        if (el.scrollHeight > el.clientHeight + 60) {
          const style = window.getComputedStyle(el);
          const ovY = style ? style.overflowY : "";
          if (ovY === "auto" || ovY === "scroll" || ovY === "overlay" || el.tagName === "HTML" || el.tagName === "BODY") {
            scrollables.add(el);
          }
        }
      }
    } catch (_) {}
  }

  const maxWindowScroll = Math.max(
    document.body ? document.body.scrollHeight : 0,
    document.documentElement ? document.documentElement.scrollHeight : 0,
    window.innerHeight * 3
  );

  // Scroll in 4 calm progressive steps (25%, 50%, 75%, 100%) so IntersectionObserver / Adapt inview triggers on every sub-topic
  const fractions = [0.25, 0.5, 0.75, 1.0];
  for (const frac of fractions) {
    window.scrollTo({ top: Math.floor(maxWindowScroll * frac), behavior: frac === 1.0 ? "auto" : "smooth" });
    window.dispatchEvent(new Event("scroll"));

    for (const el of scrollables) {
      try {
        const target = Math.floor((el.scrollHeight - el.clientHeight) * frac);
        el.scrollTop = target;
        el.dispatchEvent(new Event("scroll", { bubbles: true }));
      } catch (_) {}
    }

    await new Promise((res) => setTimeout(res, frac === 1.0 ? 900 : 550));
  }
}

function isTocItemCompleted(item) {
  if (!item) return false;

  // Walk up to the row container if `item` is an inner <a>/<span>/<button> so we don't miss sibling checkmark icons or X/Y ratios
  let row = item;
  for (let depth = 0; depth < 3 && row && row.parentElement; depth++) {
    const parent = row.parentElement;
    const pRect = parent.getBoundingClientRect ? parent.getBoundingClientRect() : null;
    if (pRect && pRect.height <= 95 && pRect.width <= 460) {
      const pTag = (parent.tagName || "").toLowerCase();
      if (pTag === "li" || pTag === "app-course-outline-item" || parent.getAttribute("role") === "treeitem" || parent.getAttribute("role") === "listitem") {
        row = parent;
        break;
      }
      // Also include immediate wrapper div if it holds a fraction X/Y or checkmark SVG
      const pText = (parent.innerText || "").trim();
      if (/^\d+\.\d+/.test(pText) && pText.length < 180) {
        row = parent;
      }
    }
  }

  const itemText = (row.innerText || row.textContent || "").trim();

  // 1. ABSOLUTE TRUTH: Percentage (e.g., "100%" on Module headers)
  const pctMatch = itemText.match(/(\d+)\s*%/);
  if (pctMatch) {
    const pct = parseInt(pctMatch[1], 10);
    if (pct >= 100) return true;
    if (pct < 100) return false;
  }

  // 2. ABSOLUTE TRUTH: Fraction Ratio (e.g. "0 / 5", "3/10", "8 / 8", "11/11")
  const fractionMatch = itemText.match(/(\d+)\s*\/\s*(\d+)/);
  if (fractionMatch) {
    const current = parseInt(fractionMatch[1], 10);
    const total = parseInt(fractionMatch[2], 10);
    if (total > 0) {
      return current >= total;
    }
  }

  // 3. SECONDARY TRUTH: Explicit Completion Classes / aria-label on row or children
  const classListStr = (row.className || "").toString().toLowerCase();
  if (
    classListStr.includes("is-completed") ||
    classListStr.includes("completed") ||
    classListStr.includes("status-done")
  ) {
    return true;
  }

  const ariaStr = (row.getAttribute("aria-label") || "").toLowerCase();
  if (ariaStr.includes("completed") || ariaStr.includes("complete")) {
    return true;
  }

  // 4. TERTIARY TRUTH: Explicit Green Checkmark Icons inside row
  const greenCheckIcon = row.querySelector(
    "svg.green, .green-check, .icon-check, .completed-icon, .fa-check-circle, [data-icon='check-circle'], mat-icon[fonticon='check'], [class*='complete'][class*='icon'], [class*='check'][class*='green'], [aria-label*='completed' i]"
  );
  if (greenCheckIcon && !itemText.includes("0/")) return true;

  // 5. Visual Green Checkmark / Solid Green Circle check on ANY small icon element inside the ToC row
  // (Handles NetAcad's CSS circle checkmarks, <span>, <i>, <svg>, mat-icon, and ::before pseudo-elements!)
  function isGreenRgb(colorStr) {
    if (!colorStr || colorStr === "none" || colorStr === "transparent") return false;
    const m = colorStr.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/);
    if (!m) return false;
    const r = parseInt(m[1], 10), g = parseInt(m[2], 10), b = parseInt(m[3], 10);
    const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
    if (a < 0.2) return false;
    // Strong green channel (e.g. #6abf4b rgb(106,191,75), #4caf50, #10b981, #22c55e, #177245)
    return g >= 110 && g > r + 20 && g > b + 20;
  }

  const iconCandidates = row.querySelectorAll("svg, path, circle, span, i, mat-icon, div");
  for (const el of iconCandidates) {
    try {
      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      // Only inspect small badge/icon-sized elements (avoid matching green active-row highlight backgrounds!)
      if (rect && (rect.width > 34 || rect.height > 34 || (rect.width === 0 && rect.height === 0))) continue;

      const fill = (el.getAttribute("fill") || "").toLowerCase();
      const stroke = (el.getAttribute("stroke") || "").toLowerCase();
      const style = (el.getAttribute("style") || "").toLowerCase();
      const combined = `${fill} ${stroke} ${style}`;
      if (
        combined.includes("#10b981") ||
        combined.includes("#059669") ||
        combined.includes("#22c55e") ||
        combined.includes("#6abf4b") ||
        combined.includes("#4caf50") ||
        combined.includes("#177245")
      ) {
        return true;
      }

      const cs = window.getComputedStyle(el);
      if (isGreenRgb(cs.backgroundColor) || isGreenRgb(cs.fill) || isGreenRgb(cs.color)) {
        return true;
      }
      const beforeCs = window.getComputedStyle(el, "::before");
      if (beforeCs && beforeCs.content && beforeCs.content !== "none") {
        if (isGreenRgb(beforeCs.backgroundColor) || isGreenRgb(beforeCs.color)) {
          return true;
        }
      }
    } catch (_) {}
  }

  return false;
}

// --- Find and click the right-edge curriculum Next (>) button ---
function clickCurriculumNextButton() {
  const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
  const candidates = [];

  for (const root of roots) {
    try {
      // 1. Attribute/class-based Next buttons
      const attrBtns = Array.from(
        root.querySelectorAll(
          "button[aria-label*='next' i], a[aria-label*='next' i], button[title*='next' i], [class*='next-page'], [class*='nav-next'], [class*='next-btn'], [data-testid*='next' i]"
        )
      );
      candidates.push(...attrBtns);

      // 2. Geometric fallback: NetAcad's green '>' button pinned to the right edge of the curriculum pane
      const allBtns = Array.from(root.querySelectorAll("button, a, [role='button']"));
      for (const btn of allBtns) {
        if (btn.disabled || btn.offsetParent === null) continue;
        const rect = btn.getBoundingClientRect();
        if (
          rect.width >= 18 && rect.width <= 70 &&
          rect.height >= 24 && rect.height <= 90 &&
          rect.right >= window.innerWidth - 90 &&
          rect.top >= 120 &&
          rect.bottom <= window.innerHeight - 100
        ) {
          const text = (btn.innerText || "").trim();
          // Right-edge chevron button has empty text or just '>' / chevron icon
          if (!text || text === ">" || text === "›" || text === "→") {
            candidates.push(btn);
          }
        }
      }
    } catch (_) {}
  }

  const seen = new Set();
  for (const btn of candidates) {
    if (!btn || seen.has(btn)) continue;
    seen.add(btn);
    if (btn.disabled || btn.getAttribute("aria-disabled") === "true" || btn.offsetParent === null) continue;
    const label = (btn.innerText || btn.getAttribute("aria-label") || btn.title || "").toLowerCase();
    // Avoid quiz-internal "Next Question" or sidebar buttons
    if (label.includes("question") || label.includes("quiz") || label.includes("prev") || label.includes("back")) continue;
    const rect = btn.getBoundingClientRect();
    if (rect.left < 280) continue; // skip left sidebar buttons

    console.log(`NetAcad Navigation: Clicking curriculum Next (>) button ("${label || "right-edge chevron"}")`);
    dispatchFullClickSequence(btn);
    return true;
  }

  return false;
}

// --- Sync Exhibit / Topology Tab (e.g., clicks "Question 2 Topology" when Question 2 is active) ---
function syncQuestionExhibitTab(questionSnippet = "") {
  try {
    const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
    let qNum = null;

    // 1. Check question text for "Question N Topology" or "Question N"
    const m1 = (questionSnippet || "").match(/question\s+(\d+)/i);
    if (m1) qNum = m1[1];

    // 2. Fallback: look for active "Question N" heading or "N of M Questions" indicator
    if (!qNum) {
      for (const root of roots) {
        const txt = (root.innerText || root.textContent || "");
        const m2 = txt.match(/\b(\d+)\s+of\s+\d+\s+questions\b/i) || txt.match(/\bquestion\s+(\d+)\b/i);
        if (m2) {
          qNum = m2[1];
          break;
        }
      }
    }
    if (!qNum) return false;

    const targetRe = new RegExp(`question\\s+${qNum}\\s+topology`, "i");
    for (const root of roots) {
      const tabs = Array.from(root.querySelectorAll("[role='tab'], button, [class*='tab']"));
      for (const tab of tabs) {
        if (tab.offsetParent === null || tab.disabled) continue;
        const txt = (tab.innerText || tab.textContent || "").trim();
        if (targetRe.test(txt)) {
          const isSelected = tab.getAttribute("aria-selected") === "true" || tab.classList.contains("active") || tab.classList.contains("selected");
          if (!isSelected) {
            console.log(`NetAcad Quiz: Switching exhibit tab to "${txt}"`);
            dispatchFullClickSequence(tab);
            return true;
          }
          return false;
        }
      }
    }
  } catch (_) {}
  return false;
}

// --- Click Quiz "Start" / "Take Quiz" / "Begin" button if the quiz starts on an intro screen ---
function clickQuizStartButtonIfPresent() {
  const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
  const START_RE = /^(start|start quiz|take quiz|begin|begin quiz|attempt quiz|continue|resume quiz|launch|mulai)$/i;

  for (const root of roots) {
    try {
      const btns = Array.from(root.querySelectorAll("button, a[role='button'], a.btn, [class*='start'] button, [class*='quiz'] button"));
      for (const btn of btns) {
        if (btn.disabled || btn.offsetParent === null) continue;
        const rect = btn.getBoundingClientRect();
        if (rect.left < 280) continue; // never click sidebar buttons
        const text = (btn.innerText || btn.getAttribute("aria-label") || "").trim();
        if (!text || text.length > 40) continue;
        const lower = text.toLowerCase();
        if (lower.includes("final exam") || lower.includes("checkpoint exam") || lower.includes("survey")) continue;

        if (START_RE.test(text)) {
          console.log(`NetAcad Quiz Auto-Start: Clicking "${text}" button...`);
          dispatchFullClickSequence(btn);
          return true;
        }
      }
    } catch (_) {}
  }
  return false;
}

// --- Helper: find all Level-1 Module headers ("Module 1: ...", "Module 2: ...") in left Course Outline ---
function findCourseOutlineModules() {
  const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
  const SKIP_RE = /(final exam|checkpoint exam|pcap|survey|certification|course feedback)/i;
  const modules = [];
  const seenModNums = new Set();

  for (const root of roots) {
    try {
      const tocContainer =
        root.querySelector("app-course-outline") ||
        root.querySelector("[class*='course-outline']") ||
        root.querySelector("[class*='sidebar']") ||
        root.querySelector("aside") ||
        root.querySelector("nav");

      const scope = tocContainer || root;
      const els = Array.from(scope.querySelectorAll("button, li, [role='button'], [role='treeitem'], div"));

      for (const el of els) {
        if (el.offsetParent === null) continue;
        const rect = el.getBoundingClientRect();
        if (rect.left > 420 || rect.height > 115 || rect.height < 20) continue;
        const txt = (el.innerText || "").trim();
        if (!txt || txt.length > 180) continue;
        const firstLine = txt.split("\n")[0].trim();
        const modMatch = firstLine.match(/^module\s+(\d+)\b/i);
        if (!modMatch || SKIP_RE.test(txt)) continue;

        const modNum = modMatch[1];
        if (seenModNums.has(modNum)) continue;
        seenModNums.add(modNum);

        modules.push({
          modNum,
          title: firstLine,
          el,
          isCompleted: isTocItemCompleted(el),
        });
      }
    } catch (_) {}
  }

  return modules;
}

// --- Expand ONLY collapsed incomplete Modules (verified by checking if `${modNum}.x` children exist in DOM!) ---
async function expandIncompleteTocSections() {
  const modules = findCourseOutlineModules();
  if (modules.length === 0) return false;

  const { allSubTopics } = parseThreeLevelCourseToC();

  for (const mod of modules) {
    if (mod.isCompleted) continue; // 100% done -> skip entire module!

    // GROUND TRUTH: Is ANY section `${mod.modNum}.x` already visible in the sidebar?
    const sectionRe = new RegExp(`^${mod.modNum}\\.\\d+`);
    const hasVisibleSections = allSubTopics.some((t) => sectionRe.test(t.title));

    if (hasVisibleSections) {
      // Module is ALREADY EXPANDED — NEVER click its chevron (clicking again would collapse it!)
      console.debug(`NetAcad Waterfall ToC: Module ${mod.modNum} is already expanded.`);
      return false;
    }

    // Module is genuinely collapsed -> find its toggle button and click ONCE
    const toggle =
      mod.el.querySelector("button, [role='button'], [aria-expanded='false']") ||
      (mod.el.parentElement ? mod.el.parentElement.querySelector("button, [aria-expanded='false']") : null) ||
      mod.el;

    if (toggle && toggle.offsetParent !== null) {
      console.log(`NetAcad Waterfall ToC: Expanding collapsed Level-1 Module "${mod.title}"`);
      dispatchFullClickSequence(toggle);
      await new Promise((r) => setTimeout(r, 450));
      return true;
    }
    break;
  }

  return false;
}

// --- Parse 3-Level Table of Contents in Strict Sequential Top-to-Bottom Order ---
function parseThreeLevelCourseToC() {
  const roots = [document, ...(typeof getShadowRoots === "function" ? getShadowRoots(document) : [])];
  const allSubTopics = [];

  roots.forEach((root) => {
    // Query all candidate ToC items in strict DOM document order (including buttons/divs used by NetAcad Course Outline)
    const tocContainer =
      root.querySelector("app-course-outline") ||
      root.querySelector("[class*='course-outline']") ||
      root.querySelector("[class*='sidebar']") ||
      root.querySelector("aside");

    const queryScope = tocContainer || root;
    const items = Array.from(
      queryScope.querySelectorAll(
        "app-course-outline-item, li, button, a, [role='treeitem'], [role='listitem'], .tree-node, .subtopic-item, .topic-item, .section-item, [class*='outline-item'], [class*='subtopic'], [class*='tree-item'], [class*='leaf'], [class*='topic']"
      )
    );

    items.forEach((item, index) => {
      if (item.offsetParent === null) return;
      const rect = item.getBoundingClientRect();
      // Keep strictly to the left Course Outline sidebar (avoid matching headings in main content pane)
      if (rect.left > 450 || rect.height > 120) return;

      const text = (item.innerText || item.textContent || "").trim();
      if (!text) return;

      const firstLine = text.split("\n")[0].trim();
      const lowerFirst = firstLine.toLowerCase();

      // Exclude Final Exam, Checkpoint Exam, PCAP, and End of Course Survey items
      if (
        lowerFirst.includes("pcap") ||
        lowerFirst.includes("final exam") ||
        lowerFirst.includes("checkpoint exam") ||
        lowerFirst.includes("survey") ||
        lowerFirst.includes("certification")
      ) {
        return;
      }

      const isLevel3Pattern = /^\d+\.\d+\.\d+/i.test(firstLine);
      const isLevel2Pattern = /^\d+\.\d+/i.test(firstLine);

      if (!isLevel3Pattern && !isLevel2Pattern) return;

      const title = firstLine;
      const isCompleted = isTocItemCompleted(item);

      if (!allSubTopics.some((t) => t.title === title)) {
        allSubTopics.push({
          index,
          title,
          isCompleted,
          isLevel3: isLevel3Pattern,
          element: item,
        });
      }
    });
  });

  const completedCount = allSubTopics.filter((t) => t.isCompleted).length;
  const incompleteSubTopics = allSubTopics.filter((t) => !t.isCompleted);

  console.log(`NetAcad ToC Sequential Progress: ${completedCount}/${allSubTopics.length} topics completed.`);
  return { allSubTopics, completedCount, incompleteSubTopics };
}

// --- Navigate to First Incomplete Leaf in Strict 3-Level Waterfall Order (Module -> Section -> Leaf) ---
async function navigateToFirstIncompleteLevel3Item(visitedTitles = []) {
  const visitedList = Array.isArray(visitedTitles) ? visitedTitles : Array.from(visitedTitles || []);
  const visitedSet = new Set(visitedList);
  const visitedNums = new Set(
    visitedList
      .map((t) => {
        const m = String(t || "").match(/^(\d+\.\d+\.\d+)/);
        return m ? m[1] : null;
      })
      .filter(Boolean)
  );
  const isVisited = (title) => {
    if (visitedSet.has(title)) return true;
    const m = String(title || "").match(/^(\d+\.\d+\.\d+)/);
    return !!(m && visitedNums.has(m[1]));
  };

  const modules = findCourseOutlineModules();
  let parsed = parseThreeLevelCourseToC();

  // Case A: Course Outline has Level-1 Modules ("Module 1", "Module 2", ...)
  if (modules.length > 0) {
    for (const mod of modules) {
      if (mod.isCompleted) continue; // 100% done -> skip entire module!

      const modPrefixRe = new RegExp(`^${mod.modNum}\\.\\d+`);
      let modItems = parsed.allSubTopics.filter((t) => modPrefixRe.test(t.title));

      // Expand this Module ONLY if none of its `N.x` sections are visible yet
      if (modItems.length === 0) {
        const toggle =
          mod.el.querySelector("button, [role='button'], [aria-expanded='false']") ||
          (mod.el.parentElement ? mod.el.parentElement.querySelector("button, [aria-expanded='false']") : null) ||
          mod.el;
        if (toggle && toggle.offsetParent !== null) {
          console.log(`NetAcad Waterfall ToC: Expanding Module ${mod.modNum} ("${mod.title}")...`);
          dispatchFullClickSequence(toggle);
          await new Promise((r) => setTimeout(r, 450));
          parsed = parseThreeLevelCourseToC();
          modItems = parsed.allSubTopics.filter((t) => modPrefixRe.test(t.title));
        }
      }

      // Walk Level-2 sections (e.g., 2.0, 2.1, 2.2, 2.3) inside this Module in strict top-to-bottom order
      const level2Sections = modItems.filter((t) => !t.isLevel3);

      for (const sec of level2Sections) {
        if (sec.isCompleted) continue; // e.g. 2/2 or 8/8 -> skip entire section!

        const secNumMatch = sec.title.match(/^(\d+\.\d+)/);
        const secPrefix = secNumMatch ? secNumMatch[1] : null;
        if (!secPrefix) continue;

        const leafPrefixRe = new RegExp(`^${secPrefix.replace(".", "\\.")}\\.\\d+`);
        let secLeaves = parsed.allSubTopics.filter((t) => t.isLevel3 && leafPrefixRe.test(t.title));

        // Expand this Level-2 Section ONLY if none of its `X.Y.Z` leaves are visible yet!
        if (secLeaves.length === 0) {
          console.log(`NetAcad Waterfall ToC: Expanding incomplete Section "${sec.title}"...`);
          const secToggle = sec.element.querySelector("button, a") || sec.element;
          dispatchFullClickSequence(secToggle);
          await new Promise((r) => setTimeout(r, 450));
          parsed = parseThreeLevelCourseToC();
          secLeaves = parsed.allSubTopics.filter((t) => t.isLevel3 && leafPrefixRe.test(t.title));
        }

        // Pick FIRST unchecked & unvisited Level-3 leaf inside this Section!
        const nextLeaf = secLeaves.find((leaf) => !leaf.isCompleted && !isVisited(leaf.title));
        if (nextLeaf) {
          console.log(`NetAcad Waterfall ToC: Clicking Level-3 leaf "${nextLeaf.title}" (in ${mod.title})`);
          const clickTarget = nextLeaf.element.querySelector("a, button") || nextLeaf.element;
          dispatchFullClickSequence(clickTarget);
          return { navigated: true, title: nextLeaf.title, hasToC: true };
        }
        // If all leaves in this section are already done or visited, fall through to next section in this Module
      }

      // Fallback inside this Module: any unvisited incomplete leaf directly under this Module
      const directLeaf = modItems.find((t) => t.isLevel3 && !t.isCompleted && !isVisited(t.title));
      if (directLeaf) {
        console.log(`NetAcad Waterfall ToC: Clicking direct leaf "${directLeaf.title}" (in ${mod.title})`);
        const clickTarget = directLeaf.element.querySelector("a, button") || directLeaf.element;
        dispatchFullClickSequence(clickTarget);
        return { navigated: true, title: directLeaf.title, hasToC: true };
      }

      // Every section/leaf in this Module is done or visited -> flow to the NEXT Module!
    }

    console.log("NetAcad Waterfall ToC: All non-exam modules & topics are completed!");
    return { navigated: false, title: null, hasToC: true };
  }

  // Case B: Flat ToC without Module headers (or iframe without ToC)
  if (parsed.allSubTopics.length === 0) {
    return { navigated: false, title: null, hasToC: false };
  }

  const unvisitedIncomplete = parsed.incompleteSubTopics.filter((t) => !isVisited(t.title));
  const nextLeaf = unvisitedIncomplete.find((t) => t.isLevel3);
  if (nextLeaf) {
    const clickTarget = nextLeaf.element.querySelector("a, button") || nextLeaf.element;
    dispatchFullClickSequence(clickTarget);
    return { navigated: true, title: nextLeaf.title, hasToC: true };
  }

  return { navigated: false, title: null, hasToC: true };
}

// --- ToC + Right-Edge Chevron Fallback Module Navigation ---
async function navigateToNextSubModule(visitedTitles = []) {
  const res = await navigateToFirstIncompleteLevel3Item(visitedTitles);
  if (res && res.navigated) return res;

  // Fallback: click the green Next chevron button (>) on the right edge of the curriculum player
  if (clickCurriculumNextButton()) {
    return { navigated: true, title: null, hasToC: res ? res.hasToC : false };
  }

  return res;
}

function cleanOptionTextForMatch(text) {
  if (!text || typeof text !== "string") return "";
  let clean = text.trim();
  // Strip NetAcad screen-reader position suffixes like "1 of 5", "2 of 4"
  clean = clean.replace(/\s*\b\d+\s+of\s+\d+\s*$/i, "").replace(/\s+/g, " ").trim();
  // Strip AI panel prefixes & echoed prompt metadata (e.g. "DOM-DETECTED TYPE: MCQ_SINGLE; SELECT EXACTLY 1 OPTION: 4. Port ID")
  clean = clean.replace(/^(?:ai\s*suggestions?:?|suggested\s*answers?:?|answers?:?)\s*/i, "").trim();
  clean = clean.replace(/^(?:dom-detected\s*type[^:;]*[:;]\s*)*(?:select\s+exactly\s+\d+\s+options?[^:;]*[:;]\s*)*/i, "").trim();
  // Strip list-item prefixes (1–2 digit number OR single letter, followed by separator + space)
  // Deliberately NOT matching 3+ digit numbers like "128" or IPs like "10.0.0.1"
  const stripped = clean
    .replace(/^\d{1,2}[\.\)\:\-]\s+/, "")
    .replace(/^[a-zA-Z][\.\)\:\-]\s+/, "")
    .replace(/^[\-\*]\s+/, "")
    .trim();
  const result = (stripped.length > 0 ? stripped : clean).toLowerCase();
  return result;
}

function stripNonAlphanumeric(text) {
  return (text || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function isErrorMessage(text) {
  return typeof text === "string" && /^error\b/i.test(text.trim());
}

async function autoSelectOptionsInDom(mcqViewElement, answerText) {
  if (!mcqViewElement || !answerText || isErrorMessage(answerText)) return;

  try {
    const sr = mcqViewElement ? mcqViewElement.shadowRoot : null;
    const isMatching = (mcqViewElement && mcqViewElement.tagName && mcqViewElement.tagName.toLowerCase() === "object-matching-view") ||
                       (answerText && answerText.includes(" /// ") && /^A:\s+/i.test(answerText.trim()));

    if (isMatching) {
      const pairs = answerText
        .replace(/^AI\s*Suggestions?:?\s*/i, "")
        .split(" /// ")
        .flatMap((part) => part.split(/\r?\n/))
        .map((p) => p.trim().replace(/^[-*•]\s+/, "").trim())
        .filter((p) => /^[A-Z]\s*:/i.test(p));
      if (sr && pairs.length > 0 && typeof processMatchingPairsSequentially === "function") {
        console.log(`NetAcad UI: Auto-connecting ${pairs.length} object-matching pair(s)...`);
        await processMatchingPairsSequentially(sr, pairs);
        return pairs.length;
      }
      return 0;
    }

    // Accept both the raw API format ("A /// B") and the rendered panel text
    // read by the manual Auto-Select button ("AI Suggestions:\n- A\n- B").
    const rawAnswers = answerText
      .split(" /// ")
      .flatMap((part) => part.split(/\r?\n/))
      .map((a) => a.trim().replace(/^[-*•]\s+/, "").trim())
      .filter(Boolean);
    const targetAnswers = rawAnswers.map((a) => cleanOptionTextForMatch(a));

    const baseView = sr ? sr.querySelector('base-view[type="component"]') : null;
    // STRICTLY scope search to this question's own shadow DOM (NEVER mcqViewElement.getRootNode(), which leaks parent/sibling questions!)
    const searchRoots = Array.from(
      new Set(
        [
          sr,
          baseView && baseView.shadowRoot ? baseView.shadowRoot : null,
          ...(typeof getShadowRoots === "function" && mcqViewElement ? getShadowRoots(mcqViewElement) : []),
        ].filter((r) => r && r instanceof Node)
      )
    );

    // Tier 1: Check for Text Input Fields (Fill-in-the-blank)
    for (const root of searchRoots) {
      const textInputs = Array.from(root.querySelectorAll("input[type='text'], input[type='search'], input:not([type]), textarea"));
      const visibleInputs = textInputs.filter((i) => !i.disabled && i.type !== "hidden" && i.type !== "radio" && i.type !== "checkbox" && i.type !== "button" && i.type !== "submit");
      if (visibleInputs.length > 0) {
        visibleInputs.forEach((inputEl, idx) => {
          const val = rawAnswers[idx] || rawAnswers[0];
          if (val) {
            inputEl.value = val;
            inputEl.dispatchEvent(new Event("input", { bubbles: true }));
            inputEl.dispatchEvent(new Event("change", { bubbles: true }));
            inputEl.style.outline = "2px solid #10b981";
            inputEl.style.backgroundColor = "rgba(16, 185, 129, 0.15)";
            console.log(`NetAcad UI: Auto-filled text input field with "${val}"`);
          }
        });
        return visibleInputs.length;
      }
    }

    // Tier 2: Gather EXACTLY ONE node per option choice (NEVER mix wrapper [role=checkbox] + inner <input> duplicates!)
    let optionNodes = [];
    for (const root of searchRoots) {
      const matControls = Array.from(root.querySelectorAll("mat-radio-button, mat-checkbox, mat-button-toggle, mat-option"));
      if (matControls.length > 0) {
        optionNodes.push(...matControls);
        continue;
      }
      // NetAcad Adapt MCQ uses .mcq__item containers holding exactly one <input> + one <label>
      const mcqItems = Array.from(root.querySelectorAll(".mcq__item, .component__option, .mcq__option"));
      if (mcqItems.length > 0) {
        optionNodes.push(...mcqItems);
        continue;
      }
      const nativeInputs = Array.from(root.querySelectorAll("input[type='radio'], input[type='checkbox']"));
      if (nativeInputs.length > 0) {
        optionNodes.push(...nativeInputs);
        continue;
      }
      const ariaControls = Array.from(root.querySelectorAll("[role='radio'], [role='checkbox']"));
      if (ariaControls.length > 0) {
        optionNodes.push(...ariaControls);
      }
    }

    // Deduplicate: keep only unique nodes (and never keep both a parent and a child inside optionNodes)
    const uniqueNodes = Array.from(new Set(optionNodes)).filter(
      (n, _, arr) => !arr.some((other) => other !== n && other.contains && other.contains(n))
    );

    // Build candidate list with labels and inputs
    const parsedCandidates = uniqueNodes.map((node, index) => {
      let labelEl = node.querySelector(
        ".mcq__item-label, .mat-radio-label-content, .mat-radio-label, .mat-checkbox-label, .mdc-label, .component__option-label, [class*='label-content'], [class*='option-label'], [class*='item-label'], label"
      );
      let rawText = labelEl ? (labelEl.innerText || labelEl.textContent || "").trim() : "";

      if (!rawText) {
        rawText = (node.innerText || node.textContent || "").trim();
        if (rawText) labelEl = node;
      }

      if (!rawText) {
        const container =
          (typeof node.closest === "function"
            ? node.closest(".mcq__item, .component__option, .mcq__option, [class*='option'], [class*='item'], li, tr")
            : null) || node;
        rawText = (container.innerText || container.textContent || "").trim();
        if (!labelEl) labelEl = container;
      }

      rawText = rawText.replace(/\s*\b\d+\s+of\s+\d+\s*$/i, "").replace(/\s+/g, " ").trim();
      const cleanText = cleanOptionTextForMatch(rawText);
      const alphaText = stripNonAlphanumeric(cleanText);
      const inputEl =
        node.tagName === "INPUT" || node.tagName.includes("MAT-")
          ? node
          : node.querySelector("input[type='checkbox'], input[type='radio']") ||
            (node.parentElement ? node.parentElement.querySelector("input[type='checkbox'], input[type='radio']") : null) ||
            node;

      return { index, node, labelEl, rawText, cleanText, alphaText, inputEl };
    });

    // Determine if this is a multi-select (checkbox) question
    const isMultiSelect = parsedCandidates.some((c) => {
      const tag = (c.inputEl && c.inputEl.tagName || "").toLowerCase();
      const role = (c.node && c.node.getAttribute ? (c.node.getAttribute("role") || "") : "").toLowerCase();
      return tag === "mat-checkbox" || (c.inputEl && c.inputEl.type === "checkbox") || role === "checkbox";
    });

    // If multi-select AI output used commas instead of ' /// ' (e.g. "Disabled, 2. Blocking, 3. Listening"),
    // split cleanly when the single string does not match any single option verbatim!
    let effectiveTargetAnswers = targetAnswers;
    if (isMultiSelect && targetAnswers.length === 1 && targetAnswers[0].includes(",")) {
      const matchesSingleOption = parsedCandidates.some((c) => c.cleanText === targetAnswers[0]);
      if (!matchesSingleOption) {
        const commaParts = rawAnswers[0]
          .split(/\s*,\s*(?:and\s+)?/i)
          .map((p) => cleanOptionTextForMatch(p))
          .filter(Boolean);
        if (commaParts.length >= 2) {
          effectiveTargetAnswers = commaParts;
        }
      }
    }

    // Helper: accurately check whether a checkbox/radio/mat-checkbox/mat-radio-button is currently selected
    function getRealInput(cand) {
      if (!cand) return null;
      if (cand.inputEl && cand.inputEl.tagName === "INPUT") return cand.inputEl;
      if (cand.inputEl && typeof cand.inputEl.querySelector === "function") {
        const inner = cand.inputEl.querySelector("input[type='checkbox'], input[type='radio']");
        if (inner) return inner;
      }
      if (cand.node && typeof cand.node.querySelector === "function") {
        const inner = cand.node.querySelector("input[type='checkbox'], input[type='radio']");
        if (inner) return inner;
      }
      return null;
    }

    function isOptionChecked(cand) {
      if (!cand) return false;
      const realInput = getRealInput(cand);
      if (realInput && typeof realInput.checked === "boolean") return realInput.checked;
      const el = cand.inputEl || cand.node;
      if (!el) return false;
      if (el.getAttribute && el.getAttribute("aria-checked") === "true") return true;
      const cls = (el.className || "").toString().toLowerCase();
      return cls.includes("mat-checkbox-checked") || cls.includes("mat-radio-checked") || cls.includes("is-selected");
    }

    function getClickTarget(cand) {
      const realInput = getRealInput(cand);
      if (realInput) return realInput;
      if (cand.labelEl) return cand.labelEl;
      return cand.inputEl || cand.node;
    }

    // For multi-select: deselect ALL currently-selected options before re-selecting
    // This clears stale prior selections so only AI-chosen options end up checked
    if (isMultiSelect) {
      parsedCandidates.forEach((cand) => {
        if (isOptionChecked(cand)) {
          const target = getClickTarget(cand);
          dispatchFullClickSequence(target);
          const realInput = getRealInput(cand);
          if (realInput && realInput.checked) {
            realInput.checked = false;
            realInput.dispatchEvent(new Event("input", { bubbles: true }));
            realInput.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }
      });
    }

    let matchedCount = 0;
    const selectedLabels = [];
    const alreadyPickedCands = new Set();
    effectiveTargetAnswers.forEach((targetAns, tIdx) => {
      if (!targetAns) return;

      const targetAlpha = stripNonAlphanumeric(targetAns);
      let bestMatch = null;
      let highestScore = 0;

      parsedCandidates.forEach((cand) => {
        if (alreadyPickedCands.has(cand)) return;
        let score = 0;
        const candRawLower = cand.rawText.trim().toLowerCase();

        if (cand.cleanText === targetAns || candRawLower === targetAns) {
          score = 100;
        } else if (cand.alphaText && cand.alphaText === targetAlpha) {
          score = 95;
        } else if (/^\d+$/.test(targetAns) && (cand.cleanText === targetAns || candRawLower.includes(targetAns))) {
          score = 90;
        } else {
          // Substring / Acronym / Containing Match
          if (targetAlpha.length >= 2 && cand.alphaText.length >= 2) {
            if (cand.alphaText.includes(targetAlpha)) {
              score = 86;
            } else if (targetAlpha.includes(cand.alphaText)) {
              score = 85;
            } else {
              // Token-overlap fuzzy match (handles minor punctuation/wording differences on long CCNA sentences)
              const tWords = new Set(targetAns.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 1));
              const cWords = new Set(cand.cleanText.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 1));
              if (tWords.size >= 2 && cWords.size >= 2) {
                let overlap = 0;
                tWords.forEach((w) => { if (cWords.has(w)) overlap++; });
                const dice = (2 * overlap) / (tWords.size + cWords.size);
                if (dice >= 0.65) {
                  score = Math.round(78 + dice * 12);
                }
              }
            }
          }
        }

        if (score > highestScore) {
          highestScore = score;
          bestMatch = cand;
        }
      });

      // Tier 3: Positional Number & Letter Fallback (ONLY if option controls have no text or no text match was found)
      const hasAnyOptionText = parsedCandidates.some((c) => c.alphaText.length > 0);
      if (!bestMatch || highestScore < 78) {
        if (/^[1-9]\d*$/.test(targetAns) && !hasAnyOptionText) {
          const numIdx = parseInt(targetAns, 10) - 1;
          if (numIdx >= 0 && numIdx < parsedCandidates.length && !alreadyPickedCands.has(parsedCandidates[numIdx])) {
            bestMatch = parsedCandidates[numIdx];
            highestScore = 75;
            console.log(`NetAcad UI: Positional number fallback matched target "${targetAns}" to option #${numIdx + 1} ("${bestMatch.rawText}")`);
          }
        } else if (/^[a-z]$/i.test(targetAns) && !hasAnyOptionText) {
          const letterIdx = targetAns.toLowerCase().charCodeAt(0) - 97;
          if (letterIdx >= 0 && letterIdx < parsedCandidates.length && !alreadyPickedCands.has(parsedCandidates[letterIdx])) {
            bestMatch = parsedCandidates[letterIdx];
            highestScore = 75;
            console.log(`NetAcad UI: Positional letter fallback matched target "${targetAns}" to option #${letterIdx + 1} ("${bestMatch.rawText}")`);
          }
        }
      }

      // No Tier 4 Direct Index Fallback — if confidence score is low (<78), do NOT click a random option!

      if (bestMatch && highestScore >= 78) {
        alreadyPickedCands.add(bestMatch);
        console.debug(`NetAcad UI: Auto-selecting option "${bestMatch.rawText}" for target "${targetAns}" (Score: ${highestScore})`);

        if (!isOptionChecked(bestMatch)) {
          const clickTarget = getClickTarget(bestMatch);
          dispatchFullClickSequence(clickTarget);
          // Fallback ONLY if the single click did not toggle the checkbox/radio to checked
          if (!isOptionChecked(bestMatch)) {
            if (bestMatch.labelEl && bestMatch.labelEl !== clickTarget) {
              dispatchFullClickSequence(bestMatch.labelEl);
            }
          }
          const realInput = getRealInput(bestMatch);
          if (realInput && !realInput.checked) {
            realInput.checked = true;
            realInput.dispatchEvent(new Event("input", { bubbles: true }));
            realInput.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }

        // For single-select: ensure no other radio remains checked
        const realBest = getRealInput(bestMatch);
        if (!isMultiSelect && realBest && realBest.type === "radio") {
          parsedCandidates.forEach((other) => {
            const otherInput = getRealInput(other);
            if (other !== bestMatch && otherInput && otherInput.checked) {
              otherInput.checked = false;
              otherInput.dispatchEvent(new Event("change", { bubbles: true }));
            }
          });
        }

        const highlightEl = bestMatch.node;
        highlightEl.style.outline = "2px solid #10b981";
        highlightEl.style.backgroundColor = "rgba(16, 185, 129, 0.15)";
        highlightEl.style.borderRadius = "6px";
        highlightEl.style.transition = "all 0.2s ease-in-out";
        selectedLabels.push((bestMatch.rawText || targetAns).slice(0, 30));
        matchedCount++;
      } else {
        console.warn(`NetAcad UI: Could not find any candidate option in DOM for target answer: "${targetAns}"`);
      }
    });

    const verifiedCheckedCount = parsedCandidates.filter(isOptionChecked).length;
    const logFn = typeof window !== "undefined" && typeof window.logDebug === "function" ? window.logDebug : null;
    if (logFn) {
      logFn("SELECT", `${isMultiSelect ? "MULTI" : "SINGLE"} total=${parsedCandidates.length} matched=${matchedCount}/${effectiveTargetAnswers.length} checked=${verifiedCheckedCount} picked=[${selectedLabels.join(" | ")}]`);
    }
    return matchedCount;
  } catch (err) {
    console.error("NetAcad UI: Auto-select error:", err);
    return 0;
  }
}

function findSubmitButtonInRoots() {
  const roots = [document, ...getShadowRoots(document)];
  for (const root of roots) {
    const buttons = Array.from(root.querySelectorAll("button, input[type='button'], input[type='submit'], .button, mat-button, [role='button']"));
    const submitBtn = buttons.find((b) => {
      const txt = (b.innerText || b.value || b.getAttribute("aria-label") || b.title || "").trim().toLowerCase();
      const isSubmitText = (
        txt === "check" ||
        txt === "submit" ||
        txt === "check answer" ||
        txt === "verifikasi" ||
        txt === "kirim" ||
        txt === "periksa" ||
        txt === "jawab" ||
        txt === "submit answer" ||
        txt.includes("submit") ||
        txt.includes("check")
      );
      const isSubmitClass = (
        b.classList.contains("mcq__submit") ||
        b.classList.contains("js-submit-btn") ||
        b.classList.contains("component__submit") ||
        b.classList.contains("button--primary")
      );
      return (isSubmitText || isSubmitClass) && !b.disabled;
    });

    if (submitBtn) return submitBtn;
  }
  return null;
}

async function autoSubmitQuestion(mcqViewElement) {
  try {
    // Give Angular/Material a moment to remove `disabled` from Submit after radio/checkbox click
    for (let attempt = 0; attempt < 4; attempt++) {
      let submitBtn = null;
      if (mcqViewElement && mcqViewElement.shadowRoot) {
        const sr = mcqViewElement.shadowRoot;
        const baseView = sr.querySelector('base-view[type="component"]');
        const searchRoots = [sr, baseView && baseView.shadowRoot ? baseView.shadowRoot : null].filter(Boolean);
        for (const root of searchRoots) {
          const buttons = Array.from(root.querySelectorAll("button, input[type='button'], input[type='submit'], .button, mat-button"));
          submitBtn = buttons.find((b) => {
            const txt = (b.innerText || b.value || b.getAttribute("aria-label") || "").trim().toLowerCase();
            return (
              txt === "check" || txt === "submit" || txt === "check answer" || txt === "verifikasi" || txt === "kirim" ||
              txt.includes("submit") || txt.includes("check") ||
              b.classList.contains("mcq__submit") || b.classList.contains("js-submit-btn") || b.classList.contains("component__submit")
            ) && !b.disabled;
          });
          if (submitBtn) break;
        }
      }

      if (!submitBtn) {
        submitBtn = findSubmitButtonInRoots();
      }

      if (submitBtn && !submitBtn.disabled) {
        dispatchFullClickSequence(submitBtn);
        console.log("NetAcad AutoAnswer: Submitted question!");
        return true;
      }

      await new Promise((r) => setTimeout(r, 80));
    }
  } catch (err) {
    console.error("NetAcad UI: Auto-submit error:", err);
  }
  return false;
}

function autoSubmitCurrentQuestion() {
  return autoSubmitQuestion(null);
}

function detectQuizFailedResultPage() {
  const roots = [document, ...getShadowRoots(document)];
  for (const root of roots) {
    const text = (root.innerText || root.textContent || "").toLowerCase();
    if (
      text.includes("you have not passed") ||
      text.includes("did not pass") ||
      text.includes("select reset to retake")
    ) {
      return root;
    }
  }
  return null;
}

function readQuizResultScorePercent() {
  try {
    const roots = [document, ...getShadowRoots(document)];
    for (const root of roots) {
      const text = (root.innerText || root.textContent || "");
      const m = text.match(/you\s+have\s+scored\s+(\d{1,3})\s*%/i) || text.match(/\bscore[:\s]+(\d{1,3})\s*%/i);
      if (m) {
        const pct = parseInt(m[1], 10);
        if (!isNaN(pct) && pct >= 0 && pct <= 100) return pct;
      }
    }
  } catch (_) {}
  return null;
}

function clickQuizResetButton() {
  const roots = [document, ...getShadowRoots(document)];
  for (const root of roots) {
    const btns = Array.from(root.querySelectorAll("button, [role='button'], a.btn"));
    for (const btn of btns) {
      if (btn.disabled || btn.offsetParent === null) continue;
      const txt = (btn.innerText || btn.getAttribute("aria-label") || "").trim().toLowerCase();
      if (txt === "reset" || txt === "retake" || txt === "try again") {
        console.log(`NetAcad Quiz: Clicking "${txt}" button to retake failed quiz...`);
        dispatchFullClickSequence(btn);
        return true;
      }
    }
  }
  return false;
}

function detectQuizResultPage() {
  const roots = [document, ...getShadowRoots(document)];
  for (const root of roots) {
    const text = (root.innerText || root.textContent || "").toLowerCase();
    if (
      text.includes("you have scored") ||
      text.includes("congratulations, you have passed") ||
      text.includes("passed the exam") ||
      text.includes("exam results") ||
      (text.includes("result page") && (text.includes("reset") || text.includes("scored") || text.includes("congratulations")))
    ) {
      return root;
    }
  }
  return null;
}

function detectFinalSubmitPage() {
  const roots = [document, ...getShadowRoots(document)];
  for (const root of roots) {
    const text = (root.innerText || root.textContent || "").toLowerCase();
    if (
      text.includes("submit my assessment") ||
      text.includes("yes, confirm my submission") ||
      text.includes("confirm my submission") ||
      text.includes("confirm submission") ||
      text.includes("are you sure you want to submit") ||
      text.includes("ready to submit") ||
      text.includes("submit your answers") ||
      (text.includes("submit") && text.includes("confirm") && !text.includes("you have scored"))
    ) {
      return root;
    }
  }
  return null;
}

// --- If on "Submit My Assessment" and NetAcad reports unanswered questions (e.g. "You have 2 unanswered questions: [Q3] [Q4]"),
// click the first unanswered Q button so the quiz solver goes back and answers it before final submit! ---
function clickFirstUnansweredQuestionOnSubmitPage(alreadyRetriedQs = []) {
  try {
    const finalRoot = detectFinalSubmitPage();
    if (!finalRoot) return null;

    const retriedSet = new Set(alreadyRetriedQs || []);
    const roots = [finalRoot, document, ...getShadowRoots(document)];

    // Check across ALL shadow roots whether the Submit page reports unanswered questions
    const hasUnansweredText = roots.some((r) =>
      (r.innerText || r.textContent || "").toLowerCase().includes("unanswered question")
    );
    if (!hasUnansweredText) return null;

    // Collect all visible Q1..QN buttons across all shadow roots (prefer body buttons below header bar first)
    const bodyQBtns = [];
    const headerQBtns = [];
    const seen = new Set();

    for (const root of roots) {
      const btns = Array.from(root.querySelectorAll("button, a, [role='button'], span, div"));
      for (const btn of btns) {
        if (seen.has(btn) || btn.disabled || btn.offsetParent === null) continue;
        seen.add(btn);
        const label = (btn.innerText || btn.textContent || "").trim();
        if (/^Q\d+$/i.test(label) && !retriedSet.has(label.toUpperCase())) {
          const rect = btn.getBoundingClientRect ? btn.getBoundingClientRect() : null;
          if (rect && (rect.width > 90 || rect.height > 60)) continue; // skip large container divs
          if (rect && rect.top > 180) bodyQBtns.push({ btn, label: label.toUpperCase() });
          else headerQBtns.push({ btn, label: label.toUpperCase() });
        }
      }
    }

    const pick = bodyQBtns[0] || headerQBtns[0];
    if (pick) {
      console.log(`NetAcad Quiz: Found unanswered question "${pick.label}" on Submit page — jumping back to answer it!`);
      dispatchFullClickSequence(pick.btn);
      return pick.label;
    }
  } catch (_) {}
  return null;
}

function confirmAndSubmitFinalAssessment() {
  try {
    const finalRoot = detectFinalSubmitPage();
    if (!finalRoot) return false;

    // Search all shadow roots so nested Angular/Material confirmation checkboxes & submit buttons are always found
    const allRoots = [finalRoot, document, ...getShadowRoots(document)];
    const seen = new Set();

    for (const root of allRoots) {
      const checkboxes = Array.from(root.querySelectorAll("input[type='checkbox'], mat-checkbox, [role='checkbox']"));
      checkboxes.forEach((cb) => {
        if (seen.has(cb) || cb.offsetParent === null) return;
        seen.add(cb);
        const inputEl = cb.tagName && cb.tagName.toLowerCase() === "input" ? cb : cb.querySelector("input[type='checkbox']");
        const isChecked = inputEl ? inputEl.checked : cb.getAttribute("aria-checked") === "true" || cb.classList.contains("mat-checkbox-checked");
        if (!isChecked) {
          const clickTarget = cb.querySelector("label, .mat-checkbox-inner-container, input") || cb;
          dispatchFullClickSequence(clickTarget);
          if (inputEl && !inputEl.checked) {
            inputEl.checked = true;
            inputEl.dispatchEvent(new Event("change", { bubbles: true }));
            inputEl.dispatchEvent(new Event("input", { bubbles: true }));
          }
          console.log("NetAcad AutoAnswer: Checked final submission confirmation checkbox.");
        }
      });
    }

    // Wait briefly for Angular form validation to enable the Submit button after checkbox is checked
    setTimeout(() => {
      const postRoots = [finalRoot, document, ...getShadowRoots(document)];
      for (const root of postRoots) {
        const buttons = Array.from(root.querySelectorAll("button, input[type='submit'], .button, mat-button"));
        const finalSubmitBtn = buttons.find((b) => {
          if (b.disabled || b.offsetParent === null) return false;
          const txt = (b.innerText || b.value || b.getAttribute("aria-label") || "").trim().toLowerCase();
          return (
            txt === "submit" ||
            txt === "submit assessment" ||
            txt === "submit quiz" ||
            txt === "submit all" ||
            txt === "confirm" ||
            txt === "kirim" ||
            (txt.includes("submit") && !txt.includes("skip"))
          );
        });
        if (finalSubmitBtn) {
          dispatchFullClickSequence(finalSubmitBtn);
          console.log(`NetAcad AutoAnswer: Confirmed and clicked final submit button ("${(finalSubmitBtn.innerText || "").trim()}")!`);
          return;
        }
      }
    }, 400);

    return true;
  } catch (err) {
    console.error("NetAcad UI: Final submission error:", err);
  }
  return false;
}

function clickQuestionTabByIndex(targetIndex) {
  try {
    const roots = [document, ...getShadowRoots(document)];
    for (const root of roots) {
      const buttons = Array.from(root.querySelectorAll("button, a, input[type='button'], .q-tab, .button, [role='tab'], .mat-tab-label, .page-item"));
      const qTabs = buttons.filter((b) => {
        const txt = (b.innerText || b.textContent || "").trim();
        const ariaLabel = (b.getAttribute("aria-label") || "").trim();
        const isQFormat = /^Q\d+$/i.test(txt) || /^\d+$/.test(txt) || /^Question\s+\d+$/i.test(txt) || /^Q\d+$/i.test(ariaLabel) || /^Question\s+\d+$/i.test(ariaLabel);
        return isQFormat || txt.toLowerCase() === "submit page";
      });

      if (qTabs.length > 0) {
        if (typeof targetIndex === "number" && targetIndex >= 0 && targetIndex < qTabs.length) {
          dispatchFullClickSequence(qTabs[targetIndex]);
          console.debug(`NetAcad AutoAnswer: Clicked Q-tab index ${targetIndex}: ${qTabs[targetIndex].innerText || qTabs[targetIndex].textContent}`);
          return true;
        }

        const activeIdx = qTabs.findIndex((b) =>
          b.classList.contains("active") ||
          b.classList.contains("selected") ||
          b.classList.contains("current") ||
          b.getAttribute("aria-selected") === "true" ||
          b.getAttribute("aria-current") === "page" ||
          b.getAttribute("aria-current") === "true" ||
          b.disabled
        );

        if (activeIdx !== -1 && activeIdx < qTabs.length - 1) {
          dispatchFullClickSequence(qTabs[activeIdx + 1]);
          console.debug(`NetAcad AutoAnswer: Advanced from active Q-tab index ${activeIdx} to ${activeIdx + 1}`);
          return true;
        }
        // NEVER fall back to clicking qTabs[0] (Q1) — that jumps backwards from Q7 -> Q1!
      }

      const nextArrow = buttons.find((b) => {
        const text = (b.innerText || b.value || b.getAttribute("aria-label") || b.getAttribute("title") || "").trim().toLowerCase();
        return text === ">" || text === "next" || text === "next question" || b.classList.contains("nav-next") || b.classList.contains("next-btn");
      });

      if (nextArrow && !nextArrow.disabled) {
        dispatchFullClickSequence(nextArrow);
        console.debug("NetAcad AutoAnswer: Clicked next arrow button.");
        return true;
      }
    }
  } catch (err) {
    console.error("NetAcad UI: Error clicking question tab by index:", err);
  }
  return false;
}

function clickNextQuestionButton() {
  try {
    // If already on the result/score page, do NOT click next to avoid spawning duplicate Result Page tabs!
    if (typeof detectQuizResultPage === "function" && detectQuizResultPage()) {
      console.log("NetAcad UI: Currently on Quiz Result Page — skipping Next button click.");
      return false;
    }

    // Prefer next buttons that live inside the quiz component shadow DOM
    // to avoid accidentally clicking the course-level "Next Module" link.
    const quizRoots = [];
    try {
      const appRoot = document.querySelector("app-root");
      if (appRoot && appRoot.shadowRoot) {
        const pageView = appRoot.shadowRoot.querySelector("page-view");
        if (pageView && pageView.shadowRoot) {
          pageView.shadowRoot.querySelectorAll("article-view").forEach((av) => {
            if (av.shadowRoot) quizRoots.push(av.shadowRoot);
            av.shadowRoot && av.shadowRoot.querySelectorAll("block-view").forEach((bv) => {
              if (bv.shadowRoot) quizRoots.push(bv.shadowRoot);
              bv.shadowRoot && bv.shadowRoot.querySelectorAll("mcq-view, object-matching-view").forEach((mqv) => {
                if (mqv.shadowRoot) quizRoots.push(mqv.shadowRoot);
                const base = mqv.shadowRoot.querySelector('base-view[type="component"]');
                if (base && base.shadowRoot) quizRoots.push(base.shadowRoot);
              });
            });
          });
        }
      }
    } catch (_) {}

    // Also search document-level as fallback (keeps existing behaviour for edge cases)
    const allRoots = quizRoots.length > 0
      ? [...quizRoots, document, ...getShadowRoots(document)]
      : [document, ...getShadowRoots(document)];

    // De-duplicate roots
    const seenRoots = new Set();
    const dedupedRoots = allRoots.filter((r) => {
      if (seenRoots.has(r)) return false;
      seenRoots.add(r);
      return true;
    });

    for (const root of dedupedRoots) {
      const buttons = Array.from(root.querySelectorAll(
        "button, a, input[type='button'], .button, mat-button"
      ));
      const nextBtn = buttons.find((b) => {
        if (b.disabled || b.offsetParent === null) return false;
        const text = (b.innerText || b.value || b.getAttribute("aria-label") || b.getAttribute("title") || "").trim().toLowerCase();
        if (text.includes("module") || text.includes("section") || text.includes("course") || text.includes("prev") || text.includes("back")) {
          return false;
        }
        return (
          text === ">" ||
          text === "›" ||
          text === "next" ||
          text === "next question" ||
          text === "next page" ||
          text === "lanjut" ||
          text === "berikutnya" ||
          b.classList.contains("nav-next") ||
          b.classList.contains("next-btn") ||
          b.classList.contains("js-next-btn")
        );
      });

      if (nextBtn && !nextBtn.disabled) {
        dispatchFullClickSequence(nextBtn);
        console.debug("NetAcad AutoAnswer: Clicked Next question button.");
        return true;
      }
    }

    // Fallback: advance directly via Q1 -> Q2 -> Q3 -> Result Page tabs in the quiz header bar
    if (clickQuestionTabByIndex()) {
      return true;
    }
  } catch (err) {
    console.error("NetAcad UI: Error clicking Next question button:", err);
  }
  return false;
}

function clickNextQuestionTab() {
  return clickNextQuestionButton();
}

function updateUiAndLogsPostExtraction(aiAnswerDisplay, questionText, answerTexts, index) {
  if (answerTexts.length === 0 && questionText !== "Question text not found" && !questionText.startsWith("Error:")) {
    aiAnswerDisplay.textContent = "Question found, but no answer options detected.";
  } else if (questionText.startsWith("Error:") || questionText === "Question text not found") {
    aiAnswerDisplay.textContent = questionText;
  }
}

function fixContainerScrollAndOverflow(startElement) {
  if (!startElement) return;
  let curr = startElement;
  let depth = 0;
  while (curr && curr !== document.body && depth < 12) {
    try {
      if (curr instanceof HTMLElement || (curr.style && typeof curr.style === "object")) {
        // Clear fixed max-height that clips options
        curr.style.maxHeight = "none";
        const comp = window.getComputedStyle ? window.getComputedStyle(curr) : null;
        if (comp) {
          if (comp.overflowY === "hidden" || comp.overflow === "hidden") {
            curr.style.overflowY = "auto";
          }
          if (comp.maxHeight && comp.maxHeight !== "none") {
            curr.style.maxHeight = "none";
          }
        }
      }
    } catch (_) {}
    curr = curr.parentElement || (curr.getRootNode ? curr.getRootNode().host : null);
    depth++;
  }
}

function injectUi(uiContainer, questionTextElement, mcqViewElement, uiContainerId, index) {
  let uiInjected = false;
  if (questionTextElement && questionTextElement.parentNode) {
    try {
      const oldUi = questionTextElement.parentNode.querySelector(`#${uiContainerId}`);
      if (oldUi) oldUi.remove();
      questionTextElement.parentNode.insertBefore(uiContainer, questionTextElement.nextSibling);
      uiInjected = true;
    } catch (e) {
      console.warn(`NetAcad UI: Failed injection after questionTextElement for Q${index + 1}`);
    }
  }

  if (!uiInjected && mcqViewElement && mcqViewElement.shadowRoot) {
    const oldUi = mcqViewElement.shadowRoot.querySelector(`#${uiContainerId}`);
    if (oldUi) oldUi.remove();
    mcqViewElement.shadowRoot.appendChild(uiContainer);
    uiInjected = true;
  }

  // Ensure parent containers & option wrappers never clip options or block scrolling
  if (uiInjected) {
    fixContainerScrollAndOverflow(uiContainer);
    if (mcqViewElement) {
      fixContainerScrollAndOverflow(mcqViewElement);
      if (mcqViewElement.shadowRoot) {
        const optionEls = mcqViewElement.shadowRoot.querySelectorAll(
          ".component__options, .mcq__options, [class*='options'], [class*='body']"
        );
        optionEls.forEach((el) => fixContainerScrollAndOverflow(el));
      }
    }
    if (questionTextElement) fixContainerScrollAndOverflow(questionTextElement);
  }

  return uiInjected;
}

async function handleRefreshAction(questionText, answerTexts, apiKey, aiAnswerDisplay, badge, mcqViewElement, index) {
  if (!aiAnswerDisplay) return;

  if (questionText === "Question text not found" || questionText.startsWith("Error:")) {
    aiAnswerDisplay.textContent = questionText;
    return;
  }

  aiAnswerDisplay.textContent = "Asking the AI assistant...";
  badge.textContent = "Working";
  badge.style.backgroundColor = "#fdf1e2";
  badge.style.color = "#92400e";
  badge.style.borderColor = "#f3d9ae";
  badge.classList.remove("ai-badge-settle");

  const fetchFn = typeof getAiAnswer === "function" ? getAiAnswer : (window.getAiAnswer || globalThis.getAiAnswer);
  const detectTypeFn = typeof detectMcqInputType === "function" ? detectMcqInputType : (window.detectMcqInputType || globalThis.detectMcqInputType);
  const qType = detectTypeFn && mcqViewElement ? detectTypeFn(mcqViewElement) : null;
  const images = await extractQuestionImagesAsBase64(mcqViewElement, questionText);
  const rawAiResponse = await fetchFn(questionText, answerTexts, apiKey, qType, images);

  if (rawAiResponse && !isErrorMessage(rawAiResponse)) {
    badge.textContent = "Done";
    badge.style.backgroundColor = "#e7f4ec";
    badge.style.color = "#166534";
    badge.style.borderColor = "#bfe3cd";
    badge.classList.add("ai-badge-settle");

    const multiAnswerSeparator = " /// ";
    aiAnswerDisplay.textContent = "";
    if (rawAiResponse.includes(multiAnswerSeparator)) {
      const individualAnswers = rawAiResponse.split(multiAnswerSeparator).map((a) => a.trim()).filter(Boolean);
      aiAnswerDisplay.appendChild(buildAnswerNode("AI Suggestions:", individualAnswers));
    } else {
      aiAnswerDisplay.appendChild(buildAnswerNode("AI Suggestion:", [rawAiResponse]));
    }

    const stored = await chrome.storage.sync.get(["autoSelect", "autoSubmit"]);
    if (stored.autoSelect !== false) {
      await autoSelectOptionsInDom(mcqViewElement, rawAiResponse);
    }
    if (stored.autoSubmit === true) {
      await autoSubmitQuestion(mcqViewElement);
    }
  } else {
    badge.textContent = "Error";
    badge.style.backgroundColor = "#fdecea";
    badge.style.color = "#8f1d14";
    badge.style.borderColor = "#f5c6c0";
    badge.classList.remove("ai-badge-settle");
    aiAnswerDisplay.textContent = rawAiResponse || "Error: No response from AI provider.";
  }
}

async function processSingleQuestion(mcqViewElement, index, apiKey, preFetchedAiAnswer = null) {
  const uiContainerId = `netacad-ai-q-${index}`;

  if (mcqViewElement && mcqViewElement.shadowRoot) {
    const existingUi = mcqViewElement.shadowRoot.querySelector(`#${uiContainerId}`);
    if (existingUi) existingUi.remove();
  }

  const { uiContainer, aiAnswerDisplay, refreshButton, autoSelectButton, copyButton, badge } = createAiAssistantUI(uiContainerId, index);

  const isMatching = mcqViewElement && mcqViewElement.tagName && mcqViewElement.tagName.toLowerCase() === "object-matching-view";
  let questionText, answerElements, questionTextElement, answerTexts;

  if (isMatching) {
    const m = extractMatchingQuestion(mcqViewElement, index);
    questionText = m.questionText;
    questionTextElement = m.questionTextElement;
    answerTexts = [
      ...m.categories.map((c) => `[CATEGORY CIRCLE ${c.letter}] ${c.text}`),
      ...m.options.map((o, i) => `[OPTION ${i + 1}] ${o.text}`),
    ];
    answerElements = [];
    if (questionText && !questionText.startsWith("Error") && m.categories.length && m.options.length) {
      questionText = `MATCHING QUESTION. ${questionText}\nCategories: ${m.categories
        .map((c) => `Circle ${c.letter}=${c.text}`)
        .join(" | ")}\nOptions: ${m.options.map((o, i) => `${i + 1}=${o.text}`).join(" | ")}`;
    }
  } else {
    const ex = extractQuestionAndAnswers(mcqViewElement, index);
    questionText = ex.questionText;
    answerElements = ex.answerElements;
    questionTextElement = ex.questionTextElement;
    answerTexts = processAnswerElements(answerElements, index);
  }

  updateUiAndLogsPostExtraction(aiAnswerDisplay, questionText, answerTexts, index);
  injectUi(uiContainer, questionTextElement, mcqViewElement, uiContainerId, index);

  refreshButton.addEventListener("click", () =>
    handleRefreshAction(questionText, answerTexts, apiKey, aiAnswerDisplay, badge, mcqViewElement, index)
  );

  autoSelectButton.addEventListener("click", async () => {
    const currentText = aiAnswerDisplay.innerText || "";
    await autoSelectOptionsInDom(mcqViewElement, currentText);
  });

  copyButton.addEventListener("click", () => {
    const textToCopy = aiAnswerDisplay.innerText.replace("AI Suggestions:", "").replace("AI Suggestion:", "").trim();
    navigator.clipboard.writeText(textToCopy).then(() => {
      copyButton.textContent = "Copied!";
      setTimeout(() => (copyButton.textContent = "Copy"), 1500);
    });
  });

  if (preFetchedAiAnswer === "BATCH_PROCESSING_STARTED") {
    aiAnswerDisplay.textContent = "Asking the AI assistant for all questions on this page...";
    badge.textContent = "Working";
    badge.style.backgroundColor = "#fdf1e2";
    badge.style.color = "#92400e";
    badge.style.borderColor = "#f3d9ae";
    badge.classList.remove("ai-badge-settle");
  } else if (preFetchedAiAnswer) {
    if (isErrorMessage(preFetchedAiAnswer)) {
      badge.textContent = "Error";
      badge.style.backgroundColor = "#fdecea";
      badge.style.color = "#8f1d14";
      badge.style.borderColor = "#f5c6c0";
      badge.classList.remove("ai-badge-settle");
      aiAnswerDisplay.textContent = preFetchedAiAnswer;
    } else {
      badge.textContent = "Done";
      badge.style.backgroundColor = "#e7f4ec";
      badge.style.color = "#166534";
      badge.style.borderColor = "#bfe3cd";
      badge.classList.add("ai-badge-settle");

      const multiAnswerSeparator = " /// ";
      aiAnswerDisplay.textContent = "";
      if (preFetchedAiAnswer.includes(multiAnswerSeparator)) {
        const individualAnswers = preFetchedAiAnswer.split(multiAnswerSeparator).map((a) => a.trim()).filter(Boolean);
        aiAnswerDisplay.appendChild(buildAnswerNode("AI Suggestions:", individualAnswers));
      } else {
        aiAnswerDisplay.appendChild(buildAnswerNode("AI Suggestion:", [preFetchedAiAnswer]));
      }

      const stored = await chrome.storage.sync.get(["autoSelect", "autoSubmit"]);
      const isAutoPilot = (typeof isAutonomousRunning !== "undefined" && isAutonomousRunning) ||
                          (typeof window !== "undefined" && window.isAutonomousRunning) ||
                          (typeof globalThis !== "undefined" && globalThis.isAutonomousRunning);
      const isScrollerActive = (typeof isCourseScrollerRunning !== "undefined" && isCourseScrollerRunning) ||
                               (typeof window !== "undefined" && window.isCourseScrollerRunning) ||
                               (typeof globalThis !== "undefined" && globalThis.isCourseScrollerRunning);
      const shouldAutoSelect = isAutoPilot || isScrollerActive || stored.autoSelect !== false;
      const shouldAutoSubmit = isAutoPilot || isScrollerActive || stored.autoSubmit === true;

      let selectedCount = 1;
      if (shouldAutoSelect) {
        const resCount = await autoSelectOptionsInDom(mcqViewElement, preFetchedAiAnswer);
        if (typeof resCount === "number") selectedCount = resCount;
      }
      if (shouldAutoSubmit && selectedCount > 0) {
        await autoSubmitQuestion(mcqViewElement);
      }
      return selectedCount > 0;
    }
  } else {
    if (questionText !== "Question text not found" && !questionText.startsWith("Error:") && answerTexts.length > 0) {
      await handleRefreshAction(questionText, answerTexts, apiKey, aiAnswerDisplay, badge, mcqViewElement, index);
    }
  }
}

const exportsList = {
  getShadowRoots,
  createAiAssistantUI,
  extractQuestionImagesAsBase64,
  extractQuestionAndAnswers,
  extractMatchingQuestion,
  processAnswerElements,
  detectMcqInputType,
  dispatchFullClickSequence,
  findExactMatchingElements,
  processMatchingPairsSequentially,
  autoClickAllCheckButtonsOnPage,
  autoInteractWithPageComponents,
  detectQuizOrCheckYourUnderstandingOnPage,
  autoCompleteVideosOnPage,
  autoScrollModulePage,
  isTocItemCompleted,
  parseThreeLevelCourseToC,
  expandIncompleteTocSections,
  clickCurriculumNextButton,
  clickQuizStartButtonIfPresent,
  syncQuestionExhibitTab,
  navigateToFirstIncompleteLevel3Item,
  navigateToNextSubModule,
  autoSelectOptionsInDom,
  autoSubmitQuestion,
  autoSubmitCurrentQuestion,
  detectFinalSubmitPage,
  clickFirstUnansweredQuestionOnSubmitPage,
  detectQuizResultPage,
  detectQuizFailedResultPage,
  readQuizResultScorePercent,
  clickQuizResetButton,
  confirmAndSubmitFinalAssessment,
  clickQuestionTabByIndex,
  clickNextQuestionButton,
  clickNextQuestionTab,
  updateUiAndLogsPostExtraction,
  injectUi,
  handleRefreshAction,
  processSingleQuestion,
};

if (typeof window !== "undefined") {
  Object.assign(window, exportsList);
}

if (typeof globalThis !== "undefined") {
  Object.assign(globalThis, exportsList);
}