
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

  const prompt = typeof body.prompt === "string"
    ? body.prompt.trim()
    : "";

  if (!prompt || prompt.length > 2048) {
    return Response.json(
      { error: "Enter a prompt of up to 2048 characters." },
      { status: 400 }
    );
  }

  // اكتشاف وجود أحرف عربية في الوصف
  const containsArabic = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(prompt);

  // الاحتفاظ بالوصف الأصلي إذا كان إنجليزياً
  let finalPrompt = prompt;

  // ترجمة الوصف العربي إلى الإنجليزية تلقائياً
  if (containsArabic) {
    try {
      const translation = await env.AI.run(
        "@cf/meta/m2m100-1.2b",
        {
          text: prompt,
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

      finalPrompt = translation.translated_text.trim();

    } catch (error) {
      return Response.json(
        {
          error: "تعذرت ترجمة الوصف إلى الإنجليزية. تحقق من خدمة الترجمة وحاول مجدداً."
        },
        { status: 502 }
      );
    }
  }

  // توليد الصورة باستخدام محرك FLUX الحالي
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
    return Response.json(
      {
        error: "Image generation failed. Please try again."
      },
      { status: 502 }
    );
  }
}
