/**
 * 孫葛數學線上題庫 前端互動核心
 * 1. 首頁即時搜尋與多維度連動篩選：
 *    - 未輸入搜尋字詞時：僅展示與統計「公開 (public)」影片，不公開講義清單不外露。
 *    - 輸入題號／編號／關鍵字時：同時檢索「公開 + 不公開 (unlisted)」全部題庫，精準題號排第一。
 * 2. 題目頁 YouTube 時間戳記一鍵跳轉播放
 * 3. 按需載入 MathJax（僅在含有 LaTeX 公式的頁面載入，大幅加速手機版開啟速度）
 */
document.addEventListener("DOMContentLoaded", () => {
  initOnDemandMathJax();
  initTimestampButtons();
  initHomepageProblemBank();
});

/* 1️⃣ 按需載入 MathJax v3 */
function initOnDemandMathJax() {
  if (document.querySelector(".arithmatex") && !window.MathJax) {
    window.MathJax = {
      tex: {
        inlineMath: [["\\(", "\\)"]],
        displayMath: [["\\[", "\\]"]],
        processEscapes: true,
        processEnvironments: true,
      },
      options: {
        ignoreHtmlClass: ".*|",
        processHtmlClass: "arithmatex",
      },
    };
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js";
    script.async = true;
    document.head.appendChild(script);
  }
}

