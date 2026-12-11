"use client";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <h1 className="mb-2 text-2xl font-semibold">管理后台</h1>
      <p className="mb-6 text-sm text-zinc-500">使用已邀请的 GitHub 账号登录。</p>
      <button
        className="rounded-lg bg-zinc-900 px-4 py-2 text-white"
        onClick={() => {
          void fetch("/api/auth/sign-in/social", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ provider: "github", callbackURL: "/admin/configs" }),
          }).then(async (response) => {
            const data = (await response.json()) as { url?: string };
            if (data.url) window.location.href = data.url;
          });
        }}
      >
        使用 GitHub 登录
      </button>
    </main>
  );
}
