import { esc, fmtDate, showAlert, requireAdminPage } from "./admin-common.js";

const api = () => window.FabricNowAPI;
const $ = (id) => document.getElementById(id);
const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
let testimonials = [];
let productsLoaded = false;

// ------------------------------------------------------------ testimonials
async function loadTestimonials() {
  const list = $("tList");
  list.innerHTML = '<div class="text-secondary">Loading…</div>';
  try {
    const status = $("tStatus").value;
    testimonials = (await api().storeListTestimonials(status)).data;
    if (!testimonials.length) { list.innerHTML = `<div class="text-secondary">Nothing ${status === "pending" ? "waiting for review" : status}.</div>`; return; }
    list.innerHTML = testimonials.map((t) => `
      <div class="card" data-id="${esc(t.id)}"><div class="card-body">
        <div class="d-flex flex-wrap justify-content-between gap-2 mb-2">
          <div><span class="fw-semibold">${esc(t.name)}</span>${t.role ? ` <span class="text-secondary">· ${esc(t.role)}</span>` : ""}
            ${t.verifiedBuyer ? '<span class="badge bg-success-subtle text-success-emphasis ms-1">Verified buyer</span>' : ""}
            <div class="small text-secondary">${esc(t.email)} · ${fmtDate(t.createdAt)}</div></div>
          <div class="text-warning" aria-label="${t.rating} of 5">${stars(t.rating)}</div>
        </div>
        <textarea class="form-control mb-2" rows="3" maxlength="600" data-quote>${esc(t.quote)}</textarea>
        <div class="d-flex flex-wrap gap-2">
          ${t.status !== "approved" ? '<button class="btn btn-sm btn-success" data-set="approved">Approve &amp; publish</button>' : '<button class="btn btn-sm btn-outline-secondary" data-set="approved">Save edit</button>'}
          ${t.status !== "rejected" ? '<button class="btn btn-sm btn-outline-secondary" data-set="rejected">Reject</button>' : ""}
          ${t.status === "approved" ? '<button class="btn btn-sm btn-outline-secondary" data-set="pending">Unpublish</button>' : ""}
          <button class="btn btn-sm btn-outline-danger ms-auto" data-del>Delete</button>
        </div>
      </div></div>`).join("");
  } catch (err) { list.innerHTML = `<div class="text-danger">${esc(err.message)}</div>`; }
}

// ---------------------------------------------------------- product reviews
async function loadReviews() {
  const list = $("vList");
  list.innerHTML = '<div class="text-secondary">Loading…</div>';
  try {
    const status = $("vStatus").value;
    const rows = (await api().storeListReviews(status)).data;
    if (!rows.length) { list.innerHTML = `<div class="text-secondary">No ${status} reviews.</div>`; return; }
    list.innerHTML = rows.map((r) => `
      <div class="card" data-pid="${esc(r.productId)}" data-rid="${esc(r.id)}"><div class="card-body">
        <div class="d-flex flex-wrap justify-content-between gap-2 mb-2">
          <div><span class="fw-semibold">${esc(r.reviewerName)}</span> <span class="badge bg-success-subtle text-success-emphasis">Verified buyer</span>
            <div class="small text-secondary">on <strong>${esc(r.productName)}</strong> · ${fmtDate(r.createdAt)}</div></div>
          <div class="text-warning" aria-label="${r.rating} of 5">${stars(r.rating)}</div>
        </div>
        <p class="mb-3" style="white-space:pre-wrap">${esc(r.comment)}</p>
        <div class="d-flex flex-wrap gap-2">
          ${r.status !== "approved" ? '<button class="btn btn-sm btn-success" data-rv="approved">Approve</button>' : '<button class="btn btn-sm btn-outline-secondary" data-rv="pending">Unpublish</button>'}
          ${r.status !== "rejected" ? '<button class="btn btn-sm btn-outline-secondary" data-rv="rejected">Reject</button>' : ""}
          <button class="btn btn-sm btn-outline-danger ms-auto" data-rv-del>Delete</button>
        </div>
      </div></div>`).join("");
  } catch (err) { list.innerHTML = `<div class="text-danger">${esc(err.message)}</div>`; }
}

// -------------------------------------------------------- fabric requests
async function loadRequests() {
  const list = $("rList");
  list.innerHTML = '<div class="text-secondary">Loading…</div>';
  try {
    const rows = (await api().storeListFabricRequests($("rStatus").value)).data;
    if (!rows.length) { list.innerHTML = '<div class="text-secondary">No requests.</div>'; return; }
    list.innerHTML = rows.map((r) => `
      <div class="card" data-id="${esc(r.id)}"><div class="card-body">
        <div class="d-flex flex-wrap justify-content-between gap-2 mb-1">
          <div><span class="fw-semibold">${esc(r.fabricType || "Fabric request")}</span>
            <div class="small text-secondary">${esc(r.name)} · <a href="mailto:${esc(r.email)}">${esc(r.email)}</a> · ${fmtDate(r.createdAt)}</div></div>
        </div>
        <p class="mb-2" style="white-space:pre-wrap">${esc(r.description)}</p>
        ${/^https?:\/\//i.test(r.referenceUrl) ? `<p class="small mb-2"><a href="${esc(r.referenceUrl)}" target="_blank" rel="noopener noreferrer">Reference link</a></p>` : ""}
        <div class="row g-2">
          <div class="col-sm-3"><select class="form-select form-select-sm" data-status>
            ${["new", "planned", "done", "declined"].map((s) => `<option value="${s}" ${r.status === s ? "selected" : ""}>${s[0].toUpperCase() + s.slice(1)}</option>`).join("")}</select></div>
          <div class="col-sm-7"><input class="form-control form-control-sm" data-note maxlength="1000" placeholder="Internal note" value="${esc(r.adminNote || "")}"></div>
          <div class="col-sm-2"><button class="btn btn-sm btn-primary w-100" data-save>Save</button></div>
        </div>
      </div></div>`).join("");
  } catch (err) { list.innerHTML = `<div class="text-danger">${esc(err.message)}</div>`; }
}

