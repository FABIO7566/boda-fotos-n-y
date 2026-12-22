const $ = id => document.getElementById(id);
["novios", "fecha", "mensaje"].forEach(k => $(k).textContent = CONFIG[k]);

// El código viaja en el enlace del QR: https://.../?c=CODIGO
const codigo = new URLSearchParams(location.search).get("c") || "";
let pendientes = [];
let subiendo = false;

const GLOBO = "globo.webp?v=31", FIESTA = "fiesta.webp?v=31";
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Se descargan antes, para que aparezcan al instante
addEventListener("load", () => [GLOBO, FIESTA].forEach(src => new Image().src = src));

// Corazones que flotan o caen; son solo adorno
function corazones(donde, cuantos) {
  if (sinMovimiento) return;
  for (let i = 0; i < cuantos; i++) {
    const c = document.createElement("span");
    c.className = "corazon";
    c.textContent = ["💚", "🤍", "💛", "💖"][i % 4];
    c.style.cssText = `left:${Math.random() * 94}%;font-size:${14 + Math.random() * 18}px;animation-delay:${Math.random() * 2}s;animation-duration:${2.5 + Math.random() * 2}s`;
    c.setAttribute("aria-hidden", "true");
    // Altura, momento y dirección distintos para que no suban en fila
    c.style.setProperty("--alto", `${Math.random() * 80}%`);
    c.style.setProperty("--retraso", `${Math.random() * .7}s`);
    c.style.setProperty("--dura", `${1 + Math.random() * .8}s`);
    c.style.setProperty("--lado", `${Math.random() * 80 - 40}px`);
    c.style.setProperty("--giro", `${Math.random() * 60 - 30}deg`);
    donde.append(c);
  }
}

// Al entrar: el globo se infla hasta formar un corazón y aparece la pantalla de subir
$("entrar").onclick = () => {
  const cambiarPantalla = () => {
    $("bienvenida").hidden = true;
    $("subida").hidden = false;
  };
  if (sinMovimiento) return cambiarPantalla();
  const capa = $("globo"), texto = capa.querySelector("p");
  capa.querySelector("img").src = GLOBO;
  texto.textContent = "Preparando algo con amor…";
  capa.hidden = false;
  setTimeout(cambiarPantalla, 500); // cambia cuando el globo ya cubrió la portada
  const aviso = setTimeout(() => {
    texto.textContent = "¡A tomar fotos!";
    corazones(capa, 24);
  }, 3400);
  const cerrar = () => {
    clearTimeout(aviso);
    clearTimeout(fin);
    capa.classList.add("fuera");
    setTimeout(() => capa.remove(), 500);
  };
  const fin = setTimeout(cerrar, 5000);
  capa.onclick = cerrar; // tocar para saltar
};

