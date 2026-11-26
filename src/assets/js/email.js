import { esc, fmtDateTime, showAlert, requireAdminPage } from "./admin-common.js";

const api = () => window.FabricNowAPI;
const $ = (id) => document.getElementById(id);
const LABEL = { custom: "Specific addresses", subscribers: "All subscribers", new_drops: "New-drops list", sales: "Sales list", test: "Test" };
let timer = null;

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
    try { await api().storeEmailTest(to); showAlert(`Test email sent to ${to}. Check that inbox (and spam).`, "success"); }
    catch (err) { showAlert(err.message); }
    finally { btn.disabled = false; btn.textContent = "Test"; }
  });

  $("mailForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const audience = $("mAudience").value;
    const where = audience === "custom" ? "these addresses" : $("mAudience").selectedOptions[0].text.toLowerCase();
    if (!confirm(`Send "${$("mSubject").value.trim()}" to ${where}? This can't be undone.`)) return;
    const btn = $("mSend"); btn.disabled = true;
    try {
      const r = await api().storeEmailSend({ audience, to: $("mTo").value, subject: $("mSubject").value, body: $("mBody").value });
      showAlert(`Sending to ${r.queued} recipient${r.queued === 1 ? "" : "s"}. Progress shows under Recent sends.`, "success");
      $("mSubject").value = ""; $("mBody").value = ""; $("mTo").value = "";
      await refresh();
    } catch (err) { showAlert(err.message); }
    finally { btn.disabled = false; }
  });

  refresh();
});
