
const ARABIC_SUBJECTS = [
  { pattern: /الأسد|أسد/g, token: "ZXQANIMAL0ZXQ", english: "lion" },
  { pattern: /اللبؤة|لبؤة/g, token: "ZXQANIMAL1ZXQ", english: "lioness" },
  { pattern: /الفهد|فهد/g, token: "ZXQANIMAL2ZXQ", english: "cheetah" },
  { pattern: /النمر|نمر/g, token: "ZXQANIMAL3ZXQ", english: "tiger" },
  { pattern: /الذئب|ذئب/g, token: "ZXQANIMAL4ZXQ", english: "wolf" },
  { pattern: /الفيل|فيل/g, token: "ZXQANIMAL5ZXQ", english: "elephant" },
  { pattern: /الحصان|حصان/g, token: "ZXQANIMAL6ZXQ", english: "horse" },
  { pattern: /الكلب|كلب/g, token: "ZXQANIMAL7ZXQ", english: "dog" },
  { pattern: /القطة|قطة/g, token: "ZXQANIMAL8ZXQ", english: "cat" },
  { pattern: /الدب|دب/g, token: "ZXQANIMAL9ZXQ", english: "bear" },
  { pattern: /الثعبان|ثعبان/g, token: "ZXQANIMAL10ZXQ", english: "snake" },
  { pattern: /الطائر|طائر/g, token: "ZXQANIMAL11ZXQ", english: "bird" }
];

function protectSubjects(text) {
  let protectedText = text;
  const replacements = [];

  for (const subject of ARABIC_SUBJECTS) {
    let found = false;

    protectedText = protectedText.replace(
      subject.pattern,
      () => {
        found = true;
        return subject.token;
      }
    );

    if (found) {
      replacements.push(subject);
    }
  }

  return { protectedText, replacements };
}

function restoreSubjects(text, replacements) {
  let restoredText = text;

  for (const subject of replacements) {
    if (!restoredText.toUpperCase().includes(subject.token)) {
      throw new Error(
        "Translation lost a protected subject: " + subject.english
      );
    }

    const tokenPattern = new RegExp(subject.token, "gi");

    restoredText = restoredText.replace(
      tokenPattern,
      subject.english
    );
  }

  return restoredText;
}

export async function onRequestPost({ request, env }) {
  if (!env.AI) {
    return Response.json(
      { error: "Workers AI binding is not configured." },
      { status: 500 }
    );
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON." },
      { status: 400 }
    );
  }

  const prompt =
    typeof body.prompt === "string"
      ? body.prompt.trim()
      : "";

  if (!prompt || prompt.length > 2048) {
    return Response.json(
      { error: "Enter a prompt of up to 2048 characters." },
      { status: 400 }
    );
  }

  const containsArabic =
    /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(prompt);

  let finalPrompt = prompt;

  if (containsArabic) {
    try {
      const protectedData = protectSubjects(prompt);

      const translation = await env.AI.run(
        "@cf/meta/m2m100-1.2b",
        {
          text: protectedData.protectedText,
          source_lang: "ar",
          target_lang: "en"
        }
      );

      if (
        !translation ||
        typeof translation.translated_text !== "string" ||
        !translation.translated_text.trim()
      ) {
        throw new Error("Translation returned empty text.");
      }

      finalPrompt = restoreSubjects(
        translation.translated_text.trim(),
        protectedData.replacements
      );

      if (!finalPrompt) {
        throw new Error("Final translated prompt is empty.");
      }

    } catch (error) {
      console.error("AI MASTER TRANSLATION ERROR:", error);

      return Response.json(
        {
          error: "تعذرت ترجمة الوصف أو الحفاظ على اسم العنصر. حاول مرة أخرى."
        },
        { status: 502 }
      );
    }
  }

  try {
    const result = await env.AI.run(
      "@cf/black-forest-labs/flux-1-schnell",
      {
        prompt: finalPrompt,
        steps: 4
      }
    );

    if (!result || !result.image) {
      throw new Error("No image returned.");
    }

    return Response.json({
      image: "data:image/jpeg;base64," + result.image
    });

  } catch (error) {
    console.error("AI MASTER IMAGE ERROR:", error);

    return Response.json(
      {
        error: "Image generation failed. Please try again."
      },
      { status: 502 }
    );
  }
}
