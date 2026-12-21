
const $ = id => document.getElementById(id);

let imageUrl = null;
let ocrWorker = null;
let isRecognizing = false;

const fileInput = $("fileInput");

// Создаём область для результата OCR
const ocrBox = document.createElement("section");
ocrBox.style.cssText = "margin:16px 0;padding:14px;border-radius:12px;background:var(--card,#222);";
ocrBox.innerHTML = `
  <h3>Распознанный текст</h3>
  <textarea id="ocrText" rows="8"
    placeholder="Здесь появится распознанный текст..."
    style="width:100%;box-sizing:border-box;padding:12px;border-radius:8px;"></textarea>
`;
$("status").insertAdjacentElement("afterend", ocrBox);
ocrBox.hidden = true;

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (!file) return;

  if (!["image/png","image/jpeg","image/webp"].includes(file.type)) {
    $("status").textContent = "Выбери JPG, PNG или WEBP.";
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

  $("status").textContent = "Изображение загружено.";
  $("ocrText").value = "";
  ocrBox.hidden = true;
});

$("removeBtn").addEventListener("click", () => {
  if (imageUrl) URL.revokeObjectURL(imageUrl);

  imageUrl = null;
  fileInput.value = "";
  $("previewWrap").hidden = true;
  $("translateBtn").disabled = true;
  $("result").hidden = true;
  ocrBox.hidden = true;
  $("status").textContent = "Сначала выбери изображение.";
});

$("translateBtn").addEventListener("click", async () => {
  if (!imageUrl || isRecognizing) return;

  if (!window.Tesseract) {
    $("status").textContent = "Не удалось загрузить OCR. Проверь интернет и обнови страницу.";
    return;
  }

  isRecognizing = true;
  $("translateBtn").disabled = true;
  $("result").hidden = false;
  ocrBox.hidden = false;
  $("ocrText").value = "";

  try {
    if (!ocrWorker) {
      $("status").textContent = "Загружаем языковые модели. При первом запуске это может занять время...";

      ocrWorker = await Tesseract.createWorker(
        ["eng", "jpn", "kor"],
        1,
        {
          logger: message => {
            if (message.status === "recognizing text") {
              const percent = Math.round((message.progress || 0) * 100);
              $("status").textContent = `Распознаём текст: ${percent}%`;
            } else if (message.status) {
              $("status").textContent = "OCR: " + message.status;
            }
          }
        }
      );
    }

    $("status").textContent = "Распознаём текст на изображении...";

    const result = await ocrWorker.recognize(imageUrl);
    const text = result.data.text.trim();

    $("ocrText").value = text || "Текст не найден. Попробуй изображение лучшего качества.";

    $("status").textContent = text
      ? "Готово! Текст распознан."
      : "Не удалось найти текст на изображении.";

  } catch (error) {
    console.error(error);
    $("status").textContent = "Ошибка OCR. Проверь интернет и попробуй ещё раз.";
  } finally {
    isRecognizing = false;
    $("translateBtn").disabled = !imageUrl;
  }

  $("ocrText").scrollIntoView({behavior:"smooth",block:"center"});
});

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t =>
      t.classList.toggle("active", t === tab)
    );

    const parallel = tab.dataset.mode === "parallel";
    $("imageMode").hidden = parallel;
    $("parallelMode").hidden = !parallel;
  });
});

$("themeBtn").addEventListener("click", () => {
  document.documentElement.classList.toggle("light");
  $("themeBtn").textContent =
    document.documentElement.classList.contains("light") ? "☾" : "☼";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
