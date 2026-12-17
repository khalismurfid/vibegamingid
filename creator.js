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
  submit: "Catatan (opsional)",
  claim: "Kredit, tautan, atau gambar yang ingin diperbarui (opsional)",
  remove: "Catatan (opsional)"
};
const urlLabels = {
  submit: "Tautan untuk main",
  claim: "Tautan baru untuk main (opsional)",
  remove: "Tautan game di Vibe Gaming ID (opsional)"
};
const creatorLabels = {
  submit: "Nama kamu atau tim",
  claim: "Nama kamu atau tim",
  remove: "Nama kamu (opsional)"
};
const requiredMessages = {
  title: "Isi judul game dulu.",
  url: "Isi tautan untuk main.",
  creator: "Isi nama kamu atau tim dulu."
};
const editableNames = ["title", "url", "creator", "profile", "genres", "tip", "notes"];

contactStatus.hidden = Boolean(contact);

function clearValidation() {
  for (const name of editableNames) {
    fields[name]?.setCustomValidity?.("");
  }
}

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
  clearValidation();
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
form.addEventListener("input", (event) => {
  event.target?.setCustomValidity?.("");
  hideDraft();
});

function requiredFields() {
  const names = ["title"];
  if (fields.kind.value === "submit") names.push("url");
  if (fields.kind.value !== "remove") names.push("creator");
  return names;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  clearValidation();
  for (const name of requiredFields()) {
    if (!String(data.get(name) ?? "").trim()) {
      const field = fields[name];
      field.setCustomValidity(requiredMessages[name]);
      field.reportValidity();
      field.focus();
      return;
    }
  }

  const subject = `Vibe Gaming ID — ${requestTitles[data.get("kind")]}`;
  const labels = [
    ["title", "Judul"], ["url", "Link game"], ["creator", "Kreator"], ["profile", "Profil"], ["genres", "Genre"],
    ["tip", "Link dukungan"], ["notes", "Catatan"]
  ];
  const lines = labels.flatMap(([name, label]) => {
    const value = String(data.get(name) ?? "").trim();
    return value ? [`${label}: ${value}`] : [];
  });

  draftText.value = [subject, "", ...lines].join("\n");
  email.hidden = !contact;
  if (contact) {
    email.href = `mailto:${contact}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
  }
  draftInfo.textContent = contact
    ? "Periksa draf, lalu buka aplikasi email untuk mengirimnya."
    : "Salin draf ini untuk dikirim lewat email.";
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
    copyStatus.textContent = "Teks sudah dipilih. Salin secara manual.";
  }
});

updateRequest();
