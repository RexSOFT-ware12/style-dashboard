import { esc, fmtDateTime, showAlert, requireAdminPage } from "./admin-common.js";

const api = () => window.FabricNowAPI;
const $ = (id) => document.getElementById(id);
const LABEL = { custom: "Specific addresses", subscribers: "All subscribers", new_drops: "New-drops list", sales: "Sales list", test: "Test" };
let timer = null;
const brand = { bannerUrl: "", signatureImageUrl: "" };

function paintBrand() {
  $("bPreview").innerHTML = brand.bannerUrl ? `<img src="${esc(brand.bannerUrl)}" alt="" class="img-fluid rounded border">` : '<div class="small text-secondary">No banner yet.</div>';
  $("sPreview").innerHTML = brand.signatureImageUrl ? `<img src="${esc(brand.signatureImageUrl)}" alt="" style="max-width:140px" class="rounded border">` : "";
  $("bClear").classList.toggle("d-none", !brand.bannerUrl);
  $("sClear").classList.toggle("d-none", !brand.signatureImageUrl);
}

async function loadBrand() {
  try {
    const { branding } = await api().storeEmailBranding();
    brand.bannerUrl = branding.bannerUrl; brand.signatureImageUrl = branding.signatureImageUrl;
    $("bLink").value = branding.bannerLink; $("bAlt").value = branding.bannerAlt; $("sText").value = branding.signature;
    paintBrand();
  } catch (err) { showAlert(err.message); }
}

async function pickImage(input, key) {
  const file = input.files[0];
  if (!file) return;
  try {
    showAlert("Uploading image…", "info");
    brand[key] = (await api().storeEmailUploadImage(file)).url;
    paintBrand();
    showAlert("Image uploaded. Press Save to keep it.", "success");
  } catch (err) { showAlert(err.message); }
  input.value = "";
}

function syncAudience() {
  const custom = $("mAudience").value === "custom";
  $("mToWrap").classList.toggle("d-none", !custom);
  $("mHint").textContent = custom
    ? "Replies go to your support mailbox."
    : "Subscriber emails include an unsubscribe link automatically. Replies go to your support mailbox.";
}

function renderHistory(items) {
  $("history").innerHTML = items.length
    ? items.map((h) => `<li class="list-group-item">
        <div class="d-flex justify-content-between gap-2"><span class="fw-medium text-truncate">${esc(h.subject)}</span>
          <span class="badge ${h.status === "done" ? "bg-success" : h.status === "failed" ? "bg-danger" : "bg-warning text-dark"}">${esc(h.status)}</span></div>
        <div class="small text-secondary">${esc(LABEL[h.audience] || h.audience)} · ${h.sent}/${h.total} sent${h.failed ? `, ${h.failed} failed` : ""} · ${fmtDateTime(h.createdAt)}</div>
        ${h.lastError ? `<div class="small text-danger">${esc(h.lastError)}</div>` : ""}</li>`).join("")
    : '<li class="list-group-item text-secondary small">Nothing sent yet.</li>';
}

async function refresh() {
  try {
    const s = await api().storeEmailStatus();
    $("setupNotice").classList.toggle("d-none", s.configured);
    $("fromAddr").textContent = s.configured ? s.from : "Not set up";
    $("fromHost").textContent = `${s.host}:${s.port}`;
    renderHistory(s.history);
    const sending = s.history.some((h) => h.status === "sending");
    clearTimeout(timer);
    if (sending) timer = setTimeout(refresh, 3000);
  } catch (err) { showAlert(err.message); }
}

document.addEventListener("DOMContentLoaded", async () => {
  if (!(await requireAdminPage("email.html"))) return;
  $("mAudience").addEventListener("change", syncAudience);
  syncAudience();

  $("testBtn").addEventListener("click", async () => {
    const to = $("testTo").value.trim();
    if (!to) return showAlert("Enter an email address to send the test to.");
    const btn = $("testBtn"); btn.disabled = true; btn.textContent = "Sending…";
    try {
      await api().storeEmailTest({ to, subject: $("mSubject").value, body: $("mBody").value, includeBanner: $("mBanner").checked, includeSignature: $("mSignature").checked }); showAlert(`Test email sent to ${to}. Check that inbox (and spam).`, "success"); }
    catch (err) { showAlert(err.message); }
    finally { btn.disabled = false; btn.textContent = "Test"; }
  });

  // "Insert link": adds [label](url) at the cursor (or around the selected text).
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-link-for]");
    if (!btn) return;
    const box = $(btn.dataset.linkFor);
    const selected = box.value.slice(box.selectionStart, box.selectionEnd);
    const label = window.prompt("Text people will click (for example: Shop the sale)", selected || "");
    if (!label) return;
    let url = (window.prompt("Where should it go? (for example: https://www.fabricnow.pro/shop)", "https://") || "").trim();
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(url)) url = `mailto:${url}`;
    if (/^www\./i.test(url)) url = `https://${url}`;
    if (!/^(https?:\/\/|mailto:)\S+$/i.test(url)) return showAlert("A link must start with https:// (or be an email address).");
    const link = `[${label.replace(/[\[\]\n]/g, " ").trim()}](${url.replace(/[)\s]/g, "")})`;
    const { selectionStart: a, selectionEnd: z } = box;
    box.value = box.value.slice(0, a) + link + box.value.slice(z);
    box.focus();
    box.setSelectionRange(a + link.length, a + link.length);
  });
  $("bFile").addEventListener("change", (e) => pickImage(e.target, "bannerUrl"));
  $("sFile").addEventListener("change", (e) => pickImage(e.target, "signatureImageUrl"));
  $("bClear").addEventListener("click", () => { brand.bannerUrl = ""; paintBrand(); });
  $("sClear").addEventListener("click", () => { brand.signatureImageUrl = ""; paintBrand(); });
  $("brandForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api().storeSetEmailBranding({ bannerUrl: brand.bannerUrl, bannerLink: $("bLink").value, bannerAlt: $("bAlt").value, signature: $("sText").value, signatureImageUrl: brand.signatureImageUrl });
      showAlert("Banner and signature saved.", "success");
    } catch (err) { showAlert(err.message); }
  });

  $("mailForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const audience = $("mAudience").value;
    const where = audience === "custom" ? "these addresses" : $("mAudience").selectedOptions[0].text.toLowerCase();
    if (!confirm(`Send "${$("mSubject").value.trim()}" to ${where}? This can't be undone.`)) return;
    const btn = $("mSend"); btn.disabled = true;
    try {
      const r = await api().storeEmailSend({ audience, to: $("mTo").value, subject: $("mSubject").value, body: $("mBody").value, includeBanner: $("mBanner").checked, includeSignature: $("mSignature").checked });
      showAlert(`Sending to ${r.queued} recipient${r.queued === 1 ? "" : "s"}. Progress shows under Recent sends.`, "success");
      $("mSubject").value = ""; $("mBody").value = ""; $("mTo").value = "";
      await refresh();
    } catch (err) { showAlert(err.message); }
    finally { btn.disabled = false; }
  });

  loadBrand();
  refresh();
});
