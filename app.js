/* FinanEstu - app.js
   Clave storage: 'finanEstu_gastos'
*/
const STORAGE_KEY = "finanEstu_gastos";

/* Utilidades */
const readStorage = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
const writeStorage = (arr) => localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
const currency = (v) => `S/ ${Number(v || 0).toFixed(2)}`;

/* Guardar gasto desde registro.html */
document.addEventListener("DOMContentLoaded", () => {

  /* FORM: registrar gasto */
  const form = document.getElementById("formGasto");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const monto = parseFloat(document.getElementById("monto").value || 0);
      const categoria = document.getElementById("categoria").value;
      const fecha = document.getElementById("fecha").value;
      const descripcion = document.getElementById("descripcion").value || "";

      if (!fecha || monto <= 0) {
        alert("Ingresa fecha válida y monto mayor a 0");
        return;
      }

      const gasto = { id: Date.now(), monto: Number(monto.toFixed(2)), categoria, fecha, descripcion };
      const gastos = readStorage();
      gastos.push(gasto);
      writeStorage(gastos);

      alert("Gasto guardado");
      form.reset();
      // opcional: redirigir al dashboard
      window.location.href = "dashboard.html";
    });
  }

  /* Historial: render tabla */
  const tabla = document.querySelector("#tablaGastos tbody");
  if (tabla) renderTabla();

  /* Dashboard */
  if (document.getElementById("totalGasto")) renderDashboard();

  /* Botones globales (dashboard) */
  const btnExport = document.getElementById("btnExport");
  if (btnExport) btnExport.addEventListener("click", exportCSV);

  const btnClear = document.getElementById("btnClear");
  if (btnClear) btnClear.addEventListener("click", () => {
    if (confirm("¿Borrar todos los datos guardados? Esta acción no se puede deshacer.")) {
      localStorage.removeItem(STORAGE_KEY);
      location.reload();
    }
  });

  /* Filtrado en historial */
  const btnFiltrar = document.getElementById("btnFiltrar");
  if (btnFiltrar) btnFiltrar.addEventListener("click", () => renderTabla(getFiltros()));
  const btnReset = document.getElementById("btnReset");
  if (btnReset) btnReset.addEventListener("click", () => {
    document.getElementById("filterCategoria").value = "";
    document.getElementById("filterDesde").value = "";
    document.getElementById("filterHasta").value = "";
    renderTabla();
  });
});

/* Render tabla con botones eliminar */
function renderTabla(filtros = null) {
  const tbody = document.querySelector("#tablaGastos tbody");
  if (!tbody) return;
  tbody.innerHTML = "";
  let gastos = readStorage();

  if (filtros) {
    if (filtros.categoria) gastos = gastos.filter(g => g.categoria === filtros.categoria);
    if (filtros.desde) gastos = gastos.filter(g => g.fecha >= filtros.desde);
    if (filtros.hasta) gastos = gastos.filter(g => g.fecha <= filtros.hasta);
  }

  // ordenar por fecha descendente
  gastos.sort((a,b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);

  gastos.forEach(g => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${currency(g.monto)}</td>
      <td>${g.categoria}</td>
      <td>${g.fecha}</td>
      <td>${escapeHtml(g.descripcion || "")}</td>
      <td style="text-align:right">
        <button class="btn outline" onclick="deleteGasto(${g.id})">Eliminar</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

/* Obtener filtros desde el DOM */
function getFiltros() {
  return {
    categoria: document.getElementById("filterCategoria").value || "",
    desde: document.getElementById("filterDesde").value || "",
    hasta: document.getElementById("filterHasta").value || ""
  };
}

/* Eliminar gasto por id */
function deleteGasto(id) {
  if (!confirm("¿Eliminar este gasto?")) return;
  let gastos = readStorage();
  gastos = gastos.filter(g => g.id !== id);
  writeStorage(gastos);
  renderTabla();
  renderDashboard();
}

/* Dashboard rendering: total, lista reciente, grafico */
let chartInstance = null;
function renderDashboard() {
  const gastos = readStorage();
  const total = gastos.reduce((s, g) => s + Number(g.monto || 0), 0);
  document.getElementById("totalGasto").innerText = currency(total);

  // ahorro estimado: ejemplo simple (10% del total gastado como posible ahorro)
  const ahorro = Math.max(0, (total * 0.1));
  document.getElementById("ahorroEstimado").innerText = currency(ahorro);

  // lista reciente
  const lista = document.getElementById("listaReciente");
  if (lista) {
    lista.innerHTML = "";
    gastos.slice().reverse().slice(0,5).forEach(g => {
      const li = document.createElement("li");
      li.innerHTML = `<span>${g.categoria} · ${g.fecha}</span><strong>${currency(g.monto)}</strong>`;
      lista.appendChild(li);
    });
    if (gastos.length === 0) lista.innerHTML = "<li class='muted'>No hay gastos registrados</li>";
  }

  // meta: ejemplo, leemos meta de localStorage si existe
  const meta = Number(localStorage.getItem("finanEstu_meta") || 0);
  const progressBar = document.getElementById("progressBar");
  const metaText = document.getElementById("metaText");
  if (meta > 0) {
    const percent = Math.min(100, Math.round(( (meta - total) / meta) * 100));
    const donePercent = Math.max(0, Math.min(100, Math.round((total / meta) * 100)));
    if (progressBar) progressBar.style.width = `${donePercent}%`;
    if (metaText) metaText.innerText = `Meta: ${currency(meta)} · Avance: ${donePercent}%`;
  } else {
    if (progressBar) progressBar.style.width = `0%`;
    if (metaText) metaText.innerText = `Sin meta configurada`;
  }

  // Chart por categoria
  const canvas = document.getElementById("graficoCategorias");
  if (!canvas) return;

  const agreg = {};
  gastos.forEach(g => agreg[g.categoria] = (agreg[g.categoria] || 0) + Number(g.monto || 0));
  const labels = Object.keys(agreg);
  const data = Object.values(agreg);

  if (chartInstance) chartInstance.destroy();
  chartInstance = new Chart(canvas, {
    type: 'pie',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: generatePalette(labels.length)
      }]
    },
    options: {
      plugins: { legend: { position: 'bottom' } }
    }
  });
}

/* Exportar CSV */
function exportCSV() {
  const gastos = readStorage();
  if (gastos.length === 0) { alert("No hay datos para exportar."); return; }

  const header = ["id","monto","categoria","fecha","descripcion"];
  const rows = gastos.map(g => [g.id, g.monto, `"${(g.categoria || "")}"`, `"${(g.fecha || "")}"`, `"${(g.descripcion||"")}"`]);
  const csv = [header.join(","), ...rows.map(r => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "finanestu_gastos.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* Helpers */
function generatePalette(n) {
  const base = [
    "#0b5cff","#6b7280","#34d399","#60a5fa","#f59e0b","#fb7185","#8b5cf6","#10b981"
  ];
  const out = [];
  for (let i=0;i<n;i++) out.push(base[i % base.length]);
  return out;
}

function escapeHtml(text){
  return String(text)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;");
}

/* Hacer funciones globales accesibles desde HTML inline */
window.deleteGasto = deleteGasto;
window.renderTabla = renderTabla;
window.getFiltros = getFiltros;
window.exportCSV = exportCSV;
