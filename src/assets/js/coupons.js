import { Modal } from "bootstrap";
import { esc, fmtDate, showAlert, requireAdminPage } from "./admin-common.js";

const api = () => window.FabricNowAPI;
let modal;
let coupons = [];
let editingId = null;
let tiers = [];

const $ = (id) => document.getElementById(id);
const dateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

function discountLabel(c) {
  return c.type === "percent" ? `${c.value}% off` : `$${Number(c.value).toFixed(2)} off`;
}

function statusBadge(c) {
  const now = Date.now();
  if (!c.active) return '<span class="badge bg-secondary">Inactive</span>';
  if (c.expiresAt && new Date(c.expiresAt).getTime() < now) return '<span class="badge bg-warning-subtle text-warning-emphasis">Expired</span>';
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return '<span class="badge bg-info-subtle text-info-emphasis">Scheduled</span>';
  if (c.maxUses && c.usedCount >= c.maxUses) return '<span class="badge bg-warning-subtle text-warning-emphasis">Used up</span>';
  return '<span class="badge bg-success">Live</span>';
}

function rules(c) {
  const bits = [];
  if (c.minSubtotal > 0) bits.push(`min $${Number(c.minSubtotal).toFixed(2)}`);
  if (c.firstOrderOnly) bits.push("first order");
  if (c.perUserLimit > 0) bits.push(`${c.perUserLimit}× per customer`);
  if (c.source && c.source !== "admin") bits.push(`auto: ${c.source}`);
  if (c.email) bits.push(esc(c.email));
  return bits.length ? bits.join(" · ") : '<span class="text-secondary">—</span>';
}

async function loadCoupons() {
  const body = $("couponRows");
  try {
    const { data } = await api().storeListCoupons();
    coupons = data;
    if (!coupons.length) {
      body.innerHTML = '<tr><td colspan="7" class="text-center text-secondary py-4">No coupons yet. Create your first one.</td></tr>';
      return;
    }
    body.innerHTML = coupons.map((c) => `
      <tr>
        <td><code class="fw-semibold">${esc(c.code)}</code>${c.description ? `<div class="small text-secondary">${esc(c.description)}</div>` : ""}</td>
        <td>${esc(discountLabel(c))}</td>
        <td class="small">${rules(c)}</td>
        <td>${c.usedCount}${c.maxUses ? ` / ${c.maxUses}` : ""}</td>
        <td class="small">${c.startsAt ? fmtDate(c.startsAt) : "now"} → ${c.expiresAt ? fmtDate(c.expiresAt) : "no end"}</td>
        <td>${statusBadge(c)}</td>
        <td class="text-end text-nowrap">
          <button class="btn btn-sm btn-light" data-edit="${esc(c.id)}">Edit</button>
          ${c.active ? `<button class="btn btn-sm btn-outline-danger" data-off="${esc(c.id)}">Deactivate</button>` : ""}
        </td>
      </tr>`).join("");
  } catch (err) {
    body.innerHTML = `<tr><td colspan="7" class="text-danger py-3 text-center">${esc(err.message)}</td></tr>`;
  }
}

function syncTypeLabel() {
  const pct = $("cType").value === "percent";
  $("cValueLabel").textContent = pct ? "Percent (1–90)" : "Amount off ($)";
  $("cValue").max = pct ? "90" : "";
}

function openForm(c) {
  editingId = c ? c.id : null;
  $("couponTitle").textContent = c ? `Edit ${c.code}` : "New coupon";
  $("couponError").classList.add("d-none");
  $("cCode").value = c ? c.code : "";
  $("cCode").disabled = !!c;
  $("cType").value = c ? c.type : "percent";
  $("cValue").value = c ? c.value : "";
  $("cMin").value = c && c.minSubtotal ? c.minSubtotal : "";
  $("cMax").value = c && c.maxUses ? c.maxUses : "";
  $("cPer").value = c ? (c.perUserLimit || "") : "1";
  $("cStart").value = c ? dateInput(c.startsAt) : "";
  $("cEnd").value = c ? dateInput(c.expiresAt) : "";
  $("cDesc").value = c ? c.description || "" : "";
  $("cFirst").checked = c ? !!c.firstOrderOnly : false;
  $("cActive").checked = c ? !!c.active : true;
  syncTypeLabel();
  modal.show();
}