// -------------------------------------------------------------- email list
async function loadEmail() {
  try {
    const s = await api().storeSubscribers();
    $("sTotal").textContent = s.total; $("sActive").textContent = s.active;
    $("sDrops").textContent = s.newDrops; $("sSales").textContent = s.sales;
  } catch (err) { showAlert(err.message); }
  if (productsLoaded) return;
  try {
    const { data } = await api().listProducts({ limit: 100, sort: "newest" });
    $("nProduct").innerHTML = '<option value="">Choose a product…</option>' +
      data.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
    productsLoaded = true;
  } catch (err) { showAlert(err.message); }
}

document.addEventListener("DOMContentLoaded", async () => {
  if (!(await requireAdminPage("community.html"))) return;

  $("commTabs").addEventListener("click", (e) => {
    const t = e.target.closest("[data-tab]");
    if (!t) return;
    document.querySelectorAll("#commTabs .nav-link").forEach((b) => b.classList.toggle("active", b === t));
    const k = t.dataset.tab;
    $("paneTestimonials").classList.toggle("d-none", k !== "testimonials");
    $("paneReviews").classList.toggle("d-none", k !== "reviews");
    $("paneRequests").classList.toggle("d-none", k !== "requests");
    if (k === "reviews") loadReviews();
    $("paneEmail").classList.toggle("d-none", k !== "email");
    if (k === "requests") loadRequests();
    if (k === "email") loadEmail();
  });

  $("tStatus").addEventListener("change", loadTestimonials);
  $("rStatus").addEventListener("change", loadRequests);

  $("tList").addEventListener("click", async (e) => {
    const card = e.target.closest("[data-id]");
    if (!card) return;
    const id = card.dataset.id;
    try {
      const set = e.target.closest("[data-set]");
      if (set) {
        await api().storeUpdateTestimonial(id, { status: set.dataset.set, quote: card.querySelector("[data-quote]").value.trim() });
        showAlert(set.dataset.set === "approved" ? "Published on the storefront." : "Updated.", "success");
        await loadTestimonials();
      } else if (e.target.closest("[data-del]") && confirm("Delete this testimonial permanently?")) {
        await api().storeDeleteTestimonial(id);
        await loadTestimonials();
      }
    } catch (ex) { showAlert(ex.message); }
  });

  $("vStatus").addEventListener("change", loadReviews);
  $("vList").addEventListener("click", async (e) => {
    const card = e.target.closest("[data-rid]");
    if (!card) return;
    const { pid, rid } = card.dataset;
    try {
      const set = e.target.closest("[data-rv]");
      if (set) {
        await api().storeUpdateReview(pid, rid, { status: set.dataset.rv });
        showAlert(set.dataset.rv === "approved" ? "Review approved. It now shows on the product page." : "Updated.", "success");
        await loadReviews();
      } else if (e.target.closest("[data-rv-del]") && confirm("Delete this review permanently?")) {
        await api().storeDeleteReview(pid, rid);
        await loadReviews();
      }
    } catch (ex) { showAlert(ex.message); }
  });

  $("rList").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-save]");
    if (!btn) return;
    const card = btn.closest("[data-id]");
    try {
      await api().storeUpdateFabricRequest(card.dataset.id, {
        status: card.querySelector("[data-status]").value,
        adminNote: card.querySelector("[data-note]").value,
      });
      showAlert("Request updated.", "success");
    } catch (ex) { showAlert(ex.message); }
  });

  $("notifyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const sel = $("nProduct");
    const name = sel.options[sel.selectedIndex]?.text || "this product";
    if (!confirm(`Email "${name}" to everyone subscribed to ${$("nTopic").value === "sales" ? "sales" : "new drops"}? This can't be undone.`)) return;
    const btn = $("nSend");
    btn.disabled = true;
    try {
      const r = await api().storeNotifySubscribers({ topic: $("nTopic").value, productId: sel.value, subject: $("nSubject").value.trim() || undefined });
      showAlert(`Sent to ${r.sent} of ${r.recipients} subscriber${r.recipients === 1 ? "" : "s"}.`, "success");
    } catch (ex) { showAlert(ex.message); } finally { btn.disabled = false; }
  });

  loadTestimonials();
});
