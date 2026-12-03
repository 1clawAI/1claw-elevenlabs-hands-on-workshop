import type { AppStatus, KeyLocation } from "@/lib/status";

const STAGES = [
  {
    title: "Keys in .env",
    body: "Plaintext on disk. Anything that can read the folder can read the keys.",
    guide: "workshop/00-setup.md",
  },
  {
    title: "Keys in a 1Claw vault",
    body: "The app signs in as an agent and reads only what its policy allows.",
    guide: "workshop/01-vault.md",
  },
  {
    title: "Model traffic behind Shroud",
    body: "Shroud inspects every prompt and pays with your vault key or 1Claw billing. The app holds no model key.",
    guide: "workshop/02-shroud.md",
  },
];

const LOCATION: Record<KeyLocation, { label: string; detail: string }> = {
  env: { label: "Plaintext in .env", detail: "Readable by anything on this machine" },
  vault: { label: "1Claw vault", detail: "Fetched at runtime, held in memory" },
  shroud: { label: "Used by Shroud", detail: "The app cannot read it" },
  billed: { label: "Billed by 1Claw", detail: "No model key anywhere: 1Claw pays the provider" },
};

export default function KeyPanel({ status, failed }: { status: AppStatus | null; failed: boolean }) {
  const stage = status?.stage ?? 0;

  return (
    <aside className="side" aria-label="Where the keys live">
      <section className="card">
        <div className="card-head">
          <p className="mono-label">Where the keys live</p>
          <span className="stage-pill">Stage {stage} / 2</span>
        </div>

        {failed && !status && <p className="side-note">Could not load /api/status.</p>}

        <ul className="keys">
          {(status?.keys ?? []).map((key) => (
            <li key={key.name} className={`key ${key.location}`}>
              <div>
                <p className="key-name">
                  {key.provider} <span>· {key.usedFor}</span>
                </p>
                <p className="key-detail">{LOCATION[key.location].detail}</p>
              </div>
              <span className="key-badge">{LOCATION[key.location].label}</span>
            </li>
          ))}
        </ul>

        {status?.warnings.map((warning) => (
          <p key={warning} className="warning">
            <span className="mono-label">Fix</span> {warning}
          </p>
        ))}
      </section>

      <section className="card">
        <div className="card-head">
          <p className="mono-label">The workshop</p>
        </div>
        <ol className="stages">
          {STAGES.map((s, i) => (
            <li key={s.title} className={i === stage ? "current" : i < stage ? "done" : ""}>
              <span className="stage-num">
                [ 0{i} ]{i < stage && " ✓"}
              </span>
              <div>
                <p className="stage-title">
                  {s.title}
                  {i === stage && <span className="here">You are here</span>}
                </p>
                <p className="stage-body">{s.body}</p>
                <code>{s.guide}</code>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </aside>
  );
}