async function saveCoupon(e) {
  e.preventDefault();
  const btn = $("couponSave");
  const err = $("couponError");
  err.classList.add("d-none");
  const payload = {
    type: $("cType").value,
    value: Number($("cValue").value),
    minSubtotal: Number($("cMin").value) || 0,
    maxUses: $("cMax").value ? Number($("cMax").value) : null,
    perUserLimit: Number($("cPer").value) || 0,
    startsAt: $("cStart").value || null,
    // Expire at the end of the chosen day, not its start.
    expiresAt: $("cEnd").value ? `${$("cEnd").value}T23:59:59` : null,
    description: $("cDesc").value.trim(),
    firstOrderOnly: $("cFirst").checked,
    active: $("cActive").checked,
  };
  btn.disabled = true;
  try {
    if (editingId) await api().storeUpdateCoupon(editingId, payload);
    else await api().storeCreateCoupon({ ...payload, code: $("cCode").value });
    modal.hide();
    showAlert(editingId ? "Coupon saved." : "Coupon created.", "success");
    await loadCoupons();
  } catch (ex) {
    err.textContent = ex.message;
    err.classList.remove("d-none");
  } finally {
    btn.disabled = false;
  }
}

// ----------------------------------------------------------- Pinterest
let pinMax = 12;

function boardRow(b = {}) {
  const row = document.createElement("div");
  row.className = "row g-2 align-items-center";
  row.dataset.board = "1";
  row.innerHTML = `
    <div class="col-sm-3"><input class="form-control form-control-sm" data-f="title" maxlength="60" placeholder="Board name" aria-label="Board name"></div>
    <div class="col-sm-6"><input class="form-control form-control-sm" data-f="url" maxlength="300" placeholder="https://www.pinterest.com/you/streetwear/" aria-label="Board link"></div>
    <div class="col-sm-2"><input class="form-control form-control-sm" data-f="style" maxlength="40" placeholder="Style" aria-label="Product style"></div>
    <div class="col-sm-1 text-end"><button class="btn btn-sm btn-outline-danger" type="button" data-board-del aria-label="Remove board"><i class="ti ti-trash"></i></button></div>`;
  row.querySelector('[data-f="title"]').value = b.title || "";
  row.querySelector('[data-f="url"]').value = b.url || "";
  row.querySelector('[data-f="style"]').value = b.style || "";
  return row;
}

function readBoards() {
  return [...$("pinBoards").querySelectorAll("[data-board]")].map((r) => ({
    title: r.querySelector('[data-f="title"]').value.trim(),
    url: r.querySelector('[data-f="url"]').value.trim(),
    style: r.querySelector('[data-f="style"]').value.trim(),
  })).filter((b) => b.title || b.url);
}

function paintPinterest({ settings = {}, maxBoards } = {}) {
  pinMax = maxBoards || pinMax;
  $("pinProfile").value = settings.profileUrl || "";
  $("pinCode").value = settings.welcomeCode || "";
  $("pinMessage").value = settings.welcomeMessage || "";
  $("pinTag").value = settings.tagId || "";
  $("pinVerify").value = settings.domainVerify || "";
  const list = $("pinBoards");
  list.innerHTML = "";
  (settings.boards || []).forEach((b) => list.appendChild(boardRow(b)));
  if (!settings.boards?.length) list.appendChild(boardRow());
  const on = [settings.profileUrl && "profile", settings.boards?.length && `${settings.boards.length} board${settings.boards.length > 1 ? "s" : ""}`, settings.tagId && "tag", settings.domainVerify && "claimed"].filter(Boolean);
  const badge = $("pinLive");
  badge.textContent = on.length ? `Connected: ${on.join(", ")}` : "Not set up";
  badge.className = `badge ${on.length ? "bg-success" : "bg-secondary"}`;
}

async function loadPinterest() {
  try { paintPinterest(await api().storeGetPinterest()); } catch (err) { showAlert(err.message); }
}

