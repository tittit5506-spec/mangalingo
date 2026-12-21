
const $ = id => document.getElementById(id);

let imageUrl = null;
let ocrWorker = null;
let currentOcrLanguage = null;
let isRecognizing = false;

const fileInput = $("fileInput");
const translateBtn = $("translateBtn");
const languageSelect = $("language");
const status = $("status");

// Языки OCR
const languageMap = {
  en: "eng",
  ja: "jpn",
  ko: "kor",
  auto: "eng"
};

const sourceMap = {
  en: "en",
  ja: "ja",
  ko: "ko",
  auto: "en"
};

// Создаём поля оригинала и перевода
const ocrBox = document.createElement("section");

ocrBox.style.cssText = `
  margin:16px 0;
  padding:14px;
  border-radius:12px;
  background:var(--card,#222);
`;

ocrBox.innerHTML = `
  <h3>Оригинальный текст</h3>

  <textarea
    id="ocrText"
    rows="7"
    placeholder="Распознанный текст..."
    style="width:100%;box-sizing:border-box;padding:12px;border-radius:8px;"
  ></textarea>

  <h3 style="margin-top:18px;">Русский перевод</h3>

  <textarea
    id="translatedText"
    rows="7"
    placeholder="Здесь появится русский перевод..."
    style="width:100%;box-sizing:border-box;padding:12px;border-radius:8px;"
  ></textarea>

  <button
    id="retryTranslation"
    style="margin-top:10px;padding:12px;width:100%;border-radius:8px;"
  >
    Повторить перевод
  </button>
`;

status.insertAdjacentElement("afterend", ocrBox);
ocrBox.hidden = true;

// Загрузка фотографии
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];

  if (!file) return;

  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    status.textContent = "Выбери JPG, PNG или WEBP.";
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
  $("result").hidden = true;

  ocrBox.hidden = true;

  translateBtn.disabled = false;

  $("ocrText").value = "";
  $("translatedText").value = "";

  status.textContent = "Изображение загружено.";
});

// Удаление фотографии
$("removeBtn").addEventListener("click", () => {
  if (imageUrl) {
    URL.revokeObjectURL(imageUrl);
  }

  imageUrl = null;
  fileInput.value = "";

  $("previewWrap").hidden = true;
  $("result").hidden = true;

  ocrBox.hidden = true;

  translateBtn.disabled = true;

  $("ocrText").value = "";
  $("translatedText").value = "";

  status.textContent = "Сначала выбери изображение.";
});

