import { createRoot } from "react-dom/client";
import { lazy, Suspense, useState } from "react";
import { SITE_NAME } from "../games/catalog";
import "@fontsource/archivo-black/400.css";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import { Home } from "./home/Home";
import { unlock } from "./sound";

// La vitrine et sa démo ne chargent ni le client Socket.io ni les jeux.
const App = lazy(() => import("./main"));
const table = new URLSearchParams(location.search).get("table")?.toUpperCase();
if (location.pathname === "/" && table && /^[A-Z]{4}$/.test(table))
  sessionStorage.setItem("board", table);
function Entry() {
  const [create, start] = useState(false);
  if (
    /^\/join(?:\/|$)/.test(location.pathname) ||
    localStorage.getItem("partyRoom") ||
    create ||
    sessionStorage.getItem("board")
  )
    return (
      <Suspense fallback={<main>Chargement…</main>}>
        <App create={create} />
      </Suspense>
    );
  return (
    <Home
      create={() => {
        unlock();
        window.scrollTo(0, 0);
        start(true);
      }}
    />
  );
}
document.title = SITE_NAME + " • Soirée multijoueur";
createRoot(document.getElementById("root")!).render(<Entry />);
