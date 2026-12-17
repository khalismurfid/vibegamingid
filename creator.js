const form = document.querySelector("#form-kreator");
const fields = form.elements;
const metadata = document.querySelector("#metadata-fields");
const notesLabel = document.querySelector("#notes-field span");
const title = document.querySelector("#request-title");
const contactStatus = document.querySelector("#contact-status");
const draft = document.querySelector("#draft");
const draftText = document.querySelector("#draft-text");
const draftInfo = document.querySelector("#draft-info");
const copyStatus = document.querySelector("#copy-status");
const email = document.querySelector("#email-draft");
const contact = document.querySelector('meta[name="vibegaming-contact"]').content.trim();
const requestTitles = {
  submit: "Kirim game",
  claim: "Klaim game",
  remove: "Minta hapus game"
};
const notesLabels = {
  submit: "Ada yang mau ditambahin? (opsional)",
  claim: "Kredit, link, atau gambar yang mau dibenerin (opsional)",
  remove: "Ada catatan buat kami? (opsional)"
};
const urlLabels = {
  submit: "Link buat main",
  claim: "Link buat main yang benar (opsional)",
  remove: "Link game di Vibe Gaming ID (opsional)"
};
const creatorLabels = {
  submit: "Nama kamu atau tim",
  claim: "Nama kamu atau tim",
  remove: "Nama kamu (opsional)"
};

contactStatus.hidden = Boolean(contact);

function hideDraft() {
  draft.hidden = true;
  copyStatus.textContent = "";
}

function updateRequest() {
  const kind = fields.kind.value;
  title.textContent = requestTitles[kind];
  notesLabel.textContent = notesLabels[kind];
  document.querySelector("#url-field span").textContent = urlLabels[kind];
  document.querySelector("#creator-field span").textContent = creatorLabels[kind];
  fields.url.required = kind === "submit";
  fields.creator.required = kind !== "remove";
  metadata.hidden = kind !== "submit";
  for (const input of metadata.querySelectorAll("input")) {
    input.disabled = kind !== "submit";
  }
  hideDraft();
}

for (const button of document.querySelectorAll("[data-request]")) {
  button.addEventListener("click", () => {
    fields.kind.value = button.dataset.request;
    updateRequest();
    fields.title.focus();
  });
}

fields.kind.addEventListener("change", updateRequest);
form.addEventListener("input", hideDraft);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const subject = `Vibe Gaming ID — ${requestTitles[data.get("kind")]}`;
  const labels = [
    ["title", "Judul"], ["url", "Link game"], ["creator", "Kreator"], ["profile", "Profil"], ["genres", "Genre"],
    ["tip", "Link dukungan"], ["notes", "Catatan"]
  ];
  const lines = labels.flatMap(([name, label]) => {
    const value = data.get(name)?.trim();
    return value ? [`${label}: ${value}`] : [];
  });

  draftText.value = [subject, "", ...lines].join("\n");
  email.hidden = !contact;
  if (contact) {
    email.href = `mailto:${contact}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
  }
  draftInfo.textContent = contact
    ? "Drafnya siap. Buka email buat kirim ke kami."
    : "Drafnya siap. Salin kalau mau disimpan.";
  draft.hidden = false;
  draftText.focus();
});

document.querySelector("#copy-draft").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(draftText.value);
    copyStatus.textContent = "Draf sudah disalin.";
  } catch {
    draftText.focus();
    draftText.select();
    copyStatus.textContent = "Teksnya sudah dipilih. Kamu bisa salin dari sini.";
  }
});

updateRequest();
