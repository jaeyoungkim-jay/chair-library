// Chair Library 데이터 변환 규칙 — 브라우저(chair-library.html)와 node(build-data.mjs)가 같은 파일을 쓴다.
// 원본 JSON(product_data_v2.json · image_manifest.json · brand_history.json)을 화면이 쓰는 형태로 바꾼다.
// 예전에는 build_chair_library.py 가 이 결과를 HTML 안에 통째로 박아 넣었다(const DATA = [...] 2MB+).
(function (root) {
  // 이미지 주소의 앞부분. 앱 서버(server.mjs)가 사내 Storage 에서 사진을 꺼내 전달한다.
  const IMAGE_BASE = "img/chair/";
  // 예전 사진 주소(개인 GitHub) — build-data.mjs 가 옛 HTML 과 비교 검증할 때만 쓴다.
  const LEGACY_IMAGE_BASE = "https://raw.githubusercontent.com/jaeyoungkim-jay/chair-market-watch-images/main/";

  function yearBucketInfo(year) {
    if (!year) return null;
    // build_chair_library.py 의 int(str(year).lstrip("~").strip()[:4]) 와 같게 — 숫자가 아니면 null
    const head = String(year).replace(/^~+/, "").trim().slice(0, 4);
    if (!/^\s*[+-]?\d+\s*$/.test(head)) return null;
    const y = parseInt(head, 10);
    if (y >= 2010) return { key: String(y), label: String(y), sort: y };
    if (y >= 2000) {
      const start = Math.floor(y / 5) * 5;
      return { key: `${start}-${start + 4}`, label: `${start}–${start + 4}`, sort: start };
    }
    const start = Math.floor(y / 10) * 10;
    return { key: `${start}s`, label: `${start}s`, sort: start };
  }

  function slugify(text) {
    const s = text.trim().toLowerCase().replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return s || "x";
  }


  // 소재 목록(표시 순서). 화면 필터와 서버의 입력 검증이 같이 쓴다.
  const MATERIALS = ["Fabric", "Mesh", "Leather", "Wood", "Plastic", "Metal"];
  // 다리 형태(표시 순서). 화면 필터·상세 선택지·서버 입력 검증이 같이 쓴다.
  const BASES = ["Swivel (Casters)", "Swivel (Glides)", "4-leg", "Sled", "Cantilever", "Pedestal", "Floor", "Stool"];

  // 가격 비교용 대략 환율(원/1단위). 값은 참고용이라 정밀하지 않다 — 바뀌면 여기만 고치면 된다.
  const KRW_RATES = { "USD": 1380, "EUR": 1500, "GBP": 1800, "JPY": 9.3, "CNY": 190, "MYR": 310, "SEK": 130, "CZK": 60,
    "TRY": 38, "THB": 40, "AUD": 900, "CHF": 1600, "CAD": 1000, "HKD": 177, "SGD": 1050, "KRW": 1 };
  const CUR_SYMBOLS = [["CA$", "CAD"], ["A$", "AUD"], ["AU$", "AUD"], ["HK$", "HKD"], ["S$", "SGD"], ["CN¥", "CNY"], ["RM", "MYR"], ["SEK", "SEK"], ["CZK", "CZK"], ["CHF", "CHF"],
    ["₺", "TRY"], ["฿", "THB"], ["£", "GBP"], ["€", "EUR"], ["₩", "KRW"], ["$", "USD"]];
  // "€395~", "1,351,000~1,376,000원", "¥91,300~" 같은 문자열에서 시작 가격을 원화로 대략 환산한다.
  function priceKrw(price, country) {
    if (!price) return null;
    const s = String(price).trim();
    const m = s.match(/[\d][\d.,]*/);
    if (!m) return null;
    const amount = parseFloat(m[0].replace(/,/g, ""));
    if (!isFinite(amount) || amount <= 0) return null;
    let cur = null;
    if (/원/.test(s)) cur = "KRW";
    else if (s.startsWith("¥")) cur = country === "China" ? "CNY" : "JPY";
    else { for (const [sym, code] of CUR_SYMBOLS) if (s.startsWith(sym)) { cur = code; break; } }
    if (!cur || !KRW_RATES[cur]) return null;
    return Math.round(amount * KRW_RATES[cur] / 1000) * 1000;
  }
  const PRICE_BUCKETS = [
    { key: "p1", label: "~50만원", max: 500000 },
    { key: "p2", label: "50~100만원", max: 1000000 },
    { key: "p3", label: "100~200만원", max: 2000000 },
    { key: "p4", label: "200~400만원", max: 4000000 },
    { key: "p5", label: "400만원~", max: Infinity },
  ];
  function priceBucket(krw) {
    if (krw == null) return "none";
    return PRICE_BUCKETS.find((b) => krw < b.max).key;
  }

  function buildLibrary(products, manifest, history, imageBase) {
    const base = imageBase || IMAGE_BASE;
    // 브랜드 로고(logos/)와 나중에 바꾼 사진(img-extra/)은 저장소에 함께 두므로 사진 주소 앞부분을 붙이지 않는다.
    const img = (id) => {
      const f = manifest[id];
      if (!f) return "";
      return f.startsWith("logos/") || f.startsWith("img-extra/") ? f : base + f;
    };

    const pidSeen = {};
    const DATA = [];
    for (const b of products.brands) {
      for (const p of b.products) {
        const images = (p.images || []).map(img).filter(Boolean);
        const yb = yearBucketInfo(p.year);
        const pidBase = b.id + "__" + (p.image_id || slugify(p.name));
        const n = pidSeen[pidBase] || 0;
        pidSeen[pidBase] = n + 1;
        DATA.push({
          pid: n === 0 ? pidBase : `${pidBase}-${n}`,
          brand_id: b.id,
          brand: b.name,
          continent: b.continent,
          homepage: b.homepage,
          news_url: b.news_url,
          logo: img(b.logo_id),
          name: p.name,
          desc: p.desc,
          price: p.price,
          price_krw: priceKrw(p.price, b.country),
          price_bucket: priceBucket(priceKrw(p.price, b.country)),
          year: p.year ?? null,
          year_bucket: yb ? yb.key : "unknown",
          category: p.category ?? null,
          base: p.base ?? null,
          type: p.type ?? null,
          material: p.material ?? null,
          designer: p.designer ?? null,
          url: p.url,
          images,
          img_ratio: p.img_ratio || null,
          added: p.added || null,   // 라이브러리에 처음 들어온 날 — '새 제품' 점에 쓴다
        });
      }
    }

    const BRANDS = products.brands.map((b) => [b.id, b.name, b.continent, b.country || ""]);
    const CATEGORIES = [...new Set(DATA.map((p) => p.category).filter(Boolean))].sort();
    // Type 표시 순서: 정해 둔 순서를 먼저, 그 밖의 값은 뒤에 가나다순.
    const TYPE_ORDER = ["Fabric", "Leather", "Mesh", "Full Mesh", "Plastic", "Metal", "Wood"];
    const typeSet = new Set(DATA.map((p) => p.type).filter(Boolean));
    const TYPES = TYPE_ORDER.filter((t) => typeSet.has(t)).concat([...typeSet].filter((t) => !TYPE_ORDER.includes(t)).sort());

    const bucketMap = new Map();
    for (const p of DATA) {
      const yb = yearBucketInfo(p.year);
      const key = yb ? yb.key : "unknown";
      if (!bucketMap.has(key)) bucketMap.set(key, { key, label: yb ? yb.label : "Unknown", sort: yb ? yb.sort : -999999 });
    }
    const sorted = [...bucketMap.values()].sort((a, b) => b.sort - a.sort);
    const YEAR_BUCKETS = sorted.filter((x) => x.key !== "unknown").concat(sorted.filter((x) => x.key === "unknown"));

    const logos = {};
    for (const b of products.brands) logos[b.id] = img(b.logo_id);

    const BRAND_HISTORY = {};
    for (const [bid, info] of Object.entries(history || {})) {
      const copy = Object.assign({}, info);
      if (copy.html) copy.html = copy.html.replace(/\{\{IMG:([a-zA-Z0-9_\-]+)\}\}/g, (_, id) => img(id));
      copy.logo = logos[bid] || "";
      BRAND_HISTORY[bid] = copy;
    }

    const BRAND_MISC = {};
    for (const b of products.brands) BRAND_MISC[b.id] = { logo: logos[b.id] || "", homepage: b.homepage || "", name: b.name };

    return { DATA, BRANDS, CATEGORIES, TYPES, YEAR_BUCKETS, PRICE_BUCKETS, BRAND_HISTORY, BRAND_MISC };
  }

  const api = { IMAGE_BASE, LEGACY_IMAGE_BASE, MATERIALS, BASES, KRW_RATES, yearBucketInfo, slugify, priceKrw, buildLibrary };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ChairData = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
