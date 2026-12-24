/** Characters drawn for this demo, so it shows no picture that belongs to somebody else. */
import { type Dice, dice } from "./dice.ts"

const svg = (body: string, background: string) =>
  `data:image/svg+xml,${
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720"><rect width="720" height="720" fill="${background}"/>${body}</svg>`
    )
  }`

const line = `stroke="#1b1720" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"`

const eyes = (die: Dice, x: number, y: number, apart: number) =>
  die.pick([
    // Wide open
    `<g ${line}><circle cx="${x - apart}" cy="${y}" r="46" fill="#fff"/><circle cx="${
      x + apart
    }" cy="${y}" r="46" fill="#fff"/></g><circle cx="${x - apart + 10}" cy="${
      y + 4
    }" r="19" fill="#1b1720"/><circle cx="${x + apart + 10}" cy="${y + 4}" r="19" fill="#1b1720"/>`,
    // Bored
    `<g ${line}><circle cx="${x - apart}" cy="${y}" r="44" fill="#fff"/><circle cx="${
      x + apart
    }" cy="${y}" r="44" fill="#fff"/><path fill="none" d="M${x - apart - 46} ${y - 8}h92M${x + apart - 46} ${
      y - 8
    }h92"/></g><circle cx="${x - apart}" cy="${y + 14}" r="15" fill="#1b1720"/><circle cx="${x + apart}" cy="${
      y + 14
    }" r="15" fill="#1b1720"/>`,
    // Glasses
    `<g ${line}><rect x="${x - apart - 62}" y="${y - 42}" width="118" height="82" rx="26" fill="#2b2a33"/><rect x="${
      x + apart - 56
    }" y="${y - 42}" width="118" height="82" rx="26" fill="#2b2a33"/></g><path d="M${x - apart - 34} ${y - 14}l28-12M${
      x + apart - 28
    } ${y - 14}l28-12" stroke="#fff" stroke-width="12" stroke-linecap="round"/>`
  ])

const mouths = (die: Dice, x: number, y: number) =>
  die.pick([
    `<path d="M${x - 46} ${y}q46 40 92 0" fill="none" ${line}/>`,
    `<path d="M${x - 52} ${y - 6}h104q-6 62-52 62t-52-62z" fill="#a3243b" ${line}/>`,
    `<path d="M${x - 40} ${y + 8}h80" fill="none" ${line}/>`
  ])

/** A bear, a cat or a rabbit in a hoodie. */
export const drawAnimal = (id: number): string => {
  const die = dice(id * 7 + 1)
  const fur = die.pick(["#e2a65f", "#8d6a55", "#f2ede4", "#7d8aa5", "#d9695f", "#b7a0e0"])
  const shirt = die.pick(["#ff5a4e", "#2f6df6", "#1fae7a", "#ffc331", "#23222b", "#ff7ab8"])
  const ears = die.pick([
    `<circle cx="218" cy="196" r="66" fill="${fur}"/><circle cx="502" cy="196" r="66" fill="${fur}"/>`,
    `<path d="M196 268 190 100l126 82zM524 268l6-168-126 82z" fill="${fur}"/>`,
    `<path d="M236 236q-70-200 14-214 78 0 70 180zM484 236q70-200-14-214-78 0-70 180z" fill="${fur}"/>`
  ])
  const hat = die.pick([
    "",
    `<path d="M216 190q144-130 288 0l10 44H206z" fill="${shirt}" ${line}/>`,
    `<path d="M270 150 262 44l54 48 44-66 44 66 54-48-8 106z" fill="#ffd23f" ${line}/>`
  ])

  return svg(
    `<g ${line}><path d="M92 740q8-220 268-220t268 220z" fill="${shirt}"/>${ears}<ellipse cx="360" cy="344" rx="196" ry="184" fill="${fur}"/></g><ellipse cx="360" cy="424" rx="92" ry="66" fill="#fff" opacity=".55"/><ellipse cx="360" cy="392" rx="26" ry="18" fill="#1b1720"/>${
      eyes(die, 360, 312, 82)
    }${mouths(die, 360, 442)}${hat}`,
    die.pick(["#9ad7e8", "#ffd9a0", "#c9e8a4", "#f6b7c8", "#b9b4f2", "#f1e9d6"])
  )
}