async function savePinterest(e) {
  e.preventDefault();
  const btn = $("pinSave");
  btn.disabled = true;
  try {
    const r = await api().storeSetPinterest({
      profileUrl: $("pinProfile").value.trim(),
      boards: readBoards(),
      welcomeCode: $("pinCode").value.trim(),
      welcomeMessage: $("pinMessage").value.trim(),
      tagId: $("pinTag").value.trim(),
      domainVerify: $("pinVerify").value.trim(),
    });
    paintPinterest(r);
    showAlert("Pinterest settings saved. The store picks them up within a minute.", "success");
  } catch (ex) { showAlert(ex.message); } finally { btn.disabled = false; }
}

// ----------------------------------------------------------- seasonal theme
const LIVE_LABEL = { blackfriday: "Live: Black Friday", christmas: "Live: Christmas", holiday: "Live: Public holiday" };

function paintSeason({ settings, live }) {
  $("sMode").value = settings.mode;
  $("sName").value = settings.holidayName || "";
  $("sMessage").value = settings.message || "";
  $("sCode").value = settings.code || "";
  $("sEnds").value = dateInput(settings.endsAt);
  $("sSnow").checked = settings.snow !== false;
  $("sNameWrap").classList.toggle("d-none", settings.mode !== "holiday");
  const badge = $("seasonLive");
  badge.textContent = live.season ? LIVE_LABEL[live.season] : "Nothing showing";
  badge.className = `badge ${live.season ? "bg-success" : "bg-secondary"}`;
}

async function loadSeason() {
  try { paintSeason(await api().storeGetSeason()); } catch (err) { showAlert(err.message); }
}

async function saveSeason(e) {
  e.preventDefault();
  const btn = $("sSave");
  btn.disabled = true;
  try {
    const r = await api().storeSetSeason({
      mode: $("sMode").value,
      holidayName: $("sName").value,
      message: $("sMessage").value,
      code: $("sCode").value,
      snow: $("sSnow").checked,
      // Run through the end of the chosen day.
      endsAt: $("sEnds").value ? `${$("sEnds").value}T23:59:59` : null,
    });
    paintSeason(r);
    showAlert("Theme saved. The store picks it up within a minute.", "success");
  } catch (ex) { showAlert(ex.message); } finally { btn.disabled = false; }
}

// ----------------------------------------------------------- API plan sale
const GROWTH_PRICE = 2900;
const STARTER_PRICE = 80;
const money = (n) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

function previewSale() {
  const pct = Number($("salePercent").value);
  if (!(pct >= 1 && pct <= 90)) { $("salePreview").textContent = "Enter a percent between 1 and 90."; return; }
  const line = (name, price) => `${name}: ${money(price)} → ${money(Math.round(price * (100 - pct)) / 100)} first month, then ${money(price)}/mo`;
  const parts = [];
  if ($("saleGrowth").checked) parts.push(line("API Growth", GROWTH_PRICE));
  if ($("saleStarter").checked) parts.push(line("API Starter", STARTER_PRICE));
  $("salePreview").textContent = parts.join("  ·  ");
}

function paintSale(settings) {
  $("saleActive").checked = !!settings.active;
  $("salePercent").value = settings.percent;
  $("saleLabel").value = settings.label || "Black Friday sale";
  $("saleGrowth").checked = (settings.tiers || []).includes("growth");
  $("saleStarter").checked = (settings.tiers || []).includes("starter");
  $("saleEnds").value = dateInput(settings.endsAt);
  const live = settings.active && (!settings.endsAt || new Date(settings.endsAt) > new Date());
  const badge = $("saleLive");
  badge.textContent = live ? `Live: ${settings.percent}% off` : "Off";
  badge.className = `badge ${live ? "bg-success" : "bg-secondary"}`;
  previewSale();
}

async function loadSale() {
  try { paintSale((await api().storeGetApiSale()).settings); } catch (err) { showAlert(err.message); }
}

async function saveSale(e) {
  e.preventDefault();
  const btn = $("saleSave");
  btn.disabled = true;
  try {
    const r = await api().storeSetApiSale({
      active: $("saleActive").checked,
      percent: Number($("salePercent").value),
      label: $("saleLabel").value,
      tiers: [$("saleGrowth").checked && "growth", $("saleStarter").checked && "starter"].filter(Boolean),
      endsAt: $("saleEnds").value ? `${$("saleEnds").value}T23:59:59` : null,
    });
    paintSale(r.settings);
    showAlert("API plan sale saved.", "success");
  } catch (ex) { showAlert(ex.message); } finally { btn.disabled = false; }
}

