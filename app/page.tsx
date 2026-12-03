import Image from "next/image";
import Workbench from "./components/Workbench";

export default function Home() {
  return (
    <div className="page">
      <div className="rails" aria-hidden="true">
        <div />
      </div>

      <nav className="nav">
        <div className="nav-inner">
          <a className="brand" href="https://1claw.co" target="_blank" rel="noopener noreferrer" aria-label="1Claw home">
            <Image src="/1claw-mark.svg" alt="" width={26} height={26} priority />
            <span className="wordmark">1Claw</span>
          </a>
          <span className="nav-tag">ElevenLabs hands-on workshop</span>
          <div className="nav-links">
            <a href="https://docs.1claw.co" target="_blank" rel="noopener noreferrer">
              Docs
            </a>
            <a href="https://1claw.co/for-ai" target="_blank" rel="noopener noreferrer">
              For AI
            </a>
          </div>
        </div>
      </nav>

      <main className="column">
        <header className="intro">
          <p className="eyebrow">[ Hands-on workshop ]</p>
          <h1>
            A voice chat bot whose keys it can use but <span>never see</span>.
          </h1>
          <p className="lede">
            The bot thinks with OpenAI, Anthropic or Gemini and speaks with ElevenLabs. It starts with both keys in a{" "}
            <code>.env</code> file. You will move them into a 1Claw vault, then put the model traffic behind Shroud.
          </p>
        </header>

        <Workbench />

        <footer className="footer">
          <span>Guide: workshop/README.md</span>
          <span>Stuck? npm run solution -- 1</span>
        </footer>
      </main>
    </div>
  );
}