/** A round robot. */
export const drawRobot = (id: number): string => {
  const die = dice(id * 13 + 5)
  const shell = die.pick(["#f3f1ec", "#ffb629", "#3d6bff", "#ff6b57", "#31c48d", "#30303a"])
  const glow = die.pick(["#61f4ff", "#c6ff4d", "#ff7bf0", "#ffd84d"])

  return svg(
    `<g ${line}><path d="M150 740V610q0-70 70-70h280q70 0 70 70v130z" fill="${shell}"/><path d="M300 548h120v-60H300z" fill="#8a8894"/><path fill="none" d="M360 170V92"/><circle cx="360" cy="80" r="28" fill="${glow}"/><rect x="148" y="166" width="424" height="330" rx="${
      die.pick([46, 110, 160])
    }" fill="${shell}"/><rect x="200" y="232" width="320" height="180" rx="58" fill="#17161c"/><path d="M148 290h-46v90h46M572 290h46v90h-46" fill="${glow}"/><circle cx="360" cy="642" r="34" fill="${glow}"/></g><g fill="${glow}">${
      die.pick([
        `<circle cx="292" cy="322" r="30"/><circle cx="428" cy="322" r="30"/>`,
        `<rect x="258" y="300" width="70" height="34" rx="17"/><rect x="392" y="300" width="70" height="34" rx="17"/>`,
        `<path d="M256 340q34-62 70 0h-20q-16-28-30 0zM394 340q34-62 70 0h-20q-16-28-30 0z"/>`
      ])
    }</g>`,
    die.pick(["#22264d", "#ffcf5c", "#7fd8c4", "#ff9a8b", "#d7d2ff"])
  )
}

/** A face of 24 by 24 pixels. */
export const drawPixelPerson = (id: number): string => {
  const die = dice(id * 31 + 3)
  const skin = die.pick(["#e8b48a", "#a86d46", "#6f4530", "#9ee6c7", "#c3c7f5"])
  const hair = die.pick(["#2a1c17", "#ff4f79", "#ffd23f", "#4d6bff", "#e9e4da"])
  const px = (x: number, y: number, w: number, h: number, colour: string) =>
    `<rect x="${x * 30}" y="${y * 30}" width="${w * 30}" height="${h * 30}" fill="${colour}"/>`
  const style = die.pick([
    [px(6, 3, 12, 4, hair), px(5, 5, 2, 9, hair), px(17, 5, 2, 6, hair)],
    [px(11, 0, 3, 7, hair), px(10, 3, 5, 3, hair)],
    [px(5, 4, 14, 3, hair), px(4, 6, 16, 1, "#1b1720"), px(7, 2, 10, 2, hair)]
  ])

  return svg(
    [
      px(6, 5, 12, 15, "#1b1720"),
      px(7, 6, 10, 13, skin),
      px(9, 19, 6, 5, skin),
      px(8, 19, 1, 5, "#1b1720"),
      px(15, 19, 1, 5, "#1b1720"),
      ...style,
      px(8, 10, 3, 2, die.pick(["#1b1720", "#ffffff", "#ff3b3b"])),
      px(14, 10, 3, 2, "#1b1720"),
      px(12, 12, 1, 3, "#1b1720"),
      px(10, 16, 5, 1, die.pick(["#1b1720", "#c1373f"]))
    ].join(""),
    die.pick(["#6d9bc3", "#8fbf7f", "#c98bb0", "#d8c27a"])
  )
}

/** Shapes and nobody: a picture that nobody can be lifted out of. */
export const drawAbstract = (id: number): string => {
  const die = dice(id * 17 + 9)
  const colours = die.pick([
    ["#0b3954", "#ff6663", "#e0ff4f", "#bfd7ea"],
    ["#f7b801", "#7678ed", "#f35b04", "#3d348b"],
    ["#0f4c3a", "#f4d35e", "#ee964b", "#faf0ca"]
  ])
  const shapes = Array.from({ length: 16 }, (_, i) => {
    const [x, y, r] = [die.next() * 720, die.next() * 720, 40 + die.next() * 150]

    return i % 2 === 0
      ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${colours[1 + (i % 3)]}" opacity=".9"/>`
      : `<rect x="${x}" y="${y}" width="${r * 1.6}" height="${r}" transform="rotate(${
        die.next() * 90
      } ${x} ${y})" fill="${colours[1 + (i % 3)]}" opacity=".9"/>`
  })

  return svg(shapes.join(""), colours[0] ?? "#0b3954")
}
