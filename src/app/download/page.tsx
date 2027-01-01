import { Download, GitBranch, FolderGit2 } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Download PulseBot Source",
};

export default function DownloadPage() {
  const zipUrl = "/api/download";
  return (
    <main className="grid min-h-screen place-items-center bg-[#0B0D13] p-6 text-slate-100">
      <section className="w-full max-w-xl rounded-3xl border border-white/10 bg-[#11141D] p-8 shadow-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#5865F2]/30 bg-[#5865F2]/15 px-3 py-1 text-xs font-medium text-[#9AA3FF]">
          <FolderGit2 className="h-3.5 w-3.5" />
          Source Bundle
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">
          PulseBot — full source zip
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Clean archive of the entire project. <strong>No</strong>{" "}
          <code className="font-mono text-xs text-rose-300">node_modules/</code>,{" "}
          <strong>no</strong>{" "}
          <code className="font-mono text-xs text-rose-300">.env</code> (only{" "}
          <code className="font-mono text-xs text-emerald-300">.env.example</code>),
          <strong> no</strong>{" "}
          <code className="font-mono text-xs text-rose-300">.next/</code> build
          artifacts. It{"'"}s exactly what you push to GitHub.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <a
            href={zipUrl}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5865F2] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-[#5865F2]/25 transition hover:bg-[#4752C4]"
          >
            <Download className="h-4 w-4" />
            Download pulsebot.zip
          </a>
          <a
            href="https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-medium text-slate-200 transition hover:bg-white/10"
          >
            <GitBranch className="h-4 w-4" />
            Creating a GitHub repo
          </a>
        </div>

        <div className="mt-6 rounded-2xl border border-white/8 bg-[#0E1119] p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            After you unzip it
          </h2>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-3 font-mono text-xs leading-5 text-slate-200">
{`unzip pulsebot.zip -d pulsebot
cd pulsebot
cp .env.example .env        # fill in DATABASE_URL
npm ci
npx drizzle-kit push        # creates the Postgres tables
npm run dev                 # http://localhost:3000`}
          </pre>
        </div>

        <div className="mt-4 rounded-2xl border border-white/8 bg-[#0E1119] p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Push it to GitHub
          </h2>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-3 font-mono text-xs leading-5 text-slate-200">
{`git init -b main
git add .
git commit -m "PulseBot: internet music finder"
gh repo create PulseBot --public --source=. --push`}
          </pre>
          <p className="mt-2 text-[11px] text-slate-500">
            The included <code>.github/workflows/ci.yml</code> runs typecheck,
            build, boot, and live API smoke tests on every push — it spins up
            its own Postgres so no repo secrets are needed.
          </p>
        </div>

        <p className="mt-5 text-center text-[11px] text-slate-500">
          Built on demand • Next.js 16 + Drizzle + Postgres
        </p>
      </section>
    </main>
  );
}