// ----------------------------------------------------------- bundle tiers
function renderTiers() {
  $("tierRows").innerHTML = tiers.length
    ? tiers.map((t, i) => `
      <div class="input-group">
        <span class="input-group-text">Buy</span>
        <input class="form-control" type="number" min="2" step="1" data-tier-items="${i}" value="${esc(t.minItems)}">
        <span class="input-group-text">or more, save</span>
        <input class="form-control" type="number" min="1" max="60" step="1" data-tier-pct="${i}" value="${esc(t.percent)}">
        <span class="input-group-text">%</span>
        <button class="btn btn-outline-danger" type="button" data-tier-del="${i}" aria-label="Remove tier"><i class="ti ti-trash"></i></button>
      </div>`).join("")
    : '<div class="text-secondary small">No bundle discounts. Customers only get coupon discounts.</div>';
  $("addTierBtn").disabled = tiers.length >= 6;
}

function readTiers() {
  return [...document.querySelectorAll("[data-tier-items]")].map((el) => ({
    minItems: Number(el.value),
    percent: Number(document.querySelector(`[data-tier-pct="${el.dataset.tierItems}"]`).value),
  }));
}

async function loadTiers() {
  try {
    tiers = (await api().storeGetVolumeTiers()).tiers || [];
  } catch (err) {
    showAlert(err.message);
  }
  renderTiers();
}

document.addEventListener("DOMContentLoaded", async () => {
  if (!(await requireAdminPage("coupons.html"))) return;
  modal = new Modal($("couponModal"));
  $("newCouponBtn").addEventListener("click", () => openForm(null));
  $("couponForm").addEventListener("submit", saveCoupon);
  $("cType").addEventListener("change", syncTypeLabel);
  $("seasonForm").addEventListener("submit", saveSeason);
  $("pinForm").addEventListener("submit", savePinterest);
  $("pinAddBoard").addEventListener("click", () => {
    if ($("pinBoards").querySelectorAll("[data-board]").length >= pinMax) return showAlert(`Up to ${pinMax} boards.`);
    $("pinBoards").appendChild(boardRow());
  });
  $("pinBoards").addEventListener("click", (e) => {
    const del = e.target.closest("[data-board-del]");
    if (del) del.closest("[data-board]").remove();
  });
  $("pinFeedCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("pinFeed").value); $("pinFeedCopy").textContent = "Copied"; setTimeout(() => ($("pinFeedCopy").textContent = "Copy"), 1500); }
    catch { $("pinFeed").select(); }
  });
  $("saleForm").addEventListener("submit", saveSale);
  ["salePercent", "saleGrowth", "saleStarter"].forEach((id) => $(id).addEventListener("input", previewSale));
  $("sMode").addEventListener("change", () => $("sNameWrap").classList.toggle("d-none", $("sMode").value !== "holiday"));

  $("couponRows").addEventListener("click", async (e) => {
    const edit = e.target.closest("[data-edit]");
    if (edit) return openForm(coupons.find((c) => c.id === edit.dataset.edit));
    const off = e.target.closest("[data-off]");
    if (off && confirm("Deactivate this coupon? Customers can no longer use it (you can re-enable it by editing).")) {
      try { await api().storeDeactivateCoupon(off.dataset.off); await loadCoupons(); } catch (ex) { showAlert(ex.message); }
    }
  });

  $("tierRows").addEventListener("click", (e) => {
    const del = e.target.closest("[data-tier-del]");
    if (!del) return;
    tiers = readTiers();
    tiers.splice(Number(del.dataset.tierDel), 1);
    renderTiers();
  });
  $("addTierBtn").addEventListener("click", () => {
    tiers = readTiers();
    const last = tiers[tiers.length - 1];
    tiers.push({ minItems: last ? last.minItems + 1 : 2, percent: last ? last.percent + 5 : 5 });
    renderTiers();
  });
  $("saveTiersBtn").addEventListener("click", async () => {
    try {
      const r = await api().storeSetVolumeTiers(readTiers());
      tiers = r.tiers || tiers;
      renderTiers();
      showAlert("Bundle discounts saved.", "success");
    } catch (ex) { showAlert(ex.message); }
  });

  await Promise.all([loadCoupons(), loadTiers(), loadSeason(), loadSale(), loadPinterest()]);
});
