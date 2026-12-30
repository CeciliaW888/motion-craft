import { makeObject, makeScene, validate } from "./scene.mjs";

const key = (
  time,
  dx = 0,
  dy = 0,
  scale = 1,
  angle = 0,
  opacity = 1,
  ease = "smooth",
) => ({ time, dx, dy, scale, angle, opacity, ease });
const white = "#F8F5EF",
  ink = "#142B38",
  mint = "#87EDCC",
  orange = "#FF683C";
const layer = (id, type, x, y, w, h, fill, extra = {}) =>
  makeObject(id, type, {
    x,
    y,
    w,
    h,
    fill,
    color: ink,
    text: "",
    at: 0,
    motion: "none",
    radius: 0,
    ...extra,
  });
const label = (id, text, x, y, w, h, fontSize, color = white, extra = {}) =>
  layer(id, "text", x, y, w, h, white, {
    text,
    fontSize,
    color,
    weight: 700,
    ...extra,
  });
const fly = (start, dx, dy) => [
  key(0, dx, dy, 1, 0, 0),
  key(start, dx, dy, 1, 0, 0),
  key(start + 0.65, 0, 0, 1, 0, 1, "ease-out"),
];
export function example(kind, id) {
  const s = makeScene("s1");
  s.duration = 5;
  s.objects = [];
  s.background = ink;
  const p = {
    version: 2,
    id,
    revision: 0,
    ratio: "16:9",
    style: "freeform-canvas",
    title: "",
    director: "",
    scenes: [s],
  };
  const put = (...objects) => s.objects.push(...objects);
  if (kind === "vector") {
    p.title = "Northline · Trail map";
    s.title = "Follow the ridge";
    s.background = "#0E2C34";
    p.director =
      "Reveal a contour map at dusk. Let a single trail guide the eye from the first marker to the summit.";
    const route = [
      [140, 820, 140, 820, 225, 815],
      [355, 490, 250, 500, 455, 475],
      [555, 620, 495, 685, 645, 525],
      [695, 225, 570, 300, 819, 150],
      [920, 315, 853, 405, 920, 315],
    ];
    const ink = (id, points, color, strokeWidth, opts = {}) =>
      layer(id, "path", 0, 0, 1600, 900, "#0E2C34", {
        text: id,
        color,
        filled: false,
        strokeWidth,
        contours: [{ closed: false, points }],
        ...opts,
      });
    const trace = (time, reveal) => ({
      ...key(time),
      ease: "bezier",
      curve: [0.36, 0.08, 0.24, 1],
      reveal,
    });
    for (let n = -6; n <= 9; n++) {
      const points = route.map((q, i) =>
        q.map((v, j) => (j % 2 ? v + n * (30 + 6 * Math.cos(i)) : v + 12 * n)),
      );
      put(
        ink(
          "contour-" + (n + 7),
          points,
          n % 3 ? "#1B4449" : "#2A5659",
          n % 3 ? 2 : 3,
        ),
      );
    }
    put(
      layer("header-bg", "shape", 0, 0, 745, 320, s.background),
      label(
        "edition",
        "FIELD GUIDE    /    04",
        94,
        75,
        590,
        50,
        27,
        "#B4E0CC",
      ),
      label("name", "Northline", 86, 130, 626, 154, 126, "#F6F0E3", {
        keys: fly(0.12, 0, 50),
      }),
      ink("hiking-trail", route, "#FFB56F", 11, {
        keys: [trace(0, 0), trace(0.45, 0), trace(3.4, 1)],
      }),
      layer("origin", "circle", 204, 718, 40, 40, "#FFB56F", { color: white }),
      layer("summit", "circle", 1443, 254.5, 58, 58, "#FFB56F", {
        color: white,
        keys: [
          key(0, 0, 0, 0.001, 0, 0),
          key(3, 0, 0, 0.001, 0, 0),
          { ...key(3.7), ease: "bezier", curve: [0.35, 1.65, 0.6, 1] },
        ],
      }),
      label(
        "distance",
        "8.6 KM     /     RIDGE TRAIL",
        903,
        754,
        600,
        64,
        35,
        "#F6F0E3",
        { align: "right", keys: fly(2.6, 0, 45) },
      ),
    );
  } else if (kind === "product") {
    p.title = "Pocket · Product reveal";
    p.ratio = "9:16";
    s.title = "A travel companion";
    put(
      label("tag", "P O C K E T     /     01", 90, 80, 720, 60, 30, mint),
      label(
        "headline",
        "The city,\nin your hand.",
        90,
        190,
        735,
        260,
        104,
        white,
        { keys: fly(0.1, 0, 80) },
      ),
      layer("phone", "group", 118, 558, 664, 850, ink, {
        text: "Device",
        keys: [
          key(0, 0, 920, 0.88, 10),
          key(1.35, 0, 0, 1, 0, 1, "ease-out"),
          key(4.8, 0, -26, 1.05, -3),
        ],
      }),
      layer("frame", "shape", 0, 0, 664, 850, "#384E60", {
        parent: "phone",
        radius: 70,
      }),
      layer("screen", "shape", 16, 16, 632, 818, white, {
        parent: "phone",
        radius: 57,
      }),
      label("destination", "Lisbon", 73, 77, 520, 120, 88, ink, {
        parent: "phone",
      }),
      label("meta", "YOUR WEEKEND    /    3 STOPS", 75, 201, 520, 56, 24, ink, {
        parent: "phone",
      }),
    );
    ["Alfama", "Bairro Alto", "Belém"].forEach((name, i) => {
      const options = { parent: "phone", keys: fly(1.3 + i * 0.4, 100, 0) };
      put(
        layer(
          "row" + i,
          "shape",
          66,
          315 + i * 141,
          532,
          116,
          [mint, "#FBD886", "#F8B99F"][i],
          { ...options, radius: 22 },
        ),
        label(
          "place" + i,
          "0" + (i + 1) + "     " + name,
          105,
          315 + i * 141,
          470,
          116,
          44,
          ink,
          options,
        ),
      );
    });
  } else if (kind === "type") {
    p.title = "Tempo · Kinetic type";
    s.title = "Change the tempo";
    s.background = "#221F30";
    put(
      label(
        "tag",
        "M O T I O N    S T U D I E S     /     02",
        90,
        65,
        1400,
        75,
        30,
        mint,
      ),
      label("line1", "MAKE", 85, 185, 1440, 206, 180, white, {
        weight: 900,
        keys: fly(0.1, -950, 0),
      }),
      label("line2", "IT   MOVE.", 85, 396, 1440, 213, 180, "#FF8967", {
        weight: 900,
        keys: fly(0.45, 1100, 0),
      }),
      layer("rule", "shape", 99, 680, 1390, 12, mint, {
        keys: [key(0, -680, 0, 0.001), key(1, -680, 0, 0.001), key(1.8)],
      }),
      label("footer", "FROM STILLNESS TO SPEED", 99, 730, 1390, 74, 37, white, {
        keys: fly(1.5, 0, 85),
      }),
      layer("orb", "circle", 1150, 156, 185, 185, mint, {
        color: mint,
        keys: [
          key(0, 550, -200, 0.35),
          key(0.65, 550, -200, 0.35),
          key(1.65, 0, 0),
          key(2.4, 115, -75, 0.72),
          key(3.15, 30, 0),
          key(4.6, -190, -15, 0.85),
        ],
      }),
    );
  } else if (kind === "data") {
    p.title = "Light hours · Animated data";
    p.ratio = "1:1";
    s.title = "A brighter week";
    s.background = "#F6F1E6";
    put(
      label("tag", "SAMPLE DATA    /    WEEK 04", 85, 62, 1050, 70, 32, ink),
      label("title", "Hours of sun", 80, 149, 1050, 148, 115, ink),
      layer("plot", "group", 0, 0, 1200, 981, white, {
        clip: true,
        text: "Bar chart",
      }),
      layer("base", "shape", 80, 981, 1040, 10, ink),
      label(
        "caption",
        "A five-day forecast  ·  illustrative values",
        85,
        1080,
        1020,
        65,
        36,
        ink,
      ),
    );
    [3, 5, 4, 7, 9].forEach((v, i) => {
      const x = 108 + i * 207,
        h = v * 58,
        start = 0.4 + i * 0.32;
      put(
        layer(
          "bar" + i,
          "shape",
          x,
          981 - h,
          144,
          h,
          i === 4 ? orange : "#26645C",
          { parent: "plot", radius: 15, keys: fly(start, 0, h) },
        ),
        label("value" + i, v + "h", x, 878 - h, 144, 98, 62, ink, {
          align: "center",
          keys: fly(start + 0.35, 0, 32),
        }),
        label(
          "day" + i,
          ["MON", "TUE", "WED", "THU", "FRI"][i],
          x,
          995,
          144,
          60,
          30,
          ink,
          { align: "center" },
        ),
      );
    });
  } else throw Error("Unknown example");
  return validate(p);
}
