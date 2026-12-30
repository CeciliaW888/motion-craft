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
  if (kind === "product") {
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
