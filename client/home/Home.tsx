import { Radar } from "lucide-react";
import { Layers } from "lucide-react";
import { Moon } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Volume2,
  VolumeX,
  UserRound,
  Play,
  KeyRound,
  Monitor,
  ScanQrCode,
  PartyPopper,
  Timer,
  Users,
  LockKeyhole,
  X,
  Plus,
  ChevronDown,
  Drama,
  Fingerprint,
  MessagesSquare,
  Paintbrush,
  PhoneCall,
  ArrowRight,
  ArrowDown,
  Check,
} from "lucide-react";
import {
  SITE_NAME,
  catalogue,
  packs,
  minPlayers,
  maxPlayers,
  gameName,
} from "../../games/catalog";
import { flipSound, isMuted, unlock } from "../sound";
import { Devices, Mark } from "./Devices";
import { Gallery } from "./Gallery";
import { Demo } from "./Demo";
import "./home.css";

const legal = [
  ["mentions-legales", "Mentions légales"],
  ["cgv", "CGV"],
  ["confidentialite", "Politique de confidentialité"],
  ["contact", "Contact"],
];
const questions = [
  [
    "Faut-il télécharger une application ?",
    "Non. Le navigateur de ton téléphone suffit. Scanne le QR code ou saisis le code de la salle.",
  ],
  [
    "Combien de joueurs peuvent jouer ?",
    "De " +
      minPlayers +
      " à " +
      maxPlayers +
      " joueurs selon le jeu, hôte compris. Le grand écran ne compte pas.",
  ],
  [
    "Ça marche sur une TV ?",
    "Oui. Ouvre le site dans le navigateur de ta TV, branche ton PC en HDMI ou utilise le partage d’écran.",
  ],
  [
    "Les joueurs doivent-ils payer ?",
    "Non. Seul l’hôte achète les packs. Rejoindre sa partie reste gratuit.",
  ],
  [
    "Mes amis doivent-ils être sur le même Wi-Fi ?",
    "Non, une connexion Internet suffit. Chacun peut utiliser son Wi-Fi ou ses données mobiles.",
  ],
];
function Brand() {
  return (
    <a className="ppBrand" href="#accueil">
      <Mark />
      {SITE_NAME}
    </a>
  );
}
function CodeForm() {
  const [code, set] = useState("");
  return (
    <form
      className="ppCode"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 4) location.assign("/join/" + code);
      }}
    >
      <h2>Rejoindre une partie</h2>
      <label>
        Code de salle
        <input
          type="text"
          inputMode="text"
          enterKeyHint="go"
          autoCapitalize="characters"
          spellCheck={false}
          autoCorrect="off"
          autoComplete="off"
          placeholder="KZTP"
          maxLength={4}
          pattern="[A-Z]{4}"
          required
          value={code}
          onChange={(e) =>
            set(
              e.target.value
                .toUpperCase()
                .replace(/[^A-Z]/g, "")
                .slice(0, 4),
            )
          }
        />
      </label>
      <button className="ppPrimary" disabled={code.length !== 4}>
        Rejoindre <ArrowRight />
      </button>
    </form>
  );
}
function Modal({
  children,
  close,
  demo = false,
}: {
  children: ReactNode;
  close: () => void;
  demo?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector("input")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={demo ? "ppModal ppTheater" : "ppModal"}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <button
          className="ppClose"
          onClick={close}
          aria-label={demo ? "Quitter la démo" : "Fermer"}
        >
          <X />
          {demo && "Quitter la démo"}
        </button>
        {children}
      </div>
    </dialog>
  );
}
const art: Record<string, typeof Drama> = {
  timer: Timer,
  radar: Radar,
  layers: Layers,
  moon: Moon,
  masks: Drama,
  print: Fingerprint,
  messages: MessagesSquare,
  brush: Paintbrush,
  phone: PhoneCall,
};
function Tile({
  game: g,
  category,
}: {
  game: (typeof catalogue)[number];
  category: string;
}) {
  const [active, set] = useState(false);
  const Icon = art[g.art] || Drama;
  const show = () =>
    set(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  return (
    <div
      className="ppTile"
      style={{ "--tint": g.accent } as CSSProperties}
      tabIndex={0}
      onMouseEnter={show}
      onFocus={show}
      onBlur={() => set(false)}
      onMouseLeave={() => set(false)}
    >
      <div className="ppArt">
        {active && <img alt="" src={g.preview} />}
        <Icon aria-hidden strokeWidth={1.65} />
        <span className={g.status === "free" ? "ppFree" : ""}>
          {g.status === "free" ? (
            "Gratuit"
          ) : (
            <>
              <LockKeyhole size={15} />
              {g.status === "paid" && g.price !== null
                ? g.price + " €"
                : "Bientôt en boutique"}
            </>
          )}
        </span>
      </div>
      <div className="ppCopy">
        <small>{category}</small>
        <h4>{g.name}</h4>
        <p>{g.pitch}</p>
        <div>
          <Users />
          {g.min}–{g.max} joueurs <Timer />
          {g.time} min
        </div>
      </div>
    </div>
  );
}
function Catalogue() {
  const [pack, select] = useState("all"),
    [count, number] = useState(0);
  const filtered = packs
    .filter((p) => pack === "all" || p.id === pack)
    .map((p) => ({
      ...p,
      items: catalogue.filter(
        (g) =>
          g.pack === p.id && (!count || (g.min <= count && count <= g.max)),
      ),
    }))
    .filter((p) => p.items.length);
  return (
    <section className="ppWrap ppSection" id="jeux">
      <div className="ppTitle">
        <h2>Les jeux</h2>
        <div className="ppFilters">
          {[{ id: "all", category: "Tous" }, ...packs].map((p) => (
            <button
              key={p.id}
              aria-pressed={p.id === pack}
              onClick={() => select(p.id)}
            >
              {p.category}
            </button>
          ))}
          <label>
            <Users size={18} />
            <select
              aria-label="Nombre de joueurs"
              value={count}
              onChange={(e) => number(Number(e.target.value))}
            >
              <option value={0}>Joueurs</option>
              {Array.from({ length: maxPlayers - 2 }, (_, i) => (
                <option value={i + 3} key={i}>
                  {i + 3} joueurs
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </label>
        </div>
      </div>
      {filtered.map((p) => (
        <div key={p.id} className="ppPack">
          <h3>{p.name}</h3>
          <div>
            {p.items.map((g) => (
              <Tile key={g.id} game={g} category={p.category} />
            ))}
          </div>
        </div>
      ))}
      {!filtered.length && <p>Aucun jeu ne correspond à ces filtres.</p>}
    </section>
  );
}
function Showcase({ create }: { create: () => void }) {
  const [muted, mute] = useState(isMuted),
    [modal, open] = useState<"account" | "join" | "demo" | null>(null),
    [compact, stick] = useState(false);
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onScroll = () =>
      stick((primary.current?.getBoundingClientRect().bottom ?? Infinity) < 76);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);
  return (
    <div className="pp" id="accueil">
      <nav className={"ppNav" + (compact ? " compact" : "")}>
        <div className="ppWrap">
          <Brand />
          <div className="ppLinks">
            <a href="#mode-emploi">Comment ça marche</a>
            <a href="#jeux">Les jeux</a>
            <a href="#galerie">Galerie</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="ppTools">
            {compact && (
              <button className="ppPrimary" onClick={create}>
                Créer une partie
              </button>
            )}
            <button
              aria-label={muted ? "Activer le son" : "Couper le son"}
              onClick={() => mute(flipSound())}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button aria-label="Se connecter" onClick={() => open("account")}>
              <UserRound />
              <span>Se connecter</span>
            </button>
          </div>
        </div>
      </nav>
      <div className="ppHero">
        <div className="ppWrap">
          <div className="ppIntro">
            <div className="ppKicker">
              <span />
              {minPlayers} à {maxPlayers} joueurs
            </div>
            <h1>
              {SITE_NAME.slice(0, -4)}
              <em>{SITE_NAME.slice(-4)}</em>
            </h1>
            <p>
              Ta TV, vos téléphones,
              <br /> zéro installation.
            </p>
            <div className="ppActions">
              <button className="ppPrimary" ref={primary} onClick={create}>
                <Play fill="currentColor" />
                Créer une partie
              </button>
              <button className="ppSecondary" onClick={() => open("join")}>
                <KeyRound />
                Rejoindre avec un code
              </button>
            </div>
          </div>
          <Devices />
          <a
            className="ppJump"
            href="#mode-emploi"
            aria-label="Découvrir le fonctionnement"
          >
            <ArrowDown />
          </a>
        </div>
      </div>
      <section className="ppWrap ppSection" id="mode-emploi">
        <h2>Comment ça marche</h2>
        <div className="ppSteps">
          {[Monitor, ScanQrCode, PartyPopper].map((Icon, i) => (
            <div key={i}>
              <span>0{i + 1}</span>
              <Icon />
              <h3>
                {
                  [
                    "Ouvre " + SITE_NAME + " sur ta TV ou ton PC",
                    "Tes amis scannent le QR code avec leur téléphone",
                    "C'est parti, jouez !",
                  ][i]
                }
              </h3>
            </div>
          ))}
        </div>
        <p className="ppNote">
          <Check />
          Aucune application à installer. Les joueurs ne paient jamais.
        </p>
      </section>
      <Catalogue />
      <section id="galerie" className="ppSection">
        <h2 className="ppWrap">Galerie</h2>
        <Gallery />
      </section>
      <section id="demo" className="ppWrap ppSection">
        <div className="ppBanner">
          <div>
            <h2>Mode démo</h2>
            <p>Découvre {gameName("le-menteur")} en une manche accélérée.</p>
          </div>
          <button
            className="ppPrimary"
            onClick={() => {
              unlock();
              open("demo");
            }}
          >
            <Play fill="currentColor" />
            Voir une démo
          </button>
        </div>
      </section>
      <section id="faq" className="ppWrap ppSection">
        <h2>FAQ</h2>
        <div>
          {questions.map(([q, a]) => (
            <details name="faq" key={q}>
              <summary>
                {q}
                <Plus />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="ppFoot" role="contentinfo">
        <div className="ppWrap">
          <span>© {SITE_NAME}</span>
          {legal.map(([slug, label]) => (
            <a href={"#" + slug} key={slug}>
              {label}
            </a>
          ))}
          <div>
            <a href="https://www.tiktok.com/" aria-label="TikTok">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M13 2h3a5 5 0 0 0 5 5v3a8 8 0 0 1-5-1.75V16a6.5 6.5 0 1 1-7-6.48v3.2A3.3 3.3 0 1 0 13 16Z" />
              </svg>
            </a>
            <a href="https://www.instagram.com/" aria-label="Instagram">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r=".5" />
              </svg>
            </a>
          </div>
        </div>
      </div>
      {modal && (
        <Modal close={() => open(null)} demo={modal === "demo"}>
          {modal === "join" ? (
            <CodeForm />
          ) : modal === "account" ? (
            <h2>Bientôt disponible</h2>
          ) : (
            <Demo />
          )}
        </Modal>
      )}
    </div>
  );
}
export function Home({ create }: { create: () => void }) {
  const [hash, setHash] = useState(location.hash);
  const [mobile] = useState(
    () =>
      matchMedia("(max-width: 760px) and (any-pointer: coarse)").matches ||
      (window.innerWidth <= 760 && navigator.maxTouchPoints > 0),
  );
  const page = legal.find(([slug]) => hash === "#" + slug);
  useEffect(() => {
    const change = () => setHash(location.hash);
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.title = page
      ? page[1] + " · " + SITE_NAME
      : SITE_NAME + " • Soirée multijoueur";
    if (page || !hash || hash === "#accueil") window.scrollTo(0, 0);
  }, [page, hash]);
  if (page)
    return (
      <div className="pp ppGate">
        <Brand />
        <h2>{page[1]}</h2>
        <a href="#accueil">Retour à l’accueil</a>
      </div>
    );
  if (mobile && !hash)
    return (
      <div className="pp ppGate">
        <Brand />
        <div>
          <CodeForm />
          <a href="#accueil">
            Découvrir le site <ArrowRight size={16} />
          </a>
        </div>
      </div>
    );
  return <Showcase create={create} />;
}