/* 2️⃣ 題目頁時間戳記點擊跳轉 */
function initTimestampButtons() {
  const player = document.getElementById("sg-yt-player");
  if (!player) return;
  const videoId = player.getAttribute("data-videoid");
  if (!videoId) return;

  document.querySelectorAll(".sg-ts-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sec = parseInt(btn.getAttribute("data-seconds") || "0", 10);
      player.src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?start=${sec}&autoplay=1&rel=0`;
      player.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
}

/* 3️⃣ 首頁即時檢索與多維度篩選系統 */
function normalizeCode(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function normalizeAlnumOnly(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[\s_.-]+/g, "");
}

function initHomepageProblemBank() {
  const app = document.getElementById("sg-problem-bank-app");
  if (!app) return;

  const searchInput = document.getElementById("sg-search-input");
  const clearBtn = document.getElementById("sg-clear-btn");
  const catSelect = document.getElementById("sg-filter-cat");
  const schoolSelect = document.getElementById("sg-filter-school");
  const yearSelect = document.getElementById("sg-filter-year");
  const statusBar = document.getElementById("sg-status-bar");
  const resultsList = document.getElementById("sg-results-list");
  const loadMoreBtn = document.getElementById("sg-load-more-btn");

  const PUBLIC_CAT_LABELS = {
    "highschool-exams": "🏫 名校高中段考",
    "gsat-mocks": "🎯 學測與模擬考",
    topics: "📐 單元練功坊",
    "junior-high": "📘 國中會考基測",
    "math-talks": "💡 數學觀念雜談",
  };
  const ALL_CAT_LABELS = {
    ...PUBLIC_CAT_LABELS,
    "handout-codes": "🔖 講義題號專屬",
  };

  const PAGE_SIZE = 8;
  let allVideos = [];
  let publicVideos = [];
  let filteredVideos = [];
  let renderedCount = 0;

  const urlParams = new URLSearchParams(window.location.search);
  const indexVer = app.getAttribute("data-index-ver") || "";
  const indexUrl =
    "assets/videos_index.json" + (indexVer ? `?v=${encodeURIComponent(indexVer)}` : "");

  fetch(indexUrl)
    .then((res) => {
      if (!res.ok) throw new Error("無法載入題庫索引");
      return res.json();
    })
    .then((data) => {
      allVideos = data.map((item) => {
        const kwRawTokens = (item.k || "").toLowerCase().split(/\s+/).filter(Boolean);
        const normKwSet = new Set();
        kwRawTokens.forEach((tok) => {
          const n1 = normalizeCode(tok);
          const n2 = normalizeAlnumOnly(tok);
          if (n1) normKwSet.add(n1);
          if (n2) normKwSet.add(n2);
        });
        const normTitle = normalizeCode(item.t);
        const alnumTitle = normalizeAlnumOnly(item.t);
        const normKwTokens = Array.from(normKwSet);
        return {
          ...item,
          _searchLower: `${item.t} ${item.s} ${item.y} ${item.u} ${item.k}`.toLowerCase(),
          _titleLower: item.t.toLowerCase(),
          _normTitle: normTitle,
          _alnumTitle: alnumTitle,
          _kwTokens: kwRawTokens,
          _normKwTokens: normKwTokens,
          _normSearch: `${normTitle} ${alnumTitle} ${normKwTokens.join(" ")}`,
        };
      });
      publicVideos = allVideos.filter((v) => v.p === 1);

      populateCategoryOptions();

      if (urlParams.get("q")) searchInput.value = urlParams.get("q");
      if (urlParams.get("cat")) catSelect.value = urlParams.get("cat");
      updateDependentFilters();
      if (urlParams.get("school")) schoolSelect.value = urlParams.get("school");
      if (urlParams.get("year")) yearSelect.value = urlParams.get("year");

      applyFilters();
    })
    .catch((err) => {
      statusBar.textContent = `⚠️ 題庫索引載入失敗：${err.message}`;
    });

  function populateCategoryOptions() {
    const counts = {};
    publicVideos.forEach((v) => {
      counts[v.c] = (counts[v.c] || 0) + 1;
    });
    catSelect.innerHTML = `<option value="">📂 全部公開分類（${publicVideos.length.toLocaleString()}）</option>`;
    Object.keys(PUBLIC_CAT_LABELS).forEach((slug) => {
      if (counts[slug]) {
        const opt = document.createElement("option");
        opt.value = slug;
        opt.textContent = `${PUBLIC_CAT_LABELS[slug]}（${counts[slug]}）`;
        catSelect.appendChild(opt);
      }
    });
  }

  function naturalCompare(a, b) {
    return a.localeCompare(b, "zh-Hant", { numeric: true });
  }

  // 下拉選單僅統計公開影片，避免未輸入編號時透過下拉選單翻出不公開清單
  function updateDependentFilters() {
    const selectedCat = catSelect.value;
    const prevSchool = schoolSelect.value;
    const prevYear = yearSelect.value;

    const baseSubset = selectedCat
      ? publicVideos.filter((v) => v.c === selectedCat)
      : publicVideos;

    const schoolCounts = {};
    const yearCounts = {};
    baseSubset.forEach((v) => {
      if (v.s) schoolCounts[v.s] = (schoolCounts[v.s] || 0) + 1;
      if (v.y) yearCounts[v.y] = (yearCounts[v.y] || 0) + 1;
    });

    const schoolsSorted = Object.keys(schoolCounts).sort((a, b) => {
      if (selectedCat === "junior-high") return naturalCompare(b, a);
      return schoolCounts[b] - schoolCounts[a] || naturalCompare(a, b);
    });

    schoolSelect.innerHTML = `<option value="">🏫 全部學校／考試／單元（${schoolsSorted.length}）</option>`;
    schoolsSorted.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = `${s}（${schoolCounts[s]}）`;
      schoolSelect.appendChild(opt);
    });
    if (schoolCounts[prevSchool]) schoolSelect.value = prevSchool;

    const yearsSorted = Object.keys(yearCounts).sort((a, b) => naturalCompare(b, a));
    yearSelect.innerHTML = `<option value="">📅 全部年度</option>`;
    yearsSorted.forEach((y) => {
      const opt = document.createElement("option");
      opt.value = y;
      opt.textContent = `${y}（${yearCounts[y]}）`;
      yearSelect.appendChild(opt);
    });
    yearSelect.disabled = yearsSorted.length === 0;
    if (yearCounts[prevYear]) yearSelect.value = prevYear;
  }

  function parseQueryTokens(raw) {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return { exactPhrase: "", tokens: [] };
    if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length > 2) {
      return { exactPhrase: trimmed.slice(1, -1), tokens: [] };
    }
    const cleaned = trimmed.replace(/[【】\[\]]+/g, " ").trim();
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    return { exactPhrase: "", tokens };
  }

  function applyFilters() {
    const rawQ = searchInput.value;
    const hasSearchText = rawQ.trim().length > 0;
    const cat = catSelect.value;
    const school = schoolSelect.value;
    const year = yearSelect.value;

    const hasAnyFilter = Boolean(hasSearchText || cat || school || year);
    clearBtn.hidden = !hasAnyFilter;

    const { exactPhrase, tokens } = parseQueryTokens(rawQ);
    const singleToken = tokens.length === 1 ? tokens[0] : "";
    const normWholeQuery = normalizeCode(rawQ.trim());
    const alnumWholeQuery = normalizeAlnumOnly(rawQ.trim());
    const isCodeLikeMultiToken =
      tokens.length >= 2 && /^[a-z0-9._-]+$/i.test(normWholeQuery);

    // 核心邏輯：有輸入搜尋文字時才開放檢索不公開影片；空白瀏覽時只顯示公開影片！
    const sourcePool = hasSearchText ? allVideos : publicVideos;
    const hasDropdownFilter = Boolean(cat || school || year);

    const matchesTextQuery = (v) => {
      if (exactPhrase) {
        const normExact = normalizeCode(exactPhrase);
        return (
          v._searchLower.includes(exactPhrase) ||
          (normExact.length >= 2 && v._normSearch.includes(normExact))
        );
      }
      if (tokens.length > 0) {
        // 支援中間含空白／底線／連字號的講義代碼雙向互搜（例如輸入 "inea 1"、"als 16 3"、"jhbt 101 34"）
        if (
          isCodeLikeMultiToken &&
          (v._normSearch.includes(normWholeQuery) ||
            (alnumWholeQuery && v._normSearch.includes(alnumWholeQuery)))
        ) {
          return true;
        }
        for (let i = 0; i < tokens.length; i++) {
          const tok = tokens[i];
          const normTok = normalizeCode(tok);
          if (
            !v._searchLower.includes(tok) &&
            !(normTok.length >= 2 && v._normSearch.includes(normTok))
          ) {
            return false;
          }
        }
      }
      return true;
    };

    filteredVideos = sourcePool.filter((v) => {
      if (cat && v.c !== cat) return false;
      if (school && v.s !== school) return false;
      if (year && v.y !== year) return false;
      return matchesTextQuery(v);
    });

    // 將題號／編號「完全吻合」的結果排在最上方（例如搜 pan1 時，pan_1 排在 pan_10 前面）
    if (hasSearchText) {
      const targetLow = singleToken || rawQ.trim().toLowerCase();
      const targetNorm = normWholeQuery;
      const targetAlnum = alnumWholeQuery;
      filteredVideos = [...filteredVideos].sort((a, b) => {
        const score = (item) => {
          if (
            item._titleLower === targetLow ||
            item._kwTokens.includes(targetLow) ||
            (targetNorm &&
              (item._normTitle === targetNorm || item._normKwTokens.includes(targetNorm))) ||
            (targetAlnum &&
              (item._alnumTitle === targetAlnum || item._normKwTokens.includes(targetAlnum)))
          ) {
            return 0;
          }
          // 處理同名多版本如 "eva2（版本 1）"
          if (
            item._titleLower.startsWith(targetLow + "（") ||
            (targetNorm && item._normTitle.startsWith(targetNorm + "（"))
          ) {
            return 1;
          }
          if (
            item._titleLower.startsWith(targetLow) ||
            (targetNorm &&
              (item._normTitle.startsWith(targetNorm) ||
                item._normKwTokens.some((k) => k.startsWith(targetNorm))))
          ) {
            return 2;
          }
          return 3;
        };
        return score(a) - score(b);
      });
    }

    const nextParams = new URLSearchParams();
    if (hasSearchText) nextParams.set("q", rawQ.trim());
    if (cat) nextParams.set("cat", cat);
    if (school) nextParams.set("school", school);
    if (year) nextParams.set("year", year);
    const qs = nextParams.toString();
    const nextUrl = window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash;
    window.history.replaceState(null, "", nextUrl);

    resultsList.innerHTML = "";
    renderedCount = 0;

    // 剛進首頁尚未輸入關鍵字或選擇下拉分類時，不展開題目清單，讓下方「關於孫葛」直接呈現在第一畫面！
    if (!hasAnyFilter) {
      statusBar.textContent = `💡 輸入講義編號或選擇上方分類即可立即找題（站內共收錄 ${publicVideos.length.toLocaleString()} 部公開解析與數千部講義專屬影片）`;
      resultsList.hidden = true;
      loadMoreBtn.hidden = true;
      return;
    }

    resultsList.hidden = false;

    if (filteredVideos.length === 0) {
      loadMoreBtn.hidden = true;
      if (hasSearchText && hasDropdownFilter) {
        const globalHitsCount = allVideos.filter(matchesTextQuery).length;
        if (globalHitsCount > 0) {
          statusBar.textContent = "";
          const msgSpan = document.createElement("span");
          msgSpan.textContent = `😕 目前選取的分類篩選下無結果，但全站其實有 ${globalHitsCount.toLocaleString()} 部相符影片！`;
          const rescueBtn = document.createElement("button");
          rescueBtn.type = "button";
          rescueBtn.className = "sg-reset-filter-btn";
          rescueBtn.textContent = `👉 點此清除分類限制（顯示這 ${globalHitsCount.toLocaleString()} 部）`;
          rescueBtn.addEventListener("click", () => {
            catSelect.value = "";
            schoolSelect.value = "";
            yearSelect.value = "";
            updateDependentFilters();
            applyFilters();
          });
          statusBar.appendChild(msgSpan);
          statusBar.appendChild(rescueBtn);
          return;
        }
      }
      statusBar.textContent = "😕 找不到符合條件的解析影片，請確認題號拼寫是否正確再試一次。";
      return;
    }

    if (hasSearchText) {
      statusBar.textContent = `🎯 搜尋結果：共找到 ${filteredVideos.length.toLocaleString()} 部解析影片（含講義編號專屬題庫）`;
    } else {
      statusBar.textContent = `📂 公開分類篩選：共 ${filteredVideos.length.toLocaleString()} 部公開影片（欲查講義專屬題號請於上方搜尋框輸入編號）`;
    }
    renderNextBatch();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderNextBatch() {
    const slice = filteredVideos.slice(renderedCount, renderedCount + PAGE_SIZE);
    const frag = document.createDocumentFragment();

    slice.forEach((v) => {
      const card = document.createElement("div");
      card.className = "sg-result-card";

      const tagsHtml = [];
      if (ALL_CAT_LABELS[v.c]) {
        tagsHtml.push(`<span class="sg-mini-tag">${escapeHtml(ALL_CAT_LABELS[v.c])}</span>`);
      }
      if (v.p === 0) {
        tagsHtml.push('<span class="sg-mini-tag">🔒 編號查詢專屬</span>');
      }
      if (v.s && v.c !== "handout-codes") {
        tagsHtml.push(`<span class="sg-mini-tag">${escapeHtml(v.s)}</span>`);
      }
      if (v.u && v.u !== v.s && v.c !== "handout-codes") {
        tagsHtml.push(`<span class="sg-mini-tag">${escapeHtml(v.u)}</span>`);
      }
      if (v.k) {
        tagsHtml.push(`<span class="sg-mini-tag">🏷️ ${escapeHtml(v.k)}</span>`);
      }

      card.innerHTML = `
        <div class="sg-result-top">
          <div>
            <a class="sg-result-title" href="v/${encodeURIComponent(v.i)}/">${escapeHtml(v.t)}</a>
            <div class="sg-result-tags">${tagsHtml.join("")}</div>
          </div>
          <button type="button" class="sg-preview-btn" data-vid="${escapeHtml(v.i)}">▶ 直接預覽</button>
        </div>
        <div class="sg-inline-player" hidden></div>
      `;

      const previewBtn = card.querySelector(".sg-preview-btn");
      const playerSlot = card.querySelector(".sg-inline-player");
      previewBtn.addEventListener("click", () => {
        const isOpen = !playerSlot.hidden;
        if (isOpen) {
          playerSlot.innerHTML = "";
          playerSlot.hidden = true;
          previewBtn.classList.remove("is-active");
          previewBtn.textContent = "▶ 直接預覽";
        } else {
          playerSlot.hidden = false;
          playerSlot.innerHTML = `
            <div class="sg-video-wrap" style="margin:0.4rem 0 0;">
              <iframe src="https://www.youtube.com/embed/${encodeURIComponent(v.i)}?autoplay=1&rel=0"
                title="${escapeHtml(v.t)}"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowfullscreen></iframe>
            </div>
          `;
          previewBtn.classList.add("is-active");
          previewBtn.textContent = "✕ 收合影片";
        }
      });

      frag.appendChild(card);
    });

    resultsList.appendChild(frag);
    renderedCount += slice.length;

    const remaining = filteredVideos.length - renderedCount;
    if (remaining > 0) {
      loadMoreBtn.hidden = false;
      loadMoreBtn.textContent = `顯示更多題目（還有 ${remaining.toLocaleString()} 部）`;
    } else {
      loadMoreBtn.hidden = true;
    }
  }

  let debounceTimer = null;
  const triggerInputSearch = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(applyFilters, 80);
  };

  searchInput.addEventListener("input", triggerInputSearch);
  searchInput.addEventListener("compositionend", triggerInputSearch);
  searchInput.addEventListener("keyup", (e) => {
    if (e.key === "Enter") {
      clearTimeout(debounceTimer);
      applyFilters();
    }
  });

  catSelect.addEventListener("change", () => {
    schoolSelect.value = "";
    yearSelect.value = "";
    updateDependentFilters();
    applyFilters();
  });
  schoolSelect.addEventListener("change", applyFilters);
  yearSelect.addEventListener("change", applyFilters);

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    catSelect.value = "";
    schoolSelect.value = "";
    yearSelect.value = "";
    updateDependentFilters();
    applyFilters();
    searchInput.focus();
  });

  loadMoreBtn.addEventListener("click", renderNextBatch);
}
