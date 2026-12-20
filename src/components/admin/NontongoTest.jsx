import React, { useState } from "react";
import { Button } from "@/components/ui/button";

const TEST_TITLE = "Big Buck Bunny (2008)";
const TEST_TMDB_ID = "10378";
const TEST_URL = "https://www.nontongo.win/embed/movie/" + TEST_TMDB_ID;

export default function NontongoTest() {
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState("");
  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4">
      <h2 className="text-xl font-bold">Server 4 — NontonGo test</h2>
      <p className="text-sm text-muted-foreground">Admin-only evaluation of {TEST_TITLE}, TMDB {TEST_TMDB_ID}. This does not change public playback availability or existing catalogue records.</p>
      <p className="text-sm text-muted-foreground">Film by Blender Foundation, <a className="underline" href="https://peach.blender.org/about/" target="_blank" rel="noopener noreferrer">Creative Commons BY 3.0</a>. Third-party player may include advertising; pop-ups and top-level navigation are blocked.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => {setActive(true); setStatus("Loading third-party player…");}} disabled={active}>Load Server 4 test</Button>
        {active && <Button variant="outline" onClick={() => {setActive(false); setStatus("");}}>Close test</Button>}
      </div>
      {active && <>
        <p role="status" className="text-sm text-muted-foreground">{status}</p>
        <div className="aspect-video overflow-hidden rounded-lg border border-border bg-black">
          <iframe src={TEST_URL} title={TEST_TITLE + " — Server 4 test"} className="h-full w-full border-0" sandbox="allow-scripts allow-same-origin" allow="encrypted-media; autoplay *; fullscreen *" allowFullScreen referrerPolicy="no-referrer" onLoad={() => setStatus("Player frame loaded. Playback is not verified; press play to test.")} onError={() => setStatus("Unable to load the test player.")}/>
        </div>
      </>}
    </section>
  );
}
