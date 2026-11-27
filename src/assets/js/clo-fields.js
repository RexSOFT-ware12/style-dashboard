// CLO3D fields on the Add/Edit Product form: product type, add-on kind,
// CLO-SET link, graded sizes, colourways and linked add-ons (tech pack, DXF).

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));

/** Types where Style and Fabric are meaningful (and so required). */
export const NEEDS_STYLE = ["garment", "block"];

function colorRow(c = {}) {
  const row = document.createElement("div");
  row.className = "d-flex gap-2 align-items-center";
  row.dataset.colorway = "1";
  row.innerHTML = `
    <input type="color" class="form-control form-control-color" data-f="hex" title="Colour" value="${esc(c.hex || "#1f2937")}">
    <input type="text" class="form-control form-control-sm" data-f="name" maxlength="40" placeholder="Colourway name, e.g. Indigo" value="${esc(c.name || "")}">
    <button type="button" class="btn btn-sm btn-outline-danger" data-colorway-del aria-label="Remove colourway"><i class="ti ti-trash"></i></button>`;
  return row;
}

function syncType() {
  const type = $("productAssetType").value;
  const isAddon = type === "addon";
  $("addOnKindWrap").classList.toggle("d-none", !isAddon);
  $("garmentExtras").classList.toggle("d-none", isAddon);
  ["productStyle", "productFabric"].forEach((id) => {
    const el = $(id);
    if (el) el.required = NEEDS_STYLE.includes(type);
  });
  const hint = $("styleFabricHint");
  if (hint) hint.classList.toggle("d-none", NEEDS_STYLE.includes(type));
}

async function loadAddOnChoices(selectedIds = [], selfId = "") {
  const box = $("addOnChoices");
  try {
    const { data = [] } = await window.FabricNowAPI.listProducts({ type: "addon", limit: 100 });
    const rows = data.filter((p) => p.id !== selfId);
    if (!rows.length) {
      box.innerHTML = '<div class="text-secondary small">No add-ons yet. Create a product with type "Add-on (tech pack or DXF)" first, then link it here.</div>';
      return;
    }
    box.innerHTML = rows
      .map(
        (p) => `<div class="form-check">
          <input class="form-check-input" type="checkbox" value="${esc(p.id)}" id="addon-${esc(p.id)}" ${selectedIds.includes(p.id) ? "checked" : ""}>
          <label class="form-check-label" for="addon-${esc(p.id)}">${esc(p.name)} <span class="text-secondary">· ${p.addOnKind === "dxf" ? "DXF" : p.addOnKind === "techpack" ? "Tech pack" : "Add-on"} · $${Number(p.price).toFixed(2)}${p.hasDigitalFile ? "" : " · no file yet"}</span></label>
        </div>`
      )
      .join("");
  } catch (err) {
    box.innerHTML = `<div class="text-danger small">Could not load add-ons: ${esc(err.message)}</div>`;
  }
}

/** Call once on page load; pass the product when editing. */
export async function initCloFields(product = null) {
  $("productAssetType").addEventListener("change", syncType);
  $("addColorway").addEventListener("click", () => $("colorwayRows").appendChild(colorRow()));
  $("colorwayRows").addEventListener("click", (e) => {
    const del = e.target.closest("[data-colorway-del]");
    if (del) del.closest("[data-colorway]").remove();
  });

  if (product) {
    $("productAssetType").value = product.assetType || "garment";
    $("productAddOnKind").value = product.addOnKind || "techpack";
    $("productClosetUrl").value = product.closetUrl || "";
    $("productGradedSizes").value = (product.gradedSizes || []).join(", ");
    (product.colorways || []).forEach((c) => $("colorwayRows").appendChild(colorRow(c)));
  }
  syncType();
  await loadAddOnChoices(product?.addOnIds || [], product?.id || "");
}

/** Fields to append to the product FormData. */
export function readCloFields() {
  const type = $("productAssetType").value || "garment";
  const isAddon = type === "addon";
  const colorways = [...$("colorwayRows").querySelectorAll("[data-colorway]")]
    .map((r) => ({ name: r.querySelector('[data-f="name"]').value.trim(), hex: r.querySelector('[data-f="hex"]').value }))
    .filter((c) => c.name);
  const addOnIds = [...$("addOnChoices").querySelectorAll("input:checked")].map((i) => i.value);
  return {
    assetType: type,
    addOnKind: isAddon ? $("productAddOnKind").value : "",
    closetUrl: isAddon ? "" : $("productClosetUrl").value.trim(),
    gradedSizes: isAddon ? "" : $("productGradedSizes").value.trim(),
    colorways: JSON.stringify(isAddon ? [] : colorways),
    addOnIds: isAddon ? "" : addOnIds.join(","),
  };
}

/** Clears the CLO fields after a successful "Add Product". */
export function resetCloFields() {
  $("colorwayRows").innerHTML = "";
  $("addOnChoices").querySelectorAll("input:checked").forEach((i) => (i.checked = false));
  syncType();
}
