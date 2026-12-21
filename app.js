const $ = id => document.getElementById(id);
let imageUrl = null;
const fileInput = $("fileInput");
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  if (!["image/png","image/jpeg","image/webp"].includes(file.type)) {
    $("status").textContent = "Пожалуйста, выбери JPG, PNG или WEBP.";
    return;
  }
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = URL.createObjectURL(file);
  $("preview").src = imageUrl;
  $("resultImage").src = imageUrl;
  $("parallelImage").src = imageUrl;
  $("fileName").textContent = file.name;
  $("previewWrap").hidden = false;
  $("translateBtn").disabled = false;
  $("status").textContent = "Изображение загружено. Можно открыть демо-режим чтения.";
});
$("removeBtn").addEventListener("click", () => {
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = null; fileInput.value = "";
  $("previewWrap").hidden = true; $("translateBtn").disabled = true;
  $("result").hidden = true; $("status").textContent = "Сначала выбери изображение.";
});
$("translateBtn").addEventListener("click", () => {
  if (!imageUrl) return;
  $("result").hidden = false;
  $("status").textContent = "Страница подготовлена. Автоматический перевод появится в следующей версии.";
  $("result").scrollIntoView({behavior:"smooth",block:"start"});
});
document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active",t===tab));
  const parallel = tab.dataset.mode === "parallel";
  $("imageMode").hidden = parallel;
  $("parallelMode").hidden = !parallel;
}));
$("themeBtn").addEventListener("click", () => {
  document.documentElement.classList.toggle("light");
  $("themeBtn").textContent = document.documentElement.classList.contains("light") ? "☾" : "☼";
});
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}