const entradas = [$("camara"), $("archivos")];
const alElegir = e => {
  const nuevas = [...e.target.files].map(file => ({
    file,
    normal: document.querySelector("[name=calidad]:checked").value === "normal",
    // ID fijo por foto: si se reintenta, el servidor no la duplica
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  }));
  e.target.value = "";
  nuevas.forEach(guardar); // quedan en el teléfono hasta que lleguen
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

const fotos = n => n === 1 ? "1 foto" : `${n} fotos`;
let velocidad = 250000; // bytes por segundo; se ajusta con cada foto enviada

function pintar(p) {
  $("porciento").textContent = `${p}%`;
  $("barra").value = p;
}
function quitarFiesta() {
  $("festejo").hidden = true;
  $("envio").querySelectorAll(".corazon").forEach(c => c.remove());
}
$("cerrar").onclick = () => {
  const ventana = $("envio");
  ventana.classList.add("fuera");
  setTimeout(() => {
    quitarFiesta();
    ventana.hidden = true;
    ventana.classList.remove("fuera");
  }, 350);
};

async function subir(lista) {
  if (subiendo || !lista.length) return;
  subiendo = true;
  entradas.forEach(i => { i.disabled = true; });
  quitarFiesta();
  $("envio").hidden = false;
  $("reintentar").hidden = $("cerrar").hidden = true;
  pendientes = [];
  let bien = 0, motivo = "", hecho = 0, porciento = 0;
  const total = lista.reduce((s, f) => s + f.file.size, 0) || 1;
  pintar(0);

  // De una en una: más estable con datos móviles
  for (const [i, foto] of lista.entries()) {
    if (!navigator.onLine) {
      motivo = "No hay señal.";
      pendientes.push(foto);
      continue;
    }
    $("estado").textContent = `Enviando foto ${i + 1} de ${lista.length}…`;
    $("detalle").textContent = "No cierres esta pantalla.";
    const archivo = foto.normal ? await aligerar(foto.file) : foto.file;
    const inicio = Date.now(), tam = foto.file.size;
    // Apps Script no informa el avance de cada foto: se calcula por tiempo
    // y no pasa del 95% de esa foto hasta que el servidor la confirma
    const reloj = setInterval(() => {
      const espera = Math.max(archivo.size / velocidad, 1);
      const parte = 0.95 * (1 - Math.exp(-(Date.now() - inicio) / 1000 / espera));
      porciento = Math.max(porciento, Math.floor((hecho + tam * parte) / total * 100));
      pintar(porciento);
    }, 200);
    try {
      await enviar({ file: archivo, id: foto.id });
      bien++;
      borrar(foto.id);
      velocidad = archivo.size / Math.max((Date.now() - inicio) / 1000, 0.5);
    } catch (err) {
      motivo = err.message;
      if (err.reintentable !== false) pendientes.push(foto);
      else if (!motivo.includes("QR")) borrar(foto.id);
    } finally {
      clearInterval(reloj);
    }
    hecho += tam;
  }

  subiendo = false;
  entradas.forEach(i => { i.disabled = false; });
  const todo = bien === lista.length;
  if (todo) {
    $("festejo").src = FIESTA;
    $("festejo").hidden = false;
    corazones($("envio"), 36);
  }
  pintar(Math.round(bien / lista.length * 100)); // al final: lo que de verdad llegó
  $("estado").textContent = todo
    ? "¡Gracias! 💚"
    : `Se enviaron ${bien} de ${lista.length}`;
  $("detalle").textContent = todo
    ? `${bien === 1 ? "Se envió" : "Se enviaron"} ${fotos(bien)} a los novios.`
    : pendientes.length ? `${motivo} Tus fotos quedan en esta página y se reintentará cuando haya señal.` : motivo;
  $("reintentar").hidden = !pendientes.length;
  $("cerrar").hidden = false;
  $("cerrar").textContent = todo ? "Subir más fotos" : "Cerrar";
}

// Fotos pendientes guardadas en el teléfono: no se pierden si se cierra la página
const base = new Promise(ok => {
  try {
    const r = indexedDB.open("boda", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("fotos", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ok(null);
  } catch { ok(null); }
});
async function almacen(modo, accion) {
  const db = await base;
  if (!db) return;
  return new Promise(ok => {
    try {
      const t = db.transaction("fotos", modo), r = accion(t.objectStore("fotos"));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => ok();
    } catch { ok(); }
  });
}
function guardar(foto) { return almacen("readwrite", s => s.put(foto)); }
function borrar(id) { return almacen("readwrite", s => s.delete(id)); }

function reintentarSolo() {
  if (pendientes.length && navigator.onLine && document.visibilityState === "visible") subir(pendientes);
}
addEventListener("online", reintentarSolo);
setInterval(reintentarSolo, 30000);
almacen("readonly", s => s.getAll()).then(lista => {
  if (lista && lista.length && !subiendo) subir(lista);
});

// Guarda la web en el teléfono para que abra con mala señal
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

// Calidad "Normal": lado mayor de 1920 px en JPG. Si el teléfono no puede, va la original
async function aligerar(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(img.naturalWidth * escala);
    lienzo.height = Math.round(img.naturalHeight * escala);
    lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise(ok => lienzo.toBlob(ok, "image/jpeg", 0.8));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], (file.name || "foto").replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

document.querySelectorAll("[name=calidad]").forEach(r => r.onchange = () => {
  const aviso = $("aviso-calidad");
  aviso.textContent = r.value === "hd"
    ? "Mejor calidad, pero tarda más y gasta más datos."
    : "Sube más rápido. Ideal si hay poca señal.";
  if (!sinMovimiento) aviso.animate([{ opacity: 0 }, { opacity: 1 }], 350);
});
