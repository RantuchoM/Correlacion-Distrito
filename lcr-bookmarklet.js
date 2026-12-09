/**
 * Extrae tablas de informes personalizados de LCR
 * (create-a-report / custom-reports-details).
 */
(function extractLcrCustomReport() {
  const LABEL_PREFIXES = [
    // i18n keys (layout viejo)
    "record.preferred.name",
    "custom-reports.unit",
    "record.callings",
    "custom-reports.is.convert",
    "record.home.teachers",
    "record.visiting.teachers",
    "custom-reports.temple.recommend.expiration.date",
    "custom-reports.confirmation.date",
    "record.confirmation.date",
    // etiquetas en español (layout actual)
    "Nombre de preferencia",
    "Unidad",
    "Edad",
    "Sexo",
    "Oficio en el sacerdocio",
    "Llamamientos",
    "Es converso",
    "Hermanos ministrantes",
    "Hermanas ministrantes",
    "Fecha de vencimiento de la recomendación para el templo",
    "Fecha de la confirmación",
    "Fecha bautismo",
    "Fecha de bautismo",
  ].sort((a, b) => b.length - a.length);

  function cleanText(raw) {
    let t = String(raw || "")
      .replace(/\s+/g, " ")
      .trim();
    for (const p of LABEL_PREFIXES) {
      if (t === p) return "";
      if (t.startsWith(p)) t = t.slice(p.length).trim();
    }
    return t;
  }

  function cleanCell(td) {
    const el = td.querySelector("button, a");
    return cleanText((el && el.textContent) || td.textContent || "");
  }

  function headerKey(text) {
    const t = cleanText(text).toLowerCase();
    if (/nombre|preferred\.name/.test(t)) return "name";
    if (/^unidad$|custom-reports\.unit/.test(t)) return "unit";
    if (/^edad$/.test(t)) return "age";
    if (/^sexo$/.test(t)) return "sex";
    if (/sacerdocio|priesthood/.test(t)) return "priesthood";
    if (/llamamiento/.test(t)) return "callings";
    if (/converso|is\.convert/.test(t)) return "isConvert";
    if (/hermanos ministrantes|home\.teachers/.test(t)) return "homeTeachers";
    if (/hermanas ministrantes|visiting\.teachers/.test(t)) return "visitingTeachers";
    if (/templo|temple\.recommend/.test(t)) return "templeDate";
    if (/confirmaci[oó]n|bautismo|confirmation\.date/.test(t)) return "confirmationDate";
    return "";
  }

  function rowsFromTable(table, fallbackUnit) {
    const headCells = [...table.querySelectorAll("thead th, thead td")];
    const keys = headCells.map((th) => headerKey(th.textContent || ""));
    const hasHeaders = keys.some(Boolean);

    return [...table.querySelectorAll("tbody tr")]
      .map((tr) => {
        const cells = [...tr.children].map(cleanCell);
        const row = {
          name: "",
          unit: fallbackUnit || "",
          age: "",
          sex: "",
          priesthood: "",
          callings: "",
          isConvert: "",
          homeTeachers: "",
          visitingTeachers: "",
          templeDate: "",
          confirmationDate: "",
        };

        if (hasHeaders) {
          cells.forEach((val, i) => {
            const key = keys[i];
            if (key) row[key] = val;
          });
        } else {
          row.name = cells[0] || "";
          row.unit = cells[1] || fallbackUnit || "";
          row.age = cells[2] || "";
          row.sex = cells[3] || "";
          row.priesthood = cells[4] || "";
          row.callings = cells[5] || "";
          row.isConvert = cells[6] || "";
          row.homeTeachers = cells[7] || "";
          row.visitingTeachers = cells[8] || "";
          row.templeDate = cells[9] || "";
          row.confirmationDate = cells[10] || "";
        }

        if (row.unit && !/^Rama\s+/i.test(row.unit) && fallbackUnit) {
          // a veces queda "Unidad" vacío o basura; preferir título de sección
          if (!row.unit || row.unit === "Unidad") row.unit = fallbackUnit;
        }
        return row;
      })
      .filter((r) => r.name);
  }

  const unitInfo = (
    document.querySelector(".mltp-unit-info-right") || {}
  ).textContent;
  const blocks = [
    ...document.querySelectorAll(".details__grouped-sections-grid > div"),
  ];

  let units = blocks
    .map((block) => {
      const name =
        (block.querySelector(".details__section-title") || {}).textContent?.trim() ||
        "Unidad";
      const table = block.querySelector("table");
      const members = table ? rowsFromTable(table, name) : [];
      return { name, members };
    })
    .filter((u) => u.members.length);

  // Fallback: tablas sueltas si el layout cambió
  if (!units.length) {
    const tables = [...document.querySelectorAll("table")];
    units = tables
      .map((table, i) => {
        const titleEl = table
          .closest("div")
          ?.parentElement?.querySelector(".details__section-title");
        const name = titleEl?.textContent?.trim() || `Unidad ${i + 1}`;
        return { name, members: rowsFromTable(table, name) };
      })
      .filter((u) => u.members.length);
  }

  const payload = {
    source: "lcr",
    scrapedAt: new Date().toISOString(),
    url: location.href,
    unitInfo: (unitInfo || "").replace(/\s+/g, " ").trim(),
    units,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "lcr-export.json";
  document.body.appendChild(a);
  a.click();
  a.remove();

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(json).catch(() => {});
  }

  const total = units.reduce((n, u) => n + u.members.length, 0);
  const withConf = units.reduce(
    (n, u) =>
      n + u.members.filter((m) => String(m.confirmationDate || "").trim()).length,
    0
  );
  const appUrl = "https://rantuchom.github.io/Correlacion-Distrito/#from-lcr";
  const go = confirm(
    `LCR: ${units.length} unidades, ${total} filas` +
      (withConf ? ` (${withConf} con fecha de confirmación)` : " (sin fecha de confirmación)") +
      `.\n\nSe descargó lcr-export.json` +
      (navigator.clipboard ? " y se copió al portapapeles." : ".") +
      (withConf
        ? ""
        : "\n\nTip: agregá la columna «Fecha de la confirmación» al informe de LCR.") +
      `\n\n¿Abrir la app de Correlación?`
  );
  if (go) window.open(appUrl, "_blank");
  return payload;
})();
