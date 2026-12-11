import { CONFIG } from '../config.js';
import { playTone } from '../utils/audio.js';
import { $, $$ } from '../utils/dom.js';

/** Render a realistic curved jumper wire with DuPont connector boots at both ends. */
function jumperWire(d, color, highlight, [x1, y1], [x2, y2]) {
  return `
    <g class="jumper-wire">
      <g filter="url(#wire-shadow)">
        <path d="${d}" fill="none" stroke="${color}" stroke-width="3.6" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="${highlight}" stroke-width="1.15" stroke-linecap="round" opacity="0.55"/>
      </g>
      <g transform="translate(${x1}, ${y1})">
        <rect x="-2.6" y="-3.5" width="5.2" height="7" rx="1" fill="#1b1f23" stroke="#0b0d0f" stroke-width="0.7"/>
        <rect x="-1.2" y="-1" width="2.4" height="2" fill="#d4b55b"/>
      </g>
      <g transform="translate(${x2}, ${y2})">
        <rect x="-2.6" y="-3.5" width="5.2" height="7" rx="1" fill="#1b1f23" stroke="#0b0d0f" stroke-width="0.7"/>
        <rect x="-1.2" y="-1" width="2.4" height="2" fill="#d4b55b"/>
      </g>
    </g>`;
}

