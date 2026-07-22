(function () {
  "use strict";

  const FIXED_GOAL = 350;
  const DEFAULT_DONATION_FLASH_MS = 1750;

  const state = {
    goal: FIXED_GOAL,
    current: 0,
    currency: "EUR",
    showPercent: true,
    showAmounts: true,
  };

  const el = {
    barWrap: document.querySelector(".bar-wrap"),
    lightningVideo: document.getElementById("donationLightning"),
    fill: document.getElementById("barFill"),
    currentAmount: document.getElementById("currentAmount"),
    targetAmount: document.getElementById("targetAmount"),
    amountsCurrency: document.getElementById("amountsCurrency"),
    percentLine: document.getElementById("percentLine"),
    amountsLine: document.getElementById("amountsLine"),
  };

  let donationFlashTimer = null;
  let donationFlashDurationMs = DEFAULT_DONATION_FLASH_MS;

  function syncLightningDuration() {
    if (!el.lightningVideo || !Number.isFinite(el.lightningVideo.duration)) {
      return;
    }
    donationFlashDurationMs = Math.max(
      250,
      Math.round(el.lightningVideo.duration * 1000) + 80,
    );
  }

  if (el.lightningVideo) {
    el.lightningVideo.addEventListener("loadedmetadata", syncLightningDuration);
    if (el.lightningVideo.readyState >= 1) {
      syncLightningDuration();
    }
  }

  function setText(node, value) {
    if (node) node.textContent = value;
  }

  function setDisplay(node, value) {
    if (node) node.style.display = value;
  }

  function toNumber(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function formatAmount(value) {
    const amount = Number(value) || 0;
    return amount % 1 === 0 ? amount.toFixed(0) : amount.toFixed(2);
  }

  /* Symbole de devise court (€, $, £…) ou fallback sur le code */
  function currencySymbol(code) {
    const map = { EUR: "€", USD: "$", GBP: "£", CAD: "CA$", CHF: "CHF" };
    return map[code.toUpperCase()] || code;
  }

  function updateUi() {
    const pctRaw = state.goal > 0 ? (state.current / state.goal) * 100 : 0;
    const pct = clamp(pctRaw, 0, 100);

    el.fill.style.width = `${pct}%`;
    el.fill.classList.toggle("has-energy", pct > 0);
    el.fill.classList.toggle("goal-reached", pct >= 100);

    setText(el.currentAmount, formatAmount(state.current));
    setText(el.targetAmount, formatAmount(state.goal));
    setText(el.amountsCurrency, currencySymbol(state.currency));
    setText(el.percentLine, `${Math.round(pct)}%`);
    setDisplay(el.percentLine, state.showPercent ? "" : "none");
    setDisplay(el.amountsLine, state.showAmounts ? "" : "none");
  }

  function triggerDonationFlash() {
    if (!el.barWrap) {
      return;
    }

    el.barWrap.classList.remove("donation-flash");
    void el.barWrap.offsetWidth;
    el.barWrap.classList.add("donation-flash");

    if (el.lightningVideo) {
      el.lightningVideo.pause();
      el.lightningVideo.currentTime = 0;
      const playPromise = el.lightningVideo.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(function () {
          /* Lecture bloquee par le navigateur : on garde juste le fallback CSS. */
        });
      }
    }

    if (donationFlashTimer) {
      clearTimeout(donationFlashTimer);
    }
    donationFlashTimer = setTimeout(function () {
      el.barWrap.classList.remove("donation-flash");
    }, donationFlashDurationMs);
  }

  function setFromFields(fieldData) {
    if (!fieldData) {
      updateUi();
      return;
    }

    state.goal = FIXED_GOAL;
    state.current = Math.max(0, toNumber(fieldData.startAmount, state.current));
    state.currency = (fieldData.currency || state.currency).trim() || "EUR";
    state.showPercent = String(fieldData.showPercent ?? "true") !== "false";
    state.showAmounts = String(fieldData.showAmounts ?? "true") !== "false";

    updateUi();
  }

  function applyDonation(amount) {
    if (!Number.isFinite(amount) || amount <= 0) {
      return;
    }
    state.current = Math.min(state.current + amount, state.goal * 2);
    triggerDonationFlash();
    updateUi();
  }

  /* ── Événements StreamElements ── */
  window.addEventListener("onWidgetLoad", function (obj) {
    const detail = obj && obj.detail ? obj.detail : {};
    setFromFields(detail.fieldData);

    const sessionData =
      detail.session && detail.session.data ? detail.session.data : {};
    const tipData = sessionData["tip-total"] || sessionData["tips"] || null;
    if (tipData && typeof tipData.amount !== "undefined") {
      state.current = Math.max(
        state.current,
        toNumber(tipData.amount, state.current),
      );
      updateUi();
    }
  });

  window.addEventListener("onEventReceived", function (obj) {
    const detail = obj && obj.detail ? obj.detail : {};
    const listener = detail.listener;
    const event = detail.event || {};

    if (listener === "tip-latest") {
      applyDonation(toNumber(event.amount, 0));
    }

    if (listener === "kvstore:update" && event.key === "ssj2_goal_reset") {
      state.current = 0;
      updateUi();
    }
  });

  /* ── Prévisualisation locale (navigateur / fichier) ── */
  if (
    location.protocol.indexOf("http") === 0 ||
    location.protocol === "file:"
  ) {
    const isLocalPreviewHost =
      location.protocol === "file:" ||
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1";

    if (isLocalPreviewHost && document.body) {
      document.body.classList.add("local-preview");
    }

    setFromFields({
      startAmount: 0,
      currency: "EUR",
      showPercent: "true",
      showAmounts: "true",
    });

    /* Simulation : +10 EUR toutes les 1,8 s pour voir le remplissage */
    let tick = 0;
    setInterval(function () {
      tick += 1;
      if (tick % 4 === 0) {
        applyDonation(10);
      }
    }, 1800);
  }
})();
