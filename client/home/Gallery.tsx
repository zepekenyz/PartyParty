// Croquis vectoriels de remplacement, sans requête réseau.
const drawings = [
  [
    "Chat perché",
    "#ffb5d8",
    <>
      <path d="M75 50L68 16L110 40Q133 33 155 42L188 18L183 62Q211 124 128 127Q47 125 75 50ZM67 77 30 66M64 87 28 93M185 75 221 66M188 88 224 95M111 87Q126 107 138 88Q149 105 165 83M130 78H146L138 88Z" />
      <path
        d="M70 57L190 51M81 57Q104 111 128 55M139 55Q162 106 184 54"
        fill="currentColor"
      />
      <path d="M103 125L100 142M151 126L153 142M37 145L219 141" />
    </>,
  ],
  [
    "La pizza en cavale",
    "#cbff75",
    <>
      <path d="M65 39Q121 11 187 38L125 124ZM68 41Q55 37 63 26Q124 0 193 26Q203 35 186 41M106 100L79 133 55 124M139 112L166 125 192 115M91 72L62 80 46 64M169 66L196 51 203 32M22 97H58M15 111H47M88 149H188" />
      <circle cx="110" cy="56" r="10" />
      <circle cx="151" cy="51" r="9" />
      <circle cx="127" cy="87" r="9" />
    </>,
  ],
  [
    "OVNI cherche parking",
    "#91ecff",
    <>
      <ellipse cx="130" cy="76" rx="98" ry="22" />
      <path d="M76 65C78 0 168-4 181 64Q127 80 76 65M89 47Q99 26 116 25M106 99L79 152M161 99L190 152M116 132L123 113H148L157 132V144H116ZM126 125H146M21 19V41M10 30H32M219 12V34M208 23H230" />
      {[65, 100, 137, 172, 205].map((x) => (
        <circle
          key={x}
          cx={x}
          cy={83 - Math.abs(137 - x) * 0.1}
          r="3"
          fill="currentColor"
        />
      ))}
    </>,
  ],
  [
    "Un dinosaure au bureau",
    "#ffc185",
    <>
      <path d="M69 144Q65 118 36 111Q2 91 17 70Q20 100 59 89Q73 84 78 44Q84 7 138 22L165 40V63L118 66Q101 69 115 93L146 87L151 97L117 107L119 144ZM63 81L44 70L66 59L53 42L78 43L68 22L96 23M133 47L163 47M122 146H241M183 138L165 84L223 80L239 136Z" />
      <circle cx="117" cy="36" r="4" fill="currentColor" />
      <circle cx="202" cy="108" r="6" />
    </>,
  ],
  [
    "Le café de trop",
    "#d7baff",
    <>
      <path d="M68 55Q122 43 171 55L166 109Q121 149 76 110ZM171 67Q208 58 196 88Q191 101 168 98M56 126Q99 149 184 127M84 38Q69 30 84 16M118 36Q105 28 118 11M150 36Q135 26 151 16M48 54L24 74 40 77 22 107M208 29L190 45 212 43 198 61M92 73L111 82 96 87M147 73L131 82 147 87M109 106L116 99 126 107 133 100" />
    </>,
  ],
  [
    "Sardine en rollers",
    "#fff498",
    <>
      <path d="M67 71Q152 0 223 73Q158 141 68 88L23 115L30 49ZM170 41Q147 79 175 103M198 82L214 80M92 54L124 24L144 40M110 66L99 80 122 90M87 102L86 122H117M148 110L150 122H181" />
      <circle cx="188" cy="63" r="5" fill="currentColor" />
      {[84, 112, 149, 177].map((x) => (
        <circle key={x} cx={x} cy="134" r="8" />
      ))}
    </>,
  ],
] as const;
export function Gallery() {
  return (
    <div className="ppMarquee" tabIndex={0} aria-label="Dessins de la galerie">
      {[0, 1].map((n) => (
        <div key={n} aria-hidden={n === 1}>
          {drawings.map(([label, color, art]) => (
            <figure key={label}>
              <svg
                viewBox="0 0 250 166"
                style={{ background: color }}
                fill="none"
                stroke="currentColor"
                strokeWidth="4.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {art}
              </svg>
              <figcaption>{label}</figcaption>
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}
