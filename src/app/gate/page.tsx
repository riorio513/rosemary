"use client";

import { useState } from "react";

export default function GatePage() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || code.trim() === "") return;
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/gate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "うまくいきませんでした");
      }
      window.location.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "うまくいきませんでした");
      setCode("");
      setSending(false);
    }
  };

  return (
    <div className="gate-page">
      <form className="gate-card" onSubmit={submit}>
        <div className="gate-logo">🧊 ローズマリー</div>
        <div className="gate-sub">
          はじめてのご利用ですね。
          <br />
          6桁のパスワードを入力してください
          <br />
          一度入れれば、次からはそのまま開けます。
        </div>
        <input
          className="gate-input"
          type="tel"
          inputMode="numeric"
          maxLength={6}
          autoComplete="off"
          autoFocus
          placeholder="------"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          aria-label="パスワード"
        />
        <div className="gate-error">{error}</div>
        <button className="primary-btn" type="submit" disabled={sending || code.trim() === ""}>
          {sending ? "確かめています…" : "確認"}
        </button>
      </form>
    </div>
  );
}
