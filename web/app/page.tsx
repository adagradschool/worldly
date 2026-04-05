import Link from "next/link";

import { getSessionTokens } from "@/lib/auth";
import { HomeApp } from "./components/home";

export default async function Page() {
  const session = await getSessionTokens();

  if (!session.idToken || !session.accessToken) {
    return (
      <div className="home-grid">
        <nav className="rail">
          <div className="rail-title">Worldly</div>
        </nav>
        <main className="center">
          <section className="hero">
            <h1>Start your day ▾</h1>
            <p>Sign in with Cognito hosted login, then stream a ritual directly through AgentCore.</p>
            <Link className="button" href="/api/auth/login">
              Sign in
            </Link>
          </section>
        </main>
        <aside className="sidebar">
          <h2>Today</h2>
          <div className="meta-item">Sign in to load your workspace.</div>
        </aside>
      </div>
    );
  }

  return <HomeApp />;
}