// Улучшение изображения
async function prepareImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      try {
        const maxSize = 3000;

        const scale = Math.min(
          2.5,
          maxSize / Math.max(img.naturalWidth, img.naturalHeight)
        );

        const canvas = document.createElement("canvas");

        canvas.width = Math.max(
          1,
          Math.round(img.naturalWidth * scale)
        );

        canvas.height = Math.max(
          1,
          Math.round(img.naturalHeight * scale)
        );

        const ctx = canvas.getContext("2d", {
          willReadFrequently: true
        });

        if (!ctx) {
          throw new Error("Canvas недоступен.");
        }

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const data = ctx.getImageData(
          0,
          0,
          canvas.width,
          canvas.height
        );

        for (let i = 0; i < data.data.length; i += 4) {
          const gray =
            0.299 * data.data[i] +
            0.587 * data.data[i + 1] +
            0.114 * data.data[i + 2];

          const contrast = Math.max(
            0,
            Math.min(255, (gray - 128) * 1.4 + 128)
          );

          data.data[i] = contrast;
          data.data[i + 1] = contrast;
          data.data[i + 2] = contrast;
        }

        ctx.putImageData(data, 0, 0);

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

// Подключение OCR
async function getOcrWorker(language) {
  if (ocrWorker && currentOcrLanguage === language) {
    return ocrWorker;
  }

  if (ocrWorker) {
    await ocrWorker.terminate();

    ocrWorker = null;
    currentOcrLanguage = null;
  }

  status.textContent = "Загружаем языковую модель...";

  ocrWorker = await Tesseract.createWorker(
    languageMap[language],
    1,
    {
      logger: message => {
        if (message.status === "loading language traineddata") {
          status.textContent = "Загружаем языковые данные...";
        }

        if (message.status === "recognizing text") {
          status.textContent =
            "Распознаём текст: " +
            Math.round((message.progress || 0) * 100) +
            "%";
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

// Бесплатный перевод на русский через MyMemory
async function translateToRussian(text, sourceLanguage) {
  const cleanText = text.trim();

  if (!cleanText) {
    throw new Error("Нет текста для перевода.");
  }

  const lang = sourceMap[sourceLanguage] || "en";

  // Разбиваем текст на небольшие части
  const chunks = cleanText.match(/[\s\S]{1,450}/g) || [];

  const translatedChunks = [];

  for (let i = 0; i < chunks.length; i++) {
    status.textContent =
      `Переводим на русский: ${i + 1} из ${chunks.length}...`;

    const params = new URLSearchParams({
      q: chunks[i],
      langpair: `${lang}|ru`
    });

    let response;

    try {
      response = await fetch(
        "https://api.mymemory.translated.net/get?" + params.toString()
      );
    } catch (error) {
      throw new Error(
        "Не удалось подключиться к переводчику. Проверь интернет."
      );
    }

    if (!response.ok) {
      throw new Error(
        "Ошибка сервера перевода: " + response.status
      );
    }

    const data = await response.json();

    if (
      Number(data.responseStatus) !== 200 ||
      !data.responseData?.translatedText
    ) {
      throw new Error(
        data.responseDetails || "Переводчик не вернул результат."
      );
    }

    // Декодируем HTML-символы
    const decoder = document.createElement("textarea");

    decoder.innerHTML = data.responseData.translatedText;

    translatedChunks.push(decoder.value);
  }

  return translatedChunks.join("\n");
}

// Показываем перевод
function showTranslation(text) {
  $("translatedText").value = text;

  const parallelTranslation = $("translationText");

  if (parallelTranslation) {
    parallelTranslation.value = text;
  }
}

// Повторный перевод
$("retryTranslation").addEventListener("click", async () => {
  const original = $("ocrText").value.trim();

  if (!original) {
    status.textContent = "Сначала распознай текст.";
    return;
  }

  const button = $("retryTranslation");

  try {
    button.disabled = true;

    const language = languageSelect.value || "en";

    const translated = await translateToRussian(
      original,
      language
    );

    showTranslation(translated);

    status.textContent = "Перевод на русский готов!";

  } catch (error) {
    console.error("Translation error:", error);

    status.textContent = error.message;

  } finally {
    button.disabled = false;
  }
});

// Основная кнопка распознавания
translateBtn.addEventListener("click", async () => {
  if (!imageUrl || isRecognizing) return;

  if (!window.Tesseract) {
    status.textContent = "OCR не загрузился. Проверь интернет.";
    return;
  }

  isRecognizing = true;
  translateBtn.disabled = true;

  $("result").hidden = false;
  ocrBox.hidden = false;

  $("ocrText").value = "";
  $("translatedText").value = "";

  try {
    const language = languageSelect.value || "en";

    status.textContent = "Улучшаем изображение...";

    const processedImage = await prepareImage(imageUrl);

    const worker = await getOcrWorker(language);

    status.textContent = "Распознаём текст...";

    const result = await worker.recognize(processedImage);

    const originalText = result.data.text.trim();

    if (!originalText) {
      throw new Error(
        "Текст не найден. Попробуй другую картинку."
      );
    }

    $("ocrText").value = originalText;

    status.textContent = "Текст найден. Начинаем перевод...";

    const translated = await translateToRussian(
      originalText,
      language
    );

    showTranslation(translated);

    status.textContent = "Готово! Текст переведён на русский.";

  } catch (error) {
    console.error("MangaLingo:", error);

    status.textContent =
      error.message || "Ошибка. Попробуй ещё раз.";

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
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.log("Service Worker:", error);
    });
  });
}
