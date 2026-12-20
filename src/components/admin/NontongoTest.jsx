import React, { useState } from "react";
import { Button } from "@/components/ui/button";

const TEST_TITLE = "The Grinch (2018)";
const TEST_TMDB_ID = "360920";
const TEST_URL = "https://www.nontongo.win/embed/movie/" + TEST_TMDB_ID;

export default function NontongoTest() {
  const [active, setActive] = useState(false);
  const [unsandboxed, setUnsandboxed] = useState(false);
  const [status, setStatus] = useState("");
  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4">
      <h2 className="text-xl font-bold">Server 4 — NontonGo test</h2>
      <p className="text-sm text-muted-foreground">Admin-only evaluation of {TEST_TITLE}, TMDB {TEST_TMDB_ID}. This does not change public playback availability or existing catalogue records.</p>
      <p className="text-sm text-muted-foreground">Administrator-selected test title. <a className="underline" href="/watch?id=6b27eb7345d1259b2e17f8ba" target="_blank" rel="noopener noreferrer">Compare with existing Xero Streams playback</a>. Third-party player may include advertising. The standard test blocks pop-ups and top-level navigation.</p>
      <p className="text-sm text-amber-500" role="note">Unsandboxed testing removes these iframe restrictions and can allow advertising pop-ups, forms and redirects. Use only for this brief admin test.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => {setUnsandboxed(false); setActive(true); setStatus("Loading sandboxed player…");}} disabled={active}>Load Server 4 test</Button>
        <Button variant="outline" onClick={() => {setUnsandboxed(true); setActive(true); setStatus("Loading unsandboxed player…");}} disabled={active}>Load unsandboxed test</Button>
        {active && <Button variant="outline" onClick={() => {setActive(false); setUnsandboxed(false); setStatus("");}}>Close test</Button>}
      </div>
      {active && <>
        <p role="status" className="text-sm text-muted-foreground">{status}</p>
        <div className="aspect-video overflow-hidden rounded-lg border border-border bg-black">
          <iframe src={TEST_URL} title={TEST_TITLE + " — Server 4 test"} className="h-full w-full border-0" sandbox={unsandboxed ? undefined : "allow-scripts allow-same-origin"} allow="encrypted-media; autoplay *; fullscreen *" allowFullScreen referrerPolicy="no-referrer" onLoad={() => setStatus("Player frame loaded. Playback is not verified; press play to test.")} onError={() => setStatus("Unable to load the test player.")}/>
        </div>
      </>}
    </section>
  );
}
