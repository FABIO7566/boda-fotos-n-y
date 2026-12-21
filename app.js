const $ = id => document.getElementById(id);
["novios", "fecha", "mensaje"].forEach(k => $(k).textContent = CONFIG[k]);

// El código viaja en el enlace del QR: https://.../?c=CODIGO
const codigo = new URLSearchParams(location.search).get("c") || "";
let pendientes = [];
let subiendo = false;

$("entrar").onclick = () => {
  $("bienvenida").hidden = true;
  $("subida").hidden = false;
};

const entradas = [$("camara"), $("archivos")];
const alElegir = e => {
  const nuevas = [...e.target.files].map(file => ({
    file,
    // ID fijo por foto: si se reintenta, el servidor no la duplica
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  }));
  e.target.value = "";
  subir(pendientes.concat(nuevas));
};
entradas.forEach(i => i.onchange = alElegir);
$("reintentar").onclick = () => subir(pendientes);
window.addEventListener("beforeunload", e => { if (subiendo) e.preventDefault(); });

const aBase64 = file => new Promise((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.split(",")[1]);
  r.onerror = () => mal(new Error("No se pudo leer la foto."));
  r.readAsDataURL(file);
});

function fallo(texto, reintentable) {
  return Object.assign(new Error(texto), { reintentable });
}

async function enviar({ file, id }) {
  if (file.size > CONFIG.maxMB * 1024 * 1024)
    throw fallo(`Una foto supera los ${CONFIG.maxMB} MB.`, false);
  // Se envía el archivo tal cual: sin redimensionar ni comprimir
  const data = await aBase64(file);
  for (let intento = 1; ; intento++) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), 180000);
    try {
      // text/plain evita el "preflight" CORS, que Apps Script no admite
      const res = await fetch(CONFIG.urlSubida, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ codigo, id, nombre: file.name, data }),
        signal: control.signal
      });
      const json = await res.json();
      if (json.ok) return;
      if (json.error === "codigo") throw fallo("Vuelve a escanear el QR de tu mesa.", false);
      if (json.error === "tipo") throw fallo("Un archivo no es una foto compatible.", false);
      throw fallo("El servidor está ocupado.", true);
    } catch (err) {
      if (err.reintentable === false) throw err;
      if (intento === 3) throw fallo("Revisa tu conexión y reintenta.", true);
      await new Promise(r => setTimeout(r, intento * 3000));
    } finally {
      clearTimeout(reloj);
    }
  }
}

async function subir(lista) {
  if (subiendo || !lista.length) return;
  subiendo = true;
  entradas.forEach(i => { i.disabled = true; i.parentElement.classList.add("ocupado"); });
  $("reintentar").hidden = true;
  $("barra").hidden = false;
  pendientes = [];
  let bien = 0, motivo = "";

  // De una en una: más estable con datos móviles
  for (const [i, foto] of lista.entries()) {
    $("estado").textContent = `Subiendo foto ${i + 1} de ${lista.length}…`;
    $("barra").value = i / lista.length;
    try {
      await enviar(foto);
      bien++;
    } catch (err) {
      motivo = err.message;
      if (err.reintentable !== false) pendientes.push(foto);
    }
  }

  subiendo = false;
  entradas.forEach(i => { i.disabled = false; i.parentElement.classList.remove("ocupado"); });
  $("barra").hidden = true;
  $("reintentar").hidden = !pendientes.length;
  $("estado").textContent = bien === lista.length
    ? "¡Gracias por compartir este recuerdo!\nPuedes subir más cuando quieras."
    : `Se subieron ${bien} de ${lista.length}.\n${motivo}`;
}
