import { Crown, Heart, Star, Zap } from "lucide-react";
const phones = [
  { x: 116, y: 135, a: -23, c: "#ff4bb6", Icon: Heart },
  { x: 594, y: 112, a: 21, c: "#b6ff36", Icon: Zap },
  { x: 140, y: 419, a: 17, c: "#4cecff", Icon: Star },
  { x: 575, y: 401, a: -16, c: "#ad8bff", Icon: Crown },
];
export function Mark() {
  return (
    <svg viewBox="0 0 64 44" fill="none" aria-hidden="true">
      <path
        d="M22 4C13 4 10 8 7 19L3 34Q2 44 12 40L23 31H41L52 40Q62 44 61 34L57 19Q54 4 42 4Z"
        fill="currentColor"
      />
      <path
        stroke="#080912"
        strokeWidth="4"
        strokeLinecap="round"
        d="M20 13v11m-5.5-5.5h11"
      />
      <circle cx="40" cy="21" r="3" fill="#080912" />
      <circle cx="47" cy="14" r="3" fill="#080912" />
    </svg>
  );
}
export function Devices() {
  return (
    <div className="ppDevices" aria-hidden="true">
      {/* Pour passer à la vidéo, remplacer le SVG suivant par :
 <video autoPlay muted loop playsInline preload="none" poster="/apercu.webp" src="/presentation.webm" />
 */}
      <svg viewBox="0 0 700 530" fill="none">
        <defs>
          <linearGradient id="frame" x2="1" y2="1">
            <stop stopColor="#9898d5" />
            <stop offset=".26" stopColor="#38385b" />
            <stop offset=".67" stopColor="#151529" />
            <stop offset="1" stopColor="#60619a" />
          </linearGradient>
          <radialGradient id="screen" cy=".9" r="1.1">
            <stop stopColor="#9324ff" />
            <stop offset=".44" stopColor="#4a16a9" />
            <stop offset="1" stopColor="#130c35" />
          </radialGradient>
          <linearGradient id="edge">
            <stop stopColor="#ff50b4" />
            <stop offset=".5" stopColor="#8550ff" />
            <stop offset="1" stopColor="#52f3ff" />
          </linearGradient>
          <pattern
            id="grid"
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="9" cy="9" r="1.25" fill="#fff" opacity=".22" />
          </pattern>
          <clipPath id="screenClip">
            <rect x="139" y="122" width="422" height="249" rx="9" />
          </clipPath>
        </defs>
        <ellipse
          cx="350"
          cy="430"
          rx="232"
          ry="18"
          fill="#8c44ff"
          opacity=".32"
          style={{ filter: "blur(15px)" }}
        />
        <g
          stroke="url(#edge)"
          strokeWidth="1.5"
          opacity=".46"
          strokeDasharray="5 8"
        >
          <ellipse
            cx="350"
            cy="264"
            rx="318"
            ry="171"
            transform="rotate(-15 350 264)"
          />
          <ellipse
            cx="350"
            cy="264"
            rx="317"
            ry="185"
            transform="rotate(18 350 264)"
          />
        </g>
        <g transform="rotate(-4 350 260)">
          <path
            d="M240 373l-38 44h-25l34-47m249 3 38 44h25l-34-47"
            fill="#111124"
            stroke="url(#frame)"
            strokeWidth="4"
          />
          <rect
            x="120"
            y="109"
            width="460"
            height="288"
            rx="24"
            fill="#080815"
            stroke="url(#frame)"
            strokeWidth="3"
          />
          <rect
            x="122"
            y="104"
            width="456"
            height="286"
            rx="22"
            fill="#0b0b17"
            stroke="url(#edge)"
            strokeWidth="3"
          />
          <g clipPath="url(#screenClip)">
            <rect
              x="139"
              y="122"
              width="422"
              height="249"
              fill="url(#screen)"
            />
            <rect x="139" y="122" width="422" height="249" fill="url(#grid)" />
            {Array.from({ length: 16 }, (_, i) => (
              <path
                key={i}
                d={
                  "M122 " +
                  (150 + i * 9) +
                  " Q255 " +
                  (226 + i * 13) +
                  " 367 " +
                  (281 + i * 7) +
                  " T590 " +
                  (133 + i * 12)
                }
                stroke="url(#edge)"
                strokeWidth="1.5"
                opacity=".55"
              />
            ))}
            <g transform="translate(350 249) rotate(-8)" className="ppSigil">
              <path
                d="M-27-51Q-59-53-71-15L-87 40Q-91 70-64 61L-30 33H30L64 61Q91 70 87 40L71-15Q59-53 27-51Z"
                fill="#bbff32"
                stroke="#dcff90"
                strokeWidth="3"
              />
              <path
                stroke="#190e37"
                strokeWidth="11"
                strokeLinecap="round"
                d="M-38-22V8M-53-7h30"
              />
              <circle cx="29" cy="2" r="9" fill="#190e37" />
              <circle cx="49" cy="-16" r="9" fill="#190e37" />
            </g>
            <path
              d="M287 169l-12-19m31 15-3-24m137 72 26-9m-17 26 25 2"
              stroke="#f8eeff"
              strokeLinecap="round"
              strokeWidth="5"
            />
          </g>
          <path
            d="M343 381h14"
            stroke="#baff44"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
        {phones.map(({ x, y, a, c, Icon }, i) => (
          <g key={c}>
            <g transform={"translate(" + x + " " + y + ") rotate(" + a + ")"}>
              <g className="ppPhone" style={{ animationDelay: -i * 1.6 + "s" }}>
                <rect
                  x="-43"
                  y="-81"
                  width="90"
                  height="170"
                  rx="21"
                  fill="#080816"
                  stroke="url(#frame)"
                  strokeWidth="3"
                />
                <rect
                  x="-45"
                  y="-84"
                  width="89"
                  height="168"
                  rx="20"
                  fill="#080911"
                  stroke={c}
                  strokeWidth="2"
                />
                <rect
                  x="-39"
                  y="-78"
                  width="77"
                  height="155"
                  rx="15"
                  fill={c}
                />
                <path
                  d="M-38 32L38 -52V-63Q38-78 24-78H-24Q-39-78-39-62Z"
                  fill="white"
                  opacity=".18"
                />
                <rect
                  x="-15"
                  y="-73"
                  width="30"
                  height="8"
                  rx="4"
                  fill="#0e0b1c"
                />
                <Icon
                  x={-23}
                  y={-23}
                  width={46}
                  height={46}
                  fill="#100c20"
                  color="#100c20"
                  strokeWidth={2}
                />
                <path
                  d="M-11 69H11"
                  stroke="#0e0b1c"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </g>
            </g>
            <g transform={"translate(" + x + " " + y + ")"}>
              {[0, 1, 2].map((j) => (
                <circle
                  key={j}
                  className="ppBubble"
                  r={4 + j * 2}
                  fill={c}
                  style={
                    {
                      "--dx": (350 - x) * 0.67 + "px",
                      "--dy": (250 - y) * 0.67 + "px",
                      animationDelay: -(j * 1.2 + i * 0.45) + "s",
                    } as React.CSSProperties
                  }
                />
              ))}
            </g>
          </g>
        ))}
        {[
          [235, 54],
          [35, 310],
          [644, 269],
          [467, 464],
          [378, 76],
          [271, 477],
        ].map(([x, y], i) => (
          <path
            key={i}
            d="M0-15Q1-1 12 0Q1 1 0 15Q-1 1-12 0Q-1-1 0-15Z"
            transform={
              "translate(" + x + " " + y + ") scale(" + (i % 2 ? 0.7 : 1) + ")"
            }
            fill={phones[i % 4].c}
          />
        ))}
      </svg>
    </div>
  );
}
