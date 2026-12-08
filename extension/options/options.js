const apiInput = document.getElementById("apiBaseUrl");
const langSelect = document.getElementById("language");
const saveBtn = document.getElementById("save-btn");
const savedEl = document.getElementById("saved");

async function load() {
  const stored = await chrome.storage.local.get(["apiBaseUrl", "language"]);
  apiInput.value = stored.apiBaseUrl || "http://127.0.0.1:8001/api/v1";
  langSelect.value = stored.language || "en";
}

saveBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({
    apiBaseUrl: apiInput.value.trim() || "http://127.0.0.1:8001/api/v1",
    language: langSelect.value,
  });
  savedEl.textContent = "Settings saved.";
  setTimeout(() => {
    savedEl.textContent = "";
  }, 2000);
});

void load();