const hardware = `
<svg class="hardware" viewBox="0 0 740 278" role="img" aria-label="Arduino Uno R3 wired with curved DuPont jumpers to a breadboard with piezo buzzer, blue green and red LEDs, tactile power button and 16x2 LCD">
  <defs>
    <pattern id="holes" width="11" height="11" patternUnits="userSpaceOnUse">
      <rect x="3.5" y="3.5" width="4" height="4" rx="1" fill="#444b47" opacity="0.78"/>
    </pattern>
    <filter id="board-shadow" x="-8%" y="-8%" width="118%" height="122%">
      <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#221c12" flood-opacity="0.2"/>
    </filter>
    <filter id="wire-shadow" x="-15%" y="-15%" width="130%" height="145%">
      <feDropShadow dx="0" dy="2.5" stdDeviation="1.8" flood-color="#19140c" flood-opacity="0.28"/>
    </filter>
    <filter id="glow-blue" x="-90%" y="-90%" width="280%" height="280%">
      <feGaussianBlur stdDeviation="4" result="b"/>
      <feFlood flood-color="#58b4ff" flood-opacity="0.92" result="c"/>
      <feComposite in="c" in2="b" operator="in" result="g"/>
      <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="glow-green" x="-90%" y="-90%" width="280%" height="280%">
      <feGaussianBlur stdDeviation="4" result="b"/>
      <feFlood flood-color="#4ef58b" flood-opacity="0.92" result="c"/>
      <feComposite in="c" in2="b" operator="in" result="g"/>
      <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="glow-red" x="-90%" y="-90%" width="280%" height="280%">
      <feGaussianBlur stdDeviation="4" result="b"/>
      <feFlood flood-color="#ff6259" flood-opacity="0.92" result="c"/>
      <feComposite in="c" in2="b" operator="in" result="g"/>
      <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="note-shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="1" dy="3" stdDeviation="2.5" flood-color="#2c2416" flood-opacity="0.22"/>
    </filter>
    <linearGradient id="arduinoBlue" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0" stop-color="#1b7ea6"/>
      <stop offset="0.55" stop-color="#136185"/>
      <stop offset="1" stop-color="#0d4a67"/>
    </linearGradient>
    <linearGradient id="usbMetal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#edf1f4"/>
      <stop offset="0.45" stop-color="#c6cdd3"/>
      <stop offset="1" stop-color="#929aa1"/>
    </linearGradient>
    <linearGradient id="capCan" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#b5bec5"/>
      <stop offset="0.35" stop-color="#eef2f5"/>
      <stop offset="0.7" stop-color="#aeb8bf"/>
      <stop offset="1" stop-color="#7c858c"/>
    </linearGradient>
    <linearGradient id="crystalCan" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#eef2f5"/>
      <stop offset="0.5" stop-color="#cfd5da"/>
      <stop offset="1" stop-color="#9aa2a8"/>
    </linearGradient>
    <linearGradient id="lcdBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#a7c94c"/>
      <stop offset="1" stop-color="#94b83f"/>
    </linearGradient>
    <linearGradient id="lcdBgOn" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c0e55d"/>
      <stop offset="1" stop-color="#a6cc46"/>
    </linearGradient>
  </defs>

  <!-- Arduino UNO R3 PCB -->
  <g id="arduino-uno" filter="url(#board-shadow)">
    <!-- Authentic UNO R3 silhouette with top-right & bottom-right notches -->
    <path d="M26 38 H236 L248 50 V192 L238 202 V222 H26 A10 10 0 0 1 16 212 V48 A10 10 0 0 1 26 38 Z"
          fill="url(#arduinoBlue)" stroke="#0a3b52" stroke-width="1.8"/>

    <!-- Subtle etched copper PCB traces under solder mask -->
    <g fill="none" stroke="#2894bd" stroke-width="1.2" opacity="0.32" stroke-linecap="round">
      <path d="M124 52 V96 L136 108 V152"/>
      <path d="M133 52 V92 L144 103 V152"/>
      <path d="M142 52 V88 L152 98 V152"/>
      <path d="M168 52 V102 L176 110 V152"/>
      <path d="M177 52 V100 L185 108 V152"/>
      <path d="M186 52 V98 L194 106 V152"/>
      <path d="M178 186 V214"/>
      <path d="M187 186 V214"/>
      <path d="M196 186 V214"/>
      <path d="M205 186 V214"/>
      <path d="M126 186 V202 H108 V214"/>
      <path d="M84 82 H112 V112"/>
    </g>

    <!-- White silkscreen outline border -->
    <path d="M27 40.5 H235 L245.5 51 V191 L235.5 201 V219.5 H27 A7.5 7.5 0 0 1 19.5 212 V48 A7.5 7.5 0 0 1 27 40.5 Z"
          fill="none" stroke="#d8edf7" stroke-width="0.6" opacity="0.35"/>

    <!-- 4 Mounting Holes with gold/tin pads -->
    ${[
      [62, 47],
      [234, 52],
      [60, 212],
      [233, 210],
    ]
      .map(
        ([cx, cy]) => `
        <circle cx="${cx}" cy="${cy}" r="5.2" fill="#d9c68a" stroke="#9e8744" stroke-width="0.8"/>
        <circle cx="${cx}" cy="${cy}" r="3.1" fill="#e9e1cf"/>`
      )
      .join('')}

    <!-- Reset Tactile Button (top-left) -->
    <g transform="translate(29, 45)">
      <rect x="0" y="0" width="16" height="14" rx="2" fill="url(#usbMetal)" stroke="#707880" stroke-width="1"/>
      <circle cx="2.5" cy="2.5" r="1" fill="#5b6268"/>
      <circle cx="13.5" cy="2.5" r="1" fill="#5b6268"/>
      <circle cx="2.5" cy="11.5" r="1" fill="#5b6268"/>
      <circle cx="13.5" cy="11.5" r="1" fill="#5b6268"/>
      <circle cx="8" cy="7" r="4.1" fill="#c94a42" stroke="#8c2b25" stroke-width="0.8"/>
      <circle cx="7" cy="6" r="1.4" fill="#ea7870" opacity="0.7"/>
      <text x="19" y="9" fill="#d9eef8" font-size="4.3" font-family="var(--f-mono)" text-anchor="start">RST</text>
    </g>

    <!-- USB Type-B Port -->
    <g transform="translate(1, 66)">
      <rect x="0" y="0" width="52" height="44" rx="2.5" fill="url(#usbMetal)" stroke="#6d757d" stroke-width="1.3"/>
      <rect x="3" y="4" width="44" height="36" rx="1.5" fill="#bcc4cb" stroke="#858e96" stroke-width="0.8"/>
      <rect x="6" y="8" width="28" height="28" rx="1.2" fill="#464d54"/>
      <rect x="11" y="15" width="16" height="14" rx="1" fill="#d7dde2"/>
      <line x1="6" y1="6" x2="46" y2="6" stroke="#ffffff" stroke-width="1.2" opacity="0.75"/>
      <!-- Side PCB anchor solder tabs -->
      <rect x="44" y="-2" width="6" height="3" rx="0.8" fill="#d8dde2"/>
      <rect x="44" y="43" width="6" height="3" rx="0.8" fill="#d8dde2"/>
    </g>

    <!-- ATmega16U2 USB-Serial Bridge Chip + 16MHz Mini Crystal + ICSP1 -->
    <g transform="translate(72, 78)">
      <!-- Gull-wing SMD pins on 4 sides -->
      ${Array.from({ length: 6 }, (_, i) => `
        <rect x="${-10 + i * 3.4}" y="-11" width="1.8" height="3" fill="#cfd6dc"/>
        <rect x="${-10 + i * 3.4}" y="8" width="1.8" height="3" fill="#cfd6dc"/>
        <rect x="-12" y="${-8.5 + i * 3.4}" width="3" height="1.8" fill="#cfd6dc"/>
        <rect x="9" y="${-8.5 + i * 3.4}" width="3" height="1.8" fill="#cfd6dc"/>
      `).join('')}
      <rect x="-9" y="-9" width="18" height="18" rx="1.5" fill="#1e2226" stroke="#0c0e10" stroke-width="0.9"/>
      <circle cx="-5.5" cy="-5.5" r="1.1" fill="#6d757d"/>
      <text x="0" y="1" fill="#7c858e" font-size="3.7" font-family="var(--f-mono)" text-anchor="middle">16U2</text>
    </g>
    <!-- Mini 16MHz SMD Crystal near 16U2 -->
    <rect x="57" y="100" width="13" height="7" rx="1.5" fill="url(#crystalCan)" stroke="#7c858d" stroke-width="0.8"/>
    <!-- ICSP1 2x3 Header -->
    <g transform="translate(93, 62)">
      ${[0, 1].map((r) => [0, 1, 2].map((c) => `
        <circle cx="${c * 6}" cy="${r * 6}" r="2.2" fill="#14181c" stroke="#c8a84a" stroke-width="0.7"/>
        <rect x="${c * 6 - 1}" y="${r * 6 - 1}" width="2" height="2" fill="#e5c768"/>
      `).join('')).join('')}
    </g>

    <!-- AMS1117 Voltage Regulator -->
    <g transform="translate(46, 126)">
      <rect x="1" y="0" width="14" height="8" rx="1" fill="#cfd6dc" stroke="#7d858d" stroke-width="0.7"/>
      <rect x="0" y="7" width="16" height="12" rx="1.2" fill="#1d2125" stroke="#0c0e10" stroke-width="0.8"/>
      <rect x="2" y="19" width="2.2" height="3.5" fill="#cfd6dc"/>
      <rect x="7" y="19" width="2.2" height="3.5" fill="#cfd6dc"/>
      <rect x="12" y="19" width="2.2" height="3.5" fill="#cfd6dc"/>
    </g>

    <!-- Two Cylindrical Electrolytic Capacitors (47uF 25V) -->
    ${[68, 92].map((cx) => `
      <g transform="translate(${cx}, 148)">
        <circle cx="0" cy="1" r="10.2" fill="#0d1b24" opacity="0.35"/>
        <circle cx="0" cy="0" r="9.6" fill="url(#capCan)" stroke="#5b646b" stroke-width="1"/>
        <path d="M-7.2 -6.2 a9.6 9.6 0 0 1 14.4 0" fill="#1c2733"/>
        <path d="M-4 0 H4 M0 -4 V4" stroke="#7f888f" stroke-width="0.8" opacity="0.6"/>
      </g>`).join('')}

    <!-- DC Barrel Power Jack -->
    <g transform="translate(2, 162)">
      <rect x="0" y="0" width="44" height="40" rx="2.5" fill="#1c2024" stroke="#090b0d" stroke-width="1.3"/>
      <rect x="4" y="4" width="38" height="32" rx="2" fill="#272c31"/>
      <line x1="5" y1="6" x2="40" y2="6" stroke="#454d54" stroke-width="1.2"/>
      <circle cx="14" cy="20" r="8.5" fill="#101316"/>
      <circle cx="14" cy="20" r="2.8" fill="#aeb6bd"/>
      <rect x="38" y="8" width="5" height="4" rx="0.8" fill="#cfd6dc"/>
      <rect x="38" y="28" width="5" height="4" rx="0.8" fill="#cfd6dc"/>
    </g>

    <!-- Main 16.000 MHz Quartz Crystal (HC-49S) -->
    <g transform="translate(110, 114)">
      <rect x="-15" y="-6.5" width="30" height="13" rx="6.5" fill="url(#crystalCan)" stroke="#707880" stroke-width="1"/>
      <rect x="-11" y="-3.5" width="22" height="7" rx="3.5" fill="#eef2f5" opacity="0.6"/>
      <text x="0" y="2.2" fill="#4f565e" font-size="5" font-family="var(--f-mono)" font-weight="700" text-anchor="middle">16.000</text>
    </g>

    <!-- Top Digital Pin Headers (10-pin + 8-pin with authentic UNO gap) -->
    <rect x="70" y="39" width="84" height="12" rx="1.2" fill="#15191d" stroke="#080a0c"/>
    ${Array.from({ length: 10 }, (_, i) => `<rect x="${73.5 + i * 8}" y="42" width="4.4" height="6" rx="0.6" fill="#2b3137" stroke="#9b813b" stroke-width="0.55"/>`).join('')}
    <rect x="160" y="39" width="68" height="12" rx="1.2" fill="#15191d" stroke="#080a0c"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${163.5 + i * 8}" y="42" width="4.4" height="6" rx="0.6" fill="#2b3137" stroke="#9b813b" stroke-width="0.55"/>`).join('')}

    <!-- Top Digital Silkscreen Pin Labels -->
    <g fill="#e6f5fc" font-size="4.4" font-family="var(--f-mono)" font-weight="700" text-anchor="middle">
      ${['SCL', 'SDA', 'REF', 'GND', '13', '12', '~11', '~10', '~9', '8'].map((lbl, i) => `<text x="${75.7 + i * 8}" y="57.5">${lbl}</text>`).join('')}
      ${['7', '~6', '~5', '4', '~3', '2', 'TX', 'RX'].map((lbl, i) => `<text x="${165.7 + i * 8}" y="57.5">${lbl}</text>`).join('')}
      <text x="150" y="65" font-size="5" letter-spacing="0.8" opacity="0.9">DIGITAL (PWM~)</text>
    </g>

    <!-- Bottom Power (8-pin) & Analog In (6-pin) Headers -->
    <rect x="96" y="209" width="68" height="12" rx="1.2" fill="#15191d" stroke="#080a0c"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${99.5 + i * 8}" y="212" width="4.4" height="6" rx="0.6" fill="#2b3137" stroke="#9b813b" stroke-width="0.55"/>`).join('')}
    <rect x="172" y="209" width="52" height="12" rx="1.2" fill="#15191d" stroke="#080a0c"/>
    ${Array.from({ length: 6 }, (_, i) => `<rect x="${175.5 + i * 8}" y="212" width="4.4" height="6" rx="0.6" fill="#2b3137" stroke="#9b813b" stroke-width="0.55"/>`).join('')}

    <!-- Bottom Silkscreen Pin Labels -->
    <g fill="#e6f5fc" font-size="4.1" font-family="var(--f-mono)" font-weight="700" text-anchor="middle">
      ${['NC', 'IO', 'RST', '3V3', '5V', 'GND', 'GND', 'VIN'].map((lbl, i) => `<text x="${101.7 + i * 8}" y="205.5">${lbl}</text>`).join('')}
      ${['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map((lbl, i) => `<text x="${177.7 + i * 8}" y="205.5">${lbl}</text>`).join('')}
      <text x="130" y="198" font-size="4.8" letter-spacing="0.7" opacity="0.9">POWER</text>
      <text x="198" y="198" font-size="4.8" letter-spacing="0.7" opacity="0.9">ANALOG IN</text>
    </g>

    <!-- ATmega328P-PU 28-Pin DIP Socket + Microcontroller IC -->
    <g transform="translate(109, 152)">
      <!-- DIP-28 Socket -->
      <rect x="-2" y="-2" width="108" height="34" rx="2" fill="#15181b" stroke="#0b0d0f" stroke-width="1"/>
      <!-- 14 Silver Pins Top & 14 Bottom -->
      ${Array.from({ length: 14 }, (_, i) => `
        <rect x="${4 + i * 7.2}" y="-4.5" width="2.8" height="4.5" rx="0.4" fill="#cfd6dc"/>
        <rect x="${4 + i * 7.2}" y="30" width="2.8" height="4.5" rx="0.4" fill="#cfd6dc"/>
      `).join('')}
      <!-- Main IC Body -->
      <rect x="0" y="0" width="104" height="30" rx="2" fill="#23282d" stroke="#0e1114" stroke-width="1"/>
      <!-- Orientation Notch & Pin 1 Dot -->
      <path d="M0 10 a5 5 0 0 1 0 10" fill="#131619"/>
      <circle cx="8" cy="23" r="1.6" fill="#4f575f"/>
      <text x="53" y="17.5" fill="#8d969f" font-size="6.5" font-family="var(--f-mono)" font-weight="600" text-anchor="middle" letter-spacing="0.5">ATMEGA328P-PU</text>
    </g>

    <!-- Arduino Silkscreen Logo & Badges -->
    <g transform="translate(154, 88)">
      <circle cx="0" cy="0" r="9" fill="none" stroke="#fff" stroke-width="2.2"/>
      <circle cx="15.5" cy="0" r="9" fill="none" stroke="#fff" stroke-width="2.2"/>
      <line x1="-3.5" y1="0" x2="3.5" y2="0" stroke="#fff" stroke-width="1.6"/>
      <line x1="12" y1="0" x2="19" y2="0" stroke="#fff" stroke-width="1.6"/>
      <line x1="15.5" y1="-3.5" x2="15.5" y2="3.5" stroke="#fff" stroke-width="1.6"/>
    </g>
    <rect x="183" y="79" width="35" height="17" rx="2.5" fill="#fff"/>
    <text x="200.5" y="91.5" fill="#136185" font-size="11" font-weight="800" text-anchor="middle" font-family="Inter,sans-serif">UNO</text>
    <text x="176" y="113" fill="#fff" font-size="10.2" font-weight="700" text-anchor="middle" font-family="Inter,sans-serif" letter-spacing="1.6">ARDUINO</text>
    <text x="176" y="122" fill="#bfe3f4" font-size="4.4" font-family="var(--f-mono)" text-anchor="middle" letter-spacing="0.8">R3 · ACEM-2081</text>

    <!-- SMD Status LEDs (ON, L, TX, RX) + tiny SMD resistors -->
    <g transform="translate(226, 98)">
      <rect x="-12" y="-1" width="6" height="3.2" rx="0.5" fill="#23282d" stroke="#b6bec4" stroke-width="0.5"/>
      <rect x="0" y="-1.5" width="7" height="4.2" rx="0.8" fill="#1d2226"/>
      <circle id="board-led" cx="3.5" cy="0.6" r="2.2" fill="#4f6b56"/>
      <text x="-15" y="2.2" fill="#d9eef8" font-size="4.5" font-family="var(--f-mono)" text-anchor="end">ON</text>

      <rect x="-12" y="10" width="6" height="3.2" rx="0.5" fill="#23282d" stroke="#b6bec4" stroke-width="0.5"/>
      <rect x="0" y="9.5" width="7" height="4.2" rx="0.8" fill="#1d2226"/>
      <circle id="l-led" cx="3.5" cy="11.6" r="2.1" fill="#8c7538"/>
      <text x="-15" y="13.2" fill="#d9eef8" font-size="4.5" font-family="var(--f-mono)" text-anchor="end">L</text>

      <rect x="-12" y="21" width="6" height="3.2" rx="0.5" fill="#23282d" stroke="#b6bec4" stroke-width="0.5"/>
      <rect x="0" y="20.5" width="7" height="4.2" rx="0.8" fill="#1d2226"/>
      <circle id="tx-led" cx="3.5" cy="22.6" r="2" fill="#8c7538"/>
      <text x="-15" y="24.2" fill="#d9eef8" font-size="4.5" font-family="var(--f-mono)" text-anchor="end">TX</text>

      <rect x="-12" y="32" width="6" height="3.2" rx="0.5" fill="#23282d" stroke="#b6bec4" stroke-width="0.5"/>
      <rect x="0" y="31.5" width="7" height="4.2" rx="0.8" fill="#1d2226"/>
      <circle id="rx-led" cx="3.5" cy="33.6" r="2" fill="#8c7538"/>
      <text x="-15" y="35.2" fill="#d9eef8" font-size="4.5" font-family="var(--f-mono)" text-anchor="end">RX</text>
    </g>

    <!-- Right-side ICSP 2x3 Male Pin Header -->
    <g transform="translate(228, 152)">
      <rect x="-2" y="-2" width="16" height="24" rx="1.5" fill="#15191d"/>
      ${[0, 1, 2].map((r) => [0, 1].map((c) => `
        <rect x="${c * 7 + 1}" y="${r * 7 + 1}" width="3.4" height="3.4" fill="#d9b752" stroke="#8c6f22" stroke-width="0.5"/>
      `).join('')).join('')}
    </g>
  </g>

  <!-- Breadboard -->
  <g id="breadboard" filter="url(#board-shadow)">
    <rect x="276" y="28" width="440" height="202" rx="8" fill="#f5f4ee" stroke="#c8cbc2" stroke-width="1.8"/>
    <!-- Power Rails -->
    <rect x="288" y="36" width="416" height="2.2" rx="1" fill="#3a7bc2"/>
    <rect x="288" y="48" width="416" height="2.2" rx="1" fill="#d9534f"/>
    <rect x="288" y="210" width="416" height="2.2" rx="1" fill="#d9534f"/>
    <rect x="288" y="220" width="416" height="2.2" rx="1" fill="#3a7bc2"/>
    <!-- Tie-point Hole Grids -->
    <rect x="288" y="55" width="416" height="66" fill="url(#holes)"/>
    <rect x="288" y="138" width="416" height="66" fill="url(#holes)"/>
    <!-- Center Channel / Ravine -->
    <rect x="276" y="125" width="440" height="9" fill="#e1e1d8"/>
    <line x1="276" y1="125" x2="716" y2="125" stroke="#cacbc1" stroke-width="1"/>

    <!-- Piezo Buzzer -->
    <g transform="translate(320, 86)">
      <circle cx="0" cy="2" r="22" fill="#131619" opacity="0.22"/>
      <circle cx="0" cy="0" r="21.5" fill="#23282d" stroke="#14171a" stroke-width="1.5"/>
      <circle cx="0" cy="0" r="15.5" fill="none" stroke="#373e45" stroke-width="1.2"/>
      <circle cx="0" cy="0" r="5.2" fill="#0d0f11" stroke="#434b53" stroke-width="1"/>
    </g>

    <!-- 3 Colored LEDs: Blue, Green, Red -->
    <g id="leds">
      <g class="led led-blue" id="led1" transform="translate(364, 82)">
        <rect x="-3.5" y="12" width="2" height="20" fill="#9ea4a8"/>
        <rect x="1.5" y="12" width="2" height="20" fill="#9ea4a8"/>
        <rect x="-9" y="8" width="18" height="5" rx="2" fill="#3a7fd1"/>
        <path d="M-7.5 8 v-8 a7.5 7.5 0 0 1 15 0 v8 z" fill="#5da6f7" stroke="#3678c4" stroke-width="1"/>
        <ellipse cx="-2" cy="-1.5" rx="2.2" ry="3.5" fill="#fff" opacity="0.45"/>
        <title>PWR (Blue LED)</title>
      </g>
      <g class="led led-green" id="led2" transform="translate(394, 82)">
        <rect x="-3.5" y="12" width="2" height="20" fill="#9ea4a8"/>
        <rect x="1.5" y="12" width="2" height="20" fill="#9ea4a8"/>
        <rect x="-9" y="8" width="18" height="5" rx="2" fill="#359c57"/>
        <path d="M-7.5 8 v-8 a7.5 7.5 0 0 1 15 0 v8 z" fill="#55c77c" stroke="#2f8d4e" stroke-width="1"/>
        <ellipse cx="-2" cy="-1.5" rx="2.2" ry="3.5" fill="#fff" opacity="0.45"/>
        <title>SYNC (Green LED)</title>
      </g>
      <g class="led led-red" id="led3" transform="translate(424, 82)">
        <rect x="-3.5" y="12" width="2" height="20" fill="#9ea4a8"/>
        <rect x="1.5" y="12" width="2" height="20" fill="#9ea4a8"/>
        <rect x="-9" y="8" width="18" height="5" rx="2" fill="#c13e37"/>
        <path d="M-7.5 8 v-8 a7.5 7.5 0 0 1 15 0 v8 z" fill="#e56058" stroke="#b63b34" stroke-width="1"/>
        <ellipse cx="-2" cy="-1.5" rx="2.2" ry="3.5" fill="#fff" opacity="0.45"/>
        <title>DATA (Red LED)</title>
      </g>
    </g>

    <!-- Resistors & Tactile Push Button -->
    <g transform="translate(382, 178)">
      <line x1="0" y1="-26" x2="0" y2="26" stroke="#8e9498" stroke-width="2"/>
      <rect x="-5.5" y="-15" width="11" height="30" rx="4.5" fill="#e6cfa0" stroke="#b89b63" stroke-width="1"/>
      <rect x="-5.5" y="-9" width="11" height="2.8" fill="#823e18"/>
      <rect x="-5.5" y="-2" width="11" height="2.8" fill="#1b1e21"/>
      <rect x="-5.5" y="5" width="11" height="2.8" fill="#c23d33"/>
    </g>
    <g transform="translate(466, 162)">
      <line x1="-26" y1="0" x2="26" y2="0" stroke="#8e9498" stroke-width="2"/>
      <rect x="-15" y="-5.5" width="30" height="11" rx="4.5" fill="#e6cfa0" stroke="#b89b63" stroke-width="1"/>
      <rect x="-9" y="-5.5" width="2.8" height="11" fill="#823e18"/>
      <rect x="-2" y="-5.5" width="2.8" height="11" fill="#1b1e21"/>
      <rect x="5" y="-5.5" width="2.8" height="11" fill="#c23d33"/>
    </g>

    <!-- 16x2 Green LCD Display -->
    <g id="lcd">
      <rect x="448" y="54" width="192" height="98" rx="4" fill="#2c7f47" stroke="#1b542e" stroke-width="2"/>
      <circle cx="456" cy="62" r="3" fill="#e8e2ce" stroke="#caa84a" stroke-width="1"/>
      <circle cx="632" cy="62" r="3" fill="#e8e2ce" stroke="#caa84a" stroke-width="1"/>
      <circle cx="456" cy="144" r="3" fill="#e8e2ce" stroke="#caa84a" stroke-width="1"/>
      <circle cx="632" cy="144" r="3" fill="#e8e2ce" stroke="#caa84a" stroke-width="1"/>
      ${Array.from({ length: 16 }, (_, i) => `
        <circle cx="${466 + i * 10.2}" cy="60.5" r="3" fill="#caa84a" opacity="0.85"/>
        <circle cx="${466 + i * 10.2}" cy="60.5" r="1.4" fill="#4a3e1f"/>
      `).join('')}
      <rect x="458" y="70" width="172" height="66" rx="3" fill="#1e281d" stroke="#10180f" stroke-width="1.5"/>
      <rect x="466" y="78" width="156" height="50" rx="2" class="lcd-glass"/>
      <text id="lcd1" x="474" y="99" class="lcd-text">BATCH OF ${CONFIG.batch} //</text>
      <text id="lcd2" x="474" y="116" class="lcd-text">INITIALIZING MEMORIES</text>
    </g>

    <!-- On-Breadboard Short Jumper Wires connecting rails & components -->
    ${jumperWire('M356 49 C356 62, 360 74, 360 112', '#2d8a4e', '#65d18c', [356, 49], [360, 112])}
    ${jumperWire('M418 196 C418 206, 412 211, 408 211', '#d14338', '#f5847b', [418, 196], [408, 211])}
    ${jumperWire('M494 162 C502 162, 504 156, 504 148', '#e0a92b', '#fae078', [494, 162], [504, 148])}
    ${jumperWire('M524 211 C524 190, 528 176, 528 148', '#d14338', '#f5847b', [524, 211], [528, 148])}
    ${jumperWire('M544 221 C544 196, 548 180, 548 148', '#24292e', '#596169', [544, 221], [548, 148])}
    ${jumperWire('M590 221 C594 192, 600 176, 604 148', '#2d6ec4', '#74b0ff', [590, 221], [604, 148])}

    <!-- Interactive Power-On Group: Sticky Note + Tactile Push Button -->
    <g id="power-btn" role="button" tabindex="0" aria-label="Power on and initialize classroom" class="power-btn">
      <circle class="pb-halo" cx="418" cy="180" r="22"/>
      <g transform="translate(418, 180)">
        <line x1="-14" y1="-8" x2="14" y2="-8" stroke="#9aa0a4" stroke-width="2.2"/>
        <line x1="-14" y1="8" x2="14" y2="8" stroke="#9aa0a4" stroke-width="2.2"/>
        <rect x="-12" y="-12" width="24" height="24" rx="3" fill="#2c3135" stroke="#181b1e" stroke-width="1.2"/>
        <circle cx="-8.5" cy="-8.5" r="1.5" fill="#7c848b"/>
        <circle cx="8.5" cy="-8.5" r="1.5" fill="#7c848b"/>
        <circle cx="-8.5" cy="8.5" r="1.5" fill="#7c848b"/>
        <circle cx="8.5" cy="8.5" r="1.5" fill="#7c848b"/>
        <circle class="pb-ring" cx="0" cy="0" r="8.2" fill="#464d54" stroke="#646d75" stroke-width="1.5"/>
        <circle cx="-1.5" cy="-1.5" r="2.2" fill="#757e86" opacity="0.55"/>
      </g>

      <g transform="translate(284, 134) rotate(-2.5)" filter="url(#note-shadow)">
        <rect x="0" y="0" width="84" height="74" rx="2" fill="#f7ebb3" stroke="#e4d282" stroke-width="1"/>
        <path d="M72 74 L84 62 L72 62 Z" fill="#e5d27e"/>
        <text x="42" y="19" text-anchor="middle" class="pb-sticky-txt">“POWER ON!</text>
        <text x="42" y="34" text-anchor="middle" class="pb-sticky-txt">INITIALIZE</text>
        <text x="42" y="49" text-anchor="middle" class="pb-sticky-txt">CLASSROOM”</text>
        <path d="M52 57 Q68 62 79 53" fill="none" stroke="#3c3422" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M73 51 L80 52.5 L76 59" fill="none" stroke="#3c3422" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </g>

    <!-- Right-side mini jumpers/headers -->
    <rect x="698" y="100" width="10" height="24" rx="2" fill="#1a1e21"/>
    <rect x="698" y="158" width="10" height="24" rx="2" fill="#1a1e21"/>
  </g>

  <!-- Realistic Curved Arduino-to-Breadboard Jumper Wires (rendered on top with DuPont plugs) -->
  <g id="main-wires">
    <!-- Black GND wire from Arduino top GND pin to Breadboard top (-) rail -->
    ${jumperWire('M99.7 45 C100 6, 260 2, 304 37', '#23272c', '#5e666e', [99.7, 45], [304, 37])}
    <!-- Red signal wire from Arduino D11 pin to Breadboard buzzer/LED column -->
    ${jumperWire('M123.7 45 C124 12, 268 10, 320 60', '#cc3e33', '#f58278', [123.7, 45], [320, 60])}
    <!-- Orange wire from Arduino D7 pin to Breadboard LED3 / LCD data row -->
    ${jumperWire('M165.7 45 C168 18, 345 14, 424 58', '#e07a28', '#ffba7a', [165.7, 45], [424, 58])}

    <!-- Red +5V wire from Arduino bottom 5V pin to Breadboard bottom (+) rail -->
    ${jumperWire('M133.7 215 C134 256, 255 262, 302 211', '#cc3e33', '#f58278', [133.7, 215], [302, 211])}
    <!-- Black GND wire from Arduino bottom GND pin to Breadboard bottom (-) rail -->
    ${jumperWire('M149.7 215 C150 268, 280 272, 346 221', '#23272c', '#5e666e', [149.7, 215], [346, 221])}
    <!-- Bottom-right black GND jumper near Explore note -->
    ${jumperWire('M642 221 C642 254, 672 256, 682 234', '#23272c', '#5e666e', [642, 221], [682, 234])}
  </g>
</svg>`;

let bootTimers = [];

export function renderBoot(root, { onEnter }) {
  root.innerHTML = `
  <div class="boot-bg" aria-hidden="true"></div>
  <section class="boot-inner">
    <p class="boot-sub0">A JOURNEY WE’LL ALWAYS CARRY</p>
    <h1 class="boot-title">BATCH ${CONFIG.batch} // ${CONFIG.hubName}</h1>
    <p class="boot-sub">Initializing memories... Welcome back, engineering family. Step into the halls where it all began.</p>

    <div class="boot-stage">
      <div class="hardware-card">
        <span class="screw tl" aria-hidden="true"></span>
        <span class="screw tr" aria-hidden="true"></span>
        <span class="screw bl" aria-hidden="true"></span>
        <span class="screw br" aria-hidden="true"></span>
        ${hardware}
        <button type="button" id="explore-note" class="explore-note" aria-label="Power on and explore memory hub">Let’s Explore...</button>
      </div>
    </div>
  </section>
  <footer class="boot-foot">
    <span>ACEM Batch ${CONFIG.batch} · BCT · BEI · BCE · BEL · Kathmandu, Nepal</span>
  </footer>`;

  const start = () => runSequence(onEnter);
  $('#power-btn', root)?.addEventListener('click', start);
  $('#power-btn', root)?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      start();
    }
  });
  $('#explore-note', root)?.addEventListener('click', start);
}

let booting = false;
const lcd = (a, b) => {
  const l1 = $('#lcd1');
  const l2 = $('#lcd2');
  if (l1) l1.textContent = a;
  if (l2) l2.textContent = b;
};

function clearBootTimers() {
  for (const id of bootTimers) clearTimeout(id);
  bootTimers = [];
}

function runSequence(onEnter) {
  if (booting) return;
  booting = true;
  clearBootTimers();
  const root = $('#boot-view');
  root?.classList.add('powered');
  playTone(440, 0.09, 'triangle');
  $('#led1')?.classList.add('on');
  $('#board-led')?.setAttribute('fill', '#37e29a');
  $('#l-led')?.setAttribute('fill', '#f5c042');
  lcd(`BATCH OF ${CONFIG.batch} //`, 'POWER OK  +5V');

  bootTimers.push(
    setTimeout(() => {
      playTone(587, 0.09, 'triangle');
      $('#led2')?.classList.add('on');
      $('#tx-led')?.setAttribute('fill', '#f5b042');
      lcd('INITIALIZING', 'MEMORIES... 65%');
    }, 450),
    setTimeout(() => {
      playTone(880, 0.16);
      $('#led3')?.classList.add('on');
      $('#tx-led')?.setAttribute('fill', '#8c7538');
      $('#rx-led')?.setAttribute('fill', '#f5b042');
      lcd('CLASSROOM ONLINE', 'LOADING NODES...');
    }, 950),
    setTimeout(() => {
      booting = false;
      onEnter();
    }, 1500)
  );
}

/** Put the hardware back to its powered-off look (used by "Replay boot"). */
export function resetBoot() {
  clearBootTimers();
  booting = false;
  const root = $('#boot-view');
  root?.classList.remove('powered');
  $$('.led', root || document).forEach((l) => l.classList.remove('on'));
  $('#board-led', root || document)?.setAttribute('fill', '#4f6b56');
  $('#l-led', root || document)?.setAttribute('fill', '#8c7538');
  $('#tx-led', root || document)?.setAttribute('fill', '#8c7538');
  $('#rx-led', root || document)?.setAttribute('fill', '#8c7538');
  lcd(`BATCH OF ${CONFIG.batch} //`, 'INITIALIZING MEMORIES');
}
