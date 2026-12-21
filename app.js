
const $ = id => document.getElementById(id);

let imageUrl = null;
let ocrWorker = null;
let currentOcrLanguage = null;
let isRecognizing = false;

const fileInput = $("fileInput");
const translateBtn = $("translateBtn");
const languageSelect = $("language");
const status = $("status");

// Создаём поле распознанного текста
const ocrBox = document.createElement("section");

ocrBox.style.cssText = `
  margin:16px 0;
  padding:14px;
  border-radius:12px;
  background:var(--card,#222);
`;

ocrBox.innerHTML = `
  <h3>Распознанный текст</h3>
  <textarea
    id="ocrText"
    rows="8"
    placeholder="Здесь появится распознанный текст..."
    style="width:100%;box-sizing:border-box;padding:12px;border-radius:8px;"
  ></textarea>
`;

status.insertAdjacentElement("afterend", ocrBox);
ocrBox.hidden = true;

// Названия языковых моделей Tesseract
const languageMap = {
  en: "eng",
  ja: "jpn",
  ko: "kor",
  auto: "eng"
};

const languageNames = {
  en: "английский",
  ja: "японский",
  ko: "корейский",
  auto: "английский"
};

// Загружаем изображение
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];

  if (!file) return;

  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    status.textContent = "Пожалуйста, выбери JPG, PNG или WEBP.";
    fileInput.value = "";
    return;
  }

  if (imageUrl) {
    URL.revokeObjectURL(imageUrl);
  }

  imageUrl = URL.createObjectURL(file);

  $("preview").src = imageUrl;
  $("resultImage").src = imageUrl;
  $("parallelImage").src = imageUrl;

  $("fileName").textContent = file.name;
  $("previewWrap").hidden = false;

  translateBtn.disabled = false;
  $("result").hidden = true;
  $("ocrText").value = "";
  ocrBox.hidden = true;

  status.textContent = "Изображение загружено. Можно распознавать текст.";
});

// Удаление изображения
$("removeBtn").addEventListener("click", () => {
  if (imageUrl) {
    URL.revokeObjectURL(imageUrl);
  }

  imageUrl = null;
  fileInput.value = "";

  $("previewWrap").hidden = true;
  $("result").hidden = true;

  translateBtn.disabled = true;

  $("ocrText").value = "";
  ocrBox.hidden = true;

  status.textContent = "Сначала выбери изображение.";
});

// Подготовка изображения для OCR
async function prepareImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      try {
        const maxSize = 2200;

        let scale = Math.min(
          2,
          maxSize / Math.max(img.naturalWidth, img.naturalHeight)
        );

        if (!Number.isFinite(scale) || scale <= 0) {
          scale = 1;
        }

        const canvas = document.createElement("canvas");

        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));

        const ctx = canvas.getContext("2d", {
          willReadFrequently: true
        });

        if (!ctx) {
          reject(new Error("Не удалось обработать изображение."));
          return;
        }

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Улучшаем контраст текста
        const imageData = ctx.getImageData(
          0,
          0,
          canvas.width,
          canvas.height
        );

        const pixels = imageData.data;

        for (let i = 0; i < pixels.length; i += 4) {
          const gray =
            0.299 * pixels[i] +
            0.587 * pixels[i + 1] +
            0.114 * pixels[i + 2];

          const contrast = Math.max(
            0,
            Math.min(255, (gray - 128) * 1.35 + 128)
          );

          pixels[i] = contrast;
          pixels[i + 1] = contrast;
          pixels[i + 2] = contrast;
        }

        ctx.putImageData(imageData, 0, 0);

        resolve(canvas);

      } catch (error) {
        reject(error);
      }
    };

    img.onerror = () => {
      reject(new Error("Не удалось открыть изображение."));
    };

    img.src = url;
  });
}

// Создание OCR-движка
async function getOcrWorker(language) {
  if (
    ocrWorker &&
    currentOcrLanguage === language
  ) {
    return ocrWorker;
  }

  if (ocrWorker) {
    await ocrWorker.terminate();
    ocrWorker = null;
    currentOcrLanguage = null;
  }

  status.textContent =
    "Загружаем модель распознавания: " +
    languageNames[language] + "...";

  ocrWorker = await Tesseract.createWorker(
    languageMap[language],
    1,
    {
      logger: message => {
        if (message.status === "loading language traineddata") {
          status.textContent = "Загружаем языковую модель...";
        }

        if (message.status === "initializing api") {
          status.textContent = "Подготавливаем распознавание...";
        }

        if (message.status === "recognizing text") {
          const percent = Math.round(
            (message.progress || 0) * 100
          );

          status.textContent =
            "Распознаём текст: " + percent + "%";
        }
      }
    }
  );

  currentOcrLanguage = language;

  await ocrWorker.setParameters({
    tessedit_pageseg_mode: "11",
    preserve_interword_spaces: "1"
  });

  return ocrWorker;
}

// Запуск распознавания
translateBtn.addEventListener("click", async () => {
  if (!imageUrl || isRecognizing) return;

  if (!window.Tesseract) {
    status.textContent =
      "OCR не загрузился. Проверь интернет и обнови страницу.";

    return;
  }

  isRecognizing = true;
  translateBtn.disabled = true;

  $("result").hidden = false;
  ocrBox.hidden = false;
  $("ocrText").value = "";

  try {
    const selectedLanguage = languageSelect.value || "en";

    status.textContent = "Улучшаем изображение...";

    const processedImage = await prepareImage(imageUrl);

    const worker = await getOcrWorker(selectedLanguage);

    status.textContent = "Распознаём текст...";

    const result = await worker.recognize(processedImage);

    const recognizedText = result.data.text.trim();

    if (recognizedText) {
      $("ocrText").value = recognizedText;

      status.textContent =
        "Готово! Английский текст распознан. Проверь результат.";
    } else {
      $("ocrText").value =
        "Текст не найден. Попробуй изображение лучшего качества или увеличь страницу.";

      status.textContent = "Текст не найден.";
    }

  } catch (error) {
    console.error("MangaLingo OCR error:", error);

    status.textContent =
      "Ошибка распознавания. Проверь интернет и попробуй ещё раз.";

    $("ocrText").value =
      "Не удалось распознать текст. Попробуй загрузить изображение повторно.";

  } finally {
    isRecognizing = false;
    translateBtn.disabled = !imageUrl;
  }

  $("ocrText").scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
});

// Переключение режимов чтения
document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => {
      t.classList.toggle("active", t === tab);
    });

    const parallel = tab.dataset.mode === "parallel";

    $("imageMode").hidden = parallel;
    $("parallelMode").hidden = !parallel;
  });
});

// Переключение темы
$("themeBtn").addEventListener("click", () => {
  document.documentElement.classList.toggle("light");

  $("themeBtn").textContent =
    document.documentElement.classList.contains("light")
      ? "☾"
      : "☼";
});

// Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .catch(error => {
        console.log("Service Worker:", error);
      });
  });
}
