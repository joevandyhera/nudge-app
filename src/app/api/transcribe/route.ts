import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const token = process.env.HF_TOKEN?.trim();
  if (!token) {
    return NextResponse.json(
      {
        error:
          "HF_TOKEN belum dikonfigurasi untuk Whisper server-side. Gunakan Web Speech langsung atau ketik/dikte lewat keyboard iPhone.",
        requiresToken: true,
      },
      { status: 503 }
    );
  }

  try {
    const audioBuffer = await request.arrayBuffer();
    if (!audioBuffer || audioBuffer.byteLength < 100) {
      return NextResponse.json({ error: "Empty audio recording." }, { status: 400 });
    }

    const contentType = request.headers.get("content-type") || "audio/webm";
    const hfRes = await fetch(
      "https://router.huggingface.co/hf-inference/models/openai/whisper-large-v3-turbo",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": contentType,
        },
        body: audioBuffer,
      }
    );

    if (!hfRes.ok) {
      return NextResponse.json(
        { error: `Whisper HTTP ${hfRes.status}` },
        { status: 502 }
      );
    }

    const data = (await hfRes.json()) as { text?: string };
    return NextResponse.json({ text: (data.text || "").trim() });
  } catch {
    return NextResponse.json(
      { error: "Failed to transcribe audio." },
      { status: 500 }
    );
  }
}
